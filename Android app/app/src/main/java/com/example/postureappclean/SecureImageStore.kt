package com.example.postureappclean

import android.content.Context
import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object SecureImageStore {

    fun saveBitmapToPrivateJpeg(
        context: Context,
        bitmap: Bitmap,
        prefix: String
    ): String? {
        return try {
            val dir = File(context.filesDir, "temp_posture_images")
            if (!dir.exists()) dir.mkdirs()

            val filename = "${prefix}_${SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())}.jpg"
            val file = File(dir, filename)

            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 95, out)
            }

            file.absolutePath
        } catch (_: Exception) {
            null
        }
    }

    fun deleteFileIfExists(path: String) {
        if (path.isBlank()) return
        try {
            val file = File(path)
            if (file.exists()) file.delete()
        } catch (_: Exception) {
        }
    }

    fun deletePostureTempImages() {
        deleteFileIfExists(PostureSessionStore.frontImagePath)
        deleteFileIfExists(PostureSessionStore.sideImagePath)

        PostureSessionStore.frontImagePath = ""
        PostureSessionStore.sideImagePath = ""
    }
}
