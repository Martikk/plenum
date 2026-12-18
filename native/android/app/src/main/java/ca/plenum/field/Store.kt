package ca.plenum.field

import android.content.Context
import android.database.sqlite.*
import android.security.keystore.*
import android.util.Base64
import androidx.work.*
import kotlinx.coroutines.*
import org.json.*
import java.net.*
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec

private const val alias="plenum-field"
private fun cipher(mode:Int,iv:ByteArray?=null):Cipher {
 val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
 val key=store.getKey(alias,null) as? SecretKey ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
  init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
    .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
  generateKey()
 }
 return Cipher.getInstance("AES/GCM/NoPadding").apply{
  if(iv==null)init(mode,key) else init(mode,key,GCMParameterSpec(128,iv))
 }
}
private fun seal(input:String):String{
 val c=cipher(Cipher.ENCRYPT_MODE)
 return Base64.encodeToString(c.iv+c.doFinal(input.toByteArray()),Base64.NO_WRAP)
}
private fun openData(value:String):String{
 val bytes=Base64.decode(value,Base64.NO_WRAP)
 return String(cipher(Cipher.DECRYPT_MODE,bytes.copyOfRange(0,12)).doFinal(bytes.copyOfRange(12,bytes.size)))
}

data class Pending(val key:String,val job:Int,val text:String,val action:JSONObject?=null)
data class State(val signed:Boolean,val jobs:List<JSONObject>,val notes:List<Pending>,val updated:Long)
private class Http(val status:Int):Exception()
private fun sendRequest(origin:String,path:String,token:String?=null,body:JSONObject?=null):JSONObject{
 val conn=URL(origin+path).openConnection() as HttpURLConnection
 try{
  conn.connectTimeout=10000;conn.readTimeout=18000;conn.instanceFollowRedirects=false
  token?.let{conn.setRequestProperty("Authorization","Bearer "+it)}
  if(body!=null){
   conn.requestMethod="POST";conn.doOutput=true;conn.setRequestProperty("Content-Type","application/json")
   conn.outputStream.use{it.write(body.toString().toByteArray())}
  }
  if(conn.responseCode!=200)throw Http(conn.responseCode)
  return JSONObject(conn.inputStream.bufferedReader().use{it.readText()})
 }finally{conn.disconnect()}
}
class Store(context:Context,private val testPort:Int?=null):SQLiteOpenHelper(context.applicationContext,if(testPort==null)"field.db" else "qa.db",null,1){
 private fun request(path:String,token:String?=null,body:JSONObject?=null):JSONObject{
  val origin=if(testPort==null)"https://plenum-api-045a77e0c8f2.herokuapp.com/api/" else {
   check(BuildConfig.DEBUG)
   "http://127.0.0.1:$testPort/api/"
  }
  return sendRequest(origin,path,token,body)
 }
 private val app=context.applicationContext
 override fun onOpen(db:SQLiteDatabase){
  db.execSQL("CREATE TABLE IF NOT EXISTS actions(key TEXT PRIMARY KEY,body TEXT)")
 }
 private fun file(key:String)=java.io.File(app.noBackupFilesDir,UUID.fromString(key).toString())
 private fun action(key:String):JSONObject?=readableDatabase.rawQuery("SELECT body FROM actions WHERE key=?",arrayOf(key)).use{if(it.moveToFirst()) JSONObject(openData(it.getString(0))) else null}
 override fun onCreate(db:SQLiteDatabase){
  db.execSQL("CREATE TABLE cache(id INTEGER PRIMARY KEY,scope TEXT,token TEXT,feed TEXT,updated INTEGER)")
  db.execSQL("CREATE TABLE queue(key TEXT PRIMARY KEY,job INTEGER,note TEXT)")
 }
 override fun onUpgrade(db:SQLiteDatabase,old:Int,new:Int)=Unit
 fun read():State{
  val notes=mutableListOf<Pending>()
  readableDatabase.rawQuery("SELECT key,job,note FROM queue ORDER BY rowid",null).use{
   while(it.moveToNext())notes.add(Pending(it.getString(0),it.getInt(1),openData(it.getString(2)),action(it.getString(0))))
  }
  readableDatabase.rawQuery("SELECT token,feed,updated FROM cache",null).use{
   if(!it.moveToFirst()||it.isNull(0))return State(false,emptyList(),emptyList(),0)
   val items=JSONArray(openData(it.getString(1)))
   val jobs=List(items.length()){i->items.getJSONObject(i)}
   for(n in notes) n.action?.let{a->jobs.find{j->j.getInt("id")==n.job&&j.optString("role")==a.optString("role")}?.let{j->advance(j,a)}}
   return State(true,jobs.filter{it.optString("phase")!="done"},notes,it.getLong(2))
  }
 }
 fun queue(job:Int,text:String){
  require(text.isNotBlank()&&text.length<=2000)
  writableDatabase.execSQL("INSERT INTO queue VALUES(?,?,?)",arrayOf(UUID.randomUUID().toString(),job,seal(text)))
  if(testPort==null)schedule(app)
 }
 private fun advance(job:JSONObject,a:JSONObject){
  val phase=when(a.optString("kind")){
   "travel"->"travel";"arrive","stop"->"arrived";"start"->"working";"complete"->"done";else->return
  }
  job.put("phase",phase).put("since",a.getString("at"))
 }
 fun add(job:JSONObject,label:String,a:JSONObject){
  val key=UUID.randomUUID().toString()
  val id=job.getInt("id")
  a.put("key",key).put("role",job.getString("role"))
  if(!a.has("at"))a.put("at",System.currentTimeMillis().toString())
  val content=a.remove("data") as? String
  if(content!=null)file(key).writeText(seal(content))
  val db=writableDatabase
  db.beginTransaction()
  try{
   db.execSQL("INSERT INTO queue VALUES(?,?,?)",arrayOf(key,id,seal(label)))
   db.execSQL("INSERT INTO actions VALUES(?,?)",arrayOf(key,seal(a.toString())))
   db.setTransactionSuccessful()
  }finally{db.endTransaction()}
  if(testPort==null)schedule(app)
 }
 fun remove(key:String){
  writableDatabase.delete("queue","key=?",arrayOf(key))
  writableDatabase.delete("actions","key=?",arrayOf(key))
  file(key).delete()
 }
 private fun device(token:String,remove:Boolean=false){
  val prefs=app.getSharedPreferences("field",0)
  if(!prefs.getBoolean("alerts",false)&&!remove)return
  val id=prefs.getString("device",null)?:return
  request("me/field-device",token,JSONObject().put("platform","android").put("token",id).put("remove",remove))
 }
 fun signOut(){
  readableDatabase.rawQuery("SELECT token FROM cache",null).use{if(it.moveToFirst()&&!it.isNull(0))runCatching{device(openData(it.getString(0)),true)}}
  app.getSharedPreferences("field",0).edit().putBoolean("alerts",false).apply()
  writableDatabase.execSQL("DELETE FROM cache WHERE NOT EXISTS(SELECT 1 FROM queue)")
 }
 fun sync(login:JSONObject?=null):String{
  var scope=""
  var token:String?=null
  readableDatabase.rawQuery("SELECT scope,token FROM cache",null).use{
   if(it.moveToFirst()){scope=it.getString(0);if(!it.isNull(1))token=openData(it.getString(1))}
  }
  try{
   if(login!=null){
    val response=request(if(login.has("ticket"))"auth/2fa" else "auth/login",body=login)
    if(response.has("ticket"))return "ticket:"+response.getString("ticket")
    token=response.getString("token")
   }
   val access=token?:return "Sign in to sync"
   val feed=request("field/jobs",access)
   val remote=feed.getString("scope")
   if(scope.isNotEmpty()&&scope!=remote&&readableDatabase.rawQuery("SELECT key FROM queue LIMIT 1",null).use{it.moveToFirst()})return "Sign in with the original account to finish syncing"
   writableDatabase.execSQL("INSERT OR REPLACE INTO cache VALUES(1,?,?,?,?)",arrayOf(remote,seal(access),seal(feed.getJSONArray("jobs").toString()),System.currentTimeMillis()))
   val state=read()
   val blocked=mutableSetOf<Int>()
   val jobs=feed.getJSONArray("jobs")
   var retry=false
   for(n in state.notes){
    if(n.job in blocked)continue
    val a=n.action
    try{
     val reply=if(a==null)request("field/jobs/${n.job}/notes",access,JSONObject().put("key",n.key).put("text",n.text))
     else{
      if(a.getString("kind")=="media")a.put("data",openData(file(n.key).readText()))
      request("field/jobs/${n.job}/actions",access,a)
     }
     if(reply.optBoolean("ok")){
      if(a!=null){
       for(i in 0 until jobs.length()){
        val j=jobs.getJSONObject(i)
        if(j.getInt("id")==n.job&&j.getString("role")==a.getString("role"))advance(j,a)
       }
       writableDatabase.execSQL("UPDATE cache SET feed=?",arrayOf(seal(jobs.toString())))
      }
      remove(n.key)
     }
    }catch(e:Http){
     if(e.status==401||e.status>=500||e.status==429)throw e
     if(e.status==409)retry=true
     blocked.add(n.job)
    }
   }
   val pushOk=testPort!=null||runCatching{device(access)}.isSuccess
   if(retry)throw java.io.IOException("Retry")
   if(!pushOk)return "Synced jobs. Push registration unavailable."
   return if(read().notes.isEmpty())"Up to date" else "Pending changes need review. Check the assignment."
  }catch(e:Http){
   if(e.status!=401)throw e
   if(login==null)writableDatabase.execSQL("UPDATE cache SET token=NULL")
   return "Sign in again. Pending changes are saved."
  }
 }
 companion object {
  val lock=Any()
  fun schedule(context:Context){
   val net=Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
   val task=OneTimeWorkRequestBuilder<Upload>().setConstraints(net).setBackoffCriteria(BackoffPolicy.EXPONENTIAL,30,TimeUnit.SECONDS).build()
   WorkManager.getInstance(context).enqueueUniqueWork("field-sync",ExistingWorkPolicy.APPEND_OR_REPLACE,task)
  }
 }
}
class Upload(context:Context,params:WorkerParameters):Worker(context,params){
 override fun doWork():Result=try{
  synchronized(Store.lock){Store(applicationContext).use{it.sync()}}
  Result.success()
 }catch(e:Exception){if(runAttemptCount<5)Result.retry() else Result.failure()}
}
