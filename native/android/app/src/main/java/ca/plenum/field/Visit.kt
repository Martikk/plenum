package ca.plenum.field

import android.content.*
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.*
import androidx.core.content.FileProvider
import com.journeyapps.barcodescanner.*
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.*

private fun signature(lines:List<Pair<Offset,Offset>>,size:IntSize):String {
 val image=Bitmap.createBitmap(720,300,Bitmap.Config.ARGB_8888)
 val c=android.graphics.Canvas(image)
 c.drawColor(android.graphics.Color.WHITE)
 val pen=android.graphics.Paint().apply{strokeWidth=4f;isAntiAlias=true}
 for((a,b) in lines)c.drawLine(a.x*720/size.width,a.y*300/size.height,b.x*720/size.width,b.y*300/size.height,pen)
 return encoded(image,Bitmap.CompressFormat.PNG)
}
private fun encoded(image:Bitmap,format:Bitmap.CompressFormat):String {
 val out=ByteArrayOutputStream()
 check(image.compress(format,83,out))
 return Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP)
}
@Composable fun CameraButtons(enabled:Boolean,send:(String,JSONObject)->Unit){
 val context=LocalContext.current
 val dir=File(context.cacheDir,"camera").apply{mkdirs()}
 val photo=File(dir,"photo.jpg")
 val clip=File(dir,"video.mp4")
 val scope=rememberCoroutineScope()
 var error by remember{mutableStateOf("")}
 var processing by remember{mutableStateOf(false)}
 val take=rememberLauncherForActivityResult(TakePicture()){ok->if(ok)scope.launch{
  processing=true
  try{
   val data=withContext(Dispatchers.IO){
    val b=BitmapFactory.decodeFile(photo.path,BitmapFactory.Options().apply{inSampleSize=2})
    encoded(b,Bitmap.CompressFormat.JPEG)
   }
   require(data.length<=16777216)
   send("Photo",JSONObject().put("kind","media").put("mime","image/jpeg").put("data",data))
  }catch(e:Exception){error="Could not read photo"}finally{photo.delete();processing=false}
 }}
 val record=rememberLauncherForActivityResult(StartActivityForResult()){r->if(r.resultCode==android.app.Activity.RESULT_OK)scope.launch{
  processing=true
  try{
   require(clip.length() in 12L..12582912L)
   val bytes=withContext(Dispatchers.IO){Base64.encodeToString(clip.readBytes(),Base64.NO_WRAP)}
   send("Video",JSONObject().put("kind","media").put("mime","video/mp4").put("data",bytes))
  }catch(e:Exception){error="Use a shorter MP4, up to 12 MB"}finally{clip.delete();processing=false}
 }}
 var video by remember{mutableStateOf(false)}
 val auth=rememberLauncherForActivityResult(RequestPermission()){allowed->
  if(allowed)try{
   error=""
   val f=if(video)clip else photo
   f.delete()
   val uri=FileProvider.getUriForFile(context,"ca.plenum.field.capture",f)
   if(!video)take.launch(uri) else record.launch(Intent(MediaStore.ACTION_VIDEO_CAPTURE)
    .putExtra(MediaStore.EXTRA_OUTPUT,uri).putExtra(MediaStore.EXTRA_DURATION_LIMIT,15)
    .putExtra(MediaStore.EXTRA_SIZE_LIMIT,12582912L).putExtra(MediaStore.EXTRA_VIDEO_QUALITY,0)
    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION))
  }catch(e:Exception){error="Camera not available"} else error="Allow camera access to capture media"
 }
 Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
  listOf("Take photo","Record video").forEachIndexed{i,label->OutlinedButton({video=i==1;auth.launch(android.Manifest.permission.CAMERA)},enabled=enabled&&!processing){Text(label)}}
 }
 if(processing)Text("Preparing attachment…")
 if(error.isNotBlank())Text(error,color=MaterialTheme.colorScheme.error)
}

