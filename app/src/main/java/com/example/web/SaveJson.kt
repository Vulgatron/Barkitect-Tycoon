package com.example.web

/**
 * Pure-Kotlin, zero-dependency RFC-8259 JSON DOM & serializer for UnifiedSaveStore
 * and LegacyAndroidSaveMigrator. Runs identically on Android and pure JVM unit tests.
 *
 * Enforces hard payload-size, nesting-depth, collection-size, and finite-number bounds
 * during parsing (before unbounded allocation or recursive descent) and during serialization.
 */
internal class JsonObj(
    private val map: LinkedHashMap<String, Any?> = LinkedHashMap()
) {
    fun put(key: String, value: Any?): JsonObj {
        map[key] = value
        return this
    }

    fun has(key: String): Boolean = map.containsKey(key)

    fun isNull(key: String): Boolean = map[key] == null

    fun size(): Int = map.size

    fun raw(key: String): Any? = map[key]

    fun entries(): Set<Map.Entry<String, Any?>> = map.entries

    fun keys(): Iterator<String> = map.keys.iterator()

    fun getString(key: String): String =
        map[key] as? String ?: throw IllegalArgumentException("Missing string key '$key'")

    fun optString(key: String, fallback: String = ""): String =
        when (val v = map[key]) {
            is String -> v
            null -> fallback
            else -> v.toString()
        }

    fun getInt(key: String): Int =
        asNumber(map[key])?.toInt() ?: throw IllegalArgumentException("Missing int key '$key'")

    fun optInt(key: String, fallback: Int = 0): Int =
        asNumber(map[key])?.toInt() ?: fallback

    fun optLong(key: String, fallback: Long = 0L): Long =
        asNumber(map[key])?.toLong() ?: fallback

    fun getDouble(key: String): Double =
        asNumber(map[key])?.toDouble() ?: throw IllegalArgumentException("Missing double key '$key'")

    fun optDouble(key: String, fallback: Double = 0.0): Double =
        asNumber(map[key])?.toDouble() ?: fallback

    fun optBoolean(key: String, fallback: Boolean = false): Boolean =
        when (val v = map[key]) {
            is Boolean -> v
            is String -> v.equals("true", ignoreCase = true)
            else -> fallback
        }

    fun getJSONObject(key: String): JsonObj =
        map[key] as? JsonObj ?: throw IllegalArgumentException("Missing object key '$key'")

    fun optJSONObject(key: String): JsonObj? = map[key] as? JsonObj

    fun getJSONArray(key: String): JsonArr =
        map[key] as? JsonArr ?: throw IllegalArgumentException("Missing array key '$key'")

    fun optJSONArray(key: String): JsonArr? = map[key] as? JsonArr

    override fun toString(): String {
        val sb = StringBuilder(256)
        writeTo(sb)
        return sb.toString()
    }

    internal fun writeTo(sb: StringBuilder) {
        sb.append('{')
        var first = true
        for ((k, v) in map) {
            if (!first) sb.append(',')
            first = false
            SaveJson.writeString(sb, k)
            sb.append(':')
            SaveJson.writeValue(sb, v)
        }
        sb.append('}')
    }

    private fun asNumber(v: Any?): Number? = when (v) {
        is Number -> v
        is String -> v.toDoubleOrNull()?.takeIf { it.isFinite() }
        else -> null
    }
}

internal class JsonArr(
    private val list: ArrayList<Any?> = ArrayList()
) {
    constructor(items: Collection<Any?>) : this(ArrayList(items))

    fun put(value: Any?): JsonArr {
        list.add(value)
        return this
    }

    fun length(): Int = list.size

    fun raw(index: Int): Any? = list.getOrNull(index)

    fun getJSONObject(index: Int): JsonObj =
        list[index] as? JsonObj ?: throw IllegalArgumentException("Element $index is not a JSON object")

    fun optJSONObject(index: Int): JsonObj? = list.getOrNull(index) as? JsonObj

    fun optString(index: Int, fallback: String = ""): String =
        when (val v = list.getOrNull(index)) {
            is String -> v
            null -> fallback
            else -> v.toString()
        }

    fun optInt(index: Int, fallback: Int = 0): Int =
        when (val v = list.getOrNull(index)) {
            is Number -> v.toInt()
            is String -> v.toIntOrNull() ?: fallback
            else -> fallback
        }

    override fun toString(): String {
        val sb = StringBuilder(128)
        writeTo(sb)
        return sb.toString()
    }

    internal fun writeTo(sb: StringBuilder) {
        sb.append('[')
        for (i in list.indices) {
            if (i > 0) sb.append(',')
            SaveJson.writeValue(sb, list[i])
        }
        sb.append(']')
    }
}

