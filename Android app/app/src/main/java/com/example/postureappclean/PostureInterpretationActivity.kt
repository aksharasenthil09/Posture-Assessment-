package com.example.postureappclean

import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import org.json.JSONObject
import java.io.File
import java.util.Locale
import kotlin.math.abs

class PostureInterpretationActivity : ComponentActivity() {

    private var postureReportText: String = ""

    private var headTiltValue: Double? = null
    private var shoulderTiltValue: Double? = null
    private var hipTiltValue: Double? = null
    private var trunkShiftValue: Double? = null
    private var midlineValue: Double? = null
    private var kneeLevelValue: Double? = null
    private var shoulderHipDiffValue: Double? = null

    private var forwardHeadValue: Double? = null
    private var shoulderForwardValue: Double? = null
    private var hipForwardValue: Double? = null
    private var kneeForwardValue: Double? = null
    private var headToShoulderValue: Double? = null
    private var shoulderToHipValue: Double? = null
    private var hipToKneeValue: Double? = null
    private var neckInclinationValue: Double? = null
    private var torsoInclinationValue: Double? = null
    private var hkaAngleValue: Double? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        loadValues()
        postureReportText = buildPlainTextReport()
        PostureSessionStore.medGemmaSummary = postureReportText

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 60, 40, 220)
            setBackgroundColor(Color.rgb(245, 249, 252))
        }

        addTitle(container, "Posture Screening Report")
        addImagesSideBySide(container)

        addSection(container, "Front View Observations")
        addFinding(container, "Head Alignment", headTiltText())
        addFinding(container, "Shoulder Alignment", shoulderTiltText())
        addFinding(container, "Hip Alignment", hipTiltText())
        addFinding(container, "Trunk Shift", trunkShiftText())
        addFinding(container, "Midline Deviation", midlineText())
        addFinding(container, "Knee Level Difference", kneeLevelText())
        addFinding(container, "Shoulder-Hip Difference", shoulderHipText())

        addSection(container, "Side View Observations")
        addFinding(container, "Forward Head Alignment", forwardHeadText())
        addFinding(container, "Shoulder Forward Shift", shoulderForwardText())
        addFinding(container, "Hip Forward Shift", hipForwardText())
        addFinding(container, "Knee Forward Shift", kneeForwardText())
        addFinding(container, "Head-to-Shoulder Offset", headToShoulderText())
        addFinding(container, "Shoulder-to-Hip Offset", shoulderToHipText())
        addFinding(container, "Hip-to-Knee Offset", hipToKneeText())
        addFinding(container, "Neck Inclination", neckInclinationText())
        addFinding(container, "Torso Inclination", torsoInclinationText())
        addFinding(container, "Lower Limb Alignment", lowerLimbText())

        addSection(container, "Summary")
        addBody(container, generateUserFriendlySummary())

        addSection(container, "Recommendations")
        addBody(container, generateRecommendations())

        addSection(container, "Disclaimer")
        addBody(
            container,
            "This report provides posture screening measurements derived from body landmark analysis. It is intended for educational and posture-awareness purposes only and is not a medical diagnosis."
        )

        container.addView(Button(this).apply {
            text = "GENERATE PDF REPORT"
            textSize = 15f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(25, 118, 210))
            setPadding(0, 12, 0, 12)

            setOnClickListener {
                PostureSessionStore.medGemmaSummary = postureReportText
                PdfGenerator.generatePosturePdf(this@PostureInterpretationActivity)

                Toast.makeText(
                    this@PostureInterpretationActivity,
                    "PDF generated successfully.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        })

        setContentView(
            ScrollView(this).apply {
                clipToPadding = false
                setPadding(0, 0, 0, 180)
                addView(container)
            }
        )
    }

    private fun loadValues() {
        val front = getObject(PostureSessionStore.frontReportJson, "front_view")
        val side = getObject(PostureSessionStore.sideReportJson, "side_view")

        headTiltValue = getDouble(front, "head_tilt_deg")
        shoulderTiltValue = getDouble(front, "shoulder_tilt_deg")
        hipTiltValue = getDouble(front, "hip_tilt_deg")
        trunkShiftValue = getDouble(front, "trunk_shift_percent")
        midlineValue = getDouble(front, "midline_deviation_percent")
        kneeLevelValue = getDouble(front, "knee_level_percent")
        shoulderHipDiffValue = getDouble(front, "shoulder_hip_angle_difference_deg")

        forwardHeadValue = getDouble(side, "head_forward_percent")
        shoulderForwardValue = getDouble(side, "shoulder_forward_percent")
        hipForwardValue = getDouble(side, "hip_forward_percent")
        kneeForwardValue = getDouble(side, "knee_forward_percent")
        headToShoulderValue = getDouble(side, "head_to_shoulder_offset_percent")
        shoulderToHipValue = getDouble(side, "shoulder_to_hip_offset_percent")
        hipToKneeValue = getDouble(side, "hip_to_knee_offset_percent")
        neckInclinationValue = getDouble(side, "neck_inclination_deg")
        torsoInclinationValue = getDouble(side, "torso_inclination_deg")
        hkaAngleValue = getDouble(side, "hip_knee_ankle_angle_deg")
    }

    private fun buildPlainTextReport(): String {
        return """
POSTURE SCREENING REPORT

FRONT VIEW OBSERVATIONS

Head Alignment
${headTiltText()}

Shoulder Alignment
${shoulderTiltText()}

Hip Alignment
${hipTiltText()}

Trunk Shift
${trunkShiftText()}

Midline Deviation
${midlineText()}

Knee Level Difference
${kneeLevelText()}

Shoulder-Hip Difference
${shoulderHipText()}

SIDE VIEW OBSERVATIONS

Forward Head Alignment
${forwardHeadText()}

Shoulder Forward Shift
${shoulderForwardText()}

Hip Forward Shift
${hipForwardText()}

Knee Forward Shift
${kneeForwardText()}

Head-to-Shoulder Offset
${headToShoulderText()}

Shoulder-to-Hip Offset
${shoulderToHipText()}

Hip-to-Knee Offset
${hipToKneeText()}

Neck Inclination
${neckInclinationText()}

Torso Inclination
${torsoInclinationText()}

Lower Limb Alignment
${lowerLimbText()}

SUMMARY

${generateUserFriendlySummary()}

RECOMMENDATIONS

${generateRecommendations()}

DISCLAIMER

This report provides posture screening measurements derived from body landmark analysis. It is intended for educational and posture-awareness purposes only and is not a medical diagnosis.
        """.trimIndent()
    }

    private fun generateUserFriendlySummary(): String {
        return """
The posture screening identified measurable alignment differences from the captured images.

These findings describe posture at the moment the images were captured and may vary depending on standing position, camera placement, clothing, lighting, and landmark visibility.

If similar alignment differences are observed consistently across multiple scans, or if they are accompanied by pain, discomfort, headaches, visible asymmetry, balance issues, or movement limitations, consultation with a qualified physiotherapist, orthopaedic doctor, or healthcare professional may be beneficial.
        """.trimIndent()
    }

    private fun generateRecommendations(): String {
        return """
• Retake the posture photo with the person standing naturally.
• Keep the head, shoulders, hips, knees, and ankles clearly visible.
• Avoid leaning, twisting, bending, or posing during capture.
• Keep the camera straight and at a consistent height.
• Compare repeated scans over time rather than relying on one image.
• Review repeated differences or symptoms with a qualified physiotherapist, orthopaedic doctor, or healthcare professional.
        """.trimIndent()
    }

    /*
     Person point of view:
     Positive value = person's right side
     Negative value = person's left side
    */
    private fun personSide(value: Double): String {
        return if (value > 0) "right" else "left"
    }

    private fun headTiltText(): String {
        val v = headTiltValue
            ?: return "Head tilt could not be calculated from the available landmarks."

        return if (v == 0.0) {
            "Head appears level relative to the shoulder line."
        } else {
            "Head is tilted approximately ${fmt(abs(v))}° toward the ${personSide(v)} side."
        }
    }

    private fun shoulderTiltText(): String {
        val v = shoulderTiltValue
            ?: return "Shoulder alignment tilt could not be calculated from the available landmarks."
        val magnitude = abs(v)
        return when {
            magnitude < 0.5 -> "The shoulder appear approximately level in captured image."
            v > 0 -> "The right shoulder is elevated by ${fmt(abs(v))}° compared with the left shoulder."
            v < 0 -> "The left shoulder is elevated by ${fmt(abs(v))}° compared with the right shoulder."
            else -> "Shoulders appear level in the captured image."
        }
    }

    private fun hipTiltText(): String {
        val v = hipTiltValue
            ?: return "Hip alignment tilt could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The right hip is elevated by ${fmt(abs(v))}° compared with the left hip."
            v < 0 -> "The left hip is elevated by ${fmt(abs(v))}° compared with the right hip."
            else -> "Hips appear level in the captured image."
        }
    }

    private fun trunkShiftText(): String {
        val v = trunkShiftValue
            ?: return "Trunk shift could not be calculated from the available landmarks."

        return if (v == 0.0) {
            "The trunk appears centred relative to the body midline."
        } else {
            "The trunk is shifted approximately ${fmt(abs(v))}% toward the ${personSide(v)} side relative to the body midline."
        }
    }

    private fun midlineText(): String {
        val v = midlineValue
            ?: return "Midline deviation could not be calculated from the available landmarks."

        return if (v == 0.0) {
            "The body midline appears centred relative to the pelvic reference."
        } else {
            "The body midline is shifted approximately ${fmt(abs(v))}% toward the ${personSide(v)} side."
        }
    }

    private fun kneeLevelText(): String {
        val v = kneeLevelValue
            ?: return "Knee level difference could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The right knee appears higher than the left knee by ${fmt(abs(v))}%."
            v < 0 -> "The left knee appears higher than the right knee by ${fmt(abs(v))}%."
            else -> "Both knees appear level in the captured image."
        }
    }

    private fun shoulderHipText(): String {
        val v = shoulderHipDiffValue
            ?: return "Shoulder-hip angle difference could not be calculated from the available landmarks."

        return "The shoulder and hip alignment lines differ by ${fmt(abs(v))}° in the captured front view."
    }

    private fun forwardHeadText(): String {
        val v = forwardHeadValue
            ?: return "Forward head alignment could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The head is positioned ${fmt(abs(v))}% forward relative to the shoulder reference line."
            v < 0 -> "The head is positioned ${fmt(abs(v))}% behind the shoulder reference line."
            else -> "The head appears aligned with the shoulder reference line."
        }
    }

    private fun shoulderForwardText(): String {
        val v = shoulderForwardValue
            ?: return "Shoulder forward shift could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The shoulders are positioned ${fmt(abs(v))}% forward of the vertical reference line."
            v < 0 -> "The shoulders are positioned ${fmt(abs(v))}% behind the vertical reference line."
            else -> "The shoulders appear aligned with the vertical reference line."
        }
    }

    private fun hipForwardText(): String {
        val v = hipForwardValue
            ?: return "Hip forward shift could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The hips are positioned ${fmt(abs(v))}% forward of the vertical reference line."
            v < 0 -> "The hips are positioned ${fmt(abs(v))}% behind the vertical reference line."
            else -> "The hips appear aligned with the vertical reference line."
        }
    }

    private fun kneeForwardText(): String {
        val v = kneeForwardValue
            ?: return "Knee forward shift could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The knees are positioned ${fmt(abs(v))}% forward of the vertical reference line."
            v < 0 -> "The knees are positioned ${fmt(abs(v))}% behind the vertical reference line."
            else -> "The knees appear aligned with the vertical reference line."
        }
    }

    private fun headToShoulderText(): String {
        val v = headToShoulderValue
            ?: return "Head-to-shoulder offset could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The head is positioned ${fmt(abs(v))}% forward relative to the shoulders."
            v < 0 -> "The head is positioned ${fmt(abs(v))}% behind the shoulders."
            else -> "The head appears vertically aligned with the shoulders."
        }
    }

    private fun shoulderToHipText(): String {
        val v = shoulderToHipValue
            ?: return "Shoulder-to-hip offset could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The shoulders are positioned ${fmt(abs(v))}% forward relative to the hips."
            v < 0 -> "The shoulders are positioned ${fmt(abs(v))}% behind the hips."
            else -> "The shoulders appear vertically aligned with the hips."
        }
    }

    private fun hipToKneeText(): String {
        val v = hipToKneeValue
            ?: return "Hip-to-knee offset could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The hips are positioned ${fmt(abs(v))}% forward relative to the knees."
            v < 0 -> "The hips are positioned ${fmt(abs(v))}% behind the knees."
            else -> "The hips appear vertically aligned with the knees."
        }
    }

    private fun neckInclinationText(): String {
        val v = neckInclinationValue
            ?: return "Neck inclination could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The neck is inclined ${fmt(abs(v))}° forward."
            v < 0 -> "The neck is inclined ${fmt(abs(v))}° backward."
            else -> "The neck appears vertical in the captured side view."
        }
    }

    private fun torsoInclinationText(): String {
        val v = torsoInclinationValue
            ?: return "Torso inclination could not be calculated from the available landmarks."

        return when {
            v > 0 -> "The torso is inclined ${fmt(abs(v))}° forward."
            v < 0 -> "The torso is inclined ${fmt(abs(v))}° backward."
            else -> "The torso appears vertical in the captured side view."
        }
    }

    private fun lowerLimbText(): String {
        val v = hkaAngleValue
            ?: return "Hip-knee-ankle angle could not be calculated from the available landmarks."

        return "Hip-knee-ankle alignment angle: ${fmt(v)}°."
    }

    private fun addTitle(container: LinearLayout, textValue: String) {
        container.addView(TextView(this).apply {
            text = textValue
            textSize = 28f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(22, 45, 70))
            setPadding(0, 0, 0, 25)
        })
    }

    private fun addSection(container: LinearLayout, textValue: String) {
        container.addView(TextView(this).apply {
            text = textValue
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(25, 118, 210))
            setPadding(0, 30, 0, 12)
        })
    }

    private fun addFinding(container: LinearLayout, heading: String, body: String) {
        container.addView(TextView(this).apply {
            text = heading
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(55, 71, 79))
            setPadding(0, 18, 0, 6)
        })

        addBody(container, body)
    }

    private fun addBody(container: LinearLayout, textValue: String) {
        container.addView(TextView(this).apply {
            text = textValue
            textSize = 16f
            setTextColor(Color.rgb(65, 75, 85))
            setLineSpacing(6f, 1.1f)
            setPadding(0, 0, 0, 8)
        })
    }

    private fun addImagesSideBySide(container: LinearLayout) {
        val imageRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 10, 0, 20)
        }

        imageRow.addView(
            createImageBlock("Front View", PostureSessionStore.frontImagePath),
            LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            ).apply {
                setMargins(0, 0, 10, 0)
            }
        )

        imageRow.addView(
            createImageBlock("Side View", PostureSessionStore.sideImagePath),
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
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(25, 118, 210))
            setPadding(0, 0, 0, 8)
        })

        if (path.isBlank()) {
            block.addView(TextView(this).apply {
                text = "$title image not available."
                textSize = 14f
                setTextColor(Color.rgb(120, 130, 140))
            })
            return block
        }

        val imageView = ImageView(this).apply {
            adjustViewBounds = true
            maxHeight = 450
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
                text = "Could not load $title image."
                textSize = 14f
                setTextColor(Color.rgb(120, 130, 140))
            })
        }

        return block
    }

    private fun getObject(jsonText: String, key: String): JSONObject? {
        return try {
            val root = JSONObject(jsonText.trim())
            if (root.has(key) && !root.isNull(key)) {
                root.getJSONObject(key)
            } else {
                root
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun getDouble(obj: JSONObject?, key: String): Double? {
        return try {
            if (obj == null || obj.isNull(key)) {
                null
            } else {
                obj.getDouble(key)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun fmt(value: Double): String {
        return String.format(Locale.US, "%.1f", value)
    }
}