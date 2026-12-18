package com.example

import android.app.Activity
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.view.View
import androidx.test.core.app.ApplicationProvider
import com.example.web.BarkitectNativeBridge
import com.example.web.ExportResultMessage
import com.example.web.FlushOutcome
import com.example.web.LifecycleSaveCoordinator
import com.example.web.LifecycleSaveHost
import com.example.web.NativeSaveTelemetry
import com.example.web.SafExportCoordinator
import com.example.web.SafExportHost
import com.example.web.SaveIntegrity
import com.example.web.UnifiedLoadResult
import com.example.web.UnifiedSaveStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException

/**
 * Batch 3 regression tests for Android lifecycle save coordination, Back-exit reliability,
 * and SAF export recovery across Activity recreation / saved-state restoration.
 *
 * NOTE: Export recreation tests simulate Android saved-instance-state Bundle restoration and
 * fresh coordinator/Activity creation backed by real `UnifiedSaveStore` files in Robolectric
 * `Context.filesDir`; they do not kill a real Linux OS process on a physical device.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AndroidLifecycleAndExportTest {

    private lateinit var context: Context

    private fun v2Save(seq: Int, cash: Int, schemaVersion: Int = 2): String = """
        {
          "format": "barkitect-tycoon-save",
          "schemaVersion": $schemaVersion,
          "saveSeq": $seq,
          "savedAt": "2026-12-18T15:00:00.000Z",
          "data": {
            "cash": $cash,
            "dayNumber": 6,
            "simSpeed": 1,
            "parks": {
              "NEIGHBORHOOD_MEADOW": {
                "parkId": "NEIGHBORHOOD_MEADOW",
                "unlocked": true,
                "structures": [],
                "staff": [],
                "fences": {},
                "pathTiles": {}
              }
            }
          }
        }
    """.trimIndent()

    private data class PendingEval(val script: String, val callback: (String?) -> Unit)
    private data class ScheduledTimeout(val delayMs: Long, val action: () -> Unit, var cancelled: Boolean = false)

    private class FakeLifecycleHost : LifecycleSaveHost {
        val evals = mutableListOf<PendingEval>()
        val timeouts = mutableListOf<ScheduledTimeout>()
        var telemetry = NativeSaveTelemetry()
        var exitCount = 0
        val exitFailures = mutableListOf<Pair<String, Boolean>>()

        fun recordNativeSave(succeeded: Boolean) {
            val next = telemetry.attemptCount + 1L
            telemetry = NativeSaveTelemetry(
                attemptCount = next,
                lastAttemptSucceeded = succeeded,
                lastSuccessAttempt = if (succeeded) next else telemetry.lastSuccessAttempt
            )
        }

        override fun evaluateJs(script: String, onResult: (String?) -> Unit) {
            evals.add(PendingEval(script, onResult))
        }

        override fun getSaveTelemetry(): NativeSaveTelemetry = telemetry

        override fun scheduleTimeout(delayMs: Long, action: () -> Unit): () -> Unit {
            val entry = ScheduledTimeout(delayMs, action)
            timeouts.add(entry)
            return { entry.cancelled = true }
        }

        override fun performSystemBackExit() {
            exitCount += 1
        }

        override fun notifyExitFlushFailed(message: String, alreadyNotifiedByJs: Boolean) {
            exitFailures.add(message to alreadyNotifiedByJs)
        }

        fun popNextEval(): PendingEval {
            assertTrue("Expected pending evaluateJs call", evals.isNotEmpty())
            return evals.removeAt(0)
        }
    }

    private class FakeExportHost(
        private val context: Context
    ) : SafExportHost {
        val launchedFilenames = mutableListOf<String>()
        val writtenPayloads = mutableMapOf<Uri, String>()
        val deliveredResults = mutableListOf<ExportResultMessage>()
        var launchError: Throwable? = null
        var writeError: Throwable? = null
        var displayNameForUri: (Uri) -> String? = { "BarkitectSave.json" }
        var deferIo: Boolean = false
        private val pendingIoTasks = mutableListOf<() -> Unit>()

        override fun launchCreateDocument(suggestedFilename: String) {
            launchError?.let { throw it }
            launchedFilenames.add(suggestedFilename)
        }

        override fun runIo(task: () -> Unit) {
            if (deferIo) {
                pendingIoTasks.add(task)
            } else {
                task()
            }
        }

        fun flushDeferredIo() {
            while (pendingIoTasks.isNotEmpty()) {
                pendingIoTasks.removeAt(0).invoke()
            }
        }

        override fun loadCanonicalSave(): UnifiedLoadResult =
            UnifiedSaveStore.loadOrMigrate(context)

        override fun writeUtf8ToUri(uri: Uri, utf8Payload: String) {
            writeError?.let { throw it }
            writtenPayloads[uri] = utf8Payload
        }

        override fun resolveDisplayName(uri: Uri): String? = displayNameForUri(uri)

        override fun deliverExportResultToWeb(result: ExportResultMessage) {
            deliveredResults.add(result)
        }
    }

    @Before
    fun cleanFilesDir() {
        context = ApplicationProvider.getApplicationContext()
        context.filesDir.listFiles()?.forEach { it.deleteRecursively() }
    }

    // -------------------------------------------------------------------------
    // Task 1 — Lifecycle Save Coordination Tests
    // -------------------------------------------------------------------------

    @Test
    fun `repeated pause and stop requests flush once per foreground epoch and resume re-arms next flush`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        // First onPause performs ONE combined pause+flush evaluation
        coordinator.onPause(pageLoaded = true)
        assertEquals(1, host.evals.size)
        assertEquals(LifecycleSaveCoordinator.JS_PAUSE_AND_FLUSH, host.evals[0].script)
        assertTrue(coordinator.isFlushInFlight)

        // Simulate successful native save + JS completion
        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"paused_and_flushed\"")
        assertFalse(coordinator.isFlushInFlight)
        assertEquals(coordinator.currentResumedEpoch, coordinator.lastFlushedEpoch)

        // Immediately following onStop and duplicate onPause must NOT trigger redundant writes
        coordinator.onStop(pageLoaded = true)
        coordinator.onPause(pageLoaded = true)
        coordinator.onStop(pageLoaded = true)
        assertEquals(0, host.evals.size)

        // Resuming advances foreground epoch so the next onPause flushes new progress once
        coordinator.onResume(pageLoaded = true)
        assertEquals(1, host.evals.size)
        assertEquals(LifecycleSaveCoordinator.JS_SET_RESUMED, host.popNextEval().script)

        coordinator.onPause(pageLoaded = true)
        assertEquals(1, host.evals.size)
        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"paused_and_flushed\"")

        // Subsequent onStop again skips duplicate write
        coordinator.onStop(pageLoaded = true)
        assertEquals(0, host.evals.size)
    }

    @Test
    fun `concurrent overlapping pause stop and explicit flush coalesce onto single in-flight write and handle epoch advance`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        // Pause starts flush #1
        coordinator.onPause(pageLoaded = true)
        assertEquals(1, host.evals.size)

        // Overlapping onStop and explicit flush for SAME epoch coalesce without starting a second write
        coordinator.onStop(pageLoaded = true)
        val waiterOutcomes = mutableListOf<FlushOutcome>()
        coordinator.requestFlush { waiterOutcomes.add(it) }
        assertEquals(1, host.evals.size)

        // Complete flush #1 -> all waiters notified once
        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"paused_and_flushed\"")
        assertEquals(listOf(FlushOutcome.Saved), waiterOutcomes)

        // Now test epoch advancing while an older flush is in flight:
        coordinator.onResume(pageLoaded = true)
        host.popNextEval() // setPaused(false)
        coordinator.onPause(pageLoaded = true) // epoch 2 flush starts
        assertEquals(1, host.evals.size)

        // User rapidly resumes (epoch 3) and pauses again while epoch 2 flush is still running
        coordinator.onResume(pageLoaded = true)
        val resumeEval = host.popNextEval()
        assertEquals(LifecycleSaveCoordinator.JS_PAUSE_AND_FLUSH, resumeEval.script) // still first in queue
        val setResumedEval = host.popNextEval()
        assertEquals(LifecycleSaveCoordinator.JS_SET_RESUMED, setResumedEval.script)

        coordinator.onPause(pageLoaded = true) // queued as single follow-up for epoch 3
        assertEquals(0, host.evals.size) // no overlapping write yet

        // Finish epoch 2 flush -> automatically triggers single follow-up flush for epoch 3
        host.recordNativeSave(succeeded = true)
        resumeEval.callback("\"paused_and_flushed\"")
        assertEquals(1, host.evals.size)
        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"paused_and_flushed\"")
        assertEquals(coordinator.currentResumedEpoch, coordinator.lastFlushedEpoch)
    }

    @Test
    fun `failed flush is not treated as persisted and onStop retries cleanly`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        coordinator.onPause(pageLoaded = true)
        host.recordNativeSave(succeeded = false)
        host.popNextEval().callback("\"paused_and_flushed\"")

        // Failed flush must NOT mark epoch flushed
        assertFalse(coordinator.lastFlushedEpoch == coordinator.currentResumedEpoch)

        // onStop sees epoch not yet persisted and retries once
        coordinator.onStop(pageLoaded = true)
        assertEquals(1, host.evals.size)
        assertEquals(LifecycleSaveCoordinator.JS_FLUSH_ONLY, host.evals[0].script)

        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"flushed\"")
        assertEquals(coordinator.currentResumedEpoch, coordinator.lastFlushedEpoch)
    }

    @Test
    fun `onDestroy cancels pending timers and ignores late async callbacks without crashing or exiting`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        coordinator.onBackPressed(pageLoaded = true)
        val backEval = host.popNextEval()
        assertTrue(coordinator.isBackSequenceInFlight)
        assertEquals(1, host.timeouts.size)

        coordinator.onDestroy()
        assertTrue(host.timeouts[0].cancelled)
        assertFalse(coordinator.isBackSequenceInFlight)

        // Late callback after destroy must be ignored cleanly
        backEval.callback("false")
        assertEquals(0, host.evals.size)
        assertEquals(0, host.exitCount)
    }

    @Test
    fun `BarkitectNativeBridge telemetry accurately records real UnifiedSaveStore success and failure`() {
        val activity = Robolectric.buildActivity(Activity::class.java).create().get()
        val bridge = BarkitectNativeBridge(activity, View(activity))

        assertEquals(0L, bridge.getSaveTelemetry().attemptCount)
        assertTrue(bridge.saveUnifiedJson(v2Save(seq = 1, cash = 500)))
        val afterSuccess = bridge.getSaveTelemetry()
        assertEquals(1L, afterSuccess.attemptCount)
        assertTrue(afterSuccess.lastAttemptSucceeded)
        assertEquals(1L, afterSuccess.lastSuccessAttempt)

        // Invalid JSON fails save and updates telemetry honestly without advancing lastSuccessAttempt
        assertFalse(bridge.saveUnifiedJson("{not valid json"))
        val afterFailure = bridge.getSaveTelemetry()
        assertEquals(2L, afterFailure.attemptCount)
        assertFalse(afterFailure.lastAttemptSucceeded)
        assertEquals(1L, afterFailure.lastSuccessAttempt)
    }

    // -------------------------------------------------------------------------
    // Task 2 — Android Back Navigation Tests
    // -------------------------------------------------------------------------

    @Test
    fun `back exit waits for async flush success before finishing and prevents duplicate pause-stop writes`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        coordinator.onBackPressed(pageLoaded = true)
        assertEquals(0, host.exitCount)

        // Step 1: handleAndroidBack returns false (no modal/tool consumed Back)
        val backEval = host.popNextEval()
        assertEquals(LifecycleSaveCoordinator.JS_HANDLE_ANDROID_BACK, backEval.script)
        backEval.callback("false")

        // Activity must NOT finish while async flush is still in flight
        assertEquals(0, host.exitCount)
        assertTrue(coordinator.isFlushInFlight)
        val flushEval = host.popNextEval()
        assertEquals(LifecycleSaveCoordinator.JS_FLUSH_ONLY, flushEval.script)

        // Step 2: Native save succeeds -> NOW Activity exits cleanly
        host.recordNativeSave(succeeded = true)
        flushEval.callback("\"flushed\"")
        assertEquals(1, host.exitCount)
        assertFalse(coordinator.isBackSequenceInFlight)
        assertEquals(0, host.exitFailures.size)

        // Subsequent onPause/onStop during Activity finish perform ZERO redundant writes
        coordinator.onPause(pageLoaded = true, isFinishing = true)
        coordinator.onStop(pageLoaded = true, isFinishing = true)
        assertEquals(0, host.evals.size)
    }

    @Test
    fun `back exit does not silently finish on save failure or timeout and allows clean retry`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        // 1. Native save returns false -> must stay in app, report failure, and allow retry
        coordinator.onBackPressed(pageLoaded = true)
        host.popNextEval().callback("false")
        val flushEval1 = host.popNextEval()
        host.recordNativeSave(succeeded = false)
        flushEval1.callback("\"flushed\"")

        assertEquals(0, host.exitCount)
        assertFalse(coordinator.isBackSequenceInFlight)
        assertEquals(1, host.exitFailures.size)
        assertTrue(host.exitFailures[0].second) // JS already showed save failure toast

        // 2. Watchdog timeout -> must not deadlock or silently exit; notifies user natively
        coordinator.onBackPressed(pageLoaded = true)
        host.popNextEval().callback("false")
        host.popNextEval() // never resolves
        val flushTimeout = host.timeouts.last()
        assertFalse(flushTimeout.cancelled)
        flushTimeout.action()

        assertEquals(0, host.exitCount)
        assertFalse(coordinator.isBackSequenceInFlight)
        assertEquals(2, host.exitFailures.size)
        assertFalse(host.exitFailures[1].second) // native fallback toast shown

        // 3. Subsequent retry Back press succeeds -> exits cleanly
        coordinator.onBackPressed(pageLoaded = true)
        host.popNextEval().callback("false")
        val flushEval3 = host.popNextEval()
        host.recordNativeSave(succeeded = true)
        flushEval3.callback("\"flushed\"")
        assertEquals(1, host.exitCount)
    }

    @Test
    fun `repeated rapid back presses do not create competing exit sequences and UI consumption resets guard`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        // In-game modal consumes Back ("true") -> resets guard without flushing or exiting
        coordinator.onBackPressed(pageLoaded = true)
        coordinator.onBackPressed(pageLoaded = true) // ignored while first check is in flight
        assertEquals(1, host.evals.size)
        host.popNextEval().callback("true")
        assertFalse(coordinator.isBackSequenceInFlight)
        assertEquals(0, host.exitCount)

        // Now exit via Back while tapping Back 3 times rapidly
        coordinator.onBackPressed(pageLoaded = true)
        coordinator.onBackPressed(pageLoaded = true)
        coordinator.onBackPressed(pageLoaded = true)
        assertEquals(1, host.evals.size)

        host.popNextEval().callback("false")
        // Additional rapid Back press while flush is in flight is also ignored
        coordinator.onBackPressed(pageLoaded = true)
        assertEquals(1, host.evals.size)

        host.recordNativeSave(succeeded = true)
        host.popNextEval().callback("\"flushed\"")
        assertEquals(1, host.exitCount)
    }

    @Test
    fun `back press with no pending save follows normal immediate exit path`() {
        val host = FakeLifecycleHost()
        val coordinator = LifecycleSaveCoordinator(host)

        // Case 1: page not yet loaded -> immediate system exit, zero JS calls
        coordinator.onBackPressed(pageLoaded = false, webViewAvailable = true)
        assertEquals(1, host.exitCount)
        assertEquals(0, host.evals.size)

        // Case 2: WebView unavailable -> immediate system exit
        coordinator.onBackPressed(pageLoaded = true, webViewAvailable = false)
        assertEquals(2, host.exitCount)
        assertEquals(0, host.evals.size)

        // Case 3: Future-schema protected / boot loading (no native write attempted) -> clean exit
        coordinator.onBackPressed(pageLoaded = true, webViewAvailable = true)
        host.popNextEval().callback("false")
        host.popNextEval().callback("\"flushed\"") // telemetry unchanged -> NoPendingSave
        assertEquals(3, host.exitCount)
        assertEquals(0, host.exitFailures.size)

        // Case 4: Already cleanly flushed in current epoch -> skips extra flush and exits immediately
        coordinator.onBackPressed(pageLoaded = true, webViewAvailable = true)
        host.popNextEval().callback("false")
        assertEquals(0, host.evals.size)
        assertEquals(4, host.exitCount)
    }

    // -------------------------------------------------------------------------
    // Task 3 — SAF Export Recovery & Cleanup Tests
    // -------------------------------------------------------------------------

    @Test
    fun `normal export writes exact in-memory snapshot cleans up pending state and reports success`() {
        val host = FakeExportHost(context)
        val coordinator = SafExportCoordinator(host)
        coordinator.onPageLoaded()

        val snapshot = v2Save(seq = 3, cash = 1250)
        coordinator.startExport("my_park_backup.json", snapshot)
        assertTrue(coordinator.hasPendingExport)
        assertEquals(listOf("my_park_backup.json"), host.launchedFilenames)

        val uri = Uri.parse("content://com.example.docs/barkitect_export.json")
        coordinator.onPickerResult(uri)

        assertFalse(coordinator.hasPendingExport)
        assertEquals(snapshot, host.writtenPayloads[uri])
        assertEquals(1, host.deliveredResults.size)
        assertTrue(host.deliveredResults[0].ok)
        assertFalse(host.deliveredResults[0].cancelled)
        assertTrue(host.deliveredResults[0].message.contains("BarkitectSave.json"))
    }

    @Test
    fun `activity recreation while file picker is open recovers verified canonical save and buffers result until page load`() {
        val canonical = v2Save(seq = 7, cash = 4400)
        assertTrue(UnifiedSaveStore.save(context, canonical))

        // Instance 1 starts export and saves lightweight instance state (no full JSON in Bundle)
        val host1 = FakeExportHost(context)
        val coord1 = SafExportCoordinator(host1)
        coord1.onPageLoaded()
        coord1.startExport("Barkitect_Save.json", canonical)

        val savedBundle = Bundle()
        coord1.saveInstanceState(savedBundle)
        assertTrue(savedBundle.getBoolean(SafExportCoordinator.KEY_PENDING_EXPORT_ACTIVE))
        assertEquals("Barkitect_Save.json", savedBundle.getString(SafExportCoordinator.KEY_PENDING_EXPORT_FILENAME))
        assertEquals(2, savedBundle.keySet().size) // strictly lightweight metadata only

        // Instance 2 simulates Activity recreation / process-state restoration while SAF picker was open
        val host2 = FakeExportHost(context)
        val coord2 = SafExportCoordinator(host2)
        coord2.restoreInstanceState(savedBundle)
        assertTrue(coord2.hasPendingExport)

        // SAF picker delivers URI BEFORE WebView finishes reloading index.html
        val uri = Uri.parse("content://com.example.docs/recovered_export.json")
        coord2.onPickerResult(uri)

        assertFalse(coord2.hasPendingExport)
        assertEquals(canonical, host2.writtenPayloads[uri])
        // Result buffered cleanly until page finishes loading
        assertEquals(0, host2.deliveredResults.size)
        assertTrue(coord2.hasBufferedResult)

        coord2.onPageLoaded()
        assertFalse(coord2.hasBufferedResult)
        assertEquals(1, host2.deliveredResults.size)
        assertTrue(host2.deliveredResults[0].ok)
    }

    @Test
    fun `process-recreation export recovery uses validated backup on primary corruption and protects future schema`() {
        val gen1 = v2Save(seq = 1, cash = 888)
        val gen2 = v2Save(seq = 2, cash = 1999)
        assertTrue(UnifiedSaveStore.save(context, gen1))
        assertTrue(UnifiedSaveStore.save(context, gen2))

        // Corrupt primary on disk -> UnifiedSaveStore recovers gen1 from verified .bak
        File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{corrupted", Charsets.UTF_8)

        val savedBundle = Bundle().apply {
            putBoolean(SafExportCoordinator.KEY_PENDING_EXPORT_ACTIVE, true)
            putString(SafExportCoordinator.KEY_PENDING_EXPORT_FILENAME, "Barkitect_Backup.json")
        }
        val host = FakeExportHost(context)
        val coord = SafExportCoordinator(host)
        coord.onPageLoaded()
        coord.restoreInstanceState(savedBundle)

        val uri = Uri.parse("content://com.example.docs/recovered_bak.json")
        coord.onPickerResult(uri)
        assertEquals(gen1, host.writtenPayloads[uri])
        assertTrue(host.deliveredResults.last().ok)

        // Now place an unsupported future-schema save on disk -> recovery refuses export and preserves file untouched
        val futureSave = v2Save(seq = 99, cash = 50000, schemaVersion = 99)
        File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText(futureSave, Charsets.UTF_8)
        File(context.filesDir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE)
            .writeBytes(SaveIntegrity.formatSidecarBytes(SaveIntegrity.sha256Hex(futureSave)))

        val hostFuture = FakeExportHost(context)
        val coordFuture = SafExportCoordinator(hostFuture)
        coordFuture.onPageLoaded()
        coordFuture.restoreInstanceState(savedBundle)
        val uriFuture = Uri.parse("content://com.example.docs/future.json")
        coordFuture.onPickerResult(uriFuture)

        assertNull(hostFuture.writtenPayloads[uriFuture])
        assertEquals(1, hostFuture.deliveredResults.size)
        assertFalse(hostFuture.deliveredResults[0].ok)
        assertFalse(hostFuture.deliveredResults[0].cancelled)
        assertEquals(futureSave, File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).readText(Charsets.UTF_8))
    }

    @Test
    fun `picker cancellation missing URI repeated callback and file write failure handle cleanly with full state cleanup`() {
        val snapshot = v2Save(seq = 4, cash = 2200)
        val host = FakeExportHost(context)
        val coord = SafExportCoordinator(host)
        coord.onPageLoaded()

        // 1. Cancellation (null URI) clears state and dispatches cancelled
        coord.startExport("cancel_test.json", snapshot)
        coord.onPickerResult(null)
        assertFalse(coord.hasPendingExport)
        assertEquals(1, host.deliveredResults.size)
        assertFalse(host.deliveredResults[0].ok)
        assertTrue(host.deliveredResults[0].cancelled)

        // Verify saved state after cancel records pending=false
        val afterCancelBundle = Bundle()
        coord.saveInstanceState(afterCancelBundle)
        assertFalse(afterCancelBundle.getBoolean(SafExportCoordinator.KEY_PENDING_EXPORT_ACTIVE))

        // 2. Repeated/spurious picker callback after cleanup is ignored (writes nothing)
        val strayUri = Uri.parse("content://com.example.docs/stray.json")
        coord.onPickerResult(strayUri)
        assertTrue(host.writtenPayloads.isEmpty())
        assertEquals(1, host.deliveredResults.size)

        // 3. Invalid/unopenable URI or IO write failure dispatches explicit failure and clears state
        host.writeError = IOException("Simulated disk full")
        coord.startExport("fail_test.json", snapshot)
        val failUri = Uri.parse("content://com.example.docs/fail.json")
        coord.onPickerResult(failUri)
        assertFalse(coord.hasPendingExport)
        assertEquals(2, host.deliveredResults.size)
        assertFalse(host.deliveredResults[1].ok)
        assertFalse(host.deliveredResults[1].cancelled)

        // 4. Launch failure clears state cleanly
        host.writeError = null
        host.launchError = IllegalStateException("No SAF handler")
        coord.startExport("launch_fail.json", snapshot)
        assertFalse(coord.hasPendingExport)
        assertEquals(3, host.deliveredResults.size)
        assertFalse(host.deliveredResults[2].ok)
    }

    @Test
    fun `stale export snapshot never overwrites newer canonical save data on disk`() {
        val olderSnapshot = v2Save(seq = 1, cash = 100)
        val newerCanonical = v2Save(seq = 5, cash = 9999)
        assertTrue(UnifiedSaveStore.save(context, olderSnapshot))
        assertTrue(UnifiedSaveStore.save(context, newerCanonical))

        val host = FakeExportHost(context)
        val coord = SafExportCoordinator(host)
        coord.onPageLoaded()

        // Export older in-memory snapshot to external SAF URI -> canonical store must stay at seq=5
        coord.startExport("older.json", olderSnapshot)
        val uri1 = Uri.parse("content://com.example.docs/older.json")
        coord.onPickerResult(uri1)
        assertEquals(olderSnapshot, host.writtenPayloads[uri1])

        val diskAfterNormalExport = UnifiedSaveStore.loadOrMigrate(context)
        assertNotNull(diskAfterNormalExport.json)
        assertEquals(newerCanonical, diskAfterNormalExport.json)

        // Recreated coordinator recovers latest canonical seq=5 without mutating or downgrading disk
        val restoredBundle = Bundle().apply {
            putBoolean(SafExportCoordinator.KEY_PENDING_EXPORT_ACTIVE, true)
            putString(SafExportCoordinator.KEY_PENDING_EXPORT_FILENAME, "recovered.json")
        }
        val host2 = FakeExportHost(context)
        val coord2 = SafExportCoordinator(host2)
        coord2.onPageLoaded()
        coord2.restoreInstanceState(restoredBundle)

        val uri2 = Uri.parse("content://com.example.docs/recovered.json")
        coord2.onPickerResult(uri2)
        assertEquals(newerCanonical, host2.writtenPayloads[uri2])
        assertEquals(newerCanonical, UnifiedSaveStore.loadOrMigrate(context).json)
    }
}
