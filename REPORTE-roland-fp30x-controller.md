# Reporte de revisión: `RolandFP30xController` → `metronomo-fito` (v3)

> Fecha: 30 de diciembre de 2026  
> Proyecto revisado: `/Volumes/SSD Samsung MAC/DEV SSD/NUEVA GENERACION/fp30x-studio/roland fp30x controller-aortegacampanillas/RolandFP30xController`  
> Licencia origen: **MIT**  
> Proyecto destino: `/Volumes/SSD Samsung MAC/DEV SSD/NUEVA GENERACION/metronomo-fito`

## 1. Resumen ejecutivo

`RolandFP30xController` es una aplicación de escritorio (Python / PySide6 / `mido` / `python-rtmidi`, licencia **MIT**, publicada en Microsoft Store como *PianoPilot for FP-30X*) dedicada a controlar el **Roland FP-30X** por USB MIDI o Bluetooth MIDI. Mientras `fp30x-studio` se centra en captura y análisis de interpretación, `RolandFP30xController` resuelve la **capa de control bidireccional por SysEx (`DT1`/`RQ1`) y el catálogo real de 153 sonidos**, combinando el manual oficial (`FP-30X_MIDI_Imple_eng01_W.pdf`) con ingeniería inversa y pruebas reales contra *Roland Piano App 1.5.9* y el hardware del piano.

Esta **versión v3** incorpora la decisión de **confiar e importar íntegramente los 153 sonidos y las 9 categorías de `RolandFP30xController`** para probarlos todos en el piano real (respaldado por la auditoría del historial Git del proyecto origen), manteniendo las salvaguardas técnicas sobre nuestro pipeline en `src-tauri/src/midi.rs`, `src/platform/`, `src/hooks/useMidiInput.ts` y `src/components/MidiSoundDrawer.tsx`.

---

## 2. Estado actual verificado vs. oportunidades reales

| Área | Estado real verificado en `metronomo-fito` | Estado real en `RolandFP30xController` | Veredicto (v3) |
| --- | --- | --- | --- |
| **Catálogo de sonidos** | 56 tonos en 3 grupos (`Piano`, `E.Piano`, `Other`) en `src/lib/rolandFp30x.ts`. | **153 sonidos en 9 categorías** (`Piano` [8], `E.Piano` [7], `Organ` [13], `Strings` [8], `Pad` [7], `Synth` [3], `Other` [6], `Drums` [9], `GM2` [92]) con `0` colisiones `(msb, lsb, pc)` y alineados empíricamente con *Roland Piano App* (ver §4.3). | **Traer los 153 sonidos completos y probarlos todos** (+ barra probadora `◀ / ▶ / Probar nota`) |
| Soporte SysEx en transporte | **Tauri/Rust YA soporta SysEx** (`Ignore::None` en `src-tauri/src/midi.rs:161` y `supportsSysEx: () => true` en `src/platform/tauri/midiAdapter.ts:52`). Solo **Web** fuerza `supportsSysEx: () => false` (`src/platform/web/midiAdapter.ts:73`). | Usa `rtmidi` nativo con SysEx completo. | En Tauri funciona ya; en Web pedir `{ sysex: true }` con fallback automático a `{ sysex: false }` |
| Estrategia de cambio de sonido | Envía `CC0 → CC32 → PC` en bucle sin pausa (`0 ms`), sin `DT1` ni *latch*. | **Doble vía probada en hardware:** `DT1 01 00 02 07` para las 7 categorías principales (`52` tonos) y `CC0 → [20 ms] → CC32 → [20 ms] → PC → [80 ms] → latch NoteOn/Off(60, vel=1)` para `Drums` (`9`) y `GM2` (`92`). | **Alta prioridad** (adoptar la misma estrategia dual) |
| Handshake + motor `DT1`/`RQ1` | No implementado. | `app_connect_handshake()` (`01 00 03 06 = 01`), constructores `DT1`/`RQ1` y `dt1_decoder.py` puro. *(Su `sysex_parser.py` no valida el checksum).* | **Alta prioridad** (añadiendo validación de checksum y framing `F0..F7`) |
| *Piano Settings* | No disponibles. | Master Volume DT1 (`0..100`, **mueve LEDs del panel**), Key Touch (`0..5`), Brilliance (`-1..+1`), Ambience (`0..10`), Master Tuning continuo (`415.3–466.2 Hz`). | **Alta prioridad** |
| Transposición | `useMidiSoundState.ts:115` envía `RPN 0,2` al Canal 4 (solo afecta notas MIDI entrantes a esa parte, no al teclado físico). | Distingue `DT1 keyTranspose` (`-6..+5`, teclado físico) y `Universal Realtime Coarse Tuning` (`7F 7F 04 04`, `-24..+24`, generador global). | **Alta prioridad** |
| Modos `Single/Split/Dual/Twin` | Solo canal único. | Modo (`02 00`), tonos por capa (`02 07 / 0A / 0D`), split point (`02 01`), balances (`02 03 / 05` + `CC#7` en ch `2` y `4`), octavas (`02 02 / 16 / 04 / 17`), Twin (`02 06`). | **Media–Alta** |
| Emparejado de puertos In/Out | `useMidiInput.ts:154,253` exige igualdad exacta `o.name === input.name`. | `_match_input_port_name` tolera sufijos numéricos de Windows WinMM (`Roland Digital Piano 0` vs `1`) y sufijos `Bluetooth`. | **Quick win** |
| Metrónomo interno del FP-30X | Solo metrónomo local de la app. | Start/Stop, BPM (`10..500`), volumen (`0..10`), timbre, compás (`BEAT_TABLE` corregida `0..5`) y patrón (`0..7`). | **Media** (modo opcional) |

