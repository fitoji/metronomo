# Plan: Panel "Atril" — Gran Pentagrama en Tiempo Real y Visualización Protagonista de Acordes

Plan de diseño UX/UI e implementación para dar protagonismo visual a las **notas y acordes tocados por USB MIDI** mediante un panel central con **acorde destacado**, **historial de progresión estable** y **Gran Pentagrama (Clave de Sol + Clave de Fa) en SVG vectorial**, integrado en el **Modo Estudio** (con preset `Lectura`) y dentro de `MidiPracticeCard` en el **Modo Libre** (sin añadir una 5.ª tarjeta flotante).

Respeta el sistema de diseño en [DESIGN.md](./DESIGN.md) (*The Analog Studio*: `#fbbf24` / `#fde68a` sobre `#191613` / `#0c0a09`, disciplina `tabular-nums`) y amplía `detectChord` ([src/lib/chords.ts](./src/lib/chords.ts)) junto con los eventos MIDI en vivo de `useMidiInput`.

---

## 1. Problema y objetivo

- **Hoy:** las notas y acordes detectados solo aparecen como badges pequeños en la barra `MIDI Strip` del `PianoDock` o dentro de `MidiPracticeCard`. Al tocar, el músico tiene que buscar en texto diminuto qué acorde está sonando y no dispone de una representación en **pentagrama** para conectar dedos ↔ lectura.
- **Objetivo:** ofrecer una vista tipo **atril digital** con **0 ms de latencia percibida** (SVG nativo sin librerías pesadas), legible desde la distancia de un piano físico, con jerarquía visual en 3 niveles:
  1. **Acorde gigante** (qué armonía está sonando ahora, respetando `♯` / `♭` y enlaces con pedal).
  2. **Gran Pentagrama en vivo** (dónde cae cada nota en clave de Sol y clave de Fa, con geometría limpia sin colisiones).
  3. **Contexto de lectura** (progresión reciente libre de falsos acordes de paso, preferencia `♯`/`♭`, etiquetas opcionales de nota).

---

## 2. Diseño visual y decisiones técnicas cerradas

```text
┌────────────────────────────────────────────────────────────┐
│  E♭maj7                    [♯ | ♭]  [Doble | Sol | Fa]     │
│  alt: Gm/E♭                [Etiquetas: ON/OFF]             │
│  Últimos:  Fm7  →  B♭7  →  E♭maj7                  [Limpiar]│
├────────────────────────────────────────────────────────────┤
│  (Sol SVG) ─────────────────────── 8va (si supera E6)      │
│            ────────────●─────────────────────────────────  │
│            ───────────●──────────────────────────────────  │
│            ──────────────────────────────────────────────  │
│            ──────────●───────────────────────────────────  │
│                          ─●─  (C4 línea adicional)         │
│  (Fa SVG)  ──────────────────────────────────────────────  │
│            ──────────────●───────────────────────────────  │
│            ──────────────────────────────────────────────  │
│            ──────────────────────────────────────────────  │
│            ─────────────────────── 8vb (si baja de A1)     │
│                     E♭3 · B♭3 · D4 · G4                    │
└────────────────────────────────────────────────────────────┘
```

### 2.1 Cabecera — Acorde protagonista e inteligencia con pedal
1. **Símbolo principal grande** (`text-4xl` / `text-5xl font-bold text-amber-200`, `tabular-nums` en extensiones) actualizado con debounce corto (`~40 ms`).
2. **Prioridad ante mezcla de pedal (`sustain`):**
   - Primero evalúa `soundingNotes` (`pressedNotes` + `sustainedNotes`).
   - Si `soundingNotes` devuelve `null` (por mezcla momentánea de dos acordes durante un cambio de pedal) pero `pressedNotes` (`>= 3` teclas bajo los dedos) sí forma un acorde válido, muestra el acorde de `pressedNotes`.
