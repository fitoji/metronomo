# Plan: Modo Estudio (Fullscreen Personalizable), Piano Dock Panorámico y Mejora del Modo Libre

Plan de diagnóstico, arquitectura UX/UI e implementación para resolver el desorden espacial y el recorte de controles en la tarjeta MIDI, manteniendo el modo actual de tarjetas flotantes (**Modo Libre**) e incorporando un nuevo **Modo Estudio** en desktop a pantalla completa, personalizable y con el piano acoplado abajo a todo lo ancho.

Respeta el sistema de diseño definido en [DESIGN.md](./DESIGN.md) (*The Analog Studio*: Stage Gold `#fbbf24` sobre Warm Obsidian `#0c0a09`, superficies `#191613`, disciplina `tabular-nums`) y usa los primitivos de `@ui-sdk/react` y `@dnd-kit/core`.

---

## 1. Diagnóstico: problemas actuales y causas raíz

### 1.1 Controles del Piano USB MIDI recortados e inaccesibles
- **Síntoma:** Al expandir el panel *Control de sonido (FP-30X)* dentro de la tarjeta `Piano USB MIDI`, los controles inferiores (sliders CC, afinación, transposición y presets) quedan por debajo del borde inferior de la pantalla y no se pueden operar.
- **Causas en el código:**
  1. En desktop, `<main>` fija la altura al viewport y recorta cualquier desbordamiento (`lg:h-dvh lg:overflow-hidden` en [src/App.tsx](./src/App.tsx)).
  2. [src/components/MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx) apila 4 bloques verticales dentro de una única tarjeta sin altura máxima ni scroll interno: cabecera + conexión, teclado + notas activas, sincronización rítmica y el acordeón *Control de sonido (FP-30X)*.
  3. [src/hooks/useCardLayout.ts](./src/hooks/useCardLayout.ts) solo recalcula `clampPoint` al montar, arrastrar o redimensionar la ventana — **no** observa cambios de altura de cada tarjeta cuando su contenido interno se expande.
  4. La barra inferior fija (`bottom-toolbar`, `fixed bottom-4 right-4 z-20`) se superpone con la parte baja de las tarjetas colocadas cerca de la esquina inferior derecha.

### 1.2 Desajuste de proporciones entre módulos
- En [src/lib/layout.ts](./src/lib/layout.ts), las 4 tarjetas comparten el mismo rango de ancho (`280–640 px`, `max-w-md` por defecto), tratando módulos con naturalezas completamente distintas como si fueran equivalentes:
  - **Piano MIDI:** es inherentemente **horizontal y panorámico** (un teclado de 88 teclas necesita el 100 % del ancho de pantalla para leerse con comodidad).
  - **Control de sonido FP-30X:** es un **inspector de configuración** (selects, favoritos, 7 sliders CC, presets); ajustarlo no debería empujar ni ocultar el teclado.
  - **Metrónomo:** es el **ancla visual principal** que se consulta de reojo mientras se toca.
  - **Pomodoro y Repertorio:** son **paneles de sesión secundarios** con listas que crecen verticalmente.

### 1.3 Sensación de desorden visual y carga gráfica
- El posicionamiento absoluto libre (`position: absolute`) combinado con 4 tarjetas con `BorderGlow` animado al mismo nivel de protagonismo sobre `ParticleRays` (`16 500` partículas en desktop) dificulta distinguir qué es primario y qué es secundario al primer vistazo y añade carga visual/GPU innecesaria para quien prefiere una sesión más calmada.
- Cuando se abre la tarjeta MIDI, [computeDefaultLayout](./src/lib/layout.ts) la ubica debajo del pomodoro o del metrónomo, forzando solapamientos o empujes hacia los bordes en pantallas de portátil (`1280×800` / `1440×900`).

---

## 2. Tesis espacial y decisiones cerradas

Esta aplicación es una superficie **Operate** (herramienta activa de práctica musical): durante una sesión, la interfaz debe desaparecer en favor de la tarea, ofrecer lectura instantánea y evitar que el músico tenga que recolocar ventanas.

