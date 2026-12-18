package com.example.web

import android.os.Build
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.nio.file.StandardOpenOption

/**
 * Injectable filesystem abstraction for `UnifiedSaveStore`.
 * Allows deterministic simulation of write, sync, read-back, replacement, and cleanup failures
 * across both Android API 26+ (`java.nio.file.Files.move`) and API 24–25 fallback paths.
 */
internal interface SaveFileOps {
    fun exists(file: File): Boolean
    fun isFile(file: File): Boolean
    fun length(file: File): Long
    fun ensureDirectory(dir: File)
    fun readBytes(file: File): ByteArray
    fun writeAndSync(file: File, bytes: ByteArray)
    fun replaceAtomically(source: File, destination: File)
    fun syncDirectory(dir: File)
    fun deleteFile(file: File): Boolean
}

/**
 * Production filesystem implementation distinguishing Android API 26+ guarantees from
 * Android API 24–25 (`minSdk = 24`) fallback guarantees:
 *
 * - **API 26+ (Android 8.0+ & standard JVM):**
 *   Uses `java.nio.file.Files.move(src, dst, ATOMIC_MOVE, REPLACE_EXISTING)` with
 *   `REPLACE_EXISTING` fallback if `AtomicMoveNotSupportedException` is thrown, plus
 *   best-effort parent directory `FileChannel.force(true)`.
 *
 * - **API 24–25 (Android 7.0–7.1, where `java.nio.file` is unavailable):**
 *   Never loads `java.nio.file.*` classes. Uses same-directory `File.renameTo` (POSIX
 *   `rename(2)` on Android ext4/f2fs) and, if `renameTo` ever returns `false`, uses a
 *   non-destructive `.prev` swap/copy/checksum-verify/rollback fallback that NEVER deletes
 *   `destination` prior to a verified replacement.
 */
internal open class PlatformSaveFileOps(
    private val useNioAtomicMove: Boolean = detectNioSupport()
) : SaveFileOps {

    override fun exists(file: File): Boolean = file.exists()

    override fun isFile(file: File): Boolean = file.isFile

    override fun length(file: File): Long = file.length()

    override fun ensureDirectory(dir: File) {
        if (!dir.exists() && !dir.mkdirs() && !dir.exists()) {
            throw IOException("Failed to create save directory")
        }
    }

    override fun readBytes(file: File): ByteArray = file.readBytes()

    override fun writeAndSync(file: File, bytes: ByteArray) {
        FileOutputStream(file).use { fos ->
            writePayloadToStream(fos, file, bytes)
            fos.flush()
            syncFileDescriptor(fos, file)
        }
    }

    protected open fun writePayloadToStream(fos: FileOutputStream, file: File, bytes: ByteArray) {
        fos.write(bytes)
    }

    protected open fun syncFileDescriptor(fos: FileOutputStream, file: File) {
        fos.fd.sync()
    }

    override fun replaceAtomically(source: File, destination: File) {
        if (!exists(source) || !isFile(source)) {
            throw IOException("Source file missing for atomic replacement")
        }
        if (useNioAtomicMove) {
            NioMoveHelper.moveAtomically(source, destination)
        } else {
            replaceNonDestructivelyLegacyApi(source, destination)
        }
    }

    protected open fun rawRename(source: File, destination: File): Boolean =
        source.renameTo(destination)

    /**
     * API 24–25 non-destructive replacement protocol.
     * Never deletes `destination` before a replacement is verified on disk:
     * 1. Attempts same-directory POSIX `renameTo` directly (atomic replacement on Linux/Android).
     * 2. If `renameTo` returns `false`, parks existing `destination` in `<destination>.prev`,
     *    installs the replacement via `renameTo` or synced copy + SHA-256 read-back verification,
     *    and restores `<destination>.prev` on any failure.
     */
    private fun replaceNonDestructivelyLegacyApi(source: File, destination: File) {
        if (rawRename(source, destination)) {
            return
        }

        val parent = destination.parentFile
            ?: throw IOException("Destination has no parent directory")
        val parkedPrev = File(parent, "${destination.name}$LEGACY_PARK_SUFFIX")
        if (exists(parkedPrev)) {
            deleteFile(parkedPrev)
        }

        var parkedExisting = false
        if (exists(destination)) {
            if (!rawRename(destination, parkedPrev)) {
                throw IOException("Failed to park existing save before fallback replacement")
            }
            parkedExisting = true
        }

        try {
            if (!rawRename(source, destination)) {
                val sourceBytes = readBytes(source)
                val expectedDigest = SaveIntegrity.sha256Hex(sourceBytes)
                writeAndSync(destination, sourceBytes)
                val writtenBytes = readBytes(destination)
                if (SaveIntegrity.sha256Hex(writtenBytes) != expectedDigest) {
                    throw IOException("Fallback replacement read-back checksum mismatch")
                }
                deleteFile(source)
            }
            if (parkedExisting) {
                deleteFile(parkedPrev)
            }
        } catch (t: Throwable) {
            if (parkedExisting) {
                runCatching {
                    if (exists(destination)) {
                        deleteFile(destination)
                    }
                    rawRename(parkedPrev, destination)
                }
            }
            throw if (t is IOException) t else IOException("Legacy fallback replacement failed", t)
        }
    }

    override fun syncDirectory(dir: File) {
        if (useNioAtomicMove) {
            NioMoveHelper.syncDirectoryBestEffort(dir)
        }
    }

    override fun deleteFile(file: File): Boolean = file.delete()

    companion object {
        const val LEGACY_PARK_SUFFIX = ".prev"

        internal fun detectNioSupport(): Boolean {
            val sdkInt = runCatching { Build.VERSION.SDK_INT }.getOrDefault(0)
            if (sdkInt >= Build.VERSION_CODES.O) return true
            if (sdkInt in 1 until Build.VERSION_CODES.O) return false
            // Pure JVM unit test environment (Build.VERSION.SDK_INT == 0)
            return runCatching {
                Class.forName("java.nio.file.Files")
                true
            }.getOrDefault(false)
        }
    }
}

/**
 * Isolated helper holding `java.nio.file.*` references so Dalvik/ART on Android API 24–25
 * never attempts to resolve API 26+ classes during class verification of `PlatformSaveFileOps`.
 */
private object NioMoveHelper {
    fun moveAtomically(source: File, destination: File) {
        val srcPath = source.toPath()
        val dstPath = destination.toPath()
        try {
            Files.move(
                srcPath,
                dstPath,
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING
            )
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(srcPath, dstPath, StandardCopyOption.REPLACE_EXISTING)
        }
    }

    fun syncDirectoryBestEffort(dir: File) {
        runCatching {
            FileChannel.open(dir.toPath(), StandardOpenOption.READ).use { channel ->
                channel.force(true)
            }
        }
    }
}
