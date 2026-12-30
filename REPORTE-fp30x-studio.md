# Reporte de revisión: `fp30x-studio` → `metronomo-fito` (v3)

> Fecha: 30 de diciembre de 2026  
> Proyecto revisado: `/Volumes/SSD Samsung MAC/DEV SSD/NUEVA GENERACION/fp30x-studio/fp30x-studio`  
> Proyecto destino: `/Volumes/SSD Samsung MAC/DEV SSD/NUEVA GENERACION/metronomo-fito`

## 1. Resumen ejecutivo

`fp30x-studio` es una suite orientada específicamente al **Roland FP-30X** en macOS que combina captura nativa en C (CoreMIDI) con análisis matemático y musical en Python. Aunque su stack no coincide con el nuestro (React 19 / TypeScript + Tauri / Rust + Turso WASM/OPFS), contiene **hallazgos empíricos del hardware del FP-30X, métricas de telemetría MIDI y algoritmos puros** que encajan de forma natural con la arquitectura local-first de `metronomo-fito`.

Esta segunda versión del reporte cruza cada hallazgo con la implementación real actual de `metronomo-fito` (`src-tauri/src/`, `src/platform/`, `src/hooks/` y `src/lib/`), incorporando salvaguardas técnicas críticas y nuevas oportunidades de alto impacto.

---

## 2. Mapa de oportunidades (ordenado por prioridad e impacto)

| Prioridad | Origen en `fp30x-studio` | Qué aporta | Archivos objetivo en `metronomo-fito` | Esfuerzo |
| --- | --- | --- | --- | --- |
| **Alta** | `docs/capture-timing.md`, `native/fp30x_capture.c` | Anclaje del `stamp` de `midir` (host time mach en µs) con offset constante a `clock::now_ms()` | `src-tauri/src/midi.rs`, `src-tauri/src/clock.rs` | Bajo |
| **Alta** | `docs/capture-timing.md`, `take_analysis.py` (`timing_lattice`) | Auto-detección empírica de rejilla BLE de **5 ms** (≥ 99 %, **requiere §3.1 primero**), ajuste de debounce de acordes y aviso UX BLE vs USB-B | `src/hooks/useMidiInput.ts`, `src/components/ScoreStaffPanel.tsx`, `src/components/MidiPracticeCard.tsx` | Bajo |
| **Alta** | `fp30x_studio/watch.py` | Detección de **"conexión fantasma" BLE** tras el Auto-Off (30 min) del FP-30X y limpieza de notas colgadas | `src/hooks/useMidiInput.ts`, `src/components/MidiPracticeCard.tsx` | Bajo |
| **Alta** | `fp30x_studio/fpn.py`, `fp30x_studio/slicekit.py` | **Replay retrospectivo (últimos 60 s)** programado en Rust (`midi_play_sequence`) hacia el FP-30X con *Chase Events* de `CC64` y aislamiento de estado | Nuevo `src/lib/midiReplayBuffer.ts`, `src/hooks/useMidiRetrospectiveReplay.ts`, `src-tauri/src/midi.rs`, `src/components/MidiPracticeCard.tsx` | Medio |
| **Alta** | `fp30x_studio/stumbles.py` | Detección de 4 tipos de tropezones técnicos (`grab`, `double`, `brush`, `hesitation`) con umbrales escalables por BPM | Nuevo `src/lib/stumbles.ts`, `src/hooks/useMidiStumbles.ts`, resumen de sesión | Medio |
| **Media** | `docs/HANDS-findings.md`, `fp30x_studio/hands.py`, `viz/staff.py` | Split de manos configurable (**E4 = 64** / `C4 = 60` / `Auto` mediana) + armadura de tonalidad vinculada al Repertorio | `src/lib/staffNotation.ts`, `src/components/ScoreStaffPanel.tsx`, `src/lib/repertoire.ts` | Bajo–Medio |
| **Media** | `docs/connecting-the-piano.md` | Guía contextual con las 4 trampas reales al conectar el FP-30X en macOS | Popover/modal de ayuda en `src/components/MidiPracticeCard.tsx` | Bajo |
| **Media** | `docs/performance-and-pipeline.md` | Guardar tipo de transporte (`'usb' \| 'ble-5ms' \| 'web'`) en cada sesión para no mezclar métricas con distinta resolución temporal | `src/lib/practiceDb.ts`, `src/hooks/useMidiRhythmEval.ts` | Bajo |
| **Media** | `fp30x_studio/segment.py`, `performance.py` | **Ratio de tiempo activo real** al teclado (`GAP_S = 4.0 s`) dentro de cada Pomodoro | `src/hooks/usePracticeTimer.ts`, `src/lib/practiceDb.ts`, `src/components/PracticeStatsCard.tsx` | Bajo–Medio |
| **Media** | `fp30x_studio/performance.py` | Soporte de pedales **sostenuto (`CC66`)** y **una corda (`CC67`)** (hoy ignorados en `midi.ts`) | `src/lib/midi.ts`, `src/components/ScoreStaffPanel.tsx` | Bajo |
| **Baja–Media** | `fp30x_studio/take_analysis.py` | Métricas de velocidad de ataque (regularidad dinámica), *release velocity* y legato real | `src/lib/midi.ts`, `src/hooks/useMidiRhythmEval.ts` | Bajo |
| **Baja (futuro)** | `fp30x_studio/identify/`, `motifs.py` | Identificación en vivo por n-gramas de intervalos (`RegisterLine` skyline) | Sugerencia automática de `study_topic` contra `src/lib/repertoire.ts` | Alto |