@Composable fun Visit(job:JSONObject,busy:Boolean,back:()->Unit,send:(String,JSONObject)->Unit,note:(String)->Unit){
 val context=LocalContext.current
 val phase=job.optString("phase")
 var tab by remember{mutableStateOf("Visit")}
 var item by remember{mutableStateOf("")}
 var price by remember{mutableStateOf("")}
 var qty by remember{mutableStateOf("1")}
 var vendor by remember{mutableStateOf("")}
 var source by remember{mutableStateOf("Taken from Truck")}
 var rate by remember{mutableStateOf("Regular")}
 var comment by remember{mutableStateOf("")}
 var summary by remember{mutableStateOf("")}
 var signer by remember{mutableStateOf("")}
 val strokes=remember{mutableStateListOf<Pair<Offset,Offset>>()}
 var size by remember{mutableStateOf(IntSize.Zero)}
 var confirm by remember{mutableStateOf(false)}
 var mapError by remember{mutableStateOf(false)}
 val scan=rememberLauncherForActivityResult(ScanContract()){r->r.contents?.let{item=it.take(200);tab="Parts"}}
 val ready=!busy&&!job.optBoolean("hold")&&job.has("role")
 fun act(kind:String)=JSONObject().put("kind",kind)
 TextButton(back){Text("Back to jobs")}
 Text(job.getString("site"),style=MaterialTheme.typography.headlineSmall)
 Text("WO #"+job.getInt("id")+" · "+phase.uppercase(),color=MaterialTheme.colorScheme.primary)
 Text(job.getString("address"))
 TextButton({
  try{context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://www.google.com/maps/dir/?api=1&destination="+Uri.encode(job.getString("address")))))}catch(e:Exception){mapError=true}
 }){Text("Directions ↗")}
 if(mapError)Text("No map application found")
 if(job.optBoolean("hold"))Text("On hold · Check with dispatch")
 if(!job.has("role"))Text("Refresh before your first visit")
 Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)){
  listOf("Visit","Parts","Equipment","Finish").forEach{label->FilterChip(tab==label,{tab=label},{Text(label)})}
 }
 when(tab){
 "Visit"->{
  Text(job.getString("task"))
  if(job.getString("instruction").isNotEmpty())Text(job.getString("instruction"))
  val next=when(phase){"ready"->"travel" to "Start travel";"travel"->"arrive" to "Arrived";"arrived"->"start" to "Start work";else->"stop" to "Stop timer"}
  if(phase=="working"){
   var now by remember{mutableLongStateOf(System.currentTimeMillis())}
   LaunchedEffect(phase){while(isActive){delay(1000);now=System.currentTimeMillis()}}
   val seconds=((now-job.optLong("since"))/1000).coerceAtLeast(0)
   Text("%02d:%02d:%02d".format(seconds/3600,seconds/60%60,seconds%60),style=MaterialTheme.typography.headlineMedium)
   Row(Modifier.horizontalScroll(rememberScrollState())){listOf("Regular","OT 1.5","OT 2.0").forEach{FilterChip(rate==it,{rate=it},{Text(it)})}}
  }
  if(!job.optBoolean("invoiceOnly")||phase!="arrived")Button({send(next.second,act(next.first).put("rate",rate))},Modifier.fillMaxWidth(),enabled=ready){Text(next.second)}
  CameraButtons(ready,send)
  OutlinedTextField(comment,{comment=it},label={Text("Note for the office")})
  OutlinedButton({note(comment);comment=""},enabled=ready&&comment.isNotBlank()&&comment.length<=2000){Text("Save note")}
 }
 "Parts"->{
  Row(Modifier.horizontalScroll(rememberScrollState())){listOf("Taken from Truck","Tech Received","Office to Order").forEach{FilterChip(source==it,{source=it},{Text(it)})}}
  OutlinedButton({scan.launch(ScanOptions().setPrompt("Scan QR or barcode").setBeepEnabled(false))}){Text("Scan QR or barcode")}
  OutlinedTextField(item,{item=it},label={Text("Part or scanned code")})
  OutlinedTextField(qty,{qty=it},label={Text("Quantity")})
  OutlinedTextField(price,{price=it},label={Text("Unit cost CAD, optional")})
  OutlinedTextField(vendor,{vendor=it},label={Text("Supplier")})
  val valid=item.isNotBlank()&&item.length<=200&&vendor.length<=150&&(qty.toDoubleOrNull()?:0.0)>0&&(price.isBlank()||(price.toDoubleOrNull()?:-1.0)>=0)
  Button({send(source+" · "+item,act("part").put("source",source).put("qty",qty).put("text",item).put("vendor",vendor).put("cost",price));item="";qty="1";price=""},enabled=ready&&valid&&phase!="ready"&&!job.optBoolean("invoiceOnly")){Text(if(source=="Office to Order")"Request purchase" else "Add material")}
 }
 "Equipment"->{Text("Equipment & past visits",style=MaterialTheme.typography.titleMedium);Text(job.optString("equipment").ifEmpty{"No linked equipment"})}
 else->{
  if(phase!="arrived")Text("Arrive and stop your timer first")
  OutlinedTextField(summary,{summary=it},Modifier.fillMaxWidth(),minLines=3,label={Text("Work performed")})
  if(!job.optBoolean("signed")){
   OutlinedTextField(signer,{signer=it},label={Text("Customer name")})
   Text("Customer signature · I acknowledge the work described above")
   Canvas(Modifier.fillMaxWidth().height(165.dp).background(Color.White).border(1.dp,Color.Gray).onSizeChanged{size=it}.pointerInput(Unit){
    detectDragGestures{change,_->change.consume();strokes.add(change.previousPosition to change.position)}
   }){strokes.forEach{drawLine(Color.Black,it.first,it.second,4f)}}
   TextButton({strokes.clear()}){Text("Clear signature")}
  }else Text("Signature on file")
  Button({confirm=true},enabled=ready&&phase=="arrived"&&summary.isNotBlank()&&summary.length<=4000&&(job.optBoolean("signed")||signer.isNotBlank()&&signer.length<=100&&strokes.size>3)){Text("Complete visit")}
  if(confirm)AlertDialog(onDismissRequest={confirm=false},title={Text("Send completed visit to office?")},confirmButton={TextButton({
   confirm=false
   val a=act("complete").put("text",summary)
   if(!job.optBoolean("signed"))a.put("signer",signer).put("image",signature(strokes,size))
   send("Complete visit",a)
  },enabled=ready){Text("Complete")}},dismissButton={TextButton({confirm=false}){Text("Cancel")}})
 }
 }
 Spacer(Modifier.height(32.dp))
}