---

## 3. Mapa de oportunidades priorizado

| Prioridad | Origen en `RolandFP30xController` | Qué aporta a `metronomo-fito` | Archivos objetivo | Esfuerzo |
| --- | --- | --- | --- | --- |
| **Alta (Tanda 1)** | `midi/tone_catalog.py` + `ui/widgets/tone_picker.py` + `ui/i18n.py` | **Catálogo completo de los 153 sonidos en sus 9 categorías** (`Piano`, `Piano eléctrico`, `Órgano`, `Cuerdas`, `Pad`, `Sintetizador`, `Otros`, `Batería`, `GM2`) + **Probador rápido** (`Categoría` + `Combobox` + `◀ Anterior` / `Siguiente ▶` + `Probar nota`) | `src/lib/rolandFp30x.ts`, `src/components/MidiSoundDrawer.tsx` | Bajo–Medio |
| **Alta (Tanda 1)** | `midi/messages.py` + `midi/dt1_decoder.py` + `ui/main_window.py` | Motor puro **Roland SysEx (`DT1`/`RQ1`)** con checksum, handshake `01 00 03 06 = 01` y **envío dual de tonos** (`DT1 01 00 02 07` para categorías `0..6`; `CC0/CC32/PC` espaciado `20 ms` + *latch* `80 ms` para `Drums`/`GM2` y fallback sin SysEx) | Nuevo `src/lib/rolandSysex.ts`, `src/lib/midiOut.ts`, `src/hooks/useMidiInput.ts`, `src/platform/web/midiAdapter.ts` | Medio |
| **Alta (Tanda 1)** | `tests/test_match_input_port_name.py` | Emparejado flexible de puertos In/Out (Windows WinMM `0/1` y `Bluetooth`) | `src/hooks/useMidiInput.ts` | Bajo |
| **Alta (Tanda 2)** | `midi/messages.py` (bloque `01 00 02 xx` y Universal RT) | ***Piano Settings* + Transposición global real:** Master Volume con LEDs (`02 13`), Key Touch (`02 1D`), Brilliance (`02 1C`), Ambience (`02 1A`), Master Tuning (`02 18`) y Coarse Tuning / Key Transpose | `src/lib/rolandSysex.ts`, `src/hooks/useMidiSoundState.ts`, `src/components/MidiSoundDrawer.tsx` | Medio |
| **Media–Alta (Tanda 3)** | `midi/messages.py` + `ui/tabs/tones_tab.py` + `midi/presets.py` | **Modos `Single / Split / Dual / Twin Piano`** (tonos por capa, split point `F#3`, balances `9:9` con refuerzo `CC#7` en ch `2` y `4`, octavas por capa) + presets multicapa | `src/lib/rolandSysex.ts`, `src/lib/rolandFp30x.ts`, `src/components/MidiSoundDrawer.tsx` | Medio–Alto |
| **Media (Tanda 4)** | `midi/messages.py` + `ui/tabs/metronome_tab.py` | **Control opcional del metrónomo interno del FP-30X** y escucha pasiva del botón físico (`01 00 01 0F`) | `src/lib/rolandSysex.ts`, `src/components/MetronomePanel.tsx` | Medio |

