# Plan: Refactorización de Componentes Grandes

Plan incremental para reducir la complejidad de los módulos más extensos del frontend (`src/`) sin cambiar comportamiento visual, accesibilidad ni `data-testid` usados por los tests.

> [!NOTE]
> **Contexto de rama (`exp/rune-ui`):** En esta rama se está evaluando migrar la UI de escritorio a `anomalyco/rune` (ver `plan-rune-macos-ui.md`). Si esa vía reemplaza la UI de React, las fases nuevas (6–10) dejan de ser prioritarias; decide qué UI mantendrás antes de invertir en ellas.

---

## 1. Línea base verificada (actual)

| Verificación | Resultado actual |
|---|---|
| `pnpm typecheck` | ✅ Sin errores |
| `pnpm test` | ✅ **44/44 archivos, 180/180 tests** (6.40 s) |
| `pnpm lint` | ⚠️ **75 errores, 3 warnings** — la mayoría vienen de que ESLint escanea `src-tauri/target/` (68 errores de parseo en assets compilados) y `.cloudflare/types/index.d.ts` (2 warnings). En `src/` hay **7 errores** (`no-unused-vars` en `InteractiveScoreView.tsx`, `ReplayScoreStrip.tsx`, `src/platform/tauri/midiAdapter.ts`, `src/platform/tauri/settingsSync.test.ts`) y **1 warning** (`exhaustive-deps` en `useLoadedScore.ts:560`). |

