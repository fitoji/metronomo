# Plan: Motor de metrónomo unificado (`App` vs. `Roland FP-30X`)

> Fecha: 30 de diciembre de 2026  
> Objetivo: Mover el control del metrónomo interno del **Roland FP-30X** junto al metrónomo principal de la app (sacándolo de `MidiSoundDrawer`), añadir un selector de motor (`App` / `Piano (FP-30X)`) y un `Dialog` de configuración con todas sus opciones, **sin romper la sincronización de luces, audio, evaluación rítmica ni el resto de componentes** que dependen del reloj del metrónomo.

---

## 1. Problema actual y mapa de consumidores del reloj

Hoy el reloj de la app nace en [useMetronomeEngine.ts](./src/hooks/useMetronomeEngine.ts) y alimenta a múltiples piezas. Al cambiar el motor a **Piano (FP-30X)**, no basta con mandar `metronomeSwitch = 1/0` por SysEx:

| Consumidor | Qué recibe hoy | Qué pasa si el motor es el FP-30X |
| --- | --- | --- |
| `BeatIndicators.tsx` | `activeBeat`, `timeSignature`, `gapPattern`, `isGapActive` | Las luces de pulso quedarían apagadas (`-1`) si el reloj local no corre |
| `App.tsx` / `FreeModeCanvas.tsx` (glow / rail) | `activeBeat === 0`, `activeBeat > 0`, `isPlaying` | El borde visual y el botón Play/Stop se desincronizan del piano |
| `MetronomePanel.tsx` | `bpm`, `timeSignature`, `isPlaying`, `isMuted`, `onPlayStop`, `onStepScale`, `onChangeBpm` | Debe reflejar el motor activo y su `bpm` / `beat` real |
| `useMidiRhythmEval.ts` | Timestamps `targetTimeMs` de cada tick del motor local | Necesita seguir recibiendo una rejilla temporal estable (con aviso de posible deriva si no hay MIDI Clock real) |
| `usePracticeTimer.ts` / `useWakeLock.ts` | `isPlaying` | Deben mantenerse activos aunque el sonido salga del piano |
| `useMetronome.ts` (audio local) | `muted` / `sound` / `volume` | Cuando el motor es `piano`, el **audio local debe silenciarse automáticamente** para evitar doble click / phasing |
| `MidiSoundDrawer.tsx` | Hoy contiene la sección *"Metrónomo interno (FP-30X)"* | Se **retira** de ahí para que el drawer quede centrado solo en sonido, tonos y modos de teclado |

---

## 2. Limitación real del FP-30X a tener en cuenta

- El FP-30X **no** garantiza un *MIDI Clock* (`0xF8`) exacto alineado con cada pulso de su metrónomo interno ni envía un `DT1` por cada beat (solo emite `metronomeStatus` `01 00 01 0F` al encender/apagar desde el panel físico).
- Por tanto, para que las **luces (`BeatIndicators`), el rail, el borde animado y las métricas** sigan vivas cuando el usuario elige **`Motor: Piano (FP-30X)`**, tenemos dos estrategias posibles (y una recomendada):

| Estrategia | Cómo funciona | Pros | Contras |
| --- | --- | --- | --- |
| **A. Shadow Clock sincronizado (Recomendada)** | Al iniciar con motor `piano`: se envía `DT1 metronomeSwitch = 1` al FP-30X **y** se arranca el reloj interno de la app **en modo visual (`shadow` / mudo)** con el mismo `bpm` y `compás`. Al detener (o si el piano manda `metronomeStatus = 0` desde su botón físico), se detiene el reloj visual. | Luces, glow, `activeBeat`, `rhythmEval`, `wakeLock` y `MetronomePanel` siguen funcionando sin cambiar toda la app. Cero doble click (audio local mudo). | Puede haber pequeña deriva acumulada tras varios minutos entre el cristal del FP-30X y el reloj del Mac. |
| **B. Solo hardware (sin reloj local)** | Solo envía comandos SysEx al FP-30X y desactiva el reloj local. | Cero deriva falsa. | Se apagan luces, glow, contador de beat y evaluación rítmica. |

> **Recomendación:** usar **Estrategia A (Shadow Clock)** por defecto en modo `piano`, y silenciar siempre el audio local mientras `engine === 'piano'`. Opcionalmente, añadir un aviso sutil en el `Dialog` de config si el usuario activa la evaluación rítmica con el motor del piano.

---

## 3. Diseño de UX propuesto

1. **En `MidiSoundDrawer.tsx`:**
   - Eliminar la sección *"Metrónomo interno (FP-30X)"*.
2. **En `MetronomePanel.tsx` (y sus variantes `compact` / `minimal`):**
   - Solo cuando `midi.status === 'connected' && midi.sysexEnabled`: mostrar una barra compacta junto a los controles de `Ritmo / Tap / Mute`:
     - **`StudioSelect` de motor:** `Motor: App` | `Motor: Piano (FP-30X)`
     - **Botón de configuración (`Settings2`):** abre un **`Dialog` (`@ui-sdk/react/dialog`)** con todas las opciones del FP-30X:
       - Estado y botón **Iniciar / Detener**
       - **Tempo del piano** (`10..500 BPM`)
       - **Volumen click** (`0..10`)
       - **Sonido** (`Click`, `Electronic`, `Voz JP`, `Voz EN`)
       - **Compás** (`0/4`, `2/4`, `3/4`, `4/4`, `5/4`, `6/4`)
       - **Patrón rítmico** (`0..7`)
       - Toggle futuro opcional: *"Sincronizar luces de pulso (reloj visual)"* (activo por defecto) y *"Sincronizar BPM con la app"*.
