package com.example.web

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.security.MessageDigest
import kotlin.math.floor

/**
 * Structured outcome of validating a candidate Barkitect Tycoon save payload and optional
 * companion SHA-256 sidecar digest.
 */
sealed class SaveValidationResult {
    data class Valid(
        val schemaVersion: Int,
        val saveSeq: Long?,
        val savedAt: String?,
        val sha256: String
    ) : SaveValidationResult()

    data class InvalidEnvelope(val reason: String) : SaveValidationResult()

    data class InvalidPayload(val reason: String) : SaveValidationResult()

    data class UnsupportedSchemaVersion(
        val foundVersion: Int,
        val maxSupportedVersion: Int
    ) : SaveValidationResult()

    data class CorruptedOrTruncated(val reason: String) : SaveValidationResult()

    data class IntegrityCheckFailed(val reason: String) : SaveValidationResult()
}

/**
 * SHA-256 integrity helpers for native Android save sidecar files (`<save>.sha256`).
 *
 * Security note: SHA-256 digests detect accidental truncation, partial writes, and storage
 * corruption/bit-rot. They do NOT provide encryption or cryptographic authentication against
 * an attacker with local filesystem write access.
 */
object SaveIntegrity {
    private val HEX_CHARS = "0123456789abcdef".toCharArray()
    private val SHA256_REGEX = Regex("^[0-9a-f]{64}$")

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val out = CharArray(digest.size * 2)
        for (i in digest.indices) {
            val v = digest[i].toInt() and 0xFF
            out[i * 2] = HEX_CHARS[v ushr 4]
            out[i * 2 + 1] = HEX_CHARS[v and 0x0F]
        }
        return String(out)
    }

    fun sha256Hex(rawUtf8: String): String = sha256Hex(rawUtf8.toByteArray(Charsets.UTF_8))

    /**
     * Parses a companion `.sha256` sidecar string. Returns lowercase 64-char hex or `null`
     * if blank, truncated, or malformed.
     */
    fun parseSidecarDigest(rawSidecar: String): String? {
        val normalized = rawSidecar.trim().lowercase()
        return if (SHA256_REGEX.matches(normalized)) normalized else null
    }

    fun formatSidecarBytes(sha256Hex: String): ByteArray {
        val normalized = parseSidecarDigest(sha256Hex)
            ?: throw IllegalArgumentException("Invalid SHA-256 digest")
        return "$normalized\n".toByteArray(Charsets.UTF_8)
    }
}

/**
 * Structured validator for Barkitect Tycoon unified saves (canonical v2 envelope and legacy v1
 * flat unified format) calibrated to match live JS `docs/save_system.js` limits and fixtures.
 */
object SaveValidation {
    const val CANONICAL_FORMAT = "barkitect-tycoon-save"
    const val MAX_SUPPORTED_SCHEMA_VERSION = 2
    const val MIN_SAVE_CHARS = 16

    // Calibrated generously above live JS normalizer caps (`docs/save_system.js`) while bounding
    // untrusted/corrupted allocations on Android devices.
    const val MAX_PARKS = 32
    const val MAX_STRUCTURES = 2_000
    const val MAX_STAFF = 500
    const val MAX_VISITORS = 1_000
    const val MAX_GUEST_PROFILES = 1_500
    const val MAX_BANNED_GUESTS = 1_500
    const val MAX_HISTORY_LIST = 1_000
    const val MAX_PADDOCKS = 256
    const val MAX_OWNED_PLOTS = 64
    const val MAX_FENCES = 10_000
    const val MAX_PATH_TILES = 5_000

