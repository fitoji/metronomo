import { useCallback, useEffect, useState } from 'react';
import { getUserSettings, setUserSetting } from '@/lib/practiceDb';
import {
  FP30X_TUNING_PRESETS,
  readStoredSoundPresets,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
  ROLAND_FP30X_TONES,
  SOUND_PRESETS_STORAGE_KEY,
  writeStoredSoundPresets,
  type RolandSoundPreset,
  type RolandSoundPresetLayer,
} from '@/lib/rolandFp30x';

function isValidSoundPreset(item: unknown): item is RolandSoundPreset {
  if (typeof item !== 'object' || item === null) return false;
  const r = item as Record<string, unknown>;
  const validToneIds = new Set(ROLAND_FP30X_TONES.map((t) => t.id));
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    r.name.trim().length > 0 &&
    typeof r.toneId === 'string' &&
    validToneIds.has(r.toneId) &&
    typeof r.ccValues === 'object' &&
    r.ccValues !== null &&
    typeof r.tuningHz === 'number' &&
    typeof r.transposeSemitones === 'number'
  );
}

const MIDI_OUTPUT_CHANNEL_STORAGE_KEY = 'metronomo:midi-output-channel:v1';

interface MidiSendApi {
  sendTone: (msb: number, lsb: number, pc: number, channel: number) => void;
  sendControlChange: (cc: number, value: number, channel: number) => void;
  sendRpn: (
    rpnMsb: number,
    rpnLsb: number,
    dataMsb: number,
    dataLsb: number | undefined,
    channel: number
  ) => void;
  setKeyboardMode?: (mode: 0 | 1 | 2 | 3) => boolean;
  setSplitLeftTone?: (toneId: string) => boolean;
  setSplitPoint?: (noteMidi: number) => boolean;
  setSplitBalance?: (panelValue: number) => boolean;
  setSplitLeftOctaveShift?: (octave: number) => boolean;
  setSplitRightOctaveShift?: (octave: number) => boolean;
  setDualLayerTone?: (toneId: string) => boolean;
  setDualBalance?: (panelValue: number) => boolean;
  setDualTone1OctaveShift?: (octave: number) => boolean;
  setDualTone2OctaveShift?: (octave: number) => boolean;
  setTwinPianoMode?: (mode: 0 | 1) => boolean;
}

