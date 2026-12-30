# Plan: Modo Lectura y Práctica sobre Partitura (`.mid` / `.musicxml` / `.mxl`) — v2

> Fecha: 30 de diciembre de 2026  
> Objetivo: Permitir cargar cualquier partitura en formato **MIDI (`.mid` / `.midi`)**, **MusicXML (`.musicxml` / `.xml`)** o **MusicXML comprimido (`.mxl`)**, visualizarla en el **Atril** con anti-colisión polifónica, figuras rítmicas básicas y cursor a 60 fps, y **practicar encima en tiempo real** mostrando aciertos, errores, notas omitidas y desfase rítmico (`±ms`).

---

## 1. Visión y valor para el estudiante

Reutilizando la infraestructura ya construida en `v0.30.0` (`staffNotation.ts`, `useMetronomeEngine.ts`, `rhythmEval.ts`, `midiExport.ts`, `midi.ts` y `midi_play_sequence` en Rust), convertir el Atril en un entrenador de lectura y precisión de nivel profesional:

- **Cargar cualquier pieza** en `.mid` (incluidos los exportados por nuestra propia app), `.musicxml` o **`.mxl` comprimido** (el formato estándar de MuseScore, IMSLP, Flat.io, Dorico y Sibelius).
- **Independencia total de BPM:** las notas se almacenan en **pulsos musicales (`onsetBeats` / `durationBeats`)**, nunca en milisegundos fijos, permitiendo estudiar cualquier obra desde `40` hasta `208` BPM en el dial Mälzel sin deriva respecto al click.
- **Dos modos de práctica:**
  1. **Modo Espera (*Wait Mode* polifónico):** avanza columna a columna exigiendo únicamente los **nuevos ataques (`attackNotes`)** de ese pulso y respetando notas tenidas/ligadas (`heldNotes`) y pedal `CC64` sin falsos errores rojos.
  2. **Modo Tempo (*Play-Along* anclado a audio):** sincronizado directamente con `onBeatTarget` de `useMetronomeEngine` (incluyendo `outputLatencyMs + midiCalibrationOffsetMs` y *count-in* de 1 compás), evaluando en vivo aciertos, notas extra/incorrectas, omitidas y desfase en ms (`Perfecto`, `A tiempo`, `Adelantado`, `Atrasado`).
- **Feedback visual claro:**
  - **Verde (`#34d399`):** nota correcta a tiempo.
  - **Ámbar (`#fbbf24`):** nota correcta pero adelantada/atrasada (con indicador `±ms`).
  - **Rojo (`#fb7185`):** nota incorrecta o nota omitida.
  - **Gris / Blanco:** notas futuras pendientes (y notas tenidas atenuadas).
- **Bucle A–B por compases:** repetir únicamente el pasaje difícil (ej. compases 12 a 16) al BPM deseado.
- **Escuchar y acompañar en el Roland FP-30X:** reutilizar `midi_play_sequence` para escuchar la pieza completa o hacer que el piano toque una mano mientras tú practicas la otra (en canales MIDI separados para no cortar tus notas).

---

## 2. Arquitectura modular (0 dependencias externas)

### Nuevos módulos puros (`src/lib/`)

1. **`src/lib/scoreTypes.ts`** — Modelo canónico en pulsos (negras = *quarter notes*):
   ```ts
   export interface ScoreNote {
     id: string;
     midi: number;
     /** Posición exacta en pulsos de negra (quarter notes) desde el inicio (0-indexed). */
     onsetBeats: number;
     /** Duración musical en pulsos de negra (ya fusionada si había ligadura <tie/>). */
     durationBeats: number;
     velocity: number;
     /** 1 = Clave de Sol (MD), 2 = Clave de Fa (MI). */
     staff: 1 | 2;
     /** Número de compás (0 si es anacrusa implícita, >= 1 para compases regulares). */
     measure: number;
     /** Pulso dentro del compás (1-indexed, ej. 1, 2.5...). */
     beatInMeasure: number;
   }

   export interface ScoreMeasureMeta {
     number: number;
     startBeats: number;
     durationBeats: number; // soporta anacrusas incompletas y cambios de compás
     isPickup?: boolean;
   }

   export interface ScoreColumn {
     index: number;
     measure: number;
     onsetBeats: number;
     /** Notas que deben atacarse en este instante. */
     attackNotes: ScoreNote[];
     /** Notas atacadas antes que siguen sonando durante esta columna (no exigen re-ataque). */
     heldNotes: ScoreNote[];
   }

   export interface LoadedScore {
     id: string;
     title: string;
     sourceFormat: 'midi' | 'musicxml' | 'mxl';
     /** BPM original sugerido por el archivo (para pre-ajustar el dial Mälzel más cercano). */
     suggestedBpm: number;
     timeSignature: string; // ej. '4/4', '3/4', '2/4', '6/8', '12/8'
     keySignature: KeySignatureId;
     measures: ScoreMeasureMeta[];
     notes: ScoreNote[];
     totalBeats: number;
   }
   ```
   - `beatsToMs(beats, bpm)` y `msToBeats(ms, bpm)`: conversión pura en tiempo real según el BPM actual del metrónomo.
   - `buildScoreColumns(notes, handFilter, clusterBeats = 0.0625)`: agrupa ataques simultáneos (tolerancia ≤ fusa / rejilla BLE) y calcula `attackNotes` vs `heldNotes`.

