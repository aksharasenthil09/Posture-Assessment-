package com.example.postureappclean

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream

object PdfGenerator {

    fun generatePosturePdf(context: Context) {
        val document = PdfDocument()

        val pageWidth = 595
        val pageHeight = 842
        var pageNumber = 1

        var page = document.startPage(
            PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create()
        )
        var canvas: Canvas = page.canvas
        var y = 45f

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 21f
            color = Color.rgb(22, 45, 70)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val sectionPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 15f
            color = Color.rgb(25, 118, 210)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val headingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 13f
            color = Color.rgb(55, 71, 79)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val bodyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 12f
            color = Color.BLACK
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }

        fun newPage() {
            document.finishPage(page)
            pageNumber++
            page = document.startPage(
                PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create()
            )
            canvas = page.canvas
            y = 45f
        }

        fun ensureSpace(required: Float) {
            if (y + required > 800f) {
                newPage()
            }
        }

        fun line(text: String, paint: Paint = bodyPaint) {
            ensureSpace(18f)
            canvas.drawText(text, 40f, y, paint)
            y += 18f
        }

        fun wrapLineByWords(text: String, maxChars: Int): List<String> {
            if (text.length <= maxChars) return listOf(text)

            val lines = mutableListOf<String>()
            var current = ""

            text.split(" ").forEach { word ->
                val testLine = if (current.isBlank()) word else "$current $word"

                if (testLine.length > maxChars) {
                    if (current.isNotBlank()) lines.add(current)
                    current = word
                } else {
                    current = testLine
                }
            }

            if (current.isNotBlank()) lines.add(current)
            return lines
        }

        fun paintForReportLine(text: String): Paint {
            return when (text.trim()) {
                "POSTURE SCREENING REPORT",
                "OVERALL OBSERVATION",
                "FRONT VIEW OBSERVATIONS",
                "SIDE VIEW OBSERVATIONS",
                "SUMMARY",
                "RECOMMENDATIONS",
                "DISCLAIMER" -> sectionPaint

                "Head Alignment",
                "Shoulder Alignment",
                "Hip Alignment",
                "Trunk Shift",
                "Midline Deviation",
                "Knee Level Difference",
                "Shoulder-Hip Difference",
                "Forward Head Alignment",
                "Shoulder Forward Shift",
                "Hip Forward Shift",
                "Knee Forward Shift",
                "Head-to-Shoulder Offset",
                "Shoulder-to-Hip Offset",
                "Hip-to-Knee Offset",
                "Neck Inclination",
                "Torso Inclination",
                "Lower Limb Alignment" -> headingPaint

                else -> bodyPaint
            }
        }

        fun wrappedText(text: String) {
            text.lines().forEach { rawLine ->
                val cleanLine = rawLine.trim()

                if (cleanLine.isBlank()) {
                    y += 8f
                    return@forEach
                }

                val paint = paintForReportLine(cleanLine)

                wrapLineByWords(cleanLine, 82).forEach { wrapped ->
                    line(wrapped, paint)
                }
            }
        }

        fun loadBitmap(path: String): Bitmap? {
            if (path.isBlank()) return null

            return try {
                if (path.startsWith("content://")) {
                    context.contentResolver.openInputStream(Uri.parse(path))?.use {
                        BitmapFactory.decodeStream(it)
                    }
                } else {
                    BitmapFactory.decodeFile(path)
                }
            } catch (_: Exception) {
                null
            }
        }

        fun drawImagesSideBySide() {
            val frontBitmap = loadBitmap(PostureSessionStore.frontImagePath)
            val sideBitmap = loadBitmap(PostureSessionStore.sideImagePath)

            if (frontBitmap == null && sideBitmap == null) {
                line("Posture images could not be loaded.", bodyPaint)
                y += 10f
                return
            }

            ensureSpace(270f)

            val labelY = y
            canvas.drawText("Front View", 115f, labelY, headingPaint)
            canvas.drawText("Side View", 365f, labelY, headingPaint)

            y += 12f

            val imageTop = y
            val imageHeight = 235f
            val imageWidth = 220f

            val frontRect = RectF(
                40f,
                imageTop,
                40f + imageWidth,
                imageTop + imageHeight
            )

            val sideRect = RectF(
                335f,
                imageTop,
                335f + imageWidth,
                imageTop + imageHeight
            )

            frontBitmap?.let {
                canvas.drawBitmap(it, null, frontRect, null)
            } ?: run {
                canvas.drawText("Front image not available", 55f, imageTop + 110f, bodyPaint)
            }

            sideBitmap?.let {
                canvas.drawBitmap(it, null, sideRect, null)
            } ?: run {
                canvas.drawText("Side image not available", 350f, imageTop + 110f, bodyPaint)
            }

            y += imageHeight + 25f
        }

        line("Posture Assessment Report", titlePaint)
        y += 15f

        drawImagesSideBySide()

        val reportText = PostureSessionStore.medGemmaSummary.ifBlank {
            "No posture screening report available."
        }

        wrappedText(reportText)

        document.finishPage(page)

        savePdfAndShowOptions(
            context = context,
            document = document,
            filename = "posture_assessment_report_${System.currentTimeMillis()}.pdf"
        )
    }

    private fun savePdfAndShowOptions(
        context: Context,
        document: PdfDocument,
        filename: String
    ) {
        try {
            val pdfUri =
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    savePdfUsingMediaStore(context, document, filename)
                } else {
                    savePdfLegacy(context, document, filename)
                }

            document.close()

            Toast.makeText(
                context,
                "PDF generated successfully",
                Toast.LENGTH_SHORT
            ).show()

            showPdfOptions(context, pdfUri, filename)

        } catch (e: Exception) {
            try {
                document.close()
            } catch (_: Exception) {
            }

            Toast.makeText(
                context,
                "PDF failed: ${e.message}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun savePdfUsingMediaStore(
        context: Context,
        document: PdfDocument,
        filename: String
    ): Uri {
        val resolver = context.contentResolver

        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
            put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
            put(
                MediaStore.MediaColumns.RELATIVE_PATH,
                Environment.DIRECTORY_DOCUMENTS + "/PostureAnalyzer"
            )
        }

        val uri = resolver.insert(
            MediaStore.Files.getContentUri("external"),
            values
        ) ?: throw Exception("Could not create PDF file")

        val outputStream: OutputStream =
            resolver.openOutputStream(uri)
                ?: throw Exception("Could not open PDF output stream")

        outputStream.use { out ->
            document.writeTo(out)
        }

        return uri
    }

    private fun savePdfLegacy(
        context: Context,
        document: PdfDocument,
        filename: String
    ): Uri {
        val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            "PostureAnalyzer"
        )

        if (!dir.exists()) {
            val created = dir.mkdirs()
            if (!created) {
                throw Exception("Could not create PDF folder")
            }
        }

        val file = File(dir, filename)

        FileOutputStream(file).use { out ->
            document.writeTo(out)
        }

        return Uri.fromFile(file)
    }

    private fun showPdfOptions(
        context: Context,
        pdfUri: Uri,
        filename: String
    ) {
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, pdfUri)
            putExtra(Intent.EXTRA_SUBJECT, filename)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        context.startActivity(
            Intent.createChooser(
                shareIntent,
                "Open, share, or save PDF report"
            )
        )
    }
}