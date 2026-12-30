import type { FileExportAdapter } from '@/platform/types';

export function createWebFileExportAdapter(): FileExportAdapter {
  return {
    async saveJsonFile(defaultFilename: string, jsonContent: string): Promise<boolean> {
      const blob = new Blob([jsonContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = defaultFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return true;
    },
  };
}
