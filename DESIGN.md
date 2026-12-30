---
name: Metrónomo
description: Precision Web Audio metronome and local-first Pomodoro practice studio with Stage Gold accents over Warm Obsidian.
colors:
  stage-gold: "#fbbf24"
  stage-gold-deep: "#f59e0b"
  stage-gold-highlight: "#fde68a"
  stage-gold-soft: "#fcd34d"
  warm-obsidian: "#0c0a09"
  studio-surface: "#191613"
  studio-surface-recessed: "#1c1917"
  studio-border: "#292524"
  studio-border-muted: "#44403c"
  ink-primary: "#f5f5f4"
  ink-secondary: "#a8a29e"
  ink-muted: "#78716c"
  pause-orange: "#fdba74"
  danger-red: "#f87171"
typography:
  display:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.05em"
    fontFeature: "'tnum' 1"
  headline:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.05em"
    fontFeature: "'tnum' 1"
  title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.stage-gold}"
    textColor: "{colors.warm-obsidian}"
    rounded: "{rounded.lg}"
    height: "64px"
    padding: "0 24px"
  button-primary-hover:
    backgroundColor: "{colors.stage-gold-soft}"
  button-secondary:
    backgroundColor: "{colors.studio-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    height: "48px"
    padding: "0 16px"
  button-floating:
    backgroundColor: "{colors.studio-surface-recessed}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  card-studio:
    backgroundColor: "{colors.studio-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.xl}"
    padding: "32px"
  input-field:
    backgroundColor: "{colors.warm-obsidian}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 12px"
---

# Design System: Metrónomo

## Overview
**Creative North Star: "The Analog Studio"**

Metrónomo is built like a warm, tactile late-night rehearsal desk: luminous **Stage Gold** instrumentation resting over a deep **Warm Obsidian** canvas illuminated by an animated ambient light-ray backdrop (`ParticleRays`). Every surface is designed to stay calm and legible during focused practice while responding physically to the musician's cursor and beat pulse.

Interactive surfaces combine **Lifted & Tactile** depth—reactive edge-lit `BorderGlow` cards, a physical rotary `CometDial`, rolling `CountUp` odometer numerals, and magnetic 3D-tilting buttons (`Magnet`)—so precision timing tools feel tangible without visual clutter.

**Key Characteristics:**
- Warm dark studio canvas (`#0c0a09`) with animated `ParticleRays` ambient light rays synced to beat pulses.
- Luminous Stage Gold (`#fbbf24`) reserved strictly for primary actions, active tempo/timer readouts, beat 1 accents, and active states.
- Tabular numeric discipline (`tabular-nums`) across BPM, countdown timers, and practice stats so digits never jitter.
- Lifted, tactile hardware feel via `BorderGlow` reactive card borders and `Magnet` cursor-tracking buttons.

## Colors
A focused dark-studio palette pairing **Warm Obsidian** surfaces with **Stage Gold** instrumentation and minimal semantic accents.

### Primary
- **Stage Gold** (`#fbbf24`): Primary CTA buttons (`Iniciar`, `Iniciar tiempo de práctica`), active BPM and Pomodoro readouts, beat 1 LED pulse, `CometDial` arc accent, and progress bar fill.
- **Stage Gold Deep** (`#f59e0b`): Gradient anchor for `BorderGlow` mesh and `ProgressIndicator` start stop.
- **Stage Gold Highlight** (`#fde68a`): High-luminance ink for `CometDial` ticks, `BorderGlow` edge highlights, and subtle focus accents.
- **Stage Gold Soft** (`#fcd34d`): Hover state for primary gold buttons and active switch/toggle labels.

### Semantic
- **Pause Orange** (`#fdba74`): Active pause button border/text (`Pausar`) to distinguish temporary hold from destructive stop.
- **Danger Red** (`#f87171`): Active metronome stop state (`Detener`) and database save error notices.

### Neutral
- **Warm Obsidian** (`#0c0a09`): Root viewport background behind `ParticleRays` and recessed input backgrounds.
- **Studio Surface** (`#191613`): Primary card surface inside `BorderGlow` and `SettingsDialog`.
- **Studio Surface Recessed** (`#1c1917`): Secondary surfaces, floating pills (`Configuración`, `Reordenar`), and preset tiles.
- **Studio Border** (`#292524`): Hairline borders on inputs, preset tiles, and stats rows.
- **Studio Border Muted** (`#44403c`): Secondary button borders and inactive switch tracks.
- **Ink Primary** (`#f5f5f4`): Headings, primary labels, and active card copy.
- **Ink Secondary** (`#a8a29e`): Supporting labels, preset titles, and inactive duration labels.
- **Ink Muted** (`#78716c`): Placeholders, section eyebrows, and disabled hints.

