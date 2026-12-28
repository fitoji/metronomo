# Plan: Control de Sonidos y Parámetros del Roland FP-30X (MIDI Output)

Plan técnico para añadir envío de mensajes **MIDI Output** desde **Metrónomo** hacia el **Roland FP-30X** (por **USB** o **Bluetooth MIDI** en macOS), manteniendo los principios de [PRODUCT.md](./PRODUCT.md): **100% local-first**, `sysex: false`, interfaz en español (`es-ES`) sobre `@ui-sdk/react` y cobertura con Vitest.

---

## 1. Arquitectura y supuestos a validar

### 1.1 Reutilización de `MIDIAccess` y `MIDIOutput`
- No requiere permisos adicionales ni SysEx: `navigator.requestMIDIAccess({ sysex: false })` ya expone `access.inputs` y `access.outputs`.
- **Emparejamiento de salida con fallback manual:** Al seleccionar un puerto de entrada (ej. `FP-30X MIDI`), buscar un puerto en `access.outputs` con el mismo nombre para preseleccionarlo; si en macOS los nombres BLE de entrada y salida difieren, permitir siempre la selección manual.
- **Hot-plugging:** Escuchar `access.onstatechange` para actualizar las salidas disponibles al conectar o desconectar el piano.
- **Naming del hook:** Dejar anotado renombrar `useMidiInput` a `useMidi` (o mantener compatibilidad) cuando incorpore entrada y salida.

### 1.2 Protocolo del Roland FP-30X (verificado en Fase 0 con piano real)
Hallazgos confirmados vía Bluetooth MIDI (`FP-30X MIDI`) en macOS:

- **Asimetría de canales (clave):**
  - **Salida (app → piano):** El teclado físico responde a cambios de sonido y volumen en el **Canal MIDI 4** (`channel0 = 3`, bytes `0xB3` / `0xC3`). El LED físico del botón *Piano* no cambia al recibir por MIDI, pero el sonido sí cambia al instante. *(En Canal 1 no cambia el sonido del teclado).*
  - **Entrada (piano → app):** Al pulsar los botones físicos de sonido en el FP-30X, el piano **emite** `CC#32` (LSB) + `Program Change` por el **Canal MIDI 1**.
  - La UI permitirá elegir el canal de salida (`1`–`16`, **por defecto `4`** para FP-30X).
- **Selección de tonos (`Bank Select` + `Program Change`):**
  1. `CC#0` (MSB): `[0xB0 | ch, 0, msb]`
  2. `CC#32` (LSB): `[0xB0 | ch, 32, lsb]`
  3. `Program Change`: `[0xC0 | ch, pc - 1]` *(los manuales numeran `PC` en 1–128; el byte MIDI es 0–127)*.
- **Tonos verificados directamente en el FP-30X:**
  - `Grand Piano 1`: `MSB 0, LSB 68, PC 1`
  - `E. Piano 1`: `MSB 0, LSB 71, PC 5` *(los bancos `121/x/y` eran GM2, no los tonos internos del botón)*
  - `Other 1`: `MSB 0, LSB 0, PC 5`
- **Controladores estándar (`Control Change`):**
  - `CC#7`: **Volumen de la parte** (`0`–`127`) en **Canal 4** — **confirmado** (baja y restaura el volumen del teclado). No es el volumen maestro de la perilla física (que requeriría *Universal SysEx Master Volume* con `sysex: true`).
  - `CC#91` (Reverb / Ambience): sin cambio perceptible en la prueba — queda **fuera del alcance inicial** hasta validarlo mejor.
  - *(Descartados `CC#93` Chorus y `CC#123` All Notes Off en `panic()`).*
- **Sincronización inversa (piano → app):** Confirmado que el FP-30X emite `CC#32` + `PC` en Canal 1 al pulsar sus botones físicos. `parseMidiMessage` en [midi.ts](./src/lib/midi.ts) puede leerlos para mantener actualizado el selector de la app.
- **Conexión no invasiva:** Al conectar el piano, **no** reenviar automáticamente el último tono guardado para no cambiar el sonido actual del pianista sin su consentimiento (solo bajo acción explícita o preferencia opcional).

---

## 2. Roadmap por fases

### Fase 0 — Verificación práctica con el Roland FP-30X real (completada)
- **Descripción:** Validado directamente contra el Roland FP-30X conectado por Bluetooth MIDI (`FP-30X MIDI`) en macOS.
- **Comprobaciones:**
  - [x] Confirmar canal de salida: responde en **Canal 4** (`0xb3`/`0xc3`), no en Canal 1.
  - [x] Verificar valores reales de tonos internos (`0/68/1`, `0/71/5`, `0/0/5`) frente a bancos GM2 (`121/x/y`).
  - [x] Probar `CC#7` (confirmado en Canal 4) y `CC#91` (descartado de momento por falta de efecto claro).
  - [x] Comprobar emisión desde botones físicos: confirmado que emite `CC#32` + `PC` en **Canal 1**.

---

