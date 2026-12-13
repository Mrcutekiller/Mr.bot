plugins {
    id("com.android.application")
}

android {
    namespace = "et.mrbot.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "et.mrbot.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The app ships no native code and no dependencies beyond the Android
    // framework, so a debug-signed release APK is the whole build.
    lint {
        abortOnError = false
    }
}
