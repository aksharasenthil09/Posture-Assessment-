package com.example.postureappclean

import android.content.Context
import android.graphics.Bitmap
import android.util.Log

import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult

class PoseDetector(context: Context) {

    private val detector: PoseLandmarker

    init {
        val baseOptions = BaseOptions.builder()
            .setModelAssetPath("pose_landmarker_lite.task")
            .build()

        val options = PoseLandmarker.PoseLandmarkerOptions.builder()
            .setBaseOptions(baseOptions)
            .setRunningMode(RunningMode.IMAGE)
            .build()

        detector = PoseLandmarker.createFromOptions(context, options)
    }

    fun detect(bitmap: Bitmap): PoseLandmarkerResult? {
        return try {
            val mpImage = BitmapImageBuilder(bitmap).build()
            val result = detector.detect(mpImage)

            if (result.landmarks().isEmpty()) {
                Log.d("POSE", "No person detected")
                null
            } else {
                Log.d("POSE", "Detected: ${result.landmarks()[0].size} landmarks")
                result
            }

        } catch (e: Exception) {
            Log.e("POSE_ERROR", "Error detecting pose", e)
            null
        }
    }
}