---

## 4. Especificación técnica verificada (SysEx, Catálogo de 153 sonidos y MIDI)

### 4.1. Trama Roland SysEx (`DT1` / `RQ1`) y diferencia `mido` vs Web MIDI / `midir`

```text
F0  41  10  00 00 00 28  <CMD>  <ADDR×4>  <DATA…>  <CHK>  F7
│   │   │   └─────────┘  │     └───────┘           │      └── Fin SysEx (incluido en Web MIDI y midir)
│   │   │   Model ID     │     4 bytes             Roland checksum
│   │   Device ID=0x10   │
│   ROLAND_ID=0x41       RQ1=0x11 / DT1=0x12
└── Inicio SysEx (incluido en Web MIDI y midir; mido lo omite en msg.data)
```

- **Diferencia de índices al portar desde Python:** en `mido`, `msg.data` **no incluye** `0xF0` ni `0xF7` (`_ADDR_OFFSET = 7`). En **Web MIDI** (`Uint8Array`) y **`midir` en Rust** (`Vec<u8>`), `0xF0` (índice `0`) y `0xF7` (último byte) **sí van incluidos**, por lo que `ADDR` empieza en `data[8..12]`, `DATA` va en `data[12 .. data.length - 2]` y `CHK` es `data[data.length - 2]`.
- **Checksum Roland (enviar y validar al recibir):**
  - Cálculo: `(128 - (sum(addr_and_data) % 128)) % 128`
  - Validación entrante (obligatoria en nuestra app, sobre todo por BLE): `rolandChecksum(payload) === chk` y todos los bytes del payload `< 0x80`.

### 4.2. Handshake obligatorio al conectar

1. Abrir salida y entrada MIDI.
2. Enviar **handshake `connection`**: `DT1` a `01 00 03 06` con dato `[0x01]` (`F0 41 10 00 00 00 28 12 01 00 03 06 01 75 F7`). Sin él, el FP-30X ignora `DT1` de volumen maestro y metrónomo.
3. Esperar **`≥ 200 ms`** tras activar el listener de entrada y enviar los `RQ1` iniciales espaciados **`≥ 20 ms`** entre sí.

### 4.3. Los 153 sonidos de `RolandFP30xController` y cómo enviarlos y probarlos todos

La auditoría del historial Git del proyecto (`commits 8de07523` *"Align piano bank tones with app capture"* y `cd80c79b` *"Fix tone mapping and split balance sync"*) confirma **por qué `tone_catalog.py` está organizado así**: el autor ajustó las categorías e índices internos contrastando capturas y trazas reales de *Roland Piano App* con el FP-30X físico, eliminando duplicados de `(msb, lsb, pc)` (las **153 tuplas `(msb, lsb, pc)` son 100 % únicas**).

#### Desglose exacto del catálogo (`153` sonidos en `9` categorías)

