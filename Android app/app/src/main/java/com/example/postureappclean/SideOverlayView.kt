package com.example.postureappclean

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult
import kotlin.math.hypot
import kotlin.math.max

class SideOverlayView(context: Context) : View(context) {

    private var result: PoseLandmarkerResult? = null
    private var imageWidth = 1
    private var imageHeight = 1

    private var isEditable = false
    private val editablePoints = mutableListOf<EditablePoint>()
    private var selectedPointIndex = -1

    private var guidanceText = ""
    private var showGuidance = false

    private val hitRadiusPx = dpToPx(42f)
    private val majorDotRadius = dpToPx(9f)
    private val minorDotRadius = dpToPx(8f)

    data class EditablePoint(
        val id: Int,
        var x: Float,
        var y: Float
    )

    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.RED
        style = Paint.Style.FILL
    }

    private val bodyLinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(255, 230, 0)
        strokeWidth = dpToPx(3f)
        style = Paint.Style.STROKE
    }

    private val greenLinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(0, 255, 0)
        strokeWidth = dpToPx(4f)
        style = Paint.Style.STROKE
    }

    private val redFramePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.RED
        strokeWidth = dpToPx(4f)
        style = Paint.Style.STROKE
    }

    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(60, 255, 255, 255)
        strokeWidth = dpToPx(1f)
        style = Paint.Style.STROKE
    }

    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = dpToPx(13f)
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }

    private val redLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.RED
        textSize = dpToPx(15f)
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }

    private val bannerTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = dpToPx(17f)
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }

    private val bannerBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(175, 0, 0, 0)
        style = Paint.Style.FILL
    }

    init {
        isClickable = true
        isFocusable = true
    }

    private fun dpToPx(dp: Float): Float {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            dp,
            resources.displayMetrics
        )
    }

    fun setEditable(editable: Boolean) {
        isEditable = editable
        invalidate()
    }

    fun setGuidance(text: String, show: Boolean) {
        guidanceText = text
        showGuidance = show
        invalidate()
    }

    fun setResult(res: PoseLandmarkerResult?, imgWidth: Int, imgHeight: Int) {
        result = res
        imageWidth = imgWidth
        imageHeight = imgHeight
        rebuildEditablePoints()
        invalidate()
    }

    fun getEditablePoints(): List<EditablePoint> {
        return editablePoints.toList()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        rebuildEditablePoints()
    }

    private fun rebuildEditablePoints() {
        editablePoints.clear()

        val res = result ?: return
        val landmarks = res.landmarks().firstOrNull() ?: return
        if (landmarks.size <= 28 || width == 0 || height == 0) return

        val scale = max(
            width.toFloat() / imageWidth,
            height.toFloat() / imageHeight
        )

        val offsetX = (width - imageWidth * scale) / 2f
        val offsetY = (height - imageHeight * scale) / 2f

        fun mapX(lm: NormalizedLandmark): Float {
            return lm.x() * imageWidth * scale + offsetX
        }

        fun mapY(lm: NormalizedLandmark): Float {
            return lm.y() * imageHeight * scale + offsetY
        }

        val leftScore =
            landmarks[7].visibility().orElse(0f) +
                    landmarks[11].visibility().orElse(0f) +
                    landmarks[23].visibility().orElse(0f) +
                    landmarks[25].visibility().orElse(0f) +
                    landmarks[27].visibility().orElse(0f)

        val rightScore =
            landmarks[8].visibility().orElse(0f) +
                    landmarks[12].visibility().orElse(0f) +
                    landmarks[24].visibility().orElse(0f) +
                    landmarks[26].visibility().orElse(0f) +
                    landmarks[28].visibility().orElse(0f)

        val selectedIndices = if (leftScore >= rightScore) {
            listOf(7, 11, 23, 25, 27)
        } else {
            listOf(8, 12, 24, 26, 28)
        }

        for (index in selectedIndices) {
            val lm = landmarks[index]
            editablePoints.add(
                EditablePoint(
                    id = index,
                    x = mapX(lm),
                    y = mapY(lm)
                )
            )
        }
    }

    private fun pointById(vararg ids: Int): EditablePoint? {
        for (id in ids) {
            val point = editablePoints.find { it.id == id }
            if (point != null) return point
        }
        return null
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        if (isEditable) {
            drawGrid(canvas)
            drawAlignmentFrame(canvas)
            drawEditInstruction(canvas)
        } else {
            drawLiveFrame(canvas)
        }

        drawSideOverlay(canvas)

        if (showGuidance && guidanceText.isNotBlank() && !isEditable) {
            drawGuidanceBanner(canvas)
        }
    }

    private fun drawGrid(canvas: Canvas) {
        val spacing = dpToPx(36f)

        var x = 0f
        while (x <= width) {
            canvas.drawLine(x, 0f, x, height.toFloat(), gridPaint)
            x += spacing
        }

        var y = 0f
        while (y <= height) {
            canvas.drawLine(0f, y, width.toFloat(), y, gridPaint)
            y += spacing
        }
    }

    private fun drawAlignmentFrame(canvas: Canvas) {
        val left = width * 0.15f
        val right = width * 0.85f
        val top = height * 0.12f
        val bottom = height * 0.92f
        val corner = dpToPx(48f)

        canvas.drawLine(left, top, right, top, redFramePaint)
        canvas.drawLine(left, bottom, right, bottom, redFramePaint)

        canvas.drawLine(left, top, left, top + corner, redFramePaint)
        canvas.drawLine(right, top, right, top + corner, redFramePaint)

        canvas.drawLine(left, bottom - corner, left, bottom, redFramePaint)
        canvas.drawLine(right, bottom - corner, right, bottom, redFramePaint)

        canvas.drawText("Align to Top of Head", width / 2f, top - dpToPx(10f), redLabelPaint)
        canvas.drawText("Align to Bottom of Feet", width / 2f, bottom + dpToPx(24f), redLabelPaint)

        val ankle = pointById(27, 28)
        val plumbX = ankle?.x ?: width / 2f
        canvas.drawLine(plumbX, 0f, plumbX, height.toFloat(), greenLinePaint)
    }

    private fun drawLiveFrame(canvas: Canvas) {
        val left = width * 0.25f
        val right = width * 0.75f
        val top = height * 0.14f
        val bottom = height * 0.92f

        canvas.drawRect(left, top, right, bottom, redFramePaint)

        val ankle = pointById(27, 28)
        val plumbX = ankle?.x ?: width / 2f
        canvas.drawLine(plumbX, 0f, plumbX, height.toFloat(), greenLinePaint)
    }

    private fun drawEditInstruction(canvas: Canvas) {
        val top = dpToPx(18f)
        val boxHeight = dpToPx(46f)

        canvas.drawRoundRect(
            dpToPx(16f),
            top,
            width - dpToPx(16f),
            top + boxHeight,
            dpToPx(8f),
            dpToPx(8f),
            bannerBgPaint
        )

        val y = top + boxHeight / 2f -
                (bannerTextPaint.descent() + bannerTextPaint.ascent()) / 2f

        canvas.drawText(
            "Adjust points only if needed",
            width / 2f,
            y,
            bannerTextPaint
        )
    }

    private fun drawGuidanceBanner(canvas: Canvas) {
        val top = dpToPx(18f)
        val boxHeight = dpToPx(52f)

        canvas.drawRoundRect(
            dpToPx(20f),
            top,
            width - dpToPx(20f),
            top + boxHeight,
            dpToPx(10f),
            dpToPx(10f),
            bannerBgPaint
        )

        val y = top + boxHeight / 2f -
                (bannerTextPaint.descent() + bannerTextPaint.ascent()) / 2f

        canvas.drawText(guidanceText, width / 2f, y, bannerTextPaint)
    }

    private fun drawSideOverlay(canvas: Canvas) {
        if (editablePoints.isEmpty()) return

        val ear = pointById(7, 8) ?: return
        val shoulder = pointById(11, 12) ?: return
        val hip = pointById(23, 24) ?: return
        val knee = pointById(25, 26) ?: return
        val ankle = pointById(27, 28) ?: return

        canvas.drawLine(ankle.x, 0f, ankle.x, height.toFloat(), greenLinePaint)

        canvas.drawLine(ear.x, ear.y, shoulder.x, shoulder.y, bodyLinePaint)
        canvas.drawLine(shoulder.x, shoulder.y, hip.x, hip.y, bodyLinePaint)
        canvas.drawLine(hip.x, hip.y, knee.x, knee.y, bodyLinePaint)
        canvas.drawLine(knee.x, knee.y, ankle.x, ankle.y, bodyLinePaint)

        canvas.drawCircle(ear.x, ear.y, majorDotRadius, dotPaint)
        canvas.drawCircle(shoulder.x, shoulder.y, majorDotRadius, dotPaint)
        canvas.drawCircle(hip.x, hip.y, majorDotRadius, dotPaint)
        canvas.drawCircle(knee.x, knee.y, minorDotRadius, dotPaint)
        canvas.drawCircle(ankle.x, ankle.y, minorDotRadius, dotPaint)

        if (isEditable) {
            drawPointLabel(canvas, "EAR", ear)
            drawPointLabel(canvas, "SHOULDER", shoulder)
            drawPointLabel(canvas, "HIP", hip)
            drawPointLabel(canvas, "KNEE", knee)
            drawPointLabel(canvas, "ANKLE", ankle)
        }
    }

    fun drawOverlayOnBitmap(canvas: Canvas, bitmapWidth: Int, bitmapHeight: Int) {
        if (editablePoints.isEmpty() || width == 0 || height == 0) return

        val displayScale = max(
            width.toFloat() / imageWidth,
            height.toFloat() / imageHeight
        )

        val displayOffsetX = (width - imageWidth * displayScale) / 2f
        val displayOffsetY = (height - imageHeight * displayScale) / 2f

        fun viewToBitmapX(viewX: Float): Float {
            return ((viewX - displayOffsetX) / displayScale)
                .coerceIn(0f, bitmapWidth.toFloat())
        }

        fun viewToBitmapY(viewY: Float): Float {
            return ((viewY - displayOffsetY) / displayScale)
                .coerceIn(0f, bitmapHeight.toFloat())
        }

        data class BPoint(val id: Int, val x: Float, val y: Float)

        val points = editablePoints.map {
            BPoint(
                id = it.id,
                x = viewToBitmapX(it.x),
                y = viewToBitmapY(it.y)
            )
        }

        fun p(vararg ids: Int): BPoint? {
            for (id in ids) {
                val found = points.find { it.id == id }
                if (found != null) return found
            }
            return null
        }

        val ear = p(7, 8) ?: return
        val shoulder = p(11, 12) ?: return
        val hip = p(23, 24) ?: return
        val knee = p(25, 26) ?: return
        val ankle = p(27, 28) ?: return

        val linePaint = Paint(bodyLinePaint).apply {
            strokeWidth = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.006f).coerceAtLeast(3f)
        }

        val plumbPaint = Paint(greenLinePaint).apply {
            strokeWidth = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.006f).coerceAtLeast(3f)
        }

        val pointPaint = Paint(dotPaint)

        val majorRadius = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.018f).coerceAtLeast(8f)
        val minorRadius = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.015f).coerceAtLeast(7f)

        canvas.drawLine(ankle.x, 0f, ankle.x, bitmapHeight.toFloat(), plumbPaint)

        canvas.drawLine(ear.x, ear.y, shoulder.x, shoulder.y, linePaint)
        canvas.drawLine(shoulder.x, shoulder.y, hip.x, hip.y, linePaint)
        canvas.drawLine(hip.x, hip.y, knee.x, knee.y, linePaint)
        canvas.drawLine(knee.x, knee.y, ankle.x, ankle.y, linePaint)

        canvas.drawCircle(ear.x, ear.y, majorRadius, pointPaint)
        canvas.drawCircle(shoulder.x, shoulder.y, majorRadius, pointPaint)
        canvas.drawCircle(hip.x, hip.y, majorRadius, pointPaint)
        canvas.drawCircle(knee.x, knee.y, minorRadius, pointPaint)
        canvas.drawCircle(ankle.x, ankle.y, minorRadius, pointPaint)
    }

    private fun drawPointLabel(canvas: Canvas, label: String, point: EditablePoint) {
        canvas.drawText(label, point.x, point.y - dpToPx(14f), labelPaint)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (!isEditable || editablePoints.isEmpty()) return false

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                selectedPointIndex = findClosestPoint(event.x, event.y)

                if (selectedPointIndex != -1) {
                    parent?.requestDisallowInterceptTouchEvent(true)
                    invalidate()
                    return true
                }

                return false
            }

            MotionEvent.ACTION_MOVE -> {
                if (selectedPointIndex != -1) {
                    editablePoints[selectedPointIndex].x = event.x
                    editablePoints[selectedPointIndex].y = event.y
                    invalidate()
                    return true
                }

                return false
            }

            MotionEvent.ACTION_UP -> {
                if (selectedPointIndex != -1) {
                    performClick()
                    selectedPointIndex = -1
                    parent?.requestDisallowInterceptTouchEvent(false)
                    invalidate()
                    return true
                }

                return false
            }

            MotionEvent.ACTION_CANCEL -> {
                selectedPointIndex = -1
                parent?.requestDisallowInterceptTouchEvent(false)
                invalidate()
                return true
            }
        }

        return super.onTouchEvent(event)
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }

    private fun findClosestPoint(x: Float, y: Float): Int {
        var bestIndex = -1
        var bestDistance = Float.MAX_VALUE

        editablePoints.forEachIndexed { index, point ->
            val distance = hypot(point.x - x, point.y - y)

            if (distance < hitRadiusPx && distance < bestDistance) {
                bestDistance = distance
                bestIndex = index
            }
        }

        return bestIndex
    }
}