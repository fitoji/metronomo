import { useCallback, useState } from 'react';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  DEFAULT_TOOLBAR_ORDER,
  type ToolbarButtonId,
} from '@/components/DraggableToolbarItem';
import { CARD_GAP_PX, clampCardGap, type CardId } from '@/lib/layout';
import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  METRONOME_SOUNDS,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import { setUserSetting, type UserSettingsRecord } from '@/lib/practiceDb';

const POMODORO_SOUND_STORAGE_KEY = 'metronomo:pomodoro-sound:v1';
const METRONOME_SOUND_STORAGE_KEY = 'metronomo:sound:v1';
const METRONOME_VOLUME_STORAGE_KEY = 'metronomo:volume:v1';
const COUNT_IN_STORAGE_KEY = 'metronomo:count-in:v1';
const TOOLBAR_ORDER_STORAGE_KEY = 'metronomo:toolbar-order:v1';
const MINIMIZED_CARDS_STORAGE_KEY = 'metronomo:minimized-cards:v1';
const PRESETS_MINIMIZED_STORAGE_KEY = 'metronomo:presets-minimized:v1';
const CARD_GAP_STORAGE_KEY = 'metronomo:card-gap:v1';

function readStoredCardGap(): number {
  try {
    const raw = window.localStorage.getItem(CARD_GAP_STORAGE_KEY);
    if (raw === null) return CARD_GAP_PX;
    return clampCardGap(Number(raw));
  } catch {
    return CARD_GAP_PX;
  }
}