| `cat_idx` | Categoría (`id`) | Etiqueta ES (`i18n.py`) | Cantidad | Vía de envío en `RolandFP30xController` | Ejemplos en el catálogo |
| --- | --- | --- | --- | --- | --- |
| `0` | `Piano` | Piano | **8** (`0..7`) | `DT1 01 00 02 07` `[0, 0, idx]` *(fallback Bank+PC)* | *Concert Piano*, *Ballad Piano*, *Mellow Piano*, *Bright Piano*, *Upright Piano*, *Rock Piano* |
| `1` | `E.Piano` | Piano eléctrico | **7** (`0..6`) | `DT1 01 00 02 07` `[1, 0, idx]` *(fallback Bank+PC)* | *1976SuitCase*, *Wurly 200*, *Phase EP Mix*, *80's FM EP*, *Clav.*, *Vibraphone*, *Celesta* |
| `2` | `Organ` | Órgano | **13** (`0..12`) | `DT1 01 00 02 07` `[2, 0, idx]` *(fallback Bank+PC)* | *B.Organ Slow*, *Combo Jz.Org*, *Gospel Spin*, *Pipe Organ*, *ChurchOrgan1/2*, *Accordion 1* |
| `3` | `Strings` | Cuerdas | **8** (`0..7`) | `DT1 01 00 02 07` `[3, 0, idx]` *(fallback Bank+PC)* | *Epic Strings*, *Rich Strings*, *SymphonicStr1/2*, *Orchestra*, *String Trio*, *Harpiness*, *OrchestraBrs* |
| `4` | `Pad` | Pad | **7** (`0..6`) | `DT1 01 00 02 07` `[4, 0, idx]` *(fallback Bank+PC)* | *Super SynPad*, *Choir Aahs 1/2*, *D50 StackPad*, *JP8 Strings*, *Soft Pad*, *Solina* |
| `5` | `Synth` | Sintetizador | **3** (`0..2`) | `DT1 01 00 02 07` `[5, 0, idx]` *(fallback Bank+PC)* | *Super Saw*, *Trancy Synth*, *Flip Pad* |
| `6` | `Other` | Otros | **6** (`0..5`) | `DT1 01 00 02 07` `[6, 0, idx]` *(fallback Bank+PC)* | *Jazz Scat*, *Comp'd JBass*, *Nylon-str.Gt*, *Steel-str.Gt*, *AcousticBass*, *A.Bass+Cymbl* |
| `7` | `Drums` | Batería (`MSB 120`) | **9** | **Bank+PC espaciado + Latch** en Canal 4 | *Standard Set*, *Room Set*, *Power Set*, *Electric Set*, *Analog Set*, *Jazz Set*, *Brush Set*, *Orchestra Set*, *SFX Set* |
| `8` | `GM2` | GM2 (`MSB 121`) | **92** | **Bank+PC espaciado + Latch** en Canal 4 | *Piano 1..3w*, *Honky-tonk*, *Vintage EP*, *EP Legend*, *Harpsi.*, *Music Box*, *Marimba*, *Santur*, *Bandoneon*, *Ukulele*, *Mandolin*, *Clean/Jazz/Overdrive Gt*, *Fretless/Slap/Synth Bass*, *Violin*, *Viola*, *Cello*, *Contrabass*, *Tremolo Str.* |

> **Compatibilidad de IDs:** conservando los `id` existentes (`fp30x-concert-piano`, `fp30x-1976-suitcase`, `fp30x-accordion`, etc.) para los 52 tonos principales, ningún favorito ni `RolandSoundPreset` guardado en `localStorage` se rompe. *(Nota: si además se quieren conservar los 4 tonos extra del PDF oficial —Ragtime Piano, Magical Piano, Harpsichord, Harpsi 8'+4'— basta marcarlos con `usesBankProgram: true` al final o fuera del índice `DT1` para no desplazar ningún `tone_dt1_encoding`).*

#### Flujo exacto de cambio de sonido (doble vía de `main_window.py`)

