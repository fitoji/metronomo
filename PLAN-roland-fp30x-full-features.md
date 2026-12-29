# Plan: Suite Completa de Control Roland FP-30X (Basado en MIDI Implementation v1.00)

Roadmap para aprovechar todas las capacidades documentadas en el manual oficial [FP-30X_MIDI_Imple_eng01_W_2021.pdf](./data/FP-30X_MIDI_Imple_eng01_W_2021.pdf), manteniendo el enfoque **100% local-first**, interfaz en español (`es-ES`) sobre `@ui-sdk/react` y tests en Vitest.

---

## Resumen de capacidades del PDF oficial

- **56 tonos principales del panel** (`12 Piano`, `20 E.Piano`, `24 Other`) + `9 Drum Sets` (`MSB 120`) + `256 GM2` (`MSB 121`) (págs. 10–13).
- **Controladores por parte (`Control Change`, págs. 1–3):** `CC#7` Volumen, `CC#10` Pan, `CC#11` Expression, `CC#71` Resonancia, `CC#72` Release, `CC#73` Attack, `CC#74` Cutoff/Brillo, `CC#75` Decay, `CC#91` Reverb Send, `CC#93` Chorus Send, `CC#120` All Sounds Off, `CC#121` Reset All Controllers.
- **Afinación y transposición (`RPN`, págs. 3 y 9–10):** `RPN 00 01` (*Master Fine Tuning* con tabla exacta en Hz, ej. `440 Hz` vs `442 Hz`) y `RPN 00 02` (*Master Coarse Tuning* en semitonos).
- **Universal SysEx oficial (págs. 4–8, opcional bajo `sysex: true`):** *Master Volume* global, selección de tipo/tiempo de Reverb (`Room1..3`, `Hall1..2`, `Plate`), tipo de Chorus y *Identity Request/Reply* (`41 19 03`).

---

## Roadmap por fases

### Fase 1 — Catálogo Completo de los 56 Tonos Oficiales y Selector Agrupado
- **Descripción:** Reemplazar la lista mínima de 3 tonos en [rolandFp30x.ts](./src/lib/rolandFp30x.ts) por los **56 tonos oficiales** de las págs. 10–11 del PDF (`12 Piano`, `20 E.Piano`, `24 Other`).
- **Archivos:**
  - `src/lib/rolandFp30x.ts`: catálogo completo `ROLAND_FP30X_TONES` con `id`, `name`, `category` (`'Piano' | 'E.Piano' | 'Other'`), `msb`, `lsb`, `pc`.
  - `src/components/MidiPracticeCard.tsx`:
    - `<select>` agrupado por `<optgroup>` (*Piano*, *E.Piano*, *Other*) para elegir cualquiera de los 56 tonos.
    - Mantener 4 botones rápidos arriba (*Concert Piano*, *Ballad Piano*, *1976SuitCase*, *Rich Strings*).
    - Sincronización inversa al recibir `CC#0`/`CC#32` + `PC` desde el panel físico del piano (Canal 1).
  - `src/lib/midiOut.test.ts`: verificar integridad del catálogo (56 tonos, rangos válidos `0..127` y `1..128`).
- **Criterio de hecho:**
  - [ ] Los 56 tonos del PDF oficial están cargados con sus `MSB/LSB/PC` exactos.
  - [ ] El selector agrupado y los accesos rápidos envían `CC#0 → CC#32 → PC - 1` en orden.

---

### Fase 2 — Moldeado de Sonido y Efectos por Parte (`Control Change`)
- **Descripción:** Añadir controles en tiempo real para timbre y efectos en el Canal de salida (por defecto Canal 4), con *throttle* de `45 ms` para Bluetooth MIDI.
- **Archivos:**
  - `src/lib/midiOut.ts`: añadir helper `buildResetAllControllers(channel1Based)` (`CC#121`) y `buildAllSoundsOff(channel1Based)` (`CC#120`).
  - `src/components/MidiPracticeCard.tsx`:
    - Subsección *"Efectos y timbre"* con sliders `@ui-sdk/react/slider`:
      - **Volumen de parte (`CC#7`)** (inicial `100`).
      - **Reverb (`CC#91`)** (inicial `40`).
      - **Chorus (`CC#93`)** (inicial `0`).
      - **Brillo / Cutoff (`CC#74`)** y **Resonancia (`CC#71`)** (`-64` a `+63`, centro `64`).
      - **Ataque (`CC#73`)** y **Release (`CC#72`)** (`-64` a `+63`, centro `64`).
    - Botón **Restaurar controles (`CC#121`)** para volver todos los parámetros del canal a su estado neutro.
