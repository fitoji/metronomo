export type WorkspaceMode = 'free' | 'studio';
export type StudioPanelId = 'metronome' | 'score' | 'pomodoro' | 'repertoire' | 'sync';
export type StudioMinimizablePanelId = 'pomodoro' | 'repertoire' | 'sync';
export type StudioPresetId = 'focus' | 'reading' | 'session' | 'piano';
export type PianoDockSize = 'sm' | 'md' | 'lg';

export const WORKSPACE_MODE_STORAGE_KEY = 'metronomo:workspace-mode:v1';
export const STUDIO_PANELS_STORAGE_KEY = 'metronomo:studio-panels:v1';
export const STUDIO_PRESET_STORAGE_KEY = 'metronomo:studio-preset:v1';
export const STUDIO_MINIMIZED_STORAGE_KEY = 'metronomo:studio-minimized:v1';
export const STUDIO_METRONOME_MINIMIZED_STORAGE_KEY =
  'metronomo:studio-metronome-minimized:v1';
export const PIANO_COLLAPSED_STORAGE_KEY = 'metronomo:studio-piano-collapsed:v1';
export const PIANO_HEIGHT_STORAGE_KEY = 'metronomo:studio-piano-height:v1';

export const STUDIO_PANEL_ORDER: readonly StudioPanelId[] = [
  'metronome',
  'score',
  'pomodoro',
  'repertoire',
  'sync',
];

export const STUDIO_MINIMIZABLE_PANELS: readonly StudioMinimizablePanelId[] = [
  'pomodoro',
  'repertoire',
  'sync',
];

export const STUDIO_PANEL_LABELS: Record<StudioPanelId, string> = {
  metronome: 'Metrónomo',
  score: 'Atril',
  pomodoro: 'Pomodoro',
  repertoire: 'Repertorio',
  sync: 'Sync',
};

export const STUDIO_PRESETS: readonly {
  id: StudioPresetId;
  label: string;
  panels: readonly StudioPanelId[];
}[] = [
  { id: 'focus', label: 'Enfoque', panels: ['metronome', 'score'] },
  { id: 'reading', label: 'Lectura', panels: ['metronome', 'score', 'sync'] },
  { id: 'session', label: 'Sesión', panels: ['metronome', 'pomodoro', 'repertoire'] },
  { id: 'piano', label: 'Piano y Ritmo', panels: ['metronome', 'sync'] },
];

export const PIANO_DOCK_HEIGHTS: Record<PianoDockSize, number> = {
  sm: 110,
  md: 148,
  lg: 190,
};

export const PIANO_STRIP_HEIGHT_PX = 52;
export const PIANO_SNAP_COLLAPSED_PX = PIANO_STRIP_HEIGHT_PX;
export const PIANO_SNAP_HEIGHTS: Record<PianoDockSize, number> = {
  sm: PIANO_DOCK_HEIGHTS.sm + PIANO_STRIP_HEIGHT_PX + 20,
  md: PIANO_DOCK_HEIGHTS.md + PIANO_STRIP_HEIGHT_PX + 20,
  lg: PIANO_DOCK_HEIGHTS.lg + PIANO_STRIP_HEIGHT_PX + 20,
};

export function getPianoDockReserveHeight(
  collapsed: boolean,
  dockSize: PianoDockSize
): number {
  return collapsed ? PIANO_SNAP_COLLAPSED_PX : PIANO_SNAP_HEIGHTS[dockSize];
}

export const PIANO_DOCK_SIZE_OPTIONS: readonly { id: PianoDockSize; label: string }[] = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
];

export function normalizeStudioPanels(panels: readonly StudioPanelId[]): StudioPanelId[] {
  const set = new Set<StudioPanelId>(panels);
  const ordered = STUDIO_PANEL_ORDER.filter((id) => set.has(id));
  return ordered.length > 0 ? ordered : ['metronome'];
}