### Decisiones de diseño confirmadas
1. **Mantener ambos mundos (`free` por defecto):** el modo inicial sigue siendo **`free`** (Modo Libre) para respetar a los usuarios actuales, con un selector visible (`Estudio | Libre`) para probar y cambiar al **Modo Estudio**.
2. **Solo desktop para Modo Estudio (`>= 960 px`):** en móvil/tablet (`< DESKTOP_BREAKPOINT_PX`) se mantiene el layout actual de tarjetas apiladas en columna.
3. **Separar el instrumento del inspector:** el teclado MIDI es horizontal y permanente; el control de sonido FP-30X es un **panel lateral no modal** (`MidiSoundDrawer`) con scroll propio que permite seguir tocando el piano y viendo las teclas responder en tiempo real.
4. **Control de efectos visuales en Ajustes (`SettingsDialog`):** añadir opciones para:
   - **Partículas (`ParticleRays`):** `Normal` | `Reducidas` | `Apagadas`.
   - **Resplandor de bordes (`BorderGlow`):** switch para encender o apagar el efecto de glow en las tarjetas/paneles.
5. **Solo `localStorage` en v1:** todas las preferencias nuevas se guardan localmente en `localStorage` para mantener la implementación acotada; la sincronización con `user_settings` en SQLite/Turso pasa a la Fase 4 (opcional).
6. **Orden fijo de paneles en v1:** los paneles del Modo Estudio se activan/desactivan y se eligen mediante presets, sin drag-and-drop de reordenación en v1 (pasa a Fase 4 opcional).
7. **Sync sin duplicidad:**
   - En el **MIDI Strip** del Piano Dock: solo un chip compacto con el último veredicto (`+4 ms · Perfecto` o `--`).
   - En el **panel Sincronización rítmica (`sync`)**: la vista detallada (barra temprana/tarde, precisión, media, ataques, selector Pulsos/Subdivisión, reiniciar y calibración en ms).
8. **Prioridad de `Esc`:** si `MidiSoundDrawer` está abierto, `Esc` cierra primero el drawer (deteniendo propagación si aplica) sin sacar innecesariamente al navegador de pantalla completa.

---

## 3. Arquitectura propuesta

### 3.1 Dos modos de espacio de trabajo (`Estudio` | `Libre`)

Selector persistente en la barra de herramientas (y atajos opcionales `L` para alternar vista y `F` para pantalla completa del navegador en desktop):

- **Modo Libre (`free`, por defecto):** El lienzo actual con `DraggableCard`, mejorado para que ninguna tarjeta quede recortada ni pisada.
- **Modo Estudio (`studio`, solo `>= 960 px`):** Layout estructurado al `100dvh`, sin tarjetas flotantes, con paneles acoplados, piano dock a todo lo ancho abajo y soporte opcional de **Fullscreen API**.

---

### 3.2 Diseño del Modo Estudio (Desktop `>= 960 px`)