function readStoredPresetsMinimized(): boolean {
  try {
    return window.localStorage.getItem(PRESETS_MINIMIZED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredMinimizedCards(): Record<CardId, boolean> {
  try {
    const raw = window.localStorage.getItem(MINIMIZED_CARDS_STORAGE_KEY);
    if (!raw) return { metronome: false, pomodoro: false, repertoire: false, midi: false };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      metronome: Boolean(parsed?.metronome),
      pomodoro: Boolean(parsed?.pomodoro),
      repertoire: Boolean(parsed?.repertoire),
      midi: Boolean(parsed?.midi),
    };
  } catch {
    return { metronome: false, pomodoro: false, repertoire: false, midi: false };
  }
}

function readStoredCountIn(): boolean {
  try {
    return window.localStorage.getItem(COUNT_IN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredPomodoroSound(): boolean {
  try {
    return window.localStorage.getItem(POMODORO_SOUND_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function readStoredMetronomeSound(): MetronomeSound {
  try {
    const raw = window.localStorage.getItem(METRONOME_SOUND_STORAGE_KEY);
    if (METRONOME_SOUNDS.some((item) => item.id === raw)) {
      return raw as MetronomeSound;
    }
    return DEFAULT_METRONOME_SOUND;
  } catch {
    return DEFAULT_METRONOME_SOUND;
  }
}

function readStoredMetronomeVolume(): number {
  try {
    const raw = window.localStorage.getItem(METRONOME_VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_METRONOME_VOLUME;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_METRONOME_VOLUME;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return DEFAULT_METRONOME_VOLUME;
  }
}

function readStoredToolbarOrder(): ToolbarButtonId[] {
  try {
    const raw = window.localStorage.getItem(TOOLBAR_ORDER_STORAGE_KEY);
    if (!raw) return [...DEFAULT_TOOLBAR_ORDER];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_TOOLBAR_ORDER];
    const valid = parsed.filter((id): id is ToolbarButtonId =>
      (DEFAULT_TOOLBAR_ORDER as readonly string[]).includes(String(id))
    );
    const missing = DEFAULT_TOOLBAR_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  } catch {
    return [...DEFAULT_TOOLBAR_ORDER];
  }
}

export function useAppPreferences() {
  const [countInEnabled, setCountInEnabled] = useState<boolean>(readStoredCountIn);
  const [metronomeSound, setMetronomeSound] = useState<MetronomeSound>(readStoredMetronomeSound);
  const [metronomeVolume, setMetronomeVolume] = useState<number>(readStoredMetronomeVolume);
  const [pomodoroSoundEnabled, setPomodoroSoundEnabled] =
    useState<boolean>(readStoredPomodoroSound);
  const [toolbarOrder, setToolbarOrder] = useState<ToolbarButtonId[]>(readStoredToolbarOrder);
  const [minimizedCards, setMinimizedCards] = useState<Record<CardId, boolean>>(
    readStoredMinimizedCards
  );
  const [presetsMinimized, setPresetsMinimized] = useState<boolean>(readStoredPresetsMinimized);
  const [cardGap, setCardGap] = useState<number>(readStoredCardGap);

  const applyDbPreferences = useCallback((settings: UserSettingsRecord) => {
    if (METRONOME_SOUNDS.some((item) => item.id === settings.metronomeSound)) {
      const sound = settings.metronomeSound as MetronomeSound;
      setMetronomeSound(sound);
      try {
        window.localStorage.setItem(METRONOME_SOUND_STORAGE_KEY, sound);
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.metronomeVolume === 'number' && Number.isFinite(settings.metronomeVolume)) {
      const volume = Math.min(1, Math.max(0, settings.metronomeVolume));
      setMetronomeVolume(volume);
      try {
        window.localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(volume));
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.pomodoroSoundEnabled === 'boolean') {
      setPomodoroSoundEnabled(settings.pomodoroSoundEnabled);
      try {
        window.localStorage.setItem(
          POMODORO_SOUND_STORAGE_KEY,
          settings.pomodoroSoundEnabled ? '1' : '0'
        );
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.countInEnabled === 'boolean') {
      setCountInEnabled(settings.countInEnabled);
      try {
        window.localStorage.setItem(COUNT_IN_STORAGE_KEY, settings.countInEnabled ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
    }
    if (Array.isArray(settings.toolbarOrder)) {
      const valid = settings.toolbarOrder.filter((id): id is ToolbarButtonId =>
        (DEFAULT_TOOLBAR_ORDER as readonly string[]).includes(String(id))
      );
      if (valid.length > 0) {
        const missing = DEFAULT_TOOLBAR_ORDER.filter((id) => !valid.includes(id));
        const nextOrder = [...valid, ...missing];
        setToolbarOrder(nextOrder);
        try {
          window.localStorage.setItem(TOOLBAR_ORDER_STORAGE_KEY, JSON.stringify(nextOrder));
        } catch {
          // Ignore storage errors.
        }
      }
    }
    if (typeof settings.minimizedCards === 'object' && settings.minimizedCards !== null) {
      const m = settings.minimizedCards as Record<string, unknown>;
      const nextMinimized = {
        metronome: Boolean(m.metronome),
        pomodoro: Boolean(m.pomodoro),
        repertoire: Boolean(m.repertoire),
        midi: Boolean(m.midi),
      };
      setMinimizedCards(nextMinimized);
      try {
        window.localStorage.setItem(MINIMIZED_CARDS_STORAGE_KEY, JSON.stringify(nextMinimized));
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.presetsMinimized === 'boolean') {
      setPresetsMinimized(settings.presetsMinimized);
      try {
        window.localStorage.setItem(
          PRESETS_MINIMIZED_STORAGE_KEY,
          settings.presetsMinimized ? '1' : '0'
        );
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.cardGap === 'number' && Number.isFinite(settings.cardGap)) {
      const nextGap = clampCardGap(settings.cardGap);
      setCardGap(nextGap);
      try {
        window.localStorage.setItem(CARD_GAP_STORAGE_KEY, String(nextGap));
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const handleToggleCountIn = useCallback((enabled: boolean) => {
    setCountInEnabled(enabled);
    try {
      window.localStorage.setItem(COUNT_IN_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('countInEnabled', enabled).catch(() => undefined);
  }, []);

  const handleTogglePomodoroSound = useCallback((enabled: boolean) => {
    setPomodoroSoundEnabled(enabled);
    try {
      window.localStorage.setItem(POMODORO_SOUND_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('pomodoroSoundEnabled', enabled).catch(() => undefined);
  }, []);

  const handleChangeMetronomeSound = useCallback((sound: MetronomeSound) => {
    setMetronomeSound(sound);
    try {
      window.localStorage.setItem(METRONOME_SOUND_STORAGE_KEY, sound);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('metronomeSound', sound).catch(() => undefined);
  }, []);

  const handleChangeMetronomeVolume = useCallback((volume: number) => {
    const clamped = Math.min(1, Math.max(0, volume));
    setMetronomeVolume(clamped);
    try {
      window.localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('metronomeVolume', clamped).catch(() => undefined);
  }, []);

  const handleChangeCardGap = useCallback((gap: number) => {
    const clamped = clampCardGap(gap);
    setCardGap(clamped);
    try {
      window.localStorage.setItem(CARD_GAP_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('cardGap', clamped).catch(() => undefined);
  }, []);

  const toggleMinimizePresets = useCallback(() => {
    setPresetsMinimized((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRESETS_MINIMIZED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      void setUserSetting('presetsMinimized', next).catch(() => undefined);
      return next;
    });
  }, []);

  const toggleMinimizeCard = useCallback((id: CardId) => {
    setMinimizedCards((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(MINIMIZED_CARDS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      void setUserSetting('minimizedCards', next).catch(() => undefined);
      return next;
    });
  }, []);

  const handleToolbarDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setToolbarOrder((prev) => {
      const oldIndex = prev.indexOf(active.id as ToolbarButtonId);
      const newIndex = prev.indexOf(over.id as ToolbarButtonId);
      if (oldIndex === -1 || newIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      try {
        window.localStorage.setItem(TOOLBAR_ORDER_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      void setUserSetting('toolbarOrder', next).catch(() => undefined);
      return next;
    });
  }, []);

  return {
    countInEnabled,
    metronomeSound,
    metronomeVolume,
    pomodoroSoundEnabled,
    toolbarOrder,
    minimizedCards,
    presetsMinimized,
    cardGap,
    applyDbPreferences,
    handleToggleCountIn,
    handleTogglePomodoroSound,
    handleChangeMetronomeSound,
    handleChangeMetronomeVolume,
    handleChangeCardGap,
    toggleMinimizePresets,
    toggleMinimizeCard,
    handleToolbarDragEnd,
  };
}