    fun validateBytes(
        bytes: ByteArray,
        expectedSha256: String? = null
    ): SaveValidationResult {
        if (bytes.isEmpty()) {
            return SaveValidationResult.CorruptedOrTruncated("Save payload is empty")
        }
        if (bytes.size > SaveJson.MAX_JSON_BYTES) {
            return SaveValidationResult.InvalidPayload("Save payload exceeds maximum byte limit")
        }

        val actualSha256 = SaveIntegrity.sha256Hex(bytes)
        if (expectedSha256 != null) {
            val normalizedExpected = SaveIntegrity.parseSidecarDigest(expectedSha256)
                ?: return SaveValidationResult.IntegrityCheckFailed("Malformed SHA-256 sidecar metadata")
            if (actualSha256 != normalizedExpected) {
                return SaveValidationResult.IntegrityCheckFailed("SHA-256 checksum mismatch")
            }
        }

        val raw = try {
            decodeStrictUtf8(bytes)
        } catch (_: CharacterCodingException) {
            return SaveValidationResult.CorruptedOrTruncated("Save payload contains invalid UTF-8 bytes")
        }

        return validateDecodedJson(raw, actualSha256)
    }

    fun validateJson(
        raw: String,
        expectedSha256: String? = null
    ): SaveValidationResult {
        if (raw.length > SaveJson.MAX_JSON_BYTES) {
            return SaveValidationResult.InvalidPayload("Save payload exceeds maximum byte limit")
        }
        val bytes = raw.toByteArray(Charsets.UTF_8)
        if (bytes.size > SaveJson.MAX_JSON_BYTES) {
            return SaveValidationResult.InvalidPayload("Save payload exceeds maximum UTF-8 byte limit")
        }
        val actualSha256 = SaveIntegrity.sha256Hex(bytes)
        if (expectedSha256 != null) {
            val normalizedExpected = SaveIntegrity.parseSidecarDigest(expectedSha256)
                ?: return SaveValidationResult.IntegrityCheckFailed("Malformed SHA-256 sidecar metadata")
            if (actualSha256 != normalizedExpected) {
                return SaveValidationResult.IntegrityCheckFailed("SHA-256 checksum mismatch")
            }
        }
        return validateDecodedJson(raw, actualSha256)
    }

    private fun validateDecodedJson(raw: String, actualSha256: String): SaveValidationResult {
        val trimmed = raw.trim()
        if (trimmed.length < MIN_SAVE_CHARS) {
            return SaveValidationResult.CorruptedOrTruncated("Save payload is shorter than minimum valid save size")
        }

        val root = try {
            SaveJson.parseObject(trimmed)
        } catch (limit: JsonLimitExceededException) {
            return SaveValidationResult.InvalidPayload(limit.message ?: "Save JSON exceeds structural limits")
        } catch (_: IllegalArgumentException) {
            return SaveValidationResult.CorruptedOrTruncated("Save payload is not valid JSON")
        }

        // 1. Validate schemaVersion explicitly before anything else so future schemas are NEVER
        //    misclassified as corruption or invalid payloads.
        var schemaVersion: Int? = null
        if (root.has("schemaVersion")) {
            val rawVersion = root.raw("schemaVersion")
            val parsedVer = exactIntOrNull(rawVersion)
                ?: return SaveValidationResult.InvalidEnvelope("schemaVersion must be an integer")
            if (parsedVer < 1) {
                return SaveValidationResult.InvalidEnvelope("schemaVersion must be >= 1")
            }
            if (parsedVer > MAX_SUPPORTED_SCHEMA_VERSION) {
                return SaveValidationResult.UnsupportedSchemaVersion(
                    foundVersion = parsedVer,
                    maxSupportedVersion = MAX_SUPPORTED_SCHEMA_VERSION
                )
            }
            schemaVersion = parsedVer
        }

        // 2. Validate optional envelope metadata types
        var saveSeq: Long? = null
        if (root.has("saveSeq") && !root.isNull("saveSeq")) {
            val parsedSeq = exactNonNegativeLongOrNull(root.raw("saveSeq"))
                ?: return SaveValidationResult.InvalidEnvelope("saveSeq must be a non-negative integer")
            saveSeq = parsedSeq
        }

        var savedAt: String? = null
        if (root.has("savedAt") && !root.isNull("savedAt")) {
            val rawSavedAt = root.raw("savedAt") as? String
                ?: return SaveValidationResult.InvalidEnvelope("savedAt must be a string")
            val cleanSavedAt = rawSavedAt.trim()
            if (cleanSavedAt.isEmpty() || cleanSavedAt.length > 64) {
                return SaveValidationResult.InvalidEnvelope("savedAt must be a non-empty timestamp string")
            }
            savedAt = cleanSavedAt
        }

        // 3. Validate envelope shape: canonical v2 (`data` present) vs legacy v1 flat save
        val isCanonicalEnvelope = root.has("data")
        val stateObj: JsonObj
        val resolvedSchemaVersion: Int
        if (isCanonicalEnvelope) {
            val dataObj = root.raw("data") as? JsonObj
                ?: return SaveValidationResult.InvalidEnvelope("Envelope 'data' field must be a JSON object")

            if (root.has("format")) {
                val rawFormat = root.raw("format") as? String
                    ?: return SaveValidationResult.InvalidEnvelope("Envelope 'format' must be a string")
                if (rawFormat != CANONICAL_FORMAT) {
                    return SaveValidationResult.InvalidEnvelope("Unexpected save format identifier")
                }
            } else if (schemaVersion == 2) {
                return SaveValidationResult.InvalidEnvelope("Canonical v2 envelope missing 'format'")
            }

            stateObj = dataObj
            resolvedSchemaVersion = schemaVersion ?: 2
        } else {
            if (schemaVersion != null && schemaVersion >= 2) {
                return SaveValidationResult.InvalidEnvelope("Schema v2 save is missing 'data' object")
            }
            if (root.has("format")) {
                val rawFormat = root.raw("format") as? String
                    ?: return SaveValidationResult.InvalidEnvelope("Save 'format' must be a string")
                if (rawFormat.isNotEmpty() && rawFormat != CANONICAL_FORMAT) {
                    return SaveValidationResult.InvalidEnvelope("Unexpected save format identifier")
                }
            }
            stateObj = root
            resolvedSchemaVersion = schemaVersion ?: 1
        }

        // 4. Validate game-state payload structure, types, finite numbers, and bounded collections
        val payloadError = validateGameState(stateObj)
        if (payloadError != null) {
            return SaveValidationResult.InvalidPayload(payloadError)
        }

        return SaveValidationResult.Valid(
            schemaVersion = resolvedSchemaVersion,
            saveSeq = saveSeq,
            savedAt = savedAt,
            sha256 = actualSha256
        )
    }

