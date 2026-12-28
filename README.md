# Metrónomo

Metrónomo de precisión con escala Mälzel (`50`–`190` BPM), temporizador Pomodoro (`25 min` / `50 min`), historial de práctica local por usuario y soporte PWA 100% offline.

## Características principales

- **Metrónomo de precisión:** Web Audio API + Web Worker dedicado (`src/worker/metronome.worker.ts`) con indicador visual de 4 tiempos y presets clásicos (`Largo` a `Presto`).
- **Temporizador Pomodoro:** bloques de `25 min` (`×1`) o `50 min` (`×2`) con seguimiento de tema de estudio y tarjetas arrastrables en escritorio.
- **Base de datos local-first:** SQLite en el navegador con `@tursodatabase/database-wasm` (OPFS) y perfiles locales sin contraseñas, con respaldo en JSON (**Descargar DB** / **Cargar DB**).
- **PWA offline:** Service Worker con Workbox (`vite-plugin-pwa`) que precachea la app y el binario `.wasm` de Turso, aviso de actualización, indicador de modo sin conexión y *Screen Wake Lock* durante la práctica.

## Conexión Piano MIDI (Bluetooth y USB en macOS)

### Bluetooth Audio vs. Bluetooth MIDI en el Roland FP-30X

El **Roland FP-30X** tiene dos perfiles Bluetooth separados:

- **Bluetooth Audio (v3.0):** aparece como **`FP-30X Audio`** en *Ajustes del Sistema → Bluetooth* de macOS y sirve para enviar audio del Mac mini M4 a los altavoces del piano.
- **Bluetooth MIDI (v4.0 BLE):** aparece como **`FP-30X MIDI`**, pero en macOS **no** se empareja desde *Ajustes del Sistema*, sino desde **Configuración de Audio MIDI → Ventana → Mostrar estudio MIDI → icono Bluetooth**.
  - Si no aparece, mantén pulsado **`[Function]` + tecla `A0`** (la nota más grave) para activar Bluetooth MIDI en el piano.
  - *(Nota: para evaluar sincronización al milisegundo en la app, el cable **USB** sigue siendo más preciso que BLE MIDI, pero ambos aparecen como puertos MIDI en Chrome, Edge, Brave, Opera y Firefox; Safari no soporta Web MIDI).*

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

> **Nota sobre `COOP`/`COEP`:** Turso WASM requiere los headers `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp`, configurados en `vite.config.ts` (desarrollo/preview) y `public/_headers` (producción).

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
3. **Genera el build después del commit** (para que `dist/` incluya el nuevo `__APP_VERSION__` y regenere `sw.js`):
   ```bash
   pnpm run build
   ```
4. **Despliega en Cloudflare Workers y sube a GitHub:**
   ```bash
   npx wrangler deploy
   git push
   ```

## Actualización de la PWA instalada

- **Actualizaciones normales:** cuando hay una nueva versión desplegada, el Service Worker la descarga en segundo plano sin interrumpir tu sesión y muestra el botón **Actualizar** abajo a la derecha. Al pulsarlo, la app recarga con la última versión conservando tus datos locales.
- **Respaldo de datos:** tus sesiones viven en el almacenamiento local del navegador (OPFS / `localStorage`). Si vas a desinstalar la PWA o limpiar datos del sitio, usa **Descargar DB** antes y **Cargar DB** después.
