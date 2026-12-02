import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.tsudev.laban"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.tsudev.laban"
        // minSdk 26 (Android 8.0) - QUYET_DINH Q50 (R3a MobSF): Android 7.x hết vá bảo mật -> MobSF High
        // "vulnerable unpatched Android version". Không hạ lại mà không ghi QUYET_DINH.
        minSdk = maxOf(26, flutter.minSdkVersion)
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // Ba flavor cài song song được trên một máy (QUYET_DINH Q20).
    flavorDimensions += "env"
    productFlavors {
        create("dev") {
            dimension = "env"
            applicationIdSuffix = ".dev"
            manifestPlaceholders["appName"] = "La bàn DEV"
            // M2b (Q66): quyền signature chung hai app + gói app kia (<queries>).
            manifestPlaceholders["quyenChuyenPro"] = "com.tsudev.laban.dev.permission.CHUYEN_PRO"
            manifestPlaceholders["goiKia"] = "com.tsudev.laban.pro.dev"
        }
        create("staging") {
            dimension = "env"
            applicationIdSuffix = ".stg"
            manifestPlaceholders["appName"] = "La bàn STG"
            // M2b (Q66): quyền signature chung hai app + gói app kia (<queries>).
            manifestPlaceholders["quyenChuyenPro"] = "com.tsudev.laban.stg.permission.CHUYEN_PRO"
            manifestPlaceholders["goiKia"] = "com.tsudev.laban.pro.stg"
        }
        create("prod") {
            dimension = "env"
            manifestPlaceholders["appName"] = "La bàn"
            // M2b (Q66): quyền signature chung hai app + gói app kia (<queries>).
            manifestPlaceholders["quyenChuyenPro"] = "com.tsudev.laban.permission.CHUYEN_PRO"
            manifestPlaceholders["goiKia"] = "com.tsudev.laban.pro"
        }
    }

    // Nén thư viện native trong APK: tệp tải trực tiếp (Q34) nhỏ đi gần một nửa; bản Play (AAB) do Play tự tối ưu.
    packaging {
        jniLibs {
            useLegacyPackaging = true
            // --target-platform chỉ lọc libflutter/libapp; thư viện native của plugin (freeRASP libts.so ~13 MB nén mỗi ABI)
            // vẫn đủ 3 ABI. Flutter ghi đè ndk.abiFilters nên loại ABI thừa ở bước đóng gói.
            (project.findProperty("target-platform") as String?)?.let { tp ->
                val abi = mapOf("android-arm" to "armeabi-v7a", "android-arm64" to "arm64-v8a", "android-x64" to "x86_64")
                val giu = tp.split(",").mapNotNull { abi[it.trim()] }.toSet()
                if (giu.isNotEmpty()) (abi.values - giu).forEach { excludes += "lib/$it/**" }
            }
        }
    }

    // Khoá upload (QUYET_DINH Q34) nằm NGOÀI repo: LA_BAN_KEY_PROPERTIES hoặc ~/.config/la-ban/android/key.properties.
    // Không có tệp (máy khác / CI) -> bản release ký debug, chỉ dùng thử cục bộ; script phát hành bắt buộc có khoá.
    // MH1 (02/12/2026): mật khẩu KHÔNG nằm cạnh keystore - biến môi trường LA_BAN_STORE_PASSWORD / LA_BAN_KEY_PASSWORD hoặc
    // tệp KEY=VALUE LA_BAN_ANDROID_ENV (mặc định ~/.config/tsumind/app-la-ban-android.env, 600). key.properties chỉ còn storeFile + keyAlias.
    val nha = System.getProperty("user.home")
    val tepKhoa = file(System.getenv("LA_BAN_KEY_PROPERTIES") ?: "$nha/.config/la-ban/android/key.properties")
    val khoa = Properties().apply { if (tepKhoa.isFile) tepKhoa.inputStream().use { load(it) } }
    val tepMatKhau = file(System.getenv("LA_BAN_ANDROID_ENV") ?: "$nha/.config/tsumind/app-la-ban-android.env")
    val matKhau = Properties().apply { if (tepMatKhau.isFile) tepMatKhau.inputStream().use { load(it) } }
    fun docMatKhau(bien: String, cu: String): String? =
        System.getenv(bien) ?: matKhau.getProperty(bien)?.trim()?.removeSurrounding("'") ?: khoa.getProperty(cu)
    signingConfigs {
        if (khoa.getProperty("storeFile") != null) {
            create("upload") {
                storeFile = file(khoa.getProperty("storeFile"))
                storePassword = docMatKhau("LA_BAN_STORE_PASSWORD", "storePassword")
                keyAlias = khoa.getProperty("keyAlias")
                keyPassword = docMatKhau("LA_BAN_KEY_PASSWORD", "keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("upload") ?: signingConfigs.getByName("debug")
            // SEC-APP APP-01 / APP-06: R8 (AGP 9 mặc định full mode) + thu gọn tài nguyên; release không debuggable.
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
