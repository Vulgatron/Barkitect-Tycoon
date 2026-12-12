package com.example

import android.annotation.SuppressLint
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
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
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.example.web.BarkitectAssetInterceptor
import com.example.web.BarkitectNativeBridge
import com.example.web.SaveFilePickerHost
import com.example.web.SaveJson
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/**
 * Fullscreen, offline, hardware-accelerated WebView host for Barkitect Tycoon.
 * Loads the exact same `/docs/` WebGL/JS engine and Forest-Glass UI as the GitHub Pages PWA
 * directly from packaged APK assets over a virtual HTTPS origin with zero network access.
 */
class MainActivity : ComponentActivity(), SaveFilePickerHost {

    private var webView: WebView? = null
    private var pageLoaded: Boolean = false
    private var latestInsets: Insets = Insets.NONE
    private var pendingExportJson: String? = null
    private val fileIoExecutor = Executors.newSingleThreadExecutor()

    private val exportSaveLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        val payload = pendingExportJson
        pendingExportJson = null
        if (uri == null) {
            dispatchExportResult(ok = false, cancelled = true, message = "Export cancelled.")
            return@registerForActivityResult
        }
        if (payload.isNullOrBlank()) {
            dispatchExportResult(ok = false, cancelled = false, message = "No save data available to export.")
            return@registerForActivityResult
        }
        fileIoExecutor.execute {
            val outcome = runCatching {
                contentResolver.openOutputStream(uri, "wt")?.use { out ->
                    out.write(payload.toByteArray(Charsets.UTF_8))
                    out.flush()
                } ?: error("Could not open selected file for writing.")
            }
            if (outcome.isSuccess) {
                val name = resolveDisplayName(uri) ?: "save file"
                dispatchExportResult(ok = true, cancelled = false, message = "Exported save to $name.")
            } else {
                dispatchExportResult(
                    ok = false,
                    cancelled = false,
                    message = "Could not export save file. Please choose another location."
                )
            }
        }
    }

    private val importSaveLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri == null) {
            dispatchImportResult(
                ok = false,
                cancelled = true,
                rawJson = "",
                displayName = "",
                errorMessage = "Import cancelled."
            )
            return@registerForActivityResult
        }
        fileIoExecutor.execute {
            val displayName = resolveDisplayName(uri) ?: "selected file"
            val outcome = runCatching {
                readLimitedUtf8(uri, MAX_IMPORT_BYTES)
            }
            if (outcome.isSuccess) {
                dispatchImportResult(
                    ok = true,
                    cancelled = false,
                    rawJson = outcome.getOrThrow(),
                    displayName = displayName,
                    errorMessage = ""
                )
            } else {
                val reason = outcome.exceptionOrNull()?.message
                    ?: "Could not read the selected file."
                dispatchImportResult(
                    ok = false,
                    cancelled = false,
                    rawJson = "",
                    displayName = displayName,
                    errorMessage = reason
                )
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled", "SourceLockedOrientationActivity")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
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

        val bridge = BarkitectNativeBridge(this, wv, this)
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

    override fun launchExportSavePicker(suggestedFilename: String, jsonPayload: String) {
        pendingExportJson = jsonPayload
        runCatching {
            exportSaveLauncher.launch(suggestedFilename)
        }.onFailure {
            pendingExportJson = null
            dispatchExportResult(
                ok = false,
                cancelled = false,
                message = "Could not open file picker for export."
            )
        }
    }

    override fun launchImportSavePicker() {
        runCatching {
            importSaveLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
        }.onFailure {
            dispatchImportResult(
                ok = false,
                cancelled = false,
                rawJson = "",
                displayName = "",
                errorMessage = "Could not open file picker for import."
            )
        }
    }

    private fun readLimitedUtf8(uri: Uri, maxBytes: Int): String {
        val stream = contentResolver.openInputStream(uri)
            ?: throw IllegalStateException("Could not open the selected file.")
        stream.use { input ->
            val buffer = ByteArray(8192)
            val output = ByteArrayOutputStream()
            var total = 0
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                total += read
                if (total > maxBytes) {
                    throw IllegalArgumentException("Selected file is too large to be a Barkitect save.")
                }
                output.write(buffer, 0, read)
            }
            return output.toString(Charsets.UTF_8.name())
        }
    }

    private fun resolveDisplayName(uri: Uri): String? = runCatching {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) cursor.getString(idx)?.takeIf { it.isNotBlank() } else null
            } else {
                null
            }
        }
    }.getOrNull()

    private fun dispatchExportResult(ok: Boolean, cancelled: Boolean, message: String) {
        val msgLiteral = jsStringLiteral(message)
        val js = "if(window.BarkitectSaveBridge && window.BarkitectSaveBridge.onExportResult){ window.BarkitectSaveBridge.onExportResult($ok, $cancelled, $msgLiteral); }"
        runOnUiThread {
            webView?.evaluateJavascript(js, null)
        }
    }

    private fun dispatchImportResult(
        ok: Boolean,
        cancelled: Boolean,
        rawJson: String,
        displayName: String,
        errorMessage: String
    ) {
        val rawLiteral = jsStringLiteral(rawJson)
        val nameLiteral = jsStringLiteral(displayName)
        val errLiteral = jsStringLiteral(errorMessage)
        val js = "if(window.BarkitectSaveBridge && window.BarkitectSaveBridge.onImportResult){ window.BarkitectSaveBridge.onImportResult($ok, $cancelled, $rawLiteral, $nameLiteral, $errLiteral); }"
        runOnUiThread {
            webView?.evaluateJavascript(js, null)
        }
    }

    private fun jsStringLiteral(value: String): String {
        val sb = StringBuilder(value.length + 16)
        SaveJson.writeString(sb, value)
        return sb.toString()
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

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        webView?.let { wv ->
            ViewCompat.requestApplyInsets(wv)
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
        fileIoExecutor.shutdownNow()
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

    companion object {
        private const val MAX_IMPORT_BYTES = 12 * 1024 * 1024 // 12 MB safety cap
    }
}
