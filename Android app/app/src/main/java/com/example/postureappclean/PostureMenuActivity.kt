package com.example.postureappclean

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity

class PostureMenuActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val frontDone = PostureSessionStore.frontImagePath.isNotBlank()

        val rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(48, 64, 48, 64)
            setBackgroundColor(Color.rgb(245, 249, 252))
        }

        val title = TextView(this).apply {
            text = "Posture Assessment"
            textSize = 32f
            setTextColor(Color.rgb(22, 45, 70))
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
        }

        val subtitle = TextView(this).apply {
            text = "Capture both views in order to complete the posture assessment."
            textSize = 16f
            setTextColor(Color.rgb(90, 105, 120))
            gravity = Gravity.CENTER
            setPadding(0, 18, 0, 18)
        }

        val instruction = TextView(this).apply {
            text = "Step 1: Take Front View first\nStep 2: Take Side View after Front View is completed"
            textSize = 15f
            setTextColor(Color.rgb(70, 85, 100))
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 36)
        }

        val frontButton = Button(this).apply {
            text = if (frontDone) {
                "FRONT VIEW COMPLETED"
            } else {
                "CAPTURE FRONT VIEW"
            }

            textSize = 15f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(25, 118, 210))
            setPadding(0, 12, 0, 12)

            setOnClickListener {
                startActivity(Intent(this@PostureMenuActivity, MainActivity::class.java))
            }
        }

        val sideButton = Button(this).apply {
            text = if (frontDone) {
                "CAPTURE SIDE VIEW"
            } else {
                "CAPTURE SIDE VIEW\nComplete Front View First"
            }

            textSize = 15f
            setTextColor(Color.WHITE)
            setPadding(0, 12, 0, 12)

            if (frontDone) {
                isEnabled = true
                alpha = 1f
                setBackgroundColor(Color.rgb(0, 150, 136))
            } else {
                isEnabled = false
                alpha = 0.35f
                setBackgroundColor(Color.rgb(120, 130, 140))
            }

            setOnClickListener {
                if (PostureSessionStore.frontImagePath.isBlank()) {
                    Toast.makeText(
                        this@PostureMenuActivity,
                        "Please capture Front View first",
                        Toast.LENGTH_SHORT
                    ).show()
                    return@setOnClickListener
                }

                startActivity(Intent(this@PostureMenuActivity, SideViewActivity::class.java))
            }
        }

        val status = TextView(this).apply {
            text = if (frontDone) {
                "✓ Front View completed. Side View is now available."
            } else {
                "Side View is locked until Front View is completed."
            }

            textSize = 13f
            setTextColor(Color.rgb(120, 130, 140))
            gravity = Gravity.CENTER
            setPadding(0, 36, 0, 0)
        }

        rootLayout.addView(title)
        rootLayout.addView(subtitle)
        rootLayout.addView(instruction)
        rootLayout.addView(frontButton, buttonParams())
        rootLayout.addView(sideButton, buttonParams())
        rootLayout.addView(status)

        setContentView(rootLayout)
    }

    private fun buttonParams(): LinearLayout.LayoutParams {
        return LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            setMargins(0, 14, 0, 0)
        }
    }
}