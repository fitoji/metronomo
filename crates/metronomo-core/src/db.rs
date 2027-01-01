use chrono::{DateTime, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::Mutex;

pub struct PracticeDb {
    conn: Mutex<Connection>,
}

impl PracticeDb {
    pub fn open(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS practice_sessions (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              user_name TEXT NOT NULL DEFAULT 'Invitado',
              study_topic TEXT NOT NULL DEFAULT '',
              started_at TEXT NOT NULL,
              ended_at TEXT NOT NULL,
              total_seconds INTEGER NOT NULL DEFAULT 0,
              active_seconds INTEGER,
              pomodoros INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS user_settings (
              user_name TEXT NOT NULL DEFAULT 'Invitado',
              setting_key TEXT NOT NULL,
              setting_value TEXT NOT NULL,
              updated_at TEXT NOT NULL DEFAULT (datetime('now')),
              PRIMARY KEY (user_name, setting_key)
            );
            CREATE TABLE IF NOT EXISTS midi_sessions (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              user_name TEXT NOT NULL DEFAULT 'Invitado',
              bpm INTEGER NOT NULL,
              avg_offset_ms INTEGER NOT NULL,
              std_dev_ms INTEGER NOT NULL,
              accuracy_pct INTEGER NOT NULL,
              notes_evaluated INTEGER NOT NULL,
              repertoire_item_id TEXT,
              transport TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            ",
        )
        .map_err(|e| e.to_string())?;

        // Backwards-compatible nullable column migrations for existing databases.
        ensure_nullable_column(&conn, "practice_sessions", "active_seconds", "INTEGER")?;
        ensure_nullable_column(&conn, "midi_sessions", "transport", "TEXT")?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn save_practice_session(
        &self,
        user_name: &str,
        input: SavePracticeSessionInput,
    ) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let study_topic = input.study_topic.unwrap_or_default().trim().to_string();
        let started_iso = epoch_ms_to_iso(input.started_at);
        let ended_iso = epoch_ms_to_iso(input.ended_at);
        let total_seconds = input.total_seconds.round().max(0.0) as i64;
        let active_seconds = input.active_seconds.map(|s| s.round().max(0.0) as i64);
        let pomodoros = input.pomodoros.round().max(0.0) as i64;

        if let Some(id) = input.id {
            conn.execute(
                "UPDATE practice_sessions
                 SET ended_at = ?1, total_seconds = ?2, active_seconds = ?3, pomodoros = ?4, study_topic = ?5
                 WHERE id = ?6 AND user_name = ?7",
                params![
                    ended_iso,
                    total_seconds,
                    active_seconds,
                    pomodoros,
                    study_topic,
                    id,
                    user_name
                ],
            )
            .map_err(|e| e.to_string())?;
            return Ok(id);
        }

        conn.execute(
            "INSERT INTO practice_sessions (user_name, study_topic, started_at, ended_at, total_seconds, active_seconds, pomodoros)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                user_name,
                study_topic,
                started_iso,
                ended_iso,
                total_seconds,
                active_seconds,
                pomodoros
            ],
        )
        .map_err(|e| e.to_string())?;

        Ok(conn.last_insert_rowid())
    }

    pub fn get_practice_summary(&self, user_name: &str) -> Result<PracticeSummary, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let (total_seconds, total_pomodoros): (i64, i64) = conn
            .query_row(
                "SELECT COALESCE(SUM(total_seconds), 0), COALESCE(SUM(pomodoros), 0)
                 FROM practice_sessions
                 WHERE user_name = ?1",
                params![user_name],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .map_err(|e| e.to_string())?;

        Ok(PracticeSummary {
            total_seconds,
            total_pomodoros,
        })
    }

    pub fn list_practice_sessions(
        &self,
        user_name: &str,
        limit: i64,
    ) -> Result<Vec<PracticeSessionRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, user_name, study_topic, started_at, ended_at, total_seconds, active_seconds, pomodoros, created_at
                 FROM practice_sessions
                 WHERE user_name = ?1
                 ORDER BY started_at DESC
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![user_name, limit.max(1)], |row| {
                Ok(PracticeSessionRow {
                    id: row.get(0)?,
                    user_name: row.get(1)?,
                    study_topic: row.get(2)?,
                    started_at: row.get(3)?,
                    ended_at: row.get(4)?,
                    total_seconds: row.get(5)?,
                    active_seconds: row.get(6)?,
                    pomodoros: row.get(7)?,
                    created_at: row.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(rows)
    }

    pub fn save_midi_session(
        &self,
        user_name: &str,
        input: SaveMidiSessionInput,
    ) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let accuracy = input.accuracy_pct.round().clamp(0.0, 100.0) as i64;
        let notes = input.notes_evaluated.round().max(0.0) as i64;

        conn.execute(
            "INSERT INTO midi_sessions (
              user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id, transport
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                user_name,
                input.bpm.round() as i64,
                input.avg_offset_ms.round() as i64,
                input.std_dev_ms.round() as i64,
                accuracy,
                notes,
                input.repertoire_item_id,
                input.transport
            ],
        )
        .map_err(|e| e.to_string())?;

        Ok(conn.last_insert_rowid())
    }

    pub fn list_midi_sessions(
        &self,
        user_name: &str,
        limit: i64,
    ) -> Result<Vec<MidiSessionRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id, transport, created_at
                 FROM midi_sessions
                 WHERE user_name = ?1
                 ORDER BY created_at DESC
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![user_name, limit.max(1)], |row| {
                Ok(MidiSessionRow {
                    id: row.get(0)?,
                    user_name: row.get(1)?,
                    bpm: row.get(2)?,
                    avg_offset_ms: row.get(3)?,
                    std_dev_ms: row.get(4)?,
                    accuracy_pct: row.get(5)?,
                    notes_evaluated: row.get(6)?,
                    repertoire_item_id: row.get(7)?,
                    transport: row.get(8)?,
                    created_at: row.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(rows)
    }

    pub fn list_practice_users(&self) -> Result<Vec<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT DISTINCT user_name FROM practice_sessions ORDER BY user_name ASC")
            .map_err(|e| e.to_string())?;
        let users = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(users)
    }

    pub fn get_user_settings(&self, user_name: &str) -> Result<HashMap<String, Value>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT setting_key, setting_value
                 FROM user_settings
                 WHERE user_name = ?1",
            )
            .map_err(|e| e.to_string())?;

        let mut result = HashMap::new();
        let rows = stmt
            .query_map(params![user_name], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|e| e.to_string())?;

        for row in rows {
            let (key, raw_value) = row.map_err(|e| e.to_string())?;
            let parsed = serde_json::from_str::<Value>(&raw_value).unwrap_or(Value::String(raw_value));
            result.insert(key, parsed);
        }

        Ok(result)
    }

    pub fn set_user_setting(&self, user_name: &str, key: &str, value: Value) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let encoded = serde_json::to_string(&value).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO user_settings (user_name, setting_key, setting_value, updated_at)
             VALUES (?1, ?2, ?3, datetime('now'))
             ON CONFLICT(user_name, setting_key) DO UPDATE SET
               setting_value = excluded.setting_value,
               updated_at = excluded.updated_at",
            params![user_name, key, encoded],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_user_settings(
        &self,
        user_name: &str,
        settings: HashMap<String, Value>,
    ) -> Result<(), String> {
        if settings.is_empty() {
            return Ok(());
        }
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO user_settings (user_name, setting_key, setting_value, updated_at)
                     VALUES (?1, ?2, ?3, datetime('now'))
                     ON CONFLICT(user_name, setting_key) DO UPDATE SET
                       setting_value = excluded.setting_value,
                       updated_at = excluded.updated_at",
                )
                .map_err(|e| e.to_string())?;
            for (key, value) in settings {
                if key.trim().is_empty() {
                    continue;
                }
                let encoded = serde_json::to_string(&value).map_err(|e| e.to_string())?;
                stmt.execute(params![user_name, key, encoded])
                    .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_all_practice_sessions_for_export(
        &self,
        user_name: &str,
    ) -> Result<Vec<PracticeBackupSessionRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT started_at, ended_at, total_seconds, pomodoros, study_topic
                 FROM practice_sessions
                 WHERE user_name = ?1
                 ORDER BY started_at ASC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![user_name], |row| {
                let topic: String = row.get(4)?;
                Ok(PracticeBackupSessionRow {
                    started_at: row.get(0)?,
                    ended_at: row.get(1)?,
                    total_seconds: row.get(2)?,
                    pomodoros: row.get(3)?,
                    study_topic: if topic.trim().is_empty() {
                        None
                    } else {
                        Some(topic)
                    },
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(rows)
    }

    pub fn import_practice_sessions_batch(
        &self,
        user_name: &str,
        sessions: Vec<PracticeBackupSessionRow>,
    ) -> Result<i64, String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut existing_keys = HashSet::new();
        {
            let mut stmt = conn
                .prepare(
                    "SELECT started_at, ended_at, total_seconds, pomodoros
                     FROM practice_sessions
                     WHERE user_name = ?1",
                )
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map(params![user_name], |row| {
                    Ok(format!(
                        "{}|{}|{}|{}",
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, i64>(2)?,
                        row.get::<_, i64>(3)?
                    ))
                })
                .map_err(|e| e.to_string())?;
            for row in rows {
                existing_keys.insert(row.map_err(|e| e.to_string())?);
            }
        }

        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let mut inserted = 0i64;
        {
            let mut insert_stmt = tx
                .prepare(
                    "INSERT INTO practice_sessions (user_name, study_topic, started_at, ended_at, total_seconds, pomodoros)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                )
                .map_err(|e| e.to_string())?;
            for s in sessions {
                let key = format!(
                    "{}|{}|{}|{}",
                    s.started_at, s.ended_at, s.total_seconds, s.pomodoros
                );
                if !existing_keys.insert(key) {
                    continue;
                }
                let topic = s.study_topic.unwrap_or_default().trim().to_string();
                insert_stmt
                    .execute(params![
                        user_name,
                        topic,
                        s.started_at,
                        s.ended_at,
                        s.total_seconds,
                        s.pomodoros
                    ])
                    .map_err(|e| e.to_string())?;
                inserted += 1;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(inserted)
    }
}

fn ensure_nullable_column(
    conn: &Connection,
    table: &str,
    column: &str,
    sql_type: &str,
) -> Result<(), String> {
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|e| e.to_string())?;
    let existing: Vec<String> = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    if !existing.iter().any(|name| name == column) {
        conn.execute(
            &format!("ALTER TABLE {table} ADD COLUMN {column} {sql_type}"),
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavePracticeSessionInput {
    pub id: Option<i64>,
    pub started_at: i64,
    pub ended_at: i64,
    pub total_seconds: f64,
    pub active_seconds: Option<f64>,
    pub pomodoros: f64,
    pub study_topic: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PracticeSessionRow {
    pub id: i64,
    pub user_name: String,
    pub study_topic: String,
    pub started_at: String,
    pub ended_at: String,
    pub total_seconds: i64,
    pub active_seconds: Option<i64>,
    pub pomodoros: i64,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PracticeSummary {
    pub total_seconds: i64,
    pub total_pomodoros: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveMidiSessionInput {
    pub bpm: f64,
    pub avg_offset_ms: f64,
    pub std_dev_ms: f64,
    pub accuracy_pct: f64,
    pub notes_evaluated: f64,
    pub repertoire_item_id: Option<String>,
    pub transport: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct MidiSessionRow {
    pub id: i64,
    pub user_name: String,
    pub bpm: i64,
    pub avg_offset_ms: i64,
    pub std_dev_ms: i64,
    pub accuracy_pct: i64,
    pub notes_evaluated: i64,
    pub repertoire_item_id: Option<String>,
    pub transport: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct PracticeBackupSessionRow {
    pub started_at: String,
    pub ended_at: String,
    pub total_seconds: i64,
    pub pomodoros: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub study_topic: Option<String>,
}

fn epoch_ms_to_iso(ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(ms)
        .unwrap_or_else(Utc::now)
        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
