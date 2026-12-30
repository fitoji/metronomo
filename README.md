# Metrónomo

Metrónomo de precisión con escala Mälzel (`50`–`190` BPM), temporizador Pomodoro (`25 min` / `50 min`), historial de práctica local por usuario y soporte PWA 100% offline.

## Características principales

- **Metrónomo de precisión:** Web Audio API + Web Worker dedicado (`src/worker/metronome.worker.ts`) con indicador visual de pulsos/acentos, *gap trainer*, *tap tempo*, silencio rápido, *count-in*, dial rotatorio (`CometDial`) y presets clásicos (`Largo` a `Presto`) en panel lateral desplegable hacia la derecha.
- **Modo Estudio y Modo Libre:**
  - **Modo Estudio (desktop, pantalla completa):** consola unificada con separadores finos, presets en 1 clic (**Enfoque** con metrónomo minimalista lateral + Atril central, **Lectura**, **Sesión** y **Piano y Ritmo**), toggles de paneles visibles, soporte de **Fullscreen API** y **Piano Dock** panorámico inferior.
  - **Modo Libre:** tarjetas arrastrables y redimensionables con *snap* magnético, minimizado individual y reordenación; en móvil/tablet (`< 960 px`) se apilan en columna.
- **Piano USB / BLE MIDI y Piano Dock panorámico:**
  - Teclado adaptativo de **`25`**, **`37`**, **`61`** u **`88`** teclas con minimapa interactivo, auto-seguimiento con histéresis y altura regulable (`S`/`M`/`L`) o colapsable en Modo Estudio.
  - Controles del `PianoDock` agrupados en un **acordeón horizontal** (`hover` o `click`) para mantener la barra limpia.
  - Evaluación de **sincronización rítmica** contra el metrónomo (precisión, media en ms, pulsos/subdivisión, calibración de latencia y guardado del tipo de transporte `usb` / `ble-5ms` / `web`).
  - **Replay retrospectivo (`15 s` / `30 s` / `60 s`):** buffer circular en memoria con *Chase Events* de `CC64` que reproduce lo recién tocado en su canal original (ch 1) directo al motor del piano (`midi_play_sequence` con `std::thread::sleep_until` en Tauri/Rust y cancelación limpia; también disponible en `PianoDock` como `Replay 30s`).
  - **Limpieza técnica y dinámica sin partitura:** detección de tropezones (`grab`, `double`, `brush`, `hesitation`) escalable por BPM/subdivisión, coeficiente de variación de velocidad (`CV%`), *release velocity*, legato real y ratio de tiempo activo al teclado (`active_seconds` excluyendo pausas > 4 s).
  - **Pedales completos y fiabilidad BLE:** soporte de **sustain (`CC64`)**, **sostenuto (`CC66`)** y **una corda (`CC67`)** con indicadores en pantalla, detección empírica de rejilla **BLE 5 ms** (`≥ 99 %`), alerta de **conexión fantasma** tras el Auto-Off (30 min) del FP-30X y popover de ayuda `?` con los pasos de conexión en macOS.