---

## 3. Análisis técnico detallado y cómo aplicarlo

### 3.1. Timestamps de driver MIDI en Tauri/Rust (`src-tauri/src/midi.rs`) — *corregido según `midir 0.10.4`*

- **Situación actual en `metronomo-fito`:**
  - `src-tauri/src/clock.rs` define un único `START_INSTANT: OnceLock<Instant>` compartido por `audio.rs` (`NativeAudioTick.target_native_ms`) y `midi.rs` (`NativeMidiMessage.native_ms`), y `src/platform/tauri/midiAdapter.ts` lo traduce al reloj del frontend con `nativeMsToPerfMs()`.
  - En `src-tauri/src/midi.rs` (líneas 151–157), el callback de `midir` ignora `stamp` y llama a `clock::now_ms()`.
  - A diferencia del loop Python de `fp30x-studio` (`time.sleep(0.002)`), el callback de `midir` ya corre en el hilo de alta prioridad de CoreMIDI, por lo que **no sufre el piso de 2 ms de polling**, pero sí el pequeño jitter de planificación entre la estampación del driver y la ejecución del callback.
- **Comportamiento real de `midir 0.10.4` (corrección respecto a v2):**
  - Inspeccionado en `midir-0.10.4/src/backend/coremidi/mod.rs` (líneas 95–105):
    ```rust
    let mut timestamp = p.timestamp();
    if timestamp == 0 {
        timestamp = unsafe { external::AudioGetCurrentHostTime() };
    }
    message.timestamp =
        unsafe { external::AudioConvertHostTimeToNanos(timestamp) } as u64 / 1000;
    ```
  - **Dos implicaciones clave:**
    1. `stamp` **es el host time de mach en µs** (tiempo desde el arranque), no un contador relativo a la sesión. En macOS, `std::time::Instant` usa ese mismo reloj base (`CLOCK_UPTIME_RAW`), de modo que el offset respecto a `clock::now_ms()` es **constante**. Basta con anclarlo **una sola vez**; no hace falta ventana deslizante ni re-anclaje tras reposo.
    2. **No es posible contar `ts_zero` usando `midir`**, porque el backend sustituye los ceros por `AudioGetCurrentHostTime()` antes de invocar el callback. (Hacerlo requeriría usar el crate `coremidi` directamente, lo cual no compensa el coste.)
- **Implementación recomendada:**
  1. Calcular un offset constante `anchor_offset_ms = now_ms - (stamp as f64 / 1000.0)` una sola vez (p. ej. al abrir la conexión o en el primer mensaje válido).
  2. Emitir `native_ms = (stamp as f64 / 1000.0) + anchor_offset_ms`: preserva los intervalos exactos del driver CoreMIDI y se mantiene alineado con el dominio temporal de `audio.rs`.

### 3.2. Rejilla de 5 ms en Bluetooth MIDI (`timing_lattice`) y efectos en acordes/ritmo

