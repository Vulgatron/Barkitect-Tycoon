package com.example.game.engine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.example.game.model.PhotoComment
import com.example.game.model.SavedPhotoMeta
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/**
 * Zero-permission local Park Photo Gallery storage for manual & auto-captured snapshots.
 * Stores captured PNG images, moment metadata, and visitor social comments inside app-private filesDir.
 */
object PhotoStorage {
    private const val PHOTOS_DIR = "barkitect_photos"
    private const val INDEX_FILE = "photos_index.json"

    private fun photosDir(context: Context): File =
        File(context.filesDir, PHOTOS_DIR).apply { if (!exists()) mkdirs() }

    fun loadGallery(context: Context): List<SavedPhotoMeta> = runCatching {
        val index = File(photosDir(context), INDEX_FILE)
        if (!index.exists()) return emptyList()
        val arr = JSONArray(index.readText())
        val list = mutableListOf<SavedPhotoMeta>()
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            val fn = obj.getString("fileName")
            if (File(photosDir(context), fn).exists()) {
                val comments = mutableListOf<PhotoComment>()
                val cArr = obj.optJSONArray("comments")
                if (cArr != null) {
                    for (j in 0 until cArr.length()) {
                        val c = cArr.getJSONObject(j)
                        comments.add(
                            PhotoComment(
                                id = c.optString("id", "c_$j"),
                                authorName = c.optString("author", "Park Fan"),
                                handle = c.optString("handle", "@paw_fan"),
                                text = c.optString("text", ""),
                                likes = c.optInt("likes", 3)
                            )
                        )
                    }
                }
                list.add(
                    SavedPhotoMeta(
                        id = obj.getString("id"),
                        fileName = fn,
                        parkName = obj.optString("parkName", "Neighborhood Meadow"),
                        dayNumber = obj.optInt("dayNumber", 1),
                        weatherLabel = obj.optString("weatherLabel", "Sunny"),
                        eventTitle = obj.optString("eventTitle", "").ifBlank { null },
                        filterLabel = obj.optString("filterLabel", "Natural"),
                        dogCount = obj.optInt("dogCount", 0),
                        timestampMs = obj.optLong("timestampMs", 0L),
                        isAutoCaptured = obj.optBoolean("isAuto", false),
                        momentTitle = obj.optString("momentTitle", "Park Postcard"),
                        caption = obj.optString("caption", ""),
                        category = obj.optString("category", "Manual"),
                        subjectDogName = obj.optString("subjectDog", "").ifBlank { null },
                        postedToSocial = obj.optBoolean("postedToSocial", false),
                        comments = comments
                    )
                )
            }
        }
        list.sortedByDescending { it.timestampMs }
    }.getOrDefault(emptyList())

    fun savePhoto(
        context: Context,
        bitmap: Bitmap,
        parkName: String,
        dayNumber: Int,
        weatherLabel: String,
        eventTitle: String?,
        filterLabel: String,
        dogCount: Int,
        isAutoCaptured: Boolean = false,
        momentTitle: String = "Park Postcard",
        caption: String = "",
        category: String = "Manual",
        subjectDogName: String? = null,
        postedToSocial: Boolean = false,
        comments: List<PhotoComment> = emptyList()
    ): SavedPhotoMeta? = runCatching {
        val ts = System.currentTimeMillis()
        val id = "photo_${ts}_${(100..999).random()}"
        val fileName = "$id.png"
        val outFile = File(photosDir(context), fileName)
        FileOutputStream(outFile).use { fos ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, fos)
        }
        val meta = SavedPhotoMeta(
            id = id,
            fileName = fileName,
            parkName = parkName,
            dayNumber = dayNumber,
            weatherLabel = weatherLabel,
            eventTitle = eventTitle,
            filterLabel = filterLabel,
            dogCount = dogCount,
            timestampMs = ts,
            isAutoCaptured = isAutoCaptured,
            momentTitle = momentTitle,
            caption = caption,
            category = category,
            subjectDogName = subjectDogName,
            postedToSocial = postedToSocial,
            comments = comments
        )
        val existing = loadGallery(context)
        val combined = listOf(meta) + existing
        val kept = combined.take(24)
        // Clean up oldest evicted PNG files beyond album capacity
        combined.drop(24).forEach { evicted ->
            runCatching { File(photosDir(context), evicted.fileName).delete() }
        }
        writeIndex(context, kept)
        meta
    }.getOrNull()

    fun updatePhotoSocialState(
        context: Context,
        photoId: String,
        postedToSocial: Boolean,
        comments: List<PhotoComment>
    ): List<SavedPhotoMeta> {
        val updated = loadGallery(context).map { meta ->
            if (meta.id == photoId) {
                meta.copy(postedToSocial = postedToSocial, comments = comments)
            } else meta
        }
        writeIndex(context, updated)
        return updated
    }

    fun loadBitmap(context: Context, fileName: String): Bitmap? = runCatching {
        val file = File(photosDir(context), fileName)
        if (!file.exists()) return null
        BitmapFactory.decodeFile(file.absolutePath)
    }.getOrNull()

    fun deletePhoto(context: Context, id: String): List<SavedPhotoMeta> {
        val current = loadGallery(context)
        val target = current.firstOrNull { it.id == id }
        if (target != null) {
            runCatching { File(photosDir(context), target.fileName).delete() }
        }
        val remaining = current.filterNot { it.id == id }
        writeIndex(context, remaining)
        return remaining
    }

    private fun writeIndex(context: Context, list: List<SavedPhotoMeta>) {
        val arr = JSONArray()
        for (p in list) {
            val cArr = JSONArray()
            for (c in p.comments) {
                cArr.put(
                    JSONObject()
                        .put("id", c.id)
                        .put("author", c.authorName)
                        .put("handle", c.handle)
                        .put("text", c.text)
                        .put("likes", c.likes)
                )
            }
            arr.put(
                JSONObject()
                    .put("id", p.id)
                    .put("fileName", p.fileName)
                    .put("parkName", p.parkName)
                    .put("dayNumber", p.dayNumber)
                    .put("weatherLabel", p.weatherLabel)
                    .put("eventTitle", p.eventTitle ?: "")
                    .put("filterLabel", p.filterLabel)
                    .put("dogCount", p.dogCount)
                    .put("timestampMs", p.timestampMs)
                    .put("isAuto", p.isAutoCaptured)
                    .put("momentTitle", p.momentTitle)
                    .put("caption", p.caption)
                    .put("category", p.category)
                    .put("subjectDog", p.subjectDogName ?: "")
                    .put("postedToSocial", p.postedToSocial)
                    .put("comments", cArr)
            )
        }
        File(photosDir(context), INDEX_FILE).writeText(arr.toString())
    }
}