3. **Coherencia enarmónica (`♯` / `♭`) y vocabulario ampliado en [src/lib/chords.ts](./src/lib/chords.ts):**
   - `detectChord(notes, accidentalPreference = 'sharp')` formatea raíz, bajo e inversiones con sostenidos (`C♯`, `D♯`, `F♯`, `G♯`, `A♯`) o bemoles (`D♭`, `E♭`, `G♭`, `A♭`, `B♭`) para coincidir siempre con el pentagrama.
   - Ampliar `CHORD_TEMPLATES` con `7sus4`, `9`, `m9`, `maj9` y soporte para acordes de 7.ª y 9.ª con **5.ª justa omitida** (`omit5`, muy habitual al tocar voicings de piano como `C–E–B` o `D–F–C–E`).
4. **Menos de 3 notas / reposo:**
   - Con 1–2 notas: muestra sus nombres destacados (`E♭4 · G4`) respetando `♯`/`♭`.
   - En reposo (`0` notas): texto discreto *"Toca notas o un acorde en tu piano..."* sin cambiar la altura del bloque ni desmontar el pentagrama.

### 2.2 Progresión reciente (sin ruido al arpegiar)
- Guarda los últimos **6 acordes** de la sesión (sin repetir consecutivamente el mismo símbolo).
- **Ventana de estabilidad (`~180 ms`):** al apoyar un acorde de 4–5 notas, los dedos suelen entrar con `20–50 ms` de diferencia pasando por tríadas intermedias. Un acorde solo entra al historial de *"Últimos"* si permanece estable durante **`180 ms`**, evitando ensuciar la tira con `C → Cmaj7`.
- Botón discreto `Limpiar` para vaciar la progresión.

### 2.3 Gran Pentagrama SVG (`GrandStaff`)
1. **Glifos vectoriales propios (`<path>`), nunca `<text>` Unicode:**
   - Las claves de Sol y Fa y los signos `♯`, `♭` y `♮` se dibujan con **paths SVG fijos** anclados exactamente a la 2.ª línea de Sol (`G4`) y la 4.ª línea de Fa (`F3`), garantizando alineación idéntica en macOS, Windows, iOS y Android sin depender de fuentes musicales del sistema.
2. **Asignación de clave (`ClefMode`):**
   - `grand` (`Doble`, por defecto): notas `>= 60` (`C4`) en **Clave de Sol** y `< 60` en **Clave de Fa**.
   - `treble` (`Sol`): todas las notas en Clave de Sol.
   - `bass` (`Fa`): todas las notas en Clave de Fa.
3. **Anti-colisión completa de cabezas y alteraciones:**
   - **Segundas (`|ΔdiatonicStep| === 1`, ej. `C4`+`D4`) y unísonos cromáticos (`ΔdiatonicStep === 0`, ej. `C4`+`C♯4`):** desplaza lateralmente la nota superior/alterada un ancho de cabeza (`offsetX: 0 | 1`). Cuando coinciden natural y alterada en el mismo escalón diatónico (ej. `C4` + `C♯4`), muestra explícitamente `♮` en la nota natural.
   - **Escalonado de alteraciones (`accidentalCol: 0 | 1 | 2`):** cuando varias notas con `♯`/`♭`/`♮` están a menos de una 6.ª diatónica (`|Δstep| < 5`), reparte sus signos en hasta 3 columnas hacia la izquierda para que nunca se pisen verticalmente en acordes densos (ej. `F♯4 + A♯4 + C♯5`).
4. **Rango cómodo en `1280×800` con `8va` / `8vb` automático en extremos:**
   - El `viewBox` mantiene una altura estable y legible centrada en `A1..E6` (hasta 3 líneas adicionales por extremo).
   - Notas muy agudas (`> E6`, MIDI `> 88`, hasta `C8`) se pliegan una o dos octavas hacia abajo dentro de Sol con etiqueta **`8va`** / **`15ma`** sobre ellas.
   - Notas muy graves (`< A1`, MIDI `< 33`, hasta `A0`) se pliegan hacia arriba dentro de Fa con etiqueta **`8vb`** / **`15mb`** debajo, evitando reservar 9 líneas adicionales vacías que harían minúsculo el pentagrama.
5. **Diferenciación pulsada vs sostenida:**
   - **Pulsada (`pressedNotes`):** cabeza ámbar `#fbbf24` sólida, opacidad `0.7`–`1.0` según velocidad MIDI.
   - **Sostenida (`sustainedNotes`):** cabeza `#d97706` translúcida (`0.42`) con borde ámbar suave.
