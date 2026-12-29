import { useEffect, useMemo, useRef } from 'react';
import { midiNumberToNoteName } from '@/lib/midi';
import {
  DEFAULT_TIMING_THRESHOLDS,
  RHYTHM_VERDICT_LABEL,
  type RhythmEvaluation,
  type RhythmGridMode,
  type TimingVerdict,
} from '@/lib/rhythmEval';
import {
  TIMELINE_PLAYHEAD_RATIO,
  TIMELINE_TOTAL_MS,
  buildVisibleTimelineBeats,
  computePitchRange,
  pitchToYPercent,
  type TimelineBeat,
  type TimelineNote,
} from '@/lib/rhythmTimeline';
import { cn } from '@/lib/utils';

interface RhythmTimelineProps {
  isMetronomePlaying: boolean;
  gridMode: RhythmGridMode;
  beats: readonly TimelineBeat[];
  notes: readonly TimelineNote[];
  lastEvaluation: RhythmEvaluation | null;
  toleranceMs?: number;
  className?: string;
}

function verdictPillClasses(verdict: TimingVerdict): string {
  if (verdict === 'perfect') {
    return 'border-emerald-200/90 bg-emerald-400 text-stone-950 shadow-[0_0_10px_rgba(52,211,153,0.6)]';
  }
  if (verdict === 'ontime') {
    return 'border-amber-200/90 bg-amber-300 text-stone-950 shadow-[0_0_10px_rgba(251,191,36,0.55)]';
  }
  return 'border-rose-200/85 bg-rose-400 text-stone-950 shadow-[0_0_10px_rgba(251,113,133,0.5)]';
}

function verdictBadgeClasses(verdict: TimingVerdict): string {
  if (verdict === 'perfect') {
    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
  }
  if (verdict === 'ontime') {
    return 'border-amber-400/40 bg-amber-400/15 text-amber-200';
  }
  return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
}

function verdictWhiskerColor(verdict: TimingVerdict): string {
  if (verdict === 'perfect') return 'bg-emerald-400/75';
  if (verdict === 'ontime') return 'bg-amber-300/75';
  return 'bg-rose-400/75';
}

function formatDeltaMs(deltaMs: number): string {
  return `${deltaMs > 0 ? `+${deltaMs}` : deltaMs} ms`;
}

