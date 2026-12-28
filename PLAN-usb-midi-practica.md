# Plan: Conexión Piano USB MIDI y Práctica Sincronizada

Plan técnico para integrar entrada **USB MIDI** en **Metrónomo**, manteniendo los principios de [PRODUCT.md](./PRODUCT.md): **100% local-first** (sin backend), interfaz en español (`es-ES`) sobre `@ui-sdk/react`, tarjetas arrastrables ([layout.ts](./src/lib/layout.ts)) y cobertura con Vitest.

---

## 1. Arquitectura y decisiones técnicas clave

### 1.1 Captura MIDI (`Web MIDI API`), permisos y compatibilidad
- Uso directo de `navigator.requestMIDIAccess({ sysex: false })` — no requiere permisos de SysEx ni dependencias externas.
- **Permisos y contexto seguro:** Requiere `https://` o `localhost` y solicita permiso explícito al usuario la primera vez. Conviene activarlo bajo demanda (botón *"Conectar piano"*), nunca automáticamente al cargar la página.
- **Compatibilidad de navegadores:** Funciona de forma nativa en navegadores Chromium (Chrome, Edge, Brave, Opera) y en **Firefox (≥108)**. **Safari (macOS e iOS)** no soporta Web MIDI API; la UI debe detectar `'requestMIDIAccess' in navigator` y mostrar un aviso claro sin afectar al resto de la app.
- **Eventos a parsear:**
  - `Note On` (`status & 0xf0 === 0x90` con `velocity > 0`).
  - `Note Off` (`status & 0xf0 === 0x80` o `0x90` con `velocity === 0`).
  - `Control Change` (`0xb0`) para pedal de **Sustain (`CC 64 >= 64`)**, diferenciando notas pulsadas físicamente de notas sostenidas por el pedal.
  - Botón/limpieza de seguridad (*Panic* / reset) por si algún teclado se desconecta sin enviar `Note Off`.

### 1.2 Sincronización de relojes (AudioContext vs Web MIDI)
En [metronome.worker.ts](./src/worker/metronome.worker.ts), `MetronomeWorker` usa su propio `performance.now()` (con un `timeOrigin` distinto al del hilo principal) y envía `leadMs`, que además llega con el retardo y jitter de `postMessage`. Por su parte, `MIDIMessageEvent.timeStamp` usa el `performance.now()` del documento.

Para medir el desfase con precisión real:
- **Reloj absoluto desde el Worker:** Ampliar `WorkerResponse` en [protocol.ts](./src/worker/protocol.ts) para que cada `tick` envíe `targetEpochMs = performance.timeOrigin + nextNoteTime * 1000`. En el hilo principal se convierte a su reloj mediante `targetTimeMs = targetEpochMs - performance.timeOrigin`, directamente comparable con `MIDIMessageEvent.timeStamp`.
- **Compensación de latencia de salida de audio:** El click se escucha en `ctx.currentTime + leadSeconds + outputLatency` (después de lo programado). Por tanto, el instante real percibido por el pianista es:
  `perceivedBeatMs = targetTimeMs + (ctx.outputLatency * 1000) + calibrationOffsetMs`
  (usando `ctx.getOutputTimestamp()` si `outputLatency` no está disponible, más un ajuste manual de `-100 ms` a `+100 ms` persistido en `localStorage` para auriculares Bluetooth o interfaces externas).
