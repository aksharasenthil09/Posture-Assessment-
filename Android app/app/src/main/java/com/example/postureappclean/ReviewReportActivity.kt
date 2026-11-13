package com.example.postureappclean

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import org.json.JSONObject
import java.io.File
import java.util.Locale

class ReviewReportActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 60, 40, 60)
            setBackgroundColor(Color.rgb(245, 249, 252))
        }

        container.addView(TextView(this).apply {
            text = "Review Measurements"
            textSize = 28f
            setTextColor(Color.rgb(22, 45, 70))
            setTypeface(null, Typeface.BOLD)
            setPadding(0, 0, 0, 10)
        })

        container.addView(TextView(this).apply {
            text = "Review front and side posture"
            textSize = 15f
            setTextColor(Color.rgb(90, 105, 120))
            setPadding(0, 0, 0, 24)
        })

        addImagesSideBySide(container)

        container.addView(TextView(this).apply {
            text = buildReadableMeasurements()
            textSize = 16f
            setTextColor(Color.rgb(65, 75, 85))
            setPadding(0, 30, 0, 24)
        })

        container.addView(TextView(this).apply {
            text = "This report supports posture screening and is not a medical diagnosis."
            textSize = 13f
            setTextColor(Color.rgb(120, 130, 140))
            setPadding(0, 0, 0, 20)
        })

        container.addView(Button(this).apply {
            text = "INTERPRET RESULTS"
            textSize = 15f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(25, 118, 210))
            setPadding(0, 12, 0, 12)

            setOnClickListener {
                startActivity(
                    Intent(
                        this@ReviewReportActivity,
                        PostureInterpretationActivity::class.java
                    )
                )
            }
        })

        setContentView(
            ScrollView(this).apply {
                addView(container)
            }
        )
    }

    private fun addImagesSideBySide(container: LinearLayout) {
        val imageRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 12, 0, 20)
        }

        imageRow.addView(
            createImageBlock(
                title = "Front View",
                path = PostureSessionStore.frontImagePath
            ),
            LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            ).apply {
                setMargins(0, 0, 10, 0)
            }
        )

        imageRow.addView(
            createImageBlock(
                title = "Side View",
                path = PostureSessionStore.sideImagePath
            ),
            LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            ).apply {
                setMargins(10, 0, 0, 0)
            }
        )

        container.addView(imageRow)
    }

    private fun createImageBlock(title: String, path: String): LinearLayout {
        val block = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        block.addView(TextView(this).apply {
            text = title
            textSize = 18f
            setTextColor(Color.rgb(22, 45, 70))
            setTypeface(null, Typeface.BOLD)
            setPadding(0, 0, 0, 8)
        })

        if (path.isBlank()) {
            block.addView(TextView(this).apply {
                text = "$title image not available"
                textSize = 14f
                setTextColor(Color.rgb(120, 130, 140))
            })
            return block
        }

        val imageView = ImageView(this).apply {
            adjustViewBounds = true
            maxHeight = 520
            scaleType = ImageView.ScaleType.FIT_CENTER
            setBackgroundColor(Color.WHITE)
            setPadding(4, 4, 4, 4)
        }

        try {
            if (path.startsWith("content://")) {
                imageView.setImageURI(Uri.parse(path))
            } else {
                imageView.setImageURI(Uri.fromFile(File(path)))
            }

            block.addView(imageView)
        } catch (_: Exception) {
            block.addView(TextView(this).apply {
                text = "Could not load $title image"
                textSize = 14f
                setTextColor(Color.rgb(120, 130, 140))
            })
        }

        return block
    }

    private fun buildReadableMeasurements(): String {
        val front = getObject(PostureSessionStore.frontReportJson, "front_view")
        val side = getObject(PostureSessionStore.sideReportJson, "side_view")

        return """
            Clinical Measurements

            Front View

            • Head tilt: ${value(front, "head_tilt_deg")}°
            • Shoulder alignment tilt: ${value(front, "shoulder_tilt_deg")}°
            • Hip alignment tilt: ${value(front, "hip_tilt_deg")}°
            • Trunk shift: ${value(front, "trunk_shift_percent")}%
            • Midline deviation: ${value(front, "midline_deviation_percent")}%
            • Knee level difference: ${value(front, "knee_level_percent")}%
            • Shoulder-Hip angle difference: ${value(front, "shoulder_hip_angle_difference_deg")}°

            Side View

            • Forward head alignment: ${value(side, "head_forward_percent")}%
            • Shoulder forward shift: ${value(side, "shoulder_forward_percent")}%
            • Hip forward shift: ${value(side, "hip_forward_percent")}%
            • Knee forward shift: ${value(side, "knee_forward_percent")}%
            • Head-to-shoulder offset: ${value(side, "head_to_shoulder_offset_percent")}%
            • Shoulder-to-hip offset: ${value(side, "shoulder_to_hip_offset_percent")}%
            • Hip-to-knee offset: ${value(side, "hip_to_knee_offset_percent")}%
            • Neck inclination: ${value(side, "neck_inclination_deg")}°
            • Torso inclination: ${value(side, "torso_inclination_deg")}°
            • Lower limb alignment angle: ${value(side, "hip_knee_ankle_angle_deg")}°
        """.trimIndent()
    }

    private fun getObject(jsonText: String, key: String): JSONObject? {
        return try {
            val root = JSONObject(jsonText.trim())

            when {
                root.has(key) && !root.isNull(key) -> root.getJSONObject(key)

                root.has("head_tilt_deg") ||
                        root.has("shoulder_tilt_deg") ||
                        root.has("head_forward_percent") -> root

                else -> null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun value(obj: JSONObject?, key: String): String {
        return try {
            if (obj == null || obj.isNull(key)) {
                "--"
            } else {
                String.format(Locale.US, "%.1f", obj.getDouble(key))
            }
        } catch (_: Exception) {
            "--"
        }
    }
}