2. **`src/lib/midiImport.ts`** (+ `midiImport.test.ts`):
   - Parser binario puro para **SMF formato 0 y formato 1** (multi-pista MD/MI).
   - Convierte ticks directamente a `onsetBeats = tick / ppq` (independiente de cambios de tempo intermedios para práctica con metrónomo, guardando el primer `0xFF 0x51` como `suggestedBpm`).
   - Lee compás (`0xFF 0x58` → construye `ScoreMeasureMeta[]`), armadura (`0xFF 0x59` → `KeySignatureId`), *running status* y emparejamiento seguro `noteon`/`noteoff` (cerrando re-ataques *legato* en el nuevo onset).
   - Asignación de mano (`staff 1 | 2`): si hay ≥ 2 pistas con notas, asigna por pista/registro medio; si es 1 sola pista (formato 0), aplica `resolveHandSplitMidi` (`E4` / `C4` / `Auto`).

3. **`src/lib/mxlUnzip.ts` + `src/lib/musicXmlImport.ts`** (+ `musicXmlImport.test.ts`):
   - **Soporte `.mxl` nativo (0 KB extra):** `mxlUnzip.ts` lee el directorio central ZIP del `.mxl`, extrae `META-INF/container.xml` (o el primer `.xml` de partitura) y descomprime entradas Deflate con `DecompressionStream('deflate-raw')` nativo del navegador / WebView de Tauri.
   - **Parser MusicXML con `DOMParser`:**
     - Lee `<work-title>` / `<movement-title>`, `<divisions>` (`beats = duration / divisions`), `<fifths>` → `KeySignatureId`, `<beats>`/`<beat-type>`, `<sound tempo>`, `<measure implicit="yes">` (anacrusas), `<backup>`, `<forward>`, `<chord/>`, `<pitch>` (`<step>`, `<alter>`, `<octave>`), `<staff>`.
     - Fusiona notas ligadas (`<tie type="start"/>` → `<tie type="stop"/>`) sumando `durationBeats` para que la evaluación nunca exija re-atacar una nota ligada.

4. **Extensión mínima de `src/lib/tempo.ts` (`6/8`)**:
   - Añadir `'6/8'` (`{ beatsPerBar: 6, subdivisions: 3 }`, análogo a `'12/8'`) a `TIME_SIGNATURES` o proveer mapeo limpio al cargar partituras (`6/8`, `2/2 → 2/4`, fallback visual + aviso en toast para compases irregulares como `5/4` o `7/8`).