- **Hallazgo en `fp30x-studio`:** En tomas reales del FP-30X por BLE-MIDI, el enlace Bluetooth entrega paquetes cuantizados a múltiplos exactos de **5 ms**. Un acorde tocado simultáneamente llega como un arpegio escalonado de 5 ms por nota.
- **Impacto directo en nuestro código actual:**
  1. En `src/hooks/useMidiRhythmEval.ts` (líneas 179–210), `shouldClusterOnset` agrupa notas dentro de `CHORD_ONSET_CLUSTER_MS = 35` y evalúa únicamente la primera nota del cluster. Esto ya evita penalizar las notas posteriores del acorde, pero ±5 ms de cuantización base consumen un tercio de `perfectMs = 15` (`src/lib/rhythmEval.ts`).
  2. En `src/components/ScoreStaffPanel.tsx` (línea 30), `CHORD_DISPLAY_DEBOUNCE_MS = 40` queda al límite cuando se toca un acorde amplio de 7–8 notas a dos manos por BLE (`7 × 5 ms = 35 ms`), pudiendo mostrar fugazmente un acorde parcial.
- **Acción sugerida (dependencia: implementar después de §3.1):**
  - **Telemetría `timing_lattice`:** además de inspeccionar si el nombre del puerto incluye `Bluetooth`, observar los últimos intervalos positivos `Δt` entre paquetes (`2 ms ≤ Δt ≤ 45 ms`). Este detector solo es fiable **después** de §3.1, porque con `clock::now_ms()` el jitter del callback difumina la rejilla. Siguiendo el criterio original de `fp30x_studio/take_analysis.py` (`timing_lattice`), si **≥ 99 %** de los intervalos son múltiplos de `5 ms`, marcar la conexión como `transport: 'ble-5ms'`.
  - Cuando `transport === 'ble-5ms'`:
    - Subir automáticamente el debounce visual de acordes de `ScoreStaffPanel` de `40 ms` a `50 ms`.
    - Mostrar un badge informativo discreto (*"BLE · rejilla 5 ms — usa USB-B COMPUTER para máxima precisión"*).

### 3.3. Detección de "conexión fantasma" por Auto-Off del FP-30X (`watch.py`)

- **Hallazgo en `fp30x-studio` (`fp30x_studio/watch.py`):** El FP-30X trae de fábrica un **Auto-Off de 30 minutos** y se apaga sin enviar mensaje MIDI de despedida. En macOS, **CoreMIDI sigue listando `FP-30X MIDI Bluetooth` como presente y conectado** porque el emparejamiento BLE sobrevive al apagado del instrumento.
- **Impacto en `metronomo-fito`:**
  - `midi_list_ports()` en `src-tauri/src/midi.rs` (línea 74) y el polling cada 2 s de `src/platform/tauri/midiAdapter.ts` seguirán reportando `state: "connected"`.
  - Si el piano se apaga o pierde enlace mientras había teclas o sustain (`CC64`) activos, `MidiKeyboardState` conserva notas colgadas indefinidamente.
- **Acción sugerida:**
  - Registrar `lastMessageAtMs` en `useMidiInput.ts`.
  - Si el usuario tiene metrónomo o Pomodoro en marcha sobre BLE y transcurren `> 3 min` sin recibir ningún evento MIDI, pasar el indicador visual a estado **ámbar** (*"Sin actividad MIDI — comprueba si el FP-30X entró en Auto-Off"*) con acción rápida para re-sincronizar / limpiar estado (`panic` + reset de `keyboard`).

### 3.4. Replay retrospectivo de 60 s directo hacia el FP-30X (`fpn.py` + `slicekit.py`)

- **Inspiración en `fp30x-studio`:**
  - Frente al formato pesado `.fpx`, `fp30x_studio/fpn.py` y `player/fpn-player.html` modelan un boceto mínimo como pares emparejados `[onsetMs, durationMs, midi, velocity]` + curva `pedal: [timeMs, cc64]` (cerrando re-ataques *legato* en el nuevo onset como en `performance.py`).
  - `fp30x_studio/slicekit.py` y `segment.py` resuelven el problema clave al recortar una ventana `[t0, t1]`: ***Chase Events* del pedal sustain (`CC64`)** (si el pedal ya estaba pisado antes de `t0`, inyectar ese `CC64` en `t0`; al terminar en `t1` o cancelar, liberar todas las notas activas y enviar `CC64 = 0`).
