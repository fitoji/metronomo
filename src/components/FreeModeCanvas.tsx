import { lazy, Suspense, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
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
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { Download, PanelTop, Pause, Piano, Play, RefreshCw, RotateCcw, Square, Timer, WifiOff } from 'lucide-react';
import { CardSurface } from '@/components/CardSurface';
import { DraggableCard } from '@/components/DraggableCard';
import { freePositionCoordinates } from '@/lib/dragCoordinates';
import { DraggableToolbarItem } from '@/components/DraggableToolbarItem';
import type { ToolbarButtonId } from '@/lib/toolbar';
import Magnet from '@/components/Magnet';
import { MetronomePanel } from '@/components/MetronomePanel';
import type { PianoMetronomeBinding } from '@/components/PianoMetronomeControls';
import { PomodoroPanel } from '@/components/PomodoroPanel';
import { RepertoireCard } from '@/components/RepertoireCard';
import { ShortcutsPopover } from '@/components/ShortcutsPopover';
import { TempoPresets } from '@/components/TempoPresets';
import type { GapPattern } from '@/lib/beatPatterns';
import type { useCardLayout } from '@/hooks/useCardLayout';
import type { useMidiInput } from '@/hooks/useMidiInput';
import type { LoadedScoreControls } from '@/hooks/useLoadedScore';
import type { MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';
import type { MidiReplayControls } from '@/components/MidiPracticeCard';
import type { MidiDynamicsSummary } from '@/lib/midiDynamics';
import type { StumbleSummary } from '@/lib/stumbles';
import type { usePianoViewport } from '@/hooks/usePianoViewport';
import type { usePracticeTimer } from '@/hooks/usePracticeTimer';
import type { usePwa } from '@/hooks/usePwa';
import type { CardId } from '@/lib/layout';
import type { BeatAccent } from '@/lib/metronomeAudio';
import type { MidiStatsSummary, PracticeStatsSummary } from '@/lib/practiceStats';
import type { RepertoireList, RepertoirePreset } from '@/lib/repertoire';
import type { RhythmEvaluation, RhythmGridMode, RhythmSessionStats } from '@/lib/rhythmEval';
import type { TimelineBeat, TimelineNote } from '@/lib/rhythmTimeline';
import type { TimeSignature } from '@/lib/tempo';
import { cn } from '@/lib/utils';

const PracticeStatsCard = lazy(() =>
  import('@/components/PracticeStatsCard').then((m) => ({ default: m.PracticeStatsCard }))
);
const MidiPracticeCard = lazy(() =>
  import('@/components/MidiPracticeCard').then((m) => ({ default: m.MidiPracticeCard }))
);

interface FreeModeCanvasProps {
  layout: ReturnType<typeof useCardLayout>;
  borderGlowEnabled: boolean;
  shouldReduceMotion: boolean;
  minimizedCards: Record<CardId, boolean>;
  onToggleMinimizeCard: (id: CardId) => void;
  onCardDragEnd: (event: DragEndEvent) => void;
  // Metronome
  bpm: number;
  timeSignature: TimeSignature;
  activeBeat: number;
  beatAccents: BeatAccent[];
  gapPattern: GapPattern;
  isGapActive: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  activePresetLabel: string | null;
  presetsMinimized: boolean;
  onToggleMinimizePresets: () => void;
  onPlayStop: () => void;
  onCycleTimeSignature: () => void;
  onCycleBeatAccent: (index: number) => void;
  onCycleGapPattern: () => void;
  onTapTempo: () => void;
  onToggleMute: () => void;
  onStepScale: (direction: 1 | -1) => void;
  onChangeBpm: (bpm: number) => void;
  pianoMetronome?: PianoMetronomeBinding;
  // Pomodoro / Stats
  practice: ReturnType<typeof usePracticeTimer>;
  showStats: boolean;
  onToggleStats: () => void;
  countInEnabled: boolean;
  isCountingIn: boolean;
  onToggleCountIn: (enabled: boolean) => void;
  onStartPractice: () => void;
  saveError: boolean;
  stats: PracticeStatsSummary;
  midiStats: MidiStatsSummary;
  onExportDb: () => Promise<void>;
  onImportDb: (raw: string) => Promise<number>;
  // Repertoire
  liveTodaySeconds: number;
  dailyGoalMinutes: number;
  dailyGoalProgress: number;
  onChangeDailyGoal: (minutes: number) => void;
  repertoireLists: RepertoireList[];
  activeRepertoireListId: string;
  activeRepertoireList: RepertoireList | undefined;
  activeListItems: RepertoirePreset[];
  activeListDoneCount: number;
  nextPendingPreset: RepertoirePreset | null;
  onSelectRepertoireList: (listId: string) => void;
  onCreateRepertoireList: (name: string) => void;
  onRenameRepertoireList: (listId: string, name: string) => void;
  onDeleteRepertoireList: (listId: string) => void;
  onSaveRepertoirePreset: (name: string) => void;
  onSelectRepertoirePreset: (preset: RepertoirePreset) => void;
  onTogglePresetDone: (id: string) => void;
  onUpdatePreset: (
    id: string,
    patch: Pick<RepertoirePreset, 'name' | 'bpm' | 'timeSignature'>
  ) => void;
  onDeleteRepertoirePreset: (id: string) => void;
  onResetDoneInActiveList: () => void;
  // MIDI
  midi: ReturnType<typeof useMidiInput>;
  midiCardVisible: boolean;
  onToggleMidiCardVisible: () => void;
  rhythmStats: RhythmSessionStats;
  lastRhythmEval: RhythmEvaluation | null;
  rhythmGridMode: RhythmGridMode;
  onChangeRhythmGridMode: (mode: RhythmGridMode) => void;
  midiCalibrationOffsetMs: number;
  onChangeMidiCalibration: (offsetMs: number) => void;
  rhythmToleranceMs?: number;
  onChangeRhythmTolerance?: (toleranceMs: number) => void;
  onResetRhythmStats: () => void;
  timelineBeats?: readonly TimelineBeat[];
  timelineNotes?: readonly TimelineNote[];
  calibration?: MidiLatencyCalibrationState;
  midiReplay?: MidiReplayControls;
  midiReplaySeconds?: number;
  midiStumbles?: StumbleSummary;
  midiDynamics?: MidiDynamicsSummary;
  midiCvThresholdPct?: number;
  midiLegatoTargetMs?: number;
  onResetMidiStumbles?: () => void;
  loadedScore?: LoadedScoreControls;
  soundDrawerOpen: boolean;
  onToggleSoundDrawer: () => void;
  pianoViewport: ReturnType<typeof usePianoViewport>;
  // Toolbar & Workspace
  pwa: ReturnType<typeof usePwa>;
  toolbarOrder: ToolbarButtonId[];
  onToolbarDragEnd: (event: DragEndEvent) => void;
  onEnterStudioMode: () => void;
  settingsSlot: ReactNode;
}

export function FreeModeCanvas({
  layout,
  borderGlowEnabled,
  shouldReduceMotion,
  minimizedCards,
  onToggleMinimizeCard,
  onCardDragEnd,
  bpm,
  timeSignature,
  activeBeat,
  beatAccents,
  gapPattern,
  isGapActive,
  isPlaying,
  isMuted,
  activePresetLabel,
  presetsMinimized,
  onToggleMinimizePresets,
  onPlayStop,
  onCycleTimeSignature,
  onCycleBeatAccent,
  onCycleGapPattern,
  onTapTempo,
  onToggleMute,
  onStepScale,
  onChangeBpm,
  pianoMetronome,
  practice,
  showStats,
  onToggleStats,
  countInEnabled,
  isCountingIn,
  onToggleCountIn,
  onStartPractice,
  saveError,
  stats,
  midiStats,
  onExportDb,
  onImportDb,
  liveTodaySeconds,
  dailyGoalMinutes,
  dailyGoalProgress,
  onChangeDailyGoal,
  repertoireLists,
  activeRepertoireListId,
  activeRepertoireList,
  activeListItems,
  activeListDoneCount,
  nextPendingPreset,
  onSelectRepertoireList,
  onCreateRepertoireList,
  onRenameRepertoireList,
  onDeleteRepertoireList,
  onSaveRepertoirePreset,
  onSelectRepertoirePreset,
  onTogglePresetDone,
  onUpdatePreset,
  onDeleteRepertoirePreset,
  onResetDoneInActiveList,
  midi,
  midiCardVisible,
  onToggleMidiCardVisible,
  rhythmStats,
  lastRhythmEval,
  rhythmGridMode,
  onChangeRhythmGridMode,
  midiCalibrationOffsetMs,
  onChangeMidiCalibration,
  rhythmToleranceMs,
  onChangeRhythmTolerance,
  onResetRhythmStats,
  timelineBeats,
  timelineNotes,
  calibration,
  midiReplay,
  midiReplaySeconds,
  midiStumbles,
  midiDynamics,
  midiCvThresholdPct,
  midiLegatoTargetMs,
  onResetMidiStumbles,
  loadedScore,
  soundDrawerOpen,
  onToggleSoundDrawer,
  pianoViewport,
  pwa,
  toolbarOrder,
  onToolbarDragEnd,
  onEnterStudioMode,
  settingsSlot,
}: FreeModeCanvasProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
  );

  const toolbarSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  return (
    <>
      <DndContext
        sensors={sensors}
        modifiers={[restrictToParentElement]}
        onDragEnd={onCardDragEnd}
      >
        <DraggableCard
          id="metronome"
          label="metrónomo"
          position={layout.positions.metronome}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('metronome')}
          onResetCard={() => layout.resetCard('metronome')}
          customWidth={layout.widths.metronome}
          onResizeWidth={(w) => layout.setCardWidth('metronome', w)}
          onResetWidth={() => layout.resetCardWidth('metronome')}
          minimized={minimizedCards.metronome}
          onToggleMinimize={() => onToggleMinimizeCard('metronome')}
          minimizedContent={
            <CardSurface
              borderGlowEnabled={borderGlowEnabled}
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              animated
            >
              <div className="flex items-center justify-between gap-3 p-4 pr-20">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-3 w-3 shrink-0 rounded-full transition-all duration-100',
                      activeBeat === 0
                        ? 'bg-amber-400 scale-125 shadow-[0_0_12px_rgba(251,191,36,0.8)]'
                        : activeBeat > 0
                          ? 'bg-stone-200 scale-110'
                          : 'bg-stone-700'
                    )}
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold tabular-nums tracking-tight text-amber-400">
                        {bpm}
                      </span>
                      <span className="text-xs text-stone-400">BPM</span>
                    </div>
                    <span className="text-[11px] font-medium text-stone-400 tabular-nums">
                      {timeSignature}
                    </span>
                  </div>
                </div>
                <Button
                  onClick={onPlayStop}
                  aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    isPlaying
                      ? 'border border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-500/25'
                      : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                  )}
                >
                  {isPlaying ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </Button>
              </div>
            </CardSurface>
          }
        >
          <CardSurface
            borderGlowEnabled={borderGlowEnabled}
            borderRadius={24}
            glowRadius={36}
            glowIntensity={0.95}
            animated
          >
            <MetronomePanel
              bpm={bpm}
              timeSignature={timeSignature}
              activeBeat={activeBeat}
              beatAccents={beatAccents}
              gapPattern={gapPattern}
              isGapActive={isGapActive}
              isPlaying={isPlaying}
              isMuted={isMuted}
              onPlayStop={onPlayStop}
              onCycleTimeSignature={onCycleTimeSignature}
              onCycleBeatAccent={onCycleBeatAccent}
              onCycleGapPattern={onCycleGapPattern}
              onTapTempo={onTapTempo}
              onToggleMute={onToggleMute}
              onStepScale={onStepScale}
              onChangeBpm={onChangeBpm}
              pianoMetronome={pianoMetronome}
            />
          </CardSurface>
          <TempoPresets
            activeLabel={activePresetLabel}
            onSelect={(preset) => onChangeBpm(preset.bpm)}
            disabled={isPlaying}
            minimized={presetsMinimized}
            onToggleMinimize={onToggleMinimizePresets}
            variant="floating"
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
          customWidth={layout.widths.pomodoro}
          onResizeWidth={(w) => layout.setCardWidth('pomodoro', w)}
          onResetWidth={() => layout.resetCardWidth('pomodoro')}
          minimized={minimizedCards.pomodoro}
          onToggleMinimize={() => onToggleMinimizeCard('pomodoro')}
          minimizedContent={
            <CardSurface
              borderGlowEnabled={borderGlowEnabled}
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              animated
            >
              <div className="overflow-hidden rounded-[inherit]">
                <Progress
                  value={practice.progress}
                  aria-label="Progreso del pomodoro"
                  className="w-full"
                >
                  <ProgressTrack className="block h-1.5 w-full overflow-hidden bg-stone-800/70">
                    <ProgressIndicator className="block h-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.5)] transition-[width] duration-300 ease-out" />
                  </ProgressTrack>
                </Progress>
                <div className="flex items-center justify-between gap-3 p-4 pr-20">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                      <span className="text-2xl font-bold tabular-nums tracking-tight text-amber-400">
                        {String(practice.minutes).padStart(2, '0')}:
                        {String(practice.seconds).padStart(2, '0')}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-stone-400 mt-0.5">
                      {practice.studyTopic.trim() || `${practice.durationMinutes} min`}
                    </p>
                  </div>
                  <Button
                    onClick={practice.status === 'running' ? practice.pause : onStartPractice}
                    aria-label={
                      practice.status === 'running'
                        ? 'Pausar tiempo de práctica'
                        : isCountingIn
                          ? 'Cancelar cuenta previa'
                          : 'Iniciar tiempo de práctica'
                    }
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                      practice.status === 'running'
                        ? 'border border-orange-300/30 bg-orange-400/15 text-orange-300 hover:bg-orange-400/25'
                        : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                    )}
                  >
                    {practice.status === 'running' ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : isCountingIn ? (
                      <Square className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" />
                    )}
                  </Button>
                </div>
              </div>
            </CardSurface>
          }
        >
          <CardSurface
            borderGlowEnabled={borderGlowEnabled}
            borderRadius={24}
            glowRadius={36}
            glowIntensity={0.95}
            animated
          >
            <PomodoroPanel
              practice={practice}
              showStats={showStats}
              onToggleStats={onToggleStats}
              countInEnabled={countInEnabled}
              isCountingIn={isCountingIn}
              onToggleCountIn={onToggleCountIn}
              onStartPractice={onStartPractice}
              saveError={saveError}
            />
          </CardSurface>
          <AnimatePresence initial={false}>
            {showStats && (
              <m.div
                key="practice-stats-card"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -12, scale: 0.98 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -8, scale: 0.98 }}
                transition={{ duration: shouldReduceMotion ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: 'left top' }}
                className="mt-3 lg:mt-0 lg:absolute lg:left-[calc(100%+12px)] lg:top-0 lg:z-20 lg:w-80 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto"
              >
                <Suspense fallback={null}>
                  <PracticeStatsCard
                    stats={stats}
                    midiStats={midiStats}
                    liveTotalSeconds={practice.totalSeconds}
                    livePomodoros={practice.completedPomodoros}
                    onExportDb={onExportDb}
                    onImportDb={onImportDb}
                  />
                </Suspense>
              </m.div>
            )}
          </AnimatePresence>
        </DraggableCard>

        <DraggableCard
          id="repertoire"
          label="repertorio"
          position={layout.positions.repertoire}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('repertoire')}
          onResetCard={() => layout.resetCard('repertoire')}
          customWidth={layout.widths.repertoire}
          onResizeWidth={(w) => layout.setCardWidth('repertoire', w)}
          onResetWidth={() => layout.resetCardWidth('repertoire')}
          minimized={minimizedCards.repertoire}
          onToggleMinimize={() => onToggleMinimizeCard('repertoire')}
          minimizedContent={
            <CardSurface
              borderGlowEnabled={borderGlowEnabled}
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              animated
            >
              <div className="p-4 pr-20 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-100 truncate">
                    {activeRepertoireList?.name ?? 'General'}
                  </span>
                  <span className="text-amber-300 font-semibold tabular-nums shrink-0">
                    {activeListDoneCount}/{activeListItems.length} · {dailyGoalProgress}%
                  </span>
                </div>
                <Progress value={dailyGoalProgress} aria-label="Progreso de meta diaria">
                  <ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
                    <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-300 ease-out" />
                  </ProgressTrack>
                </Progress>
                {nextPendingPreset && (
                  <p className="truncate text-[11px] text-stone-400">
                    Siguiente: <span className="text-stone-200">{nextPendingPreset.name}</span> (
                    {nextPendingPreset.bpm} BPM)
                  </p>
                )}
              </div>
            </CardSurface>
          }
        >
          <RepertoireCard
            todaySeconds={liveTodaySeconds}
            dailyGoalMinutes={dailyGoalMinutes}
            onChangeDailyGoal={onChangeDailyGoal}
            lists={repertoireLists}
            activeListId={activeRepertoireListId}
            onSelectList={onSelectRepertoireList}
            onCreateList={onCreateRepertoireList}
            onRenameList={onRenameRepertoireList}
            onDeleteList={onDeleteRepertoireList}
            currentBpm={bpm}
            currentTimeSignature={timeSignature}
            currentTopic={practice.studyTopic}
            isMetronomePlaying={isPlaying}
            onSavePreset={onSaveRepertoirePreset}
            onSelectPreset={onSelectRepertoirePreset}
            onTogglePresetDone={onTogglePresetDone}
            onUpdatePreset={onUpdatePreset}
            onDeletePreset={onDeleteRepertoirePreset}
            onResetDoneInActiveList={onResetDoneInActiveList}
          />
        </DraggableCard>

        {midiCardVisible && (
          <DraggableCard
            id="midi"
            label="piano MIDI"
            position={layout.positions.midi}
            isDesktop={layout.isDesktop}
            isReady={layout.isReady}
            registerRef={layout.setCardElement('midi')}
            onResetCard={() => layout.resetCard('midi')}
            customWidth={layout.widths.midi}
            onResizeWidth={(w) => layout.setCardWidth('midi', w)}
            onResetWidth={() => layout.resetCardWidth('midi')}
            minimized={minimizedCards.midi}
            onToggleMinimize={() => onToggleMinimizeCard('midi')}
            minimizedContent={
              <CardSurface
                borderGlowEnabled={borderGlowEnabled}
                borderRadius={20}
                glowRadius={28}
                glowIntensity={0.9}
                animated
              >
                <div className="p-4 pr-20 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-100">Piano USB MIDI</span>
                  <span className="text-amber-300 font-medium shrink-0">
                    {midi.status === 'connected'
                      ? `${Object.keys(midi.keyboard.pressedNotes).length} activas`
                      : 'Desconectado'}
                  </span>
                </div>
              </CardSurface>
            }
          >
            <Suspense fallback={null}>
              <MidiPracticeCard
                midi={midi}
                isMetronomePlaying={isPlaying}
                rhythmStats={rhythmStats}
                lastEvaluation={lastRhythmEval}
                gridMode={rhythmGridMode}
                onChangeGridMode={onChangeRhythmGridMode}
                calibrationOffsetMs={midiCalibrationOffsetMs}
                onChangeCalibrationOffset={onChangeMidiCalibration}
                toleranceMs={rhythmToleranceMs}
                onChangeToleranceMs={onChangeRhythmTolerance}
                onResetRhythmStats={onResetRhythmStats}
                timelineBeats={timelineBeats}
                timelineNotes={timelineNotes}
                calibration={calibration}
                replay={midiReplay}
                replaySeconds={midiReplaySeconds}
                stumbles={midiStumbles}
                dynamics={midiDynamics}
                cvThresholdPct={midiCvThresholdPct}
                legatoTargetMs={midiLegatoTargetMs}
                onResetStumbles={onResetMidiStumbles}
                loadedScore={loadedScore}
                bpm={bpm}
                onOpenSoundDrawer={onToggleSoundDrawer}
                isSoundDrawerOpen={soundDrawerOpen}
                onDockToStudio={layout.isDesktop ? onEnterStudioMode : undefined}
                borderGlowEnabled={borderGlowEnabled}
                viewport={pianoViewport}
              />
            </Suspense>
          </DraggableCard>
        )}
      </DndContext>

      <DndContext sensors={toolbarSensors} onDragEnd={onToolbarDragEnd}>
        <div
          data-testid="bottom-toolbar"
          className="fixed bottom-4 right-4 z-20 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2 pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]"
        >
          {pwa.isOffline && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-stone-700/80 bg-stone-900/85 px-3.5 py-2 text-xs font-medium text-stone-300 shadow-lg backdrop-blur-md"
            >
              <WifiOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Sin conexión
            </span>
          )}

          {pwa.needRefresh && (
            <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
              <Button
                onClick={() => void pwa.updateServiceWorker()}
                aria-label="Actualizar aplicación"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Actualizar
              </Button>
            </Magnet>
          )}

          {layout.isDesktop && (
            <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
              <Button
                onClick={onEnterStudioMode}
                aria-label="Cambiar a Modo Estudio"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <PanelTop className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Estudio
              </Button>
            </Magnet>
          )}

          <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
            <Button
              onClick={onToggleMidiCardVisible}
              aria-label="Mostrar u ocultar Piano MIDI"
              aria-pressed={midiCardVisible}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                midiCardVisible || midi.status === 'connected'
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                  : 'border-amber-200/15 bg-stone-900/80 text-stone-200 hover:border-amber-400/35 hover:text-amber-200'
              )}
            >
              <Piano className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Piano MIDI
            </Button>
          </Magnet>

          {toolbarOrder.map((itemId) => {
            if (itemId === 'install') {
              if (!pwa.canInstall) return null;
              return (
                <DraggableToolbarItem key="install" id="install">
                  <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
                    <Button
                      onClick={() => void pwa.promptInstall()}
                      aria-label="Instalar aplicación"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <Download className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Instalar
                    </Button>
                  </Magnet>
                </DraggableToolbarItem>
              );
            }
            if (itemId === 'reorder') {
              if (!layout.isDesktop) return null;
              return (
                <DraggableToolbarItem key="reorder" id="reorder">
                  <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
                    <Button
                      onClick={layout.reset}
                      aria-label="Reordenar tarjetas"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reordenar
                    </Button>
                  </Magnet>
                </DraggableToolbarItem>
              );
            }
            if (itemId === 'shortcuts') {
              return (
                <DraggableToolbarItem key="shortcuts" id="shortcuts">
                  <ShortcutsPopover />
                </DraggableToolbarItem>
              );
            }
            return (
              <DraggableToolbarItem key="settings" id="settings">
                {settingsSlot}
              </DraggableToolbarItem>
            );
          })}
        </div>
      </DndContext>
    </>
  );
}
