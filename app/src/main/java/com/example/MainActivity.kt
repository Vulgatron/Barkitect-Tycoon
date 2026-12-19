package com.example

import android.annotation.SuppressLint
import android.app.GameManager
import android.app.GameState
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.hardware.display.DisplayManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.view.Display
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.example.web.BarkitectAssetInterceptor
import com.example.web.BarkitectNativeBridge
import com.example.web.ExportResultMessage
import com.example.web.GameStateHost
import com.example.web.LifecycleSaveCoordinator
import com.example.web.LifecycleSaveHost
import com.example.web.NativeSaveTelemetry
import com.example.web.SafExportCoordinator
import com.example.web.SafExportHost
import com.example.web.SaveFilePickerHost
import com.example.web.SaveJson
import com.example.web.UnifiedLoadResult
import com.example.web.UnifiedSaveStore
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * Fullscreen, offline, hardware-accelerated WebView host for Barkitect Tycoon.
 * Loads the exact same `/docs/` WebGL/JS engine and Forest-Glass UI as the GitHub Pages PWA
 * directly from packaged APK assets over a virtual HTTPS origin with zero network access.
 */
class MainActivity : ComponentActivity(), SaveFilePickerHost, GameStateHost {

    private var webView: WebView? = null
    private var nativeBridge: BarkitectNativeBridge? = null
    private var pageLoaded: Boolean = false
    private var latestInsets: Insets = Insets.NONE
    private var latestGameMode: String = GAME_MODE_STANDARD
    private var lastPushedGameMode: String? = null
    private var latestRefreshHz: Float = DEFAULT_REFRESH_HZ
    private var lastPushedRefreshHz: Float = -1f
    internal var lastReportedGameState: Pair<Boolean, String> = true to BarkitectNativeBridge.GAME_STATE_NONE
        private set
    internal var displayListenerRegistered: Boolean = false
        private set
    private var displayManager: DisplayManager? = null
    private val displayListener = object : DisplayManager.DisplayListener {
        override fun onDisplayAdded(displayId: Int) = Unit
        override fun onDisplayRemoved(displayId: Int) = Unit
        override fun onDisplayChanged(displayId: Int) {
            refreshGameModeAndDisplay(forcePush = false)
        }
    }
    private var backPressedCallback: OnBackPressedCallback? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val fileIoExecutor = Executors.newSingleThreadExecutor()

