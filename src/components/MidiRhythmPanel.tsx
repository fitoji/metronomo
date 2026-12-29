import { Button } from '@ui-sdk/react/button';
import { Gauge } from 'lucide-react';
import { MidiCalibrationControls } from '@/components/MidiCalibrationControls';
import { RhythmTimeline } from '@/components/RhythmTimeline';
import type { MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';
import {
  DEFAULT_TIMING_THRESHOLDS,
  TIMING_TOLERANCE_MAX_MS,
  TIMING_TOLERANCE_MIN_MS,
  TIMING_TOLERANCE_STEP_MS,
  buildTimingThresholds,
  type RhythmEvaluation,
  type RhythmGridMode,
  type RhythmSessionStats,
} from '@/lib/rhythmEval';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import type { TimelineBeat, TimelineNote } from '@/lib/rhythmTimeline';
import { cn } from '@/lib/utils';

interface MidiRhythmPanelProps {
  isMetronomePlaying: boolean;
  rhythmStats: RhythmSessionStats;
  lastEvaluation: RhythmEvaluation | null;
  gridMode: RhythmGridMode;
  onChangeGridMode: (mode: RhythmGridMode) => void;
  calibrationOffsetMs: number;
  onChangeCalibrationOffset: (offsetMs: number) => void;
  toleranceMs?: number;
  onChangeToleranceMs?: (toleranceMs: number) => void;
  onResetRhythmStats: () => void;
  timelineBeats?: readonly TimelineBeat[];
  timelineNotes?: readonly TimelineNote[];
  calibration?: MidiLatencyCalibrationState;
  className?: string;
}

const EMPTY_BEATS: readonly TimelineBeat[] = [];
const EMPTY_NOTES: readonly TimelineNote[] = [];

export function MidiRhythmPanel({
  isMetronomePlaying,
  rhythmStats,
  lastEvaluation,
  gridMode,
  onChangeGridMode,
  calibrationOffsetMs,
  onChangeCalibrationOffset,
  toleranceMs = DEFAULT_TIMING_THRESHOLDS.onTimeMs,
  onChangeToleranceMs,
  onResetRhythmStats,
  timelineBeats = EMPTY_BEATS,
  timelineNotes = EMPTY_NOTES,
  calibration,
  className,
}: MidiRhythmPanelProps) {
  const showReset = rhythmStats.evaluatedCount > 0 || timelineNotes.length > 0;

  return (
    <div
      className={cn(
        'rounded-2xl border border-stone-800/80 bg-stone-950/60 p-3.5 space-y-3',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-stone-200">
          <Gauge className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          <span>Sincronización con metrónomo</span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            onClick={() => onChangeGridMode(gridMode === 'main' ? 'all' : 'main')}
            aria-label="Cambiar rejilla de evaluación rítmica"
            className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-300 hover:border-amber-400/35 hover:text-amber-200"
          >
            {gridMode === 'main' ? 'Pulsos' : 'Subdivisión'}
          </Button>
          {showReset && (
            <Button
              onClick={onResetRhythmStats}
              aria-label="Reiniciar métricas rítmicas"
              className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-400 hover:text-stone-200"
            >
              Reiniciar
            </Button>
          )}
        </div>
      </div>

      <RhythmTimeline
        isMetronomePlaying={isMetronomePlaying}
        gridMode={gridMode}
        beats={timelineBeats}
        notes={timelineNotes}
        lastEvaluation={lastEvaluation}
        toleranceMs={toleranceMs}
      />

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Precisión</p>
          <p className="text-sm font-bold tabular-nums text-amber-300">
            {rhythmStats.evaluatedCount > 0 ? `${rhythmStats.accuracyPct}%` : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Media</p>
          <p className="text-sm font-bold tabular-nums text-stone-100">
            {rhythmStats.evaluatedCount > 0
              ? `${rhythmStats.avgOffsetMs > 0 ? `+${rhythmStats.avgOffsetMs}` : rhythmStats.avgOffsetMs} ms`
              : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Ataques</p>
          <p className="text-sm font-bold tabular-nums text-stone-100">
            {rhythmStats.evaluatedCount}
          </p>
        </div>
      </div>

      {onChangeToleranceMs && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-stone-400">
          <span className="shrink-0 tabular-nums">
            Tolerancia:{' '}
            <span className="text-stone-200">±{toleranceMs} ms</span>
            <span className="ml-1.5 text-[10px] text-stone-500">
              (perf. ±{buildTimingThresholds(toleranceMs).perfectMs})
            </span>
          </span>
          <div className="w-24">
            <Slider
              min={TIMING_TOLERANCE_MIN_MS}
              max={TIMING_TOLERANCE_MAX_MS}
              step={TIMING_TOLERANCE_STEP_MS}
              value={toleranceMs}
              onValueChange={(next) => {
                const val = Array.isArray(next) ? next[0] : next;
                onChangeToleranceMs(val);
              }}
            >
              <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                  <SliderIndicator className="h-full rounded-full bg-emerald-400/80" />
                  <SliderThumb
                    aria-label="Tolerancia de sincronización en milisegundos"
                    className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-emerald-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
        </div>
      )}

      <MidiCalibrationControls
        calibrationOffsetMs={calibrationOffsetMs}
        onChangeCalibrationOffset={onChangeCalibrationOffset}
        calibration={calibration}
      />
    </div>
  );
}
