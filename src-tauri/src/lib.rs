use std::fs;
use std::path::PathBuf;
use rusqlite::{params, Connection, OptionalExtension};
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

fn open_db(app: &tauri::AppHandle) -> Result<Connection, String> {
  let path = db_path(app)?;
  Connection::open(path).map_err(|error| format!("failed to open sqlite database: {error}"))
}

fn ensure_schema(connection: &Connection) -> Result<(), String> {
  connection
    .execute_batch(
    "CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );",
    )
    .map_err(|error| format!("failed to ensure sqlite schema: {error}"))?;

  Ok(())
}

#[tauri::command]
fn load_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
  let connection = open_db(&app)?;
  ensure_schema(&connection)?;

  let data: Option<String> = connection
    .query_row("SELECT data FROM app_state WHERE id = 1 LIMIT 1;", [], |row| row.get(0))
    .optional()
    .map_err(|error| format!("failed to load app state: {error}"))?;

  if let Some(value) = data {
    if value.trim().is_empty() {
      return Ok(None);
    }
    return Ok(Some(value));
  }

  Ok(None)
}

#[tauri::command]
fn save_state(app: tauri::AppHandle, data: String) -> Result<(), String> {
  serde_json::from_str::<serde_json::Value>(&data)
    .map_err(|error| format!("invalid state payload (must be JSON): {error}"))?;

  let connection = open_db(&app)?;
  ensure_schema(&connection)?;

  connection
    .execute(
      "INSERT INTO app_state (id, data, updated_at)
       VALUES (1, ?1, CAST(strftime('%s', 'now') AS INTEGER))
       ON CONFLICT(id) DO UPDATE SET
         data = excluded.data,
         updated_at = excluded.updated_at;",
      params![data],
    )
    .map_err(|error| format!("failed to save app state: {error}"))?;

  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![load_state, save_state])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