- **Aplicación ideal en `metronomo-fito` (cero dependencias de audio extra):**
  - Mantener en memoria un **buffer circular de los últimos 60 segundos** de eventos MIDI recibidos.
  - Añadir un control *"Escuchar últimos compases"* (p. ej. últimos 15 s / 30 s / 60 s) que reproduzca el pasaje **de vuelta al propio Roland FP-30X**.
  - **Programación temporal precisa (evitar `setTimeout` en JS):** en `src/platform/tauri/midiAdapter.ts`, `sendFrames` es una llamada IPC independiente (*fire-and-forget*) que introduce jitter en cada nota. Conviene añadir un comando en Rust `midi_play_sequence(events)` con un hilo dedicado usando `std::thread::sleep_until` y cancelación limpia (enviando *All Notes Off* + `CC64 = 0`). En la versión web, `MIDIOutput.send(data, timestamp)` ya soporta envío programado.
  - **Canal y aislamiento durante el replay:**
    - La salida por defecto en `src/lib/rolandFp30x.ts` es el canal 4 (`ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL`), pero lo que se toca entra por el canal 1. Reenviar en el canal original capturado (normalmente canal 1) para no cambiar el timbre.
    - Mientras dure el replay, pausar la grabación del buffer circular, la evaluación rítmica y `stumbles`, para que tocar encima no contamine las métricas.
  - Ventaja: suena directamente con el motor SuperNATURAL real del piano en sus altavoces/auriculares, sin necesitar `fluid-synth` ni samples pesados en la web/app, permitiendo evaluar articulación, dinámica y tempo de forma inmediata.

### 3.5. Detector de tropezones técnicos sin partitura (`stumbles.py`)

`fp30x-studio` nunca etiqueta una disonancia como error (podría ser jazz o cromatismo intencional); detecta únicamente **patrones físicos de corrección** sobre los intervalos `[T1, T2]`:

1. **`grab` (corrección de semitono):** nota muy corta cuya liberación va seguida casi de inmediato por otra nota a 1–2 semitonos sostenida bastante más tiempo (`dur_2 ≥ HOLD_RATIO * dur_1`).
2. **`double` (rebote / doble toque):** la misma tecla re-atacada muy poco después de liberarse, siendo el primer golpe anormalmente corto.
3. **`brush` (roce lateral en acorde):** golpe corto simultáneo a una nota sostenida a 1 semitono de distancia y con velocidad mucho menor.
4. **`hesitation` (duda / reinicio):** pausa muy superior al espaciado inter-onset local seguida de un re-ataque de las mismas alturas recientes.

- **Constantes reales de `stumbles.py` (calibradas para ragtime libre):**
  - `SHORT = 90 ms`
  - `REACH = 220 ms`
  - `HOLD_RATIO = 2.5`
  - `RETRIGGER = 120 ms`
  - `BRUSH_VEL_RATIO = 0.70`
  - `HESITATION_RATIO = 6.0`
  - `HESITATION_MIN = 1.2 s`
- **Ajuste clave para `metronomo-fito`:** con metrónomo activo, semicorcheas a 140 BPM duran ~107 ms, por lo que un `RETRIGGER` fijo de 120 ms marcaría como `double` repeticiones intencionadas. Cuando el metrónomo esté sonando, escalar `SHORT` y `RETRIGGER` en función de `60000 / bpm / subdivisions`.
- **Acción sugerida:**
  - Crear `src/lib/stumbles.ts` (puro, 100 % testeable en Vitest) y `src/hooks/useMidiStumbles.ts`.
  - Exponer una métrica limpia de **"Limpieza técnica"** (p. ej. roces/correcciones por cada 100 notas) junto a las estadísticas de `useMidiRhythmEval` para comprobar si al subir el BPM se mantiene el control técnico.

### 3.6. Mejoras del atril (`staffNotation.ts` + `ScoreStaffPanel.tsx`) y vínculo con `RepertoirePreset`

- **Situación actual en `metronomo-fito`:**
  - `assignClef` en `src/lib/staffNotation.ts` (líneas 161–165) corta de forma fija en `midi >= 60` (C4).
  - `midiToStaffPosition` (líneas 140–159) solo usa `SHARP_MAP` o `FLAT_MAP` global (`♯` vs `♭`), mostrando alteraciones explícitas en todas las teclas negras.
  - `RepertoirePreset` en `src/lib/repertoire.ts` ya guarda por pieza `bpm`, `timeSignature`, `midiToneId` y `midiSoundPresetId`.
