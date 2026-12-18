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
  enableEdgeToEdge()
  runAction{""}
  setContent{
   MaterialTheme(colorScheme=if(isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()){
    Surface(Modifier.fillMaxSize()){
     Column(Modifier.safeDrawingPadding().imePadding().padding(horizontal=20.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
      Spacer(Modifier.height(4.dp))
      Text(if(state.signed)"My jobs" else "Plenum Field",style=MaterialTheme.typography.headlineLarge)
      if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
      if(message.isNotBlank())Text(message,color=MaterialTheme.colorScheme.primary)
      if(ready){if(!state.signed)Login() else Jobs()}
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
      if(!busy&&state.signed&&latest!=null&&latest.notes!=state.notes){state=latest;message=if(latest.notes.isEmpty())"Queue updated" else "Waiting for sync"}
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
  var showQueue by remember{mutableStateOf(false)}
  var discard by remember{mutableStateOf<Pending?>(null)}
  val job=state.jobs.find{it.getInt("id")==selected}
  BackHandler(job!=null||showQueue){if(showQueue)showQueue=false else selected=null}
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
   TextButton({refresh()},enabled=!busy){Text("Sync")}
   TextButton({showQueue=!showQueue}){Text(if(showQueue)"Jobs" else "Pending (${state.notes.size})")}
   TextButton({runAction{it.signOut();""}},enabled=!busy&&state.notes.isEmpty()){Text("Sign out")}
  }
  if(showQueue){
   LazyColumn{
    if(state.notes.isEmpty())item{Text("All notes sent")}
    items(state.notes,key={it.key}){n->
     Text("WO #${n.job}",style=MaterialTheme.typography.titleMedium)
     androidx.compose.foundation.text.selection.SelectionContainer { Text(n.text) }
     TextButton({discard=n},enabled=!busy){Text("Discard")}
    }
   }
   discard?.let{n->AlertDialog(onDismissRequest={discard=null},title={Text("Discard unsent note?")},confirmButton={TextButton({runAction{it.remove(n.key);"Note discarded"};discard=null},enabled=!busy){Text("Discard")}},dismissButton={TextButton({discard=null}){Text("Cancel")}})}
   return
  }
  BoxWithConstraints(Modifier.fillMaxSize()){
   val wide=maxWidth>=720.dp
   Row(horizontalArrangement=Arrangement.spacedBy(20.dp)){
    if(wide||job==null)LazyColumn(if(wide)Modifier.width(315.dp) else Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(10.dp)){
     item{Text("Updated "+DateFormat.getDateTimeInstance().format(Date(state.updated)),style=MaterialTheme.typography.bodySmall)}
     item{OutlinedTextField(filter,{filter=it},Modifier.fillMaxWidth(),label={Text("Site, address or job number")},singleLine=true)}
     if(state.jobs.isEmpty())item{Text("No open assignments")}
     items(state.jobs.filter{j->listOf("site","address","id").any{j.optString(it).contains(filter,true)}},key={it.getInt("id")}){j->
      ElevatedCard({selected=j.getInt("id")},Modifier.fillMaxWidth()){
       Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
        Text(j.getString("site"),style=MaterialTheme.typography.titleMedium)
        Text("#"+j.getInt("id")+" · "+j.getString("status"),color=MaterialTheme.colorScheme.primary)
        Text(j.getString("address"))
        val start=j.optString("start")
        if(start.isNotEmpty())Text(runCatching{DateFormat.getDateTimeInstance().format(Date.from(java.time.Instant.parse(start)))}.getOrDefault(start))
       }
      }
     }
    }
    if(job!=null)key(job.getInt("id")){
     var note by remember{mutableStateOf("")}
     var saving by remember{mutableStateOf(false)}
     Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
      TextButton({selected=null}){Text("Back to jobs")}
      Text(job.getString("site"),style=MaterialTheme.typography.headlineSmall)
      Text("WO #"+job.getInt("id")+" · "+job.getString("address"))
      Text(job.getString("task"))
      if(job.getString("instruction").isNotEmpty())Text(job.getString("instruction"))
      OutlinedTextField(note,{note=it},Modifier.fillMaxWidth(),minLines=4,label={Text("Note for the office")},enabled=!busy)
      Button({
       val content=note; saving=true
       runAction{it.queue(job.getInt("id"),content);"Saved on device"}
      },enabled=!busy&&note.isNotBlank()&&note.length<=2000){Text("Save note")}
      LaunchedEffect(busy,saving){if(saving&&!busy){if(message=="Saved on device")note="";saving=false}}
     }
    }
   }
  }
 }
}
