# Project-specific ProGuard / R8 rules for Barkitect Tycoon.
# Release minification remains disabled in app/build.gradle.kts; these narrow keep rules
# protect WebView JavaScript bridge bindings if R8 is enabled in a future release.

# Preserve runtime annotations (specifically @android.webkit.JavascriptInterface)
# inspected by Android WebView at runtime when exposing Kotlin methods to JavaScript.
-keepattributes *Annotation*

# Preserve BarkitectNativeBridge (bound as window.BarkitectNative) and strictly its
# @JavascriptInterface-annotated entry points without keeping unrelated classes or helpers.
-keep class com.example.web.BarkitectNativeBridge
-keepclassmembers class com.example.web.BarkitectNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
