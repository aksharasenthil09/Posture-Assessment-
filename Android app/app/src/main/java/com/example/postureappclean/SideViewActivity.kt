package com.example.postureappclean

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.Bundle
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
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.sqrt
import android.graphics.Canvas


class SideViewActivity : ComponentActivity() {

    private lateinit var rootLayout: FrameLayout
    private lateinit var previewView: PreviewView
    private lateinit var frozenImageView: ImageView
    private lateinit var overlayView: SideOverlayView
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

        overlayView = SideOverlayView(this).apply {
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        captureButton = Button(this).apply {
            text = "Capture Side"
            visibility = View.GONE
            isEnabled = false
            alpha = 0.5f
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            ).apply { bottomMargin = 80 }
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

        captureButton.setOnClickListener { captureCurrentFrame() }
        retakeButton.setOnClickListener { retakeCapture() }
        confirmButton.setOnClickListener { confirmSideView() }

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
            • Stand sideways with your face pointing LEFT in the camera preview
            • Keep ear, shoulder, hip, knee and ankle visible
            • Stand naturally with arms relaxed
            • Look straight ahead
            • After capture, adjust points only if needed
        """.trimIndent()

        AlertDialog.Builder(this)
            .setTitle("Before Side Capture")
            .setMessage(message)
            .setCancelable(false)
            .setPositiveButton("Start") { _, _ -> beginCaptureFlow() }
            .show()
    }

    private fun beginCaptureFlow() {
        hasStartedCaptureFlow = true

        previewView.visibility = View.VISIBLE
        overlayView.visibility = View.VISIBLE
        captureButton.visibility = View.VISIBLE

        overlayView.setGuidance("Side view • keep full body visible", true)

        startCamera()
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (isCaptured) {
            if (isTouchInsideView(ev, retakeButton) || isTouchInsideView(ev, confirmButton)) {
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

    private data class SideReadiness(
        val ready: Boolean,
        val message: String
    )

    private fun evaluateReadiness(
        result: com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult?
    ): SideReadiness {
        val landmarks = result?.landmarks()?.firstOrNull()
            ?: return SideReadiness(false, "Finding body landmarks...")

        if (landmarks.size <= 28) {
            return SideReadiness(false, "Stand fully in frame")
        }

        val leftEar = landmarks[7]
        val rightEar = landmarks[8]
        val leftShoulder = landmarks[11]
        val rightShoulder = landmarks[12]
        val leftHip = landmarks[23]
        val rightHip = landmarks[24]
        val leftKnee = landmarks[25]
        val rightKnee = landmarks[26]
        val leftAnkle = landmarks[27]
        val rightAnkle = landmarks[28]

        val earVisible = maxOf(leftEar.visibility().orElse(0f), rightEar.visibility().orElse(0f))
        val shoulderVisible = maxOf(leftShoulder.visibility().orElse(0f), rightShoulder.visibility().orElse(0f))
        val hipVisible = maxOf(leftHip.visibility().orElse(0f), rightHip.visibility().orElse(0f))
        val kneeVisible = maxOf(leftKnee.visibility().orElse(0f), rightKnee.visibility().orElse(0f))
        val ankleVisible = maxOf(leftAnkle.visibility().orElse(0f), rightAnkle.visibility().orElse(0f))

        val visibleEnough =
            earVisible > 0.25f &&
                    shoulderVisible > 0.25f &&
                    hipVisible > 0.25f &&
                    kneeVisible > 0.25f &&
                    ankleVisible > 0.25f

        if (!visibleEnough) {
            return SideReadiness(false, "Show ear, shoulder, hip, knee and ankle")
        }

        return SideReadiness(true, "Face LEFT in preview - capture ready")
    }

    private fun updateGuidance(
        result: com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult?
    ) {
        if (isCaptured || !hasStartedCaptureFlow) return

        val readiness = evaluateReadiness(result)

        overlayView.setGuidance(readiness.message, true)
        captureButton.isEnabled = readiness.ready
        captureButton.alpha = if (readiness.ready) 1f else 0.5f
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
                    ImageUtils.rotateBitmap(it, imageProxy.imageInfo.rotationDegrees)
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
                            updateGuidance(result)
                        }
                    }
                } else {
                    runOnUiThread { updateGuidance(null) }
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

        overlayView.setResult(result, latestImageWidth, latestImageHeight)
        overlayView.setEditable(true)

        rootLayout.removeView(overlayView)
        rootLayout.addView(overlayView)

        rootLayout.removeView(retakeButton)
        rootLayout.addView(retakeButton)

        rootLayout.removeView(confirmButton)
        rootLayout.addView(confirmButton)

        captureButton.visibility = View.GONE
        retakeButton.visibility = View.VISIBLE
        confirmButton.visibility = View.VISIBLE
    }

    private fun retakeCapture() {
        isCaptured = false

        frozenImageView.setImageBitmap(null)
        frozenImageView.visibility = View.GONE

        overlayView.setEditable(false)
        overlayView.setGuidance("Side view • keep full body visible", true)

        captureButton.visibility = View.VISIBLE
        captureButton.isEnabled = false
        captureButton.alpha = 0.5f

        retakeButton.visibility = View.GONE
        confirmButton.visibility = View.GONE
    }

    private data class SidePoint(val x: Float, val y: Float)

    private fun point(id: Int): SidePoint? {
        val p = overlayView.getEditablePoints().find { it.id == id } ?: return null
        return SidePoint(p.x, p.y)
    }

    private fun confirmSideView() {
        val bitmap = latestBitmap ?: run {
            Toast.makeText(this, "No side image available", Toast.LENGTH_SHORT).show()
            return
        }

        val outputBitmap = bitmap.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(outputBitmap)
        overlayView.drawOverlayOnBitmap(canvas, outputBitmap.width, outputBitmap.height)

        val savedPath = saveBitmapToInternalFile(outputBitmap)

        PostureSessionStore.sideReportJson = buildSideJson()
        PostureSessionStore.sideImagePath = savedPath ?: ""

        Toast.makeText(this, "Side view saved", Toast.LENGTH_SHORT).show()

        startActivity(Intent(this, ReviewReportActivity::class.java))
        finish()
    }

    private fun buildSideJson(): String {
        val ear = point(7) ?: point(8) ?: return "{ \"side_view\": null }"
        val shoulder = point(11) ?: point(12) ?: return "{ \"side_view\": null }"
        val hip = point(23) ?: point(24) ?: return "{ \"side_view\": null }"
        val knee = point(25) ?: point(26) ?: return "{ \"side_view\": null }"
        val ankle = point(27) ?: point(28) ?: return "{ \"side_view\": null }"

        val bodyScale = abs(ankle.y - shoulder.y).coerceAtLeast(1f)
        val plumbX = ankle.x

        val headForwardPercent = forward(ear.x - plumbX) / bodyScale * 100f
        val shoulderForwardPercent = forward(shoulder.x - plumbX) / bodyScale * 100f
        val hipForwardPercent = forward(hip.x - plumbX) / bodyScale * 100f
        val kneeForwardPercent = forward(knee.x - plumbX) / bodyScale * 100f

        val headToShoulderOffsetPercent = forward(ear.x - shoulder.x) / bodyScale * 100f
        val shoulderToHipOffsetPercent = forward(shoulder.x - hip.x) / bodyScale * 100f
        val hipToKneeOffsetPercent = forward(hip.x - knee.x) / bodyScale * 100f

        val neckInclinationDeg = verticalAngleDeg(
            top = ear,
            bottom = shoulder
        )

        val torsoInclinationDeg = verticalAngleDeg(
            top = shoulder,
            bottom = hip
        )

        val hipKneeAnkleAngleDeg = angleAtKnee(
            hip = hip,
            knee = knee,
            ankle = ankle
        )

        return """
            {
              "side_view": {
                "head_forward_percent": ${format1(headForwardPercent)},
                "shoulder_forward_percent": ${format1(shoulderForwardPercent)},
                "hip_forward_percent": ${format1(hipForwardPercent)},
                "knee_forward_percent": ${format1(kneeForwardPercent)},
                "head_to_shoulder_offset_percent": ${format1(headToShoulderOffsetPercent)},
                "shoulder_to_hip_offset_percent": ${format1(shoulderToHipOffsetPercent)},
                "hip_to_knee_offset_percent": ${format1(hipToKneeOffsetPercent)},
                "neck_inclination_deg": ${format1(neckInclinationDeg)},
                "torso_inclination_deg": ${format1(torsoInclinationDeg)},
                "hip_knee_ankle_angle_deg": ${format1(hipKneeAnkleAngleDeg)}
              }
            }
        """.trimIndent()
    }

    private fun forward(rawX: Float): Float {
        return -rawX
    }

    private fun verticalAngleDeg(top: SidePoint, bottom: SidePoint): Float {
        val signedForwardDx = forward(top.x - bottom.x)
        val dy = abs(bottom.y - top.y).coerceAtLeast(1f)

        return Math.toDegrees(
            atan2(signedForwardDx.toDouble(), dy.toDouble())
        ).toFloat()
    }

    private fun angleAtKnee(
        hip: SidePoint,
        knee: SidePoint,
        ankle: SidePoint
    ): Float {
        val v1x = hip.x - knee.x
        val v1y = hip.y - knee.y

        val v2x = ankle.x - knee.x
        val v2y = ankle.y - knee.y

        val dot = v1x * v2x + v1y * v2y
        val mag1 = sqrt(v1x * v1x + v1y * v1y)
        val mag2 = sqrt(v2x * v2x + v2y * v2y)

        if (mag1 < 1f || mag2 < 1f) return 0f

        val cosValue = (dot / (mag1 * mag2)).coerceIn(-1f, 1f)

        return Math.toDegrees(acos(cosValue).toDouble()).toFloat()
    }

    private fun saveBitmapToInternalFile(bitmap: Bitmap): String? {
        return try {
            val dir = File(filesDir, "posture_images")
            if (!dir.exists()) dir.mkdirs()

            val filename = "side_posture_${SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())}.jpg"
            val file = File(dir, filename)

            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 95, out)
            }

            file.absolutePath
        } catch (_: Exception) {
            null
        }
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