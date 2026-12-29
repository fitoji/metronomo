# Plan: Refactorización de Componentes Grandes

Plan incremental para reducir la complejidad de los 4 archivos más extensos del proyecto sin cambiar comportamiento visual, accesibilidad ni `data-testid` usados por los tests.

---

## 1. Diagnóstico actual

| Archivo | Líneas | Responsabilidades mezcladas |
|---|---:|---|
| [src/App.tsx](./src/App.tsx) | **2 199** | Audio del metrónomo, MIDI/evaluación rítmica, CRUD de repertorio, estado del Modo Estudio/Fullscreen, efectos visuales/tema/fuente, atajos de teclado y el JSX de ambos modos. |
| [src/components/ScoreStaffPanel.tsx](./src/components/ScoreStaffPanel.tsx) | **639** | Glifos SVG vectoriales (claves y alteraciones), render del pentagrama y lógica de acordes/historial. |
| [src/components/SettingsDialog.tsx](./src/components/SettingsDialog.tsx) | **606** | 4 categorías de ajustes + lógica de importar/exportar DB duplicada con [PracticeStatsCard.tsx](./src/components/PracticeStatsCard.tsx). |
| [src/components/RepertoireCard.tsx](./src/components/RepertoireCard.tsx) | **606** | Meta diaria (con acordeón horizontal), CRUD de listas y lista/edición inline de presets. |

**Nota:** El resto de módulos (`MidiSoundDrawer`, `PianoDock`, `MidiPracticeCard`, `MetronomePanel`, `PomodoroPanel`, etc.) están en un rango sano (`200–485` líneas).

---

## 2. Principios de seguridad

1. **Cero cambios funcionales ni visuales** durante la refactorización.
2. **Commits pequeños por fase** para poder revisar o revertir fácilmente.
3. **Preservar `data-testid` y `aria-label`** en cada extracción.
4. **Verificar tras cada fase:** `npm run typecheck && npm run lint && npm test && npm run build`.

---

## 3. Roadmap por fases

### Fase 1 — Eliminar duplicación de respaldo DB (`useDatabaseBackup`)
- **Problema:** La lógica de exportar/importar JSON (`busy`, `dbNotice`, `fileInputRef`, manejo de `InvalidPracticeBackupError`) está duplicada en [SettingsDialog.tsx](./src/components/SettingsDialog.tsx) y [PracticeStatsCard.tsx](./src/components/PracticeStatsCard.tsx).
- **Archivos:**
  - `src/hooks/useDatabaseBackup.ts` (nuevo): encapsula `busy`, `notice`, `fileInputRef`, `handleExport`, `handleFileChange` y `triggerImport`.
  - `src/components/SettingsDialog.tsx`: consumir `useDatabaseBackup`.
  - `src/components/PracticeStatsCard.tsx`: consumir `useDatabaseBackup`.
- **Criterio de hecho:**
  - [ ] Cero lógica duplicada de import/export entre ambos componentes.
  - [ ] `typecheck`, `lint`, `test` y `build` en verde.

### Fase 2 — Extraer `GrandStaffSvg.tsx` desde `ScoreStaffPanel.tsx`
- **Objetivo:** bajar `ScoreStaffPanel.tsx` de ~639 a ~280 líneas separando el render SVG puro del estado de acordes e historial.
- **Archivos:**
  - `src/components/GrandStaffSvg.tsx` (nuevo): `TrebleClefGlyph`, `BassClefGlyph`, `AccidentalGlyph`, `StaffSection` y el `<svg>` responsivo del Gran Pentagrama.
  - `src/components/ScoreStaffPanel.tsx`: mantener cabecera de acorde, historial con debounce de `180 ms`, toggles (`♯/♭`, `Doble/Sol/Fa`, `En rango`, `Etiquetas`) y delegar el dibujo a `<GrandStaffSvg />`.
- **Criterio de hecho:**
  - [ ] `ScoreStaffPanel.tsx` < 320 líneas.
  - [ ] `ScoreStaffPanel.test.tsx` y `staffNotation.test.ts` pasan sin modificaciones.

### Fase 3 — Hooks de dominio para aligerar `App.tsx`
- **Objetivo:** sacar los bloques de estado independientes de [src/App.tsx](./src/App.tsx) sin tocar todavía el JSX principal.
- **Archivos:**
  - `src/hooks/useVisualEffects.ts` (nuevo): `particlesMode`, `borderGlowEnabled`, `appTheme`, `fontScale`, efectos DOM y persistencia en `localStorage`.
  - `src/hooks/useStudioWorkspaceState.ts` (nuevo): `workspaceMode`, `studioPanels`, `studioPreset`, `pianoDockCollapsed`, `pianoDockSize`, soporte/estado de `Fullscreen API` y atajos `L`/`F`.
  - `src/hooks/useRepertoire.ts` (nuevo): `dailyGoalMinutes`, `repertoireLists`, `activeRepertoireListId` y handlers CRUD.
  - `src/App.tsx`: consumir los 3 hooks.
- **Criterio de hecho:**
  - [ ] `App.tsx` pierde ~500+ líneas de estado y callbacks repetitivos.
  - [ ] Todos los tests existentes (`17/17` archivos, `96/96` tests) pasan sin cambios.

### Fase 4 — Partir `RepertoireCard.tsx`
- **Objetivo:** bajar `RepertoireCard.tsx` de ~606 a ~250 líneas.
- **Archivos:**
  - `src/components/DailyGoalSection.tsx` (nuevo): cabecera `Meta diaria`, barra de progreso y acordeón horizontal (`30m`/`60m`/`2h`/`Custom`).
  - `src/components/RepertoireCard.tsx`: mantener gestión de listas y presets usando `<DailyGoalSection />`.
- **Criterio de hecho:**
  - [ ] `RepertoireCard.tsx` más legible y fácil de mantener.
  - [ ] El test `repertoire card tracks daily goal...` en `src/App.test.tsx` pasa sin cambios.

### Fase 5 (opcional) — Extraer `FreeModeCanvas.tsx` de `App.tsx`
- **Objetivo:** aislar el `DndContext`, las 4 `DraggableCard` y el `bottom-toolbar` en un componente dedicado para que `App.tsx` quede como orquestador puro (< 700 líneas).
- **Archivos:**
  - `src/components/FreeModeCanvas.tsx` (nuevo).
  - `src/App.tsx`.
