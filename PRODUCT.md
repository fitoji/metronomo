# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user:** Fito (personal music/study practice), switching between multiple user profiles or practice topics on the same device without login barriers.

## Product Purpose

Combine a precision Web Audio metronome with a Pomodoro practice timer and local practice log so every practice session—its duration, completed blocks, and what was studied—is tracked reliably in one place. Success means effortless daily practice tracking with zero account friction and full ownership of practice history.

## Positioning

A precision metronome paired with a 100% local-first, multi-user practice database (Turso WASM/OPFS + JSON backup) that requires no cloud accounts, passwords, or backend server.

## Operating Context

- **Practice sessions:** Desktop and mobile web browsers during instrument or study sessions.
- **Timing ritual:** Choosing tempo via Mälzel scale dial/presets (`50`–`190` BPM), logging what is being studied (`study_topic`), and running `25 min` (`×1`) or `50 min` (`×2`) Pomodoro blocks.
- **Data portability:** Exporting and importing per-user JSON practice backups directly from the browser.

## Capabilities and Constraints

- **Precision metronome:** Web Audio API (`AudioContext`) + Web Worker scheduling, 4-beat visual indicator, Mälzel scale dial (`CometDial`), `+/-` steppers, and 6 tempo presets (`Largo` to `Presto`), locked while playing.
- **Pomodoro practice timer:** `25 min` (1 pomodoro) and `50 min` (counts as 2 pomodoros) switchable when idle, wall-clock deadline tracking, progress bar, pause/continue/reset, and study topic input (`¿Qué estás estudiando?`).
- **Multi-user local-first database:** SQLite in-browser via `@tursodatabase/database-wasm` (OPFS) + `localStorage` profile registry (`Invitado` default + custom usernames without passwords), daily stats (streak, total time, pomodoros, active days, recent days with topics), and JSON export/import.
- **Hard constraints:**
  - 100% local-first: no backend server, no authentication/passwords, no cloud database.
  - Cross-origin isolation headers (`COOP: same-origin`, `COEP: require-corp`) required for Turso WASM (`public/_headers` and `vite.config.ts`).
  - Deployed as static assets on Cloudflare Workers (`cloudflare.config.ts`, worker name `metronomo`).
  - Spanish (`es-ES`) interface copy.

## Brand Commitments

- **Product name:** Metrónomo (`metronomo`).
- **Language:** Spanish (`es-ES`) UI and labels.

## Evidence on Hand

- Application source: `src/App.tsx`, `src/hooks/useMetronome.ts`, `src/hooks/usePracticeTimer.ts`, `src/lib/practiceDb.ts`, `src/lib/practiceStats.ts`, `src/lib/tempo.ts`, `src/lib/layout.ts`.
- UI components: `src/components/CometDial.jsx`, `src/components/BorderGlow.jsx`, `src/components/Magnet.jsx`, `src/components/CountUp.jsx`, `src/components/ParticleRays.jsx`, `src/components/PracticeStatsCard.tsx`, `src/components/SettingsDialog.tsx`, `src/components/TempoPresets.tsx`, `src/components/DraggableCard.tsx`.
- Automated tests: `src/App.test.tsx`, `src/hooks/usePracticeTimer.test.ts`, `src/lib/practiceDb.test.ts`, `src/lib/practiceStats.test.ts`, `src/lib/layout.test.ts`.
- No external marketing testimonials, benchmarks, or cloud analytics exist (and none should be fabricated).

## Product Principles

1. **Zero-friction local ownership:** Practice data lives on the user's device in SQLite/OPFS with one-click JSON export/import and passwordless profile switching.
2. **Timing accuracy first:** Both the metronome (Web Worker + `AudioContext`) and the practice timer (wall-clock deadline) prioritize drift-free precision over decorative complexity.
3. **Clear, distraction-free practice state:** Controls that could corrupt an active run (tempo changes while playing, Pomodoro duration switch while running) lock cleanly with clear visual feedback.

## Accessibility & Inclusion

- Built on `@ui-sdk/react` primitives with keyboard navigation, ARIA roles/labels (`slider`, `switch`, `progressbar`, `timer`, `dialog`), `prefers-reduced-motion` support (`Magnet`, `AnimatePresence`), and agent-operable controls (`createAgent` in `src/agent.ts`).