- **Hallazgos aplicables de `fp30x-studio`:**
  1. **Punto de división de manos (`HANDS-findings.md`):** En 47 partituras y 5,752 notas reales alineadas, mover el corte fijo de C4 (`60`) a **E4 (`64`)** subió el acierto de manos en **+11 puntos (96.9 %)**. También documentan el modo causal `median` (punto medio entre las medianas móviles de mano izquierda y derecha).
  2. **Deletreo por tonalidad (`fp30x_studio/viz/staff.py`):** Una tabla compacta por armadura (`C`, `G`, `D`, …, `F`, `Bb`, `Eb`, `Ab`, …) permite ocultar alteraciones diatónicas que ya están en la armadura y mostrar `♮` (becuadro) solo cuando una nota contradice la tonalidad.
- **Acción sugerida:**
  - Permitir elegir en `ScoreStaffPanel` el corte de manos (`C4`, `E4` o `Auto`) y una tonalidad/armadura opcional.
  - Añadir campos opcionales `keySignature?: string` y `handSplit?: 'C4' | 'E4' | 'auto'` a `RepertoirePreset` (`src/lib/repertoire.ts`) para que al cargar una pieza de estudio todo el entorno quede listo en un clic.

### 3.7. Guía rápida de conexión del FP-30X (`docs/connecting-the-piano.md`)

Integrar en un popover de ayuda (`?`) dentro de `MidiPracticeCard` los 4 puntos que evitan frustraciones en macOS:
1. **`FP-30X Audio` (Bluetooth)** es solo receptor de audio hacia los altavoces del piano (A2DP sink); no transmite MIDI ni saca audio al Mac.
2. **`FP-30X MIDI` (Bluetooth)** se empareja aparte en **Configuración de Audio MIDI → Ventana → Mostrar Estudio MIDI → icono Bluetooth**.
3. **Cable USB:** usar siempre el puerto cuadrado **USB-B (`COMPUTER`)**, nunca el puerto rectangular USB-A (que es host para memorias USB).
4. **Sin drivers:** macOS no requiere ni usa drivers de Roland para MIDI.

### 3.8. Ratio de tiempo activo al teclado en el Pomodoro (`segment.py`)

- Usando el umbral `GAP_S = 4.0` s de `fp30x_studio/segment.py`, acumular durante un bloque Pomodoro cuántos segundos hubo actividad real de teclado frente a pausas largas (lectura, anotaciones o descanso).
- Guardarlo como metadato opcional de la sesión en `src/lib/practiceDb.ts` para enriquecer `PracticeStatsCard` y `PracticeActivityChart` sin almacenar grabaciones pesadas.

### 3.9. Identificación en vivo de pieza (`identify/` + `motifs.py`) — *futuro*

- Basado en n-gramas de intervalos sobre la voz superior filtrada por mediana móvil (`RegisterLine`, que evita que el bajo se cuele como salto melódico cuando la mano derecha descansa).
- Aplicable a medio/largo plazo si el usuario registra pequeños *incipits* MIDI (10–15 notas) en sus ítems de `repertoire.ts` para auto-seleccionar la pieza activa al empezar a tocar.

### 3.10. Guardar el tipo de transporte en cada sesión (`performance-and-pipeline.md`)

- **Principio en `fp30x-studio`:** *"Nothing is inferred silently"* — las consultas sensibles al timing se niegan a comparar tomas capturadas con relojes de distinta calidad.
- **Acción sugerida:** Persistir `transport: 'usb' | 'ble-5ms' | 'web'` junto al resumen rítmico en `src/lib/practiceDb.ts`. Así, el historial de estadísticas no comparará un `stdDevMs` medido por Bluetooth (cuantizado a 5 ms) con uno medido por USB como si fueran equivalentes.

### 3.11. Pedales ignorados en `src/lib/midi.ts` (`CC66` sostenuto y `CC67` una corda)

- **Situación actual:** `parseMidiMessage` en `src/lib/midi.ts` (líneas 54–67) solo reconoce `CC64` (sustain), `CC0` y `CC32`. Con la pedalera triple del FP-30X (KPD-90), el **sostenuto (`CC66`)** y el **una corda (`CC67`)** se descartan.
- **Efecto:** Cuando se usa sostenuto, `sustainedNotes` y el atril muestran como liberadas notas que siguen sonando.
- **Acción sugerida:** Parsear y tipar `CC66` y `CC67` en `src/lib/midi.ts` (aplicando el principio *"nada se descarta"* de `fp30x-studio`), manteniendo al menos las notas retenidas por `CC66` dentro de `sustainedNotes`.

