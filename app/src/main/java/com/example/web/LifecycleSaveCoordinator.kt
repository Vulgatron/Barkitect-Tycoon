package com.example.web

/**
 * Explicit outcome of an asynchronous WebView-to-native save flush.
 */
internal sealed class FlushOutcome {
    /** Native `UnifiedSaveStore.save()` executed and returned `true`. */
    object Saved : FlushOutcome()

    /**
     * JS completed cleanly without needing a native write (e.g. boot loading,
     * Batch 1 future-schema protection active, or game bridge not yet initialized).
     */
    object NoPendingSave : FlushOutcome()

    /**
     * Save flush failed (native save returned `false`, JS threw, or WebView timed out).
     * Never treated as persisted; callers must not silently discard unsaved progress.
     */
    data class Failed(
        val reason: String,
        val nativeSaveAttemptedAndFailed: Boolean = false
    ) : FlushOutcome()
}

/**
 * Injectable host abstraction decoupling `LifecycleSaveCoordinator` from Android `WebView`
 * and `Handler` so lifecycle deduplication, concurrent flush coalescing, Back-exit safety,
 * and timeout handling are 100% deterministically unit-testable.
 */
internal interface LifecycleSaveHost {
    fun evaluateJs(script: String, onResult: (String?) -> Unit)
    fun getSaveTelemetry(): NativeSaveTelemetry
    fun scheduleTimeout(delayMs: Long, action: () -> Unit): () -> Unit
    fun performSystemBackExit()
    fun notifyExitFlushFailed(message: String, alreadyNotifiedByJs: Boolean)
}

/**
 * Coordinates Android Activity lifecycle saves (`onResume`, `onPause`, `onStop`, `onDestroy`)
 * and Android Back-exit flushing without main-thread blocking, duplicate writes, or competing
 * Back-exit sequences.
 *
 * Key invariants:
 * - Single-flight flush: overlapping `onPause`, `onStop`, and Back-exit requests coalesce onto
 *   the active flush rather than issuing competing writes.
 * - Epoch deduplication: once a flush succeeds (or confirms no pending save) for the current
 *   foreground epoch, subsequent `onStop()` (or `onPause()`/`onStop()` after a Back-exit flush)
 *   skips redundant disk writes until gameplay actually resumes (`onResume()`).
 * - Failure honesty: a failed flush never advances `flushedForEpoch`, so `onStop()` or a Back
 *   retry will attempt persistence again instead of silently treating failure as success.
 * - Safe Back exit: never finishes the Activity while a required flush is in flight, ignores
 *   competing rapid Back taps, and stays in-app on flush failure so progress is not discarded.
 */
