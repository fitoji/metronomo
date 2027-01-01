# Plan de preparación y migración a Rust (Tauri v2) + React

> Objetivo: desacoplar la app de las APIs exclusivas del navegador mediante contratos **Ports & Adapters** para incorporar un backend en **Rust (Tauri v2)** de forma incremental, sin reescribir la interfaz React ni romper la PWA actual en Cloudflare.

## Principios

1. **Mantener una sola UI React:** `src/components/`, `src/lib/` puro (`staffNotation.ts`, `chords.ts`, `pianoViewport.ts`, `rhythmTimeline.ts`, `rhythmEval.ts`, `midiCalibration.ts`, `layout.ts`, `visualEffects.ts`, `tempo.ts`, `beatPatterns.ts`, `repertoire.ts`, `practiceStats.ts`) y los estilos siguen en TypeScript/React.
2. **Solo mover a Rust lo que gana siendo nativo:**
   - **Persistencia SQL:** SQLite real en disco (`rusqlite` o Turso nativo) en lugar de `@tursodatabase/database-wasm`.
   - **MIDI / SysEx:** acceso nativo con `midir` (CoreMIDI, WinMM, ALSA) sin permisos del navegador y con soporte SysEx real para el Roland FP-30X.
   - **Audio / reloj de metrónomo:** hilo de audio de tiempo real (`cpal`) en lugar de `AudioContext` + Web Worker.
   - **Integración de escritorio puntual:** diálogo nativo para exportar backups JSON y permisos/wakeup del sistema.
3. **Frontera serializable y dominio de tiempo único:**
   - Los contratos de `src/platform/` solo intercambian JSON/primitivos y `number[]` para tramas MIDI. Nada de `AudioContext`, `MIDIPort` ni objetos del DOM.
   - **Regla de reloj (crítica):** `useMidiRhythmEval` y `RhythmTimeline` comparan beats y notas MIDI en la escala `performance.now()` del frontend. Cualquier evento proveniente de Rust (`midir` o `cpal`) debe convertirse a esa misma escala monotónica (o calcular su delta en un reloj monotónico común de Rust antes de cruzar IPC) para no introducir jitter del bridge WebView ni mezclar bases de tiempo distintas.
4. **Aislamiento de bundle (sin WASM ni Service Worker en Tauri):**
   - Cargar el adaptador Web de Turso WASM mediante `import()` dinámico para que el build de Tauri no empaquete el `.wasm` ni requiera cabeceras COOP/COEP para SQLite.
   - Desactivar el registro del Service Worker (`VitePWA` / `usePwa`) cuando `isTauriRuntime()` sea `true`, evitando cachés obsoletas dentro del WebView nativo.
5. **Migración por fases sin regresiones:** cada fase deja en verde `pnpm typecheck`, `pnpm test` y `pnpm build` (y `pnpm deploy` en Cloudflare).

---

## Arquitectura objetivo

```text
src/platform/
  types.ts              # Contratos: SqlStorageAdapter, MidiAdapter, AudioEngineAdapter, FileExportAdapter
  clock.ts              # Conversión/sincronización monotónica de timestamps (Web vs Rust)
  index.ts              # Selector de runtime (isTauriRuntime + carga lazy de adaptadores)
  web/
    storageAdapter.ts   # Turso WASM (@tursodatabase/database-wasm)
    midiAdapter.ts      # Web MIDI API (navigator.requestMIDIAccess)
    audioAdapter.ts     # AudioContext + metronome.worker + tonos de calibración
    fileExport.ts       # Descarga vía Blob + <a download>
  tauri/                # (Se añade en Fase 4+)
    storageAdapter.ts   # invoke() -> Rust (SQLite nativo)
    midiAdapter.ts      # invoke() / Channel -> Rust (midir)
    audioAdapter.ts     # invoke() / Channel -> Rust (cpal)
    fileExport.ts       # Diálogo nativo de guardado (@tauri-apps/plugin-dialog / comando Rust)
src-tauri/              # (Se añade en Fase 4)
  Cargo.toml
  src/
    main.rs
    clock.rs            # Instant monotónico compartido entre audio.rs y midi.rs
    db.rs
    midi.rs
    audio.rs
```

---

## Auditoría completa de acoplamientos al navegador

