import { useEffect, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Drawer,
  DrawerContent,
  DrawerHandle,
  DrawerTitle,
} from '@ui-sdk/react/drawer';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Music2,
  Piano,
  Plug,
  PlugZap,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
} from 'lucide-react';
import { PianoKeyboard } from '@/components/PianoKeyboard';
import { StudioSelect } from '@/components/StudioSelect';
import { StudioTooltip } from '@/components/StudioTooltip';
import { MidiConnectionHelpPopover } from '@/components/MidiConnectionHelpPopover';
import type { MidiReplayControls } from '@/components/MidiPracticeCard';
import type { StumbleSummary } from '@/lib/stumbles';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import type { UsePianoViewportResult } from '@/hooks/usePianoViewport';
import { detectChord, type DetectedChord } from '@/lib/chords';
import { midiNumberToNoteName } from '@/lib/midi';
import { PIANO_KEY_SPANS } from '@/lib/pianoViewport';
import { RHYTHM_VERDICT_LABEL, type RhythmEvaluation } from '@/lib/rhythmEval';
import {
  PIANO_DOCK_HEIGHTS,
  PIANO_DOCK_SIZE_OPTIONS,
  PIANO_SNAP_COLLAPSED_PX,
  PIANO_SNAP_HEIGHTS,
  type PianoDockSize,
} from '@/lib/workspace';
import { cn } from '@/lib/utils';

const SNAP_POINTS = [
  PIANO_SNAP_COLLAPSED_PX,
  PIANO_SNAP_HEIGHTS.sm,
  PIANO_SNAP_HEIGHTS.md,
  PIANO_SNAP_HEIGHTS.lg,
] as const;

export interface PianoDockProps {
  midi: UseMidiInputResult;
  viewport: UsePianoViewportResult;
  lastEvaluation: RhythmEvaluation | null;
  dockSize: PianoDockSize;
  onChangeDockSize: (size: PianoDockSize) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  soundDrawerOpen: boolean;
  onToggleSoundDrawer: () => void;
  replay?: MidiReplayControls;
  replaySeconds?: number;
  stumbles?: StumbleSummary;
}

