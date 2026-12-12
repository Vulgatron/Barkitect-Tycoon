package com.example

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.example.web.BarkitectAssetInterceptor
import com.example.web.BarkitectNativeBridge

/**
 * Fullscreen, offline, hardware-accelerated WebView host for Barkitect Tycoon.
 * Loads the exact same `/docs/` WebGL/JS engine and Forest-Glass UI as the GitHub Pages PWA
 * directly from packaged APK assets over a virtual HTTPS origin with zero network access.
 */
class MainActivity : ComponentActivity() {

    private var webView: WebView? = null
    private var pageLoaded: Boolean = false
    private var latestInsets: Insets = Insets.NONE

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        val assetInterceptor = BarkitectAssetInterceptor(applicationContext)
        val wv = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0B1F16"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isHapticFeedbackEnabled = true

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                mediaPlaybackRequiresUserGesture = false
                displayZoomControls = false
                builtInZoomControls = false
                setSupportZoom(false)
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_NO_CACHE
            }

            clearCache(true)
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(msg: android.webkit.ConsoleMessage?): Boolean {
                    if (msg != null && msg.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
                        android.util.Log.e("BarkitectWeb", "${msg.message()} (${msg.sourceId()}:${msg.lineNumber()})")
                    }
                    return super.onConsoleMessage(msg)
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    if (request == null) return null
                    return assetInterceptor.intercept(request)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val host = request?.url?.host ?: return true
                    return !host.equals(BarkitectAssetInterceptor.VIRTUAL_HOST, ignoreCase = true)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    pageLoaded = true
                    pushSafeAreaInsetsToWeb(latestInsets)
                }
            }
        }

        val bridge = BarkitectNativeBridge(this, wv)
        wv.addJavascriptInterface(bridge, "BarkitectNative")

        ViewCompat.setOnApplyWindowInsetsListener(wv) { _, windowInsets ->
            val combined = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            latestInsets = combined
            if (pageLoaded) {
                pushSafeAreaInsetsToWeb(combined)
            }
            windowInsets
        }

        webView = wv
        setContentView(wv)
        ViewCompat.requestApplyInsets(wv)

        registerBackHandler()
        wv.loadUrl(BarkitectAssetInterceptor.ENTRY_URL)
    }

    private fun registerBackHandler() {
        val callback = object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = webView
                if (wv == null || !pageLoaded) {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    return
                }
                wv.evaluateJavascript(
                    "(function(){ return !!(window.BarkitectApp && window.BarkitectApp.handleAndroidBack()); })()"
                ) { result ->
                    if (result != "true") {
                        flushSaveSync()
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        }
        onBackPressedDispatcher.addCallback(this, callback)
    }

    private fun pushSafeAreaInsetsToWeb(insets: Insets) {
        val wv = webView ?: return
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        val top = insets.top / density
        val bottom = insets.bottom / density
        val left = insets.left / density
        val right = insets.right / density
        val js = """
            (function(){
                var s = document.documentElement.style;
                s.setProperty('--android-inset-top', '${String.format(java.util.Locale.US, "%.2f", top)}px');
                s.setProperty('--android-inset-bottom', '${String.format(java.util.Locale.US, "%.2f", bottom)}px');
                s.setProperty('--android-inset-left', '${String.format(java.util.Locale.US, "%.2f", left)}px');
                s.setProperty('--android-inset-right', '${String.format(java.util.Locale.US, "%.2f", right)}px');
            })();
        """.trimIndent()
        wv.evaluateJavascript(js, null)
    }

    private fun flushSaveSync() {
        val wv = webView ?: return
        if (pageLoaded) {
            wv.evaluateJavascript(
                "if(window.BarkitectApp && window.BarkitectApp.flushSave){ window.BarkitectApp.flushSave(); }",
                null
            )
        }
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        webView?.resumeTimers()
        if (pageLoaded) {
            webView?.evaluateJavascript(
                "if(window.BarkitectApp && window.BarkitectApp.setPaused){ window.BarkitectApp.setPaused(false); }",
                null
            )
        }
    }

    override fun onPause() {
        flushSaveSync()
        if (pageLoaded) {
            webView?.evaluateJavascript(
                "if(window.BarkitectApp && window.BarkitectApp.setPaused){ window.BarkitectApp.setPaused(true); }",
                null
            )
        }
        webView?.onPause()
        super.onPause()
    }

    override fun onStop() {
        flushSaveSync()
        super.onStop()
    }

    override fun onDestroy() {
        val wv = webView
        webView = null
        if (wv != null) {
            wv.removeJavascriptInterface("BarkitectNative")
            (wv.parent as? ViewGroup)?.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        super.onDestroy()
    }
}
