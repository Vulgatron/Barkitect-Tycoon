package com.example.web

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface

/**
 * Callbacks implemented by the host Activity to launch zero-permission Storage Access Framework
 * (SAF) Save/Open file pickers for portable JSON save export and import.
 */
interface SaveFilePickerHost {
    fun launchExportSavePicker(suggestedFilename: String, jsonPayload: String)
    fun launchImportSavePicker()
}

/**
 * Callback implemented by the host Activity to forward validated loading/gameplay
 * state transitions to Android 13+ GameManager.setGameState(GameState).
 */
interface GameStateHost {
    fun onWebGameStateChanged(isLoading: Boolean, mode: String)
}

internal data class NativeSaveTelemetry(
    val attemptCount: Long = 0L,
    val lastAttemptSucceeded: Boolean = false,
    val lastSuccessAttempt: Long = 0L
)

/**
 * Narrow, strictly typed Android-to-JS bridge exposed as `window.BarkitectNative`.
 * Provides atomic disk persistence, legacy save auto-migration, clean reset,
 * SAF file export/import, native haptics, share intents, and Android GameState reporting.
 */
class BarkitectNativeBridge(
    private val activity: Activity,
    private val webView: View,
    private val filePickerHost: SaveFilePickerHost? = null,
    private val gameStateHost: GameStateHost? = null
) {
    private val telemetryLock = Any()
    @Volatile
    private var saveTelemetry: NativeSaveTelemetry = NativeSaveTelemetry()

    internal fun getSaveTelemetry(): NativeSaveTelemetry = saveTelemetry

    private fun recordSaveAttempt(succeeded: Boolean): Boolean {
        synchronized(telemetryLock) {
            val prev = saveTelemetry
            val nextCount = prev.attemptCount + 1L
            saveTelemetry = NativeSaveTelemetry(
                attemptCount = nextCount,
                lastAttemptSucceeded = succeeded,
                lastSuccessAttempt = if (succeeded) nextCount else prev.lastSuccessAttempt
            )
        }
        return succeeded
    }

    @JavascriptInterface
    fun isNativeBridgeReady(): Boolean = true

    @JavascriptInterface
    fun loadInitialSaveJson(): String = runCatching {
        val result = UnifiedSaveStore.loadOrMigrate(activity.applicationContext)
        result.json ?: ""
    }.getOrDefault("")

    @JavascriptInterface
    fun loadInitialSaveEnvelope(): String = runCatching {
        val result = UnifiedSaveStore.loadOrMigrate(activity.applicationContext)
        JsonObj()
            .put("hasSave", result.json != null)
            .put("json", result.json)
            .put("migratedFromLegacy", result.migratedFromLegacy)
            .put("recoveredFromBackup", result.recoveredFromBackup)
            .put("status", result.status.name)
            .put("unsupportedSchemaVersion", result.unsupportedFutureSchema)
            .toString()
    }.getOrElse {
        JsonObj()
            .put("hasSave", false)
            .put("json", null)
            .put("migratedFromLegacy", false)
            .put("recoveredFromBackup", false)
            .put("status", SaveLoadStatus.CORRUPT_UNRECOVERABLE.name)
            .put("unsupportedSchemaVersion", false)
            .toString()
    }

    @JavascriptInterface
    fun saveUnifiedJson(json: String): Boolean {
        val ok = runCatching {
            UnifiedSaveStore.save(activity.applicationContext, json, force = false)
        }.getOrDefault(false)
        return recordSaveAttempt(ok)
    }

    @JavascriptInterface
    fun saveUnifiedJsonWithForce(json: String, force: Boolean): Boolean {
        val ok = runCatching {
            UnifiedSaveStore.save(activity.applicationContext, json, force = force)
        }.getOrDefault(false)
        return recordSaveAttempt(ok)
    }

    @JavascriptInterface
    fun resetUnifiedSave(freshJson: String): Boolean = runCatching {
        UnifiedSaveStore.resetToCleanSave(activity.applicationContext, freshJson)
    }.getOrDefault(false)

    @JavascriptInterface
    fun exportSaveFile(suggestedFilename: String, jsonPayload: String): Boolean {
        val host = filePickerHost ?: return false
        if (jsonPayload.isBlank()) return false
        val safeName = sanitizeExportFilename(suggestedFilename)
        activity.runOnUiThread {
            host.launchExportSavePicker(safeName, jsonPayload)
        }
        return true
    }

    @JavascriptInterface
    fun requestImportSaveFile(): Boolean {
        val host = filePickerHost ?: return false
        activity.runOnUiThread {
            host.launchImportSavePicker()
        }
        return true
    }

    @JavascriptInterface
    fun haptic(kind: String) {
        val constant = when (kind.lowercase()) {
            "warning", "error" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                HapticFeedbackConstants.REJECT
            } else {
                HapticFeedbackConstants.LONG_PRESS
            }
            "medium", "confirm" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                HapticFeedbackConstants.CONFIRM
            } else {
                HapticFeedbackConstants.VIRTUAL_KEY
            }
            else -> HapticFeedbackConstants.KEYBOARD_TAP
        }
        webView.post {
            runCatching {
                webView.performHapticFeedback(constant)
            }
        }
    }

    @JavascriptInterface
    fun shareText(title: String, text: String) {
        activity.runOnUiThread {
            runCatching {
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                activity.startActivity(Intent.createChooser(sendIntent, title))
            }
        }
    }

    @JavascriptInterface
    fun reportGameState(isLoading: Boolean, mode: String) {
        val host = gameStateHost ?: return
        val normalized = normalizeGameStateMode(mode)
        activity.runOnUiThread {
            runCatching {
                host.onWebGameStateChanged(isLoading, normalized)
            }
        }
    }

    companion object {
        internal const val GAME_STATE_NONE = "none"
        internal const val GAME_STATE_GAMEPLAY_INTERRUPTIBLE = "gameplay_interruptible"

        internal fun normalizeGameStateMode(raw: String?): String = when (raw?.trim()?.lowercase()) {
            GAME_STATE_GAMEPLAY_INTERRUPTIBLE -> GAME_STATE_GAMEPLAY_INTERRUPTIBLE
            else -> GAME_STATE_NONE
        }
        internal fun sanitizeExportFilename(raw: String): String {
            val cleaned = raw
                .trim()
                .replace("..", "")
                .replace(Regex("[^A-Za-z0-9._-]"), "_")
                .replace(Regex("_+"), "_")
                .trim('_', '.')
            val base = if (cleaned.isEmpty()) "BarkitectTycoon_Save" else cleaned
            return if (base.endsWith(".json", ignoreCase = true)) base else "$base.json"
        }
    }
}
