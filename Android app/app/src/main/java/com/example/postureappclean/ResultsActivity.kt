package com.example.postureappclean

import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class ResultActivity : AppCompatActivity() {

    private lateinit var frontImageView: ImageView
    private lateinit var sideImageView: ImageView
    private lateinit var frontValuesText: TextView
    private lateinit var sideValuesText: TextView
    private lateinit var medGemmaSummaryText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_result)

        frontImageView = findViewById(R.id.frontImageView)
        sideImageView = findViewById(R.id.sideImageView)
        frontValuesText = findViewById(R.id.frontValuesText)
        sideValuesText = findViewById(R.id.sideValuesText)
        medGemmaSummaryText = findViewById(R.id.medGemmaSummaryText)

        val frontImageUri = intent.getStringExtra("front_image_uri")
        val sideImageUri = intent.getStringExtra("side_image_uri")
        val frontJson = intent.getStringExtra("front_json")
        val sideJson = intent.getStringExtra("side_json")

        showImage(frontImageUri, frontImageView)
        showImage(sideImageUri, sideImageView)

        frontValuesText.text =
            if (!frontJson.isNullOrBlank()) frontJson
            else "Front view values not available."

        sideValuesText.text =
            if (!sideJson.isNullOrBlank()) sideJson
            else "Side view values not available."

        medGemmaSummaryText.text = "MedGemma Summary: Pending integration"
    }

    private fun showImage(uriString: String?, imageView: ImageView) {
        if (uriString.isNullOrBlank()) {
            imageView.visibility = View.GONE
            return
        }

        try {
            imageView.setImageURI(Uri.parse(uriString))
            imageView.visibility = View.VISIBLE
        } catch (e: Exception) {
            imageView.visibility = View.GONE
        }
    }
}