    private val lifecycleCoordinator: LifecycleSaveCoordinator by lazy {
        LifecycleSaveCoordinator(
            host = object : LifecycleSaveHost {
                override fun evaluateJs(script: String, onResult: (String?) -> Unit) {
                    val wv = webView
                    if (wv == null) {
                        onResult(null)
                        return
                    }
                    wv.evaluateJavascript(script) { value ->
                        onResult(value)
                    }
                }

                override fun getSaveTelemetry(): NativeSaveTelemetry =
                    nativeBridge?.getSaveTelemetry() ?: NativeSaveTelemetry()

                override fun scheduleTimeout(delayMs: Long, action: () -> Unit): () -> Unit {
                    val runnable = Runnable { action() }
                    mainHandler.postDelayed(runnable, delayMs)
                    return { mainHandler.removeCallbacks(runnable) }
                }

                override fun performSystemBackExit() {
                    runOnUiThread {
                        if (isFinishing || isDestroyed) return@runOnUiThread
                        backPressedCallback?.isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }

                override fun notifyExitFlushFailed(message: String, alreadyNotifiedByJs: Boolean) {
                    runOnUiThread {
                        if (isFinishing || isDestroyed) return@runOnUiThread
                        if (!alreadyNotifiedByJs) {
                            Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show()
                        }
                    }
                }
            }
        )
    }

    private val exportCoordinator: SafExportCoordinator by lazy {
        SafExportCoordinator(
            host = object : SafExportHost {
                override fun launchCreateDocument(suggestedFilename: String) {
                    exportSaveLauncher.launch(suggestedFilename)
                }

                override fun runIo(task: () -> Unit) {
                    fileIoExecutor.execute(task)
                }

                override fun loadCanonicalSave(): UnifiedLoadResult =
                    UnifiedSaveStore.loadOrMigrate(applicationContext)

                override fun writeUtf8ToUri(uri: Uri, utf8Payload: String) {
                    contentResolver.openOutputStream(uri, "wt")?.use { out ->
                        out.write(utf8Payload.toByteArray(Charsets.UTF_8))
                        out.flush()
                    } ?: error("Could not open selected file for writing.")
                }

                override fun resolveDisplayName(uri: Uri): String? =
                    this@MainActivity.resolveDisplayName(uri)

                override fun deliverExportResultToWeb(result: ExportResultMessage) {
                    dispatchExportResult(
                        ok = result.ok,
                        cancelled = result.cancelled,
                        message = result.message
                    )
                }
            }
        )
    }

    private val exportSaveLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        exportCoordinator.onPickerResult(uri)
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
        exportCoordinator.restoreInstanceState(savedInstanceState)

        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        configureDisplayCutoutMode()
        applyImmersiveSystemBars()
        registerDisplayRefreshListener()
        latestGameMode = queryAndroidGameMode()
        latestRefreshHz = queryDisplayRefreshRateHz()
        applyAndroidGameState(
            isLoading = true,
            mode = BarkitectNativeBridge.GAME_STATE_NONE,
            force = true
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
                    refreshGameModeAndDisplay(forcePush = true)
                    exportCoordinator.onPageLoaded()
                }
            }
        }

        val bridge = BarkitectNativeBridge(this, wv, this, this)
        nativeBridge = bridge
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

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        exportCoordinator.saveInstanceState(outState)
    }

    override fun launchExportSavePicker(suggestedFilename: String, jsonPayload: String) {
        exportCoordinator.startExport(suggestedFilename, jsonPayload)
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
                lifecycleCoordinator.onBackPressed(
                    pageLoaded = pageLoaded,
                    webViewAvailable = webView != null
                )
            }
        }
        backPressedCallback = callback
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

    private fun configureDisplayCutoutMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
    }

    private fun applyImmersiveSystemBars() {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    private fun registerDisplayRefreshListener() {
        runCatching {
            val dm = getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager ?: return
            displayManager = dm
            dm.registerDisplayListener(displayListener, mainHandler)
            displayListenerRegistered = true
        }
    }

    private fun unregisterDisplayRefreshListener() {
        if (!displayListenerRegistered) return
        runCatching {
            displayManager?.unregisterDisplayListener(displayListener)
        }
        displayListenerRegistered = false
        displayManager = null
    }

    private fun queryDisplayRefreshRateHz(): Float {
        val raw = runCatching {
            val activeDisplay = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display
            } else {
                null
            } ?: (displayManager ?: getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager)
                ?.getDisplay(Display.DEFAULT_DISPLAY)
            activeDisplay?.refreshRate ?: DEFAULT_REFRESH_HZ
        }.getOrDefault(DEFAULT_REFRESH_HZ)
        return sanitizeRefreshRateHz(raw)
    }

    private fun queryAndroidGameMode(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return GAME_MODE_STANDARD
        return runCatching {
            val gameManager = getSystemService(GameManager::class.java)
            resolveGameModeName(gameManager?.gameMode ?: GameManager.GAME_MODE_UNSUPPORTED)
        }.getOrDefault(GAME_MODE_STANDARD)
    }

    private fun refreshGameModeAndDisplay(forcePush: Boolean) {
        latestGameMode = queryAndroidGameMode()
        latestRefreshHz = queryDisplayRefreshRateHz()
        if (!pageLoaded) return
        if (forcePush || latestGameMode != lastPushedGameMode) {
            lastPushedGameMode = latestGameMode
            pushGameModeToWeb(latestGameMode)
        }
        if (forcePush || abs(latestRefreshHz - lastPushedRefreshHz) >= 1f) {
            lastPushedRefreshHz = latestRefreshHz
            pushDisplayRefreshToWeb(latestRefreshHz)
        }
    }

    private fun pushGameModeToWeb(mode: String) {
        val wv = webView ?: return
        val modeLiteral = jsStringLiteral(mode)
        val js = """
            (function(){
                window.BarkitectGameMode = $modeLiteral;
                if (window.BarkitectGameModeBridge && window.BarkitectGameModeBridge.onGameModeChanged) {
                    window.BarkitectGameModeBridge.onGameModeChanged($modeLiteral);
                }
            })();
        """.trimIndent()
        wv.evaluateJavascript(js, null)
    }

    private fun pushDisplayRefreshToWeb(refreshHz: Float) {
        val wv = webView ?: return
        val hzLiteral = String.format(java.util.Locale.US, "%.2f", refreshHz)
        val js = """
            (function(){
                window.BarkitectDisplayRefreshHz = $hzLiteral;
                if (window.BarkitectGameModeBridge && window.BarkitectGameModeBridge.onDisplayRefreshChanged) {
                    window.BarkitectGameModeBridge.onDisplayRefreshChanged($hzLiteral);
                }
            })();
        """.trimIndent()
        wv.evaluateJavascript(js, null)
    }

    override fun onWebGameStateChanged(isLoading: Boolean, mode: String) {
        applyAndroidGameState(isLoading = isLoading, mode = mode, force = false)
    }

    private fun applyAndroidGameState(isLoading: Boolean, mode: String, force: Boolean) {
        val normalized = BarkitectNativeBridge.normalizeGameStateMode(mode)
        val next = isLoading to normalized
        if (!force && next == lastReportedGameState) return
        lastReportedGameState = next
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            setPlatformGameStateApi33(isLoading = isLoading, mode = normalized)
        }
    }

    @RequiresApi(Build.VERSION_CODES.TIRAMISU)
    private fun setPlatformGameStateApi33(isLoading: Boolean, mode: String) {
        runCatching {
            val gameManager = getSystemService(GameManager::class.java) ?: return
            val stateMode = resolveGameStateModeApi33(mode)
            gameManager.setGameState(GameState(isLoading, stateMode))
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveSystemBars()
            refreshGameModeAndDisplay(forcePush = false)
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        applyImmersiveSystemBars()
        refreshGameModeAndDisplay(forcePush = false)
        webView?.let { wv ->
            ViewCompat.requestApplyInsets(wv)
        }
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveSystemBars()
        refreshGameModeAndDisplay(forcePush = false)
        applyAndroidGameState(
            isLoading = lastReportedGameState.first,
            mode = lastReportedGameState.second,
            force = true
        )
        webView?.onResume()
        webView?.resumeTimers()
        lifecycleCoordinator.onResume(pageLoaded)
    }

    override fun onPause() {
        lifecycleCoordinator.onPause(pageLoaded = pageLoaded, isFinishing = isFinishing)
        webView?.onPause()
        super.onPause()
    }

    override fun onStop() {
        lifecycleCoordinator.onStop(pageLoaded = pageLoaded, isFinishing = isFinishing)
        super.onStop()
    }

    override fun onDestroy() {
        unregisterDisplayRefreshListener()
        lifecycleCoordinator.onDestroy()
        fileIoExecutor.shutdown()
        val wv = webView
        webView = null
        nativeBridge = null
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
        private const val DEFAULT_REFRESH_HZ = 60f
        internal const val GAME_MODE_STANDARD = "standard"
        internal const val GAME_MODE_PERFORMANCE = "performance"
        internal const val GAME_MODE_BATTERY = "battery"
        internal const val GAME_MODE_CUSTOM = "custom"
        internal const val GAME_MODE_UNSUPPORTED = "unsupported"
        // GameManager.GAME_MODE_CUSTOM (API 34 / Android 14 = 4)
        private const val GAME_MODE_CUSTOM_CODE = 4

        internal fun resolveGameModeName(mode: Int): String = when (mode) {
            GameManager.GAME_MODE_PERFORMANCE -> GAME_MODE_PERFORMANCE
            GameManager.GAME_MODE_BATTERY -> GAME_MODE_BATTERY
            GameManager.GAME_MODE_STANDARD -> GAME_MODE_STANDARD
            GAME_MODE_CUSTOM_CODE -> GAME_MODE_CUSTOM
            else -> GAME_MODE_UNSUPPORTED
        }

        internal fun sanitizeRefreshRateHz(rawHz: Float): Float =
            if (rawHz.isFinite() && rawHz in 24f..240f) rawHz else DEFAULT_REFRESH_HZ

        @RequiresApi(Build.VERSION_CODES.TIRAMISU)
        internal fun resolveGameStateModeApi33(mode: String): Int = when (
            BarkitectNativeBridge.normalizeGameStateMode(mode)
        ) {
            BarkitectNativeBridge.GAME_STATE_GAMEPLAY_INTERRUPTIBLE ->
                GameState.MODE_GAMEPLAY_INTERRUPTIBLE
            else -> GameState.MODE_NONE
        }
    }
}