export function PianoDock({
  midi,
  viewport,
  lastEvaluation,
  dockSize,
  onChangeDockSize,
  collapsed,
  onToggleCollapsed,
  soundDrawerOpen,
  onToggleSoundDrawer,
  replay,
  replaySeconds = 30,
  stumbles,
}: PianoDockProps) {
  const pressedNotes = Object.entries(midi.keyboard.pressedNotes)
    .map(([note, velocity]) => ({ note: Number(note), velocity }))
    .sort((a, b) => a.note - b.note);

  const sustainedOnly = [...midi.keyboard.sustainedNotes]
    .filter((note) => !(note in midi.keyboard.pressedNotes))
    .sort((a, b) => a - b);

  const soundingNotes = [...pressedNotes.map((n) => n.note), ...sustainedOnly];
  const soundingKey = soundingNotes.join(',');

  const [chord, setChord] = useState<DetectedChord | null>(null);
  const [optionsPinned, setOptionsPinned] = useState(false);
  const [optionsHovered, setOptionsHovered] = useState(false);
  const optionsOpen = optionsPinned || optionsHovered;

  useEffect(() => {
    if (soundingNotes.length < 3) {
      setChord(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setChord(detectChord(soundingNotes));
    }, 40);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundingKey]);

  const activeDevice = midi.inputs.find((d) => d.id === midi.selectedInputId);
  const statusLabel =
    midi.status === 'unsupported'
      ? 'Web MIDI no soportado'
      : midi.status === 'connected'
        ? activeDevice?.name ?? 'Sin dispositivo'
        : 'Piano desconectado';

  const activeSnapPoint = collapsed
    ? PIANO_SNAP_COLLAPSED_PX
    : PIANO_SNAP_HEIGHTS[dockSize];

  const handleSnapPointChange = (nextSnap: number | string) => {
    const px = Number(nextSnap);
    if (!Number.isFinite(px)) return;
    if (px <= PIANO_SNAP_COLLAPSED_PX + 8) {
      if (!collapsed) onToggleCollapsed();
      return;
    }
    if (collapsed) onToggleCollapsed();
    if (px <= PIANO_SNAP_HEIGHTS.sm + 16) {
      onChangeDockSize('sm');
    } else if (px <= PIANO_SNAP_HEIGHTS.md + 16) {
      onChangeDockSize('md');
    } else {
      onChangeDockSize('lg');
    }
  };

  return (
    <Drawer
      side="bottom"
      modal={false}
      dismissible={false}
      open
      snapPoints={[...SNAP_POINTS]}
      snapPoint={activeSnapPoint}
      onSnapPointChange={handleSnapPointChange}
    >
      <DrawerContent
        aria-label="Piano USB MIDI acoplado"
        data-testid="piano-dock"
        style={{ height: PIANO_SNAP_HEIGHTS.lg + 12 }}
        className="flex w-full flex-col border-t border-stone-800/90 bg-[#14110f]/95 backdrop-blur-md focus-visible:outline-none"
      >
        <DrawerTitle className="sr-only">Piano USB MIDI</DrawerTitle>

        <div className="flex justify-center pt-1">
          <DrawerHandle
            aria-label="Ajustar altura del piano"
            className="h-1.5 w-10 cursor-ns-resize rounded-full bg-stone-700/80 transition-colors hover:bg-amber-400/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          />
        </div>

        <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 px-4 py-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <Piano className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  midi.status === 'connected' ? 'bg-emerald-400' : 'bg-stone-600'
                )}
                aria-hidden="true"
              />
              <span className="max-w-[160px] truncate text-xs font-medium text-stone-200">
                {statusLabel}
              </span>
            </div>

            {midi.status !== 'unsupported' &&
              (midi.status !== 'connected' ? (
                <Button
                  onClick={() => void midi.connect()}
                  disabled={midi.status === 'connecting'}
                  aria-label="Conectar piano"
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <Plug className="h-3 w-3" aria-hidden="true" />
                  {midi.status === 'connecting' ? 'Conectando...' : 'Conectar'}
                </Button>
              ) : (
                <div className="flex items-center gap-1">
                  {midi.inputs.length > 1 && (
                    <div className="w-40">
                      <StudioSelect
                        ariaLabel="Dispositivo MIDI"
                        value={midi.selectedInputId ?? ''}
                        onValueChange={(id) => midi.selectInput(id)}
                        options={midi.inputs.map((device) => ({
                          value: device.id,
                          label: device.name,
                        }))}
                        className="h-7 min-h-7 rounded-lg px-2"
                      />
                    </div>
                  )}
                  <StudioTooltip label="Limpiar notas colgadas" side="top">
                    <Button
                      onClick={midi.panic}
                      aria-label="Limpiar notas MIDI"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </StudioTooltip>
                  <StudioTooltip label="Desconectar piano" side="top">
                    <Button
                      onClick={midi.disconnect}
                      aria-label="Desconectar piano"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/80 text-stone-400 hover:border-red-400/40 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <PlugZap className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </StudioTooltip>
                </div>
              ))}

            <MidiConnectionHelpPopover side="top" compact />

            {chord && (
              <span
                data-testid="midi-detected-chord"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-200"
              >
                <Music2 className="h-3 w-3 text-amber-300" aria-hidden="true" />
                {chord.symbol}
              </span>
            )}

            {pressedNotes.length > 0 && (
              <div className="hidden items-center gap-1 xl:flex">
                {pressedNotes.slice(0, 6).map(({ note }) => (
                  <span
                    key={note}
                    className="rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-200"
                  >
                    {midiNumberToNoteName(note)}
                  </span>
                ))}
                {pressedNotes.length > 6 && (
                  <span className="text-[10px] text-stone-400">+{pressedNotes.length - 6}</span>
                )}
              </div>
            )}

            <span
              className={cn(
                'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                midi.keyboard.sustainPedal
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                  : 'border-stone-800 bg-stone-900/60 text-stone-500'
              )}
            >
              SUS
            </span>

            {midi.keyboard.sostenutoPedal && (
              <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                SOST
              </span>
            )}

            {midi.keyboard.softPedal && (
              <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                UNA
              </span>
            )}

            {midi.status === 'connected' && replay && (
              <button
                type="button"
                onClick={() =>
                  replay.isReplaying ? replay.stop() : replay.playLast(replaySeconds * 1000)
                }
                aria-label={
                  replay.isReplaying ? 'Detener replay' : `Escuchar últimos ${replaySeconds} s`
                }
                className={cn(
                  'hidden items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors md:inline-flex',
                  replay.isReplaying
                    ? 'border-red-400/40 bg-red-500/15 text-red-200'
                    : 'border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-400/40 hover:text-amber-200'
                )}
              >
                {replay.isReplaying ? 'Parar' : `Replay ${replaySeconds}s`}
              </button>
            )}

            {midi.status === 'connected' && stumbles && stumbles.totalNotes > 0 && (
              <span className="hidden items-center rounded-md border border-stone-800 bg-stone-900/70 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-stone-300 lg:inline-flex">
                Téc {stumbles.errorRatePer100}/100
              </span>
            )}

            {lastEvaluation && (
              <span
                className={cn(
                  'hidden items-center rounded-md border px-2 py-0.5 text-[10px] font-medium tabular-nums sm:inline-flex',
                  lastEvaluation.verdict === 'perfect'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : lastEvaluation.verdict === 'ontime'
                      ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                      : 'border-rose-400/35 bg-rose-400/10 text-rose-300'
                )}
              >
                {lastEvaluation.deltaMs !== null
                  ? `${lastEvaluation.deltaMs > 0 ? `+${lastEvaluation.deltaMs}` : lastEvaluation.deltaMs} ms · ${RHYTHM_VERDICT_LABEL[lastEvaluation.verdict]}`
                  : RHYTHM_VERDICT_LABEL.unmatched}
              </span>
            )}
          </div>

          <div
            className="flex items-center gap-1.5"
            onMouseEnter={() => setOptionsHovered(true)}
            onMouseLeave={() => setOptionsHovered(false)}
          >
            <div
              data-testid="piano-dock-options"
              aria-hidden={!optionsOpen}
              className={cn(
                'flex items-center gap-2 overflow-hidden transition-all duration-200 ease-out',
                optionsOpen ? 'max-w-[560px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
              )}
            >
              {optionsOpen && (
                <>
                  <ToggleGroup
                    value={[String(viewport.keySpan)]}
                    onValueChange={(vals) => {
                      const next = Number(vals[0]);
                      if (next === 25 || next === 37 || next === 61 || next === 88) {
                        viewport.setKeySpan(next);
                      }
                    }}
                    deselectable={false}
                    aria-label="Número de teclas visibles"
                    className="inline-flex shrink-0 items-center rounded-lg border border-stone-800 bg-stone-950/70 p-0.5"
                  >
                    {PIANO_KEY_SPANS.map((spanOption) => (
                      <Toggle
                        key={spanOption}
                        value={String(spanOption)}
                        aria-label={`Mostrar ${spanOption} teclas`}
                        className="rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        {spanOption}
                      </Toggle>
                    ))}
                  </ToggleGroup>

                  {viewport.keySpan < 88 && (
                    <label className="inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 text-[11px] text-stone-300">
                      <span>Auto</span>
                      <Switch
                        checked={viewport.autoFollow}
                        onCheckedChange={viewport.setAutoFollow}
                        aria-label="Seguir notas automáticamente"
                        className="relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border border-stone-700 bg-stone-900 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        <SwitchThumb className="block h-3 w-3 translate-x-0.5 rounded-full bg-stone-400 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-amber-300" />
                      </Switch>
                    </label>
                  )}

                  {!collapsed && (
                    <ToggleGroup
                      value={[dockSize]}
                      onValueChange={(vals) => {
                        const next = vals[0] as PianoDockSize | undefined;
                        if (next === 'sm' || next === 'md' || next === 'lg') {
                          onChangeDockSize(next);
                        }
                      }}
                      deselectable={false}
                      aria-label="Altura del teclado"
                      className="inline-flex shrink-0 items-center rounded-lg border border-stone-800 bg-stone-950/70 p-0.5"
                    >
                      {PIANO_DOCK_SIZE_OPTIONS.map((opt) => (
                        <Toggle
                          key={opt.id}
                          value={opt.id}
                          aria-label={`Altura de teclado ${opt.label}`}
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                        >
                          {opt.label}
                        </Toggle>
                      ))}
                    </ToggleGroup>
                  )}

                  {midi.status === 'connected' && (
                    <Button
                      onClick={onToggleSoundDrawer}
                      aria-expanded={soundDrawerOpen}
                      aria-label="Control de sonido del piano"
                      className={cn(
                        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                        soundDrawerOpen
                          ? 'border-amber-400/45 bg-amber-400/20 text-amber-200'
                          : 'border-stone-700/80 bg-stone-900/80 text-stone-200 hover:border-amber-400/35 hover:text-amber-200'
                      )}
                    >
                      <Sliders className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      Sonido
                    </Button>
                  )}
                </>
              )}
            </div>

            <Button
              onClick={() => setOptionsPinned((prev) => !prev)}
              aria-expanded={optionsOpen}
              aria-label="Opciones del teclado"
              title={
                optionsPinned
                  ? 'Contraer opciones del teclado'
                  : 'Expandir opciones del teclado'
              }
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                optionsPinned
                  ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                  : 'border-stone-800 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
              )}
            >
              {optionsOpen ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              <span className="tabular-nums">{viewport.keySpan}</span>
            </Button>

            <StudioTooltip label={collapsed ? 'Expandir teclado' : 'Colapsar teclado'} side="top">
              <Button
                onClick={onToggleCollapsed}
                aria-label={collapsed ? 'Expandir teclado' : 'Colapsar teclado'}
                aria-expanded={!collapsed}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/80 text-stone-400 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                {collapsed ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            </StudioTooltip>
          </div>
        </div>

        <div data-drawer-no-drag className="px-3 pb-2.5">
          <PianoKeyboard
            pressedNotes={midi.keyboard.pressedNotes}
            sustainedNotes={midi.keyboard.sustainedNotes}
            startNote={viewport.windowStart}
            endNote={viewport.endNote}
            span={viewport.keySpan}
            onChangeWindowStart={viewport.setManualWindowStart}
            heightPx={PIANO_DOCK_HEIGHTS[dockSize]}
            splitPointMidi={
              midi.keyboardModeState?.mode === 1
                ? midi.keyboardModeState.splitPoint
                : null
            }
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
