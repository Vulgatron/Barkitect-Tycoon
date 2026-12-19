package com.example

import android.app.GameManager
import android.app.GameState
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Looper
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.test.core.app.ApplicationProvider
import com.example.web.BarkitectAssetInterceptor
import com.example.web.BarkitectNativeBridge
import com.example.web.GameStateHost
import com.example.web.LegacyAndroidSaveMigrator
import com.example.web.PlatformSaveFileOps
import com.example.web.SaveJson
import com.example.web.SaveValidation
import com.example.web.UnifiedSaveStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.w3c.dom.Element
import org.xmlpull.v1.XmlPullParser
import java.io.File
import java.lang.reflect.Modifier
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Batch 2 Android & WebView hardening regression tests.
 *
 * NOTE: These tests validate AndroidManifest wiring, parse and evaluate the actual Android
 * Auto Backup (`backup_rules.xml`) and Data Extraction (`data_extraction_rules.xml`) XML rules
 * against Android's allowlist/exclude semantics, and verify ProGuard/R8 bridge rules and build
 * settings. They do NOT execute live Google Cloud Backup or physical device-to-device transport.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AndroidHardeningConfigTest {

    private data class BackupRule(val domain: String, val path: String)

    private data class BackupSection(
        val includes: List<BackupRule>,
        val excludes: List<BackupRule>
    ) {
        /**
         * Evaluates Android's FullBackup.BackupScheme allowlist/exclude resolution:
         * - When at least one <include> is declared, ONLY paths matched by an <include> are candidates.
         * - Any path matched by an <exclude> is excluded.
         * - Paths use exact file or directory-prefix matching (no glob wildcards).
         */
        fun isIncluded(domain: String, relativePath: String): Boolean {
            val normalizedPath = normalize(relativePath)
            val includedByRule = if (includes.isEmpty()) {
                true
            } else {
                includes.any { it.domain == domain && matchesPath(it.path, normalizedPath) }
            }
            if (!includedByRule) return false
            val excludedByRule = excludes.any { it.domain == domain && matchesPath(it.path, normalizedPath) }
            return !excludedByRule
        }

        private fun normalize(path: String): String =
            path.trim().trimStart('/').removePrefix("./")

        private fun matchesPath(rulePath: String, candidatePath: String): Boolean {
            val r = normalize(rulePath)
            if (r == "." || r.isEmpty()) return true
            if (candidatePath == r) return true
            val dirPrefix = if (r.endsWith("/")) r else "$r/"
            return candidatePath.startsWith(dirPrefix)
        }
    }

    private val validAndroidBackupDomains = setOf(
        "file",
        "database",
        "sharedpref",
        "external",
        "root",
        "device_file",
        "device_database",
        "device_sharedpref",
        "device_root"
    )

    private fun locateAppModuleDir(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        if (File(cwd, "proguard-rules.pro").isFile) return cwd
        val nested = File(cwd, "app")
        if (File(nested, "proguard-rules.pro").isFile) return nested
        error("Could not locate Android app module directory from ${cwd.absolutePath}")
    }

    private fun parseXmlRoot(file: File): Element {
        assertTrue("Expected XML file to exist: ${file.path}", file.isFile)
        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = true
        }
        val doc = factory.newDocumentBuilder().parse(file)
        doc.documentElement.normalize()
        return doc.documentElement
    }

    private fun parseRulesFromContainer(container: Element): BackupSection {
        val includes = mutableListOf<BackupRule>()
        val excludes = mutableListOf<BackupRule>()
        val children = container.childNodes
        for (i in 0 until children.length) {
            val node = children.item(i)
            if (node !is Element) continue
            val tag = node.tagName
            assertTrue(
                "Unexpected child element <$tag> inside <${container.tagName}>",
                tag == "include" || tag == "exclude"
            )
            val domain = node.getAttribute("domain").trim()
            val path = node.getAttribute("path").trim()
            assertTrue("Invalid Android backup domain '$domain' in <$tag>", domain in validAndroidBackupDomains)
            assertTrue("Blank path attribute in <$tag domain=\"$domain\">", path.isNotEmpty())
            assertFalse("Android backup rules do not support glob wildcards: '$path'", path.contains("*"))
            val rule = BackupRule(domain, path)
            if (tag == "include") includes.add(rule) else excludes.add(rule)
        }
        return BackupSection(includes = includes, excludes = excludes)
    }

    private fun allTempAndParkedSaveFiles(): List<String> {
        val park = PlatformSaveFileOps.LEGACY_PARK_SUFFIX
        return listOf(
            UnifiedSaveStore.UNIFIED_TEMP_FILE,
            UnifiedSaveStore.UNIFIED_TEMP_CHECKSUM_FILE,
            UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE,
            UnifiedSaveStore.UNIFIED_BACKUP_TEMP_CHECKSUM_FILE,
            UnifiedSaveStore.UNIFIED_BACKUP_2_TEMP_FILE,
            UnifiedSaveStore.UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE,
            UnifiedSaveStore.UNIFIED_RECOVER_TEMP_FILE,
            UnifiedSaveStore.UNIFIED_RECOVER_TEMP_CHECKSUM_FILE,
            "${UnifiedSaveStore.UNIFIED_SAVE_FILE}$park",
            "${UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE}$park",
            "${UnifiedSaveStore.UNIFIED_BACKUP_FILE}$park",
            "${UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE}$park",
            "${UnifiedSaveStore.UNIFIED_BACKUP_2_FILE}$park",
            "${UnifiedSaveStore.UNIFIED_BACKUP_2_CHECKSUM_FILE}$park"
        )
    }

    private fun assertCommonExclusions(section: BackupSection, scopeName: String) {
        // Older second backup generation & obsolete legacy files must be excluded
        val obsoleteFiles = listOf(
            UnifiedSaveStore.UNIFIED_BACKUP_2_FILE,
            UnifiedSaveStore.UNIFIED_BACKUP_2_CHECKSUM_FILE,
            UnifiedSaveStore.LEGACY_SAVE_FILE,
            UnifiedSaveStore.LEGACY_BACKUP_FILE
        )
        for (file in obsoleteFiles) {
            assertFalse("$scopeName must exclude obsolete file $file", section.isIncluded("file", file))
        }

        // All staging/temporary and API 24-25 parked files must be excluded
        for (tmp in allTempAndParkedSaveFiles()) {
            assertFalse("$scopeName must exclude temporary/parked file $tmp", section.isIncluded("file", tmp))
        }

        // WebView internal state & unrelated transient app data must be excluded
        val webViewAndTransientPaths = listOf(
            "root" to "app_webview",
            "root" to "app_webview/Default/Local Storage/leveldb/000003.log",
            "root" to "app_webview/Default/Web Data",
            "root" to "app_textures/shader.bin",
            "sharedpref" to "WebViewChromiumPrefs.xml",
            "database" to "webview.db",
            "external" to "transient.tmp",
            "file" to "unrelated_cache.bin"
        )
        for ((domain, path) in webViewAndTransientPaths) {
            assertFalse(
                "$scopeName must exclude WebView/transient data ($domain:$path)",
                section.isIncluded(domain, path)
            )
        }
    }

    @Test
    fun `AndroidManifest enables allowBackup and wires both backup XML resources`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertTrue(
            "android:allowBackup must remain true in compiled manifest",
            (context.applicationInfo.flags and ApplicationInfo.FLAG_ALLOW_BACKUP) != 0
        )

        val manifestFile = File(locateAppModuleDir(), "src/main/AndroidManifest.xml")
        val manifestRoot = parseXmlRoot(manifestFile)
        val appNodes = manifestRoot.getElementsByTagName("application")
        assertEquals(1, appNodes.length)
        val appEl = appNodes.item(0) as Element
        val androidNs = "http://schemas.android.com/apk/res/android"
        assertEquals("true", appEl.getAttributeNS(androidNs, "allowBackup"))
        assertEquals("@xml/backup_rules", appEl.getAttributeNS(androidNs, "fullBackupContent"))
        assertEquals("@xml/data_extraction_rules", appEl.getAttributeNS(androidNs, "dataExtractionRules"))

        // Verify both XML resources compile and parse cleanly in the Android resource table
        context.resources.getXml(R.xml.backup_rules).use { parser ->
            var event = parser.eventType
            while (event != XmlPullParser.START_TAG && event != XmlPullParser.END_DOCUMENT) {
                event = parser.next()
            }
            assertEquals("full-backup-content", parser.name)
        }
        context.resources.getXml(R.xml.data_extraction_rules).use { parser ->
            var event = parser.eventType
            while (event != XmlPullParser.START_TAG && event != XmlPullParser.END_DOCUMENT) {
                event = parser.next()
            }
            assertEquals("data-extraction-rules", parser.name)
        }
    }

    @Test
    fun `backup_rules xml uses valid API 24-30 schema and includes only canonical save and checksum`() {
        val file = File(locateAppModuleDir(), "src/main/res/xml/backup_rules.xml")
        val root = parseXmlRoot(file)
        assertEquals("full-backup-content", root.tagName)

        val section = parseRulesFromContainer(root)
        assertTrue("backup_rules.xml must use explicit allowlist <include> rules", section.includes.isNotEmpty())

        // Canonical unified save JSON + SHA-256 sidecar must both be included
        assertTrue(section.isIncluded("file", UnifiedSaveStore.UNIFIED_SAVE_FILE))
        assertTrue(section.isIncluded("file", UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE))

        // Cloud backup (25 MB quota) excludes .bak backup generation to avoid quota overflow with large saves
        assertFalse(section.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_FILE))
        assertFalse(section.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE))

        assertCommonExclusions(section, "backup_rules.xml (API 24-30)")
    }

    @Test
    fun `data_extraction_rules xml uses valid API 31+ schema for cloud-backup and device-transfer`() {
        val file = File(locateAppModuleDir(), "src/main/res/xml/data_extraction_rules.xml")
        val root = parseXmlRoot(file)
        assertEquals("data-extraction-rules", root.tagName)

        val sectionsByName = mutableMapOf<String, Element>()
        val children = root.childNodes
        for (i in 0 until children.length) {
            val node = children.item(i)
            if (node is Element) {
                assertTrue(
                    "Unexpected top-level element <${node.tagName}> in data_extraction_rules.xml",
                    node.tagName == "cloud-backup" || node.tagName == "device-transfer"
                )
                assertFalse("Duplicate <${node.tagName}> section", sectionsByName.containsKey(node.tagName))
                sectionsByName[node.tagName] = node
            }
        }
        val cloudEl = sectionsByName["cloud-backup"]
        val transferEl = sectionsByName["device-transfer"]
        assertNotNull("<cloud-backup> section must be defined explicitly", cloudEl)
        assertNotNull("<device-transfer> section must be defined explicitly", transferEl)

        // Cloud backup: canonical save + checksum only (matches API 24-30 intent and respects 25 MB quota)
        val cloud = parseRulesFromContainer(cloudEl!!)
        assertTrue("cloud-backup must use explicit allowlist <include> rules", cloud.includes.isNotEmpty())
        assertTrue(cloud.isIncluded("file", UnifiedSaveStore.UNIFIED_SAVE_FILE))
        assertTrue(cloud.isIncluded("file", UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE))
        assertFalse(cloud.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_FILE))
        assertFalse(cloud.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE))
        assertCommonExclusions(cloud, "data_extraction_rules.xml <cloud-backup>")

        // Device-to-device transfer: canonical pair + primary .bak pair (torn-pair fallback without cloud quota cap)
        val transfer = parseRulesFromContainer(transferEl!!)
        assertTrue("device-transfer must use explicit allowlist <include> rules", transfer.includes.isNotEmpty())
        assertTrue(transfer.isIncluded("file", UnifiedSaveStore.UNIFIED_SAVE_FILE))
        assertTrue(transfer.isIncluded("file", UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE))
        assertTrue(transfer.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_FILE))
        assertTrue(transfer.isIncluded("file", UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE))
        assertCommonExclusions(transfer, "data_extraction_rules.xml <device-transfer>")
    }

    @Test
    fun `proguard rules narrowly protect all JavascriptInterface bridge methods while minification stays disabled`() {
        // 1. Inspect actual runtime reflection surface of BarkitectNativeBridge & other app classes
        val jsMethods = BarkitectNativeBridge::class.java.declaredMethods
            .filter { it.isAnnotationPresent(JavascriptInterface::class.java) }
        val expectedBridgeMethods = setOf(
            "isNativeBridgeReady",
            "loadInitialSaveJson",
            "loadInitialSaveEnvelope",
            "saveUnifiedJson",
            "saveUnifiedJsonWithForce",
            "resetUnifiedSave",
            "exportSaveFile",
            "requestImportSaveFile",
            "haptic",
            "shareText",
            "reportGameState"
        )
        assertEquals(expectedBridgeMethods, jsMethods.map { it.name }.toSet())
        for (method in jsMethods) {
            assertTrue(
                "@JavascriptInterface method ${method.name} must be public",
                Modifier.isPublic(method.modifiers)
            )
        }

        // Confirm no other app classes declare @JavascriptInterface methods (no unprotected bridge classes)
        val nonBridgeClasses = listOf(
            MainActivity::class.java,
            BarkitectAssetInterceptor::class.java,
            LegacyAndroidSaveMigrator::class.java,
            UnifiedSaveStore::class.java,
            SaveJson::class.java,
            SaveValidation::class.java,
            PlatformSaveFileOps::class.java
        )
        for (clazz in nonBridgeClasses) {
            val found = clazz.declaredMethods.filter { it.isAnnotationPresent(JavascriptInterface::class.java) }
            assertTrue("Unexpected @JavascriptInterface method on ${clazz.name}", found.isEmpty())
        }

        // 2. Parse active (non-comment) rules in app/proguard-rules.pro
        val appDir = locateAppModuleDir()
        val proguardFile = File(appDir, "proguard-rules.pro")
        assertTrue(proguardFile.isFile)
        val activeRulesText = proguardFile.readLines()
            .map { it.substringBefore('#').trim() }
            .filter { it.isNotEmpty() }
            .joinToString("\n")

        assertTrue(
            "ProGuard must preserve runtime annotations for @JavascriptInterface",
            Regex("""(?m)^-keepattributes\s+.*\*Annotation\*""").containsMatchIn(activeRulesText)
        )
        assertTrue(
            "ProGuard must keep BarkitectNativeBridge class",
            Regex("""(?m)^-keep\s+class\s+com\.example\.web\.BarkitectNativeBridge\b""").containsMatchIn(activeRulesText)
        )
        assertTrue(
            "ProGuard must keep @JavascriptInterface methods on BarkitectNativeBridge",
            Regex(
                """-keepclassmembers\s+class\s+com\.example\.web\.BarkitectNativeBridge\s*\{\s*@android\.webkit\.JavascriptInterface\s+<methods>;\s*\}""",
                setOf(RegexOption.MULTILINE, RegexOption.DOT_MATCHES_ALL)
            ).containsMatchIn(activeRulesText)
        )

        // Verify rules remain narrow (no blanket package keeps or disabling shrinking/obfuscation)
        assertFalse("ProGuard rules must not use broad com.example.** wildcard keep", activeRulesText.contains("com.example.**"))
        assertFalse("ProGuard rules must not use broad com.example.web.* wildcard keep", activeRulesText.contains("com.example.web.*"))
        assertFalse("ProGuard rules must not disable shrinking globally", activeRulesText.contains("-dontshrink"))
        assertFalse("ProGuard rules must not disable obfuscation globally", activeRulesText.contains("-dontobfuscate"))
        assertFalse("ProGuard rules must not keep unrelated non-JS members with 'public *;'", activeRulesText.contains("public *;"))

        // 3. Verify release minification remains disabled in app/build.gradle.kts
        val gradleFile = File(appDir, "build.gradle.kts")
        val gradleText = gradleFile.readText()
        assertTrue(
            "Release buildType must keep isMinifyEnabled = false in Batch 2",
            Regex("""release\s*\{[^}]*isMinifyEnabled\s*=\s*false""", setOf(RegexOption.DOT_MATCHES_ALL))
                .containsMatchIn(gradleText)
        )
        assertFalse(
            "isMinifyEnabled = true must not be enabled in Batch 2",
            Regex("""isMinifyEnabled\s*=\s*true""").containsMatchIn(gradleText)
        )
        assertTrue(
            "Release buildType must retain proguard-rules.pro wiring",
            gradleText.contains("\"proguard-rules.pro\"")
        )
    }

    @Test
    fun `AndroidManifest declares native game classification and game_mode_config resource`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val appInfo = context.applicationInfo
        assertEquals(
            "Compiled ApplicationInfo.category must be CATEGORY_GAME for Samsung Game Booster & Android Game Mode",
            ApplicationInfo.CATEGORY_GAME,
            appInfo.category
        )
        @Suppress("DEPRECATION")
        assertTrue(
            "Compiled ApplicationInfo.FLAG_IS_GAME must be set for broad OEM game-launcher compatibility",
            (appInfo.flags and ApplicationInfo.FLAG_IS_GAME) != 0
        )

        val manifestFile = File(locateAppModuleDir(), "src/main/AndroidManifest.xml")
        val manifestRoot = parseXmlRoot(manifestFile)
        val appEl = manifestRoot.getElementsByTagName("application").item(0) as Element
        val androidNs = "http://schemas.android.com/apk/res/android"
        assertEquals("game", appEl.getAttributeNS(androidNs, "appCategory"))
        assertEquals("true", appEl.getAttributeNS(androidNs, "isGame"))

        val metaNodes = appEl.getElementsByTagName("meta-data")
        var foundGameModeMeta = false
        for (i in 0 until metaNodes.length) {
            val meta = metaNodes.item(i) as Element
            if (meta.getAttributeNS(androidNs, "name") == "android.game_mode_config") {
                assertEquals("@xml/game_mode_config", meta.getAttributeNS(androidNs, "resource"))
                foundGameModeMeta = true
            }
        }
        assertTrue("Manifest must declare android.game_mode_config meta-data", foundGameModeMeta)

        // Verify game_mode_config.xml compiles and enables both Battery and Performance modes
        val configFile = File(locateAppModuleDir(), "src/main/res/xml/game_mode_config.xml")
        val configRoot = parseXmlRoot(configFile)
        assertEquals("game-mode-config", configRoot.tagName)
        assertEquals("true", configRoot.getAttributeNS(androidNs, "supportsBatteryGameMode"))
        assertEquals("true", configRoot.getAttributeNS(androidNs, "supportsPerformanceGameMode"))

        context.resources.getXml(R.xml.game_mode_config).use { parser ->
            var event = parser.eventType
            while (event != XmlPullParser.START_TAG && event != XmlPullParser.END_DOCUMENT) {
                event = parser.next()
            }
            assertEquals("game-mode-config", parser.name)
        }
    }

    @Test
    fun `MainActivity configures immersive fullscreen, display cutout mode, GameManager mapping, and GameState lifecycle`() {
        assertEquals(
            MainActivity.GAME_MODE_PERFORMANCE,
            MainActivity.resolveGameModeName(GameManager.GAME_MODE_PERFORMANCE)
        )
        assertEquals(
            MainActivity.GAME_MODE_BATTERY,
            MainActivity.resolveGameModeName(GameManager.GAME_MODE_BATTERY)
        )
        assertEquals(
            MainActivity.GAME_MODE_STANDARD,
            MainActivity.resolveGameModeName(GameManager.GAME_MODE_STANDARD)
        )
        assertEquals(
            MainActivity.GAME_MODE_CUSTOM,
            MainActivity.resolveGameModeName(4) // GameManager.GAME_MODE_CUSTOM on API 34+
        )
        assertEquals(
            MainActivity.GAME_MODE_UNSUPPORTED,
            MainActivity.resolveGameModeName(GameManager.GAME_MODE_UNSUPPORTED)
        )
        assertEquals(
            MainActivity.GAME_MODE_UNSUPPORTED,
            MainActivity.resolveGameModeName(999)
        )

        // Refresh-rate sanitization accepts valid display rates and falls back to 60 Hz for invalid inputs
        assertEquals(30f, MainActivity.sanitizeRefreshRateHz(30f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(60f), 0.01f)
        assertEquals(90f, MainActivity.sanitizeRefreshRateHz(90f), 0.01f)
        assertEquals(120f, MainActivity.sanitizeRefreshRateHz(120f), 0.01f)
        assertEquals(144f, MainActivity.sanitizeRefreshRateHz(144f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(0f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(-60f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(10f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(500f), 0.01f)
        assertEquals(60f, MainActivity.sanitizeRefreshRateHz(Float.NaN), 0.01f)

        // Android 13+ GameState mode mapping and bridge normalization
        assertEquals(
            GameState.MODE_GAMEPLAY_INTERRUPTIBLE,
            MainActivity.resolveGameStateModeApi33("gameplay_interruptible")
        )
        assertEquals(
            GameState.MODE_GAMEPLAY_INTERRUPTIBLE,
            MainActivity.resolveGameStateModeApi33("  GAMEPLAY_INTERRUPTIBLE ")
        )
        assertEquals(GameState.MODE_NONE, MainActivity.resolveGameStateModeApi33("none"))
        assertEquals(GameState.MODE_NONE, MainActivity.resolveGameStateModeApi33(""))
        assertEquals(GameState.MODE_NONE, MainActivity.resolveGameStateModeApi33("unknown_mode"))

        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        try {
            assertEquals(
                "Park canvas must extend into display cutouts edge-to-edge on Android 11+",
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS,
                activity.window.attributes.layoutInDisplayCutoutMode
            )
            val insetsController = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
            assertEquals(
                "Immersive fullscreen must use transient swipe-to-reveal system bar behavior",
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE,
                insetsController.systemBarsBehavior
            )
            assertTrue(
                "DisplayListener must be registered during MainActivity.onCreate",
                activity.displayListenerRegistered
            )
            assertEquals(
                "MainActivity must report loading=true, mode=none on startup before WebView boot finishes",
                true to BarkitectNativeBridge.GAME_STATE_NONE,
                activity.lastReportedGameState
            )

            // Transition from boot loading -> active gameplay -> non-gameplay menu
            activity.onWebGameStateChanged(false, BarkitectNativeBridge.GAME_STATE_GAMEPLAY_INTERRUPTIBLE)
            assertEquals(
                false to BarkitectNativeBridge.GAME_STATE_GAMEPLAY_INTERRUPTIBLE,
                activity.lastReportedGameState
            )
            activity.onWebGameStateChanged(false, BarkitectNativeBridge.GAME_STATE_NONE)
            assertEquals(
                false to BarkitectNativeBridge.GAME_STATE_NONE,
                activity.lastReportedGameState
            )

            // Re-gaining focus (e.g., closing Samsung Game Booster overlay) & resume preserve Stage 1 fullscreen
            activity.onWindowFocusChanged(true)
            controller.pause().resume()
            assertEquals(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE,
                WindowCompat.getInsetsController(activity.window, activity.window.decorView).systemBarsBehavior
            )
            assertEquals(
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS,
                activity.window.attributes.layoutInDisplayCutoutMode
            )
        } finally {
            controller.pause().stop().destroy()
        }
        assertFalse(
            "DisplayListener must be unregistered in MainActivity.onDestroy",
            activity.displayListenerRegistered
        )
    }

    @Test
    fun `BarkitectNativeBridge reportGameState validates modes and dispatches to GameStateHost on UI thread`() {
        val activityController = Robolectric.buildActivity(android.app.Activity::class.java).setup()
        val activity = activityController.get()
        try {
            val webView = WebView(activity)
            val received = mutableListOf<Pair<Boolean, String>>()
            val host = object : GameStateHost {
                override fun onWebGameStateChanged(isLoading: Boolean, mode: String) {
                    received.add(isLoading to mode)
                }
            }
            val bridge = BarkitectNativeBridge(
                activity = activity,
                webView = webView,
                gameStateHost = host
            )

            bridge.reportGameState(true, "none")
            bridge.reportGameState(false, "GAMEPLAY_INTERRUPTIBLE")
            bridge.reportGameState(false, "invalid_value")
            shadowOf(Looper.getMainLooper()).idle()

            assertEquals(
                listOf(
                    true to BarkitectNativeBridge.GAME_STATE_NONE,
                    false to BarkitectNativeBridge.GAME_STATE_GAMEPLAY_INTERRUPTIBLE,
                    false to BarkitectNativeBridge.GAME_STATE_NONE
                ),
                received
            )
        } finally {
            activityController.pause().stop().destroy()
        }
    }

    @Test
    fun `MainActivity enforces API 31 GameManager and API 33 GameState guards with safe unsupported fallbacks`() {
        val mainActivitySrc = File(locateAppModuleDir(), "src/main/java/com/example/MainActivity.kt").readText()
        assertTrue(
            "queryAndroidGameMode must guard GameManager behind Build.VERSION_CODES.S (API 31)",
            mainActivitySrc.contains("Build.VERSION.SDK_INT < Build.VERSION_CODES.S")
        )
        assertTrue(
            "applyAndroidGameState must guard GameState behind Build.VERSION_CODES.TIRAMISU (API 33)",
            mainActivitySrc.contains("Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU")
        )
        assertTrue(
            "setPlatformGameStateApi33 must be annotated with @RequiresApi(Build.VERSION_CODES.TIRAMISU)",
            mainActivitySrc.contains("@RequiresApi(Build.VERSION_CODES.TIRAMISU)")
        )
        assertEquals(
            "Unknown or unsupported GameManager codes must safely resolve to unsupported",
            MainActivity.GAME_MODE_UNSUPPORTED,
            MainActivity.resolveGameModeName(-1)
        )
        assertEquals(
            "Unrecognized GameState strings must safely normalize to none",
            BarkitectNativeBridge.GAME_STATE_NONE,
            BarkitectNativeBridge.normalizeGameStateMode("arbitrary_unsupported_state")
        )
    }
}
