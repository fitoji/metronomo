import { connect, type Database } from '@tursodatabase/database-wasm/vite';
import type {
  MidiSessionRow,
  PracticeBackupSessionRow,
  PracticeSessionRow,
  PracticeSummary,
  SaveMidiSessionInput,
  SavePracticeSessionInput,
  SqlStorageAdapter,
  UserSettingsRecord,
} from '@/platform/types';

const DB_FILENAME = 'metronomo-practice.db';

let dbPromise: Promise<Database> | null = null;

async function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await connect(DB_FILENAME);
      await db.exec(`
        CREATE TABLE IF NOT EXISTS practice_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_name TEXT NOT NULL DEFAULT 'Invitado',
          study_topic TEXT NOT NULL DEFAULT '',
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          total_seconds INTEGER NOT NULL DEFAULT 0,
          pomodoros INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      const columnsStmt = await db.prepare(`PRAGMA table_info(practice_sessions)`);
      const columns = (await columnsStmt.all()) as Array<{ name?: string }>;
      const hasUserName = columns.some((col) => col.name === 'user_name');
      if (!hasUserName) {
        await db.exec(
          `ALTER TABLE practice_sessions ADD COLUMN user_name TEXT NOT NULL DEFAULT 'Invitado';`
        );
      }
      const hasStudyTopic = columns.some((col) => col.name === 'study_topic');
      if (!hasStudyTopic) {
        await db.exec(
          `ALTER TABLE practice_sessions ADD COLUMN study_topic TEXT NOT NULL DEFAULT '';`
        );
      }
      const hasActiveSeconds = columns.some((col) => col.name === 'active_seconds');
      if (!hasActiveSeconds) {
        await db.exec(
          `ALTER TABLE practice_sessions ADD COLUMN active_seconds INTEGER;`
        );
      }
      await db.exec(`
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
      `);
      const midiColumnsStmt = await db.prepare(`PRAGMA table_info(midi_sessions)`);
      const midiColumns = (await midiColumnsStmt.all()) as Array<{ name?: string }>;
      const hasTransport = midiColumns.some((col) => col.name === 'transport');
      if (!hasTransport) {
        await db.exec(`ALTER TABLE midi_sessions ADD COLUMN transport TEXT;`);
      }
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export function createWebStorageAdapter(): SqlStorageAdapter {
  return {
    async savePracticeSession(
      userName: string,
      input: SavePracticeSessionInput
    ): Promise<number> {
      const db = await getDb();
      const studyTopic = (input.studyTopic ?? '').trim();
      const startedAtIso = new Date(input.startedAt).toISOString();
      const endedAtIso = new Date(input.endedAt).toISOString();
      const totalSeconds = Math.max(0, Math.round(input.totalSeconds));
      const activeSeconds =
        input.activeSeconds == null ? null : Math.max(0, Math.round(input.activeSeconds));
      const pomodoros = Math.max(0, Math.round(input.pomodoros));

      if (input.id != null) {
        const stmt = await db.prepare(
          `UPDATE practice_sessions
           SET ended_at = ?, total_seconds = ?, active_seconds = ?, pomodoros = ?, study_topic = ?
           WHERE id = ? AND user_name = ?`
        );
        await stmt.run(
          endedAtIso,
          totalSeconds,
          activeSeconds,
          pomodoros,
          studyTopic,
          input.id,
          userName
        );
        return input.id;
      }

      const stmt = await db.prepare(
        `INSERT INTO practice_sessions (user_name, study_topic, started_at, ended_at, total_seconds, active_seconds, pomodoros)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const info = await stmt.run(
        userName,
        studyTopic,
        startedAtIso,
        endedAtIso,
        totalSeconds,
        activeSeconds,
        pomodoros
      );
      return Number(info.lastInsertRowid);
    },

    async getPracticeSummary(userName: string): Promise<PracticeSummary> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT
           COALESCE(SUM(total_seconds), 0) AS total_seconds,
           COALESCE(SUM(pomodoros), 0) AS total_pomodoros
         FROM practice_sessions
         WHERE user_name = ?`
      );
      const row = (await stmt.get(userName)) as
        | { total_seconds?: number; total_pomodoros?: number }
        | undefined;

      return {
        totalSeconds: Number(row?.total_seconds ?? 0),
        totalPomodoros: Number(row?.total_pomodoros ?? 0),
      };
    },

    async listPracticeSessions(
      userName: string,
      limit = 20
    ): Promise<PracticeSessionRow[]> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT id, user_name, study_topic, started_at, ended_at, total_seconds, active_seconds, pomodoros, created_at
         FROM practice_sessions
         WHERE user_name = ?
         ORDER BY started_at DESC
         LIMIT ?`
      );
      return (await stmt.all(userName, limit)) as PracticeSessionRow[];
    },

    async saveMidiSession(
      userName: string,
      input: SaveMidiSessionInput
    ): Promise<number> {
      const db = await getDb();
      const stmt = await db.prepare(
        `INSERT INTO midi_sessions (
          user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id, transport
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const info = await stmt.run(
        userName,
        Math.round(input.bpm),
        Math.round(input.avgOffsetMs),
        Math.round(input.stdDevMs),
        Math.max(0, Math.min(100, Math.round(input.accuracyPct))),
        Math.max(0, Math.round(input.notesEvaluated)),
        input.repertoireItemId ?? null,
        input.transport ?? null
      );
      return Number(info.lastInsertRowid);
    },

    async listMidiSessions(userName: string, limit = 30): Promise<MidiSessionRow[]> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT id, user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id, transport, created_at
         FROM midi_sessions
         WHERE user_name = ?
         ORDER BY created_at DESC
         LIMIT ?`
      );
      return (await stmt.all(userName, limit)) as MidiSessionRow[];
    },

    async listDbPracticeUsers(): Promise<string[]> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT DISTINCT user_name FROM practice_sessions ORDER BY user_name ASC`
      );
      const rows = (await stmt.all()) as Array<{ user_name?: string }>;
      return rows
        .map((r) => (typeof r.user_name === 'string' ? r.user_name : ''))
        .filter((name) => name.length > 0);
    },

    async getUserSettings(userName: string): Promise<UserSettingsRecord> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT setting_key, setting_value
         FROM user_settings
         WHERE user_name = ?`
      );
      const rows = (await stmt.all(userName)) as Array<{
        setting_key?: string;
        setting_value?: string;
      }>;
      const result: UserSettingsRecord = {};
      for (const row of rows) {
        if (typeof row.setting_key !== 'string' || typeof row.setting_value !== 'string') {
          continue;
        }
        try {
          result[row.setting_key] = JSON.parse(row.setting_value) as unknown;
        } catch {
          result[row.setting_key] = row.setting_value;
        }
      }
      return result;
    },

    async setUserSetting(
      userName: string,
      key: string,
      value: unknown
    ): Promise<void> {
      const db = await getDb();
      const stmt = await db.prepare(
        `INSERT INTO user_settings (user_name, setting_key, setting_value, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(user_name, setting_key) DO UPDATE SET
           setting_value = excluded.setting_value,
           updated_at = excluded.updated_at`
      );
      await stmt.run(userName, key, JSON.stringify(value));
    },

    async setUserSettings(
      userName: string,
      settings: UserSettingsRecord
    ): Promise<void> {
      const entries = Object.entries(settings).filter(
        ([key, value]) => key.trim().length > 0 && value !== undefined
      );
      if (entries.length === 0) return;
      const db = await getDb();
      const runBatch = db.transactionAsync(async (tx) => {
        const stmt = await tx.prepare(
          `INSERT INTO user_settings (user_name, setting_key, setting_value, updated_at)
           VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(user_name, setting_key) DO UPDATE SET
             setting_value = excluded.setting_value,
             updated_at = excluded.updated_at`
        );
        for (const [key, value] of entries) {
          await stmt.run(userName, key, JSON.stringify(value));
        }
      });
      await runBatch();
    },

    async listAllPracticeSessionsForExport(
      userName: string
    ): Promise<PracticeBackupSessionRow[]> {
      const db = await getDb();
      const stmt = await db.prepare(
        `SELECT started_at, ended_at, total_seconds, pomodoros, study_topic
         FROM practice_sessions
         WHERE user_name = ?
         ORDER BY started_at ASC`
      );
      return (await stmt.all(userName)) as PracticeBackupSessionRow[];
    },

    async importPracticeSessionsBatch(
      userName: string,
      sessions: PracticeBackupSessionRow[]
    ): Promise<number> {
      const db = await getDb();
      const existingStmt = await db.prepare(
        `SELECT started_at, ended_at, total_seconds, pomodoros
         FROM practice_sessions
         WHERE user_name = ?`
      );
      const existingRows = (await existingStmt.all(userName)) as PracticeBackupSessionRow[];
      const existingKeys = new Set(
        existingRows.map(
          (r) => `${r.started_at}|${r.ended_at}|${r.total_seconds}|${r.pomodoros}`
        )
      );

      let inserted = 0;
      const runImport = db.transactionAsync(async (tx) => {
        const insertStmt = await tx.prepare(
          `INSERT INTO practice_sessions (user_name, study_topic, started_at, ended_at, total_seconds, pomodoros)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        for (const s of sessions) {
          const key = `${s.started_at}|${s.ended_at}|${s.total_seconds}|${s.pomodoros}`;
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);
          await insertStmt.run(
            userName,
            (s.study_topic ?? '').trim(),
            s.started_at,
            s.ended_at,
            s.total_seconds,
            s.pomodoros
          );
          inserted += 1;
        }
      });
      await runImport();
      return inserted;
    },
  };
}
