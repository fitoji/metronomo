# Plan: cards de metrónomo y pomodoro arrastrables con dnd-kit

> **Supuesto:** «dng» = **dnd-kit**, la librería de drag & drop. Si querías `react-dnd`
> o `@hello-pangea/dnd`, cambia solo la sección 1 y el esqueleto de la 3; el resto
> (posiciones, persistencia, clamp, responsive) se mantiene.

## 1. Librería

**Elegida: `@dnd-kit/core`** (+ `@dnd-kit/modifiers`, `@dnd-kit/utilities`).

| Criterio | dnd-kit | react-dnd | @hello-pangea/dnd |
|---|---|---|---|
| Posicionamiento libre (no listas) | Sí, con `useDraggable` y transform propio | Sí, pero requiere HTML5 DnD o backend táctil aparte | No: está diseñado para listas ordenables |
| Pointer + touch + teclado | `PointerSensor`, `TouchSensor`, `KeyboardSensor` incluidos | Solo HTML5 DnD; táctil necesita backend extra | Pointer, pero atado a listas |
| Accesibilidad de serie | `aria-roledescription`, instrucciones de teclado, foco | Manual | Buena, pero para listas |
| Peso / dependencias | ~13 kB, sin dependencias | Mayor superficie | Fork de react-beautiful-dnd (mantenimiento dudoso) |
| Encaja con posiciones absolutas | Sí: `transform` es un delta desde el inicio del drag | Media | No |

`motion` sigue en el proyecto (lo usan `CountUp` y `CometDial`), pero **no** se usa para
arrastrar: dnd-kit gestiona el gesto y `motion` queda para las animaciones existentes.

Instalación (fijar versiones en el momento, no hay red ahora para consultarlas):

```bash
pnpm add @dnd-kit/core @dnd-kit/modifiers @dnd-kit/utilities
```

## 2. Decisiones de UX

| Tema | Decisión | Motivo |
|---|---|---|
| Superficie de arrastre | **Asa** (`GripVertical`) en la cabecera de cada card, no la card entera | El dial captura punteros en su anillo y hay botones/presets: arrastrar «en cualquier sitio» dispara toques accidentales |
| Presets de tempo | Van dentro del grupo arrastrable del metrónomo | Cambian el mismo BPM; separarlos confunde. Un tercer grupo es posible más adelante |
| Al soltar | Se queda exactamente donde cae, sin inercia ni imán | Es el requisito literal |
| Persistencia | `localStorage`, clave versionada, coordenadas en px | Sobrevive recargas sin servidor |
| Reinicio | Botón discreto **Reordenar** que borra las posiciones guardadas | Una posición mala sería permanente |
| Móvil (<640 px) | Layout apilado actual, sin drag | A 390 px dos cards flotando se tapan y esconden el dial |
| Z-order | La card activa sube (`z-index: 30`) mientras se arrastra | Evita que quede debajo de la otra al solaparlas |

## 3. Arquitectura

### 3.1 Contenedor

`App.tsx` pasa de `flex ... justify-center` a un contenedor de coordenadas en `sm+`, manteniendo scroll vertical en móvil:

```tsx
<div
  ref={containerRef}
  className="relative min-h-dvh sm:h-dvh w-full overflow-x-hidden sm:overflow-hidden bg-neutral-950"
>
  <ParticleRays ... />                      {/* absolute inset-0 pointer-events-none */}
  <DndContext
    sensors={sensors}
    modifiers={[restrictToParentElement]}
    onDragEnd={handleDragEnd}
  >
    <DraggableCard id="metronome" position={positions.metronome} ...>…</DraggableCard>
    <DraggableCard id="pomodoro"  position={positions.pomodoro}  ...>…</DraggableCard>
  </DndContext>
  <button
    onClick={reset}
    className="hidden sm:inline-flex fixed bottom-4 right-4 z-20 ..."
  >
    Reordenar
  </button>
</div>
```

### 3.2 `useDraggable` con posición acumulada