| Frontera | Archivos actuales | Hallazgos clave a respetar en la migración |
| --- | --- | --- |
| **Storage SQL + Usuarios + Backups** | `src/lib/practiceDb.ts` (572 líneas), `src/lib/repertoire.ts`, `src/App.tsx` (`handleExportDb`) | 1) `getActivePracticeUser`, `setActivePracticeUser` y `getStoredPracticeUsers` son **síncronas** (se usan en inicializadores `useState` de `App.tsx` y `useRepertoire.ts`): deben quedarse síncronas sobre `localStorage`, fuera del adaptador SQL `async`.<br>2) `exportPracticeData` / `importPracticeData` combinan tablas SQLite con `repertoireLists` y `dailyGoalMinutes` de `localStorage`: la orquestación y validación (`parsePracticeBackup`, `mergeRepertoireLists`) debe quedarse en TypeScript llamando al `SqlStorageAdapter`, no reescribirse en Rust.<br>3) `handleExportDb` en `App.tsx` usa `<a download>` con `Blob`, que en `WKWebView` (macOS Tauri) no abre diálogo de guardado: requiere `FileExportAdapter`. |
| **MIDI** | `src/hooks/useMidiInput.ts` | Único caller: `App.tsx` (4 componentes solo importan `UseMidiInputResult`). Hoy pide `requestMIDIAccess({ sysex: false })` y programa el `NoteOff` de `sendNotePing` con `window.setTimeout`. El contrato debe soportar `sysex?: boolean`, `sendFrames(frames: number[][])` y `sendNotePing` delegable al backend nativo. |
| **Audio / Reloj + Calibración** | `src/hooks/useMetronomeEngine.ts`, `src/hooks/useMetronome.ts`, `src/lib/metronomeAudio.ts`, `src/worker/metronome.worker.ts`, **`src/hooks/useMidiLatencyCalibration.ts`** | **Punto crítico:** `useMidiLatencyCalibration.ts` (823 líneas) también instancia su propio `AudioContext` (para pings de calibración acústica y por tecla, leyendo `outputLatency`/`baseLatency`) y usa `navigator.mediaDevices.getUserMedia`. Si `cpal` reemplaza el audio del metrónomo pero la calibración sigue emitiendo pings por `AudioContext` del WebView, medirá la latencia de la vía equivocada. Los pings de salida deben emitirse por el mismo `AudioEngineAdapter`, y en macOS Tauri hay que declarar `NSMicrophoneUsageDescription` para el modo acústico. |
| **PWA / WakeLock / Preferencias UI** | `src/hooks/usePwa.ts`, `vite.config.ts`, `src/hooks/useWakeLock.ts`, varios módulos con `localStorage` | `localStorage` funciona bien en el WebView de Tauri para preferencias de UI (`workspace.ts`, `layout.ts`, `visualEffects.ts`, `staffNotation.ts`, `useAppPreferences.ts`). En cambio, `usePwa.ts` debe ser no-op en Tauri, y `useWakeLock.ts` ya degrada con `try/catch` (mejorable opcionalmente en Rust con `keepawake`). |

---

## Fases

### Fase 1 — Contratos base en `src/platform/`
- Crear `src/platform/types.ts` con contratos limpios y serializables:
  - `SqlStorageAdapter` (todas `async`, recibiendo `userName: string` explícito): `savePracticeSession`, `getPracticeSummary`, `listPracticeSessions`, `saveMidiSession`, `listMidiSessions`, `listDbPracticeUsers`, `getUserSettings`, `setUserSetting`, `setUserSettings`, `listAllPracticeSessionsForExport`, `importPracticeSessionsBatch`.
  - `MidiAdapter`: `isSupported()`, `supportsSysEx()`, `connect(opts?: { sysex?: boolean })`, `disconnect()`, `selectInput(id: string | null)`, `selectOutput(id: string | null)`, `sendFrames(frames: number[][])`, `sendNotePing(opts)`, suscripciones `onPortsChange`, `onMessage(bytes: Uint8Array | number[], perfTimestampMs: number)`.
  - `AudioEngineAdapter`: `start`, `stop`, `setBpm`, `setTimeSignature`, `updateSoundConfig` (`sound`, `volume`, `accents`, `gapPattern`, `muted`), `playChime()`, `scheduleCalibrationPing(...)`, `getOutputLatencyMs()`, suscripción `onTick`.
  - `FileExportAdapter`: `saveJsonFile(defaultFilename: string, jsonContent: string): Promise<boolean>`.
- Crear `src/platform/clock.ts` y `src/platform/index.ts` con `isTauriRuntime()` (`typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window`).
- **Criterio de cierre:** `pnpm typecheck` limpio sin alterar comportamiento.

### Fase 2 — Extraer `WebStorageAdapter` + `FileExportAdapter` + guard PWA (menor riesgo)
- En `src/lib/practiceDb.ts`:
  - Mantener allí (o en `src/lib/practiceBackup.ts`) las funciones **síncronas** de usuario (`getActivePracticeUser`, `setActivePracticeUser`, `getStoredPracticeUsers`, `normalizePracticeUser`), los tipos públicos, y la lógica pura/orquestación de `exportPracticeData` / `importPracticeData` (`parsePracticeBackup`, `parsePracticeBackupExtras`, `mergeRepertoireLists`, `InvalidPracticeBackupError`).
  - Mover toda conexión a `@tursodatabase/database-wasm/vite` y las queries SQL a `src/platform/web/storageAdapter.ts`, cargado vía `import()` dinámico desde `getStorageAdapter()`.
- Extraer la descarga `Blob` de `handleExportDb` (`src/App.tsx`) a `src/platform/web/fileExport.ts`.
- En `src/hooks/usePwa.ts`, saltar `registerSW` cuando `isTauriRuntime()` sea `true`.
- **Criterio de cierre:** `pnpm test` verde (`practiceDb.test.ts`, `App.test.tsx`, `useRepertoire.test.ts`), `pnpm typecheck` y `pnpm build` limpios.