export function matchStudioPreset(panels: readonly StudioPanelId[]): StudioPresetId | null {
  const normalized = normalizeStudioPanels(panels).join(',');
  for (const preset of STUDIO_PRESETS) {
    if (normalizeStudioPanels(preset.panels).join(',') === normalized) {
      return preset.id;
    }
  }
  return null;
}

export function readStoredWorkspaceMode(): WorkspaceMode {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_MODE_STORAGE_KEY);
    return raw === 'studio' || raw === 'free' ? raw : 'free';
  } catch {
    return 'free';
  }
}

export function writeStoredWorkspaceMode(mode: WorkspaceMode): void {
  try {
    window.localStorage.setItem(WORKSPACE_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredStudioPanels(): StudioPanelId[] {
  try {
    const raw = window.localStorage.getItem(STUDIO_PANELS_STORAGE_KEY);
    if (!raw) return ['metronome', 'pomodoro', 'repertoire'];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ['metronome', 'pomodoro', 'repertoire'];
    const valid = parsed.filter((id): id is StudioPanelId =>
      (STUDIO_PANEL_ORDER as readonly string[]).includes(String(id))
    );
    return normalizeStudioPanels(valid);
  } catch {
    return ['metronome', 'pomodoro', 'repertoire'];
  }
}

export function writeStoredStudioPanels(panels: readonly StudioPanelId[]): void {
  try {
    window.localStorage.setItem(
      STUDIO_PANELS_STORAGE_KEY,
      JSON.stringify(normalizeStudioPanels(panels))
    );
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredStudioPreset(): StudioPresetId | null {
  try {
    const raw = window.localStorage.getItem(STUDIO_PRESET_STORAGE_KEY);
    if (raw === 'focus' || raw === 'reading' || raw === 'session' || raw === 'piano') return raw;
    return 'session';
  } catch {
    return 'session';
  }
}

export function writeStoredStudioPreset(preset: StudioPresetId | null): void {
  try {
    if (preset === null) {
      window.localStorage.removeItem(STUDIO_PRESET_STORAGE_KEY);
    } else {
      window.localStorage.setItem(STUDIO_PRESET_STORAGE_KEY, preset);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredStudioMinimized(): StudioMinimizablePanelId[] {
  try {
    const raw = window.localStorage.getItem(STUDIO_MINIMIZED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<StudioMinimizablePanelId>();
    const valid: StudioMinimizablePanelId[] = [];
    for (const id of parsed) {
      if (
        (STUDIO_MINIMIZABLE_PANELS as readonly string[]).includes(String(id)) &&
        !seen.has(id as StudioMinimizablePanelId)
      ) {
        seen.add(id as StudioMinimizablePanelId);
        valid.push(id as StudioMinimizablePanelId);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function writeStoredStudioMinimized(panels: readonly StudioMinimizablePanelId[]): void {
  try {
    window.localStorage.setItem(STUDIO_MINIMIZED_STORAGE_KEY, JSON.stringify(panels));
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredMetronomeMinimized(): boolean {
  try {
    return window.localStorage.getItem(STUDIO_METRONOME_MINIMIZED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeStoredMetronomeMinimized(minimized: boolean): void {
  try {
    window.localStorage.setItem(
      STUDIO_METRONOME_MINIMIZED_STORAGE_KEY,
      minimized ? '1' : '0'
    );
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredPianoCollapsed(): boolean {
  try {
    return window.localStorage.getItem(PIANO_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeStoredPianoCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(PIANO_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredPianoDockSize(): PianoDockSize {
  try {
    const raw = window.localStorage.getItem(PIANO_HEIGHT_STORAGE_KEY);
    return raw === 'sm' || raw === 'md' || raw === 'lg' ? raw : 'md';
  } catch {
    return 'md';
  }
}

export function writeStoredPianoDockSize(size: PianoDockSize): void {
  try {
    window.localStorage.setItem(PIANO_HEIGHT_STORAGE_KEY, size);
  } catch {
    // Ignore storage errors.
  }
}