Dividido en **3 zonas fijas y proporcionales** dentro de `h-dvh flex flex-col overflow-hidden`:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ TOP BAR (48px): [Estudio | Libre]  [Presets: Enfoque · Sesión · Piano]  │
│                 [Paneles: ☑ Metrónomo  ☑ Pomodoro  ☑ Repertorio  ☑ Sync]│
│                 [Offline/PWA]  [Atajos]  [Ajustes]       [⛶ Fullscreen] │
├─────────────────────────────────┬───────────────────────────────────────┤
│                                 │                                       │
│    MAIN STAGE (flex-1, min-h-0) │   Paneles activos en Grid adaptable   │
│    1, 2 o 3 columnas según      │   (orden fijo; 1 col centrado,        │
│    paneles activos.             │    2 col 50/50, 3 col 33/33/33,       │
│    Cada panel tiene scroll      │    con scroll vertical propio)        │
│    interno independiente.       │                                       │
│                                 │                                       │
├─────────────────────────────────┴───────────────────────────────────────┤
│ MIDI STRIP (44px): [● Roland FP-30X] [Acorde: Cmaj7] [Notas] [Sustain]  │
│                    [Sync: +4 ms] [25|37|88] [Auto]                      │
│                    [🎛 Sonido FP-30X]  [S|M|L]  [▾ Colapsar piano]      │
├─────────────────────────────────────────────────────────────────────────┤
│ 🎹 PIANO DOCK (100% ancho, altura fija real: S=110px / M=148px / L=190) │
│  | |█| |█| | |█| |█| |█| | |█| |█| | |█| |█| |█| | ... (88 teclas real) │
└─────────────────────────────────────────────────────────────────────────┘
```

#### Detalles clave del Modo Estudio
1. **Top Utility Bar (`StudioTopBar`, 44–48 px):**
   - Sustituye al `bottom-toolbar` flotante en Modo Estudio para liberar el 100 % del borde inferior para el piano.
   - **Conserva todas las utilidades de sistema existentes:** aviso `Sin conexión` (`pwa.isOffline`), botón `Actualizar` (`pwa.needRefresh`), botón `Instalar` (`pwa.canInstall`), `ShortcutsPopover` y `SettingsDialog` (perfil, sonidos, volumen, gap y los nuevos efectos visuales).
   - **Nota:** el botón `Reordenar` y el orden arrastrable de la barra inferior pertenecen únicamente al **Modo Libre**.
   - **Fullscreen API segura:** detectar soporte (`typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function'`); ocultar el botón donde no esté soportado (ej. iPhone/Safari) y suscribirse al evento `fullscreenchange` para sincronizar el icono/estado real.
   - **Presets de vista en 1 clic:**
     - **Enfoque:** Metrónomo + Piano Dock.
     - **Sesión completa:** Metrónomo + Pomodoro + Repertorio + Piano Dock.
     - **Piano & Ritmo:** Metrónomo + Sincronización rítmica detallada + Piano Dock.
   - **Toggles de paneles visibles:** Metrónomo (`metronome`), Pomodoro (`pomodoro`), Repertorio (`repertoire`), Sincronización rítmica (`sync`). Orden fijo en v1.
2. **Main Stage (zona central adaptable):**
   - `flex-1 min-h-0` con CSS Grid dinámico según la cantidad de paneles visibles (1, 2, 3 o 4 columnas/rejilla `2x2` en desktop).
   - Cada panel tiene `min-h-0 overflow-y-auto` interno: las listas largas de Repertorio o Estadísticas hacen scroll dentro de su panel sin mover el piano de abajo.
   - Bordes discretos (`border-stone-800/80`) sobre superficie `#191613`, respetando la preferencia de `BorderGlow`.
3. **Piano Dock inferior (`PianoDock`, 100 % de ancho):**
   - **MIDI Strip (1 fila):** estado/conexión, acorde detectado, chips de notas pulsadas, Sustain, chip compacto de sincronización (`+4 ms · Perfecto`), selector `25 | 37 | 88` + `Auto`, botón `Sonido FP-30X`, selector de altura `S | M | L` y botón de colapsar/expandir.
   - **Altura real desacoplada en `PianoKeyboard`:** hoy el SVG usa `w-full h-auto` con un `viewBox` fijo; con 88 teclas a `1920 px` de ancho crecería a `~240 px` de alto en lugar de respetar `S/M/L`. En modo panorámico, `PianoKeyboard` aceptará una prop `heightPx` (o `fillHeight`) que fije la altura real del contenedor y escale el SVG con `h-full w-full preserveAspectRatio="none"` (o cálculo dinámico del ancho de tecla blanca en función del ancho medido con `ResizeObserver`), manteniendo etiquetas `C4`/`C` sin deformarse (texto en HTML/overlay o `vector-effect` / viewBox recalculado).

---

### 3.3 Inspector lateral de sonido (`MidiSoundDrawer`) — Compartido por ambos modos

Extraer el bloque *Control de sonido (FP-30X)* de [src/components/MidiPracticeCard.tsx](./src/components/MidiPracticeCard.tsx) a un componente dedicado `MidiSoundDrawer`.

