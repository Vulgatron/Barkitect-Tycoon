package com.example.web

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface

/**
 * Narrow, strictly typed Android-to-JS bridge exposed as `window.BarkitectNative`.
 * Provides atomic disk persistence, legacy save auto-migration, native haptics, and share intents.
 */
class BarkitectNativeBridge(
    private val activity: Activity,
    private val webView: View
) {
    @JavascriptInterface
    fun loadInitialSaveJson(): String {
        val result = UnifiedSaveStore.loadOrMigrate(activity.applicationContext)
        return result.json ?: ""
    }

    @JavascriptInterface
    fun saveUnifiedJson(json: String): Boolean {
        return UnifiedSaveStore.save(activity.applicationContext, json)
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
}