6. **Etiquetas de notas (`showLabels`):**
   - Switch `Etiquetas` (`true` por defecto) para mostrar u ocultar la fila `E♭3 · B♭3 · D4 · G4` al pie del pentagrama.

---

## 3. Integración en la UI

### 3.1 Modo Estudio (`StudioWorkspace`)
- Añadir panel **`score`** (*"Atril"*) a `STUDIO_PANEL_ORDER` en [src/lib/workspace.ts](./src/lib/workspace.ts): `['metronome', 'score', 'pomodoro', 'repertoire', 'sync']`.
- Añadir preset **`reading` ("Lectura")**: `['metronome', 'score']` junto a `Enfoque`, `Sesión` y `Piano y Ritmo`.
- **Reglas explícitas de grid en [src/components/StudioWorkspace.tsx](./src/components/StudioWorkspace.tsx):**
  - `count === 1`: si el único panel es `score`, usar `max-w-3xl` (en lugar de `max-w-md`) para dar amplitud al pentagrama.
  - `count === 2`: si están `metronome` + `score`, usar `max-w-6xl` y `xl:grid-cols-[minmax(370px,0.9fr)_minmax(440px,1.35fr)]` (respetando el ancho del metrónomo con su raíl derecho de Tempos y dando protagonismo al Atril sobre el `PianoDock`).
  - `count === 3` y `count === 4`: mantener columnas equilibradas actuales.
  - `count === 5`: soportar `xl:grid-cols-3 2xl:grid-cols-5` con scroll limpio por si el usuario activa los 5 paneles simultáneamente en `StudioTopBar`.

### 3.2 Modo Libre — Integrado en `MidiPracticeCard` (sin 5.ª tarjeta flotante)
- **No** añadir un nuevo `CardId` a `layout.ts` ni otra `DraggableCard` flotante (evita volver a saturar el lienzo libre).
- Dentro de [src/components/MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx), añadir un `ToggleGroup` compacto **`Teclado | Atril | Ambos`** (persistido en `localStorage`, por defecto `'keyboard'`):
  - `Teclado`: vista actual.
  - `Atril`: reemplaza el mini teclado por `ScoreStaffPanel` compacto.
  - `Ambos`: muestra `ScoreStaffPanel` compacto encima del teclado dentro de la misma tarjeta (con el scroll interno seguro ya implementado).

---

## 4. Persistencia en `localStorage`

| Preferencia | Clave `localStorage` | Valor por defecto |
|---|---|---|
| Preferencia de alteraciones | `metronomo:score-accidentals:v1` | `'sharp'` (`'sharp' \| 'flat'`) |
| Modo de claves | `metronomo:score-clef-mode:v1` | `'grand'` (`'grand' \| 'treble' \| 'bass'`) |
| Mostrar etiquetas de notas | `metronomo:score-show-labels:v1` | `true` |
| Vista interna en `MidiPracticeCard` | `metronomo:midi-card-view:v1` | `'keyboard'` (`'keyboard' \| 'score' \| 'both'`) |

---

## 5. Roadmap de implementación

### Fase 1 — Ampliación de `chords.ts` y lógica pura `staffNotation.ts`
- **Archivos:**
  - `src/lib/chords.ts` y `src/lib/chords.test.ts`:
    - Soporte de `accidentalPreference: 'sharp' | 'flat'` en nombres de notas y acordes.
    - Nuevas plantillas `7sus4`, `9`, `m9`, `maj9` y voicings `omit5` en acordes de 7.ª/9.ª.
    - Helper `detectActiveChord(pressedNotes, sustainedNotes, accidental)` con fallback inteligente a `pressedNotes` cuando el pedal mezcla armonías.
  - `src/lib/staffNotation.ts` (nuevo):
    - `AccidentalPreference = 'sharp' | 'flat'`, `ClefMode = 'grand' | 'treble' | 'bass'`.
    - `midiToStaffPosition(midi, accidental)` + plegado `8va` / `15ma` / `8vb` / `15mb` fuera de `A1..E6`.
    - `assignClef(midi, clefMode)` y `getLedgerLines(diatonicStep, clef)`.
    - `layoutStaffNotes(...)`: anti-colisión de cabezas en segundas (`|Δstep| === 1`) y unísonos cromáticos (`Δstep === 0` + `♮` explícito), y escalonado de alteraciones en 3 columnas (`accidentalCol: 0 | 1 | 2`).
    - Helpers seguros de `localStorage`.
  - `src/lib/staffNotation.test.ts` (nuevo):
    - `C4` con línea adicional en Sol y Fa; preferencia `♯` vs `♭`; unísono cromático `C4+C♯4` con `♮` y desplazamiento; segundas `C4+D4`; escalonado de alteraciones en `F♯4+A♯4+C♯5`; plegado `8va`/`8vb` en `A0` y `C8`.