### 3.12. Métricas de velocidad de ataque, *release velocity* y legato real (`take_analysis.py`)

- **Hallazgo:** `take_analysis.py` trata la velocidad de ataque (*note-on*) y la velocidad de liberación (*release velocity*, que el FP-30X sí envía en el *note-off*) como dos canales distintos. Actualmente `src/lib/midi.ts` descarta la velocidad de liberación.
- **Acción sugerida (útil para escalas y técnica):**
  - Preservar `velocity` en los eventos `noteoff` cuando `command === 0x80`.
  - **Regularidad dinámica:** coeficiente de variación de la velocidad de ataque por bloque.
  - **Legato real:** solapamiento o hueco medio (en ms) entre el *note-off* de una nota y el *note-on* de la siguiente.

---

## 4. Qué NO conviene traer

- **Stack Python (`numpy`, `scipy`, `mido`, `python-rtmidi`, `bleak`):** innecesario teniendo Rust (`midir` + `cpal`) en Tauri y TypeScript en el frontend.
- **`fluid-synth` y `fp30x_studio/synth/`:** el propio FP-30X conectado por MIDI Out reproduce cualquier replay con calidad superior y peso cero en el bundle.
- **Formato `.fpx` y `pipeline/` en disco:** pensado para archivo masivo de tomas largas, fuera del objetivo ágil de sesiones diarias en SQLite/OPFS.
- **Alineación DTW completa y comping multicapa (`align/`, `comp.py`):** propio de una estación de edición/producción, no de un entorno de estudio diario.
- **`viz/groove.py` (espiral de Euler esférica):** visualización artística experimental sin aplicación práctica en el atril.

---

## 5. Hoja de ruta completa por fases

### Fase 0 — UX y ayudas de riesgo cero
*No toca Rust, base de datos ni contratos MIDI existentes.*
1. **Guía rápida de conexión del FP-30X (§3.7)** — `src/components/MidiPracticeCard.tsx`: popover/modal `?` con los 4 errores típicos en macOS (`FP-30X Audio` vs `FP-30X MIDI` en Estudio MIDI, puerto USB-B `COMPUTER` vs USB-A, sin drivers).
2. **Detección de "conexión fantasma" por Auto-Off (§3.3)** — `src/hooks/useMidiInput.ts`, `src/components/MidiPracticeCard.tsx`: registra `lastMessageAtMs`; si hay metrónomo/Pomodoro activo en BLE y pasan >3 min sin mensajes, cambia el badge a ámbar con botón de limpieza (`panic` + reset de `keyboard`).
- **Verificación:** `npm test` + prueba visual apagando/desconectando el piano.

### Fase 1 — Precisión y telemetría MIDI (Tauri + Web)
*Base de timing real; respetar el orden interno (1 → 2 → 3).*
1. **Anclaje constante de `stamp` en `midir` (§3.1)** *(primer paso obligatorio)* — `src-tauri/src/midi.rs`: fija un único `anchor_offset_ms = now_ms - (stamp / 1000.0)` y emite `(stamp / 1000.0) + anchor_offset_ms`.
2. **Detector empírico de rejilla BLE 5 ms (`timing_lattice`, §3.2)** — helper puro + `src/hooks/useMidiInput.ts`, `src/components/ScoreStaffPanel.tsx`: si ≥ 99 % de los intervalos positivos `Δt` (2–45 ms) caen en múltiplos de 5 ms, marca `transport = 'ble-5ms'`, sube `CHORD_DISPLAY_DEBOUNCE_MS` de `40 ms` a `50 ms` y muestra el aviso discreto BLE vs USB-B.
3. **Pedales `CC66` (sostenuto) y `CC67` (una corda) + `release velocity` (§3.11, §3.12)** — `src/lib/midi.ts`, `src/lib/midi.test.ts`: añade `velocity?: number` (opcional) en `noteoff` cuando `0x80` y parsea `CC66`/`CC67` de forma aditiva.
- **Verificación:** `cargo check` (en `src-tauri/`), `npm test`, `npm run typecheck`.

