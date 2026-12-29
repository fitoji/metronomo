import { useCallback, useEffect, useRef, useState } from 'react';
import { clampCalibrationOffsetMs } from '@/lib/midiCalibration';
import {
  evaluateNoteOnset,
  shouldClusterOnset,
  summarizeRhythmSession,
  type BeatTarget,
  type RhythmEvaluation,
  type RhythmGridMode,
  type RhythmSessionStats,
} from '@/lib/rhythmEval';

const MIDI_CALIBRATION_STORAGE_KEY = 'metronomo:midi-calibration-ms:v1';

export function useMidiRhythmEval() {
  const beatTargetsRef = useRef<BeatTarget[]>([]);
  const rhythmDeltasRef = useRef<number[]>([]);
  const unmatchedCountRef = useRef(0);
  const lastClusterStartRef = useRef<number | null>(null);

  const [rhythmGridMode, setRhythmGridMode] = useState<RhythmGridMode>('main');
  const rhythmGridModeRef = useRef<RhythmGridMode>(rhythmGridMode);

  const [midiCalibrationOffsetMs, setMidiCalibrationOffsetMs] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIDI_CALIBRATION_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return clampCalibrationOffsetMs(parsed);
    } catch {
      return 0;
    }
  });
  const midiCalibrationOffsetRef = useRef(midiCalibrationOffsetMs);

  useEffect(() => {
    rhythmGridModeRef.current = rhythmGridMode;
  }, [rhythmGridMode]);

  useEffect(() => {
    midiCalibrationOffsetRef.current = midiCalibrationOffsetMs;
  }, [midiCalibrationOffsetMs]);

  const [lastRhythmEval, setLastRhythmEval] = useState<RhythmEvaluation | null>(null);
  const [rhythmStats, setRhythmStats] = useState<RhythmSessionStats>(() =>
    summarizeRhythmSession([])
  );

  const handleChangeMidiCalibration = useCallback((offsetMs: number) => {
    const clamped = clampCalibrationOffsetMs(offsetMs);
    setMidiCalibrationOffsetMs(clamped);
    try {
      window.localStorage.setItem(MIDI_CALIBRATION_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleResetRhythmStats = useCallback(() => {
    rhythmDeltasRef.current = [];
    unmatchedCountRef.current = 0;
    lastClusterStartRef.current = null;
    setLastRhythmEval(null);
    setRhythmStats(summarizeRhythmSession([]));
  }, []);

  const pushBeatTarget = useCallback(
    (targetTimeMs: number, outputLatencyMs: number, isSubdivision: boolean, bpm: number, subdivisions: number) => {
      const beatIntervalMs = 60000 / bpm / (rhythmGridModeRef.current === 'all' ? subdivisions : 1);
      beatTargetsRef.current.push({
        timeMs: targetTimeMs + outputLatencyMs + midiCalibrationOffsetRef.current,
        isSubdivision,
        beatIntervalMs,
      });
      if (beatTargetsRef.current.length > 32) {
        beatTargetsRef.current.shift();
      }
    },
    []
  );

  const clearBeatTargets = useCallback(() => {
    beatTargetsRef.current = [];
    lastClusterStartRef.current = null;
  }, []);

  const evaluateOnset = useCallback((timestamp: number) => {
    if (shouldClusterOnset(timestamp, lastClusterStartRef.current)) return;
    lastClusterStartRef.current = timestamp;
    const evaluation = evaluateNoteOnset(
      timestamp,
      beatTargetsRef.current,
      rhythmGridModeRef.current
    );
    setLastRhythmEval(evaluation);
    if (evaluation.deltaMs !== null) {
      rhythmDeltasRef.current.push(evaluation.deltaMs);
    } else {
      unmatchedCountRef.current += 1;
    }
    setRhythmStats(summarizeRhythmSession(rhythmDeltasRef.current, unmatchedCountRef.current));
  }, []);

  const getSessionSummaryForSave = useCallback(() => {
    if (rhythmDeltasRef.current.length < 4) return null;
    return summarizeRhythmSession(rhythmDeltasRef.current, unmatchedCountRef.current);
  }, []);

  return {
    rhythmGridMode,
    setRhythmGridMode,
    midiCalibrationOffsetMs,
    lastRhythmEval,
    rhythmStats,
    handleChangeMidiCalibration,
    handleResetRhythmStats,
    pushBeatTarget,
    clearBeatTargets,
    evaluateOnset,
    getSessionSummaryForSave,
  };
}
