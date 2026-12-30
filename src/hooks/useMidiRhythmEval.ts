import { useCallback, useEffect, useRef, useState } from 'react';
import { clampCalibrationOffsetMs } from '@/lib/midiCalibration';
import {
  DEFAULT_TIMING_THRESHOLDS,
  buildTimingThresholds,
  clampTimingToleranceMs,
  evaluateNoteOnset,
  shouldClusterOnset,
  summarizeRhythmSession,
  type BeatTarget,
  type RhythmEvaluation,
  type RhythmGridMode,
  type RhythmSessionStats,
} from '@/lib/rhythmEval';
import {
  TIMELINE_RETENTION_MS,
  describeBeatPulse,
  type TimelineBeat,
  type TimelineNote,
} from '@/lib/rhythmTimeline';

const MIDI_CALIBRATION_STORAGE_KEY = 'metronomo:midi-calibration-ms:v1';
const MIDI_TOLERANCE_STORAGE_KEY = 'metronomo:midi-rhythm-tolerance-ms:v1';

export function useMidiRhythmEval() {
  const beatTargetsRef = useRef<BeatTarget[]>([]);
  const rhythmDeltasRef = useRef<number[]>([]);
  const unmatchedCountRef = useRef(0);
  const lastClusterStartRef = useRef<number | null>(null);
  const lastClusterEvalRef = useRef<RhythmEvaluation | null>(null);
  const nextTimelineIdRef = useRef(1);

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

  const [rhythmToleranceMs, setRhythmToleranceMs] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIDI_TOLERANCE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : DEFAULT_TIMING_THRESHOLDS.onTimeMs;
      return clampTimingToleranceMs(parsed);
    } catch {
      return DEFAULT_TIMING_THRESHOLDS.onTimeMs;
    }
  });
  const rhythmToleranceRef = useRef(rhythmToleranceMs);

  useEffect(() => {
    rhythmGridModeRef.current = rhythmGridMode;
  }, [rhythmGridMode]);

  useEffect(() => {
    midiCalibrationOffsetRef.current = midiCalibrationOffsetMs;
  }, [midiCalibrationOffsetMs]);

  useEffect(() => {
    rhythmToleranceRef.current = rhythmToleranceMs;
  }, [rhythmToleranceMs]);

  const [lastRhythmEval, setLastRhythmEval] = useState<RhythmEvaluation | null>(null);
  const [rhythmStats, setRhythmStats] = useState<RhythmSessionStats>(() =>
    summarizeRhythmSession([])
  );
  const [timelineBeats, setTimelineBeats] = useState<TimelineBeat[]>([]);
  const [timelineNotes, setTimelineNotes] = useState<TimelineNote[]>([]);

  const handleChangeMidiCalibration = useCallback((offsetMs: number) => {
    const clamped = clampCalibrationOffsetMs(offsetMs);
    setMidiCalibrationOffsetMs(clamped);
    try {
      window.localStorage.setItem(MIDI_CALIBRATION_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleChangeRhythmTolerance = useCallback((toleranceMs: number) => {
    const clamped = clampTimingToleranceMs(toleranceMs);
    setRhythmToleranceMs(clamped);
    rhythmToleranceRef.current = clamped;
    try {
      window.localStorage.setItem(MIDI_TOLERANCE_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
    const thresholds = buildTimingThresholds(clamped);
    setRhythmStats(
      summarizeRhythmSession(
        rhythmDeltasRef.current,
        unmatchedCountRef.current,
        thresholds
      )
    );
  }, []);

  const handleResetRhythmStats = useCallback(() => {
    rhythmDeltasRef.current = [];
    unmatchedCountRef.current = 0;
    lastClusterStartRef.current = null;
    lastClusterEvalRef.current = null;
    setLastRhythmEval(null);
    setRhythmStats(summarizeRhythmSession([]));
    setTimelineNotes([]);
  }, []);

  const pushBeatTarget = useCallback(
    (
      targetTimeMs: number,
      outputLatencyMs: number,
      isSubdivision: boolean,
      bpm: number,
      subdivisions: number,
      beatIndex = 0,
      beatsPerBar = 4
    ) => {
      const safeSubs = Math.max(1, subdivisions);
      const stepIntervalMs = 60000 / bpm / safeSubs;
      const beatIntervalMs =
        60000 / bpm / (rhythmGridModeRef.current === 'all' ? safeSubs : 1);
      const calibratedTimeMs =
        targetTimeMs + outputLatencyMs + midiCalibrationOffsetRef.current;

      beatTargetsRef.current.push({
        timeMs: calibratedTimeMs,
        isSubdivision,
        beatIntervalMs,
      });
      if (beatTargetsRef.current.length > 32) {
        beatTargetsRef.current.shift();
      }

      const pulseInfo = describeBeatPulse(beatIndex, safeSubs);
      const beatId = nextTimelineIdRef.current;
      nextTimelineIdRef.current += 1;

      setTimelineBeats((prev) => {
        const cutoff = calibratedTimeMs - TIMELINE_RETENTION_MS;
        const kept = prev.filter((item) => item.timeMs >= cutoff);
        kept.push({
          id: beatId,
          timeMs: calibratedTimeMs,
          isSubdivision,
          isDownbeat: pulseInfo.isDownbeat,
          pulseLabel: pulseInfo.pulseLabel,
          stepIntervalMs,
          beatIndex,
          beatsPerBar,
          subdivisions: safeSubs,
        });
        return kept.length > 40 ? kept.slice(kept.length - 40) : kept;
      });
    },
    []
  );

  const clearBeatTargets = useCallback(() => {
    beatTargetsRef.current = [];
    lastClusterStartRef.current = null;
    lastClusterEvalRef.current = null;
    setTimelineBeats([]);
    setTimelineNotes([]);
  }, []);

  const evaluateOnset = useCallback(
    (timestamp: number, note = 60, velocity = 90): RhythmEvaluation => {
      const noteId = nextTimelineIdRef.current;
      nextTimelineIdRef.current += 1;

      if (shouldClusterOnset(timestamp, lastClusterStartRef.current)) {
        const clusterEval = lastClusterEvalRef.current ?? {
          verdict: 'unmatched' as const,
          deltaMs: null,
          targetTimeMs: null,
        };
        setTimelineNotes((prev) => {
          const cutoff = timestamp - TIMELINE_RETENTION_MS;
          const kept = prev.filter((item) => item.timeMs >= cutoff);
          kept.push({
            id: noteId,
            timeMs: timestamp,
            note,
            velocity,
            verdict: clusterEval.verdict,
            deltaMs: clusterEval.deltaMs,
            targetTimeMs: clusterEval.targetTimeMs,
            isClusterPrimary: false,
          });
          return kept.length > 64 ? kept.slice(kept.length - 64) : kept;
        });
        return clusterEval;
      }

      lastClusterStartRef.current = timestamp;
      const thresholds = buildTimingThresholds(rhythmToleranceRef.current);
      const evaluation = evaluateNoteOnset(
        timestamp,
        beatTargetsRef.current,
        rhythmGridModeRef.current,
        thresholds
      );
      lastClusterEvalRef.current = evaluation;
      setLastRhythmEval(evaluation);
      if (evaluation.deltaMs !== null) {
        rhythmDeltasRef.current.push(evaluation.deltaMs);
      } else {
        unmatchedCountRef.current += 1;
      }
      setRhythmStats(
        summarizeRhythmSession(
          rhythmDeltasRef.current,
          unmatchedCountRef.current,
          thresholds
        )
      );

      setTimelineNotes((prev) => {
        const cutoff = timestamp - TIMELINE_RETENTION_MS;
        const kept = prev.filter((item) => item.timeMs >= cutoff);
        kept.push({
          id: noteId,
          timeMs: timestamp,
          note,
          velocity,
          verdict: evaluation.verdict,
          deltaMs: evaluation.deltaMs,
          targetTimeMs: evaluation.targetTimeMs,
          isClusterPrimary: true,
        });
        return kept.length > 64 ? kept.slice(kept.length - 64) : kept;
      });
      return evaluation;
    },
    []
  );

  const showReplayRhythmEval = useCallback(
    (
      evaluation: RhythmEvaluation,
      note: number,
      velocity: number,
      timestamp: number
    ) => {
      const noteId = nextTimelineIdRef.current;
      nextTimelineIdRef.current += 1;
      setLastRhythmEval(evaluation);
      setTimelineNotes((prev) => {
        const cutoff = timestamp - TIMELINE_RETENTION_MS;
        const kept = prev.filter((item) => item.timeMs >= cutoff);
        kept.push({
          id: noteId,
          timeMs: timestamp,
          note,
          velocity,
          verdict: evaluation.verdict,
          deltaMs: evaluation.deltaMs,
          targetTimeMs: evaluation.targetTimeMs,
          isClusterPrimary: true,
        });
        return kept.length > 64 ? kept.slice(kept.length - 64) : kept;
      });
    },
    []
  );

  const prepareReplayTimeline = useCallback(() => {
    setTimelineBeats([]);
    setTimelineNotes([]);
  }, []);

  const getSessionSummaryForSave = useCallback(() => {
    if (rhythmDeltasRef.current.length < 4) return null;
    const thresholds = buildTimingThresholds(rhythmToleranceRef.current);
    return summarizeRhythmSession(
      rhythmDeltasRef.current,
      unmatchedCountRef.current,
      thresholds
    );
  }, []);

  return {
    rhythmGridMode,
    setRhythmGridMode,
    midiCalibrationOffsetMs,
    rhythmToleranceMs,
    lastRhythmEval,
    rhythmStats,
    timelineBeats,
    timelineNotes,
    handleChangeMidiCalibration,
    handleChangeRhythmTolerance,
    handleResetRhythmStats,
    pushBeatTarget,
    clearBeatTargets,
    evaluateOnset,
    showReplayRhythmEval,
    prepareReplayTimeline,
    getSessionSummaryForSave,
  };
}