- **Criterio de hecho:**
  - [ ] Lógica musical y geométrica 100 % determinista y cubierta con Vitest.

### Fase 2 — Componente `ScoreStaffPanel` con glifos SVG vectoriales
- **Archivos:**
  - `src/components/ScoreStaffPanel.tsx` (nuevo):
    - Cabecera con acorde protagonista (`detectActiveChord`), notas simples cuando `< 3` y estado de reposo estable.
    - Historial de los últimos 6 acordes con debounce de estabilidad de **`180 ms`** y botón `Limpiar`.
    - Controles con `@ui-sdk/react/toggle` (`♯|♭`, `Doble|Sol|Fa`) y `Switch` (`Etiquetas`).
    - Gran Pentagrama SVG con `<path>` vectoriales propios para claves de Sol/Fa y signos `♯`/`♭`/`♮`, marcas `8va`/`8vb`, diferenciación pulsada vs sostenida, `role="img"` y `aria-label` accesible.
    - Prop `compact?: boolean` para encajar tanto en Modo Estudio como dentro de `MidiPracticeCard`.
  - `src/components/ScoreStaffPanel.test.tsx` (nuevo):
    - Notas pulsadas vs sostenidas, cambio `♯/♭` sincronizado entre acorde y pentagrama, modos `Doble/Sol/Fa`, ocultar etiquetas y debounce de `180 ms` en el historial de acordes (arpegio rápido no ensucia la progresión).
- **Criterio de hecho:**
  - [ ] Cero dependencia de fuentes Unicode musicales del sistema; sin solapamientos en segundas, unísonos cromáticos ni acordes densos con alteraciones.

### Fase 3 — Integración en `StudioWorkspace` (`Lectura`) y `MidiPracticeCard`
- **Archivos:**
  - `src/lib/workspace.ts` y `src/lib/workspace.test.ts`: añadir panel `'score'` (`Atril`) y preset `'reading'` (`Lectura`: `['metronome', 'score']`).
  - `src/components/StudioTopBar.tsx`: toggle `Atril` y preset `Lectura`.
  - `src/components/StudioWorkspace.tsx` y `src/components/StudioWorkspace.test.tsx`: reglas de ancho para `score` en `count === 1`, `metronome + score` en `count === 2` y soporte de `count === 5`.
  - `src/components/MidiPracticeCard.tsx`: selector `Teclado | Atril | Ambos` en Modo Libre.
  - `src/App.tsx`: conectar `ScoreStaffPanel` al estado `midi.keyboard`.
- **Criterio de hecho:**
  - [ ] En Modo Estudio, el preset **Lectura** muestra Metrónomo (con raíl de Tempos) + Atril amplio + Piano Dock abajo, todo visible sin scroll en `1280×800` y `1440×900`.
  - [ ] En Modo Libre, `MidiPracticeCard` permite alternar `Teclado | Atril | Ambos` sin crear tarjetas flotantes extra.
  - [ ] `npm run typecheck && npm run lint && npm test && npm run build` pasan sin errores.

---

## 6. Ideas futuras (fuera de v1)
- **Armadura de tonalidad:** seleccionar tonalidad (Do mayor, Sol mayor, Fa mayor, etc.) para mostrar sostenidos/bemoles fijos al inicio del pentagrama.
- **Modo ejercicio / flashcards de acordes:** pedir un acorde aleatorio (`Dm7`, `G7`, `Cmaj7`) y marcar acierto en verde al tocarlo en el piano.
- **Cinta de notas desplazándose (scrolling):** vista temporal sincronizada con el metrónomo para evaluar lectura rítmica.