internal class JsonLimitExceededException(message: String) : IllegalArgumentException(message)

internal object SaveJson {
    /** Matches JS `MAX_IMPORT_BYTES` and `MainActivity.MAX_IMPORT_BYTES`. */
    const val MAX_JSON_BYTES: Int = 12 * 1024 * 1024

    /** Matches JS `MAX_OBJECT_DEPTH` to prevent stack overflow before recursive descent. */
    const val MAX_NESTING_DEPTH: Int = 32

    /** Hard ceiling per single object/array enforced incrementally during parsing. */
    const val MAX_COLLECTION_ENTRIES: Int = 20_000

    fun parseObject(
        raw: String,
        maxBytes: Int = MAX_JSON_BYTES,
        maxDepth: Int = MAX_NESTING_DEPTH,
        maxCollectionEntries: Int = MAX_COLLECTION_ENTRIES
    ): JsonObj {
        // Fast-path character length check before allocating any byte array or parser structures.
        if (raw.length > maxBytes) {
            throw JsonLimitExceededException("JSON payload exceeds maximum byte limit")
        }
        // Only compute exact UTF-8 byte length if multi-byte characters could push it over maxBytes.
        if (raw.length > maxBytes / 4) {
            val byteLen = utf8ByteLength(raw)
            if (byteLen > maxBytes) {
                throw JsonLimitExceededException("JSON payload exceeds maximum UTF-8 byte limit")
            }
        }
        val parser = Parser(raw, maxDepth, maxCollectionEntries)
        val value = parser.parseValue(depth = 0)
        parser.skipWhitespace()
        if (!parser.isEnd()) {
            throw IllegalArgumentException("Unexpected trailing characters in JSON")
        }
        return value as? JsonObj ?: throw IllegalArgumentException("Root JSON value must be an object")
    }

    internal fun utf8ByteLength(s: String): Int {
        var count = 0
        var i = 0
        val n = s.length
        while (i < n) {
            val c = s[i].code
            when {
                c < 0x80 -> count += 1
                c < 0x800 -> count += 2
                c in 0xD800..0xDBFF && i + 1 < n && s[i + 1].code in 0xDC00..0xDFFF -> {
                    count += 4
                    i++
                }
                else -> count += 3
            }
            i++
        }
        return count
    }

    internal fun writeValue(sb: StringBuilder, value: Any?) {
        when (value) {
            null -> sb.append("null")
            is JsonObj -> value.writeTo(sb)
            is JsonArr -> value.writeTo(sb)
            is String -> writeString(sb, value)
            is Boolean -> sb.append(if (value) "true" else "false")
            is Double -> {
                if (!value.isFinite()) {
                    throw IllegalArgumentException("Non-finite Double value cannot be serialized to JSON")
                }
                sb.append(value)
            }
            is Float -> {
                if (!value.isFinite()) {
                    throw IllegalArgumentException("Non-finite Float value cannot be serialized to JSON")
                }
                sb.append(value)
            }
            is Number -> sb.append(value.toString())
            else -> writeString(sb, value.toString())
        }
    }