    private fun validateGameState(state: JsonObj): String? {
        val parks = state.raw("parks") as? JsonObj
            ?: return "Missing or invalid 'parks' object"
        if (parks.size() == 0 || parks.size() > MAX_PARKS) {
            return "'parks' count out of bounds"
        }
        if (parks.raw("NEIGHBORHOOD_MEADOW") !is JsonObj) {
            return "Missing required 'NEIGHBORHOOD_MEADOW' park object"
        }

        // Optional top-level numeric fields must be strict finite numbers when present
        validateOptionalFiniteNumber(state, "cash")?.let { return it }
        validateOptionalFiniteNumber(state, "dayNumber", min = 0.0)?.let { return it }
        validateOptionalFiniteNumber(state, "simSpeed", min = 0.0)?.let { return it }
        validateOptionalFiniteNumber(state, "dayProgress")?.let { return it }
        validateOptionalFiniteNumber(state, "totalElapsedSec", min = 0.0)?.let { return it }
        validateOptionalFiniteNumber(state, "tutorialStep", min = 0.0)?.let { return it }

        // Validate every park entry
        for ((parkKey, parkVal) in parks.entries()) {
            if (parkKey.isBlank() || parkKey.length > 64) {
                return "Invalid park identifier key"
            }
            val parkObj = parkVal as? JsonObj
                ?: return "Park entry '$parkKey' must be a JSON object"
            validateParkObject(parkObj)?.let { return it }
        }
        return null
    }

