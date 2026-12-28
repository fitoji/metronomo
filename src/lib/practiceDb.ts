import { connect, type Database } from '@tursodatabase/database-wasm/vite';
import {
  parseRepertoireLists,
  readActiveRepertoireListId,
  readDailyGoalMinutes,
  readRepertoireLists,
  writeActiveRepertoireListId,
  writeDailyGoalMinutes,
  writeRepertoireLists,
  type RepertoireList,
} from '@/lib/repertoire';

const DB_FILENAME = 'metronomo-practice.db';
export const DEFAULT_PRACTICE_USER = 'Invitado';
const ACTIVE_USER_STORAGE_KEY = 'metronomo:active-user';
const USERS_LIST_STORAGE_KEY = 'metronomo:users';

export function normalizePracticeUser(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned : DEFAULT_PRACTICE_USER;
}

export function getStoredPracticeUsers(): string[] {
  const base = [DEFAULT_PRACTICE_USER];
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(USERS_LIST_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').map(normalizePracticeUser)
      : [];
    const active = getActivePracticeUser();
    return Array.from(new Set([...base, active, ...list]));
  } catch {
    return base;
  }
}

export function getActivePracticeUser(): string {
  if (typeof window === 'undefined') return DEFAULT_PRACTICE_USER;
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    return raw ? normalizePracticeUser(raw) : DEFAULT_PRACTICE_USER;
  } catch {
    return DEFAULT_PRACTICE_USER;
  }
}

export function setActivePracticeUser(name: string): string {
  const normalized = normalizePracticeUser(name);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, normalized);
      const nextUsers = Array.from(new Set([...getStoredPracticeUsers(), normalized]));
      window.localStorage.setItem(USERS_LIST_STORAGE_KEY, JSON.stringify(nextUsers));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  return normalized;
}

export interface PracticeSessionRow {
  id: number;
  user_name?: string;
  study_topic?: string;
  started_at: string;
  ended_at: string;
  total_seconds: number;
  pomodoros: number;
  created_at: string;
}

export interface PracticeSummary {
  totalSeconds: number;
  totalPomodoros: number;
}

export interface SavePracticeSessionInput {
  id?: number | null;
  startedAt: number;
  endedAt: number;
  totalSeconds: number;
  pomodoros: number;
  studyTopic?: string;
}

export interface MidiSessionRow {
  id: number;
  user_name: string;
  bpm: number;
  avg_offset_ms: number;
  std_dev_ms: number;
  accuracy_pct: number;
  notes_evaluated: number;
  repertoire_item_id: string | null;
  created_at: string;
}

export interface SaveMidiSessionInput {
  bpm: number;
  avgOffsetMs: number;
  stdDevMs: number;
  accuracyPct: number;
  notesEvaluated: number;
  repertoireItemId?: string | null;
}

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
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export async function savePracticeSession(
  input: SavePracticeSessionInput
): Promise<number> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const studyTopic = (input.studyTopic ?? '').trim();
  const startedAtIso = new Date(input.startedAt).toISOString();
  const endedAtIso = new Date(input.endedAt).toISOString();
  const totalSeconds = Math.max(0, Math.round(input.totalSeconds));
  const pomodoros = Math.max(0, Math.round(input.pomodoros));

  if (input.id != null) {
    const stmt = await db.prepare(
      `UPDATE practice_sessions
       SET ended_at = ?, total_seconds = ?, pomodoros = ?, study_topic = ?
       WHERE id = ? AND user_name = ?`
    );
    await stmt.run(endedAtIso, totalSeconds, pomodoros, studyTopic, input.id, userName);
    return input.id;
  }

  const stmt = await db.prepare(
    `INSERT INTO practice_sessions (user_name, study_topic, started_at, ended_at, total_seconds, pomodoros)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const info = await stmt.run(userName, studyTopic, startedAtIso, endedAtIso, totalSeconds, pomodoros);

  return Number(info.lastInsertRowid);
}

export async function getPracticeSummary(): Promise<PracticeSummary> {
  const db = await getDb();
  const userName = getActivePracticeUser();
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
}

export async function listPracticeSessions(
  limit = 20
): Promise<PracticeSessionRow[]> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const stmt = await db.prepare(
    `SELECT id, user_name, study_topic, started_at, ended_at, total_seconds, pomodoros, created_at
     FROM practice_sessions
     WHERE user_name = ?
     ORDER BY started_at DESC
     LIMIT ?`
  );
  const rows = (await stmt.all(userName, limit)) as PracticeSessionRow[];

  return rows;
}

export async function saveMidiSession(input: SaveMidiSessionInput): Promise<number> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const stmt = await db.prepare(
    `INSERT INTO midi_sessions (
      user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const info = await stmt.run(
    userName,
    Math.round(input.bpm),
    Math.round(input.avgOffsetMs),
    Math.round(input.stdDevMs),
    Math.max(0, Math.min(100, Math.round(input.accuracyPct))),
    Math.max(0, Math.round(input.notesEvaluated)),
    input.repertoireItemId ?? null
  );
  return Number(info.lastInsertRowid);
}

export async function listMidiSessions(limit = 30): Promise<MidiSessionRow[]> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const stmt = await db.prepare(
    `SELECT id, user_name, bpm, avg_offset_ms, std_dev_ms, accuracy_pct, notes_evaluated, repertoire_item_id, created_at
     FROM midi_sessions
     WHERE user_name = ?
     ORDER BY created_at DESC
     LIMIT ?`
  );
  return (await stmt.all(userName, limit)) as MidiSessionRow[];
}