### Fase 3 — Extraer `WebMidiAdapter` y `WebAudioEngineAdapter`
- **MIDI (`src/platform/web/midiAdapter.ts`):**
  - Encapsular `navigator.requestMIDIAccess`, enumeración de puertos, listeners `onstatechange` / `onmidimessage`, normalización de `message.timeStamp` a `performance.now()` y envío `port.send(...)`.
  - Dejar `src/hooks/useMidiInput.ts` solo con estado React, selección automática de puertos hardware vs loopback, tracking de tono Roland (`rolandFp30x.ts`) y construcción de tramas (`midiOut.ts`).
- **Audio (`src/platform/web/audioAdapter.ts`):**
  - Encapsular `AudioContext`, `MetronomeWorker`, `scheduleMetronomeClick`, `playPomodoroChime` y el disparo de tonos de ping para `useMidiLatencyCalibration.ts` (de modo que metrónomo y calibrador midan y usen la misma salida de audio).
  - Dejar `src/hooks/useMetronomeEngine.ts` con el estado React, count-in, tap tempo, atajos de teclado y disparo visual.
- **Criterio de cierre:** suite completa de Vitest en verde y verificación manual de metrónomo + calibración + MIDI en navegador.

### Fase 4 — Inicializar Tauri v2 (`src-tauri/`) y empaquetado dual
- Inicializar `src-tauri/` apuntando a Vite (`pnpm dev` / `dist/`).
- Configurar `vite.config.ts` para omitir `VitePWA` y cabeceras COOP/COEP innecesarias cuando se construye para Tauri (`process.env.TAURI_ENV_PLATFORM`), manteniendo intacto `pnpm build` y `pnpm deploy` para Cloudflare Workers.
- Añadir `NSMicrophoneUsageDescription` en la configuración de macOS de Tauri para permitir calibración acústica si se usa micrófono.
- **Criterio de cierre:** la app de escritorio abre en macOS y el build web/PWA sigue funcionando sin cambios.

### Fase 5 — Migrar `SqlStorageAdapter` y `FileExportAdapter` a Rust
- Implementar `src-tauri/src/db.rs` con `rusqlite` (feature `bundled`) en el directorio `app_data_dir` de Tauri, replicando el esquema exacto (`practice_sessions`, `midi_sessions`, `user_settings`).
- Implementar guardado nativo de archivos JSON para `FileExportAdapter`.
- Conectar `src/platform/tauri/storageAdapter.ts` y `src/platform/tauri/fileExport.ts`.
- **Criterio de cierre:** persistencia en disco funcionando tras reiniciar la app e interoperabilidad total importando/exportando un JSON de backup generado en la versión Web.

### Fase 6 — Migrar Audio + MIDI a Rust con reloj monotónico compartido (`clock.rs` + `midir` + `cpal`)
> Nota: conviene abordar el reloj compartido (`clock.rs`) al introducir MIDI/Audio nativos, o migrar **MIDI + Audio coordinados**, para no evaluar notas MIDI de Rust contra beats de `AudioContext` con bases de tiempo distintas.

- **Subfase 6A — Reloj y `MidiAdapter` (`clock.rs` + `midi.rs`):**
  - Crear un `Instant` base monotónico en Rust y un comando/handshake de sincronización (`sync_clock`) con `performance.now()` (usando `tauri::ipc::Channel` de baja sobrecarga para eventos en streaming).
  - Implementar `midi.rs` con `midir`: enumeración/hot-plug (polling ligero o notificación de puertos), envío de tramas y SysEx completo para Roland FP-30X, `NotePing` temporizado en hilo nativo y estampado de timestamp monotónico al instante de recepción en el callback de `midir`.
- **Subfase 6B — `AudioEngineAdapter` (`audio.rs`):**
  - Implementar `audio.rs` con `cpal`: callback de audio real-time sin locks ni allocations (comunicado por ringbuffer/atómicos) que sintetiza `click`, `woodblock`, `hihat`, chime de Pomodoro y pings de calibración.
  - Emitir eventos de `tick` por `tauri::ipc::Channel` referenciados al mismo `Instant` base de `clock.rs`, reportando la latencia del buffer de `cpal`.
- **Criterio de cierre:**
  - Detectar y controlar el Roland FP-30X (incluyendo SysEx) sin permisos de navegador.
  - Ejecutar calibración por tecla y acústica en la app nativa y verificar que `useMidiRhythmEval` reporta jitter menor o igual que en Chromium.

---

## Primer paso ejecutable recomendado

Ejecutar **Fase 1 + Fase 2** en una primera iteración acotada:
1. Crear `src/platform/types.ts` y `src/platform/index.ts`.
2. Extraer SQL/Turso WASM a `src/platform/web/storageAdapter.ts` (con `import()` dinámico) y descarga de backup a `src/platform/web/fileExport.ts`, manteniendo intacta la API pública de `src/lib/practiceDb.ts`.
3. Añadir el guard `isTauriRuntime()` en `src/hooks/usePwa.ts`.
4. Verificar con `pnpm typecheck`, `pnpm test` y `pnpm build`.