    private fun validateParkObject(park: JsonObj): String? {
        validateOptionalFiniteNumber(park, "admissionFee", min = 0.0)?.let { return it }
        validateOptionalFiniteNumber(park, "rating", min = 0.0)?.let { return it }

        validateOptionalArray(park, "structures", MAX_STRUCTURES)?.let { return it }
        validateOptionalArray(park, "staff", MAX_STAFF)?.let { return it }
        validateOptionalArray(park, "visitors", MAX_VISITORS)?.let { return it }
        validateOptionalArray(park, "guestProfiles", MAX_GUEST_PROFILES)?.let { return it }
        validateOptionalArray(park, "bannedGuests", MAX_BANNED_GUESTS)?.let { return it }
        validateOptionalArray(park, "socialFeed", MAX_HISTORY_LIST)?.let { return it }
        validateOptionalArray(park, "staffFeedbackLog", MAX_HISTORY_LIST)?.let { return it }
        validateOptionalArray(park, "payrollLog", MAX_HISTORY_LIST)?.let { return it }
        validateOptionalArray(park, "history", MAX_HISTORY_LIST)?.let { return it }
        validateOptionalArray(park, "monthlySummaryHistory", MAX_HISTORY_LIST)?.let { return it }
        validateOptionalArray(park, "paddocks", MAX_PADDOCKS)?.let { return it }
        validateOptionalArray(park, "ownedPlots", MAX_OWNED_PLOTS)?.let { return it }

        validateOptionalObjectOrArray(park, "fences", MAX_FENCES)?.let { return it }
        validateOptionalObjectOrArray(park, "pathTiles", MAX_PATH_TILES)?.let { return it }
        return null
    }

    private fun validateOptionalFiniteNumber(
        obj: JsonObj,
        key: String,
        min: Double? = null
    ): String? {
        if (!obj.has(key) || obj.isNull(key)) return null
        val raw = obj.raw(key)
        if (raw !is Number) {
            return "Field '$key' must be a number"
        }
        val value = raw.toDouble()
        if (!value.isFinite()) {
            return "Field '$key' must be finite"
        }
        if (min != null && value < min) {
            return "Field '$key' must be >= $min"
        }
        return null
    }

    private fun validateOptionalArray(obj: JsonObj, key: String, maxSize: Int): String? {
        if (!obj.has(key) || obj.isNull(key)) return null
        val arr = obj.raw(key) as? JsonArr
            ?: return "Field '$key' must be a JSON array"
        if (arr.length() > maxSize) {
            return "Field '$key' exceeds maximum length ($maxSize)"
        }
        return null
    }

    private fun validateOptionalObjectOrArray(obj: JsonObj, key: String, maxSize: Int): String? {
        if (!obj.has(key) || obj.isNull(key)) return null
        return when (val v = obj.raw(key)) {
            is JsonObj -> if (v.size() > maxSize) "Field '$key' exceeds maximum size ($maxSize)" else null
            is JsonArr -> if (v.length() > maxSize) "Field '$key' exceeds maximum length ($maxSize)" else null
            else -> "Field '$key' must be a JSON object or array"
        }
    }

    private fun exactIntOrNull(value: Any?): Int? {
        val asLong = exactLongOrNull(value) ?: return null
        return if (asLong in Int.MIN_VALUE..Int.MAX_VALUE) asLong.toInt() else null
    }

    private fun exactNonNegativeLongOrNull(value: Any?): Long? {
        val asLong = exactLongOrNull(value) ?: return null
        return if (asLong >= 0L) asLong else null
    }

    private fun exactLongOrNull(value: Any?): Long? = when (value) {
        is Long -> value
        is Int -> value.toLong()
        is Double -> {
            if (!value.isFinite()) null
            else if (floor(value) != value) null
            else if (value < Long.MIN_VALUE.toDouble() || value > Long.MAX_VALUE.toDouble()) null
            else value.toLong()
        }
        else -> null
    }

    private fun decodeStrictUtf8(bytes: ByteArray): String {
        val decoder = Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        return decoder.decode(ByteBuffer.wrap(bytes)).toString()
    }
}

/**
 * JVM-safe diagnostic logging wrapper for native save events.
 * Logs concise non-PII event codes only (never player save JSON or full file paths).
 */
internal object SaveDiagnosticsLog {
    private const val TAG = "BarkitectSaveStore"

    fun info(event: String) {
        runCatching { android.util.Log.i(TAG, event) }
    }

    fun warn(event: String) {
        runCatching { android.util.Log.w(TAG, event) }
    }

    fun error(event: String) {
        runCatching { android.util.Log.e(TAG, event) }
    }
}
