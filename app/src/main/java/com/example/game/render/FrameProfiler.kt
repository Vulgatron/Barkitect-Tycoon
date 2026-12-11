package com.example.game.render

/**
 * Lightweight, allocation-free rolling performance telemetry for simulation ticks
 * and Canvas 3D render frames. Strictly read-only observation — never mutates simulation state.
 */
data class FrameProfileSnapshot(
    val simAvgMs: Float,
    val simMaxMs: Float,
    val renderAvgMs: Float,
    val renderMaxMs: Float,
    val lastFrameFaces: Int,
    val simSamples: Int,
    val renderSamples: Int
)

object FrameProfiler {
    private const val WINDOW = 60

    private val simSamplesNs = LongArray(WINDOW)
    private var simCursor = 0
    private var simCount = 0

    private val renderSamplesNs = LongArray(WINDOW)
    private var renderCursor = 0
    private var renderCount = 0

    private var currentFrameFaces = 0
    private var lastCompletedFrameFaces = 0

    @Synchronized
    fun recordSimTickNs(durationNs: Long) {
        simSamplesNs[simCursor] = durationNs.coerceAtLeast(0L)
        simCursor = (simCursor + 1) % WINDOW
        if (simCount < WINDOW) simCount++
    }

    @Synchronized
    fun beginRenderFrame() {
        currentFrameFaces = 0
    }

    @Synchronized
    fun recordFlushedFaces(faceCount: Int) {
        currentFrameFaces += faceCount.coerceAtLeast(0)
    }

    @Synchronized
    fun recordRenderFrameNs(durationNs: Long) {
        renderSamplesNs[renderCursor] = durationNs.coerceAtLeast(0L)
        renderCursor = (renderCursor + 1) % WINDOW
        if (renderCount < WINDOW) renderCount++
        lastCompletedFrameFaces = currentFrameFaces
    }

    @Synchronized
    fun snapshot(): FrameProfileSnapshot {
        val (simAvg, simMax) = summarize(simSamplesNs, simCount)
        val (renAvg, renMax) = summarize(renderSamplesNs, renderCount)
        return FrameProfileSnapshot(
            simAvgMs = simAvg,
            simMaxMs = simMax,
            renderAvgMs = renAvg,
            renderMaxMs = renMax,
            lastFrameFaces = lastCompletedFrameFaces,
            simSamples = simCount,
            renderSamples = renderCount
        )
    }

    @Synchronized
    fun reset() {
        simCursor = 0
        simCount = 0
        renderCursor = 0
        renderCount = 0
        currentFrameFaces = 0
        lastCompletedFrameFaces = 0
    }

    private fun summarize(buf: LongArray, count: Int): Pair<Float, Float> {
        if (count <= 0) return 0f to 0f
        var sum = 0L
        var max = 0L
        for (i in 0 until count) {
            val v = buf[i]
            sum += v
            if (v > max) max = v
        }
        return (sum.toFloat() / count / 1_000_000f) to (max.toFloat() / 1_000_000f)
    }
}