> [!TIP]
> El repo usa **`pnpm`** (también hay `package-lock.json`, pero `pnpm` es el gestor activo en los hooks). Usa `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

---

## 2. Diagnóstico actual (mayores archivos sin tests)

| Archivo | Líneas | Notas |
|---|---:|---|
| [src/App.tsx](./src/App.tsx) | **1 497** | Bajó desde 2 199 tras extraer hooks y `FreeModeCanvas`, pero sigue orquestando metrónomo, MIDI, repertorio, modos y estado global. |
| [src/components/MidiSoundDrawer.tsx](./src/components/MidiSoundDrawer.tsx) | **1 420** | Creció hasta ser el componente más grande: mezcla capas Main/Dual/Split, presets multicapa, SysEx Roland FP-30X y controles CC. |
| [src/hooks/useMidiInput.ts](./src/hooks/useMidiInput.ts) | **1 111** | Mezcla gestión de puertos/conexión, protocolo Roland/SysEx y tracking de notas activas/replay. |
| [src/hooks/useMidiLatencyCalibration.ts](./src/hooks/useMidiLatencyCalibration.ts) | **807** | Mezcla calibración por tecla MIDI y calibración acústica (micrófono / pings de audio). |
| [src/components/ScoreStaffPanel.tsx](./src/components/ScoreStaffPanel.tsx) | **736** | Volvió a crecer por encima del objetivo original (< 320) tras añadir nuevas opciones de pentagrama/partitura. |
| [src/components/FreeModeCanvas.tsx](./src/components/FreeModeCanvas.tsx) | **732** | Extraído de `App.tsx`, pero hoy concentra mucha lógica de layout, drag-and-drop y barra inferior. |
| [src/hooks/useLoadedScore.ts](./src/hooks/useLoadedScore.ts) | **661** | Carga, estado y evaluación de partituras MusicXML/MIDI. |
| [src/components/MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx) | **658** | Métricas rítmicas, historial MIDI, dinámica y controles de práctica. |
| [src/components/InteractiveScoreView.tsx](./src/components/InteractiveScoreView.tsx) | **591** | Vista interactiva de partitura importada. |
| [src/components/PracticeActivityChart.tsx](./src/components/PracticeActivityChart.tsx) | **519** | Gráfica de actividad de práctica. |

---

## 3. Principios de seguridad

1. **Cero cambios funcionales ni visuales** durante la refactorización.
2. **Commits pequeños por fase** para facilitar revisión y revert.
3. **Preservar `data-testid` y `aria-label`** en cada extracción.
4. **Verificar tras cada fase:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

---

## 4. Fases completadas (histórico)

| Fase | Descripción | Estado real |
|---|---|---|
| **Fase 1** | Extraer `useDatabaseBackup` desde `SettingsDialog.tsx` y `PracticeStatsCard.tsx`. | ✅ **Hecha** (`src/hooks/useDatabaseBackup.ts` existe; `SettingsDialog.tsx` bajó de 606 → **473** líneas). |
| **Fase 2** | Extraer `GrandStaffSvg.tsx` desde `ScoreStaffPanel.tsx`. | ⚠️ **Hecha, objetivo de líneas incumplido** (`GrandStaffSvg.tsx` existe, pero `ScoreStaffPanel.tsx` tiene **736** líneas vs. < 320 previstas). |
| **Fase 3** | Extraer `useVisualEffects`, `useStudioWorkspaceState` y `useRepertoire` de `App.tsx`. | ✅ **Hecha** (los 3 hooks existen; `App.tsx` bajó de 2 199 → **1 497** líneas, > 500 menos). |
| **Fase 4** | Extraer `DailyGoalSection.tsx` de `RepertoireCard.tsx`. | ⚠️ **Hecha, objetivo de líneas incumplido** (`DailyGoalSection.tsx` existe; `RepertoireCard.tsx` está en **446** líneas vs. ~250 previstas). |
| **Fase 5** | Extraer `FreeModeCanvas.tsx` de `App.tsx` (opcional). | ⚠️ **Hecha, objetivo de líneas incumplido** (`FreeModeCanvas.tsx` existe con **732** líneas; `App.tsx` sigue en **1 497** vs. < 700 previstas). |

---

## 5. Próximas fases (si se mantiene la UI React)

### Fase 6 — Higiene rápida de ESLint (prerequisito)
- **Objetivo:** dejar `pnpm lint` en **0 errores** para que sirva como red de seguridad real.
- **Acciones:**
  - Añadir `src-tauri/target/**` (y `.cloudflare/**` si procede) a `ignores` en la configuración de ESLint.
  - Limpiar los 7 errores `no-unused-vars` en `InteractiveScoreView.tsx`, `ReplayScoreStrip.tsx`, `src/platform/tauri/midiAdapter.ts` y `src/platform/tauri/settingsSync.test.ts`.
  - Resolver o documentar el warning `exhaustive-deps` en `src/hooks/useLoadedScore.ts:560`.
- **Criterio de hecho:** `pnpm lint` sale con código 0.

### Fase 7 — Partir `MidiSoundDrawer.tsx` (1 420 líneas)
- **Objetivo:** bajar `MidiSoundDrawer.tsx` a < 400 líneas separando sus secciones en componentes puros.
- **Propuesta de extracción:**
  - Sección de capas (`Main` / `Dual` / `Split`) y controles CC por capa.
  - Sección de presets multicapa (crear, cargar, renombrar, borrar).
  - Sección de estado y sincronización SysEx del Roland FP-30X.
- **Criterio de hecho:** `MidiSoundDrawer.test.tsx` pasa sin cambios y el drawer principal queda como contenedor legible.

### Fase 8 — Dividir `useMidiInput.ts` (1 111 líneas)
- **Objetivo:** separar responsabilidades distintas dentro del hook MIDI.
- **Propuesta de extracción:**
  - Gestión de puertos y reconexión/selección automática.
  - Sincronización y parsing de estado Roland FP-30X (`SysEx`).
  - Tracking de notas activas, canales/capas y buffer de replay.
- **Criterio de hecho:** `useMidiInput.test.ts` y `App.test.tsx` pasan sin cambios.

### Fase 9 — Dividir `useMidiLatencyCalibration.ts` (807 líneas)
- **Objetivo:** aislar la calibración por tecla MIDI de la calibración acústica por micrófono.
- **Criterio de hecho:** `MidiCalibrationControls.test.tsx` y `App.test.tsx` pasan sin cambios; ambos modos comparten solo el cálculo estadístico y la programación de pings sobre `AudioEngineAdapter`.

### Fase 10 — Adelgazar `ScoreStaffPanel.tsx` (736), `FreeModeCanvas.tsx` (732) y `App.tsx` (1 497)
- **`ScoreStaffPanel.tsx`:** extraer la lógica de acordes/historial/debounce y los controles de configuración de pentagrama a un hook y subcomponente de barra.
- **`FreeModeCanvas.tsx`:** separar la barra inferior (`bottom-toolbar`) y el contenedor de tarjetas arrastrables.
- **`App.tsx`:** mover la integración de metrónomo + MIDI y los contenedores de cada modo (`Free` vs `Studio`) para acercarlo a < 700 líneas (además de resolver el warning de complejidad que reporta `react-doctor` en `StudioWorkspace.tsx:109`).
- **Criterio de hecho:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build` en verde y sin regresiones en `react-doctor`.