- **Semántica de ticks y subdivisiones:** En `metronome.worker.ts`, cada tick avanza `60 / bpm / subdivisions` y `beat` cuenta ticks, no negras. El evaluador debe derivar si un tick es pulso principal o subdivisión a partir de `subdivisions` (`TIME_SIGNATURE_CONFIG` en [tempo.ts](./src/lib/tempo.ts)) para filtrar según el modo elegido por el usuario.
- **Buffer de targets emitidos y Gap Trainer:** Guardar en un buffer circular los `perceivedBeatMs` realmente emitidos por el worker (con sus 100 ms de lookahead), sin recalcularlos desde el BPM actual para soportar cambios de tempo en caliente. Los compases silenciados del *Gap Trainer* siguen emitiendo targets y se evalúan con normalidad.
- **Ventana de emparejamiento acotada:** Comparar cada ataque contra el target más cercano dentro de un tope máximo `maxWindowMs = Math.min(beatIntervalMs / 2, 130)`. Cualquier `Note On` fuera de esa ventana (notas de paso, legato o corcheas tocadas sobre rejilla de negras) se registra como **no evaluable** para no distorsionar la media con falsos "tarde".
- **Agrupación de acordes (onset clustering):** Al tocar un acorde de 3–5 notas, los dedos no caen en el mismo milisegundo. Agrupar notas dentro de **~35 ms** usando el **primer `Note On`** del cluster como instante del ataque rítmico.
- **Umbrales configurables:** Definir niveles orientativos (ej. `perfecto` ≤ `±15 ms`, `a tiempo` ≤ `±30 ms`), pero permitir ajustarlos o escalarlos suavemente según el tempo.

---

## 2. Roadmap por fases

### Fase 1 — Conexión USB MIDI y Visor de Notas (MVP)
- **Descripción:** Conectar el piano por USB bajo demanda, elegir dispositivo de entrada y visualizar en tiempo real las notas activas en un teclado compacto + badges con nombre (`C4`, `F#4`) y dinámica (`velocity`).
- **Archivos:**
  - `src/lib/midi.ts` (nuevo): parser puro de mensajes MIDI (`parseMidiMessage`), conversión `midiNumberToNoteName`, estado de notas activas + sustain.
  - `src/hooks/useMidiInput.ts` (nuevo): ciclo de vida de `requestMIDIAccess`, escucha de `onstatechange` (enchufar/desenchufar en caliente), selector de puerto de entrada y limpieza de notas colgadas.
  - `src/components/PianoKeyboard.tsx` (nuevo): teclado SVG/CSS compacto (rango configurable o auto-centrado, p. ej. 2–4 octavas) resaltando teclas activas y sostenidas.
  - `src/components/MidiPracticeCard.tsx` (nuevo): tarjeta integrando selector de piano, botón de *Panic*, teclado y visor de notas.
  - `src/lib/layout.ts`, `src/hooks/useCardLayout.ts`, `src/App.tsx`: añadir `'midi'` a `CardId` con **migración segura de layouts persistidos (`v1`)** para rellenar valores por defecto si un usuario ya tiene `CardLayoutMap` guardado en `localStorage` sin esa clave, y opción para mostrar/ocultar la tarjeta desde la barra superior.
- **Criterio de hecho:**
  - [ ] Solicita permiso solo al pulsar "Conectar piano" (nunca al inicio).
  - [ ] Detecta conexión y desconexión USB en caliente sin recargar la página.
  - [ ] Muestra notas pulsadas y pedal de sustain (`CC 64`) en tiempo real.
  - [ ] Migración de `layout.ts` probada sin romper layouts guardados en `localStorage`.
  - [ ] Fallback amigable en navegadores sin Web MIDI (ej. Safari).
  - [ ] Tests unitarios en `src/lib/midi.test.ts` para `Note On`, `Note Off`, `velocity === 0` y `CC 64`.

---

### Fase 2 — Detección de Acordes en Tiempo Real
- **Descripción:** Identificar el acorde que está sonando a partir de las notas activas (físicas + sustain opcional), mostrando el cifrado principal (ej. `Cmaj7`, `Dm7`, `G/B`) y notas componentes.
- **Decisión técnica:** Implementar una **tabla propia ligera** de intervalos en `src/lib/chords.ts` (sin añadir dependencias externas), cubriendo tríadas, séptimas, `sus2`/`sus4`/`add9` e inversiones.
- **Archivos:**
  - `src/lib/chords.ts` (nuevo): normalización de *pitch classes* (`midi % 12`) manteniendo la nota más grave para inversiones (*slash chords*), con ventana de estabilización (~35–50 ms) para evitar parpadeos al arpegiar.
  - `src/components/MidiPracticeCard.tsx`: bloque destacado con el acorde detectado y cifrado alternativo si hay ambigüedad.