5. **`src/lib/scorePracticeEval.ts`** (+ `scorePracticeEval.test.ts`):
   - **Modo Espera polifónico (`evaluateWaitModeStep`):**
     - Solo evalúa eventos `noteon` ocurridos **después** de entrar en la columna activa (las teclas o el pedal mantenidos de la columna anterior nunca disparan falsos `wrong`).
     - Tolera el escalonado de acordes humanos y BLE (`5 ms` por nota): acumula los `attackNotes` acertados de la columna; marca `wrong` en rojo si se pulsa una altura ajena a `attackNotes ∪ heldNotes`; avanza automáticamente en cuanto todos los `attackNotes` requeridos (según `handFilter`) han sido atacados.
   - **Modo Tempo anclado (`evaluateTempoModeOnset` y `markMissedColumns`):**
     - Compara el timestamp MIDI del `noteon` contra el tiempo objetivo calibrado de la columna más cercana dentro de `maxWindowMs` (reutilizando `buildTimingThresholds(rhythmToleranceMs)` de `rhythmEval.ts`).
     - Clasifica cada `ScoreNote` en `'pending' | 'perfect' | 'ontime' | 'early' | 'late' | 'missed'` + `deltaMs`, y registra notas intrusas (`wrongNotes`) para mostrarlas brevemente en rojo en su altura del pentagrama.
   - **Resumen diagnóstico (`summarizeScoreRun`):**
     - `% notas acertadas`, `% a tiempo`, `avgOffsetMs`, `stdDevMs`, y **ranking de compases con más fallos** para ofrecer un botón directo *"Practicar compases X–Y en bucle"*.

### Persistencia ligera (`src/platform/` + `practiceDb.ts` — Fase E)

6. **Almacenamiento en SQLite (no en `localStorage`):**
   - Un MusicXML de varias páginas ocupa 200–800 KB y agotaría la cuota de 5 MB de `localStorage`.
   - En Fase B–D mantenemos la partitura activa en memoria (con caché opcional en `IndexedDB` para recarga rápida), y en Fase E añadimos una tabla nullable/aditiva `saved_scores` en ambos adaptadores SQLite (`Turso` web + `rusqlite` Tauri) vinculable por `scoreId?: string` en `RepertoirePreset` e incluida en **Descargar DB / Cargar DB**.

### Hooks y UI (`src/hooks/` + `src/components/`)

7. **`src/hooks/useLoadedScore.ts`**:
   - Carga `.mid`, `.midi`, `.musicxml`, `.xml` y **`.mxl`**.
   - Estado de práctica: `mode` (`'wait' | 'tempo'`), `handFilter` (`'both' | 'right' | 'left'`), `loopRange` (`{ startMeasure, endMeasure } | null`), `activeColumnIndex`, `noteResults`, `transientWrongNotes`, `summary`.
   - En **Modo Tempo**, se suscribe a los pulsos calibrados de `onBeatTarget` de `useMetronomeEngine` para mapear `beatIndex ↔ onsetBeats` con deriva cero.

8. **`src/components/InteractiveScoreView.tsx`** — *rendimiento 60 fps + legibilidad musical*:
   - **Anti-colisión real:** pasa las notas de cada columna por `layoutStaffNotes` (`src/lib/staffNotation.ts`), heredando desplazamiento lateral de segundas/unísonos (`offsetX`), 3 columnas de alteraciones (`accidentalCol`), líneas adicionales y plegado `8va`/`8vb`.
   - **Figuras rítmicas básicas:** diferencia visualmente redonda/blanca (cabeza hueca `durationBeats >= 2`) de negra/corchea/semicorchea (cabeza sólida + plica simple), barras verticales de compás numeradas y corchetes visuales del **bucle A–B**.
   - **Playhead a 60 fps sin re-renders de React:** igual que `RhythmTimeline.tsx`, el cursor vertical y el auto-scroll (`scrollLeft` manteniendo el cursor a ~30 % del ancho) se actualizan por `ref` directo al DOM en `requestAnimationFrame`; React solo re-renderiza cuando cambia el veredicto de una columna o la ventana virtualizada de compases visibles.

9. **Integración limpia en `ScoreStaffPanel.tsx` y `App.tsx`**:
   - Botón **`Cargar`** (`accept=".mid,.midi,.musicxml,.xml,.mxl"`) en la barra del Atril.
   - Sub-barra compacta al tener partitura activa:
     - Título + compases + cerrar (`×`)
     - **`Espera | Tempo`**
     - **`Ambas | MD | MI`**
     - **Bucle `A–B`** (selector rápido de compás inicial y final)
     - **`Escuchar`** / **`Parar`** en el FP-30X (`midi_play_sequence`)
     - **% de acierto** en tiempo real.
   - Mientras el usuario **practica** (Espera o Tempo), `useMidiRetrospectiveReplay` y `useMidiStumbles` siguen grabando lo que toca; mientras suena **`Escuchar`** (demo automática), se pausan para no contaminar métricas.

---

## 3. Hoja de ruta por fases

