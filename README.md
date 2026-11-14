D<div align="center">

# Posture Assessment

### A Computer Vision-Based Posture Measurement Platform for Mobile and Desktop

**An independent student capstone project by Akshara Senthil**

*Android live-camera screening · Windows photograph analysis · Editable landmarks · Geometric measurements · Physiotherapist review*

**Educational and research prototype — not a medical diagnostic device**

</div>

---

## The Problem — When Signs Go Unnoticed 

**Adolescent idiopathic scoliosis (AIS)** is a spinal condition that commonly develops during adolescence. A 2026 global meta-analysis of 104 studies involving about 5.4 million adolescents across 33 countries estimated that **1.26% of adolescents aged 10–19** had AIS, defined as a Cobb angle of at least 10°—roughly **1 in 80 adolescents**. ([Source](https://pubmed.ncbi.nlm.nih.gov/42561101/))

Mild cases may have few noticeable symptoms, and visible differences in shoulder or pelvic height and trunk alignment can be subtle, making awareness of postural asymmetries important.  **Earlier awareness of visible concerns may help individuals seek professional evaluation and give healthcare professionals a clearer starting point for discussion.**

##
## Background & Motivation

**Posture Assessment** is my attempt to explore this problem through engineering: two complementary applications that turn body landmarks into interpretable, image-based measurements.

I designed Posture Assessment around three practical goals:

- **Accessible:** use a phone camera for guided, preliminary front- and side-view posture observations, without specialised measurement equipment.
- **Measurable:** turn visible body landmarks into understandable alignment measurements, with manual correction when points are misplaced.
- **Connected to professional judgement:** provide a desktop environment where existing photographs can be analysed and physiotherapists can review or refine the measurements.

The aim is to develop **accessible mobile and desktop tools that make visible postural asymmetries easier to observe and measure, supporting informed clinical review without attempting to diagnose scoliosis or replace clinical judgement**.

## The platform at a glance

| Android application | Windows desktop application |
| --- | --- |
| Captures **live front and side views** with the phone camera | Analyses **existing front and side photographs**, plus a separate **clinical back-view** workflow |
| Uses MediaPipe Pose to estimate body landmarks | Uses MediaPipe for front/side landmarks; **manual anatomical point selection** for back view |
| Supports human-in-the-loop landmark review and correction, posture observations and a PDF report | Supports human-in-the-loop landmark review and correction, geometric calculations, local validation records and PDF reports |
| Designed for accessible, on-device posture assessment | Designed for more detailed photo analysis and physiotherapist review |

**Why two applications?** These are two independent applications. The Android app captures photographs directly using the phone camera. The desktop app accepts photographs already taken, making it useful when an image must be examined later or when a physiotherapist needs to inspect and correct landmarks. The desktop back-view workflow additionally uses anatomical reference points not supplied reliably by a general-purpose pose model.

## Android application — live posture assessment

![Android app: home, consent and capture selection](screenshots/android-navigation.png)

*From left to right: home screen, informed-consent screen and guided front/side capture selection.*

![Android app: front-view landmarks, side-view landmarks and measurement report](screenshots/android-assessment.png)

*Live front- and side-view assessments with adjustable landmarks, followed by plain-language observations.*

The Android workflow guides users through **front view → side view → review → report**. It uses **CameraX** for capture and **MediaPipe Pose Landmarker** to estimate body points such as shoulders, hips, knees and ankles. Users can adjust landmark positions before the application calculates image-based alignment metrics. The report presents descriptive observations rather than a medical diagnosis.

Examples of outputs include head, shoulder and hip alignment; trunk shift and midline deviation; forward head position; and torso inclination. Different measurements use degrees or normalized image-relative percentages, as appropriate.

## Windows desktop application — analysis of existing photographs

![Desktop dashboard showing the two assessment modules](screenshots/desktop-dashboard.png)

*The desktop dashboard separates automated front/side photograph analysis from clinician-guided back-view measurements.*

### 1. Front- and side-view photograph analysis

The desktop application accepts **uploaded photographs** rather than requiring a live camera. MediaPipe proposes landmarks; the user can inspect and correct them, review the resulting geometric measurements, save a minimal validation record, and export a PDF report.

**Saved Cases** stores the Study Case ID, assessment type, physiotherapist response, comments and timestamps locally. It does not store photographs, landmarks or measurements, and does not reopen complete photographic assessment sessions.

| Front-view landmark review | Side-view landmark review |
| --- | --- |
| ![Front-view landmark review](screenshots/desktop-front-review.png) | ![Side-view landmark review](screenshots/desktop-side-review.png) |

![Front- and side-view assessment report](screenshots/desktop-front-side-report.png)

*Example desktop report showing both photographic views and corresponding measurement values.*

### 2. Clinical back-view measurement

For back-view photographs, the workflow is deliberately **manual and clinician-guided**. A reviewer places anatomical reference points — **C7, left/right shoulders, left/right PSIS and the gluteal cleft** — before the application computes the selected geometric measurements.

This avoids treating general-purpose MediaPipe hip landmarks as substitutes for posterior pelvic landmarks.

| Landmark placement | Calculated results |
| --- | --- |
| ![Back-view landmark placement](screenshots/desktop-back-landmarks.png) | ![Back-view measurement results](screenshots/desktop-back-results.png) |

![Clinical back-view measurement report](screenshots/desktop-back-report.png)

*Example back-view report with shoulder tilt, pelvic tilt, shoulder–pelvis alignment and C7–gluteal plumb-line deviation.*

## How the measurements work

```text
Android: live camera → pose landmarks → manual adjustment → geometry → observations → PDF

Desktop front/side: photograph → MediaPipe landmarks → review/edit → geometry → validation record / PDF

Desktop back: photograph → clinician-placed anatomical points → geometry → review → PDF
```

The pose model estimates **landmark coordinates**, not a scoliosis diagnosis. The applications then use coordinate geometry to describe alignment, including line inclination, angular differences and relative offsets. The visible overlays and editable points make the inputs to those calculations inspectable.

The desktop back-view calculations are based on selected anatomical points, including the line joining the shoulders, the line joining the PSIS landmarks, and the horizontal deviation between C7 and the gluteal-cleft reference. Measurements are sensitive to landmark placement and photograph geometry.

## Technology stack

| Component | Technologies |
| --- | --- |
| Android | **Kotlin**, Android **CameraX**, **MediaPipe Pose Landmarker**, local PDF reporting |
| Windows desktop UI | **React**, **TypeScript**, **HTML5 Canvas** |
| Desktop runtime/backend | **Tauri 2**, **Rust** |
| Desktop data | **SQLite**, **SQLx**, local account authentication |
| Pose estimation | **MediaPipe Pose Landmarker**, with locally bundled desktop model/WASM assets |

The Windows application is packaged as a **64-bit installer**. Its core assessment workflows use local assets and local storage rather than a cloud patient database.

## Downloads / Releases

The prepared release artifacts are intended for publication in GitHub Releases under **v1.0.0**; this README does not imply that they are already publicly available.

Expected release attachments:

- `Posture-Assessment-Android-v1.0.0.apk`
- `Posture-Assessment-Windows-v1.0.0-Setup.exe`

### Android installation

Once published, download the signed release APK from GitHub Releases and install it on a compatible device running **Android 8.0 / API 26 or later**. If Android requests permission, allow installation from the selected source. No Python installation is required.

The Android APK has embedded version name `1.0` and version code `1`; `v1.0.0` is the intended GitHub release tag and attachment naming convention.

### Windows installation

Once published, download the Windows setup EXE from GitHub Releases, run it and follow the setup instructions. Windows may display a security warning because the installer is **unsigned**. WebView2 may be downloaded during installation if it is not already available. No separate Python installation is required.

### Building from source

The applications are independent projects. The following commands are run from the repository root in separate PowerShell sessions; they are source-build instructions, not steps required to use the release installers.

**Android:** use Android Studio with **JDK 21**, Android SDK Platform **36**, and the included Gradle wrapper (**9.3.1**, Android Gradle Plugin **9.1.0**). Configure the SDK location locally through Android Studio or an untracked `local.properties` file.

```powershell
Set-Location '.\Posture-Assessment-Android app'
.\gradlew.bat assembleDebug
```

This produces a debug APK under `app/build/outputs/apk/debug/`. A signed release requires a separately managed release keystore; never commit signing credentials.

**Windows desktop:** install **Node.js**, **Bun**, stable **Rust with the Windows MSVC target**, Visual Studio C++ Build Tools and a Windows SDK. WebView2 is required to run the application. The prepared build used Node 24.19.0, Bun 1.3.14 and Rust 1.97.1. See the [desktop build notes](Desktop%20app/Posture%20Assessment/DESKTOP.md) for the shell and packaging workflow; Bun is required by the configured build commands.

```powershell
Set-Location '.\Desktop app\Posture Assessment'
bun install --frozen-lockfile
bun run desktop:build
```

The install/build scripts copy the MediaPipe WASM runtime from the installed dependency into `public/mediapipe/wasm`; the pose model is included under `public/mediapipe/models/`. Installers are produced under `src-tauri/target/release/bundle/`. Dependency installation may require internet access; core posture assessment uses local assets.

## Physiotherapist input and review

Dr. Mayura Kudva (PT), of Physio4You–Scoliosis Rehab Centre, independently reviewed Posture Assessment desktop application and examined its measurement outputs. She noted that the measurements cover relevant features of posture and can provide a structured overview for posture awareness and education. She also identified the pelvic reference points used for hip alignment as an area needing refinement.
Dr. Kudva felt that further refinement and appropriate validation would be needed for the project to develop into a useful educational tool.

[Physiotherapist feedback letter](Physiotherapist%20review.pdf)

## Privacy, AI ethics and safety

**Image Usage and Consent:** All demonstration images used in the desktop application are AI-generated and do not depict real patients. Photographs used to demonstrate the Android application were obtained with the informed consent of the individuals involved.

- **Local processing and data minimisation:** the Android posture module processes captures on the device; the desktop core workflow uses local model assets and SQLite records.  Images are processed locally for the core assessment workflows, reducing unnecessary transmission of sensitive photographs to external services. No cloud-based image analysis is required for these core workflows.
- **Consent:** Obtain informed consent before capturing or processing photographs. The workflow requires informed consent before image capture or analysis of pictures.
- **Transparent, human-reviewable AI:** MediaPipe proposes landmarks; users can inspect and correct them. The numerical measurements come from coordinate geometry, not an AI-generated diagnosis. A healthcare professional must interpret findings in clinical context.
- **Purpose and report handling:** This project is intended for education, research and posture awareness. Results are not a medical diagnosis. Store exported reports securely and share them only with appropriate consent.

## Testing

I tested the Android app on a physical phone and the desktop app on a computer; both worked as expected. Codex-assisted checks also passed: 26 desktop tests, the TypeScript check, Rust check, desktop installer build, Android unit tests, Android lint, and Android debug build. These tests assess software behavior and build readiness, not clinical accuracy or validation.

Both applications have been tested successfully, and their release installers have been prepared and verified for publication.

## Limitations 

Results can change with camera angle, perspective, clothing, lighting, image framing, pose, landmark visibility and manual point placement. The desktop clinical back-view workflow is operator-dependent. MediaPipe estimates general body landmarks rather than every clinically important anatomical reference point.

## Documentation

The full project documentation is maintained separately so this README remains a concise introduction:

- **Android — [Installation & User Guide](Android%20application%20User%20guide.pdf)** and **[Technical Documentation](Android%20application%20Technical%20documentation.pdf)**
- **Windows Desktop — [Installation & User Guide](Desktop%20app%20User%20guide.pdf)** and **[Technical Documentation](Desktop%20app%20Technical%20documentation.pdf)**

See these guides for setup details, screen-by-screen instructions, implementation notes and known limitations. Sample PDF reports are also available:

- [Android sample report](Reports/Android%20Posture%20app%20sample%20report.pdf)
- [Desktop front- and side-view sample report](Reports/Desktop%20app%20Front%20and%20Side%20view%20sample%20report.pdf)
- [Desktop back-view sample report](Reports/Desktop%20app%20Back%20View%20sample%20report.pdf)

The desktop build originally produces `Posture Assessment_1.0.0_x64-setup.exe`; the intended release attachment is `Posture-Assessment-Windows-v1.0.0-Setup.exe`. Use the release artifacts once published rather than assuming an installer is included with the source download.

## My Vision

Better care depends on **patients, clinicians and measurements working together**, not on technology acting alone. I want Posture Assessment to make preliminary posture observations easier to access, measurements easier to inspect, and professional review more practical — while keeping clinical decisions firmly with qualified healthcare professionals.

My goal is to continue improving Posture Assessment through careful testing, physiotherapist feedback, privacy-conscious design, and responsible use of computer vision. With further refinement and validation, I hope to explore its potential use in schools, where preliminary posture observations could help identify visible asymmetries that warrant assessment by a qualified healthcare professional.

## AI Assistance Acknowledgment

ChatGPT (OpenAI) was used as a learning and technical support tool during the development of the Posture Assessment applications.

## Acknowledgements

- **MediaPipe Pose:** The project uses Google's pretrained pose-landmark technology from [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker).
- **Professional feedback:** Thank you to Dr. Mayura Kudva (PT) for professional feedback on the Desktop application. This feedback does not constitute clinical validation.
- **Third-party components:** Verified copyright and license notices are collected in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">

**Built by Akshara Senthil**  
*Student developer · Computer vision, posture measurement and responsible healthcare technology*

**For education and research only. Not for diagnosis or treatment decisions.**

</div>
