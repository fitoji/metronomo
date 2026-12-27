# Project memory

## Product intent & audience

- App: a metronome (Vite + React, JSX, Tailwind, lucide-react icons).
- Users: musicians/practitioners needing a steady, reliable beat for practice.
- Core requirements: adjustable tempo, 4/4 beat with accented downbeat, audible click, visual beat indicator.
- Added: practice-time timer with pomodoro counting (25-minute cycles) — user writes in Spanish; UI copy responds to Spanish requests.

## Brand personality & voice

- Music/practice tool feel; precise, focused, uncluttered.

## Visual design & UX direction

- Large, prominent play/stop button as primary interaction; slider plus −/+ steppers for tempo.
- Tempo shortcut presets by musical terms (Largo, Adagio, Andante, Moderato, Allegro, Presto).
- Four visual beat dots synced to the tick; first (downbeat) visually highlighted as the strong beat.
- Minimal, centered single-focal-panel layout; large tap targets for use while holding an instrument.
- Practice timer panel sits below the metronome: green "Iniciar tiempo de práctica" button, pause/continue/reset controls, pomodoro counter with green checkmark, red inline error message if a save fails.

## Decisions, constraints & rationale

- Timing clock runs in a Web Worker (separate file) so the pulse stays accurate even when the main thread is busy or timers are throttled.
- Audio clicks via Web Audio API: higher-pitched/brighter click on the downbeat, lower-pitched on other beats.
- UI stack fixed: Tailwind classes, React hooks, lucide-react icons; no extra UI/icon packages unless necessary.
- Use `@/` path alias for project modules.
- Tempo control uses the traditional Mälzel scale (40, 42, 44… up to 208, with growing gaps at higher tempos) — steppers and slider snap to these marks; range is 40–208.
- Types moved to a dedicated file to fix typecheck errors; project compiles cleanly.
- Pomodoro timer: 25-min countdown with pause/continue/reset; each completed pomodoro increments a counter and is persisted to a database table (start/end timestamps) so history survives reloads. Save is passed as a callback to avoid side effects during render.
- Only completed pomodoros count; abandoning/reloading mid-cycle loses that cycle.

## Open questions & assumptions

- Assumed 4/4 with accented downbeat is sufficient; other time signatures and tap-tempo not yet requested.
- BPM is changeable during playback (implemented); confirm this matches user expectations.
- Values outside the classic Mälzel scale (30–39, >208) were removed; confirm user is okay with the trimmed range.
- User asked to use https://ui-sdk.dev/ components; explained it's an agent skill not available in this environment, so equivalent UI was built with Tailwind + lucide-react. May need revisiting if user insists.
- Pomodoro database records exist but no visible history view yet; user may want a per-day history.
- Database table stores pomodoro timestamps; note credentials, if any, must live in secure storage (never in memory or code).