### Fase 2 — Atril inteligente y Repertorio
*Mejora de lectura musical sin tocar Rust ni la BD SQLite.*
1. **Corte de manos configurable (§3.6)** — `src/lib/staffNotation.ts`, `src/components/ScoreStaffPanel.tsx`: permite elegir `C4 (60)`, **`E4 (64)`** (recomendado) o `Auto` (mediana móvil causal de dos manos).
2. **Armadura de tonalidad en el atril (§3.6)** — `src/lib/staffNotation.ts`, `src/components/ScoreStaffPanel.tsx`: oculta alteraciones diatónicas ya presentes en la tonalidad y dibuja `♮` (becuadro) cuando una nota la contradice.
3. **Vínculo con `RepertoirePreset` (§3.6)** — `src/lib/repertoire.ts`: añade campos opcionales `keySignature?` y `handSplit?` (compatibles con `localStorage` existente).
- **Verificación:** tests en `staffNotation.test.ts` + `npm test`.

### Fase 3 — Feedback técnico y métricas de sesión
*Añade analítica sin partitura y persistencia compatible en ambas BDs.*
1. **Detector de tropezones sin partitura (§3.5)** — nuevo `src/lib/stumbles.ts` (+ test) y `src/hooks/useMidiStumbles.ts`: detecta `grab`, `double`, `brush` y `hesitation`, escalando `SHORT` y `RETRIGGER` por `60000 / bpm / subdivisions` cuando el metrónomo está activo.
2. **Métricas de velocidad y legato real (§3.12)** — helper puro o extensión de `src/hooks/useMidiRhythmEval.ts`: regularidad dinámica (CV de velocidad de ataque) y solapamiento/hueco medio entre `noteoff` y siguiente `noteon`.
3. **Ratio de tiempo activo al teclado (§3.8) y `transport` en BD (§3.10)** — `src/platform/types.ts`, `src/lib/practiceDb.ts`, `src-tauri/src/db.rs` y adaptador web Turso: migración `ALTER TABLE ... ADD COLUMN` **nullable** en **ambos** motores para `transport` (`'usb' | 'ble-5ms' | 'web'`) y `activeSeconds` (`GAP_S = 4.0 s`).
- **Verificación:** tests de migración en web y Tauri + `npm test`.

### Fase 4 — Replay retrospectivo de 60 s en el propio FP-30X
*La fase más ambiciosa: requiere hilo de reproducción en Rust.*
1. **Buffer circular de 60 s en memoria (§3.4)** — nuevo `src/lib/midiReplayBuffer.ts` (+ test): guarda `[onsetMs, durationMs, midi, velocity, channel]` y eventos `CC64` de los últimos 60 s; recorta ventanas de 15 s / 30 s / 60 s aplicando *Chase Events* de `CC64` en `t0`.
2. **Reproducción precisa por transporte (§3.4)** — `src-tauri/src/midi.rs`, `src/platform/tauri/midiAdapter.ts`, adaptador web: comando Rust `midi_play_sequence` con `std::thread::sleep_until` y cancelación limpia (*All Notes Off* + `CC64 = 0`); en web usa `MIDIOutput.send(data, timestamp)`.
3. **Aislamiento y UI (§3.4)** — `src/hooks/useMidiRetrospectiveReplay.ts`, `src/components/MidiPracticeCard.tsx`: reenvía en el canal original capturado (ch 1) y pausa la grabación del buffer, la evaluación rítmica y `stumbles` mientras suena el replay.
- **Verificación:** `cargo check` + tests del buffer circular + prueba real escuchando en el FP-30X y cancelando a mitad.

### Fase 5 — Opcional / Futuro
- **Identificación en vivo de pieza (§3.9):** n-gramas de intervalos sobre *skyline* filtrado por mediana móvil (`RegisterLine`) contra pequeños *incipits* en `repertoire.ts` para autocompletar `study_topic`.

---

## 6. Notas de seguridad para no romper contratos existentes

1. **`src/lib/midi.test.ts` (test de `noteoff` exacto):** al añadir *release velocity* en `parseMidiMessage`, usar `velocity?: number` opcional y actualizar el test en el mismo commit.
2. **Doble BD (`src-tauri/src/db.rs` + Turso web):** cualquier campo nuevo en `MidiSessionRow` / `SaveMidiSessionInput` debe entrar como columna nullable con `ALTER TABLE ... ADD COLUMN` en ambos adaptadores.
3. **Contratos aditivos:** nuevos campos en `MidiKeyboardState` (`CC66`/`CC67`) o métodos de replay en `MidiAdapter` deben ser opcionales o con valores por defecto para no romper mocks ni componentes actuales.