### Fase A — Modelo en pulsos e importadores `.mid`, `.musicxml` y `.mxl` (sin tocar UI)
1. Crear `src/lib/scoreTypes.ts` (`ScoreNote` en `onsetBeats`/`durationBeats`, `ScoreColumn` con `attackNotes`/`heldNotes`, `LoadedScore`, `buildScoreColumns`).
2. Crear `src/lib/midiImport.ts` + `src/lib/midiImport.test.ts` (SMF 0/1 + *round-trip* contra `buildStandardMidiFile`).
3. Crear `src/lib/mxlUnzip.ts` + `src/lib/musicXmlImport.ts` + `src/lib/musicXmlImport.test.ts` (incluyendo anacrusas, `<tie/>`, `<backup/>`, `<chord/>`, `.mxl` comprimido y *round-trip* contra `buildMusicXml`).
- **Verificación:** `pnpm run typecheck && pnpm test`.

### Fase B — Atril de partitura interactiva (`InteractiveScoreView`) y `Escuchar` en el FP-30X
4. Añadir soporte de `'6/8'` (o mapeo seguro de compases) en `src/lib/tempo.ts` + tests.
5. Crear `src/components/InteractiveScoreView.tsx` reutilizando `layoutStaffNotes`, cabezas huecas/sólidas + plicas, compases numerados y cursor/scroll por `ref` DOM a 60 fps.
6. Crear `src/hooks/useLoadedScore.ts` (carga de archivo, selección de BPM Mälzel sugerido y reproducción **`Escuchar`** hacia `midi_play_sequence` filtrable por mano).
7. Integrar botón **`Cargar`** y controles de vista/escucha en `ScoreStaffPanel.tsx` y `App.tsx`.
- **Verificación:** cargar `.mid`, `.musicxml` y `.mxl` reales de MuseScore, verlos limpios sin colisiones y escucharlos en el FP-30X.

### Fase C — Modo Espera polifónico (*Wait Mode*)
8. Crear `src/lib/scorePracticeEval.ts` + `src/lib/scorePracticeEval.test.ts` (`evaluateWaitModeStep` con distinción `attackNotes` vs `heldNotes` y tolerancia BLE).
9. Conectar eventos MIDI entrantes al Modo Espera en `useLoadedScore.ts` + coloreado verde/rojo instantáneo y auto-scroll columna a columna.
- **Verificación:** practicar acordes con pedal `CC64` y pasajes con bajo mantenido sin falsos errores rojos.

### Fase D — Modo Tempo (*Play-Along*), Bucle A–B y diagnóstico por compás
10. Anclar Modo Tempo a `onBeatTarget` de `useMetronomeEngine` (con `count-in` opcional y compensación `midiCalibrationOffsetMs`).
11. Evaluar `perfect` / `ontime` / `early` / `late` / `missed` con `±ms` por nota y bucle automático entre compases `A–B`.
12. Mostrar toast resumen al completar la pasada/bucle con `% acierto`, `desfase medio` y acción rápida para aislar en bucle los compases con más errores.
- **Verificación:** suite completa en Vitest + prueba en vivo con metrónomo y bucle A–B en el FP-30X.

### Fase E — Pro (Acompañamiento de la otra mano y biblioteca SQLite)
13. **Dúo con el FP-30X:** al elegir practicar `MD` en Modo Tempo, enviar `MI` automáticamente al FP-30X por un canal MIDI secundario (ej. canal 3 con el mismo tono Piano) para que ningún `noteoff` corte las teclas que estás tocando en el canal 1.
14. **Biblioteca SQLite vinculada al Repertorio:** tabla aditiva `saved_scores` en `Turso` (web) y `rusqlite` (Tauri) + historial de mejor `%` y BPM alcanzado por pieza.

---

## 4. Salvaguardas para no romper nada existente

- **100 % aditivo:** ningún contrato actual de `MidiAdapter`, `ScoreStaffPanelProps` o `RepertoirePreset` cambia de forma incompatible (todas las props nuevas son opcionales).
- **Seguridad MIDI en hardware:** cualquier pausa, salto de bucle A–B, cambio de modo o cierre de partitura invoca `midi_stop_sequence` / `All Notes Off (CC123)` + `CC64 = 0`.
- **Presupuesto de 60 fps:** prohibido guardar `playheadMs` continuo en `useState` de React; el cursor usa mutación directa de `transform` / `scrollLeft` sobre `ref` y virtualización por rango de compases en obras largas.
