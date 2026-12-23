use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
#[cfg(test)]
use serde_json::json;
use sqlx::{
  sqlite::{SqliteConnectOptions, SqliteJournalMode},
  Connection, Executor, Row, SqliteConnection,
};
use std::{fs, io, path::{Path, PathBuf}, time::Duration};
use tauri::{AppHandle, Manager};

const DATABASE_FILE_NAME: &str = "quotation.db";
const COLLECTIONS: [(&str, &str); 9] = [
  ("customers", "customers"),
  ("products", "products"),
  ("categories", "categories"),
  ("quotes", "quotes"),
  ("profiles", "profiles"),
  ("profile_versions", "profileVersions"),
  ("rule_sets", "ruleSets"),
  ("shipping_documents", "shippingDocuments"),
  ("trash_items", "trash"),
];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopRuntimeInfo {
  ready: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInstallStatus {
  running_from_dmg: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MediaCatalogEntry {
  media_id: String,
  file_name: String,
  mime_type: String,
  byte_size: Option<u64>,
}

struct PreparedCollection {
  table: &'static str,
  rows: Vec<(String, String)>,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
  app.path()
    .app_data_dir()
    .map_err(|error| format!("无法定位本机数据目录：{error}"))
}

fn is_dmg_mount_path(path: &Path) -> bool {
  path.starts_with("/Volumes")
}

fn is_running_from_dmg() -> bool {
  #[cfg(target_os = "macos")]
  {
    std::env::current_exe()
      .map(|path| is_dmg_mount_path(&path))
      .unwrap_or(false)
  }

  #[cfg(not(target_os = "macos"))]
  {
    false
  }
}

fn ensure_app_data_layout(app: &AppHandle) -> Result<(), io::Error> {
  let app_data_dir = app_data_dir(app).map_err(io::Error::other)?;
  for directory in ["media", "recovery", "staging"] {
    fs::create_dir_all(app_data_dir.join(directory))?;
  }
  Ok(())
}

async fn open_database(path: PathBuf) -> Result<SqliteConnection, String> {
  let options = SqliteConnectOptions::new()
    .filename(path)
    .create_if_missing(true)
    .foreign_keys(true)
    .journal_mode(SqliteJournalMode::Wal)
    .busy_timeout(Duration::from_secs(15));
  SqliteConnection::connect_with(&options)
    .await
    .map_err(|error| format!("无法打开本机数据库：{error}"))
}

async fn initialize_schema(database: &mut SqliteConnection) -> Result<(), String> {
  for (table, _) in COLLECTIONS {
    let statement = format!("CREATE TABLE IF NOT EXISTS {table} (id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)");
    database
      .execute(statement.as_str())
      .await
      .map_err(|error| format!("无法初始化数据表 {table}：{error}"))?;
  }
  for statement in [
    "CREATE TABLE IF NOT EXISTS app_metadata (key TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY NOT NULL, content_hash TEXT NOT NULL, file_name TEXT NOT NULL, mime_type TEXT NOT NULL, byte_size INTEGER NOT NULL, created_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS recovery_points (id TEXT PRIMARY KEY NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, database_snapshot_path TEXT NOT NULL, media_manifest TEXT NOT NULL)",
  ] {
    database
      .execute(statement)
      .await
      .map_err(|error| format!("无法初始化本机数据库：{error}"))?;
  }
  Ok(())
}

async fn open_initialized_database(app: &AppHandle) -> Result<SqliteConnection, String> {
  ensure_app_data_layout(app).map_err(|error| format!("无法初始化本机数据目录：{error}"))?;
  let mut database = open_database(app_data_dir(app)?.join(DATABASE_FILE_NAME)).await?;
  initialize_schema(&mut database).await?;
  Ok(database)
}

fn snapshot_object(data: &Value) -> Result<&Map<String, Value>, String> {
  data.as_object().ok_or_else(|| "本机保存失败：数据包格式无效。".to_string())
}

fn prepare_collection(data: &Map<String, Value>, table: &'static str, key: &str) -> Result<PreparedCollection, String> {
  let rows = data
    .get(key)
    .and_then(Value::as_array)
    .ok_or_else(|| format!("本机保存失败：{key} 数据格式无效。"))?;
  let rows = rows
    .iter()
    .map(|row| {
      let id = row
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .ok_or_else(|| format!("本机保存失败：{key} 中存在缺少编号的记录。"))?;
      let payload = serde_json::to_string(row)
        .map_err(|error| format!("本机保存失败：{key} 无法编码：{error}"))?;
      Ok((id.to_string(), payload))
    })
    .collect::<Result<Vec<_>, String>>()?;
  Ok(PreparedCollection { table, rows })
}

fn prepare_snapshot(data: &Value) -> Result<(Vec<PreparedCollection>, String, String, String), String> {
  let object = snapshot_object(data)?;
  let collections = COLLECTIONS
    .iter()
    .map(|(table, key)| prepare_collection(object, table, key))
    .collect::<Result<Vec<_>, _>>()?;
  let metadata = ["preferences", "currentUser", "quoteLanguage"]
    .iter()
    .map(|key| {
      object
        .get(*key)
        .ok_or_else(|| format!("本机保存失败：缺少必要设置 {key}。"))
        .and_then(|value| serde_json::to_string(value).map_err(|error| format!("本机保存失败：{key} 无法编码：{error}")))
    })
    .collect::<Result<Vec<_>, _>>()?;
  Ok((collections, metadata[0].clone(), metadata[1].clone(), metadata[2].clone()))
}

async fn write_metadata(
  transaction: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
  key: &str,
  payload: &str,
  updated_at: &str,
) -> Result<(), String> {
  sqlx::query("INSERT INTO app_metadata (key, payload, updated_at) VALUES ($1, $2, $3) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at")
    .bind(key)
    .bind(payload)
    .bind(updated_at)
    .execute(&mut **transaction)
    .await
    .map_err(|error| format!("本机保存失败：无法写入设置 {key}：{error}"))?;
  Ok(())
}

async fn save_snapshot(
  database: &mut SqliteConnection,
  data: &Value,
  media: &[MediaCatalogEntry],
  updated_at: &str,
) -> Result<(), String> {
  let (collections, preferences, current_user, quote_language) = prepare_snapshot(data)?;
  let mut transaction = database
    .begin()
    .await
    .map_err(|error| format!("本机保存失败：无法开始数据库事务：{error}"))?;

  for collection in collections {
    sqlx::query(&format!("DELETE FROM {}", collection.table))
      .execute(&mut *transaction)
      .await
      .map_err(|error| format!("本机保存失败：无法更新 {}：{error}", collection.table))?;
    for (id, payload) in collection.rows {
      sqlx::query(&format!("INSERT INTO {} (id, payload, updated_at) VALUES ($1, $2, $3)", collection.table))
        .bind(id)
        .bind(payload)
        .bind(updated_at)
        .execute(&mut *transaction)
        .await
        .map_err(|error| format!("本机保存失败：无法写入 {}：{error}", collection.table))?;
    }
  }

  write_metadata(&mut transaction, "preferences", &preferences, updated_at).await?;
  write_metadata(&mut transaction, "current_user", &current_user, updated_at).await?;
  write_metadata(&mut transaction, "quote_language", &quote_language, updated_at).await?;
  write_metadata(&mut transaction, "data_version", "1", updated_at).await?;

  sqlx::query("DELETE FROM media")
    .execute(&mut *transaction)
    .await
    .map_err(|error| format!("本机保存失败：无法更新图片目录：{error}"))?;
  for item in media {
    sqlx::query("INSERT INTO media (id, content_hash, file_name, mime_type, byte_size, created_at) VALUES ($1, $2, $3, $4, $5, $6)")
      .bind(&item.media_id)
      .bind(&item.media_id)
      .bind(&item.file_name)
      .bind(&item.mime_type)
      .bind(item.byte_size.unwrap_or(0) as i64)
      .bind(updated_at)
      .execute(&mut *transaction)
      .await
      .map_err(|error| format!("本机保存失败：无法登记图片文件：{error}"))?;
  }

  transaction
    .commit()
    .await
    .map_err(|error| format!("本机保存失败：数据库提交未完成：{error}"))
}

async fn read_collection(database: &mut SqliteConnection, table: &str) -> Result<Vec<Value>, String> {
  let rows = sqlx::query(&format!("SELECT payload FROM {table} ORDER BY updated_at DESC"))
    .fetch_all(database)
    .await
    .map_err(|error| format!("无法读取本机数据表 {table}：{error}"))?;
  rows
    .into_iter()
    .map(|row| {
      let payload: String = row.try_get("payload").map_err(|error| format!("无法读取本机数据：{error}"))?;
      serde_json::from_str(&payload).map_err(|error| format!("本机数据格式无效：{error}"))
    })
    .collect()
}

async fn read_metadata(database: &mut SqliteConnection, key: &str) -> Result<Option<Value>, String> {
  let row = sqlx::query("SELECT payload FROM app_metadata WHERE key = $1")
    .bind(key)
    .fetch_optional(database)
    .await
    .map_err(|error| format!("无法读取本机设置 {key}：{error}"))?;
  row
    .map(|row| {
      let payload: String = row.try_get("payload").map_err(|error| format!("无法读取本机设置 {key}：{error}"))?;
      serde_json::from_str(&payload).map_err(|error| format!("本机设置格式无效：{error}"))
    })
    .transpose()
}

#[tauri::command]
async fn initialize_desktop_storage(app: AppHandle) -> Result<DesktopRuntimeInfo, String> {
  ensure_app_data_layout(&app).map_err(|error| format!("无法初始化本机数据目录：{error}"))?;
  Ok(DesktopRuntimeInfo { ready: true })
}

#[tauri::command]
fn get_desktop_install_status() -> DesktopInstallStatus {
  DesktopInstallStatus {
    running_from_dmg: is_running_from_dmg(),
  }
}

#[tauri::command]
async fn save_desktop_data(
  app: AppHandle,
  data: Value,
  media: Vec<MediaCatalogEntry>,
  updated_at: String,
) -> Result<(), String> {
  let mut database = open_initialized_database(&app).await?;
  save_snapshot(&mut database, &data, &media, &updated_at).await
}

#[tauri::command]
async fn load_desktop_data(app: AppHandle) -> Result<Option<Value>, String> {
  let mut database = open_initialized_database(&app).await?;
  if read_metadata(&mut database, "data_version").await?.is_none() {
    return Ok(None);
  }
  let mut output = Map::new();
  for (table, key) in COLLECTIONS {
    output.insert(key.to_string(), Value::Array(read_collection(&mut database, table).await?));
  }
  for (database_key, output_key) in [
    ("preferences", "preferences"),
    ("current_user", "currentUser"),
    ("quote_language", "quoteLanguage"),
  ] {
    output.insert(
      output_key.to_string(),
      read_metadata(&mut database, database_key).await?.ok_or_else(|| format!("本机数据库缺少必要设置 {output_key}。"))?,
    );
  }
  Ok(Some(Value::Object(output)))
}

#[tauri::command]
async fn record_desktop_recovery_point(
  app: AppHandle,
  id: String,
  reason: String,
  created_at: String,
  snapshot_path: String,
  media_manifest: String,
) -> Result<(), String> {
  let mut database = open_initialized_database(&app).await?;
  sqlx::query("INSERT INTO recovery_points (id, reason, created_at, database_snapshot_path, media_manifest) VALUES ($1, $2, $3, $4, $5) ON CONFLICT(id) DO UPDATE SET reason = excluded.reason, created_at = excluded.created_at, database_snapshot_path = excluded.database_snapshot_path, media_manifest = excluded.media_manifest")
    .bind(id)
    .bind(reason)
    .bind(created_at)
    .bind(snapshot_path)
    .bind(media_manifest)
    .execute(&mut database)
    .await
    .map_err(|error| format!("无法登记恢复点：{error}"))?;
  Ok(())
}

#[tauri::command]
async fn remove_desktop_recovery_point_records(app: AppHandle, ids: Vec<String>) -> Result<(), String> {
  if ids.is_empty() {
    return Ok(());
  }
  let mut database = open_initialized_database(&app).await?;
  let mut transaction = database.begin().await.map_err(|error| format!("无法整理恢复点：{error}"))?;
  for id in ids {
    sqlx::query("DELETE FROM recovery_points WHERE id = $1")
      .bind(id)
      .execute(&mut *transaction)
      .await
      .map_err(|error| format!("无法整理恢复点：{error}"))?;
  }
  transaction.commit().await.map_err(|error| format!("无法整理恢复点：{error}"))
}

fn export_directory(app: &AppHandle) -> Result<PathBuf, String> {
  let path = app.path().download_dir().map_err(|e| e.to_string())?.join("外贸报价系统-新版导出");
  fs::create_dir_all(&path).map_err(|e| e.to_string())?;
  Ok(path)
}

#[tauri::command]
fn save_export_file(app: AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
  use std::io::Write;
  if file_name.is_empty() || file_name.contains('/') || file_name.contains('\\') || file_name.starts_with('.') {
    return Err("导出文件名无效".into());
  }
  let directory = export_directory(&app)?;
  let original = PathBuf::from(&file_name);
  let stem = original.file_stem().and_then(|s| s.to_str()).unwrap_or("document");
  let ext = original.extension().and_then(|s| s.to_str()).unwrap_or("");
  if !["pdf", "docx", "xlsx", "zip", "json"].contains(&ext) { return Err("不支持的导出格式".into()); }
  for n in 0..10000 {
    let name = if n == 0 { file_name.clone() } else { format!("{stem}-{n}.{ext}") };
    let path = directory.join(name);
    match fs::OpenOptions::new().write(true).create_new(true).open(&path) {
      Ok(mut file) => { file.write_all(&bytes).map_err(|e| e.to_string())?; file.sync_all().map_err(|e| e.to_string())?; return Ok(path.to_string_lossy().into()); },
      Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
      Err(e) => return Err(format!("导出保存失败：{e}")),
    }
  }
  Err("同名导出过多，请修改单据编号".into())
}

#[tauri::command]
fn open_export_folder(app: AppHandle) -> Result<(), String> {
  let path = export_directory(&app)?;
  #[cfg(target_os = "macos")]
  std::process::Command::new("open").arg(path).spawn().map_err(|e| e.to_string())?;
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .setup(|app| {
      ensure_app_data_layout(app.handle())?;
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      initialize_desktop_storage,
      save_export_file,
      open_export_folder,
      get_desktop_install_status,
      save_desktop_data,
      load_desktop_data,
      record_desktop_recovery_point,
      remove_desktop_recovery_point_records,
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
  use super::*;

  fn snapshot(customer_ids: &[&str]) -> Value {
    json!({
      "customers": customer_ids.iter().map(|id| json!({ "id": id, "company": id })).collect::<Vec<_>>(),
      "products": [],
      "categories": [],
      "quotes": [],
      "profiles": [],
      "profileVersions": [],
      "ruleSets": [],
      "shippingDocuments": [],
      "trash": [],
      "preferences": { "defaultLanguage": "en" },
      "currentUser": { "name": "Tester" },
      "quoteLanguage": "en"
    })
  }

  #[test]
  fn detects_paths_inside_a_macos_dmg_mount() {
    assert!(is_dmg_mount_path(Path::new("/Volumes/外贸报价系统/外贸报价系统.app/Contents/MacOS/foreign-trade-quotation-desktop")));
    assert!(!is_dmg_mount_path(Path::new("/Applications/外贸报价系统.app/Contents/MacOS/foreign-trade-quotation-desktop")));
    assert!(!is_dmg_mount_path(Path::new("relative/外贸报价系统.app")));
  }

  #[test]
  fn failed_snapshot_keeps_the_last_complete_data() {
    tauri::async_runtime::block_on(async {
      let path = std::env::temp_dir().join(format!("hyj-quotation-storage-test-{}.db", std::process::id()));
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
      let mut database = open_database(path.clone()).await.expect("open test database");
      initialize_schema(&mut database).await.expect("initialize schema");
      save_snapshot(&mut database, &snapshot(&["customer-old"]), &[], "2026-09-01T00:00:00.000Z")
        .await
        .expect("write initial snapshot");
      assert!(save_snapshot(&mut database, &snapshot(&["customer-new", "customer-new"]), &[], "2026-09-01T00:01:00.000Z")
        .await
        .is_err());
      let customers = read_collection(&mut database, "customers").await.expect("read preserved snapshot");
      assert_eq!(customers, vec![json!({ "id": "customer-old", "company": "customer-old" })]);
      drop(database);
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
    });
  }

  #[test]
  fn multi_image_snapshot_commits_with_its_media_catalog() {
    tauri::async_runtime::block_on(async {
      let path = std::env::temp_dir().join(format!("hyj-quotation-media-test-{}.db", std::process::id()));
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
      let mut database = open_database(path.clone()).await.expect("open test database");
      initialize_schema(&mut database).await.expect("initialize schema");
      let mut data = snapshot(&["customer-a"]);
      data["quotes"] = Value::Array((0..4).map(|index| json!({
        "id": format!("quote-{index}"),
        "quoteNo": format!("QT-{index}"),
        "lines": (0..19).map(|image| json!({ "id": format!("line-{index}-{image}"), "image": { "mediaId": format!("media-{image}") } })).collect::<Vec<_>>(),
      })).collect());
      let media = (0..19).map(|index| MediaCatalogEntry {
        media_id: format!("media-{index}"),
        file_name: format!("product-{index}.png"),
        mime_type: "image/png".to_string(),
        byte_size: Some(1024),
      }).collect::<Vec<_>>();
      save_snapshot(&mut database, &data, &media, "2026-09-01T00:00:00.000Z")
        .await
        .expect("write multi-image snapshot");
      assert_eq!(read_collection(&mut database, "quotes").await.expect("read quotes").len(), 4);
      let media_count: i64 = sqlx::query_scalar("SELECT count(*) FROM media")
        .fetch_one(&mut database)
        .await
        .expect("read media count");
      assert_eq!(media_count, 19);
      drop(database);
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
    });
  }

  #[test]
  fn m2_versions_and_rule_sets_round_trip_with_the_snapshot() {
    tauri::async_runtime::block_on(async {
      let path = std::env::temp_dir().join(format!("hyj-quotation-m2-storage-test-{}.db", std::process::id()));
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
      let mut database = open_database(path.clone()).await.expect("open test database");
      initialize_schema(&mut database).await.expect("initialize schema");
      let mut data = snapshot(&["customer-a"]);
      data["profileVersions"] = json!([{
        "id": "profile-version-1",
        "profileId": "profile-main",
        "version": 1,
        "snapshot": { "id": "profile-main" },
        "createdAt": "2026-09-01T00:00:00.000Z",
        "createdBy": "Tester"
      }]);
      data["ruleSets"] = json!([{
        "id": "rule-set-1",
        "name": "M2 test rules",
        "version": 1,
        "status": "published",
        "rules": []
      }]);
      save_snapshot(&mut database, &data, &[], "2026-09-01T00:00:00.000Z")
        .await
        .expect("write M2 snapshot");
      assert_eq!(
        read_collection(&mut database, "profile_versions").await.expect("read profile versions"),
        data["profileVersions"].as_array().unwrap().clone(),
      );
      assert_eq!(
        read_collection(&mut database, "rule_sets").await.expect("read rule sets"),
        data["ruleSets"].as_array().unwrap().clone(),
      );
      drop(database);
      let _ = fs::remove_file(&path);
      let _ = fs::remove_file(format!("{}-wal", path.display()));
      let _ = fs::remove_file(format!("{}-shm", path.display()));
    });
  }
}