1. **Tonos de categorías `0..6` (52 tonos) cuando SysEx está activo:**
   - Enviar `DT1` a `01 00 02 07` con `[cat_idx, Math.floor(num / 128), num % 128]`. Cambia el sonido del teclado físico al instante sin nota de enganche.
   - Al recibir `DT1 01 00 02 07` entrante desde el piano, sincronizar `activeToneId` con la tabla inversa `(cat_idx, num) → tone`.
2. **Tonos `Drums` (`MSB 120`) y `GM2` (`MSB 121`) — o cualquier tono cuando SysEx no esté disponible en navegador:**
   - Cancelar cualquier timer pendiente de un cambio de tono anterior (evita entrelazar mensajes al pulsar `Siguiente ▶` muy rápido).
   - `t = 0 ms`: `CC#0` (`msb`) en `outputChannel` (por defecto Canal `4`).
   - `t = 20 ms`: `CC#32` (`lsb`) en `outputChannel`.
   - `t = 40 ms`: `Program Change` (`pc - 1`) en `outputChannel`.
   - `t = 120 ms` (`+80 ms` tras `PC`): *latch* `[NoteOn(ch, 60, 1), NoteOff(ch, 60, 0)]` para que el FP-30X enganche el nuevo sonido sin esperar a pulsar una tecla física.

#### UX en `MidiSoundDrawer.tsx` para probar cómodamente los 153 sonidos

Para no tener que abrir y hacer scroll en un desplegable 153 veces seguidas, conviene acompañar el `Combobox` actual con:
- **Selector de categoría** (`StudioSelect` sobre `@ui-sdk/react/select`): `Todas (153)` + las 9 categorías con su conteo; al elegir una categoría concreta, selecciona y envía automáticamente su primer sonido (igual que `TonePicker` en `RolandFP30xController`).
- **Buscador `Combobox`** filtrado por la categoría activa.
- **Barra probadora rápida:** botones **`◀ Sonido anterior`** y **`Siguiente sonido ▶`** (recorren los 153 tonos o la categoría filtrada enviándolos al instante), contador `N / Total · Categoría` con badge `DT1` o `Bank+PC`, y botón **`Probar nota`** (`sendNotePing` en `outputChannel`: nota `60` `Do4` para sonidos melódicos y nota `38` `Caja` para sets de `Batería`).

### 4.4. *Piano Settings* y los 3 mecanismos de transposición

| Parámetro | Dirección / Trama | Bytes | Rango / Codificación | Notas verificadas |
| --- | --- | --- | --- | --- |
| `masterVolume` | `DT1/RQ1 01 00 02 13` | 1 | `0..100` | **Actualiza los LEDs del panel físico** (a diferencia de Universal RT `F0 7F 7F 04 01 00 vv F7`). Ignorar ecos `DT1` entrantes durante `1.5 s` tras mover el slider. |
| `keyTouch` | `DT1/RQ1 01 00 02 1D` | 1 | `0..5` | `0` Fix, `1` Super Light, `2` Light, `3` Medium (defecto), `4` Heavy, `5` Super Heavy |
| `brilliance` | `DT1/RQ1 01 00 02 1C` | 1 | `64 + v` (`v ∈ -1..+1`) | `-1`, `0`, `+1` |
| `ambience` | `DT1/RQ1 01 00 02 1A` | 1 | `0..10` | Profundidad de ambiente |
| `headphones3DAmbience` | `DT1/RQ1 01 00 02 1B` | 1 | `0..1` | `headphonesConnection` se puede leer en `01 00 01 10` |
| `masterTuning` | `DT1/RQ1 01 00 02 18` | 2 | `raw = round(hz * 10 - 4144)` | `[raw >> 7, raw & 0x7F]`, `raw ∈ 9..518` ↔ `415.3..466.2 Hz` (`440.0 Hz` = `256`) |
| `keyTransposeRO` / `WO` | `RQ1 01 00 01 01` / `DT1 01 00 03 07` | 1 | `64 + semitones` (`-6..+5`) | Transpone el **teclado físico** (según `transposeMode` `01 00 02 1E`: `0` Kbd+Song, `1` Kbd, `2` Song) |
| Master Coarse Tuning | `F0 7F 7F 04 04 00 <64+st> F7` | SysEx | `-24..+24` | Offset global de pitch del motor de sonido (afecta teclado físico + partes MIDI) |
| `RPN 0,2` (actual en nuestra app) | `CC101=0, CC100=2, CC6=64+st` | CC | `-24..+24` | Solo transpone la **parte MIDI de ese canal** (ej. Canal 4 para replay), **no** lo que el usuario toca localmente en el piano |

