import { tauriInvoke } from '@/platform/tauri/ipc';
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

export function createTauriStorageAdapter(): SqlStorageAdapter {
  return {
    savePracticeSession(
      userName: string,
      input: SavePracticeSessionInput
    ): Promise<number> {
      return tauriInvoke<number>('db_save_practice_session', {
        userName,
        input,
      });
    },

    getPracticeSummary(userName: string): Promise<PracticeSummary> {
      return tauriInvoke<PracticeSummary>('db_get_practice_summary', {
        userName,
      });
    },

    listPracticeSessions(
      userName: string,
      limit = 20
    ): Promise<PracticeSessionRow[]> {
      return tauriInvoke<PracticeSessionRow[]>('db_list_practice_sessions', {
        userName,
        limit,
      });
    },

    saveMidiSession(
      userName: string,
      input: SaveMidiSessionInput
    ): Promise<number> {
      return tauriInvoke<number>('db_save_midi_session', {
        userName,
        input,
      });
    },

    listMidiSessions(userName: string, limit = 30): Promise<MidiSessionRow[]> {
      return tauriInvoke<MidiSessionRow[]>('db_list_midi_sessions', {
        userName,
        limit,
      });
    },

    listDbPracticeUsers(): Promise<string[]> {
      return tauriInvoke<string[]>('db_list_practice_users');
    },

    getUserSettings(userName: string): Promise<UserSettingsRecord> {
      return tauriInvoke<UserSettingsRecord>('db_get_user_settings', {
        userName,
      });
    },

    setUserSetting(
      userName: string,
      key: string,
      value: unknown
    ): Promise<void> {
      return tauriInvoke<void>('db_set_user_setting', {
        userName,
        key,
        value,
      });
    },

    setUserSettings(
      userName: string,
      settings: UserSettingsRecord
    ): Promise<void> {
      return tauriInvoke<void>('db_set_user_settings', {
        userName,
        settings,
      });
    },

    listAllPracticeSessionsForExport(
      userName: string
    ): Promise<PracticeBackupSessionRow[]> {
      return tauriInvoke<PracticeBackupSessionRow[]>(
        'db_list_all_practice_sessions_for_export',
        { userName }
      );
    },

    importPracticeSessionsBatch(
      userName: string,
      sessions: PracticeBackupSessionRow[]
    ): Promise<number> {
      return tauriInvoke<number>('db_import_practice_sessions_batch', {
        userName,
        sessions,
      });
    },
  };
}