- **Revisión previa de `@ui-sdk/react`:** antes de implementarlo, revisar `node_modules/@ui-sdk/react/docs/llms.txt` (según `AGENTS.md`) para comprobar si existe un primitivo de `Drawer`, `Sheet` o `Dialog` no modal reutilizable.
- **No modal:** implementado como panel lateral `<aside aria-label="Control de sonido Roland FP-30X">` **sin bloqueo de foco ni backdrop modal**, para poder tocar el piano físico y ver el teclado responder en tiempo real mientras se mueven sliders.
- **Estado siempre vivo (fuera del unmount):** `ccValues`, `tuningHz`, `transposeSemitones` y `favoriteToneIds` viven en `App` (o en un hook compartido `useMidiSoundState`), nunca en estado local efímero dentro de un drawer que se desmonta al cerrarse, para que los valores no se reinicien a defaults al cerrar/reabrir ni al cambiar de modo.
- **Scroll propio:** `overflow-y-auto` interno con cabecera fija (`Control de sonido · Roland FP-30X`, botón `Reset CC`, botón cerrar `Esc`).
- **Contenido:**
  1. Puerto de salida MIDI y canal (`1–16`).
  2. Selector de tono (56 tonos oficiales) + estrella de favoritos + chips rápidos.
  3. Sliders de expresión (Volumen, Reverb, Chorus, Brillo/Cutoff, Resonancia, Ataque, Release).
  4. Afinación (`440 Hz` / presets) y Transposición (`-12..+12`).
  5. Presets de sonido guardados (crear, aplicar, eliminar).

---

### 3.4 Correcciones para el Modo Libre (tarjetas flotantes) y móvil

1. **Usar `MidiSoundDrawer` también en Modo Libre:** el botón *Control de sonido (FP-30X)* abre el drawer lateral en vez de expandir la tarjeta 600 px hacia abajo.
2. **Altura máxima segura con cuidado en `BorderGlow`:** añadir `max-h-[calc(100dvh-5rem)]` y `overflow-y-auto` en el **contenedor interior** de la tarjeta (nunca recortando el wrapper exterior de `BorderGlow`), y verificar visualmente que el resplandor del borde siga intacto.
3. **`ResizeObserver` por tarjeta en [src/hooks/useCardLayout.ts](./src/hooks/useCardLayout.ts):** cuando una tarjeta cambie de altura (al abrir estadísticas o añadir piezas al repertorio), re-clampear su coordenada `y` dentro del viewport.
4. **Esquina inferior del `bottom-toolbar`:** en lugar de restar `72 px` en todo el ancho (desperdiciando espacio en el resto de la pantalla), mantener el área útil completa y evitar/desplazar solo si el rectángulo de la tarjeta se solapa con la esquina inferior derecha ocupada por `bottom-toolbar`.
5. **Atajo directo a Modo Estudio:** botón en la cabecera de la tarjeta `Piano USB MIDI` (*"Acoplar abajo"*) visible en desktop (`>= 960 px`) para cambiar a Modo Estudio con el Piano Dock abierto.
6. **Móvil (`< 960 px`):** mantener tarjetas apiladas en columna (`flex-col`), con scroll normal de página y el `MidiSoundDrawer` como panel superpuesto adaptable a ancho completo si se abre.

---

### 3.5 Ajustes de efectos visuales en `SettingsDialog`

Añadir una sección **Efectos visuales** en [src/components/SettingsDialog.tsx](./src/components/SettingsDialog.tsx):

- **Partículas de fondo (`ParticleRays`):** selector de 3 opciones (`Normal` | `Reducidas` | `Apagadas`):
  - `normal`: `16 500` partículas en desktop / `6 000` en móvil (comportamiento actual).
  - `reduced`: `3 500` partículas en desktop / `1 500` en móvil (menor carga visual y de GPU).
  - `off`: no monta `ParticleRays` (fondo `#0c0a09` limpio, máximo contraste).
  - Si `prefers-reduced-motion` está activo, sigue forzando `0` partículas.
- **Resplandor de bordes (`BorderGlow`):** switch encendido/apagado (`true` por defecto). Al apagarlo, renderiza un contenedor limpio con `border border-stone-800/80 bg-[#191613] rounded-3xl` sin animación ni canvas/gradientes de borde reactivos.

---

## 4. Persistencia en `localStorage` (v1)

Todas las preferencias nuevas se guardan de forma segura en `localStorage` (con try/catch y validación al leer):

