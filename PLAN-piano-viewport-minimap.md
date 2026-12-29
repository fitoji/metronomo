# Plan: Teclado MIDI Adaptativo con Zoom (25/37/88), Minimapa y Auto-seguimiento

Plan de diseño e implementación para mejorar la legibilidad del teclado en [MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx) y [PianoKeyboard.tsx](./src/components/PianoKeyboard.tsx), aplicando criterios de interfaz operativa (`Operate` + detalles de interacción sin fricción) y componentes de `@ui-sdk/react`.

---

## 1. Decisiones de diseño y UX

### 1.1 Modos de zoom discretos (`25` | `37` | `88` teclas)
- Ofrecer **3 vistas claras** mediante `@ui-sdk/react/toggle` (`ToggleGroup`):
  - **`25` teclas (2 octavas):** teclas amplias, ideal para acordes o práctica a una mano.
  - **`37` teclas (3 octavas, por defecto):** equilibrio óptimo para dos manos dentro del ancho estándar de la tarjeta (`280–640 px`).
  - **`88` teclas (`A0–C8`):** vista panorámica completa sin minimapa.
- **Alineación obligatoria en tecla blanca:** la ventana `[startNote, endNote]` siempre empieza y termina en tecla blanca (alineada a `C`, o `A0` en el extremo grave y `C8` en el agudo, acotada a `21..108`) para que ninguna tecla negra quede cortada en el borde del SVG.

### 1.2 Minimapa interactivo de 88 teclas sobre `@ui-sdk/react/slider`
- Visible únicamente en los modos **`25`** y **`37`**.
- **Construido con `@ui-sdk/react/slider`** (sin hand-roll de `role="slider"`):
  - El valor controla el índice de posición válida de la ventana (teclas blancas/`C` dentro de `21..108`).
  - `SliderTrack` renderiza la tira SVG de las 88 teclas y la **actividad global** (cualquier nota pulsada o sostenida ilumina su marca ámbar en el minimapa).
  - `SliderThumb` representa el marco ámbar de la ventana activa.
  - Incluye `touch-action: none` (soporte táctil en Android Chrome), foco visible, navegación por teclado (flechas) y ARIA de fábrica.

### 1.3 Seguimiento automático (`Auto`) con `Switch`, histéresis y cooldown
- Control **`Auto`** implementado con `@ui-sdk/react/switch` (activado por defecto en `25` y `37`).
- **Solo notas pulsadas (`pressedNotes`):** el cálculo ignora `sustainedNotes` (pedal) para que la vista no se desplace sola al soltar el teclado.
- **Regla de calma visual:** si todas las notas pulsadas ya caben en `[startNote, endNote]`, **la vista no se mueve**.
- **Manos separadas (> `span`):** si las notas pulsadas simultáneamente superan el ancho de la ventana (ej. `C2` y `C5` en modo `25`), la ventana sigue al **último `Note On`** en lugar de rebotar entre ambos extremos.
- **Cooldown de ~300 ms:** mínimo ~300 ms entre saltos automáticos consecutivos para evitar parpadeos en pasajes rápidos.
- **Sin animación al saltar (decisión explícita):** el cambio de ventana es instantáneo para evitar latencia visual cuando la vista cambia muchas veces por minuto.
- **Prioridad manual no destructiva:** arrastrar o mover el minimapa manualmente **no apaga ni sobreescribe** la preferencia guardada de `Auto`; solo **pausa** el auto-seguimiento temporalmente (durante el arrastre y unos segundos después) para respetar la zona elegida.
- **Persistencia de posición manual:** cuando `Auto` está desactivado, persistir `windowStart` en `localStorage` para conservar la octava elegida entre recargas.

### 1.4 Etiquetas de orientación (`C`)
- En modos **`25`** y **`37`**: mostrar etiquetas discretas en cada `C` visible (`C1`, `C2`, `C3`, `C4`, …) en la base de las teclas blancas.
- En modo **`88`**: mostrar únicamente **`C4`** (Do central) para evitar texto ilegible o encimado cuando la tarjeta mide `280 px`.

---

## 2. Roadmap por fases

### Fase 1 — Lógica pura de ventana, alineación y auto-seguimiento
- **Archivos:**
  - `src/lib/pianoViewport.ts` (nuevo):
    - `PianoKeySpan = 25 | 37 | 88`
    - `PIANO_MIN_MIDI = 21` (`A0`), `PIANO_MAX_MIDI = 108` (`C8`).
    - Lista de inicios válidos en tecla blanca / `C` (`getValidWindowStarts(span)`), garantizando extremos sin teclas negras cortadas.
    - `clampPianoWindowStart(startNote, span): number`
    - `computeAutoFollowWindowStart({ currentStart, span, pressedNotes, lastNoteOn, nowMs, lastJumpMs, cooldownMs }): { start: number; jumped: boolean }`
    - Persistencia segura en `localStorage` (`metronomo:piano-key-span:v1`, `metronomo:piano-auto-follow:v1`, `metronomo:piano-window-start:v1`).
  - `src/lib/pianoViewport.test.ts` (nuevo): tests unitarios cubriendo extremos `A0`/`C8` sin negras cortadas, histéresis dentro de ventana, manos separadas (sigue último `Note On`), ignorar `sustainedNotes` y cooldown de 300 ms.
- **Criterio de hecho:**
  - [ ] Funciones puras deterministas y cubiertas con Vitest.

### Fase 2 — Minimapa `@ui-sdk/react/slider`, etiquetas `C` y tests de componente
- **Archivos:**
  - `src/components/PianoKeyboard.tsx`:
    - Etiquetas `C` en `25`/`37` y solo `C4` en `88`.
    - Minimapa interactivo de 88 teclas implementado con `@ui-sdk/react/slider` (`touch-action: none`, teclado y ARIA) cuando `span < 88`.
  - `src/components/MidiPracticeCard.tsx`:
    - Barra de controles sobre el teclado con `ToggleGroup` (`25`, `37`, `88`) y `Switch` **`Auto`**, ambos con `aria-label` claros.
    - Pausa temporal de `Auto` tras interacción manual en el minimapa (sin modificar la preferencia guardada).
  - `src/components/PianoKeyboard.test.tsx` (nuevo): tests de componente verificando cambio `25`/`37`/`88`, navegación del minimapa con flechas de teclado y salto de `Auto` con mock MIDI.
- **Criterio de hecho:**
  - [ ] En `37` teclas (defecto), el teclado es amplio y legible en todo el rango `280–640 px`.
  - [ ] El minimapa usa `@ui-sdk/react/slider`, muestra actividad fuera de rango y funciona con puntero, tacto y teclado.
  - [ ] `npm run typecheck && npm run lint && npm test && npm run build` pasan sin errores ni warnings nuevos.
