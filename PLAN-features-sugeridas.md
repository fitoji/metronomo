# Plan de Features Sugeridas — Metrónomo

Roadmap priorizado de mejoras para **Metrónomo**, manteniendo los principios de [PRODUCT.md](./PRODUCT.md): **100% local-first** (Turso WASM/OPFS + `localStorage`), precisión de tiempo con **Web Worker + `AudioContext`**, interfaz en español (`es-ES`) construida sobre `@ui-sdk/react` y cobertura con Vitest + `createAgent`.

---

## Fase 1 — Quick Wins (alto impacto, baja fricción)

### 1.1 Tap Tempo
- **Descripción:** Botón en la tarjeta del metrónomo (y atajo de teclado `T`) para marcar el pulso manualmente con 3–4 toques y calcular el BPM promedio, ajustándolo al valor más cercano de `MÄLZEL_SCALE` (o libre dentro de `MIN_BPM`–`MAX_BPM`).
- **Archivos:** `src/lib/tempo.ts`, `src/App.tsx`, `src/App.test.tsx`.
- **Criterio de hecho:**
  - [x] Botón accesible con `aria-label` claro y respuesta inmediata al clic/tecla `T`.
  - [x] Reinicia el promedio si pasan >2 segundos entre toques.
  - [x] Tests unitarios de cálculo de BPM y test de interacción en `App.test.tsx`.

### 1.2 Atajos de teclado globales
- **Descripción:** Controlar el metrónomo sin soltar el instrumento o usar el mouse:
  - `Espacio`: Iniciar / Detener metrónomo (ignorando cuando el foco está en un `<input>` o `<textarea>`).
  - `ArrowLeft` / `ArrowRight`: Bajar / subir tempo en `MÄLZEL_SCALE`.
  - `M`: Silenciar / reactivar audio (mute visualizado).
- **Archivos:** `src/App.tsx`, `src/App.test.tsx`.
- **Criterio de hecho:**
  - [x] No interfiere con inputs de texto (`¿Qué estás estudiando?`, diálogos de configuración) ni con botones enfocados.
  - [x] Tests de teclado en `App.test.tsx`.

### 1.3 Aviso sonoro suave al finalizar el Pomodoro
- **Descripción:** Generar un acorde/campana suave con `AudioContext` cuando termina el bloque de 25 o 50 min, con opción para activarlo/desactivarlo en `SettingsDialog`.
- **Archivos:** `src/App.tsx`, `src/components/SettingsDialog.tsx`, `src/hooks/usePracticeTimer.ts`.
- **Criterio de hecho:**
  - [x] Suena una sola vez al completarse el bloque.
  - [x] Preferencia persistida en `localStorage` y configurable desde Configuración.

---

## Fase 2 — Metrónomo Avanzado

### 2.1 Selector de timbre y control de volumen
- **Descripción:** Permitir elegir entre timbres sintetizados con Web Audio API (click digital, woodblock/clave, hi-hat) y ajustar el volumen del metrónomo independientemente del volumen del sistema.
- **Archivos:** `src/lib/metronomeAudio.ts` (nuevo), `src/App.tsx`, `src/components/SettingsDialog.tsx`.
- **Criterio de hecho:**
  - [x] Al menos 3 timbres sintetizados sin archivos de audio externos (100% offline/PWA).
  - [x] Slider o control accesible de `@ui-sdk/react` para volumen (`0%`–`100%`) persistido en `localStorage`.

### 2.2 Acentos configurables y Gap Trainer (silenciar pulsos/compases)
- **Descripción:**
  - Tocar cualquier punto indicador de pulso para rotar su estado: **acento fuerte → pulso normal → silencio**.
  - Opción de **Gap Trainer**: silenciar automáticamente 1 compás cada N compases (ej. 3 compases con sonido, 1 en silencio) para entrenar el pulso interno.
- **Archivos:** `src/worker/protocol.ts`, `src/worker/metronome.worker.ts`, `src/hooks/useMetronome.ts`, `src/App.tsx`, `src/App.test.tsx`.
- **Criterio de hecho:**
  - [x] Cada indicador de pulso es interactivo y accesible por teclado.
  - [x] El indicador visual sigue marcando el tiempo durante los compases silenciados.

