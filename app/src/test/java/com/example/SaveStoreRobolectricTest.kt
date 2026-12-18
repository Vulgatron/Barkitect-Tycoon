package com.example

import android.app.Activity
import android.content.Context
import android.view.View
import androidx.test.core.app.ApplicationProvider
import com.example.web.BarkitectNativeBridge
import com.example.web.SaveIntegrity
import com.example.web.SaveJson
import com.example.web.SaveLoadStatus
import com.example.web.UnifiedSaveStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * Robolectric Android-runtime tests verifying `UnifiedSaveStore` with Android `Context.filesDir`
 * and `BarkitectNativeBridge` JS envelope compatibility, backup recovery, and future-schema safety.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class SaveStoreRobolectricTest {

    private lateinit var context: Context

    private fun v2Save(seq: Int, cash: Int, schemaVersion: Int = 2): String = """
        {
          "format": "barkitect-tycoon-save",
          "schemaVersion": $schemaVersion,
          "saveSeq": $seq,
          "savedAt": "2026-12-18T14:00:00.000Z",
          "data": {
            "cash": $cash,
            "dayNumber": 4,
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

    @Before
    fun cleanFilesDir() {
        context = ApplicationProvider.getApplicationContext()
        context.filesDir.listFiles()?.forEach { it.deleteRecursively() }
    }

    @Test
    fun `Context filesDir save, backup recovery, and clean reset preserve exact JSON and sidecars`() {
        val gen1 = v2Save(seq = 1, cash = 420)
        val gen2 = v2Save(seq = 2, cash = 840)
        assertTrue(UnifiedSaveStore.save(context, gen1))
        assertTrue(UnifiedSaveStore.save(context, gen2))

        val loaded = UnifiedSaveStore.loadOrMigrate(context)
        assertEquals(SaveLoadStatus.LOADED_PRIMARY, loaded.status)
        assertEquals(gen2, loaded.json)
        assertTrue(File(context.filesDir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
        assertTrue(File(context.filesDir, UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE).exists())

        // Corrupt primary in Context.filesDir -> recovers gen1 from .bak
        File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{truncated", Charsets.UTF_8)
        val recovered = UnifiedSaveStore.loadOrMigrate(context)
        assertTrue(recovered.recoveredFromBackup)
        assertEquals(SaveLoadStatus.RECOVERED_BACKUP_1, recovered.status)
        assertEquals(gen1, recovered.json)

        // Clean reset replaces primary and removes backups
        val fresh = v2Save(seq = 1, cash = 0)
        assertTrue(UnifiedSaveStore.resetToCleanSave(context, fresh))
        assertFalse(File(context.filesDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).exists())
        assertEquals(fresh, UnifiedSaveStore.loadOrMigrate(context).json)
    }

    @Test
    fun `BarkitectNativeBridge preserves JS envelope contract and protects future-schema primary`() {
        val activity = Robolectric.buildActivity(Activity::class.java).create().get()
        val bridge = BarkitectNativeBridge(activity, View(activity))

        assertTrue(bridge.isNativeBridgeReady())
        val payload = v2Save(seq = 1, cash = 1234)
        assertTrue(bridge.saveUnifiedJson(payload))

        val env = SaveJson.parseObject(bridge.loadInitialSaveEnvelope())
        assertTrue(env.optBoolean("hasSave"))
        assertEquals(payload, env.getString("json"))
        assertFalse(env.optBoolean("migratedFromLegacy"))
        assertFalse(env.optBoolean("recoveredFromBackup"))
        assertEquals(SaveLoadStatus.LOADED_PRIMARY.name, env.getString("status"))
        assertFalse(env.optBoolean("unsupportedSchemaVersion"))

        // Write a future-schema primary directly -> bridge reports unsupportedSchemaVersion=true & blocks force overwrite
        val futurePayload = v2Save(seq = 20, cash = 50000, schemaVersion = 99)
        File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText(futurePayload, Charsets.UTF_8)
        File(context.filesDir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE)
            .writeBytes(SaveIntegrity.formatSidecarBytes(SaveIntegrity.sha256Hex(futurePayload)))

        val futureEnv = SaveJson.parseObject(bridge.loadInitialSaveEnvelope())
        assertFalse(futureEnv.optBoolean("hasSave"))
        assertTrue(futureEnv.optBoolean("unsupportedSchemaVersion"))
        assertEquals(SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA.name, futureEnv.getString("status"))
        assertFalse(bridge.saveUnifiedJsonWithForce(v2Save(seq = 30, cash = 1), true))
        assertEquals(futurePayload, File(context.filesDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).readText(Charsets.UTF_8))
    }
}