- **Criterio de hecho:**
  - [ ] Todos los sliders usan `@ui-sdk/react/slider` con `aria-label` claros y *throttle* de `45 ms`.
  - [ ] El botón de restaurar envía `CC#121` y resetea el estado visual de los sliders.

---

### Fase 3 — Afinación (`A4 = 438..445 Hz`) y Transposición (`RPN`)
- **Descripción:** Usar `RPN #1` (*Master Fine Tuning*) y `RPN #2` (*Master Coarse Tuning*) siguiendo la secuencia oficial del PDF (pág. 3 y pág. 9: `RPN MSB/LSB → Data Entry MSB/LSB → RPN Null 7F 7F`).
- **Archivos:**
  - `src/lib/midiOut.ts`, `src/lib/midiOut.test.ts`:
    - `buildRpnFrames(channel1Based, rpnMsb, rpnLsb, dataMsb, dataLsb?)`: genera los `CC#101`, `CC#100`, `CC#6`, `CC#38` y cierre `RPN Null (0x7F, 0x7F)`.
    - Presets de afinación oficial de la pág. 10 (`438 Hz`..`445 Hz`, defecto `440 Hz` = `40 00H`).
    - Selector de transposición (`-12` a `+12` semitonos, defecto `0` = `40H`).
  - `src/components/MidiPracticeCard.tsx`: controles compactos de **Afinación (Hz)** y **Transposición (semitonos)** con botón de reset a `440 Hz / 0 st`.
- **Criterio de hecho:**
  - [ ] Secuencia RPN exacta verificada con tests unitarios (incluyendo cierre `7F 7F`).
  - [ ] Probado en FP-30X real con afinación `442 Hz` / `+2` semitonos.

---

### Fase 4 — Integración de Sonido FP-30X con Presets de Repertorio
- **Descripción:** Permitir guardar un preset de sonido del FP-30X (tono + reverb + transposición) opcionalmente junto a cada pieza de [RepertoireCard.tsx](./src/components/RepertoireCard.tsx).
- **Archivos:**
  - `src/lib/repertoire.ts`, `src/components/RepertoireCard.tsx`, `src/App.tsx`:
    - Campo opcional `midiToneId?: string` y `midiTranspose?: number` en `RepertoirePreset`.
    - Al seleccionar una pieza del repertorio con MIDI conectado, aplicar automáticamente su tono/transposición (si el usuario tiene activada la opción *"Aplicar sonido al cargar pieza"*).
- **Criterio de hecho:**
  - [ ] Retrocompatible con listas de repertorio ya guardadas en `localStorage` / Turso.
  - [ ] Un clic en una pieza carga BPM, compás y sonido en el FP-30X.

---

### Fase 5 — Modo Avanzado Universal SysEx (Opcional, bajo `sysex: true`)
- **Descripción:** Funciones globales del PDF oficial que requieren mensajes *Universal Realtime/Non-realtime SysEx* (págs. 4–8). Solo se solicita `requestMIDIAccess({ sysex: true })` si el usuario activa explícitamente *"Modo SysEx avanzado"*.
- **Capacidades:**
  - **Volumen maestro real (`F0 7F 7F 04 01 00 mm F7`):** controla el volumen general del piano (a diferencia de `CC#7` por parte).
  - **Tipo y tiempo de Reverb (`F0 7F 7F 04 05 ...`):** elegir `Small Room`, `Medium Room`, `Large Room`, `Medium Hall`, `Large Hall`, `Plate` y duración.
  - **Tipo de Chorus (`Chorus 1..4`, `FB Chorus`, `Flanger`)** y profundidad.
  - **Detección automática de modelo (`Identity Request F0 7E 10 06 01 F7`):** confirmar que el puerto conectado responde `41 19 03` (Roland FP-30X).
- **Archivos:** `src/lib/midiOut.ts`, `src/hooks/useMidiInput.ts`, `src/components/MidiPracticeCard.tsx`.
- **Criterio de hecho:**
  - [ ] La app sigue funcionando al 100% con `sysex: false` si el usuario no activa este modo.
  - [ ] Tramas SysEx validadas byte a byte con tests unitarios en `midiOut.test.ts`.