### Named Rules
**The Stage Gold Reserve Rule.** Never flood large surfaces with solid gold; keep `#fbbf24` to primary actions, active numeric readouts, and edge-light highlights so the dark studio canvas stays restful at night.
**The Animated Backdrop Rule.** Always preserve the `#0c0a09` canvas with `ParticleRays` behind cards rather than replacing the background with flat gradients or bright surfaces.

## Typography
**Display / Body / Label Fonts:** System sans-serif stack (`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) paired with `tabular-nums` on all live counters.

### Hierarchy
- **Display** (`700`, `4.5rem` / `72px`, line-height `1`, tracking `-0.05em`, `tabular-nums`): Primary BPM readout (`CountUp`).
- **Headline** (`700`, `3rem` / `48px`, line-height `1`, tracking `-0.05em`, `tabular-nums`): Pomodoro countdown readout (`MM:SS`).
- **Title** (`600`, `1.125rem` / `18px`, line-height `1.4`): Primary CTA button labels and dialog/card titles (`0.875rem` / `14px` semibold for card headers).
- **Body** (`500`, `0.875rem` / `14px`, line-height `1.45`): Preset BPM values, secondary buttons, and form inputs.
- **Label** (`500`, `0.75rem` / `12px`, line-height `1.35`): Floating utility pills, duration switch labels (`25 min`, `50 min`), stats rows, and helper text (`10px`–`11px` for `×2` badges and uppercase stats eyebrows).

## Layout
- **Viewport:** Full-height centered canvas (`min-h-dvh`, `lg:h-dvh lg:overflow-hidden`) with `24px` outer padding (`p-6`).
- **Desktop (`>= 1024px`):** Free-positioned draggable cards (`metronome` and `pomodoro`, max width `28rem` / `448px`) clamped inside the viewport with `24px` gap and persisted coordinates (`localStorage`), plus a `16px`-inset (`bottom-4 right-4`) floating utility cluster for **Reordenar** and **Configuración**.
- **Mobile (`< 1024px`):** Single vertical column (`gap-6`, centered `max-w-md`) with drag handles hidden and the floating **Configuración** pill anchored at `bottom-4 right-4`.
- **Card Rhythm:** `32px` inner padding (`p-8`) on primary cards (`24px` / `p-6` on `PracticeStatsCard` and `SettingsDialog`), `20px`–`32px` vertical rhythm between display readouts, controls, and action rows.
- **Settings Drawer:** `1` column below `640px`, `2` columns from `640px` (`Perfil`, `Datos y respaldo`, `Audio` | `Apariencia`, `MIDI y práctica`), and `3` height-balanced columns from `1024px` where the drawer widens to `max-w-5xl` (`Perfil` + `Audio` | `Datos y respaldo` + `MIDI y práctica` | `Apariencia`). Sections are separated by a hairline divider; a sticky footer shows `Metrónomo v<version>`.

## Elevation & Depth
**Lifted & Tactile** elevation: cards float over the animated `ParticleRays` backdrop using multi-layered ambient shadows and cursor-reactive `BorderGlow` edge lighting (`glowRadius` `32`–`36px`, `glowIntensity` `0.9`–`0.95`), while buttons lift toward the pointer with `Magnet` (`magnetStrength: 3`, `tilt: 11deg`, `scale: 1.06`).

### Shadow Vocabulary
- **Card Ambient Stack** (`rgba(0, 0, 0, 0.14)` across 6 steps from `1px 2px` to `32px 64px` in `BorderGlow.css`): Grounds `#191613` cards against `#0c0a09` without harsh drop edges.
- **Primary Gold Glow** (`0 10px 15px -3px rgba(251, 191, 36, 0.20)`): Soft warm aura beneath primary CTA buttons.
- **Dialog Backdrop** (`rgba(0, 0, 0, 0.70)` + `backdrop-filter: blur(4px)`): Isolates modal focus in `SettingsDialog`.

### Named Rules
**The Tactile Feedback Rule.** Interactive buttons use `Magnet` lift on pointer hover and `scale(0.98)` on press, but `Magnet` must be `disabled` whenever the underlying control is disabled.

## Shapes
- **Primary Cards (`BorderGlow`):** `24px` radius (`--border-radius: 24px`) with `1px` warm amber-tinted hairline border (`rgb(253 230 138 / 12%)`).
- **Primary Metronome CTA:** `16px` radius (`rounded-2xl`).
- **Secondary Buttons, Preset Tiles, Inputs & Timer Actions:** `12px` radius (`rounded-xl`).
- **Dialog & Stats Inner Tiles:** `16px`–`24px` radius (`rounded-2xl`).
- **Circular Controls & Pills:** Full pill (`9999px`) on `+/-` tempo steppers (`48px × 48px`), beat LEDs (`20px × 20px`), duration switch, `×2` badge, user profile pills, and bottom-right floating actions.

## Components
- **Primary CTA Button (`Iniciar` / `Iniciar tiempo de práctica`):** Full-width (`64px` on metronome, `48px` on pomodoro), `Stage Gold` (`#fbbf24`) fill, `#0c0a09` semibold text, `16px` / `12px` radius, wrapped in `Magnet` (`magnetStrength={3}`, `tilt={11}`, `scale={1.06}`). Hover lightens to `#fcd34d`; active scales to `0.98`.
- **Circular Stepper (`-` / `+`):** `48px × 48px` circle, `1px` border `#404040`, transparent fill, `#d4d4d4` icon, wrapped in `Magnet`. Disabled (`isPlaying` or boundary) drops opacity to `0.3` and disables `Magnet`.
- **Floating Action Pill (`Reordenar`, `Configuración`):** `9999px` pill, `rgba(28, 25, 23, 0.8)` with `backdrop-blur-md`, `1px` amber-tinted border (`rgba(253, 230, 138, 0.15)`), `8px 14px` padding, wrapped in `Magnet` inside the `bottom-4 right-4` cluster.
- **BorderGlow Card:** `#191613` surface, `24px` radius, `32px` padding, reactive conic mesh border and outer glow (`40 90 68` HSL, `coneSpread={25}`).
- **Tempo Preset Tile (`TempoPresets`):** `3`-column grid, `12px` radius, `#1c1917` translucent fill, `1px` `#292524` border. Active (`data-[pressed]`) shifts to `rgba(251, 191, 36, 0.15)` with `rgba(251, 191, 36, 0.5)` border; disabled (`isPlaying`) drops opacity to `0.4`.
- **Duration Switch (`25 min` / `50 min ×2`):** `44px × 24px` track (`#292524` unchecked, `rgba(251, 191, 36, 0.25)` checked), `18px` thumb (`#d6d3d1` → `#fcd34d`, `translate-x-5`), disabled when `practice.status !== 'idle'`.
- **Pomodoro Progress Bar (`Progress`):** `8px` height track (`#0c0a09`, `1px` `#292524` border), `linear-gradient(to right, #f59e0b, #fcd34d)` indicator with `300ms ease-out` width transition.
- **Study Topic & Settings Inputs:** `36px`–`40px` height, `12px` radius, `#0c0a09` / `#1c1917` fill, `1px` `#292524` / `#44403c` border, focus border `rgba(251, 191, 36, 0.5)`.
- **Signature Components:** `CometDial` (220px rotary BPM dial), `CountUp` (rolling odometer digits), `ParticleRays` (beat-synced ambient canvas), `PracticeStatsCard` (collapsible with `AnimatePresence` slide+scale).

## Do's and Don'ts

### Do:
- **Do** use `tabular-nums` on every timer, BPM counter, and stats metric so digits stay aligned while counting.
- **Do** wrap interactive buttons in `Magnet` (`magnetStrength={3}`, `tilt={11}`, `scale={1.06}`) and pass `disabled` through to `Magnet` when the button is inactive.
- **Do** keep `#fbbf24` (Stage Gold) for primary actions, active readouts, and beat-1 accents against `#0c0a09` / `#191613`.
- **Do** respect `prefers-reduced-motion` across `Magnet`, `CometDial`, and `AnimatePresence` transitions.

### Don't:
- **Don't** replace the animated `ParticleRays` dark background with flat light surfaces or high-saturation full-bleed backgrounds.
- **Don't** allow tempo or Pomodoro duration changes while their respective sessions are active without explicit lock/disabled states.
- **Don't** omit accessible labels (`aria-label`) on icon buttons, switches, progress bars, or inputs—every interactive control must remain discoverable by keyboard and `@ui-sdk/react/agent`.