- **Criterio de hecho:**
  - [ ] Reconoce tríadas mayores/menores/disminuidas/aumentadas, `sus2`/`sus4` e inversiones con bajo indicado (`X/Y`).
  - [ ] Reconoce cuatríadas (`maj7`, `7`, `m7`, `m7b5`, `dim7`).
  - [ ] Tests unitarios en `src/lib/chords.test.ts` cubriendo inversiones, octavas duplicadas y notas sueltas (< 3 notas distintas no fuerzan acorde).

---

### Fase 3 — Evaluador de Sincronización con el Metrónomo
- **Descripción:** Medir en tiempo real qué tan cerca del pulso (o subdivisión) toca el pianista mientras el metrónomo está activo.
- **Archivos:**
  - `src/worker/protocol.ts`, `src/worker/metronome.worker.ts`: incluir `targetEpochMs` en el mensaje `tick` junto con la información necesaria para distinguir pulso principal vs subdivisión.
  - `src/hooks/useMetronome.ts`, `src/App.tsx`: convertir `targetEpochMs` a `targetTimeMs`, sumar `outputLatency` + offset de calibración y pasarlo al evaluador.
  - `src/lib/rhythmEval.ts` (nuevo): buffer circular de targets emitidos, emparejamiento con onsets MIDI (cluster de ~35 ms tomando el primer `Note On`, ventana acotada `≤ 130 ms`), descarte de notas no evaluables y métricas agregadas (media, desviación estándar, % en rango).
  - `src/components/MidiPracticeCard.tsx`: indicador visual tipo afinador (`-ms` / `0` / `+ms`), contador de precisión (`% in the pocket`) y selector de rejilla evaluada (pulsos principales vs subdivisión activa).
- **Criterio de hecho:**
  - [ ] Feedback visual inmediato en cada ataque cuando el metrónomo está en marcha (incluidos compases silenciados del *Gap Trainer*).
  - [ ] No penaliza múltiples veces las notas simultáneas de un mismo acorde ni infla errores con notas fuera de ventana.
  - [ ] Tolera cambios de BPM en caliente sin desalinear el buffer de targets.
  - [ ] Incluye ajuste de calibración en `ms` y umbrales configurables persistidos en `localStorage`.
  - [ ] Tests unitarios en `src/lib/rhythmEval.test.ts` con timestamps simulados (adelantado, atrasado, acorde arpegiado, notas fuera de ventana y cambios de BPM).

---

### Fase 4 — Historial y Estadísticas de Práctica
- **Descripción:** Guardar el resumen de precisión rítmica al finalizar cada sesión de evaluación MIDI y mostrar la evolución junto a las estadísticas existentes.
- **Definición de sesión de evaluación:** Intervalo entre `start` y `stop` del metrónomo con al menos un puerto MIDI conectado y un mínimo de onsets evaluados (p. ej. `≥ 4`), evitando guardar arranques accidentales o sesiones vacías.
- **Archivos:**
  - `src/lib/practiceDb.ts`, `src/lib/practiceStats.ts`: migración en Turso WASM para guardar métricas MIDI (`avg_offset_ms`, `std_dev_ms`, `accuracy_pct`, `notes_evaluated`, `bpm`, `repertoire_item_id`).
  - `src/components/PracticeStatsCard.tsx`, `src/components/RepertoireCard.tsx`: mostrar precisión media reciente o por pieza estudiada.
- **Criterio de hecho:**
  - [ ] Migración segura en `practiceDb.ts` sin romper sesiones existentes en OPFS/WASM.
  - [ ] Resumen guardado automáticamente al detener el metrónomo tras una sesión válida.
  - [ ] Tests actualizados en `src/lib/practiceDb.test.ts` y `src/lib/practiceStats.test.ts`.

---

## 3. Estrategia de testing
- **Lógica pura desacoplada:** `parseMidiMessage`, `detectChord` y `evaluateRhythm` deben ser funciones puras que reciban timestamps y estado por parámetro para testearlas de forma determinista en Vitest.
- **Entorno `jsdom`:** `jsdom` no implementa `navigator.requestMIDIAccess`. Los tests de `useMidiInput` y `MidiPracticeCard` inyectarán un mock ligero de `MIDIAccess` / `MIDIInput` con emisión controlada de `MIDIMessageEvent` y `onstatechange`.
