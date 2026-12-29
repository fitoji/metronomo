import { useCallback, useState } from 'react';
import {
  FP30X_TUNING_PRESETS,
  readStoredSoundPresets,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
  ROLAND_FP30X_TONES,
  writeStoredSoundPresets,
  type RolandSoundPreset,
} from '@/lib/rolandFp30x';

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
      transposeSemitones: number
    ) => {
      const next: RolandSoundPreset = {
        id: `midi-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        toneId,
        ccValues,
        tuningHz,
        transposeSemitones,
      };
      setSoundPresets((prev) => {
        const updated = [next, ...prev];
        writeStoredSoundPresets(updated);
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
      setActiveSoundPresetId(preset.id);
    },
    [midi, midiOutputChannel]
  );

  const handleDeleteSoundPreset = useCallback((id: string) => {
    setSoundPresets((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      writeStoredSoundPresets(updated);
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
