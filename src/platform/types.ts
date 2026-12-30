import type { GapPattern } from '@/lib/beatPatterns';
import type { BeatAccent, MetronomeSound } from '@/lib/metronomeAudio';
import type { TimeSignature } from '@/lib/tempo';

export type Unsubscribe = () => void;

export interface PracticeSessionRow {
  id: number;
  user_name?: string;
  study_topic?: string;
  started_at: string;
  ended_at: string;
  total_seconds: number;
  active_seconds?: number | null;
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
  activeSeconds?: number | null;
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
  transport?: 'usb' | 'ble-5ms' | 'web' | null;
  created_at: string;
}

export interface SaveMidiSessionInput {
  bpm: number;
  avgOffsetMs: number;
  stdDevMs: number;
  accuracyPct: number;
  notesEvaluated: number;
  repertoireItemId?: string | null;
  transport?: 'usb' | 'ble-5ms' | 'web' | null;
}

export type UserSettingsRecord = Record<string, unknown>;

export interface PracticeBackupSessionRow {
  started_at: string;
  ended_at: string;
  total_seconds: number;
  pomodoros: number;
  study_topic?: string;
}

export interface SqlStorageAdapter {
  savePracticeSession(userName: string, input: SavePracticeSessionInput): Promise<number>;
  getPracticeSummary(userName: string): Promise<PracticeSummary>;
  listPracticeSessions(userName: string, limit: number): Promise<PracticeSessionRow[]>;
  saveMidiSession(userName: string, input: SaveMidiSessionInput): Promise<number>;
  listMidiSessions(userName: string, limit: number): Promise<MidiSessionRow[]>;
  listDbPracticeUsers(): Promise<string[]>;
  getUserSettings(userName: string): Promise<UserSettingsRecord>;
  setUserSetting(userName: string, key: string, value: unknown): Promise<void>;
  setUserSettings(userName: string, settings: UserSettingsRecord): Promise<void>;
  listAllPracticeSessionsForExport(userName: string): Promise<PracticeBackupSessionRow[]>;
  importPracticeSessionsBatch(
    userName: string,
    sessions: PracticeBackupSessionRow[]
  ): Promise<number>;
}

export interface FileExportAdapter {
  saveJsonFile(defaultFilename: string, jsonContent: string): Promise<boolean>;
}

export type MidiPortState = 'connected' | 'disconnected';

export interface MidiPortDescriptor {
  id: string;
  name: string;
  manufacturer: string;
  state: MidiPortState;
}

export interface MidiPortsSnapshot {
  inputs: MidiPortDescriptor[];
  outputs: MidiPortDescriptor[];
}

export interface MidiConnectOptions {
  sysex?: boolean;
}

export interface MidiNotePingOptions {
  note: number;
  velocity: number;
  durationMs: number;
  channel1Based: number;
}

export interface MidiRawMessageEvent {
  data: Uint8Array | number[];
  perfTimestampMs: number;
}

export interface MidiAdapter {
  isSupported(): boolean;
  supportsSysEx(): boolean;
  connect(options?: MidiConnectOptions): Promise<MidiPortsSnapshot>;
  disconnect(): void | Promise<void>;
  selectInput(id: string | null): void | Promise<void>;
  selectOutput(id: string | null): void | Promise<void>;
  sendFrames(frames: number[][]): boolean;
  sendNotePing(options: MidiNotePingOptions): boolean;
  onPortsChange(listener: (snapshot: MidiPortsSnapshot) => void): Unsubscribe;
  onMessage(listener: (event: MidiRawMessageEvent) => void): Unsubscribe;
}

export interface AudioSoundConfig {
  sound: MetronomeSound;
  volume: number;
  accents: BeatAccent[];
  gapPattern: GapPattern;
  muted: boolean;
}

export interface AudioTickEvent {
  beat: number;
  bar: number;
  leadMs: number;
  targetTimeMs: number;
  outputLatencyMs: number;
  isSubdivision: boolean;
}

export interface CalibrationPingOptions {
  frequency: number;
  peak: number;
  durationSeconds: number;
  waveform: 'sine' | 'triangle';
  delayMs: number;
}

export interface AudioEngineAdapter {
  prepare(): Promise<void>;
  start(bpm: number, timeSignature: TimeSignature): void;
  stop(): void;
  setBpm(bpm: number): void;
  setTimeSignature(timeSignature: TimeSignature): void;
  updateSoundConfig(config: AudioSoundConfig): void;
  clearScheduled(): void;
  playChime(enabled: boolean): void;
  scheduleCalibrationPing(options: CalibrationPingOptions): void;
  getOutputLatencyMs(): number;
  getBaseLatencyMs(): number;
  dispose(): void;
  onTick(listener: (event: AudioTickEvent) => void): Unsubscribe;
  onStateChange(listener: (isPlaying: boolean) => void): Unsubscribe;
}