### 4.5. Modos de teclado (`Single / Split / Dual / Twin`)

| Parámetro | Dirección | Bytes | Rango / Codificación |
| --- | --- | --- | --- |
| `keyboardMode` | `01 00 02 00` | 1 | `0` Single, `1` Split, `2` Dual, `3` Twin Piano |
| `splitPoint` | `01 00 02 01` | 1 | Nota MIDI `0..127` (defecto app Roland: `54` = `F#3`) |
| `splitOctaveShift` (mano izq.) | `01 00 02 02` | 1 | `64 + octava` (`-3..+3`) |
| `splitRightOctaveShift` (mano der.) | `01 00 02 16` | 1 | `64 + octava` (`-3..+3`) |
| `splitBalance` | `01 00 02 03` | 1 | Panel `0..18` (centro `9` = `9:9`), byte `64 + (v - 9)` (+ refuerzo `CC#7` en ch `2` izq. y ch `4` der.) |
| `dualTone1OctaveShift` (tono 1) | `01 00 02 17` | 1 | `64 + octava` (`-3..+3`) |
| `dualOctaveShift` (tono 2) | `01 00 02 04` | 1 | `64 + octava` (`-3..+3`) |
| `dualBalance` | `01 00 02 05` | 1 | Panel `0..18` (centro `9` = `9:9`), byte `64 + (v - 9) * 3` (+ refuerzo `CC#7` en ch `4` y ch `2`) |
| `twinPianoMode` | `01 00 02 06` | 1 | `0` Pair, `1` Individual |
| `toneForSingle` / `Split` / `Dual` | `02 07` / `02 0A` / `02 0D` | 3 | `[cat_idx (0..6), num >> 7, num & 0x7F]`; en Split Left / Dual Layer 2 limitar o redirigir `GM2`/`Drums` por `CC0+CC32+PC` en Canal `2` |

### 4.6. Metrónomo interno del FP-30X (con corrección empírica de `metronomeBeat`)

| Parámetro | Dirección | Bytes | Valores verificados |
| --- | --- | --- | --- |
| `metronomeStatus` | `01 00 01 0F` | 1 (R) | `0` off, `1` on (**el piano envía DT1 espontáneo** al pulsar el botón físico) |
| `metronomeSwitch` | `01 00 03 1A` | 1 (W) | `0` Off, `1` On (preferible al toggle `01 00 05 09` porque es idempotente) |
| `sequencerTempoRO` / `WO` | `01 08` (R) / `03 09` (W) | 2 | `[bpm >> 7, bpm & 0x7F]`, rango `10..500` |
| `metronomeVolume` | `01 00 02 21` | 1 | `0` silenciado, `1..10` |
| `metronomeTone` | `01 00 02 22` | 1 | `0` Click, `1` Electronic, `2` Voice-JP, `3` Voice-EN |
| `metronomePattern` | `01 00 02 20` | 1 | `0` Off, `1` `♫`, `2` `♪♪♪₃`, `3` `♫₂`, `4` `♬`, `5` `♬₃`, `6` `♩`, `7` `♪` |
| `metronomeBeat` | `01 00 02 1F` | 1 | En `ui/tabs/metronome_tab.py:48-58` comprobaron que los presets reales son **`0 = 0/4`, `1 = 2/4`, `2 = 3/4`, `3 = 4/4` (defecto), `4 = 5/4`, `5 = 6/4`** (contradice `midi_reference.md` §5.2, donde `2` hacía sonar `3/4`). |

