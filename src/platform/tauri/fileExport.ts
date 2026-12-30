import { tauriInvoke } from '@/platform/tauri/ipc';
import type { FileExportAdapter } from '@/platform/types';

export function createTauriFileExportAdapter(): FileExportAdapter {
  return {
    saveJsonFile(defaultFilename: string, jsonContent: string): Promise<boolean> {
      return tauriInvoke<boolean>('save_json_file', {
        defaultFilename,
        jsonContent,
      });
    },
  };
}