dnd-kit entrega un `transform` **relativo al inicio del gesto**, así que la posición
final se compone al terminar (`delta` viene en `DragEndEvent`):

```tsx
const { attributes, listeners, setNodeRef, transform, isDragging } =
  useDraggable({ id });

const style = {
  position: 'absolute' as const,
  transform: CSS.Translate.toString({
    x: position.x + (transform?.x ?? 0),
    y: position.y + (transform?.y ?? 0),
  }),
  zIndex: isDragging ? 30 : 10,
};
```

En `onDragEnd({ delta })` se llama a `setPosition(id, clamp(position + delta))`.
Al no usar `DragOverlay`, la card sigue «viva» durante el arrastre (el dial, el
contador y el timer siguen actualizándose) y no hay salto al soltar.

### 3.3 Sensores

```tsx
const sensors = useSensors(
  useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  useSensor(TouchSensor,   { activationConstraint: { delay: 150, tolerance: 8 } }),
  useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
);
```

- `distance: 4` / `delay: 150` evitan que un clic en un control se convierta en drag.
- `freePositionCoordinates` es un `KeyboardCoordinateGetter` propio: flechas mueven
  8 px, `Shift`+flecha 32 px. El `sortableKeyboardCoordinates` de fábrica no sirve
  porque es para listas.
- La tecla `Home` se gestiona con `onKeyDown` directamente en el asa (ya que
  `KeyboardCoordinateGetter` solo corre durante un drag activo) para reiniciar esa
  card sin necesidad de iniciar arrastre.

### 3.4 Persistencia y clamp (`src/hooks/useCardLayout.ts`)

```ts
type CardId = 'metronome' | 'pomodoro';
type Point  = { x: number; y: number };
type Stored = { v: 1; cards: Record<CardId, Point> };

useCardLayout(containerRef) => {
  positions: Record<CardId, Point>;
  setPosition(id: CardId, p: Point): void;   // clampea contra el contenedor
  reset(): void;
};
```

- **Primera visita:** en `>= 640 px`, calcula en `useLayoutEffect` un layout inicial en **dos columnas centradas** (metrónomo + presets a la izquierda, pomodoro a la derecha) a partir de las dimensiones del contenedor y `offsetWidth`/`offsetHeight` de cada card, evitando desbordar `100dvh` en portátiles.
- **Clamp:** `x ∈ [0, width - cardWidth]`, `y ∈ [0, height - cardHeight]`; si la card
  es más grande que la ventana, se ancla arriba a la izquierda. Además, `restrictToParentElement` de `@dnd-kit/modifiers` evita que salga del contenedor durante el gesto.
- **Persistencia:** escritura con debounce (~200 ms) al terminar el drag, `try/catch`
  alrededor de `localStorage` (iOS modo privado) y validación al leer (JSON corrupto →
  layout por defecto, sin romper la app).
- **Resize:** `ResizeObserver` (con guarda `typeof ResizeObserver !== 'undefined'` para `jsdom`) + `resize` de `window` re-clampean; por debajo de
  640 px se ignora el layout guardado y se vuelve al apilado.

### 3.5 `DraggableCard` (`src/components/DraggableCard.tsx`)

```tsx
<div ref={setNodeRef} style={style} className="w-full max-w-md sm:absolute …">
  <div
    {...listeners} {...attributes}
    onKeyDown={(e) => {
      if (e.key === 'Home') { e.preventDefault(); onResetCard(); }
      listeners?.onKeyDown?.(e);
    }}
    aria-label={`Mover ${label}`}
    aria-roledescription="tarjeta arrastrable"
    className="hidden sm:flex cursor-grab active:cursor-grabbing touch-none p-3"
  >
    <GripVertical className="w-4 h-4 text-neutral-500" aria-hidden="true" />
  </div>
  {children}
</div>
```

- `touch-none` **solo** en el asa: el resto conserva gestos nativos.
- dnd-kit pone `role="button"`, `tabIndex={0}` y las instrucciones de teclado en el
  asa, así que se puede mover sin ratón.
