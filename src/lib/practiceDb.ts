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
import { getStorageAdapter } from '@/platform';
import type {
  MidiSessionRow,
  PracticeBackupSessionRow,
  PracticeSessionRow,
  PracticeSummary,
  SaveMidiSessionInput,
  SavePracticeSessionInput,
  UserSettingsRecord,
} from '@/platform/types';

export type {
  MidiSessionRow,
  PracticeSessionRow,
  PracticeSummary,
  SaveMidiSessionInput,
  SavePracticeSessionInput,
  UserSettingsRecord,
};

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

export async function savePracticeSession(
  input: SavePracticeSessionInput
): Promise<number> {
  const storage = await getStorageAdapter();
  return storage.savePracticeSession(getActivePracticeUser(), input);
}

export async function getPracticeSummary(): Promise<PracticeSummary> {
  const storage = await getStorageAdapter();
  return storage.getPracticeSummary(getActivePracticeUser());
}

export async function listPracticeSessions(limit = 20): Promise<PracticeSessionRow[]> {
  const storage = await getStorageAdapter();
  return storage.listPracticeSessions(getActivePracticeUser(), limit);
}

export async function saveMidiSession(input: SaveMidiSessionInput): Promise<number> {
  const storage = await getStorageAdapter();
  return storage.saveMidiSession(getActivePracticeUser(), input);
}

export async function listMidiSessions(limit = 30): Promise<MidiSessionRow[]> {
  const storage = await getStorageAdapter();
  return storage.listMidiSessions(getActivePracticeUser(), limit);
}

export async function listPracticeUsers(): Promise<string[]> {
  const stored = getStoredPracticeUsers();
  try {
    const storage = await getStorageAdapter();
    const rawUsers = await storage.listDbPracticeUsers();
    const fromDb = rawUsers.map(normalizePracticeUser);
    return Array.from(new Set([...stored, ...fromDb]));
  } catch {
    return stored;
  }
}

export async function getUserSettings(): Promise<UserSettingsRecord> {
  const storage = await getStorageAdapter();
  return storage.getUserSettings(getActivePracticeUser());
}

export async function setUserSetting(key: string, value: unknown): Promise<void> {
  const storage = await getStorageAdapter();
  return storage.setUserSetting(getActivePracticeUser(), key, value);
}

export async function setUserSettings(settings: UserSettingsRecord): Promise<void> {
  const storage = await getStorageAdapter();
  return storage.setUserSettings(getActivePracticeUser(), settings);
}

export interface PracticeBackupPayload {
  v: 1;
  user?: string;
  exportedAt: string;
  dailyGoalMinutes?: number;
  activeRepertoireListId?: string;
  repertoireLists?: RepertoireList[];
  settings?: UserSettingsRecord;
  sessions: PracticeBackupSessionRow[];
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

export function parsePracticeBackup(raw: string): PracticeBackupSessionRow[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1 || !Array.isArray(record.sessions)) return null;

    const valid: PracticeBackupSessionRow[] = [];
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
  const storage = await getStorageAdapter();
  const userName = getActivePracticeUser();
  const rows = await storage.listAllPracticeSessionsForExport(userName);
  const repertoireLists = readRepertoireLists(userName);
  const activeRepertoireListId = readActiveRepertoireListId(userName, repertoireLists);
  const dailyGoalMinutes = readDailyGoalMinutes(userName);
  const settings = await storage.getUserSettings(userName);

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

  const storage = await getStorageAdapter();
  const userName = getActivePracticeUser();
  const inserted = await storage.importPracticeSessionsBatch(userName, sessions);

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
    await storage.setUserSettings(userName, extras.settings);
  }

  return inserted;
}
