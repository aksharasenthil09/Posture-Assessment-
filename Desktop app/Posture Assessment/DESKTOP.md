# Posture Assessment — Tauri 2 Desktop Shell

The React application runs inside a Tauri 2 desktop shell. The application is
fully offline: authentication, validation records, MediaPipe analysis and PDF
generation all happen on this device. There is no backend and no cloud service.

## Prerequisites

- Rust (stable, >= 1.77.2) via https://rustup.rs
- Tauri system dependencies for your OS: https://v2.tauri.app/start/prerequisites/
  (Linux: `webkit2gtk-4.1`, `libappindicator3`, `librsvg2`, `patchelf`, `build-essential`)
- Bun (or npm) for the frontend

## Commands

```bash
bun install

# Dev: starts vite on :8080 and opens the desktop window
bun run desktop:dev

# Production bundle (installers in src-tauri/target/release/bundle/)
bun run desktop:build
```

## Frontend note — static offline SPA

The packaged build runs `DESKTOP_BUILD=1 bun run build`, which switches TanStack
Start into SPA mode (no nitro server) and emits a static shell. A post-build step
(`scripts/prepare-desktop-dist.mjs`) copies `dist/client/_shell.html` to
`dist/client/index.html` — the file Tauri loads — and fails the build if the shell
references any remote asset. Fonts are bundled locally via `@fontsource-variable/inter`;
there is no Google Fonts link and no CDN reference, so the window renders with
networking disabled. The normal `bun run build` (web/SSR) is unchanged.

## Window

Resizable, centered, 1440x900 default, minimum 1024x700.

## Icons

Generated from `public/posture-logo.png` into `src-tauri/icons/`.

## Local clinician authentication (offline)

Local authentication is the only authentication path — no flag or environment
variable is required.

- Database: `<APP_DATA_DIR>/posture-assessment.db` (e.g. `%APPDATA%\com.postureassessment.app\`,
  `~/Library/Application Support/com.postureassessment.app/`, `~/.local/share/com.postureassessment.app/`).
- Table: `local_users(id, username UNIQUE, password_hash, created_at)` — clinician credentials only,
  never patient data.
- Hashing: Argon2id (v19, m=19456 KiB, t=2, p=1, 32-byte output, random 16-byte salt) in Rust.
- Commands: `local_account_exists`, `create_local_account`, `verify_local_login` (booleans + safe
  error strings only; hashes never cross the bridge).
- Session: React memory only — closing the app requires signing in again.

## Phase 3B — Native PDF saving

Report PDFs are built locally with jsPDF exactly as before; only the final write
changed. In the desktop app `savePdfDocument()` (`src/lib/savePdfFile.ts`) opens
the native Save As dialog (`@tauri-apps/plugin-dialog`) and writes the bytes to
the chosen path with `@tauri-apps/plugin-fs`. Cancelling shows "PDF save
cancelled."; success shows "PDF saved successfully."; failures keep the active
assessment intact. In the browser it falls back to the normal download.

Permissions granted: `dialog:allow-save`, `fs:allow-write-file` (the fs scope is
limited to the path the clinician picks in the dialog). No PDF bytes are
uploaded, queued or copied into app-data.

## Phase 3C — Save PDF vs Print PDF

Every report screen now offers two actions:

- **Save PDF** — unchanged native Save As flow (`savePdfDocument()`), clinician
  picks folder and filename, toast "PDF saved successfully."
- **Print PDF** — `printPdfDocument()` writes a temporary copy into the OS temp
  directory (`$TEMP/print-<timestamp>-<name>.pdf`) and opens it with the system's
  default PDF handler via `@tauri-apps/plugin-opener`, so the clinician chooses
  printer and settings natively. The temporary file is deleted 2 minutes after
  opening and again on application close; the path is never logged. In the
  browser the same document is printed from a hidden frame instead.

Permissions added: `opener:allow-open-path` (scoped to `$TEMP/**`),
`fs:allow-remove`, `fs:allow-temp-write-recursive`, `fs:allow-temp-read-recursive`.
No PDF bytes are uploaded, queued or sent to any backend in either mode.