### Fase 1 — Builders MIDI Output y Catálogo FP-30X
- **Descripción:** Implementar las funciones puras de construcción de tramas MIDI y el catálogo validado en Fase 0.
- **Archivos:**
  - `src/lib/midiOut.ts` (nuevo):
    - `buildBankSelectAndProgramChange(channel0, msb, lsb, program1Based): [number[], number[], number[]]`
    - `buildControlChange(channel0, cc, value): number[]`
  - `src/lib/rolandFp30x.ts` (nuevo): catálogo tipado `RolandTonePreset` (`id`, `name`, `category`, `msb`, `lsb`, `pc`) organizado por categorías usando exclusivamente los valores validados en Fase 0.
  - `src/lib/midi.ts`: ampliar `parseMidiMessage` para soportar `Program Change` (`0xC0`) y `CC#0/CC#32` si el piano los emite (Fase 0).
  - `src/lib/midiOut.test.ts` (nuevo) y `src/lib/midi.test.ts`: tests unitarios verificando bytes exactos, conversión `pc - 1` y clamping (`0..127` para datos, `0..15` para canal).
- **Criterio de hecho:**
  - [ ] Funciones 100% puras y validadas con Vitest.
  - [ ] Catálogo respaldado por las pruebas de Fase 0.

---

### Fase 2 — Soporte de Salida MIDI en el Hook
- **Descripción:** Ampliar [useMidiInput.ts](./src/hooks/useMidiInput.ts) (o refactorizar a `useMidi`) para gestionar `MIDIOutput` reutilizando el mismo `MIDIAccess`.
- **Archivos:**
  - `src/hooks/useMidiInput.ts`:
    - Exponer `outputs: MidiOutputDeviceInfo[]`, `selectedOutputId: string | null`, `selectOutput(id)`.
    - Preseleccionar salida por coincidencia de nombre con fallback manual.
    - Exponer `sendTone(msb, lsb, pc, channel0?)` y `sendControlChange(cc, value, channel0?)`.
  - `src/hooks/useMidiInput.test.ts`: añadir tests con mock de `MIDIOutput` (`send: vi.fn()`) comprobando el orden exacto `[CC#0, CC#32, PC]` y manejo seguro si el puerto está desconectado.
- **Criterio de hecho:**
  - [ ] No rompe ningún consumidor actual del hook.
  - [ ] Tolera puertos desconectados sin lanzar excepciones.

---

### Fase 3 — Panel de Control FP-30X en `MidiPracticeCard`
- **Descripción:** Añadir una sección compacta y colapsable (*"Control de sonido (FP-30X)"*) dentro de [MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx) cuando hay conexión MIDI activa.
- **Archivos:**
  - `src/components/MidiPracticeCard.tsx`:
    - Selector de puerto de salida (`MIDIOutput`) y canal MIDI (valor por defecto según Fase 0).
    - Selector de sonido agrupado por categoría + botones rápidos para los 3–4 tonos más usados.
    - Sliders usando `@ui-sdk/react/slider` (como en [SettingsDialog.tsx](./src/components/SettingsDialog.tsx)) para **Volumen de parte (`CC#7`)** y los `CC` confirmados en Fase 0, con *throttle* (~40 ms) para no saturar BLE MIDI. *(Aprovechar también para alinear los controles nativos existentes en `MidiPracticeCard` con `@ui-sdk/react` si aplica).*
    - Persistencia de canal y preferencias en `localStorage` (sin auto-envío al conectar salvo opción explícita).
  - `src/App.test.tsx`: verificar que `createAgent` descubre y nombra correctamente los nuevos controles.
- **Criterio de hecho:**
  - [ ] Cambio de sonido inmediato al elegir un tono en el selector o acceso rápido.
  - [ ] Sliders `@ui-sdk/react/slider` con *throttle* (~40 ms) y valor final al soltar.
  - [ ] Todos los controles con `aria-label` o etiqueta visible, verificados con `npm run typecheck && npm run lint && npm test`.

---

## 3. Estrategia de testing y verificación manual
- **Congestión en BLE MIDI:** Aplicar *throttle* de ~40 ms en sliders y enviar siempre el valor final al soltar.
- **Testing en `jsdom`:** Reutilizar el mock de `MIDIAccess` en `useMidiInput.test.ts` añadiendo `outputs: Map<string, MockMidiOutput>` con `send = vi.fn()`.
- **Lista de verificación manual (USB + Bluetooth MIDI):**
  - [ ] Conectar por USB y verificar detección simultánea de entrada y salida.
  - [x] Conectar por BLE MIDI (`FP-30X MIDI` en *Estudio MIDI* de macOS) y comprobar emparejamiento de salida.
  - [ ] Cambiar de tono desde la app y confirmar que suena el timbre esperado al tocar el teclado.
  - [ ] Mover slider de Volumen de parte (`CC#7`) rápidamente por BLE MIDI y comprobar respuesta fluida sin cortes.
  - [ ] Cambiar de tono en el panel físico del FP-30X y verificar sincronización inversa (si aplica tras Fase 0).
