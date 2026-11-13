// Local clinician authentication (offline, desktop only).
//
// Passwords are hashed with Argon2id in Rust and stored in the local SQLite
// database inside the OS app-data directory. Plaintext passwords and password
// hashes are never returned to the frontend and are never logged.
use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::{Algorithm, Argon2, Params, Version};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Row, SqlitePool};
use std::path::PathBuf;
use std::str::FromStr;
use tauri::{AppHandle, Manager};

pub const DB_FILE: &str = "posture-assessment.db";

pub const CREATE_LOCAL_USERS: &str = "CREATE TABLE IF NOT EXISTS local_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);";

fn db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "Local storage is unavailable.".to_string())?;
    std::fs::create_dir_all(&dir).map_err(|_| "Local storage is unavailable.".to_string())?;
    Ok(dir.join(DB_FILE))
}

async fn pool(app: &AppHandle) -> Result<SqlitePool, String> {
    let path = db_path(app)?;
    let options = SqliteConnectOptions::from_str(&format!("sqlite:{}", path.to_string_lossy()))
        .map_err(|_| "Local database could not be opened.".to_string())?
        .create_if_missing(true);
    let pool = SqlitePoolOptions::new()
        .max_connections(4)
        .connect_with(options)
        .await
        .map_err(|_| "Local database could not be opened.".to_string())?;
    sqlx::query(CREATE_LOCAL_USERS)
        .execute(&pool)
        .await
        .map_err(|_| "Local database could not be prepared.".to_string())?;
    Ok(pool)
}

/// Argon2id, 19 MiB memory, 2 iterations, 1 lane, 32-byte output, random 16-byte salt.
fn hasher() -> Result<Argon2<'static>, String> {
    let params = Params::new(19 * 1024, 2, 1, Some(32))
        .map_err(|_| "Password hashing is unavailable.".to_string())?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

fn normalise(username: &str) -> String {
    username.trim().to_lowercase()
}

#[tauri::command]
pub async fn local_account_exists(app: AppHandle) -> Result<bool, String> {
    let pool = pool(&app).await?;
    let row = sqlx::query("SELECT COUNT(*) AS n FROM local_users")
        .fetch_one(&pool)
        .await
        .map_err(|_| "Local database could not be read.".to_string())?;
    let count: i64 = row.try_get("n").unwrap_or(0);
    pool.close().await;
    Ok(count > 0)
}

#[tauri::command]
pub async fn create_local_account(
    app: AppHandle,
    username: String,
    password: String,
) -> Result<bool, String> {
    let user = normalise(&username);
    if user.is_empty() {
        return Err("Username is required.".into());
    }
    if password.chars().count() < 10 {
        return Err("Password must be at least 10 characters.".into());
    }

    let pool = pool(&app).await?;
    let existing = sqlx::query("SELECT id FROM local_users WHERE username = ?1")
        .bind(&user)
        .fetch_optional(&pool)
        .await
        .map_err(|_| "Local database could not be read.".to_string())?;
    if existing.is_some() {
        pool.close().await;
        return Err("That username already exists.".into());
    }

    let salt = SaltString::generate(&mut OsRng);
    let hash = hasher()?
        .hash_password(password.as_bytes(), &salt)
        .map_err(|_| "Account could not be created.".to_string())?
        .to_string();

    sqlx::query("INSERT INTO local_users (username, password_hash) VALUES (?1, ?2)")
        .bind(&user)
        .bind(&hash)
        .execute(&pool)
        .await
        .map_err(|_| "Account could not be created.".to_string())?;
    pool.close().await;
    Ok(true)
}

#[tauri::command]
pub async fn verify_local_login(
    app: AppHandle,
    username: String,
    password: String,
) -> Result<bool, String> {
    let user = normalise(&username);
    let pool = pool(&app).await?;
    let row = sqlx::query("SELECT password_hash FROM local_users WHERE username = ?1")
        .bind(&user)
        .fetch_optional(&pool)
        .await
        .map_err(|_| "Local database could not be read.".to_string())?;
    pool.close().await;

    let Some(row) = row else {
        return Ok(false);
    };
    let stored: String = row
        .try_get("password_hash")
        .map_err(|_| "Sign in failed.".to_string())?;
    let parsed = match PasswordHash::new(&stored) {
        Ok(p) => p,
        Err(_) => return Ok(false),
    };
    Ok(hasher()?
        .verify_password(password.as_bytes(), &parsed)
        .is_ok())
}
