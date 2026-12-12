package com.example.web

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

/**
 * Serves the unified `/docs/` web bundle directly from packaged APK assets on a secure
 * virtual HTTPS origin (`https://appassets.barkitect.local/`) with zero network access.
 */
class BarkitectAssetInterceptor(private val context: Context) {

    companion object {
        const val VIRTUAL_HOST = "appassets.barkitect.local"
        const val ENTRY_URL = "https://$VIRTUAL_HOST/index.html"

        internal fun normalizeAssetPath(rawPath: String): String? {
            val trimmed = rawPath.substringBefore('?').substringBefore('#').trimStart('/')
            val candidate = if (trimmed.isEmpty()) "index.html" else trimmed
            val parts = candidate.split('/')
            val out = ArrayList<String>(parts.size)
            for (part in parts) {
                when {
                    part.isEmpty() || part == "." -> continue
                    part == ".." -> return null
                    else -> out.add(part)
                }
            }
            return if (out.isEmpty()) "index.html" else out.joinToString("/")
        }

        internal fun mimeTypeFor(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".webmanifest") -> "application/manifest+json"
                lower.endsWith(".json") -> "application/json"
                lower.endsWith(".ico") -> "image/x-icon"
                else -> "application/octet-stream"
            }
        }
    }

    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url ?: return notFound()
        return interceptUri(uri)
    }

    fun interceptUri(uri: Uri): WebResourceResponse? {
        if (!uri.host.equals(VIRTUAL_HOST, ignoreCase = true)) {
            return WebResourceResponse(
                "text/plain",
                "UTF-8",
                403,
                "Offline Only",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0))
            )
        }

        val rawPath = (uri.path ?: "").trimStart('/')
        val cleanPath = normalizeAssetPath(rawPath) ?: return notFound()

        return runCatching {
            val stream = context.assets.open(cleanPath)
            val mime = mimeTypeFor(cleanPath)
            val encoding = if (isTextMime(mime)) "UTF-8" else null
            WebResourceResponse(
                mime,
                encoding,
                200,
                "OK",
                mapOf("Cache-Control" to "no-store, no-cache, must-revalidate"),
                stream
            )
        }.getOrElse {
            notFound()
        }
    }

    private fun isTextMime(mime: String): Boolean =
        mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg")

    private fun notFound(): WebResourceResponse = WebResourceResponse(
        "text/plain",
        "UTF-8",
        404,
        "Not Found",
        emptyMap(),
        ByteArrayInputStream(ByteArray(0))
    )
}