| Preferencia | Clave `localStorage` | Valor por defecto |
|---|---|---|
| Modo de workspace | `metronomo:workspace-mode:v1` | `'free'` |
| Paneles visibles en Estudio | `metronomo:studio-panels:v1` | `['metronome', 'pomodoro', 'repertoire']` |
| Preset activo de Estudio | `metronomo:studio-preset:v1` | `'session'` (`'focus' \| 'session' \| 'piano'`) |
| Piano Dock colapsado | `metronomo:studio-piano-collapsed:v1` | `false` |
| Altura del Piano Dock | `metronomo:studio-piano-height:v1` | `'md'` (`'sm' \| 'md' \| 'lg'`) |
| Densidad de partículas | `metronomo:particles-mode:v1` | `'normal'` (`'normal' \| 'reduced' \| 'off'`) |
| Resplandor de bordes (`BorderGlow`) | `metronomo:border-glow:v1` | `true` |

---

## 5. Compatibilidad con tests existentes

Al extraer componentes y añadir el Modo Estudio, preservar los `data-testid` y `aria-label` actuales para no romper `src/App.test.tsx`, `src/components/PianoKeyboard.test.tsx` ni los tests de hooks:
- `draggable-card-metronome`, `draggable-card-pomodoro`, `draggable-card-repertoire`, `draggable-card-midi` (en Modo Libre).
- `midi-practice-card`, `midi-detected-chord`, `bpm-value`, `practice-timer`, `practice-total-time`, `time-signature-button`, `tap-tempo-button`, `mute-button`, `bottom-toolbar`.

---

## 6. Roadmap de implementación por fases

### Fase 0 — Extracción de paneles y estado compartido (sin cambios visuales)
- **Objetivo:** quitar JSX monolítico de [src/App.tsx](./src/App.tsx) y desacoplar el estado del teclado y del sonido MIDI antes de crear `StudioWorkspace`.
- **Archivos:**
  - `src/components/MetronomePanel.tsx` (nuevo): contenido interno del metrónomo extraído de `App.tsx` (props claras).
  - `src/components/PomodoroPanel.tsx` (nuevo): contenido interno del pomodoro + estadísticas extraído de `App.tsx`.
  - `src/hooks/usePianoViewport.ts` (nuevo): `keySpan`, `autoFollow`, `windowStart`, pausa manual y lógica de auto-seguimiento extraídos de `MidiPracticeCard.tsx`.
  - `src/hooks/useMidiSoundState.ts` (nuevo): `ccValues`, `tuningHz`, `transposeSemitones`, `favoriteToneIds`, debounce CC y reset.
  - `src/components/MidiRhythmPanel.tsx` (nuevo): bloque de sincronización rítmica detallada reutilizable en `MidiPracticeCard` y en el panel `sync` del Modo Estudio.
  - `src/App.tsx`: consumir los nuevos paneles/hooks manteniendo exactamente el mismo UI actual.
- **Criterio de hecho:**
  - [ ] Cero cambios visuales o funcionales visibles.
  - [ ] `npm run typecheck && npm run lint && npm test` pasan igual que antes.

### Fase 1 — `MidiSoundDrawer`, efectos visuales en Ajustes y arreglos del Modo Libre
- **Objetivo:** desbloquear hoy mismo los controles FP-30X, añadir controles de partículas/glow y estabilizar el Modo Libre.
- **Archivos:**
  - Revisar `node_modules/@ui-sdk/react/docs/llms.txt` antes de escribir el drawer.
  - `src/components/MidiSoundDrawer.tsx` (nuevo): `<aside>` lateral no modal con scroll propio y cierre por `Esc`.
  - `src/components/MidiPracticeCard.tsx`: reemplazar el acordeón interno por un botón que abre `MidiSoundDrawer` y usar `usePianoViewport` + `MidiRhythmPanel`.
  - `src/components/DraggableCard.tsx` y `src/hooks/useCardLayout.ts`: scroll interno seguro (sin recortar `BorderGlow`), `ResizeObserver` por tarjeta y prevención de solape con la esquina del `bottom-toolbar`.
  - `src/components/SettingsDialog.tsx` + `src/lib/visualEffects.ts` (o dentro de `workspace.ts`): selector de `ParticleRays` (`normal` / `reduced` / `off`) y switch de `BorderGlow`.
  - `src/App.tsx`: montar `MidiSoundDrawer` (estado en `useMidiSoundState` para que no se reinicie al cerrar) y aplicar las preferencias de partículas y `BorderGlow`.