    internal fun writeString(sb: StringBuilder, s: String) {
        sb.append('"')
        for (i in s.indices) {
            when (val ch = s[i]) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> {
                    if (ch.code < 0x20) {
                        sb.append("\\u")
                        sb.append(ch.code.toString(16).padStart(4, '0'))
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        sb.append('"')
    }

    private class Parser(
        private val src: String,
        private val maxDepth: Int,
        private val maxCollectionEntries: Int
    ) {
        private var pos = 0

        fun isEnd(): Boolean = pos >= src.length

        fun skipWhitespace() {
            while (pos < src.length) {
                when (src[pos]) {
                    ' ', '\t', '\r', '\n' -> pos++
                    else -> return
                }
            }
        }

        fun parseValue(depth: Int): Any? {
            skipWhitespace()
            if (isEnd()) throw IllegalArgumentException("Unexpected end of JSON")
            return when (val ch = src[pos]) {
                '{' -> parseObj(depth + 1)
                '[' -> parseArr(depth + 1)
                '"' -> parseStr()
                't' -> parseLiteral("true", true)
                'f' -> parseLiteral("false", false)
                'n' -> parseLiteral("null", null)
                '-', in '0'..'9' -> parseNumber()
                else -> throw IllegalArgumentException("Unexpected character '$ch' at $pos")
            }
        }

        private fun parseObj(nextDepth: Int): JsonObj {
            if (nextDepth > maxDepth) {
                throw JsonLimitExceededException("JSON nesting depth exceeds limit ($maxDepth)")
            }
            pos++
            val obj = JsonObj()
            skipWhitespace()
            if (!isEnd() && src[pos] == '}') {
                pos++
                return obj
            }
            var entries = 0
            while (true) {
                skipWhitespace()
                if (isEnd() || src[pos] != '"') throw IllegalArgumentException("Expected string key at $pos")
                entries++
                if (entries > maxCollectionEntries) {
                    throw JsonLimitExceededException("JSON object entry count exceeds limit ($maxCollectionEntries)")
                }
                val key = parseStr()
                skipWhitespace()
                if (isEnd() || src[pos] != ':') throw IllegalArgumentException("Expected ':' at $pos")
                pos++
                val value = parseValue(nextDepth)
                obj.put(key, value)
                skipWhitespace()
                if (isEnd()) throw IllegalArgumentException("Unterminated JSON object")
                when (src[pos]) {
                    ',' -> pos++
                    '}' -> {
                        pos++
                        return obj
                    }
                    else -> throw IllegalArgumentException("Expected ',' or '}' at $pos")
                }
            }
        }

        private fun parseArr(nextDepth: Int): JsonArr {
            if (nextDepth > maxDepth) {
                throw JsonLimitExceededException("JSON nesting depth exceeds limit ($maxDepth)")
            }
            pos++
            val arr = JsonArr()
            skipWhitespace()
            if (!isEnd() && src[pos] == ']') {
                pos++
                return arr
            }
            var count = 0
            while (true) {
                count++
                if (count > maxCollectionEntries) {
                    throw JsonLimitExceededException("JSON array length exceeds limit ($maxCollectionEntries)")
                }
                arr.put(parseValue(nextDepth))
                skipWhitespace()
                if (isEnd()) throw IllegalArgumentException("Unterminated JSON array")
                when (src[pos]) {
                    ',' -> pos++
                    ']' -> {
                        pos++
                        return arr
                    }
                    else -> throw IllegalArgumentException("Expected ',' or ']' at $pos")
                }
            }
        }

        private fun parseStr(): String {
            pos++
            val sb = StringBuilder()
            while (pos < src.length) {
                val ch = src[pos++]
                when (ch) {
                    '"' -> return sb.toString()
                    '\\' -> {
                        if (pos >= src.length) throw IllegalArgumentException("Unterminated escape sequence")
                        when (val esc = src[pos++]) {
                            '"' -> sb.append('"')
                            '\\' -> sb.append('\\')
                            '/' -> sb.append('/')
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                if (pos + 4 > src.length) throw IllegalArgumentException("Invalid unicode escape")
                                val hex = src.substring(pos, pos + 4)
                                sb.append(hex.toInt(16).toChar())
                                pos += 4
                            }
                            else -> throw IllegalArgumentException("Invalid escape '\\$esc'")
                        }
                    }
                    else -> {
                        if (ch.code < 0x20) {
                            throw IllegalArgumentException("Unescaped control character in JSON string")
                        }
                        sb.append(ch)
                    }
                }
            }
            throw IllegalArgumentException("Unterminated JSON string")
        }

        private fun parseLiteral(expected: String, value: Any?): Any? {
            if (src.startsWith(expected, pos)) {
                pos += expected.length
                return value
            }
            throw IllegalArgumentException("Invalid literal at $pos")
        }

        private fun parseNumber(): Number {
            val start = pos
            if (src[pos] == '-') pos++
            if (pos >= src.length || src[pos] !in '0'..'9') {
                throw IllegalArgumentException("Invalid number at $start")
            }
            if (src[pos] == '0') {
                pos++
                if (pos < src.length && src[pos] in '0'..'9') {
                    throw IllegalArgumentException("Leading zeros are not permitted in JSON numbers")
                }
            } else {
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            var isFloat = false
            if (pos < src.length && src[pos] == '.') {
                isFloat = true
                pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid fraction at $pos")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            if (pos < src.length && (src[pos] == 'e' || src[pos] == 'E')) {
                isFloat = true
                pos++
                if (pos < src.length && (src[pos] == '+' || src[pos] == '-')) pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid exponent at $pos")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            val token = src.substring(start, pos)
            return if (isFloat) {
                val d = token.toDouble()
                if (!d.isFinite()) {
                    throw IllegalArgumentException("Non-finite numeric value in JSON")
                }
                d
            } else {
                val asLong = token.toLongOrNull()
                if (asLong != null) {
                    asLong
                } else {
                    val d = token.toDouble()
                    if (!d.isFinite()) {
                        throw IllegalArgumentException("Non-finite numeric value in JSON")
                    }
                    d
                }
            }
        }
    }
}