---

## 5. Salvaguardas arquitectónicas para `metronomo-fito`

1. **No copiar el polling continuo de `2.5 s` durante la práctica:**
   - `main_window.py` envía 23 `RQ1` cada `2.5 s` (~460 ms de tráfico SysEx). En BLE MIDI eso metería jitter en los `Note On` que evalúan `useMidiRhythmEval` y `useMidiStumbles`.
   - En `metronomo-fito`, consultar con `RQ1` **solo al conectar**, al abrir `MidiSoundDrawer` (si el metrónomo no está corriendo) o mediante un botón manual *"Sincronizar con el piano"*, escuchando pasivamente el resto del tiempo.
2. **Aislar SysEx entrante de `timingLattice` y del pipeline musical (`useMidiInput.ts`):**
   - Actualizar `lastMessageAtMs` al recibir un `DT1` válido (sirve de *heartbeat* frente al Auto-Off BLE).
   - **Nunca** pasar paquetes SysEx a `recordTimingLatticeSample` (respuestas espaciadas a `20 ms` — múltiplo de `5 ms` — causarían un falso positivo `ble-5ms` en USB) ni a `onMidiEvent`.
3. **Permiso SysEx resiliente en Web MIDI (`src/platform/web/midiAdapter.ts`):**
   - Intentar `navigator.requestMIDIAccess({ sysex: true })` primero; si el navegador lo rechaza (`SecurityError` / `NotAllowedError`), reintentar automáticamente `{ sysex: false }` para no bloquear la conexión MIDI y degradar con elegancia a `Bank+PC + latch`.

---

## 6. Roadmap sugerido de integración

1. **Tanda 1 — Los 153 sonidos, protocolo `DT1`/`Bank+PC` y Probador en `MidiSoundDrawer`**
   - Portar los **153 sonidos y 9 categorías** de `tone_catalog.py` a `src/lib/rolandFp30x.ts` (preservando IDs existentes).
   - Crear `src/lib/rolandSysex.ts` (checksum, `buildRolandDt1`, `buildRolandRq1`, `buildAppConnectHandshake`, `buildToneForSingleSet/Read`, `parseRolandDt1`) + tests unitarios.
   - Conectar en `useMidiInput.ts` y `web/midiAdapter.ts` el handshake al conectar, el envío dual (`DT1 01 00 02 07` para categorías `0..6` y `CC0 → 20ms → CC32 → 20ms → PC → 80ms → latch` para `Drums`/`GM2`), la sincronización `DT1` entrante y el match flexible de puertos In/Out.
   - Actualizar `MidiSoundDrawer.tsx` con filtro de las 9 categorías, buscador de los 153 sonidos y barra probadora **`◀ Anterior` / `Siguiente ▶` / `Probar nota`** para auditarlos todos en el FP-30X.

2. **Tanda 2 — *Piano Settings* y transposición global en `MidiSoundDrawer`**
   - Añadir **Master Volume (`0..100` con LEDs)**, **Key Touch (`0..5`)**, **Brilliance (`-1..+1`)**, **Ambience (`0..10`)**, **Master Tuning continuo (`415.3–466.2 Hz`)** y **Transposición global** (`Universal RT` / `keyTransposeWO`), con lectura inicial `RQ1` bajo demanda y supresión de eco (`1.5 s`).

3. **Tanda 3 — Modos `Single / Split / Dual / Twin` y Presets multicapa**
   - Integrar selector `Single / Split / Dual / Twin`, punto de Split (`F#3`), balances `9:9` (`DT1` + `CC#7` en canales `2` y `4`) y octavas por capa, extendiendo `RolandSoundPreset` de forma retrocompatible.

4. **Tanda 4 — Metrónomo interno opcional del FP-30X**
   - Añadir opción *"Sonar en el metrónomo interno del FP-30X"* en `MetronomePanel.tsx` usando la tabla empírica `0..5` (`0/4..6/4`) y sincronización pasiva con el botón físico (`01 00 01 0F`).
