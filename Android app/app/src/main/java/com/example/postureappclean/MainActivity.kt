package com.example.postureappclean

import android.Manifest
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import java.io.OutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.atan2

class MainActivity : ComponentActivity() {

    private lateinit var rootLayout: FrameLayout
    private lateinit var previewView: PreviewView
    private lateinit var frozenImageView: ImageView
    private lateinit var overlayView: OverlayView
    private lateinit var captureButton: Button
    private lateinit var retakeButton: Button
    private lateinit var confirmButton: Button

    private lateinit var poseDetector: PoseDetector
    private var cameraExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private var cameraProvider: ProcessCameraProvider? = null

    @Volatile
    private var isCaptured = false

    private var hasStartedCaptureFlow = false
    private var latestBitmap: Bitmap? = null
    private var latestResult: com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult? = null
    private var latestImageWidth = 1
    private var latestImageHeight = 1

    private val cameraPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                showGuidelinesDialog()
            } else {
                Toast.makeText(this, "Camera permission is required", Toast.LENGTH_SHORT).show()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        poseDetector = PoseDetector(this)

        rootLayout = FrameLayout(this).apply {
            setBackgroundColor(android.graphics.Color.BLACK)
        }

        previewView = PreviewView(this).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        frozenImageView = ImageView(this).apply {
            visibility = View.GONE
            scaleType = ImageView.ScaleType.CENTER_CROP
            isClickable = false
            isFocusable = false
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        overlayView = OverlayView(this).apply {
            visibility = View.GONE
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        captureButton = Button(this).apply {
            text = "Capture Front"
            visibility = View.GONE
            isEnabled = false
            alpha = 0.5f
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            ).apply {
                bottomMargin = 80
            }
        }

        retakeButton = Button(this).apply {
            text = "Retake"
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.START
            ).apply {
                bottomMargin = 80
                marginStart = 80
            }
        }

        confirmButton = Button(this).apply {
            text = "Confirm"
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.END
            ).apply {
                bottomMargin = 80
                marginEnd = 80
            }
        }

        rootLayout.addView(previewView)
        rootLayout.addView(frozenImageView)
        rootLayout.addView(overlayView)
        rootLayout.addView(captureButton)
        rootLayout.addView(retakeButton)
        rootLayout.addView(confirmButton)

        setContentView(rootLayout)

        captureButton.setOnClickListener {
            captureCurrentFrame()
        }

        retakeButton.setOnClickListener {
            retakeCapture()
        }

        confirmButton.setOnClickListener {
            confirmFrontView()
        }

        if (
            ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            showGuidelinesDialog()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun showGuidelinesDialog() {
        val message = """
            • Wear fitted clothing
            • Stand naturally facing the camera
            • Keep full body visible
            • Keep feet visible
            • After capture, drag red points if needed
        """.trimIndent()

        AlertDialog.Builder(this)
            .setTitle("Before Front Capture")
            .setMessage(message)
            .setCancelable(false)
            .setPositiveButton("Start") { _, _ ->
                beginCaptureFlow()
            }
            .show()
    }

    private fun beginCaptureFlow() {
        hasStartedCaptureFlow = true
        isCaptured = false

        previewView.visibility = View.VISIBLE
        frozenImageView.visibility = View.GONE
        overlayView.visibility = View.VISIBLE

        captureButton.visibility = View.VISIBLE
        retakeButton.visibility = View.GONE
        confirmButton.visibility = View.GONE

        overlayView.setEditable(false)
        overlayView.setGuidance("Stand centered • full body visible", true)

        startCamera()
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (isCaptured) {
            if (
                isTouchInsideView(ev, retakeButton) ||
                isTouchInsideView(ev, confirmButton)
            ) {
                return super.dispatchTouchEvent(ev)
            }

            overlayView.dispatchTouchEvent(ev)
            return true
        }

        return super.dispatchTouchEvent(ev)
    }

    private fun isTouchInsideView(ev: MotionEvent, view: View): Boolean {
        if (view.visibility != View.VISIBLE) return false

        val location = IntArray(2)
        view.getLocationOnScreen(location)

        return ev.rawX >= location[0] &&
                ev.rawX <= location[0] + view.width &&
                ev.rawY >= location[1] &&
                ev.rawY <= location[1] + view.height
    }

    private data class AlignmentState(
        val ready: Boolean,
        val message: String
    )

    private fun evaluateAlignment(): AlignmentState {
        val points = overlayView.getEditablePoints()

        if (points.isEmpty()) {
            return AlignmentState(false, "Finding body landmarks...")
        }

        fun p(id: Int) = points.find { it.id == id }

        val ls = p(11)
        val rs = p(12)
        val lh = p(23)
        val rh = p(24)
        val la = p(27)
        val ra = p(28)

        if (ls == null || rs == null || lh == null || rh == null || la == null || ra == null) {
            return AlignmentState(false, "Stand fully in frame")
        }

        val shoulderMidX = (ls.x + rs.x) / 2f
        val screenCenterX = previewView.width / 2f
        val centerDiff = shoulderMidX - screenCenterX

        val topY = minOf(ls.y, rs.y)
        val bottomY = maxOf(la.y, ra.y)

        if (centerDiff < -45f) return AlignmentState(false, "Move slightly right")
        if (centerDiff > 45f) return AlignmentState(false, "Move slightly left")
        if (topY < previewView.height * 0.10f) return AlignmentState(false, "Lower the phone slightly")
        if (bottomY > previewView.height * 0.96f) return AlignmentState(false, "Step back slightly")

        return AlignmentState(true, "Good alignment - capture ready")
    }

    private fun updateAlignmentGuidance() {
        if (isCaptured || !hasStartedCaptureFlow) return

        val state = evaluateAlignment()
        overlayView.setGuidance(state.message, true)

        captureButton.isEnabled = state.ready
        captureButton.alpha = if (state.ready) 1f else 0.5f
    }

    private fun startCamera() {
        if (!hasStartedCaptureFlow) return

        if (cameraExecutor.isShutdown) {
            cameraExecutor = Executors.newSingleThreadExecutor()
        }

        val providerFuture = ProcessCameraProvider.getInstance(this)

        providerFuture.addListener({
            cameraProvider = providerFuture.get()

            val preview = Preview.Builder().build().also {
                it.setSurfaceProvider(previewView.surfaceProvider)
            }

            val analyzer = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()

            analyzer.setAnalyzer(cameraExecutor) { imageProxy ->
                if (isCaptured || !hasStartedCaptureFlow) {
                    imageProxy.close()
                    return@setAnalyzer
                }

                val rawBitmap = ImageUtils.imageProxyToBitmap(imageProxy)
                val bitmap = rawBitmap?.let {
                    ImageUtils.rotateBitmap(
                        it,
                        imageProxy.imageInfo.rotationDegrees
                    )
                }

                if (bitmap != null) {
                    val result = poseDetector.detect(bitmap)

                    latestBitmap = bitmap
                    latestResult = result
                    latestImageWidth = bitmap.width
                    latestImageHeight = bitmap.height

                    runOnUiThread {
                        if (!isCaptured && hasStartedCaptureFlow) {
                            result?.let {
                                overlayView.setResult(
                                    it,
                                    latestImageWidth,
                                    latestImageHeight
                                )
                            }

                            overlayView.setEditable(false)
                            updateAlignmentGuidance()
                        }
                    }
                }

                imageProxy.close()
            }

            cameraProvider?.unbindAll()

            cameraProvider?.bindToLifecycle(
                this,
                CameraSelector.DEFAULT_BACK_CAMERA,
                preview,
                analyzer
            )
        }, ContextCompat.getMainExecutor(this))
    }

    private fun stopCamera() {
        cameraProvider?.unbindAll()
        cameraProvider = null

        if (!cameraExecutor.isShutdown) {
            cameraExecutor.shutdownNow()
        }
    }

    private fun captureCurrentFrame() {
        val bitmap = latestBitmap ?: return
        val result = latestResult ?: return

        isCaptured = true
        overlayView.setGuidance("", false)

        val frozenBitmap = bitmap.copy(
            bitmap.config ?: Bitmap.Config.ARGB_8888,
            true
        )

        frozenImageView.setImageBitmap(frozenBitmap)
        frozenImageView.visibility = View.VISIBLE
        frozenImageView.isClickable = false
        frozenImageView.isFocusable = false
        frozenImageView.isFocusableInTouchMode = false

        overlayView.setResult(
            result,
            latestImageWidth,
            latestImageHeight
        )

        overlayView.setEditable(true)
        overlayView.isClickable = true
        overlayView.isFocusable = true

        rootLayout.removeView(overlayView)
        rootLayout.addView(overlayView)

        rootLayout.removeView(retakeButton)
        rootLayout.addView(retakeButton)

        rootLayout.removeView(confirmButton)
        rootLayout.addView(confirmButton)

        captureButton.visibility = View.GONE
        retakeButton.visibility = View.VISIBLE
        confirmButton.visibility = View.VISIBLE

        overlayView.bringToFront()
        retakeButton.bringToFront()
        confirmButton.bringToFront()

        Toast.makeText(this, "Adjust points only if needed", Toast.LENGTH_SHORT).show()
    }

    private fun retakeCapture() {
        isCaptured = false

        frozenImageView.setImageBitmap(null)
        frozenImageView.visibility = View.GONE

        overlayView.setEditable(false)
        overlayView.setGuidance("Stand centered • full body visible", true)

        captureButton.visibility = View.VISIBLE
        captureButton.isEnabled = false
        captureButton.alpha = 0.5f

        retakeButton.visibility = View.GONE
        confirmButton.visibility = View.GONE

        startCamera()
    }

    private data class SimplePoint(
        val x: Float,
        val y: Float
    )

    private data class FrontMetrics(
        val headTiltDeg: Float,
        val shoulderTiltDeg: Float,
        val hipTiltDeg: Float,
        val trunkShiftPercent: Float,
        val midlineDeviationPercent: Float,
        val kneeLevelPercent: Float,
        val shoulderHipAngleDifferenceDeg: Float
    )

    private fun point(id: Int): SimplePoint? {
        val p = overlayView.getEditablePoints().find { it.id == id }
            ?: return null

        return SimplePoint(
            x = p.x,
            y = p.y
        )
    }

    private fun computeFrontMetrics(): FrontMetrics? {
        val le = point(2) ?: return null     // person's left eye
        val re = point(5) ?: return null     // person's right eye

        val ls = point(11) ?: return null    // person's left shoulder
        val rs = point(12) ?: return null    // person's right shoulder
        val lh = point(23) ?: return null    // person's left hip
        val rh = point(24) ?: return null    // person's right hip
        val lk = point(25) ?: return null    // person's left knee
        val rk = point(26) ?: return null    // person's right knee
        val la = point(27) ?: return null
        val ra = point(28) ?: return null

        val headTiltDeg = headTiltSignedDegrees(le, re)
        val shoulderTiltDeg = elevationSignedDegrees(ls, rs)
        val hipTiltDeg = elevationSignedDegrees(lh, rh)

        val shoulderMid = midpoint(ls, rs)
        val hipMid = midpoint(lh, rh)
        val ankleMid = midpoint(la, ra)

        val bodyScale = abs(ankleMid.y - shoulderMid.y).coerceAtLeast(1f)

        /*
         Person point of view for front image:
         Image left = person's right
         Image right = person's left

         Therefore:
         smaller x = person's right
         larger x = person's left
        */

        val trunkShiftPercent =
            (hipMid.x - shoulderMid.x) / bodyScale * 100f

        val midlineDeviationPercent =
            (ankleMid.x - shoulderMid.x) / bodyScale * 100f

        val kneeLevelPercent =
            kneeLevelSignedPercent(lk, rk, bodyScale)

        val shoulderHipDiff =
            abs(shoulderTiltDeg - hipTiltDeg)

        return FrontMetrics(
            headTiltDeg = headTiltDeg,
            shoulderTiltDeg = shoulderTiltDeg,
            hipTiltDeg = hipTiltDeg,
            trunkShiftPercent = trunkShiftPercent,
            midlineDeviationPercent = midlineDeviationPercent,
            kneeLevelPercent = kneeLevelPercent,
            shoulderHipAngleDifferenceDeg = shoulderHipDiff
        )
    }

    private fun headTiltSignedDegrees(leftEye: SimplePoint, rightEye: SimplePoint): Float {
        val dx = abs(rightEye.x - leftEye.x).coerceAtLeast(1f)
        val dy = abs(rightEye.y - leftEye.y)

        val angle = Math.toDegrees(
            atan2(dy.toDouble(), dx.toDouble())
        ).toFloat()

        return when {
            rightEye.y > leftEye.y -> angle      // right eye lower = head tilted right
            leftEye.y > rightEye.y -> -angle     // left eye lower = head tilted left
            else -> 0f
        }
    }

    private fun elevationSignedDegrees(leftPoint: SimplePoint, rightPoint: SimplePoint): Float {
        val dx = abs(rightPoint.x - leftPoint.x).coerceAtLeast(1f)
        val dy = abs(rightPoint.y - leftPoint.y)

        val angle = Math.toDegrees(
            atan2(dy.toDouble(), dx.toDouble())
        ).toFloat()

        return when {
            rightPoint.y < leftPoint.y -> angle      // right side higher
            leftPoint.y < rightPoint.y -> -angle     // left side higher
            else -> 0f
        }
    }

    private fun kneeLevelSignedPercent(
        leftKnee: SimplePoint,
        rightKnee: SimplePoint,
        bodyScale: Float
    ): Float {
        val percent = abs(leftKnee.y - rightKnee.y) / bodyScale * 100f

        return when {
            rightKnee.y < leftKnee.y -> percent      // right knee higher
            leftKnee.y < rightKnee.y -> -percent     // left knee higher
            else -> 0f
        }
    }

    private fun midpoint(a: SimplePoint, b: SimplePoint): SimplePoint {
        return SimplePoint(
            x = (a.x + b.x) / 2f,
            y = (a.y + b.y) / 2f
        )
    }

    private fun lineTiltDegrees(a: SimplePoint, b: SimplePoint): Float {
        val dx = abs(b.x - a.x)
        val dy = abs(b.y - a.y)

        if (dx < 1e-3f) return 90f

        return Math.toDegrees(
            atan2(dy.toDouble(), dx.toDouble())
        ).toFloat()
    }

    private fun buildFrontJson(): String {
        val m = computeFrontMetrics() ?: return """
            {
              "front_view": null
            }
        """.trimIndent()

        return """
            {
              "front_view": {
                "head_tilt_deg": ${format1(m.headTiltDeg)},
                "shoulder_tilt_deg": ${format1(m.shoulderTiltDeg)},
                "hip_tilt_deg": ${format1(m.hipTiltDeg)},
                "trunk_shift_percent": ${format1(m.trunkShiftPercent)},
                "midline_deviation_percent": ${format1(m.midlineDeviationPercent)},
                "knee_level_percent": ${format1(m.kneeLevelPercent)},
                "shoulder_hip_angle_difference_deg": ${format1(m.shoulderHipAngleDifferenceDeg)}
              }
            }
        """.trimIndent()
    }

    private fun confirmFrontView() {
        val bitmap = latestBitmap ?: run {
            Toast.makeText(this, "No image available", Toast.LENGTH_SHORT).show()
            return
        }

        val outputBitmap = bitmap.copy(
            Bitmap.Config.ARGB_8888,
            true
        )

        val canvas = Canvas(outputBitmap)

        overlayView.drawOverlayOnBitmap(
            canvas,
            outputBitmap.width,
            outputBitmap.height
        )

        val savedPath = saveBitmapToGallery(outputBitmap)

        PostureSessionStore.frontReportJson = buildFrontJson()
        PostureSessionStore.frontImagePath = savedPath ?: ""

        Toast.makeText(this, "Front view saved", Toast.LENGTH_SHORT).show()

        startActivity(
            Intent(
                this,
                PostureMenuActivity::class.java
            )
        )

        finish()
    }


    private fun saveBitmapToGallery(bitmap: Bitmap): String? {
        return SecureImageStore.saveBitmapToPrivateJpeg(
            context = this,
            bitmap = bitmap,
            prefix = "front_posture"
        )
    }
    private fun format1(value: Float): String {
        return String.format(Locale.US, "%.1f", value)
    }

    override fun onPause() {
        super.onPause()
        stopCamera()
    }

    override fun onStop() {
        stopCamera()
        super.onStop()
    }

    override fun onResume() {
        super.onResume()

        if (
            hasStartedCaptureFlow &&
            !isCaptured &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            previewView.visibility = View.VISIBLE
            overlayView.visibility = View.VISIBLE
            captureButton.visibility = View.VISIBLE
            startCamera()
        }
    }

    override fun onDestroy() {
        stopCamera()
        super.onDestroy()
    }
}