export async function listPracticeUsers(): Promise<string[]> {
  const stored = getStoredPracticeUsers();
  try {
    const db = await getDb();
    const stmt = await db.prepare(
      `SELECT DISTINCT user_name FROM practice_sessions ORDER BY user_name ASC`
    );
    const rows = (await stmt.all()) as Array<{ user_name?: string }>;
    const fromDb = rows
      .map((r) => (typeof r.user_name === 'string' ? normalizePracticeUser(r.user_name) : null))
      .filter((name): name is string => Boolean(name));
    return Array.from(new Set([...stored, ...fromDb]));
  } catch {
    return stored;
  }
}

export type UserSettingsRecord = Record<string, unknown>;

export async function getUserSettings(): Promise<UserSettingsRecord> {
  const db = await getDb();
  const userName = getActivePracticeUser();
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
    if (typeof row.setting_key !== 'string' || typeof row.setting_value !== 'string') continue;
    try {
      result[row.setting_key] = JSON.parse(row.setting_value) as unknown;
    } catch {
      result[row.setting_key] = row.setting_value;
    }
  }
  return result;
}

export async function setUserSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const stmt = await db.prepare(
    `INSERT INTO user_settings (user_name, setting_key, setting_value, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(user_name, setting_key) DO UPDATE SET
       setting_value = excluded.setting_value,
       updated_at = excluded.updated_at`
  );
  await stmt.run(userName, key, JSON.stringify(value));
}

export async function setUserSettings(settings: UserSettingsRecord): Promise<void> {
  const entries = Object.entries(settings).filter(
    ([key, value]) => key.trim().length > 0 && value !== undefined
  );
  if (entries.length === 0) return;
  const db = await getDb();
  const userName = getActivePracticeUser();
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
}

export interface PracticeBackupPayload {
  v: 1;
  user?: string;
  exportedAt: string;
  dailyGoalMinutes?: number;
  activeRepertoireListId?: string;
  repertoireLists?: RepertoireList[];
  settings?: UserSettingsRecord;
  sessions: Array<{
    started_at: string;
    ended_at: string;
    total_seconds: number;
    pomodoros: number;
    study_topic?: string;
  }>;
}

export interface PracticeBackupExtras {
  dailyGoalMinutes?: number;
  activeRepertoireListId?: string;
  repertoireLists?: RepertoireList[];
  settings?: UserSettingsRecord;
}

export function parsePracticeBackupExtras(raw: string): PracticeBackupExtras {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return {};
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1) return {};

    const extras: PracticeBackupExtras = {};
    if (
      typeof record.dailyGoalMinutes === 'number' &&
      Number.isFinite(record.dailyGoalMinutes) &&
      record.dailyGoalMinutes >= 5 &&
      record.dailyGoalMinutes <= 480
    ) {
      extras.dailyGoalMinutes = Math.round(record.dailyGoalMinutes);
    }
    if (typeof record.activeRepertoireListId === 'string' && record.activeRepertoireListId.trim()) {
      extras.activeRepertoireListId = record.activeRepertoireListId;
    }
    const lists = parseRepertoireLists(record.repertoireLists);
    if (lists) {
      extras.repertoireLists = lists;
    }
    if (
      typeof record.settings === 'object' &&
      record.settings !== null &&
      !Array.isArray(record.settings)
    ) {
      extras.settings = record.settings as UserSettingsRecord;
    }
    return extras;
  } catch {
    return {};
  }
}

