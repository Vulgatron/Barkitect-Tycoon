package com.example.web

import android.net.Uri
import android.os.Bundle

internal data class ExportResultMessage(
    val ok: Boolean,
    val cancelled: Boolean,
    val message: String
)

/**
 * Injectable host abstraction for `SafExportCoordinator`, separating Android SAF picker/IO
 * wiring from pending-export state, saved-instance recovery, and deferred UI delivery.
 */
internal interface SafExportHost {
    fun launchCreateDocument(suggestedFilename: String)
    fun runIo(task: () -> Unit)
    fun loadCanonicalSave(): UnifiedLoadResult
    fun writeUtf8ToUri(uri: Uri, utf8Payload: String)
    fun resolveDisplayName(uri: Uri): String?
    fun deliverExportResultToWeb(result: ExportResultMessage)
}

/**
 * Coordinates Storage Access Framework (SAF) save exports across normal execution,
 * Activity recreation, and process-death restoration.
 *
 * Design:
 * - Normal path: exports the exact in-memory JSON snapshot passed from JS when Export was tapped.
 * - Recreation / process-death path: stores ONLY lightweight metadata (`active` flag + filename)
 *   in `onSaveInstanceState` (avoiding Binder `TransactionTooLargeException` on large photo-album
 *   saves and avoiding duplicate persistent files on disk). If `pendingExportJson` is lost when
 *   the SAF `Uri` returns, recovers the latest verified canonical snapshot via
 *   `UnifiedSaveStore.loadOrMigrate()` (read-only: never overwrites canonical saves).
 * - Deferred WebView delivery: if the SAF result completes after Activity recreation before the
 *   WebView finishes loading `index.html`, buffers the result and delivers it once `onPageLoaded()`
 *   fires so the player still receives confirmation/error feedback.
 * - Cleanup & idempotency: clears all pending export state immediately on cancel, launch error,
 *   or picker callback consumption so repeated/spurious callbacks cannot double-write.
 */
