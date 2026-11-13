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

class OverlayView(context: Context) : View(context) {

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
    private val faceDotRadius = dpToPx(7f)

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

    private val redLinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.RED
        strokeWidth = dpToPx(4f)
        style = Paint.Style.STROKE
    }

    private val greenLinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(0, 255, 0)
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

        val selectedIndices = listOf(
            2, 5,      // eyes for head tilt
            11, 12,    // shoulders
            23, 24,    // hips
            25, 26,    // knees
            27, 28     // ankles
        )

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

    private fun pointById(id: Int): EditablePoint? {
        return editablePoints.find { it.id == id }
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

        drawFrontOverlay(canvas)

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
        val left = width * 0.14f
        val right = width * 0.86f
        val top = height * 0.12f
        val bottom = height * 0.92f
        val corner = dpToPx(48f)

        canvas.drawLine(left, top, right, top, redLinePaint)
        canvas.drawLine(left, bottom, right, bottom, redLinePaint)

        canvas.drawLine(left, top, left, top + corner, redLinePaint)
        canvas.drawLine(right, top, right, top + corner, redLinePaint)

        canvas.drawLine(left, bottom - corner, left, bottom, redLinePaint)
        canvas.drawLine(right, bottom - corner, right, bottom, redLinePaint)

        canvas.drawText("Align to Top of Head", width / 2f, top - dpToPx(10f), redLabelPaint)
        canvas.drawText("Align to Bottom of Feet", width / 2f, bottom + dpToPx(24f), redLabelPaint)

        val centerX = width / 2f
        canvas.drawLine(centerX, 0f, centerX, height.toFloat(), greenLinePaint)
    }

    private fun drawLiveFrame(canvas: Canvas) {
        val centerX = width / 2f
        canvas.drawLine(centerX, 0f, centerX, height.toFloat(), greenLinePaint)

        val left = width * 0.22f
        val right = width * 0.78f
        val top = height * 0.14f
        val bottom = height * 0.92f

        canvas.drawRect(left, top, right, bottom, redLinePaint)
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
            "Drag red points to adjust front-view landmarks",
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

    private fun drawFrontOverlay(canvas: Canvas) {
        if (editablePoints.isEmpty()) return

        val le = pointById(2) ?: return
        val re = pointById(5) ?: return

        val ls = pointById(11) ?: return
        val rs = pointById(12) ?: return
        val lh = pointById(23) ?: return
        val rh = pointById(24) ?: return
        val lk = pointById(25) ?: return
        val rk = pointById(26) ?: return
        val la = pointById(27) ?: return
        val ra = pointById(28) ?: return

        fun drawLine(a: EditablePoint, b: EditablePoint) {
            canvas.drawLine(a.x, a.y, b.x, b.y, bodyLinePaint)
        }

        drawLine(le, re)

        drawLine(ls, rs)
        drawLine(lh, rh)

        drawLine(ls, lh)
        drawLine(rs, rh)

        drawLine(lh, lk)
        drawLine(lk, la)

        drawLine(rh, rk)
        drawLine(rk, ra)

                for (point in editablePoints) {
            val radius = when (point.id) {
                2, 5 -> faceDotRadius
                11, 12, 23, 24 -> majorDotRadius
                else -> minorDotRadius
            }

            canvas.drawCircle(point.x, point.y, radius, dotPaint)
        }

        if (isEditable) {
            drawPointLabel(canvas, "LE", le)
            drawPointLabel(canvas, "RE", re)
            drawPointLabel(canvas, "LS", ls)
            drawPointLabel(canvas, "RS", rs)
            drawPointLabel(canvas, "LH", lh)
            drawPointLabel(canvas, "RH", rh)
            drawPointLabel(canvas, "LK", lk)
            drawPointLabel(canvas, "RK", rk)
            drawPointLabel(canvas, "LA", la)
            drawPointLabel(canvas, "RA", ra)
        }
    }

    private fun drawPointLabel(canvas: Canvas, label: String, point: EditablePoint) {
        canvas.drawText(label, point.x, point.y - dpToPx(14f), labelPaint)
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

        fun p(id: Int): BPoint? = points.find { it.id == id }

        val le = p(2) ?: return
        val re = p(5) ?: return

        val ls = p(11) ?: return
        val rs = p(12) ?: return
        val lh = p(23) ?: return
        val rh = p(24) ?: return
        val lk = p(25) ?: return
        val rk = p(26) ?: return
        val la = p(27) ?: return
        val ra = p(28) ?: return

        val bitmapLinePaint = Paint(bodyLinePaint).apply {
            strokeWidth = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.006f).coerceAtLeast(3f)
        }

        val bitmapDotPaint = Paint(dotPaint)
        val majorRadius = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.018f).coerceAtLeast(8f)
        val minorRadius = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.015f).coerceAtLeast(7f)
        val faceRadius = (bitmapWidth.coerceAtMost(bitmapHeight) * 0.013f).coerceAtLeast(6f)

        fun drawLine(a: BPoint, b: BPoint) {
            canvas.drawLine(a.x, a.y, b.x, b.y, bitmapLinePaint)
        }

        drawLine(le, re)

        drawLine(ls, rs)
        drawLine(lh, rh)
        drawLine(ls, lh)
        drawLine(rs, rh)
        drawLine(lh, lk)
        drawLine(lk, la)
        drawLine(rh, rk)
        drawLine(rk, ra)
        val bitmapGreenPaint = Paint(greenLinePaint).apply {
            strokeWidth =
                (bitmapWidth.coerceAtMost(bitmapHeight) * 0.006f)
                    .coerceAtLeast(4f)
        }

        val centerX = bitmapWidth / 2f

        canvas.drawLine(
            centerX,
            0f,
            centerX,
            bitmapHeight.toFloat(),
            bitmapGreenPaint
        )
        for (point in points) {
            val radius = when (point.id) {
                2, 5 -> faceRadius
                11, 12, 23, 24 -> majorRadius
                else -> minorRadius
            }

            canvas.drawCircle(point.x, point.y, radius, bitmapDotPaint)
        }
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