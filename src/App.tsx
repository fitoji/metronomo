import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square, Minus, Plus, Music4, Timer, Pause, RotateCcw, Check } from 'lucide-react';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import { usePracticeTimer } from '@/hooks/usePracticeTimer';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

const MÄLZEL_SCALE = [
  40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 63, 66, 69, 72, 76, 80, 84, 88,
  92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 168, 176,
  184, 192, 200, 208,
];
const MIN_BPM = MÄLZEL_SCALE[0];
const MAX_BPM = MÄLZEL_SCALE[MÄLZEL_SCALE.length - 1];

const PRESETS = [
  { label: 'Largo', bpm: 50 },
  { label: 'Adagio', bpm: 76 },
  { label: 'Andante', bpm: 100 },
  { label: 'Moderato', bpm: 120 },
  { label: 'Allegro', bpm: 156 },
  { label: 'Presto', bpm: 190 },
];

function App() {
  const [activeBeat, setActiveBeat] = useState(-1);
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

  const nearestScaleIndex = (value: number) => {
    let best = 0;
    for (let i = 1; i < MÄLZEL_SCALE.length; i++) {
      if (Math.abs(MÄLZEL_SCALE[i] - value) < Math.abs(MÄLZEL_SCALE[best] - value)) best = i;
    }
    return best;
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

  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center p-6 selection:bg-amber-400/30">
      <div className="w-full max-w-md">
        <header className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-full bg-amber-400/10 border border-amber-400/20 flex items-center justify-center">
            <Music4 className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Metrónomo</h1>
            <p className="text-sm text-neutral-500">Pulso estable con reloj en segundo plano</p>
          </div>
        </header>

        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 shadow-2xl shadow-black/50">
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
              <span className="text-7xl font-bold tabular-nums tracking-tighter text-amber-400">{bpm}</span>
              <span className="text-xl text-neutral-500 font-medium">BPM</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mb-8">
            <button
              onClick={() => stepScale(-1)}
              disabled={isPlaying || !canDecrement}
              aria-label="Bajar tempo"
              className="w-12 h-12 rounded-full border border-neutral-700 text-neutral-300 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Minus className="w-5 h-5" />
            </button>
            <input
              type="range"
              min={0}
              max={MÄLZEL_SCALE.length - 1}
              value={MÄLZEL_SCALE.indexOf(bpm) === -1 ? nearestScaleIndex(bpm) : MÄLZEL_SCALE.indexOf(bpm)}
              onChange={(e) => changeBpm(MÄLZEL_SCALE[Number(e.target.value)])}
              aria-label="Tempo en BPM"
              className="flex-1 accent-amber-400 cursor-pointer disabled:cursor-not-allowed"
              disabled={isPlaying}
            />
            <button
              onClick={() => stepScale(1)}
              disabled={isPlaying || !canIncrement}
              aria-label="Subir tempo"
              className="w-12 h-12 rounded-full border border-neutral-700 text-neutral-300 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <button
            onClick={handlePlayStop}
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
          </button>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 mt-6 shadow-2xl shadow-black/50">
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
            <span className="text-5xl font-bold tabular-nums tracking-tighter text-emerald-400">
              {String(practice.minutes).padStart(2, '0')}:{String(practice.seconds).padStart(2, '0')}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            {practice.status === 'running' ? (
              <button
                onClick={practice.pause}
                className="flex-1 h-12 rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400 font-medium flex items-center justify-center gap-2 hover:bg-amber-400/20 transition-colors active:scale-[0.98]"
              >
                <Pause className="w-4 h-4 fill-current" />
                Pausar
              </button>
            ) : (
              <button
                onClick={practice.start}
                className="flex-1 h-12 rounded-xl bg-emerald-400 text-neutral-950 font-semibold flex items-center justify-center gap-2 hover:bg-emerald-300 shadow-lg shadow-emerald-400/20 transition-colors active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current" />
                {practice.status === 'paused' ? 'Continuar' : 'Iniciar tiempo de práctica'}
              </button>
            )}
            {practice.status !== 'idle' && (
              <button
                onClick={practice.reset}
                aria-label="Reiniciar temporizador"
                className="w-12 h-12 rounded-xl border border-neutral-700 text-neutral-400 flex items-center justify-center hover:bg-neutral-800 hover:border-neutral-600 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {saveError && (
            <p className="mt-4 text-xs text-center text-red-400">
              No se pudo guardar el pomodoro en la base de datos.
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 mt-6">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() => changeBpm(preset.bpm)}
              disabled={isPlaying}
              className={cn(
                'py-3 px-2 rounded-xl border text-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                bpm === preset.bpm
                  ? 'border-amber-400/40 bg-amber-400/10'
                  : 'border-neutral-800 hover:border-neutral-700 hover:bg-neutral-900'
              )}
            >
              <span className="block text-xs text-neutral-500">{preset.label}</span>
              <span className="block text-sm font-medium text-neutral-200">{preset.bpm} BPM</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default App;