3. **Si el piano se desconecta o pierde SysEx:**
   - Si estaba activo `engine === 'piano'`, volver automáticamente a `engine = 'app'` y detener cualquier estado pendiente sin dejar audio bloqueado.

---

## 4. Arquitectura y flujo de sincronización

```text
MetronomeEngineSelector ('app' | 'piano')
        │
        ├── 'app'   → useMetronomeEngine normal (audio local + luces + eval)
        │
        └── 'piano' → DT1 metronomeSwitch / tempo / beat / volume / tone / pattern
                      + Shadow Clock en useMetronomeEngine (muted=true)
                        ├─ alimenta activeBeat → BeatIndicators + glow + rail
                        ├─ alimenta isPlaying  → Play/Stop + WakeLock + Pomodoro
                        └─ escucha DT1 metronomeStatus (01 00 01 0F) del botón físico
                           para arrancar/detener el Shadow Clock en sincronía
```

---

## 5. Fases de implementación

### Fase 1 — Extraer `PianoMetronomeControls` y limpiar `MidiSoundDrawer`
- Crear `src/components/PianoMetronomeControls.tsx` con:
  - `StudioSelect` de motor (`app` / `piano`)
  - `Dialog` de configuración completa del FP-30X (`@ui-sdk/react/dialog`)
- Eliminar la sección *"Metrónomo interno (FP-30X)"* de `src/components/MidiSoundDrawer.tsx`.
- **Criterio de hecho:** `MidiSoundDrawer` ya no contiene controles de metrónomo y `PianoMetronomeControls` funciona aislado con tests.

### Fase 2 — Hook coordinador `useUnifiedMetronome` (o capa en `App.tsx`)
- Gestionar `metronomeEngine: 'app' | 'piano'` (persistido o reiniciado a `'app'` al desconectar).
- Sincronización bidireccional básica:
  - Al pulsar **Play/Stop** en `piano`: llama `midi.setPianoMetronomeOn(next)` y arranca/detiene el `shadow clock` (audio local mudo).
  - Si llega `DT1 metronomeStatus` desde el botón físico del piano estando en `engine === 'piano'`: actualiza `shadow clock` (`start`/`stop`).
  - Al cambiar **BPM** desde dial / `-` / `+` / presets en `piano`: actualiza `midi.setPianoMetronomeTempo(bpm)` y el `bpm` del `shadow clock` (con pequeño debounce para no saturar BLE).
  - Al cambiar **compás (`Ritmo`)** en `piano`: mapea entre `TimeSignature` de la app (`2/4..6/4`) y los índices empíricos `1..5` del FP-30X (y avisa/mantiene compatible `0/4` y compases `/8`).
  - Al pulsar **Mute** en `piano`: guarda último volumen > 0 y alterna entre `0` y ese volumen.
  - Al desconectar el piano o perder SysEx: fallback automático a `engine = 'app'`.
- **Criterio de hecho:** cambiar entre `App` y `Piano` nunca produce doble click ni deja el reloj visual congelado.

### Fase 3 — Integración en `MetronomePanel`, `App.tsx` y `FreeModeCanvas.tsx`
- Añadir prop opcional `pianoMetronome?: PianoMetronomeBinding` a `MetronomePanel.tsx` (mostrada en modos `compact`, `minimal` y `default`; oculta en el rail `minimized`).
- Pasar el binding desde `App.tsx` (Studio) y `FreeModeCanvas.tsx` (Modo libre).
- Añadir nota visual clara (ej. pill `FP-30X`) cuando el motor activo sea el piano.
- **Criterio de hecho:** el selector y el `Dialog` funcionan tanto en Modo Estudio como en Modo Libre.

### Fase 4 — Sincronización avanzada y tests
- Ajustar `useMidiRhythmEval` / `useMetronomeEngine` para manejar `shadow` mode cleanly (sin disparar audio, pero emitiendo `onTick` para luces y opcionalmente aviso de deriva).
- Añadir tests:
  - Test de `PianoMetronomeControls` (selector + apertura/cierre de `Dialog` + `createAgent`).
  - Test de transición `app ↔ piano`, fallback al desconectar, mute bidireccional y botón físico `metronomeStatus`.
  - Suite completa `npx tsc -b` + `vitest run` en verde.

---

## 6. Decisiones abiertas antes de implementar
1. **Al pasar de `App` a `Piano`:** ¿copiar el BPM actual de la app al piano automáticamente, o leer el BPM que ya tenía el piano?
2. **En `engine === 'piano'`:** ¿activar el *Shadow Clock* (luces + glow) siempre por defecto con un toggle para apagarlo en el `Dialog`?
3. **Compases `/8` (ej. `6/8`, `12/8`):** el preset rápido del FP-30X por SysEx cubre `0/4..6/4`; para compases `/8` podemos mantener el reloj visual en el compás elegido o advertir en el `Dialog`.