- **Control de sonido Roland FP-30X (`MidiSoundDrawer`):** panel lateral **no modal** con scroll propio (permite seguir tocando el piano mientras ajustas parámetros): puerto y canal MIDI (`1–16`), catálogo de 56 tonos oficiales, favoritos, 7 sliders CC (Volumen, Reverb, Chorus, Brillo, Resonancia, Ataque, Release), afinación (RPN #1), transposición (RPN #2) y presets guardados.
- **Atril — Gran Pentagrama y acordes en tiempo real (`ScoreStaffPanel`):**
  - Detección de acordes ampliada (`7sus4`, `9`, `m9`, `maj9`, voicings `omit5`, coherencia `♯`/`♭` y fallback ante cambios de pedal) e historial de los últimos 6 acordes con *debounce* de estabilidad (`180 ms`).
  - Gran Pentagrama SVG 100 % vectorial (Clave de Sol y Clave de Fa), anti-colisión en segundas y unísonos cromáticos (`♮` explícito), escalonado de alteraciones, notas pulsadas vs sostenidas por pedal, plegado `8va`/`8vb`/`15ma`/`15mb`.
  - Toggles **`♯ / ♭`**, **`Doble | Sol | Fa`**, **`En rango`** (mantiene cualquier nota dentro de las 5 líneas ± 2 líneas adicionales), **`Etiquetas`** (para practicar lectura a primera vista), **corte de manos configurable** (`C4` / `E4` recomendado / `Auto` por mediana) y **armadura de tonalidad** (`Sin arm.`, `C`, `G`, `D`, `A`, `E`, `B`, `F`, `Bb`, `Eb`, `Ab`, `Db`), vinculables opcionalmente a cada preset de Repertorio.
  - Disponible como panel protagonista en **Modo Estudio** y dentro de `MidiPracticeCard` en **Modo Libre** (`Teclado | Atril | Ambos`).
- **Temporizador Pomodoro y Repertorio:** bloques de `25 min` (`×1`) o `50 min` (`×2`), meta diaria, listas de repertorio con presets de tempo/compás y estadísticas de práctica.
- **Efectos visuales configurables:** en **Ajustes** puedes reducir o apagar las **partículas de fondo (`ParticleRays`)** y desactivar el **resplandor de bordes (`BorderGlow`)**.
- **Base de datos local-first:** SQLite en el navegador con `@tursodatabase/database-wasm` (OPFS) y perfiles locales sin contraseñas, con respaldo en JSON (**Descargar DB** / **Cargar DB**).
- **PWA offline:** Service Worker con Workbox (`vite-plugin-pwa`) que precachea la app y el binario `.wasm` de Turso, aviso de actualización, indicador de modo sin conexión y *Screen Wake Lock* durante la práctica.

## Atajos de teclado

| Tecla | Acción |
| --- | --- |
| `Espacio` | Iniciar / detener metrónomo |
| `←` / `→` | Bajar / subir tempo (detenido) |
| `T` | Tap tempo |
| `M` | Silenciar / activar sonido |
| `L` | Alternar Modo Estudio / Modo Libre (desktop) |
| `F` | Pantalla completa (desktop, si el navegador lo soporta) |
| `Esc` | Cerrar Control de sonido FP-30X / salir de pantalla completa |

## Conexión Piano MIDI (Bluetooth y USB en macOS)

### Bluetooth Audio vs. Bluetooth MIDI en el Roland FP-30X

El **Roland FP-30X** tiene dos perfiles Bluetooth separados:

- **Bluetooth Audio (v3.0):** aparece como **`FP-30X Audio`** en *Ajustes del Sistema → Bluetooth* de macOS y sirve para enviar audio del Mac mini M4 a los altavoces del piano.
- **Bluetooth MIDI (v4.0 BLE):** aparece como **`FP-30X MIDI`**, pero en macOS **no** se empareja desde *Ajustes del Sistema*, sino desde **Configuración de Audio MIDI → Ventana → Mostrar estudio MIDI → icono Bluetooth**.
  - Si no aparece, mantén pulsado **`[Function]` + tecla `A0`** (la nota más grave) para activar Bluetooth MIDI en el piano.
  - *(Nota: para evaluar sincronización al milisegundo en la app, el cable **USB-B (`COMPUTER`)** es más preciso que BLE MIDI, que cuantiza paquetes en una rejilla de **5 ms**; el puerto rectangular USB-A del piano es solo para memorias USB. La app incluye un botón `?` junto al selector MIDI con esta guía. Chrome, Edge, Brave, Opera y Firefox soportan Web MIDI; Safari no).*

## Requisitos y scripts

```bash
pnpm install
```

| Comando | Descripción |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo Vite |
| `pnpm run typecheck` | Verificación de tipos TypeScript |
| `pnpm run lint` | Análisis estático con ESLint |
| `pnpm test` | Suite de tests con Vitest |
| `pnpm run build` | Build de producción en `dist/` + Service Worker |
| `pnpm preview` | Previsualización local de `dist/` |

> **Nota sobre `COOP`/`COEP`:** Turso WASM requiere los headers `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp`, configurados en `vite.config.ts` (desarrollo/preview) y `public/_headers` (producción). En builds de Tauri (`TAURI_ENV_PLATFORM`), `vite.config.ts` omite automáticamente `VitePWA`, el Service Worker y esos headers.

## Arquitectura dual: Web/PWA y App nativa (Rust + Tauri v2)

El mismo frontend React se conecta mediante la capa de adaptadores `src/platform/` a dos backends intercambiables:

| Capa | Web / PWA (`src/platform/web/`) | Escritorio nativo (`src/platform/tauri/` + `src-tauri/`) |
| --- | --- | --- |
| **Base de datos SQL** | `@tursodatabase/database-wasm` (OPFS) | SQLite nativo en disco (`rusqlite`, `bundled`) |
| **MIDI / SysEx** | Web MIDI API (`sysex: false`) | `midir` nativo (SysEx, host-time CoreMIDI anclado a `clock.rs`, replay `midi_play_sequence`) |
| **Audio / Metrónomo** | Web Audio API + Web Worker | `cpal` en tiempo real (`click`, `woodblock`, `hihat`, chime y pings) |
| **Exportación JSON** | `Blob` + `<a download>` | Diálogo nativo de guardado (`rfd`) |
| **Reloj monotónico** | `performance.now()` | `clock.rs` (`Instant` compartido entre MIDI y Audio) |

> **Datos locales separados e interoperables:** la web guarda sus sesiones en el navegador (OPFS / `localStorage`) y la app nativa en `app_data_dir` del sistema. Ambas comparten el mismo formato JSON, así que puedes mover datos con **Descargar DB** / **Cargar DB**.

### Compilar y ejecutar la app nativa (Tauri v2)

Requisitos: toolchain de Rust (`rustc` / `cargo`) y `tauri-cli` v2.

```bash
cargo install tauri-cli --version "^2"
cargo check --manifest-path src-tauri/Cargo.toml
cargo tauri dev      # Desarrollo en ventana nativa
cargo tauri build    # Genera el binario nativo (.app / .dmg en macOS, etc.)
```

*(En macOS, `src-tauri/Info.plist` ya incluye `NSMicrophoneUsageDescription` para la calibración acústica de latencia. Consulta `PLAN-migracion-rust-tauri.md` para el detalle de diseño.)*

## Versionado automático

El hook `.githooks/post-commit` ejecuta `scripts/bump-version.mjs` tras cada commit según [Conventional Commits](https://www.conventionalcommits.org/):

- `fix: ...` → incrementa versión `patch` (`0.1.0` → `0.1.1`)
- `feat: ...` → incrementa versión `minor` (`0.1.1` → `0.2.0`)
- `feat!: ...` o `BREAKING CHANGE:` → incrementa versión `major`

El hook crea automáticamente un commit `chore(release): vX.Y.Z` actualizando `package.json`. No hace falta hacer bump manual antes de commitear.

*(Para omitir el bump en un commit puntual: `SKIP_VERSION_BUMP=1 git commit ...`)*

## Flujo de trabajo para desplegar (Cloudflare Workers)

1. **Verifica tus cambios:**
   ```bash
   pnpm run typecheck && pnpm test
   ```
2. **Haz commit con Conventional Commits (`feat:` o `fix:`):**
   ```bash
   git add <archivos>
   git commit -m "fix: descripción del cambio"
   ```
   El hook `post-commit` actualizará `package.json` con la nueva versión.
3. **Genera el build después del commit** (para que el bundle de `.cloudflare/output/v1/workers/default/assets` incluya el nuevo `__APP_VERSION__` y regenere `sw.js`):
   ```bash
   npx cf build
   ```
4. **Despliega en Cloudflare Workers y sube a GitHub:**
   ```bash
   npx cf deploy
   git push
   ```
   *(También puedes usar `pnpm deploy`, que ejecuta `cf build && cf deploy` en un solo paso. Si es tu primera vez con `cf`, inicia sesión antes con `npx cf auth login`.)*

## Actualización de la PWA instalada

- **Actualizaciones normales:** cuando hay una nueva versión desplegada, el Service Worker la descarga en segundo plano sin interrumpir tu sesión y muestra el botón **Actualizar** abajo a la derecha. Al pulsarlo, la app recarga con la última versión conservando tus datos locales.
- **Respaldo de datos:** tus sesiones viven en el almacenamiento local del navegador (OPFS / `localStorage`). Si vas a desinstalar la PWA o limpiar datos del sitio, usa **Descargar DB** antes y **Cargar DB** después.