- `motion.div` no hace falta aquí; si se quiere animación al soltar, un
  `transition: transform 120ms` con `prefers-reduced-motion` desactivado.

## 4. Accesibilidad

- El asa es enfocable y anuncia «Mover metrónomo / Mover pomodoro».
- Flechas mueven ±8 px, `Shift` ±32 px, `Home` reinicia.
- «Reordenar» es un botón real con `aria-label`.
- El orden del DOM no cambia: lectores de pantalla recorren metrónomo → pomodoro
  independientemente de la posición visual.
- `prefers-reduced-motion`: sin transición al soltar.

## 5. Fases

| # | Trabajo | Archivos | Estimación | Salida |
|---|---|---|---|---|
| 1 | Hook de layout + utilidades puras (`clamp`, `parse`, `serialize`) y sus tests | `src/hooks/useCardLayout.ts`, `src/lib/layout.ts`, `*.test.ts` | 2 h | Posiciones que sobreviven a recarga y resize |
| 2 | `DraggableCard` + `freePositionCoordinates` | `src/components/DraggableCard.tsx` | 1,5 h | Card arrastrable por asa, con teclado |
| 3 | Reestructurar `App.tsx` (contenedor, `DndContext`, presets dentro del grupo, botón Reordenar) | `src/App.tsx` | 1,5 h | Dos cards libres y una apilada en móvil |
| 4 | QA manual: ratón, dedo, teclado, recarga, resize, zoom, solape, móvil | — | 1 h | Criterios de 6.2 verificados |
| 5 | Tests de integración (asa presente, drag por teclado, persistencia) | `src/App.test.tsx` | 1 h | Suite verde en lo tocante a este cambio |

## 6. Validación

### 6.1 Tests

- Unitarios de `clamp`/`parse`: valores fuera de rango, JSON corrupto, versión
  desconocida, `localStorage` que lanza.
- Integración con `KeyboardSensor`: `fireEvent.keyDown` en el asa mueve la card; es
  la vía fiable en jsdom (el drag con puntero necesita rects reales).
- Los tests de agente existentes no deberían romperse: el asa añade un `role="button"`
  nuevo con nombre «Mover …», que aparece en el snapshot; si el test exige una lista
  cerrada de labels, habrá que añadirlo allí.

### 6.2 Criterios de aceptación

1. Arrastras cada card por su asa y al soltar queda exactamente ahí.
2. Recargas y reaparecen en la misma posición, sin salto visible.
3. Nunca quedan completamente fuera de la ventana; al redimensionar se recolocan.
4. <640 px: layout apilado actual, sin drag.
5. Dial, presets y botones siguen funcionando sin mover la card.
6. Teclado: asa + flechas mueven; `Home` y «Reordenar» reinician.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un clic en el dial/botón arrastra la card | Asa explícita + `activationConstraint` |
| Salto en el primer render (medir → posicionar) | `visibility: hidden` hasta tener medidas, o `useLayoutEffect` |
| Posición perdida al cambiar tamaño/zoom | Clamp en `resize`; guardar px, no porcentajes |
| iOS pull-to-refresh al arrastrar cerca del borde | `touch-action: none` solo en el asa + `overscroll-behavior: contain` |
| Cards solapadas ocultan controles | z-index de la activa + «Reordenar»; colisión suave como mejora futura |
| `localStorage` bloqueado | Degradar a estado en memoria sin avisar (o toast discreto) |

## 8. Fuera de alcance

- Reordenar por arrastre entre listas (no aplica).
- Tercer grupo arrastrable para los presets.
- Colisión/repulsión automática entre cards.
- Sincronizar posiciones entre dispositivos (Supabase).

## 9. Commits propuestos

```
feat: make metronome and pomodoro cards draggable with dnd-kit
feat: persist draggable card positions in localStorage
test: cover layout clamping and keyboard dragging
```