internal class LifecycleSaveCoordinator(
    private val host: LifecycleSaveHost,
    private val flushTimeoutMs: Long = DEFAULT_FLUSH_TIMEOUT_MS,
    private val backCheckTimeoutMs: Long = DEFAULT_BACK_CHECK_TIMEOUT_MS
) {
    private var resumedEpoch: Long = 1L
    private var flushedForEpoch: Long = 0L
    private var isPaused: Boolean = false
    private var isDestroyed: Boolean = false

    private var flushInFlight: Boolean = false
    private var flushEpochInFlight: Long = 0L
    private var pendingFollowUpScript: String? = null
    private val flushWaiters = mutableListOf<(FlushOutcome) -> Unit>()
    private val followUpWaiters = mutableListOf<(FlushOutcome) -> Unit>()
    private var cancelFlushWatchdog: (() -> Unit)? = null

    private var backSequenceInFlight: Boolean = false
    private var cancelBackCheckWatchdog: (() -> Unit)? = null

    /** Visible for deterministic testing. */
    internal val isFlushInFlight: Boolean get() = flushInFlight
    internal val isBackSequenceInFlight: Boolean get() = backSequenceInFlight
    internal val currentResumedEpoch: Long get() = resumedEpoch
    internal val lastFlushedEpoch: Long get() = flushedForEpoch

    fun onResume(pageLoaded: Boolean) {
        if (isDestroyed) return
        if (isPaused) {
            isPaused = false
            resumedEpoch += 1L
        }
        if (pageLoaded) {
            host.evaluateJs(JS_SET_RESUMED) { _ -> }
        }
    }

    /**
     * Pauses the web simulation and flushes save state in ONE JS evaluation (`setPaused(true)`
     * already invokes `saveState(true)` in `docs/game.js`), eliminating the prior `flushSave()` +
     * `setPaused(true)` double-write inside `onPause()`.
     */
    fun onPause(pageLoaded: Boolean, isFinishing: Boolean = false) {
        if (isDestroyed) return
        isPaused = true
        if (!pageLoaded) return

        if (flushedForEpoch == resumedEpoch) {
            // Already cleanly flushed for this foreground epoch (e.g. Back-exit flush just succeeded).
            return
        }

        requestFlush(script = JS_PAUSE_AND_FLUSH, onComplete = null)
    }

    /**
     * Acts as a safety net when `onStop()` runs without a completed flush for the current epoch
     * (e.g. if `onPause()` flush failed or was skipped), while skipping redundant writes when
     * `onPause()` already succeeded and coalescing when `onPause()` is still in flight.
     */
    fun onStop(pageLoaded: Boolean, isFinishing: Boolean = false) {
        if (isDestroyed) return
        isPaused = true
        if (!pageLoaded) return
        if (flushedForEpoch == resumedEpoch) return

        // If a flush is already in flight for this epoch, do not spawn a duplicate write.
        if (flushInFlight && flushEpochInFlight == resumedEpoch) return

        // If finishing after a Back-exit flush already failed and user wasn't exiting via Back
        // (e.g. system finish), attempt one final flush without blocking.
        requestFlush(script = JS_FLUSH_ONLY, onComplete = null)
    }

    fun onBackPressed(pageLoaded: Boolean, webViewAvailable: Boolean = true) {
        if (isDestroyed) return

        // Prevent competing Back-exit sequences from rapid repeated Back presses.
        if (backSequenceInFlight) return

        // Normal exit path when WebView has not loaded any game state yet (no pending save).
        if (!webViewAvailable || !pageLoaded) {
            host.performSystemBackExit()
            return
        }

        backSequenceInFlight = true
        var settled = false
        val cancelWatchdog = host.scheduleTimeout(backCheckTimeoutMs) {
            if (settled || isDestroyed) return@scheduleTimeout
            settled = true
            cancelBackCheckWatchdog = null
            // Back check timed out: do not deadlock; attempt safe flush before exiting.
            proceedWithBackExitFlush()
        }
        cancelBackCheckWatchdog = cancelWatchdog

        host.evaluateJs(JS_HANDLE_ANDROID_BACK) { rawResult ->
            if (settled || isDestroyed) return@evaluateJs
            settled = true
            cancelWatchdog()
            cancelBackCheckWatchdog = null

            val consumedByUi = rawResult?.trim() == "true"
            if (consumedByUi) {
                backSequenceInFlight = false
                return@evaluateJs
            }

            proceedWithBackExitFlush()
        }
    }

    fun onDestroy() {
        isDestroyed = true
        cancelBackCheckWatchdog?.invoke()
        cancelBackCheckWatchdog = null
        cancelFlushWatchdog?.invoke()
        cancelFlushWatchdog = null
        backSequenceInFlight = false
        flushInFlight = false
        pendingFollowUpScript = null
        flushWaiters.clear()
        followUpWaiters.clear()
    }

    private fun proceedWithBackExitFlush() {
        if (isDestroyed) return

        // If latest state for this foreground epoch is already cleanly persisted, exit immediately.
        if (flushedForEpoch == resumedEpoch) {
            backSequenceInFlight = false
            host.performSystemBackExit()
            return
        }

        requestFlush(script = JS_FLUSH_ONLY) { outcome ->
            if (isDestroyed) return@requestFlush
            backSequenceInFlight = false
            when (outcome) {
                FlushOutcome.Saved,
                FlushOutcome.NoPendingSave -> {
                    host.performSystemBackExit()
                }
                is FlushOutcome.Failed -> {
                    // Do NOT silently finish Activity or discard unsaved progress.
                    // Leave Back callback enabled so the user can retry or save manually.
                    host.notifyExitFlushFailed(
                        message = "Couldn't save your latest park progress. Please try again before exiting.",
                        alreadyNotifiedByJs = outcome.nativeSaveAttemptedAndFailed
                    )
                }
            }
        }
    }

    internal fun requestFlush(
        script: String = JS_FLUSH_ONLY,
        onComplete: ((FlushOutcome) -> Unit)? = null
    ) {
        if (isDestroyed) {
            onComplete?.invoke(FlushOutcome.Failed("Activity destroyed before save flush completed"))
            return
        }

        // Coalesce concurrent/overlapping flush requests onto the single in-flight flush.
        // If gameplay resumed and advanced resumedEpoch while an older flush was still running,
        // schedule exactly one follow-up flush for the newer epoch once the current flush settles.
        if (flushInFlight) {
            if (flushEpochInFlight != resumedEpoch) {
                pendingFollowUpScript = script
                if (onComplete != null) {
                    followUpWaiters.add(onComplete)
                }
            } else if (onComplete != null) {
                flushWaiters.add(onComplete)
            }
            return
        }

        if (onComplete != null) {
            flushWaiters.add(onComplete)
        }

        val epochAtStart = resumedEpoch
        val telemetryBefore = host.getSaveTelemetry()
        flushInFlight = true
        flushEpochInFlight = epochAtStart

        var settled = false
        val cancelWatchdog = host.scheduleTimeout(flushTimeoutMs) {
            if (settled || isDestroyed) return@scheduleTimeout
            settled = true
            cancelFlushWatchdog = null
            val telemetryNow = host.getSaveTelemetry()
            val outcome = if (telemetryNow.attemptCount > telemetryBefore.attemptCount && telemetryNow.lastAttemptSucceeded) {
                FlushOutcome.Saved
            } else {
                FlushOutcome.Failed(
                    reason = "Save flush timed out before completing",
                    nativeSaveAttemptedAndFailed = telemetryNow.attemptCount > telemetryBefore.attemptCount && !telemetryNow.lastAttemptSucceeded
                )
            }
            finishFlush(epochAtStart, outcome)
        }
        cancelFlushWatchdog = cancelWatchdog

        host.evaluateJs(script) { rawResult ->
            if (settled || isDestroyed) return@evaluateJs
            settled = true
            cancelWatchdog()
            cancelFlushWatchdog = null

            val cleaned = rawResult?.trim()?.trim('"') ?: ""
            val telemetryAfter = host.getSaveTelemetry()
            val nativeAttempted = telemetryAfter.attemptCount > telemetryBefore.attemptCount

            val outcome = when {
                cleaned == JS_RESULT_ERROR -> FlushOutcome.Failed(
                    reason = "JavaScript error during save flush",
                    nativeSaveAttemptedAndFailed = nativeAttempted && !telemetryAfter.lastAttemptSucceeded
                )
                nativeAttempted && telemetryAfter.lastAttemptSucceeded -> FlushOutcome.Saved
                nativeAttempted && !telemetryAfter.lastAttemptSucceeded -> FlushOutcome.Failed(
                    reason = "Native save persistence returned false",
                    nativeSaveAttemptedAndFailed = true
                )
                else -> FlushOutcome.NoPendingSave
            }
            finishFlush(epochAtStart, outcome)
        }
    }

    private fun finishFlush(epochAtStart: Long, outcome: FlushOutcome) {
        flushInFlight = false
        if ((outcome is FlushOutcome.Saved || outcome is FlushOutcome.NoPendingSave) && epochAtStart == resumedEpoch) {
            flushedForEpoch = epochAtStart
        }
        val waiters = flushWaiters.toList()
        flushWaiters.clear()
        for (waiter in waiters) {
            waiter(outcome)
        }

        val followUp = pendingFollowUpScript
        val queuedFollowUpWaiters = followUpWaiters.toList()
        pendingFollowUpScript = null
        followUpWaiters.clear()
        if (!isDestroyed && followUp != null && flushedForEpoch != resumedEpoch) {
            requestFlush(script = followUp) { followUpOutcome ->
                for (w in queuedFollowUpWaiters) {
                    w(followUpOutcome)
                }
            }
        } else if (queuedFollowUpWaiters.isNotEmpty()) {
            for (w in queuedFollowUpWaiters) {
                w(outcome)
            }
        }
    }

    companion object {
        const val DEFAULT_FLUSH_TIMEOUT_MS = 2500L
        const val DEFAULT_BACK_CHECK_TIMEOUT_MS = 1500L
        private const val JS_RESULT_ERROR = "js_error"

        internal const val JS_SET_RESUMED =
            "if(window.BarkitectApp && window.BarkitectApp.setPaused){ window.BarkitectApp.setPaused(false); }"

        internal const val JS_MARK_BACKGROUNDED_ONLY =
            "(function(){ return 'already_flushed'; })()"

        internal const val JS_PAUSE_AND_FLUSH =
            "(function(){ if(!window.BarkitectApp) return 'no_bridge'; try { if(window.BarkitectApp.setPaused){ window.BarkitectApp.setPaused(true); return 'paused_and_flushed'; } if(window.BarkitectApp.flushSave){ window.BarkitectApp.flushSave(); return 'flushed'; } return 'no_bridge'; } catch(e){ return 'js_error'; } })()"

        internal const val JS_FLUSH_ONLY =
            "(function(){ if(!window.BarkitectApp || !window.BarkitectApp.flushSave) return 'no_bridge'; try { window.BarkitectApp.flushSave(); return 'flushed'; } catch(e){ return 'js_error'; } })()"

        internal const val JS_HANDLE_ANDROID_BACK =
            "(function(){ try { return !!(window.BarkitectApp && window.BarkitectApp.handleAndroidBack()); } catch(e){ return false; } })()"
    }
}
