plugins {
    id("com.android.application")
}

android {
    namespace = "com.mrbot.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.mrbot.mobile"
        minSdk = 24
        targetSdk = 35
        versionCode = 5
        versionName = "1.2.0"
    }

    val releaseKeystore = file("mrbot-release.jks")

    signingConfigs {
        create("release") {
            storeFile = releaseKeystore
            storePassword = "mrbotpassword"
            keyAlias = "mrbot"
            keyPassword = "mrbotpassword"
            enableV1Signing = true
            enableV2Signing = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // *.jks is gitignored, so a fresh clone has no key to sign with and still has to build
            if (releaseKeystore.exists()) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
    }
}
