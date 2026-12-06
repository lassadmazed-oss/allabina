import java.util.Properties

plugins {
    id("com.android.application")
}

/*
 * مفتاح الإمضاء برّا المشروع (ما يمشيش لـGitHub): Desktop\al-labina-android-cle\cle.properties، ولّا الملفّ اللي يسمّيه
 * ALLABINA_ANDROID_KEY. نفس المفتاح لكلّ نسخة: بلاه أندرويد ما يقبلش التحديث فوق التطبيق المثبّت، والبصمة متاعو
 * مكتوبة في public/.well-known/assetlinks.json (بلاها يطلع شريط العنوان فوق الموقع).
 */
val keyFile = file(System.getenv("ALLABINA_ANDROID_KEY") ?: "${System.getProperty("user.home")}/Desktop/al-labina-android-cle/cle.properties")
val key = Properties().apply { if (keyFile.exists()) keyFile.inputStream().use { load(it) } }

android {
    namespace = "site.allabina.app"
    compileSdk {
        version = release(36) { minorApiLevel = 1 }
    }

    defaultConfig {
        applicationId = "site.allabina.app"
        minSdk = 24
        targetSdk = 36
        // كلّ نسخة جديدة: زيد واحد لـversionCode وبدّل versionName (scripts/build-apk.mjs يقرا الزوز)
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        create("release") {
            if (keyFile.exists()) {
                storeFile = keyFile.resolveSibling(key.getProperty("storeFile"))
                storePassword = key.getProperty("storePassword")
                keyAlias = key.getProperty("keyAlias")
                keyPassword = key.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Google: يحلّ الموقع في Chrome كتطبيق (Trusted Web Activity) — الكاميرا، التحميل، الطباعة والدخول كيف Chrome
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
