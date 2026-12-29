import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FP30X_TUNING_PRESETS,
  readStoredFavoriteToneIds,
  toggleFavoriteToneId,
  writeStoredFavoriteToneIds,
  type RolandSoundPreset,
} from '@/lib/rolandFp30x';

export const CC_SLIDER_CONFIG = [
  { cc: 7, label: 'Volumen (CC#7)', defaultValue: 100, relative: false },
  { cc: 91, label: 'Reverb (CC#91)', defaultValue: 40, relative: false },
  { cc: 93, label: 'Chorus (CC#93)', defaultValue: 0, relative: false },
  { cc: 74, label: 'Brillo / Cutoff (CC#74)', defaultValue: 64, relative: true },
  { cc: 71, label: 'Resonancia (CC#71)', defaultValue: 64, relative: true },
  { cc: 73, label: 'Ataque (CC#73)', defaultValue: 64, relative: true },
  { cc: 72, label: 'Release (CC#72)', defaultValue: 64, relative: true },
] as const;

export type CcValuesMap = Record<number, number>;

export function createDefaultCcValues(): CcValuesMap {
  const map: CcValuesMap = {};
  for (const item of CC_SLIDER_CONFIG) {
    map[item.cc] = item.defaultValue;
  }
  return map;
}

export interface UseMidiSoundStateOptions {
  outputChannel: number;
  sendControlChange: (cc: number, value: number, channel: number) => void;
  resetControllers: (channel: number) => void;
  sendRpn: (msb: number, lsb: number, dataMsb: number, dataLsb: number | undefined, channel: number) => void;
}

export interface UseMidiSoundStateResult {
  favoriteToneIds: string[];
  ccValues: CcValuesMap;
  tuningHz: number;
  transposeSemitones: number;
  toggleFavoriteTone: (toneId: string) => void;
  setCcValue: (cc: number, nextVal: number) => void;
  resetSoundControllers: () => void;
  setTuning: (hz: number) => void;
  setTranspose: (semitones: number) => void;
  syncFromPreset: (preset: RolandSoundPreset) => void;
}

export function useMidiSoundState({
  outputChannel,
  sendControlChange,
  resetControllers,
  sendRpn,
}: UseMidiSoundStateOptions): UseMidiSoundStateResult {
  const [favoriteToneIds, setFavoriteToneIds] = useState<string[]>(() =>
    readStoredFavoriteToneIds()
  );
  const [ccValues, setCcValues] = useState<CcValuesMap>(createDefaultCcValues);
  const [tuningHz, setTuningHz] = useState(440);
  const [transposeSemitones, setTransposeSemitones] = useState(0);
  const ccTimersRef = useRef<Record<number, number>>({});
  const ccPendingRef = useRef<Record<number, number>>({});

  const toggleFavoriteTone = useCallback((toneId: string) => {
    setFavoriteToneIds((prev) => {
      const next = toggleFavoriteToneId(prev, toneId);
      writeStoredFavoriteToneIds(next);
      return next;
    });
  }, []);

  const syncFromPreset = useCallback((preset: RolandSoundPreset) => {
    setCcValues({ ...createDefaultCcValues(), ...preset.ccValues });
    setTuningHz(preset.tuningHz);
    setTransposeSemitones(preset.transposeSemitones);
  }, []);

  const setCcValue = useCallback(
    (cc: number, nextVal: number) => {
      const clamped = Math.max(0, Math.min(127, Math.round(nextVal)));
      setCcValues((prev) => ({ ...prev, [cc]: clamped }));
      ccPendingRef.current[cc] = clamped;
      if (ccTimersRef.current[cc] !== undefined) return;
      ccTimersRef.current[cc] = window.setTimeout(() => {
        delete ccTimersRef.current[cc];
        sendControlChange(cc, ccPendingRef.current[cc], outputChannel);
      }, 45);
    },
    [outputChannel, sendControlChange]
  );

  const resetSoundControllers = useCallback(() => {
    for (const timerId of Object.values(ccTimersRef.current)) {
      window.clearTimeout(timerId);
    }
    ccTimersRef.current = {};
    setCcValues(createDefaultCcValues());
    resetControllers(outputChannel);
  }, [outputChannel, resetControllers]);

  const setTuning = useCallback(
    (hz: number) => {
      const preset = FP30X_TUNING_PRESETS.find((p) => p.hz === hz);
      if (!preset) return;
      setTuningHz(preset.hz);
      sendRpn(0x00, 0x01, preset.msb, preset.lsb, outputChannel);
    },
    [outputChannel, sendRpn]
  );

  const setTranspose = useCallback(
    (semitones: number) => {
      const clamped = Math.max(-12, Math.min(12, Math.round(semitones)));
      setTransposeSemitones(clamped);
      sendRpn(0x00, 0x02, 64 + clamped, undefined, outputChannel);
    },
    [outputChannel, sendRpn]
  );

  useEffect(() => {
    const timers = ccTimersRef.current;
    return () => {
      for (const timerId of Object.values(timers)) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  return {
    favoriteToneIds,
    ccValues,
    tuningHz,
    transposeSemitones,
    toggleFavoriteTone,
    setCcValue,
    resetSoundControllers,
    setTuning,
    setTranspose,
    syncFromPreset,
  };
}