- **Criterio de hecho:**
  - [ ] Abrir *Control de sonido (FP-30X)* nunca queda cortado ni oculto debajo del viewport en ningún tamaño desktop.
  - [ ] Cerrar y reabrir el drawer conserva `ccValues`, afinación, transposición y favoritos.
  - [ ] Desde Ajustes se pueden reducir/apagar las partículas y apagar el `BorderGlow` con efecto inmediato y persistencia en `localStorage`.

### Fase 2 — `PianoDock` panorámico y `StudioWorkspace` (Desktop `>= 960 px`)
- **Objetivo:** implementar el modo estructurado a pantalla completa reutilizando los paneles de la Fase 0.
- **Archivos:**
  - `src/lib/workspace.ts` (nuevo): tipos (`WorkspaceMode`, `StudioPanelId`, `StudioPresetId`, `PianoDockSize`), presets fijos (`focus`, `session`, `piano`) y helpers de `localStorage`.
  - `src/components/PianoKeyboard.tsx`: desacoplar altura y ancho en modo panorámico (`heightPx` + `ResizeObserver` para recalcular el viewBox sin deformar teclas ni etiquetas `C`/`C4`).
  - `src/components/PianoDock.tsx` (nuevo): `MIDI Strip` de 1 fila + `PianoKeyboard` a `100 %` de ancho con altura `S/M/L` (`110/148/190 px`) y colapso rápido.
  - `src/components/StudioWorkspace.tsx` (nuevo): contenedor `h-dvh flex flex-col overflow-hidden` con grid adaptable de orden fijo para `MetronomePanel`, `PomodoroPanel`, `RepertoireCard` y `MidiRhythmPanel`, más `PianoDock`.
- **Criterio de hecho:**
  - [ ] Con 88 teclas en `1280×800`, `1440×900` y `1920×1080`, el piano ocupa el 100 % del ancho y respeta exactamente la altura `S`/`M`/`L` sin deformar etiquetas.
  - [ ] El usuario puede activar/desactivar paneles, cambiar presets (*Enfoque*, *Sesión completa*, *Piano & Ritmo*), ajustar altura o colapsar el piano.
  - [ ] Alternar entre **Modo Libre** y **Modo Estudio** no detiene el metrónomo, no pierde la conexión MIDI ni el temporizador Pomodoro.

### Fase 3 — `StudioTopBar` completa, Fullscreen API, atajos y tests
- **Archivos:**
  - `src/components/StudioTopBar.tsx` (nuevo): switch `Estudio | Libre`, presets, toggles de paneles, aviso offline, `Actualizar`/`Instalar` PWA, `ShortcutsPopover`, `SettingsDialog` y botón **Fullscreen API** con detección de soporte y listener `fullscreenchange`.
  - `src/components/ShortcutsPopover.tsx`: documentar atajos `L` (alternar vista) y `F` (pantalla completa), y prioridad de `Esc`.
  - `src/App.tsx`: conectar `workspaceMode` (defecto `'free'`, solo `'studio'` cuando `isDesktop`), atajos y manejo de prioridad de `Esc`.
  - `src/lib/workspace.test.ts` (nuevo) y tests de componente para `MidiSoundDrawer`, `PianoDock` y `StudioWorkspace`.
- **Criterio de hecho:**
  - [ ] Todas las utilidades del `bottom-toolbar` (offline, PWA actualizar/instalar, atajos, ajustes) están accesibles en `StudioTopBar`.
  - [ ] En móvil (`< 960 px`), siempre se muestran tarjetas en columna.
  - [ ] `npm run typecheck && npm run lint && npm test && npm run build` pasan sin errores.

### Fase 4 (opcional, fuera del alcance v1)
- Reordenación drag-and-drop de paneles en Modo Estudio.
- Sincronización de preferencias de workspace y efectos visuales en `user_settings` ([src/lib/practiceDb.ts](./src/lib/practiceDb.ts)).
- Tirador superior arrastrable para altura continua del `PianoDock`.
