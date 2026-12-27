import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToParentElement } from '@dnd-kit/modifiers';
import { Button } from '@ui-sdk/react/button';
import { Play, Square, Minus, Plus, Timer, Pause, RotateCcw, Check } from 'lucide-react';
import CountUp from '@/components/CountUp';
import { DraggableCard, freePositionCoordinates } from '@/components/DraggableCard';
import ParticleRays from '@/components/ParticleRays';
import { TempoPresets } from '@/components/TempoPresets';
import CometDial from '@/components/CometDial';
import { useCardLayout } from '@/hooks/useCardLayout';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import { POMODORO_MINUTES, usePracticeTimer } from '@/hooks/usePracticeTimer';
import type { CardId } from '@/lib/layout';
import { supabase } from '@/lib/supabase';
import { MAX_BPM, MIN_BPM, MÄLZEL_SCALE, PRESETS, nearestScaleIndex } from '@/lib/tempo';
import { cn } from '@/lib/utils';

function App() {
  const [activeBeat, setActiveBeat] = useState(-1);
  const [beatPulse, setBeatPulse] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playingRef = useRef(false);
  const scheduledOscillatorsRef = useRef<Set<OscillatorNode>>(new Set());
  const visualTimersRef = useRef<Set<number>>(new Set());

  const savePomodoro = useCallback(async (startedAt: number, endedAt: number) => {
    const { error } = await supabase.from('practice_sessions').insert({
      started_at: new Date(startedAt).toISOString(),
      ended_at: new Date(endedAt).toISOString(),
    });
    setSaveError(Boolean(error));
  }, []);

  const practice = usePracticeTimer((startedAt, endedAt) => {
    void savePomodoro(startedAt, endedAt);
  });

  const clearScheduledClicks = useCallback(() => {
    for (const osc of scheduledOscillatorsRef.current) {
      try {
        osc.stop();
      } catch {
        // The oscillator already ended.
      }
    }
    scheduledOscillatorsRef.current.clear();
    for (const timer of visualTimersRef.current) {
      window.clearTimeout(timer);
    }
    visualTimersRef.current.clear();
  }, []);

  const handleTick = useCallback(({ beat, leadMs }: BeatEvent) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !playingRef.current) return;

    // The worker sends each beat ahead of time; schedule the click on the
    // AudioContext clock so main-thread timer jitter does not shift the pulse.
    const leadSeconds = Math.max(0, leadMs) / 1000;
    const when = ctx.currentTime + leadSeconds;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = beat === 0 ? 1000 : 600;
    gain.gain.setValueAtTime(0.4, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.1);

    scheduledOscillatorsRef.current.add(osc);
    osc.onended = () => {
      scheduledOscillatorsRef.current.delete(osc);
      gain.disconnect();
    };

    const visualTimer = window.setTimeout(() => {
      visualTimersRef.current.delete(visualTimer);
      setActiveBeat(beat);
      setBeatPulse((pulse) => pulse + 1);
    }, leadSeconds * 1000);
    visualTimersRef.current.add(visualTimer);
  }, []);

  const { isPlaying, bpm, start, stop, changeBpm } = useMetronome(handleTick);

  useEffect(() => {
    return () => {
      clearScheduledClicks();
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx) void ctx.close().catch(() => undefined);
    };
  }, [clearScheduledClicks]);

  const handlePlayStop = () => {
    if (isPlaying) {
      playingRef.current = false;
      stop();
      setActiveBeat(-1);
      clearScheduledClicks();
      return;
    }
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    void audioCtxRef.current.resume().then(() => {
      playingRef.current = true;
      start();
    });
  };

  const stepScale = (direction: 1 | -1) => {
    if (direction === -1) {
      const next = [...MÄLZEL_SCALE].reverse().find((m) => m < bpm);
      changeBpm(next ?? MIN_BPM);
    } else {
      const next = MÄLZEL_SCALE.find((m) => m > bpm);
      changeBpm(next ?? MAX_BPM);
    }
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const layout = useCardLayout(containerRef);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const id = event.active.id as CardId;
    if (id !== 'metronome' && id !== 'pomodoro') return;
    layout.moveBy(id, event.delta);
  };

  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;
  const scaleIndex = MÄLZEL_SCALE.indexOf(bpm);
  const activePresetLabel = PRESETS.find((preset) => preset.bpm === bpm)?.label ?? null;

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative min-h-dvh w-full overflow-x-hidden overscroll-contain bg-neutral-950 text-neutral-100 p-6 selection:bg-amber-400/30',
        layout.isDesktop
          ? 'sm:h-dvh sm:overflow-hidden'
          : 'flex flex-col items-center justify-center gap-6'
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <ParticleRays
          color="#fbbf24"
          particleColor="#fde68a"
          angle={0}
          spread={1}
          particleCount={16500}
          sparkle={1}
          rippleStrength={1}
          pulse={beatPulse}
          pulseStrength={activeBeat === 0 ? 1.1 : activeBeat > 0 ? 0.7 : 0}
          intro
          length={1.05}
          rayCount={10}
        />
      </div>
      <h1 className="sr-only">Metrónomo</h1>

      <DndContext
        sensors={sensors}
        modifiers={[restrictToParentElement]}
        onDragEnd={handleDragEnd}
      >
        <DraggableCard
          id="metronome"
          label="metrónomo"
          position={layout.positions.metronome}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('metronome')}
          onResetCard={() => layout.resetCard('metronome')}
        >
          <div className="rounded-3xl border border-white/10 bg-neutral-900/55 p-8 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <div className="flex items-center justify-center gap-6 mb-8">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  'w-5 h-5 rounded-full transition-all duration-100',
                  activeBeat === i
                    ? i === 0
                      ? 'bg-amber-400 scale-150 shadow-[0_0_20px_rgba(251,191,36,0.7)]'
                      : 'bg-neutral-300 scale-125 shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                    : 'bg-neutral-800'
                )}
              />
            ))}
          </div>

          <div className="text-center mb-8">
            <div className="flex items-baseline justify-center gap-2">
              <span
                data-testid="bpm-value"
                className="text-7xl font-bold tabular-nums tracking-tighter text-amber-400"
              >
                <CountUp to={bpm} from={0} duration={0.45} easing="easeOut" trigger="load" />
              </span>
              <span className="text-xl text-neutral-500 font-medium">BPM</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mb-8">
            <Button
              onClick={() => stepScale(-1)}
              disabled={isPlaying || !canDecrement}
              aria-label="Bajar tempo"
              className="w-12 h-12 rounded-full border border-neutral-700 text-neutral-300 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Minus className="w-5 h-5" />
            </Button>
            <CometDial
              value={bpm}
              min={MIN_BPM}
              max={MAX_BPM}
              step={1}
              unit=" BPM"
              label="Tempo en BPM"
              accent="#dbff00"
              ink="#eab308"
              size={220}
              thickness={8}
              disabled={isPlaying}
              onChange={(v) => {
                const index = nearestScaleIndex(v);
                if (index !== scaleIndex) changeBpm(MÄLZEL_SCALE[index]);
              }}
            />
            <Button
              onClick={() => stepScale(1)}
              disabled={isPlaying || !canIncrement}
              aria-label="Subir tempo"
              className="w-12 h-12 rounded-full border border-neutral-700 text-neutral-300 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Plus className="w-5 h-5" />
            </Button>
          </div>

          <Button
            onClick={handlePlayStop}
            aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
            className={cn(
              'w-full h-16 rounded-2xl font-semibold text-lg flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]',
              isPlaying
                ? 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
                : 'bg-amber-400 text-neutral-950 hover:bg-amber-300 shadow-lg shadow-amber-400/20'
            )}
          >
            {isPlaying ? (
              <>
                <Square className="w-5 h-5 fill-current" />
                Detener
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                Iniciar
              </>
            )}
          </Button>
          </div>
          <TempoPresets
            activeLabel={activePresetLabel}
            onSelect={(preset) => changeBpm(preset.bpm)}
            disabled={isPlaying}
          />
        </DraggableCard>

        <DraggableCard
          id="pomodoro"
          label="pomodoro"
          position={layout.positions.pomodoro}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('pomodoro')}
          onResetCard={() => layout.resetCard('pomodoro')}
        >
          <div className="rounded-3xl border border-white/10 bg-neutral-900/55 p-8 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-400/10 border border-emerald-400/20 flex items-center justify-center">
                <Timer className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Tiempo de práctica</h2>
                <p className="text-xs text-neutral-500">Un pomodoro son 25 minutos</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-sm text-neutral-400">
              <Check className="w-4 h-4 text-emerald-400" />
              <span className="tabular-nums font-medium text-neutral-200">{practice.completedPomodoros}</span>
              <span>pomodoro{practice.completedPomodoros === 1 ? '' : 's'}</span>
            </div>
          </div>

          <div className="text-center mb-6">
            <span
              data-testid="practice-timer"
              role="timer"
              aria-label={`Tiempo restante: ${String(practice.minutes).padStart(2, '0')}:${String(practice.seconds).padStart(2, '0')}`}
              className="text-5xl font-bold tabular-nums tracking-tighter text-emerald-400"
            >
              <CountUp
                to={practice.minutes}
                from={POMODORO_MINUTES}
                pad={2}
                mode="roll"
                duration={0.5}
                easing="easeOut"
                trigger="load"
              />
              <span>:</span>
              <CountUp
                to={practice.seconds}
                from={0}
                pad={2}
                mode="roll"
                duration={0.5}
                easing="easeOut"
                trigger="load"
              />
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            {practice.status === 'running' ? (
              <Button
                onClick={practice.pause}
                className="flex-1 h-12 rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400 font-medium flex items-center justify-center gap-2 hover:bg-amber-400/20 transition-colors active:scale-[0.98]"
              >
                <Pause className="w-4 h-4 fill-current" />
                Pausar
              </Button>
            ) : (
              <Button
                onClick={practice.start}
                className="flex-1 h-12 rounded-xl bg-emerald-400 text-neutral-950 font-semibold flex items-center justify-center gap-2 hover:bg-emerald-300 shadow-lg shadow-emerald-400/20 transition-colors active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current" />
                {practice.status === 'paused' ? 'Continuar' : 'Iniciar tiempo de práctica'}
              </Button>
            )}
            {practice.status !== 'idle' && (
              <Button
                onClick={practice.reset}
                aria-label="Reiniciar temporizador"
                data-agent-confirm="Reinicia el temporizador y descarta el tiempo de práctica actual"
                className="w-12 h-12 rounded-xl border border-neutral-700 text-neutral-400 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
            )}
          </div>

          {saveError && (
            <p className="mt-4 text-xs text-center text-red-400">
              No se pudo guardar el pomodoro en la base de datos.
            </p>
          )}
        </div>
        </DraggableCard>
      </DndContext>

      {layout.isDesktop && (
        <Button
          onClick={layout.reset}
          aria-label="Reordenar tarjetas"
          className="fixed bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-full border border-white/10 bg-neutral-900/75 px-3.5 py-2 text-xs font-medium text-neutral-300 shadow-lg backdrop-blur-md transition-colors hover:bg-neutral-800 hover:text-neutral-100"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reordenar
        </Button>
      )}
    </div>
  );
}

export default App;