export function useMidiSoundPresets(midi: MidiSendApi) {
  const [midiOutputChannel, setMidiOutputChannel] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIDI_OUTPUT_CHANNEL_STORAGE_KEY);
      const parsed = raw ? Number(raw) : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
      return Number.isFinite(parsed) && parsed >= 1 && parsed <= 16
        ? Math.round(parsed)
        : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    } catch {
      return ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    }
  });
  const [soundPresets, setSoundPresets] = useState<RolandSoundPreset[]>(() =>
    readStoredSoundPresets()
  );
  const [activeSoundPresetId, setActiveSoundPresetId] = useState<string | null>(null);

  // Sync sound presets with SQLite `user_settings` (single source of truth across Web, Tauri & Rune).
  useEffect(() => {
    let cancelled = false;
    void getUserSettings()
      .then((settings) => {
        if (cancelled) return;
        const raw = settings[SOUND_PRESETS_STORAGE_KEY];
        if (Array.isArray(raw)) {
          const fromDb = raw.filter(isValidSoundPreset);
          setSoundPresets(fromDb);
          writeStoredSoundPresets(fromDb);
          return;
        }
        if (typeof raw === 'string') {
          try {
            const parsed = JSON.parse(raw) as unknown;
            if (Array.isArray(parsed)) {
              const fromDb = parsed.filter(isValidSoundPreset);
              setSoundPresets(fromDb);
              writeStoredSoundPresets(fromDb);
              return;
            }
          } catch {
            // Fall through to migration.
          }
        }
        const local = readStoredSoundPresets();
        if (local.length > 0) {
          void setUserSetting(SOUND_PRESETS_STORAGE_KEY, local).catch(() => {});
        }
      })
      .catch(() => {
        // Ignore DB errors in environments without SQLite initialized.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChangeMidiOutputChannel = useCallback((nextChannel: number) => {
    const clamped = Math.max(1, Math.min(16, Math.round(nextChannel)));
    setMidiOutputChannel(clamped);
    try {
      window.localStorage.setItem(MIDI_OUTPUT_CHANNEL_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleSaveSoundPreset = useCallback(
    (
      name: string,
      toneId: string,
      ccValues: Record<number, number>,
      tuningHz: number,
      transposeSemitones: number,
      layer?: RolandSoundPresetLayer
    ) => {
      const next: RolandSoundPreset = {
        id: `midi-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        toneId,
        ccValues,
        tuningHz,
        transposeSemitones,
        ...(layer ? { layer } : {}),
      };
      setSoundPresets((prev) => {
        const updated = [next, ...prev];
        writeStoredSoundPresets(updated);
        void setUserSetting(SOUND_PRESETS_STORAGE_KEY, updated).catch(() => {});
        return updated;
      });
      setActiveSoundPresetId(next.id);
    },
    []
  );

  const handleApplySoundPreset = useCallback(
    (preset: RolandSoundPreset) => {
      const tone = ROLAND_FP30X_TONES.find((t) => t.id === preset.toneId);
      if (tone) {
        midi.sendTone(tone.msb, tone.lsb, tone.pc, midiOutputChannel);
      }
      for (const [cc, val] of Object.entries(preset.ccValues)) {
        midi.sendControlChange(Number(cc), val, midiOutputChannel);
      }
      const tuning = FP30X_TUNING_PRESETS.find((p) => p.hz === preset.tuningHz);
      if (tuning) {
        midi.sendRpn(0x00, 0x01, tuning.msb, tuning.lsb, midiOutputChannel);
      }
      midi.sendRpn(
        0x00,
        0x02,
        64 + Math.max(-12, Math.min(12, Math.round(preset.transposeSemitones))),
        undefined,
        midiOutputChannel
      );
      if (preset.layer) {
        const l = preset.layer;
        midi.setKeyboardMode?.(l.keyboardMode);
        if (l.keyboardMode === 1) {
          if (l.splitLeftToneId) midi.setSplitLeftTone?.(l.splitLeftToneId);
          if (l.splitPoint !== undefined) midi.setSplitPoint?.(l.splitPoint);
          if (l.splitBalance !== undefined) midi.setSplitBalance?.(l.splitBalance);
          if (l.splitLeftOctaveShift !== undefined) {
            midi.setSplitLeftOctaveShift?.(l.splitLeftOctaveShift);
          }
          if (l.splitRightOctaveShift !== undefined) {
            midi.setSplitRightOctaveShift?.(l.splitRightOctaveShift);
          }
        } else if (l.keyboardMode === 2) {
          if (l.dualLayerToneId) midi.setDualLayerTone?.(l.dualLayerToneId);
          if (l.dualBalance !== undefined) midi.setDualBalance?.(l.dualBalance);
          if (l.dualTone1OctaveShift !== undefined) {
            midi.setDualTone1OctaveShift?.(l.dualTone1OctaveShift);
          }
          if (l.dualTone2OctaveShift !== undefined) {
            midi.setDualTone2OctaveShift?.(l.dualTone2OctaveShift);
          }
        } else if (l.keyboardMode === 3 && l.twinMode !== undefined) {
          midi.setTwinPianoMode?.(l.twinMode);
        }
      }
      setActiveSoundPresetId(preset.id);
    },
    [midi, midiOutputChannel]
  );

  const handleDeleteSoundPreset = useCallback((id: string) => {
    setSoundPresets((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      writeStoredSoundPresets(updated);
      void setUserSetting(SOUND_PRESETS_STORAGE_KEY, updated).catch(() => {});
      return updated;
    });
    setActiveSoundPresetId((prev) => (prev === id ? null : prev));
  }, []);

  return {
    midiOutputChannel,
    soundPresets,
    activeSoundPresetId,
    handleChangeMidiOutputChannel,
    handleSaveSoundPreset,
    handleApplySoundPreset,
    handleDeleteSoundPreset,
  };
}
