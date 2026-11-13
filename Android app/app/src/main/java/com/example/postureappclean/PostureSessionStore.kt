package com.example.postureappclean

object PostureSessionStore {
    var frontReportJson: String = ""
    var sideReportJson: String = ""

    var frontImagePath: String = ""
    var sideImagePath: String = ""

    var medGemmaSummary: String = "MedGemma Summary: Pending integration"

    fun clearPosture() {
        SecureImageStore.deleteFileIfExists(frontImagePath)
        SecureImageStore.deleteFileIfExists(sideImagePath)

        frontImagePath = ""
        sideImagePath = ""
        frontReportJson = ""
        sideReportJson = ""
        medGemmaSummary = ""
    }

}