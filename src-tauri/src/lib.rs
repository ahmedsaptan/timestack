use std::fs;
use std::path::PathBuf;
use std::process::Command;
use tauri::Manager;

fn db_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|error| format!("failed to get app data directory: {error}"))?;

  fs::create_dir_all(&dir)
    .map_err(|error| format!("failed to create app data directory {}: {error}", dir.display()))?;

  Ok(dir.join("timestack.db"))
}

fn run_sqlite(app: &tauri::AppHandle, sql: &str) -> Result<String, String> {
  let path = db_path(app)?;

  let output = Command::new("sqlite3")
    .arg(path.as_os_str())
    .arg(sql)
    .output()
    .map_err(|error| format!("failed to execute sqlite3 command: {error}"))?;

  if !output.status.success() {
    let stderr = String::from_utf8_lossy(&output.stderr);
    return Err(format!("sqlite3 command failed: {}", stderr.trim()));
  }

  String::from_utf8(output.stdout)
    .map_err(|error| format!("sqlite3 output was not valid UTF-8: {error}"))
}

fn ensure_schema(app: &tauri::AppHandle) -> Result<(), String> {
  run_sqlite(
    app,
    "CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );",
  )?;

  Ok(())
}

#[tauri::command]
fn load_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
  ensure_schema(&app)?;

  let output = run_sqlite(&app, "SELECT data FROM app_state WHERE id = 1 LIMIT 1;")?;
  let data = output.trim_end_matches(|c| c == '\r' || c == '\n');

  if data.is_empty() {
    return Ok(None);
  }

  Ok(Some(data.to_string()))
}

#[tauri::command]
fn save_state(app: tauri::AppHandle, data: String) -> Result<(), String> {
  serde_json::from_str::<serde_json::Value>(&data)
    .map_err(|error| format!("invalid state payload (must be JSON): {error}"))?;

  ensure_schema(&app)?;

  let escaped_data = data.replace('\'', "''");
  let statement = format!(
    "INSERT INTO app_state (id, data, updated_at)
     VALUES (1, '{escaped_data}', CAST(strftime('%s', 'now') AS INTEGER))
     ON CONFLICT(id) DO UPDATE SET
       data = excluded.data,
       updated_at = excluded.updated_at;"
  );

  run_sqlite(&app, &statement)?;
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![load_state, save_state])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
