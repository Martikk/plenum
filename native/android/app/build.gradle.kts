plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.1.0"
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.0"
}
val keyFolder=file(System.getenv("FIELD_KEY_DIR") ?: System.getProperty("user.home")+"/Library/Application Support/Plenum/Field-signing")
android {
    namespace="ca.plenum.field"
    compileSdk=36
    defaultConfig {
        testInstrumentationRunner="androidx.test.runner.AndroidJUnitRunner"
        applicationId="ca.plenum.field"
        minSdk=28
        targetSdk=36
        versionCode=2
        versionName="0.2"
        listOf("FIREBASE_ID","FCM_PROJECT","FCM_SENDER","FIREBASE_API_KEY").forEach {
            buildConfigField("String",it,"\""+(System.getenv(it)?:"")+"\"")
        }
    }
    if(keyFolder.resolve("upload.jks").isFile()){
        signingConfigs.create("upload"){
            storeFile=keyFolder.resolve("upload.jks")
            storePassword=keyFolder.resolve("pass").readText().trim()
            keyAlias="upload"
            keyPassword=storePassword
        }
        buildTypes.getByName("release").signingConfig=signingConfigs.getByName("upload")
    }
    buildFeatures { compose=true; buildConfig=true }
    compileOptions { sourceCompatibility=JavaVersion.VERSION_17; targetCompatibility=JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget="17" }
}
dependencies {
    implementation("androidx.fragment:fragment:1.8.5")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.material3:material3:1.3.1")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("com.google.firebase:firebase-messaging:24.1.2")
}
