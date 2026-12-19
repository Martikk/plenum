package ca.plenum.field

import android.app.*
import android.content.*
import com.google.firebase.*
import com.google.firebase.messaging.*

class FieldApplication: Application(){
 override fun onCreate(){
  super.onCreate()
  if(BuildConfig.FIREBASE_ID.isNotBlank()&&FirebaseApp.getApps(this).isEmpty()){
   FirebaseApp.initializeApp(this,FirebaseOptions.Builder().setApplicationId(BuildConfig.FIREBASE_ID)
    .setGcmSenderId(BuildConfig.FCM_SENDER).setProjectId(BuildConfig.FCM_PROJECT)
    .setApiKey(BuildConfig.FIREBASE_API_KEY).build())
  }
  getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("jobs","Job updates",NotificationManager.IMPORTANCE_DEFAULT))
 }
}
class Alerts: FirebaseMessagingService(){
 override fun onNewToken(token:String){saveToken(this,token)}
 override fun onMessageReceived(message:RemoteMessage){
  val intent=PendingIntent.getActivity(this,1,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
  val n=Notification.Builder(this,"jobs").setSmallIcon(android.R.drawable.ic_dialog_info)
   .setContentTitle("Drevark Field").setContentText("Refresh your assignments").setContentIntent(intent).setAutoCancel(true).build()
  if(getSystemService(NotificationManager::class.java).areNotificationsEnabled())getSystemService(NotificationManager::class.java).notify(7,n)
  Store.schedule(this)
 }
}
fun saveToken(context:Context,token:String){
 context.getSharedPreferences("field",0).edit().putString("device",token).apply()
 Store.schedule(context)
}
