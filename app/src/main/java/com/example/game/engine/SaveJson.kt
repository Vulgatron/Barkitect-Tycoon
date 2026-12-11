package com.example.game.engine

/**
 * Pure-Kotlin, zero-dependency RFC-8259 JSON DOM & serializer for SaveManager.
 * Runs identically on Android devices and pure JVM unit tests without android.jar stubs.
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
        is String -> v.toDoubleOrNull()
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

internal object SaveJson {

    fun parseObject(raw: String): JsonObj {
        val parser = Parser(raw)
        val value = parser.parseValue()
        parser.skipWhitespace()
        if (!parser.isEnd()) {
            throw IllegalArgumentException("Unexpected trailing characters in JSON")
        }
        return value as? JsonObj ?: throw IllegalArgumentException("Root JSON value must be an object")
    }

    internal fun writeValue(sb: StringBuilder, value: Any?) {
        when (value) {
            null -> sb.append("null")
            is JsonObj -> value.writeTo(sb)
            is JsonArr -> value.writeTo(sb)
            is String -> writeString(sb, value)
            is Boolean -> sb.append(if (value) "true" else "false")
            is Double -> {
                if (value.isNaN() || value.isInfinite()) sb.append("0") else sb.append(value)
            }
            is Float -> {
                if (value.isNaN() || value.isInfinite()) sb.append("0") else sb.append(value)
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

    private class Parser(private val src: String) {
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

        fun parseValue(): Any? {
            skipWhitespace()
            if (isEnd()) throw IllegalArgumentException("Unexpected end of JSON")
            return when (val ch = src[pos]) {
                '{' -> parseObj()
                '[' -> parseArr()
                '"' -> parseStr()
                't' -> parseLiteral("true", true)
                'f' -> parseLiteral("false", false)
                'n' -> parseLiteral("null", null)
                '-', in '0'..'9' -> parseNumber()
                else -> throw IllegalArgumentException("Unexpected character '$ch' at $pos")
            }
        }

        private fun parseObj(): JsonObj {
            pos++ // '{'
            val obj = JsonObj()
            skipWhitespace()
            if (!isEnd() && src[pos] == '}') {
                pos++
                return obj
            }
            while (true) {
                skipWhitespace()
                if (isEnd() || src[pos] != '"') throw IllegalArgumentException("Expected string key at $pos")
                val key = parseStr()
                skipWhitespace()
                if (isEnd() || src[pos] != ':') throw IllegalArgumentException("Expected ':' at $pos")
                pos++
                val value = parseValue()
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

        private fun parseArr(): JsonArr {
            pos++ // '['
            val arr = JsonArr()
            skipWhitespace()
            if (!isEnd() && src[pos] == ']') {
                pos++
                return arr
            }
            while (true) {
                arr.put(parseValue())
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
            pos++ // opening '"'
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
                    else -> sb.append(ch)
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
            while (pos < src.length && src[pos] in '0'..'9') pos++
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
                token.toDouble()
            } else {
                token.toLongOrNull() ?: token.toDouble()
            }
        }
    }
}