internal class SafExportCoordinator(
    private val host: SafExportHost
) {
    private var pendingExportJson: String? = null
    private var pendingExportActive: Boolean = false
    private var pendingExportFilename: String? = null

    private val resultLock = Any()
    private var pageLoaded: Boolean = false
    private var bufferedExportResult: ExportResultMessage? = null

    internal val hasPendingExport: Boolean
        get() = pendingExportActive || pendingExportJson != null

    internal val hasBufferedResult: Boolean
        get() = synchronized(resultLock) { bufferedExportResult != null }

    fun saveInstanceState(outState: Bundle) {
        outState.putBoolean(KEY_PENDING_EXPORT_ACTIVE, pendingExportActive)
        if (pendingExportActive && !pendingExportFilename.isNullOrBlank()) {
            outState.putString(KEY_PENDING_EXPORT_FILENAME, pendingExportFilename)
        } else {
            outState.remove(KEY_PENDING_EXPORT_FILENAME)
        }
    }

    fun restoreInstanceState(savedInstanceState: Bundle?) {
        if (savedInstanceState == null) return
        pendingExportActive = savedInstanceState.getBoolean(KEY_PENDING_EXPORT_ACTIVE, false)
        pendingExportFilename = if (pendingExportActive) {
            savedInstanceState.getString(KEY_PENDING_EXPORT_FILENAME)
        } else {
            null
        }
        // In-memory snapshot does not survive process death / recreation; recovery uses UnifiedSaveStore.
        pendingExportJson = null
    }

    fun onPageLoaded() {
        val pending = synchronized(resultLock) {
            pageLoaded = true
            val p = bufferedExportResult
            bufferedExportResult = null
            p
        }
        if (pending != null) {
            host.deliverExportResultToWeb(pending)
        }
    }

    fun startExport(suggestedFilename: String, jsonPayload: String) {
        if (jsonPayload.isBlank()) {
            clearPendingState()
            dispatchResult(
                ExportResultMessage(
                    ok = false,
                    cancelled = false,
                    message = "No save data available to export."
                )
            )
            return
        }

        val safeFilename = BarkitectNativeBridge.sanitizeExportFilename(suggestedFilename)
        pendingExportJson = jsonPayload
        pendingExportActive = true
        pendingExportFilename = safeFilename

        runCatching {
            host.launchCreateDocument(safeFilename)
        }.onFailure {
            clearPendingState()
            dispatchResult(
                ExportResultMessage(
                    ok = false,
                    cancelled = false,
                    message = "Could not open file picker for export."
                )
            )
        }
    }

    fun onPickerResult(uri: Uri?) {
        val inMemorySnapshot = pendingExportJson
        val wasActive = pendingExportActive
        val fallbackFilename = pendingExportFilename

        // Always clear pending export state immediately so cancellation, failure, or
        // repeated/replayed picker callbacks can never re-export stale data.
        clearPendingState()

        if (!wasActive && inMemorySnapshot == null) {
            // Repeated or stray picker callback after state was already consumed/cleared.
            return
        }

        if (uri == null) {
            dispatchResult(
                ExportResultMessage(
                    ok = false,
                    cancelled = true,
                    message = "Export cancelled."
                )
            )
            return
        }

        host.runIo {
            val resolvedPayload: String?
            if (!inMemorySnapshot.isNullOrBlank()) {
                resolvedPayload = inMemorySnapshot
            } else {
                // Activity or process was recreated while the system picker was open:
                // recover the verified canonical save snapshot from UnifiedSaveStore (read-only).
                val recovered = runCatching { host.loadCanonicalSave() }.getOrNull()
                if (recovered == null) {
                    dispatchResult(
                        ExportResultMessage(
                            ok = false,
                            cancelled = false,
                            message = "Could not recover saved park data for export."
                        )
                    )
                    return@runIo
                }
                if (recovered.unsupportedFutureSchema) {
                    dispatchResult(
                        ExportResultMessage(
                            ok = false,
                            cancelled = false,
                            message = "Cannot export save: a newer Barkitect Tycoon save format is protected on this device."
                        )
                    )
                    return@runIo
                }
                resolvedPayload = recovered.json
            }

            if (resolvedPayload.isNullOrBlank()) {
                dispatchResult(
                    ExportResultMessage(
                        ok = false,
                        cancelled = false,
                        message = "No save data available to export."
                    )
                )
                return@runIo
            }

            val writeOutcome = runCatching {
                host.writeUtf8ToUri(uri, resolvedPayload)
            }
            if (writeOutcome.isSuccess) {
                val name = runCatching { host.resolveDisplayName(uri) }.getOrNull()
                    ?.takeIf { it.isNotBlank() }
                    ?: fallbackFilename?.takeIf { it.isNotBlank() }
                    ?: "save file"
                dispatchResult(
                    ExportResultMessage(
                        ok = true,
                        cancelled = false,
                        message = "Exported save to $name."
                    )
                )
            } else {
                dispatchResult(
                    ExportResultMessage(
                        ok = false,
                        cancelled = false,
                        message = "Could not export save file. Please choose another location."
                    )
                )
            }
        }
    }

    private fun clearPendingState() {
        pendingExportJson = null
        pendingExportActive = false
        pendingExportFilename = null
    }

    private fun dispatchResult(result: ExportResultMessage) {
        val deliverNow = synchronized(resultLock) {
            if (pageLoaded) {
                true
            } else {
                bufferedExportResult = result
                false
            }
        }
        if (deliverNow) {
            host.deliverExportResultToWeb(result)
        }
    }

    companion object {
        internal const val KEY_PENDING_EXPORT_ACTIVE = "barkitect_pending_export_active"
        internal const val KEY_PENDING_EXPORT_FILENAME = "barkitect_pending_export_filename"
    }
}
