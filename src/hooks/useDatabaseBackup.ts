import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import { InvalidPracticeBackupError } from '@/lib/practiceDb';

export interface DbNotice {
  text: string;
  isError?: boolean;
}

export interface UseDatabaseBackupOptions {
  onExportDb?: () => Promise<void>;
  onImportDb?: (raw: string) => Promise<number>;
}

export function useDatabaseBackup({
  onExportDb,
  onImportDb,
}: UseDatabaseBackupOptions) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DbNotice | null>(null);

  const handleExport = useCallback(async () => {
    if (!onExportDb) return;
    setBusy(true);
    try {
      await onExportDb();
      setNotice({ text: 'Base de datos descargada.' });
    } catch {
      setNotice({ text: 'No se pudo descargar la base de datos.', isError: true });
    } finally {
      setBusy(false);
    }
  }, [onExportDb]);

  const handleFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file || !onImportDb) return;

      setBusy(true);
      try {
        const raw = await file.text();
        const inserted = await onImportDb(raw);
        setNotice({
          text:
            inserted === 0
              ? 'Sin sesiones nuevas (ya estaban cargadas).'
              : `Importadas ${inserted} sesión${inserted === 1 ? '' : 'es'} nueva${inserted === 1 ? '' : 's'}.`,
        });
      } catch (error) {
        setNotice({
          text:
            error instanceof InvalidPracticeBackupError
              ? 'Archivo inválido. Usa un respaldo exportado aquí.'
              : 'No se pudo guardar en la base de datos local.',
          isError: true,
        });
      } finally {
        setBusy(false);
      }
    },
    [onImportDb]
  );

  const triggerImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  return {
    fileInputRef,
    busy,
    notice,
    handleExport,
    handleFileChange,
    triggerImport,
  };
}