### 2.3 Entrenador de velocidad (Speed Trainer / Ramp-up)
- **Descripción:** Definir un BPM inicial, un BPM objetivo y un incremento automático (ej. `+4 BPM` cada `4 compases` o cada `1 minuto`) para estudiar pasajes técnicos progresivamente.
- **Archivos:** `src/worker/protocol.ts`, `src/worker/metronome.worker.ts`, `src/hooks/useMetronome.ts`, `src/App.tsx`.
- **Criterio de hecho:**
  - [ ] Se detiene el incremento al alcanzar el BPM objetivo.
  - [ ] Muestra claramente en la UI el progreso hacia el tempo meta.

### 2.4 Compases adicionales y subdivisiones
- **Descripción:** Ampliar la lista de ritmos (`6/8`, `5/4`, `7/8`) o agregar un selector independiente de subdivisiones (negra, corcheas, tresillos, semicorcheas) aplicable a `2/4`, `3/4` y `4/4`.
- **Archivos:** `src/lib/tempo.ts`, `src/worker/metronome.worker.ts`, `src/App.tsx`, `src/App.test.tsx`.
- **Criterio de hecho:**
  - [ ] Configuración clara y sin saturar la tarjeta principal del metrónomo.

---

## Fase 3 — Integración Metrónomo ↔ Práctica (SQLite Local)

### 3.1 Guardar BPM y ritmo en cada sesión de práctica
- **Descripción:** Extender el esquema de `practice_sessions` en Turso WASM/OPFS (`src/lib/practiceDb.ts`) para registrar el `bpm` y `time_signature` utilizados al completar un Pomodoro o sesión.
- **Archivos:** `src/lib/practiceDb.ts`, `src/lib/practiceStats.ts`, `src/components/PracticeStatsCard.tsx`, `src/lib/practiceDb.test.ts`.
- **Criterio de hecho:**
  - [ ] Migración segura de tabla existente en OPFS (columnas opcionales / `ALTER TABLE` compatible con backups JSON v1).
  - [ ] El historial reciente en `PracticeStatsCard` muestra tema, duración, BPM y ritmo.

### 3.2 Repertorio / Presets personales por perfil
- **Descripción:** Permitir guardar combinaciones favoritas vinculadas al usuario activo (ej. *"Escala Do mayor · 108 BPM · 4/4"* o *"Estudio · 84 BPM · 12/8"*) para cargar tema de estudio, BPM y ritmo en un clic.
- **Archivos:** `src/lib/practiceDb.ts`, `src/components/TempoPresets.tsx` (o nuevo componente), `src/App.tsx`.
- **Criterio de hecho:**
  - [x] CRUD básico (crear, seleccionar, eliminar) guardado localmente por usuario.
  - [x] Exportación/importación incluida en el backup JSON.

### 3.3 Meta diaria de práctica
- **Descripción:** Configurar un objetivo diario en minutos (ej. 30, 45 o 60 min) y mostrar una barra/anillo de progreso del día dentro de `PracticeStatsCard`.
- **Archivos:** `src/lib/practiceStats.ts`, `src/components/PracticeStatsCard.tsx`, `src/components/SettingsDialog.tsx`.
- **Criterio de hecho:**
  - [x] Cálculo de minutos practicados hoy desde `practice_sessions`.
  - [x] Indicador visual accesible con `@ui-sdk/react/progress`.

---

## Fase 4 — Experiencia de Sesión

### 4.1 Count-in (compás de cuenta previa)
- **Descripción:** Opción de ejecutar 1 compás de cuenta previa antes de iniciar el conteo de práctica o sincronizar el inicio del metrónomo con el botón **Iniciar** del temporizador Pomodoro.
- **Archivos:** `src/hooks/useMetronome.ts`, `src/hooks/usePracticeTimer.ts`, `src/App.tsx`.
- **Criterio de hecho:**
  - [x] Toggle opcional en la UI para vincular metrónomo y temporizador de práctica.

---

## Orden sugerido de ejecución

1. **Fase 1** (`1.1 Tap Tempo` + `1.2 Atajos de teclado` + `1.3 Aviso sonoro Pomodoro`)
2. **Fase 3.1** (Guardar BPM y ritmo en `practice_sessions`)
3. **Fase 2.1 y 2.2** (Timbres/volumen y acentos/Gap Trainer)
4. **Fase 3.2 y 3.3** (Repertorio personal y meta diaria)
5. **Fase 2.3, 2.4 y 4.1** (Speed Trainer, compases avanzados y count-in)
