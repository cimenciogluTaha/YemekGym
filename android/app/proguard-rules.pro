# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ─── YemekGym ────────────────────────────────────────────────
# Capacitor eklentileri adla ve yansımayla çağrılır: sınıflar ve @PluginMethod yöntemleri korunmalı
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public <methods>;
    public <init>(...);
}
-keep public class * extends com.getcapacitor.Plugin { *; }
# Uygulamanın kendi yerel kodu (widget, köprü eklentisi, MainActivity) — küçük, tamamen koru
-keep class com.yemekgym.app.** { *; }
# WebView'e açılan JavaScript arayüzleri
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
# Eklentilerin yerel paketleri (bildirim ayrıntıları JSON ↔ sınıf dönüşümü, zamanlayıcı alıcıları vb. yansıma kullanır)
-keep class com.capacitorjs.plugins.** { *; }
-keep class com.getcapacitor.community.** { *; }
-keep class io.capawesome.capacitorjs.plugins.** { *; }
-keep class app.capgo.plugin.** { *; }
-keep class ee.forgr.capacitor.** { *; }
# Health Connect ve Google kimlik kitaplıkları
-keep class androidx.health.connect.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-dontwarn com.google.android.libraries.identity.googleid.**
