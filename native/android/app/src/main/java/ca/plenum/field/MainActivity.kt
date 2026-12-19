package ca.plenum.field

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.*
import kotlinx.coroutines.*
import org.json.JSONObject
import java.text.DateFormat
import java.util.Date

class MainActivity: ComponentActivity(){
 private val prefs by lazy{getSharedPreferences("field",0)}
 private var unlocked by mutableStateOf(false)
 private val allowNotifications=registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()){if(it)registerPush()}
 private fun registerPush(){
  if(com.google.firebase.FirebaseApp.getApps(this).isEmpty()){message="Firebase is not configured for this build";return}
  com.google.firebase.messaging.FirebaseMessaging.getInstance().token.addOnSuccessListener{
   prefs.edit().putBoolean("alerts",true).apply();saveToken(this,it);message="Notification registration queued"
  }.addOnFailureListener{message="Push registration failed"}
 }
 private fun unlock(enable:Boolean=false){
  try{
   val prompt=android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Unlock Drevark Field")
   if(android.os.Build.VERSION.SDK_INT>=30)prompt.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG or android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL)
   else if(android.os.Build.VERSION.SDK_INT==29)prompt.setDeviceCredentialAllowed(true)
   else prompt.setNegativeButton("Cancel",mainExecutor){_,_->}
   prompt.build().authenticate(android.os.CancellationSignal(),mainExecutor,object:android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
    override fun onAuthenticationSucceeded(result:android.hardware.biometrics.BiometricPrompt.AuthenticationResult){
     if(enable)prefs.edit().putBoolean("lock",true).apply()
     unlocked=true;message="Unlocked"
    }
    override fun onAuthenticationError(code:Int,why:CharSequence){message=why.toString()}
   })
  }catch(e:Exception){message="Enable a screen lock on this device first"}
 }
 override fun onStop(){super.onStop();if(prefs.getBoolean("lock",false))unlocked=false}
 private var state by mutableStateOf(State(false,emptyList(),emptyList(),0))
 private var busy by mutableStateOf(false)
 private var message by mutableStateOf("")
 private var ticket by mutableStateOf("")
 private var ready by mutableStateOf(false)
 private fun runAction(action:(Store)->String){
  if(busy)return
  busy=true
  lifecycleScope.launch{
   try{
    val (next,result)=withContext(Dispatchers.IO){synchronized(Store.lock){
     Store(applicationContext).use{
      val result=try{action(it)}catch(e:java.io.IOException){"Offline. Check connection and retry."}
      it.read() to result
     }
    }}
    state=next
    if(result.startsWith("ticket:")){ticket=result.substringAfter(":");message="Enter your authentication code"}
    else {message=result;ticket=""}
   }catch(e:Exception){message="Could not complete action. Check storage or connection."}
   finally{busy=false;ready=true}
  }
 }
 private fun refresh()=runAction{it.sync()}
 override fun onCreate(savedInstanceState:Bundle?){
  super.onCreate(savedInstanceState)
  window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
  enableEdgeToEdge()
  unlocked=!prefs.getBoolean("lock",false)
  runAction{""}
  setContent{
   MaterialTheme(colorScheme=if(isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()){
    Surface(Modifier.fillMaxSize()){
     Column(Modifier.safeDrawingPadding().imePadding().padding(horizontal=20.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
      Spacer(Modifier.height(4.dp))
      Text(if(state.signed)"My jobs" else "Drevark Field",style=MaterialTheme.typography.headlineLarge)
      if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
      if(message.isNotBlank())Text(message,color=MaterialTheme.colorScheme.primary)
      if(ready){if(!state.signed)Login() else Jobs()}
      if(!unlocked)androidx.compose.ui.window.Dialog(
       onDismissRequest={finish()},
       properties=androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth=false, dismissOnClickOutside=false)
      ){
       Surface(Modifier.fillMaxSize()){
        Box(contentAlignment=androidx.compose.ui.Alignment.Center){
         Button({unlock()}){Text("Unlock with device")}
        }
       }
      }
     }
    }
   }
  }
  lifecycleScope.launch{
   repeatOnLifecycle(Lifecycle.State.STARTED){
    while(busy)delay(100)
    if(state.signed)refresh()
    while(isActive){
     delay(4000)
     if(state.signed && state.notes.isNotEmpty()&&!busy){
      val latest=withContext(Dispatchers.IO){runCatching{Store(applicationContext).use{it.read()}}.getOrNull()}
      if(!busy&&state.signed&&latest!=null&&latest.notes.map{it.key}!=state.notes.map{it.key}){state=latest;message=if(latest.notes.isEmpty())"Queue updated" else "Waiting for sync"}
     }
    }
   }
  }
 }
 @Composable fun Login(){
  var email by remember{mutableStateOf("")};var pass by remember{mutableStateOf("")};var code by remember{mutableStateOf("")}
  Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(14.dp)){
   Text("Technician access",style=MaterialTheme.typography.titleMedium)
   if(ticket.isEmpty()){
    OutlinedTextField(email,{email=it},Modifier.fillMaxWidth(),label={Text("Work email")},singleLine=true)
    OutlinedTextField(pass,{pass=it},Modifier.fillMaxWidth(),label={Text("Password")},singleLine=true,visualTransformation=PasswordVisualTransformation())
    Button({val login=JSONObject().put("email",email.trim()).put("password",pass);pass="";runAction{it.sync(login)}},Modifier.fillMaxWidth().heightIn(min=48.dp),enabled=!busy&&email.isNotBlank()&&pass.isNotEmpty()){Text("Sign in")}
   }else{
    OutlinedTextField(code,{code=it},label={Text("Authentication code")},singleLine=true)
    Button({val body=JSONObject().put("ticket",ticket).put("code",code);code="";runAction{it.sync(body)}},enabled=!busy){Text("Verify")}
    TextButton({ticket=""}){Text("Back")}
   }
  }
 }
 @Composable fun Jobs(){
  var selected by remember{mutableStateOf<Int?>(null)}
  var filter by remember{mutableStateOf("")}
  var settings by remember{mutableStateOf(false)}
  var onlyPending by remember{mutableStateOf(false)}
  val counts=state.notes.groupingBy{it.job}.eachCount()
  var showQueue by remember{mutableStateOf(false)}
  var discard by remember{mutableStateOf<Pending?>(null)}
  val job=state.jobs.find{it.getInt("id")==selected}
  BackHandler(job!=null||showQueue){if(showQueue)showQueue=false else selected=null}
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
   TextButton({refresh()},enabled=!busy){Text("Sync")}
   TextButton({showQueue=!showQueue}){Text(if(showQueue)"Jobs" else "Pending (${state.notes.size})")}
   TextButton({settings=true}){Text("Settings")}
  }
  if(settings)AlertDialog(onDismissRequest={settings=false},title={Text("Device settings")},text={
   Column{
    TextButton({settings=false;if(prefs.getBoolean("lock",false))prefs.edit().putBoolean("lock",false).apply() else unlock(true)}){Text(if(prefs.getBoolean("lock",false))"Disable lock" else "Enable biometric lock")}
    TextButton({settings=false;if(android.os.Build.VERSION.SDK_INT>=33)allowNotifications.launch("android.permission.POST_NOTIFICATIONS") else registerPush()}){Text("Enable assignment alerts")}
    TextButton({settings=false;runAction{it.signOut();""}},enabled=!busy&&state.notes.isEmpty()){Text("Sign out")}
   }
  },confirmButton={TextButton({settings=false}){Text("Done")}})
  if(showQueue){
   LazyColumn{
    if(state.notes.isEmpty())item{Text("All changes sent")}
    items(state.notes,key={it.key}){n->
     Text("WO #${n.job}",style=MaterialTheme.typography.titleMedium)
     Text(state.jobs.find{it.getInt("id")==n.job}?.optString("site")?:"Outside current assignments. Verify with dispatch before discarding.")
     androidx.compose.foundation.text.selection.SelectionContainer { Text(n.text) }
     TextButton({discard=n},enabled=!busy){Text("Discard")}
    }
   }
   discard?.let{n->AlertDialog(onDismissRequest={discard=null},title={Text("Discard unsent change?")},confirmButton={TextButton({runAction{it.remove(n.key);"Note discarded"};discard=null},enabled=!busy){Text("Discard")}},dismissButton={TextButton({discard=null}){Text("Cancel")}})}
   return
  }
  BoxWithConstraints(Modifier.fillMaxSize()){
   val wide=maxWidth>=720.dp
   Row(horizontalArrangement=Arrangement.spacedBy(20.dp)){
    if(wide||job==null)LazyColumn(if(wide)Modifier.width(315.dp) else Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(10.dp)){
     item{Text("Updated "+DateFormat.getDateTimeInstance().format(Date(state.updated)),style=MaterialTheme.typography.bodySmall)}
     item{OutlinedTextField(filter,{filter=it},Modifier.fillMaxWidth(),label={Text("Site, task, address or job number")},singleLine=true)}
     item{FilterChip(selected=onlyPending,onClick={onlyPending=!onlyPending},label={Text("Only jobs with unsent changes")})}
     val visible=state.jobs.filter{j->(!onlyPending||counts.containsKey(j.getInt("id")))&&listOf("site","address","id","task").any{j.optString(it).contains(filter,true)}}
     if(visible.isEmpty())item{Column{
      Text(if(state.jobs.isEmpty())"No open assignments" else "No matching jobs")
      if(onlyPending||filter.isNotEmpty())TextButton({onlyPending=false;filter=""}){Text("Clear filters")}
     }}
     items(visible,key={it.getInt("id")}){j->
      ElevatedCard({selected=j.getInt("id")},Modifier.fillMaxWidth()){
       Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
        Text(j.getString("site"),style=MaterialTheme.typography.titleMedium)
        Text("#"+j.getInt("id")+" · "+j.optString("phase",j.getString("status")),color=MaterialTheme.colorScheme.primary)
        counts[j.getInt("id")]?.let{Text("Unsent changes · $it",style=MaterialTheme.typography.bodyMedium)}
        Text(j.getString("address"))
        val start=j.optString("start")
        if(start.isNotEmpty())Text(runCatching{DateFormat.getDateTimeInstance().format(Date.from(java.time.Instant.parse(start)))}.getOrDefault(start))
       }
      }
     }
    }
    if(job!=null)key(job.getInt("id")){
     Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
      Visit(job,busy,{selected=null},{label,action->
       runAction{it.add(job,label,action);"Saved on device"}
      },{note->runAction{it.queue(job.getInt("id"),note);"Saved on device"}})
     }
    }
   }
  }
 }
}
