package com.example.postureappclean

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

class ConsentActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 64)
            setBackgroundColor(Color.rgb(245, 249, 252))
        }

        container.addView(TextView(this).apply {
            text = "Consent Before Analysis"
            textSize = 30f
            setTextColor(Color.rgb(22, 45, 70))
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 24)
        })

        container.addView(TextView(this).apply {
            text = """
                This app is an educational posture-screening prototype.

                It does not diagnose medical conditions or replace advice from a qualified healthcare professional.

               Please do not upload images containing names, phone numbers, addresses, school details, or other personal identifiers.
            """.trimIndent()
            textSize = 16f
            setTextColor(Color.rgb(70, 80, 90))
            setPadding(0, 0, 0, 28)
        })

        val consentCheckBox = CheckBox(this).apply {
            text = "I understand and consent"
            textSize = 16f
            setTextColor(Color.rgb(22, 45, 70))
            setPadding(0, 0, 0, 24)
        }

        val continueButton = Button(this).apply {
            text = "CONTINUE"
            textSize = 15f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(120, 130, 140))
            isEnabled = false
            alpha = 0.45f
            setPadding(0, 12, 0, 12)
        }

        consentCheckBox.setOnCheckedChangeListener { _, isChecked ->
            continueButton.isEnabled = isChecked
            continueButton.alpha = if (isChecked) 1f else 0.45f
            continueButton.setBackgroundColor(
                if (isChecked) Color.rgb(25, 118, 210)
                else Color.rgb(120, 130, 140)
            )
        }

        continueButton.setOnClickListener {
            PostureSessionStore.clearPosture()
            startActivity(Intent(this, PostureMenuActivity::class.java))
        }

        container.addView(consentCheckBox)
        container.addView(
            continueButton,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        setContentView(
            ScrollView(this).apply {
                addView(container)
            }
        )
    }
}