export function RhythmTimeline({
  isMetronomePlaying,
  gridMode,
  beats,
  notes,
  lastEvaluation,
  toleranceMs = DEFAULT_TIMING_THRESHOLDS.onTimeMs,
  className,
}: RhythmTimelineProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const frozenNowRef = useRef<number | null>(null);

  const visibleBeats = useMemo(
    () => buildVisibleTimelineBeats(beats, gridMode, isMetronomePlaying),
    [beats, gridMode, isMetronomePlaying]
  );

  const originTimeMs = useMemo(() => {
    if (visibleBeats.length > 0) return visibleBeats[0].timeMs;
    if (notes.length > 0) return notes[0].timeMs;
    return 0;
  }, [notes, visibleBeats]);

  const originRef = useRef(originTimeMs);
  useEffect(() => {
    originRef.current = originTimeMs;
  }, [originTimeMs]);

  const { minPitch, maxPitch } = useMemo(() => computePitchRange(notes), [notes]);

  useEffect(() => {
    const applyTransform = (nowMs: number) => {
      const el = trackRef.current;
      if (!el) return;
      const translatePct =
        (TIMELINE_PLAYHEAD_RATIO - (nowMs - originRef.current) / TIMELINE_TOTAL_MS) *
        100;
      el.style.transform = `translate3d(${translatePct.toFixed(4)}%, 0, 0)`;
    };

    if (!isMetronomePlaying) {
      if (frozenNowRef.current === null) {
        const lastNoteMs = notes.length > 0 ? notes[notes.length - 1].timeMs : null;
        const lastBeatMs = beats.length > 0 ? beats[beats.length - 1].timeMs : null;
        frozenNowRef.current =
          lastNoteMs ?? lastBeatMs ?? performance.now();
      }
      applyTransform(frozenNowRef.current);
      return;
    }

    frozenNowRef.current = null;
    let rafId = 0;
    const step = () => {
      const now = performance.now();
      frozenNowRef.current = now;
      applyTransform(now);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [beats, isMetronomePlaying, notes, originTimeMs]);

  const onTimeBandWidthPct =
    ((toleranceMs * 2) / TIMELINE_TOTAL_MS) * 100;
  const playheadLeftPct = TIMELINE_PLAYHEAD_RATIO * 100;
  const hasHistory = beats.length > 0 || notes.length > 0;

  return (
    <div className={cn('space-y-1.5', className)}>
      <div
        data-testid="rhythm-timeline"
        role="region"
        aria-label="Línea de tiempo de sincronización rítmica"
        className="relative h-36 w-full overflow-hidden rounded-xl border border-stone-800/90 bg-[#0c0a09] shadow-inner select-none"
      >
        {/* Horizontal pitch guide lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[28%] h-px bg-stone-800/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[52%] border-t border-dashed border-stone-800/60"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[76%] h-px bg-stone-800/45"
        />

        {/* GPU-translated scrolling tape (moves right -> left) */}
        <div
          ref={trackRef}
          data-testid="rhythm-timeline-track"
          className=" absolute inset-0 h-full w-full will-change-transform"
        >
          {visibleBeats.map((beat) => {
            const leftPct = ((beat.timeMs - originTimeMs) / TIMELINE_TOTAL_MS) * 100;
            return (
              <div key={beat.id}>
                {!beat.isSubdivision && (
                  <div
                    style={{
                      left: `${leftPct}%`,
                      width: `${onTimeBandWidthPct}%`,
                    }}
                    className="pointer-events-none absolute inset-y-0 -translate-x-1/2 bg-emerald-500/[0.045]"
                    aria-hidden="true"
                  />
                )}
                <div
                  data-testid={
                    beat.isSubdivision ? 'timeline-subdivision-line' : 'timeline-beat-line'
                  }
                  style={{ left: `${leftPct}%` }}
                  className="pointer-events-none absolute inset-y-0"
                >
                  <div
                    className={cn(
                      'absolute inset-y-0 -translate-x-1/2',
                      beat.isDownbeat
                        ? 'w-[1.5px] bg-amber-400/70 shadow-[0_0_8px_rgba(251,191,36,0.35)]'
                        : beat.isSubdivision
                          ? 'w-px border-l border-dashed border-stone-700/75'
                          : 'w-px bg-stone-600/55'
                    )}
                  />
                  {beat.pulseLabel && (
                    <span
                      className={cn(
                        'absolute top-1.5 -translate-x-1/2 rounded px-1 text-[9px] font-bold tabular-nums leading-tight',
                        beat.isDownbeat
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'text-stone-500'
                      )}
                    >
                      {beat.pulseLabel}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {notes.map((item) => {
            const leftPct = ((item.timeMs - originTimeMs) / TIMELINE_TOTAL_MS) * 100;
            const topPct = pitchToYPercent(item.note, minPitch, maxPitch);
            const whiskerPct =
              item.isClusterPrimary &&
              item.deltaMs !== null &&
              Math.abs(item.deltaMs) >= 4
                ? (Math.abs(item.deltaMs) / TIMELINE_TOTAL_MS) * 100
                : 0;
            const isEarly = (item.deltaMs ?? 0) < 0;

            return (
              <div key={item.id}>
                {whiskerPct > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      left: isEarly ? `${leftPct}%` : `${leftPct - whiskerPct}%`,
                      top: `${topPct}%`,
                      width: `${whiskerPct}%`,
                    }}
                    className={cn(
                      'pointer-events-none absolute h-[1.5px] -translate-y-1/2',
                      verdictWhiskerColor(item.verdict)
                    )}
                  />
                )}
                <div
                  data-testid="timeline-note-pill"
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  title={`${midiNumberToNoteName(item.note)}${
                    item.deltaMs !== null ? ` (${formatDeltaMs(item.deltaMs)})` : ''
                  }`}
                  className={cn(
                    'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums',
                    verdictPillClasses(item.verdict)
                  )}
                >
                  {midiNumberToNoteName(item.note)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Fixed Playhead ("AHORA") */}
        <div
          aria-hidden="true"
          style={{ left: `${playheadLeftPct}%` }}
          className="pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2"
        >
          <div className="h-full w-[1.5px] bg-amber-300/80 shadow-[0_0_10px_rgba(253,230,138,0.45)]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-1.5 w-2.5 rounded-b-sm bg-amber-300" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1.5 w-2.5 rounded-t-sm bg-amber-300" />
        </div>

        {/* Soft edge vignettes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-7 bg-gradient-to-r from-[#0c0a09] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-[#0c0a09] to-transparent"
        />

        {/* Top-left live verdict / status pill */}
        <div className="pointer-events-none absolute top-2 left-2.5 z-20 flex items-center gap-1.5">
          {lastEvaluation ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-xs',
                verdictBadgeClasses(lastEvaluation.verdict)
              )}
            >
              <span>
                {RHYTHM_VERDICT_LABEL[lastEvaluation.verdict]}
                {lastEvaluation.isHalfBeat ? ' ½' : ''}
              </span>
              {lastEvaluation.deltaMs !== null && (
                <span>· {formatDeltaMs(lastEvaluation.deltaMs)}</span>
              )}
            </span>
          ) : (
            <span className="rounded-md border border-stone-800/90 bg-stone-950/80 px-2 py-0.5 text-[10px] font-medium text-stone-400 backdrop-blur-xs">
              {isMetronomePlaying
                ? 'Toca cuando la línea cruce la marca dorada'
                : hasHistory
                  ? 'Pausado · últimas notas registradas'
                  : 'Inicia el metrónomo para ver el pulso'}
            </span>
          )}
        </div>
      </div>

      {/* Spatial legend */}
      <div className="flex items-center justify-between px-0.5 text-[10px] text-stone-500 tabular-nums">
        <span>← Adelantado (izq. de línea)</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          En línea
        </span>
        <span>Atrasado (der. de línea) →</span>
      </div>
    </div>
  );
}
