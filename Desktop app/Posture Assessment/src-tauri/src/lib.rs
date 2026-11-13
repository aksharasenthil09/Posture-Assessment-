mod local_auth;

use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create local_users table",
            sql: local_auth::CREATE_LOCAL_USERS,
            kind: MigrationKind::Up,
        },
        // Offline validation records: minimal anonymous fields only. No
        // photographs, image paths, landmarks, measurements or PDFs.
        Migration {
            version: 2,
            description: "create assessment_records table",
            sql: "CREATE TABLE IF NOT EXISTS assessment_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  study_case_id TEXT NOT NULL,
  assessment_type TEXT NOT NULL,
  physiotherapist_response TEXT NOT NULL,
  physiotherapist_comments TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(study_case_id, assessment_type)
);",
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(&format!("sqlite:{}", local_auth::DB_FILE), migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            local_auth::local_account_exists,
            local_auth::create_local_account,
            local_auth::verify_local_login,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Posture Assessment");
}