export function mergeRepertoireLists(
  existing: RepertoireList[],
  incoming: RepertoireList[]
): RepertoireList[] {
  const result = existing.map((list) => ({
    ...list,
    items: [...list.items],
  }));

  for (const incList of incoming) {
    const target = result.find((l) => l.id === incList.id);
    if (!target) {
      result.push({ ...incList, items: [...incList.items] });
      continue;
    }
    const existingItemIds = new Set(target.items.map((item) => item.id));
    for (const item of incList.items) {
      if (!existingItemIds.has(item.id)) {
        existingItemIds.add(item.id);
        target.items.push(item);
      }
    }
  }

  return result;
}

export function parsePracticeBackup(raw: string): PracticeBackupPayload['sessions'] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1 || !Array.isArray(record.sessions)) return null;

    const valid: PracticeBackupPayload['sessions'] = [];
    for (const item of record.sessions) {
      if (typeof item !== 'object' || item === null) continue;
      const row = item as Record<string, unknown>;
      if (
        typeof row.started_at !== 'string' ||
        typeof row.ended_at !== 'string' ||
        typeof row.total_seconds !== 'number' ||
        !Number.isFinite(row.total_seconds) ||
        typeof row.pomodoros !== 'number' ||
        !Number.isFinite(row.pomodoros)
      ) {
        continue;
      }
      if (Number.isNaN(Date.parse(row.started_at)) || Number.isNaN(Date.parse(row.ended_at))) {
        continue;
      }
      valid.push({
        started_at: row.started_at,
        ended_at: row.ended_at,
        total_seconds: Math.max(0, Math.round(row.total_seconds)),
        pomodoros: Math.max(0, Math.round(row.pomodoros)),
        ...(typeof row.study_topic === 'string' && row.study_topic.trim()
          ? { study_topic: row.study_topic.trim() }
          : {}),
      });
    }
    return valid;
  } catch {
    return null;
  }
}

export async function exportPracticeData(): Promise<PracticeBackupPayload> {
  const db = await getDb();
  const userName = getActivePracticeUser();
  const stmt = await db.prepare(
    `SELECT started_at, ended_at, total_seconds, pomodoros, study_topic
     FROM practice_sessions
     WHERE user_name = ?
     ORDER BY started_at ASC`
  );
  const rows = (await stmt.all(userName)) as PracticeBackupPayload['sessions'];
  const repertoireLists = readRepertoireLists(userName);
  const activeRepertoireListId = readActiveRepertoireListId(userName, repertoireLists);
  const dailyGoalMinutes = readDailyGoalMinutes(userName);
  const settings = await getUserSettings();

  return {
    v: 1,
    user: userName,
    exportedAt: new Date().toISOString(),
    dailyGoalMinutes,
    activeRepertoireListId,
    repertoireLists,
    settings,
    sessions: rows,
  };
}

export class InvalidPracticeBackupError extends Error {
  constructor(message = 'Archivo de base de datos inválido') {
    super(message);
    this.name = 'InvalidPracticeBackupError';
  }
}

export async function importPracticeData(raw: string): Promise<number> {
  const sessions = parsePracticeBackup(raw);
  if (!sessions) {
    throw new InvalidPracticeBackupError();
  }

  const db = await getDb();
  const userName = getActivePracticeUser();
  const existingStmt = await db.prepare(
    `SELECT started_at, ended_at, total_seconds, pomodoros
     FROM practice_sessions
     WHERE user_name = ?`
  );
  const existingRows = (await existingStmt.all(userName)) as PracticeBackupPayload['sessions'];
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

  const extras = parsePracticeBackupExtras(raw);
  if (extras.dailyGoalMinutes !== undefined) {
    writeDailyGoalMinutes(userName, extras.dailyGoalMinutes);
  }
  if (extras.repertoireLists) {
    const merged = mergeRepertoireLists(readRepertoireLists(userName), extras.repertoireLists);
    writeRepertoireLists(userName, merged);
    if (
      extras.activeRepertoireListId &&
      merged.some((l) => l.id === extras.activeRepertoireListId)
    ) {
      writeActiveRepertoireListId(userName, extras.activeRepertoireListId);
    }
  }

  if (extras.settings) {
    await setUserSettings(extras.settings);
  }

  return inserted;
}
