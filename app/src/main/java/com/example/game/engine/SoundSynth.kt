package com.example.game.engine

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/**
 * Pure procedural PCM synthesizer using Android AudioTrack (zero external audio files).
 * Generates warm, tactile tycoon SFX for sales, dog barks, placement, demolition, alerts, and upgrades.
 */
class SoundSynth {
    @Volatile
    var muted: Boolean = false

    private val executor = Executors.newSingleThreadExecutor()
    private val sampleRate = 22050
    private var lastBarkMs = 0L
    private var lastCashMs = 0L

    fun playCash() {
        val now = System.currentTimeMillis()
        if (muted || now - lastCashMs < 140L) return
        lastCashMs = now
        playAsync {
            val dur = 0.19f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val env = exp(-t * 16f)
                val freq = if (t < 0.065f) 1046.5f else 1567.98f // C6 -> G6 pleasant cash chime
                val sample = (sin(2.0 * PI * freq * t) * 0.65 + sin(2.0 * PI * freq * 2.0 * t) * 0.25) * env
                pcm[i] = (sample * Short.MAX_VALUE * 0.30).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playBark(isSmallDog: Boolean) {
        val now = System.currentTimeMillis()
        if (muted || now - lastBarkMs < 900L) return
        lastBarkMs = now
        playAsync {
            val dur = 0.14f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            val baseF = if (isSmallDog) 640f else 330f
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val env = sin((t / dur) * PI).toFloat() * exp(-t * 9f)
                val sweep = baseF * (1.28f - t * 3.8f).coerceAtLeast(0.65f)
                val tone = sin(2.0 * PI * sweep * t) * 0.7 + sin(2.0 * PI * sweep * 1.5 * t) * 0.2
                val breath = (Random.nextFloat() * 2f - 1f) * 0.12f
                pcm[i] = ((tone + breath) * env * Short.MAX_VALUE * 0.24).toInt()
                    .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playPlace() {
        if (muted) return
        playAsync {
            val dur = 0.085f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val env = exp(-t * 42f)
                val freq = 195f - t * 900f
                val s = sin(2.0 * PI * freq.coerceAtLeast(70f) * t) * env
                pcm[i] = (s * Short.MAX_VALUE * 0.38).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playBulldoze() {
        if (muted) return
        playAsync {
            val dur = 0.13f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val env = exp(-t * 22f)
                val rumble = sin(2.0 * PI * (120f - t * 420f).coerceAtLeast(55f) * t) * 0.65
                val grit = (Random.nextFloat() * 2f - 1f) * 0.35
                pcm[i] = ((rumble + grit) * env * Short.MAX_VALUE * 0.30).toInt()
                    .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playAlert() {
        if (muted) return
        playAsync {
            val dur = 0.28f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val freq = if (t < 0.13f) 587.33f else 440f // D5 -> A4 soft warning
                val localT = if (t < 0.13f) t else t - 0.13f
                val env = exp(-localT * 14f)
                val s = sin(2.0 * PI * freq * t) * env
                pcm[i] = (s * Short.MAX_VALUE * 0.25).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playUpgrade() {
        if (muted) return
        playAsync {
            val dur = 0.32f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            val notes = floatArrayOf(523.25f, 659.25f, 783.99f, 1046.5f)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                val idx = ((t / 0.08f).toInt()).coerceIn(0, 3)
                val localT = t - idx * 0.08f
                val env = exp(-localT * 12f)
                val s = sin(2.0 * PI * notes[idx] * t) * 0.75 + sin(2.0 * PI * notes[idx] * 2f * t) * 0.2
                pcm[i] = (s * env * Short.MAX_VALUE * 0.26).toInt()
                    .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    fun playShutter() {
        if (muted) return
        playAsync {
            val dur = 0.11f
            val n = (sampleRate * dur).toInt()
            val pcm = ShortArray(n)
            for (i in 0 until n) {
                val t = i.toFloat() / sampleRate
                // Crisp mechanical two-stage click (mirror flip + shutter close)
                val click1 = if (t < 0.035f) exp(-t * 140f) else 0f
                val click2 = if (t >= 0.055f) exp(-(t - 0.055f) * 120f) else 0f
                val noise = (Random.nextFloat() * 2f - 1f) * 0.65f + sin(2.0 * PI * 1400.0 * t).toFloat() * 0.35f
                val sample = noise * (click1 + click2 * 0.85f)
                pcm[i] = (sample * Short.MAX_VALUE * 0.42).toInt()
                    .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
            }
            pcm
        }
    }

    private fun playAsync(generator: () -> ShortArray) {
        executor.execute {
            runCatching {
                val pcm = generator()
                val byteLen = pcm.size * 2
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(byteLen)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()
                track.write(pcm, 0, pcm.size)
                track.play()
                val sleepMs = (pcm.size * 1000L / sampleRate) + 40L
                Thread.sleep(sleepMs)
                track.stop()
                track.release()
            }
        }
    }

    fun release() {
        executor.shutdownNow()
    }
}
