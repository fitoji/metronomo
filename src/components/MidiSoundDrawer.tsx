import { useMemo, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from '@ui-sdk/react/combobox';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@ui-sdk/react/drawer';
import { Input } from '@ui-sdk/react/input';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Square,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { StudioSelect } from '@/components/StudioSelect';
import { StudioTooltip } from '@/components/StudioTooltip';
import {
  CC_SLIDER_CONFIG,
  type UseMidiSoundStateResult,
} from '@/hooks/useMidiSoundState';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import {
  FP30X_TUNING_PRESETS,
  findRolandToneByDt1,
  getRolandTonesByCategory,
  ROLAND_FP30X_TONES,
  ROLAND_TONE_CATEGORIES,
  ROLAND_TONE_CATEGORY_LABELS,
  toneUsesBankProgram,
  type RolandSoundPreset,
  type RolandToneCategory,
  type RolandTonePreset,
} from '@/lib/rolandFp30x';
import {
  balancePanelDisplayLR,
  BRILLIANCE_OPTIONS,
  DEFAULT_ROLAND_KEYBOARD_MODE_STATE,
  DEFAULT_ROLAND_METRONOME_STATE,
  DEFAULT_ROLAND_PIANO_SETTINGS,
  KEY_TOUCH_OPTIONS,
  KEYBOARD_MODE_OPTIONS,
  MASTER_TUNING_MAX_HZ,
  MASTER_TUNING_MIN_HZ,
  MASTER_TUNING_REF_HZ,
  MASTER_VOLUME_DT1_MAX,
  METRONOME_BEAT_OPTIONS,
  METRONOME_PATTERN_OPTIONS,
  METRONOME_TONE_OPTIONS,
  TWIN_PIANO_MODE_OPTIONS,
} from '@/lib/rolandSysex';
import { midiNumberToNoteName } from '@/lib/midi';
import { cn } from '@/lib/utils';

type CategoryFilter = 'all' | RolandToneCategory;

const CATEGORY_FILTER_OPTIONS = [
  {
    value: 'all',
    label: `Todas las categorías (${ROLAND_FP30X_TONES.length})`,
  },
  ...ROLAND_TONE_CATEGORIES.map((category) => ({
    value: category,
    label: `${ROLAND_TONE_CATEGORY_LABELS[category]} (${getRolandTonesByCategory(category).length})`,
  })),
];

export interface MidiSoundDrawerProps {
  open: boolean;
  onClose: () => void;
  midi: UseMidiInputResult;
  soundState: UseMidiSoundStateResult;
  outputChannel: number;
  onChangeOutputChannel: (channel: number) => void;
  soundPresets: RolandSoundPreset[];
  activeSoundPresetId: string | null;
  onSaveSoundPreset: (
    name: string,
    toneId: string,
    ccValues: Record<number, number>,
    tuningHz: number,
    transposeSemitones: number
  ) => void;
  onApplySoundPreset: (preset: RolandSoundPreset) => void;
  onDeleteSoundPreset: (id: string) => void;
  bottomOffsetPx?: number;
  topOffsetPx?: number;
}

export function MidiSoundDrawer({
  open,
  onClose,
  midi,
  soundState,
  outputChannel,
  onChangeOutputChannel,
  soundPresets,
  activeSoundPresetId,
  onSaveSoundPreset,
  onApplySoundPreset,
  onDeleteSoundPreset,
  bottomOffsetPx = 16,
  topOffsetPx = 16,
}: MidiSoundDrawerProps) {
  const [presetDraftName, setPresetDraftName] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [prevPropToneId, setPrevPropToneId] = useState<string | null>(
    midi.activeToneId
  );
  const [selectedToneId, setSelectedToneId] = useState<string | null>(
    midi.activeToneId
  );

  if (midi.activeToneId !== prevPropToneId) {
    setPrevPropToneId(midi.activeToneId);
    setSelectedToneId(midi.activeToneId);
  }

  const {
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
  } = soundState;

  const filteredTones = useMemo<readonly RolandTonePreset[]>(() => {
    if (categoryFilter === 'all') return ROLAND_FP30X_TONES;
    return getRolandTonesByCategory(categoryFilter);
  }, [categoryFilter]);

  const comboboxItems = useMemo(
    () =>
      filteredTones.map((tone) => ({
        value: tone.id,
        label: tone.name,
        keywords: [tone.category, ROLAND_TONE_CATEGORY_LABELS[tone.category]],
      })),
    [filteredTones]
  );

  const activeTone = useMemo(
    () => ROLAND_FP30X_TONES.find((t) => t.id === selectedToneId) ?? null,
    [selectedToneId]
  );

  const activeFilteredIndex = useMemo(() => {
    if (!selectedToneId) return -1;
    return filteredTones.findIndex((t) => t.id === selectedToneId);
  }, [filteredTones, selectedToneId]);

  const selectAndSendTone = (tone: RolandTonePreset) => {
    setSelectedToneId(tone.id);
    midi.sendTone(tone.msb, tone.lsb, tone.pc, outputChannel);
  };

  const handleChangeCategoryFilter = (nextValue: string) => {
    const nextFilter =
      nextValue === 'all' ||
      (ROLAND_TONE_CATEGORIES as readonly string[]).includes(nextValue)
        ? (nextValue as CategoryFilter)
        : 'all';
    setCategoryFilter(nextFilter);
    if (nextFilter !== 'all') {
      const tonesInCat = getRolandTonesByCategory(nextFilter);
      const alreadyInCat = tonesInCat.some((t) => t.id === selectedToneId);
      if (!alreadyInCat && tonesInCat.length > 0) {
        selectAndSendTone(tonesInCat[0]);
      }
    }
  };

  const handleStepTone = (delta: -1 | 1) => {
    if (filteredTones.length === 0) return;
    let nextIdx: number;
    if (activeFilteredIndex < 0) {
      nextIdx = delta > 0 ? 0 : filteredTones.length - 1;
    } else {
      nextIdx =
        (activeFilteredIndex + delta + filteredTones.length) %
        filteredTones.length;
    }
    selectAndSendTone(filteredTones[nextIdx]);
  };

  const handleAuditionNote = () => {
    const note = activeTone?.category === 'Drums' ? 38 : 60;
    midi.sendNotePing?.(note, 96, 320, outputChannel);
  };

  const handleApplyPreset = (preset: RolandSoundPreset) => {
    syncFromPreset(preset);
    onApplySoundPreset(preset);
  };

  const handleSavePreset = () => {
    const toneId = selectedToneId ?? ROLAND_FP30X_TONES[0].id;
    const toneName =
      ROLAND_FP30X_TONES.find((t) => t.id === toneId)?.name ?? 'Ajuste';
    const finalName = presetDraftName.trim() || toneName;
    onSaveSoundPreset(
      finalName,
      toneId,
      { ...ccValues },
      tuningHz,
      transposeSemitones
    );
    setPresetDraftName('');
  };

  const pianoSettings = midi.pianoSettings ?? DEFAULT_ROLAND_PIANO_SETTINGS;
  const keyboardModeState =
    midi.keyboardModeState ?? DEFAULT_ROLAND_KEYBOARD_MODE_STATE;
  const pianoMetronomeState =
    midi.pianoMetronomeState ?? DEFAULT_ROLAND_METRONOME_STATE;
  const canUseSysexSettings =
    midi.status === 'connected' &&
    Boolean(midi.selectedOutputId) &&
    Boolean(midi.sysexEnabled);
  const dt1ToneOptions = useMemo(
    () =>
      ROLAND_FP30X_TONES.filter((t) => !toneUsesBankProgram(t)).map((t) => ({
        value: t.id,
        label: `${t.name} · ${ROLAND_TONE_CATEGORY_LABELS[t.category]}`,
      })),
    []
  );
  const splitLeftToneId = keyboardModeState.splitLeftToneDt1
    ? (findRolandToneByDt1(
        keyboardModeState.splitLeftToneDt1.categoryIndex,
        keyboardModeState.splitLeftToneDt1.toneIndex
      )?.id ?? '')
    : '';
  const dualLayerToneId = keyboardModeState.dualLayerToneDt1
    ? (findRolandToneByDt1(
        keyboardModeState.dualLayerToneDt1.categoryIndex,
        keyboardModeState.dualLayerToneDt1.toneIndex
      )?.id ?? '')
    : '';
  const [splitLeftL, splitLeftR] = balancePanelDisplayLR(
    keyboardModeState.splitBalance
  );
  const [dualL, dualR] = balancePanelDisplayLR(keyboardModeState.dualBalance);
  const isTwoColumnMode =
    keyboardModeState.mode === 1 || keyboardModeState.mode === 2;
  const mainDt1ToneId =
    activeTone && !toneUsesBankProgram(activeTone) ? activeTone.id : '';

  const visibleCategories: readonly RolandToneCategory[] =
    categoryFilter === 'all' ? ROLAND_TONE_CATEGORIES : [categoryFilter];

  const searchPlaceholder =
    categoryFilter === 'all'
      ? `Buscar sonido (${ROLAND_FP30X_TONES.length} tonos)...`
      : `Buscar en ${ROLAND_TONE_CATEGORY_LABELS[categoryFilter]} (${filteredTones.length})...`;

  return (
    <Drawer
      side="right"
      modal={false}
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DrawerContent
        data-testid="midi-sound-drawer"
        aria-label="Control de sonido Roland FP-30X"
        initialFocus="content"
        style={{
          marginTop: topOffsetPx,
          marginBottom: bottomOffsetPx,
          marginRight: 16,
          height: `calc(100dvh - ${topOffsetPx + bottomOffsetPx}px)`,
        }}
        className={cn(
          'flex w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-amber-200/20 bg-[#191613]/95 text-stone-100 shadow-2xl shadow-black/60 backdrop-blur-md transition-[max-width] duration-200 ease-out focus-visible:outline-none',
          isTwoColumnMode ? 'max-w-[680px]' : 'max-w-[380px]'
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-800/80 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-400/10">
              <Sliders className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DrawerTitle className="truncate text-xs font-semibold text-stone-100">
                Control de sonido (FP-30X)
              </DrawerTitle>
              <DrawerDescription className="truncate text-[10px] text-stone-400">
                {midi.status === 'connected'
                  ? `${ROLAND_FP30X_TONES.length} sonidos disponibles`
                  : 'Piano desconectado'}
              </DrawerDescription>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <StudioTooltip label="Restaurar efectos" side="bottom">
              <Button
                onClick={resetSoundControllers}
                aria-label="Restaurar controladores MIDI"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </StudioTooltip>
            <StudioTooltip label="Cerrar (Esc)" side="bottom">
              <DrawerClose
                aria-label="Cerrar control de sonido"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DrawerClose>
            </StudioTooltip>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {midi.outputs.length > 0 ? (
                <StudioSelect
                  ariaLabel="Salida MIDI"
                  value={midi.selectedOutputId ?? ''}
                  onValueChange={(id) => midi.selectOutput(id)}
                  options={midi.outputs.map((device) => ({
                    value: device.id,
                    label: device.name,
                  }))}
                />
              ) : (
                <span className="text-[11px] text-stone-500">
                  Sin puertos de salida MIDI
                </span>
              )}
            </div>

            <div className="w-28 shrink-0">
              <StudioSelect
                ariaLabel="Canal de salida MIDI"
                value={String(outputChannel)}
                onValueChange={(val) => onChangeOutputChannel(Number(val))}
                options={Array.from({ length: 16 }, (_, idx) => {
                  const ch = idx + 1;
                  return { value: String(ch), label: `Canal ${ch}` };
                })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <StudioSelect
              ariaLabel="Categoría de sonido"
              value={categoryFilter}
              onValueChange={handleChangeCategoryFilter}
              options={CATEGORY_FILTER_OPTIONS}
            />

            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <Combobox
                  items={comboboxItems}
                  value={activeFilteredIndex >= 0 ? selectedToneId : null}
                  onValueChange={(nextValue) => {
                    const id = typeof nextValue === 'string' ? nextValue : null;
                    if (!id) return;
                    const found = ROLAND_FP30X_TONES.find((t) => t.id === id);
                    if (found) {
                      selectAndSendTone(found);
                    }
                  }}
                >
                  <div className="relative flex items-center">
                    <ComboboxInput
                      aria-label="Buscar o seleccionar tono Roland FP-30X"
                      placeholder={searchPlaceholder}
                      className="min-h-9 w-full rounded-xl border border-stone-700/80 bg-stone-900/90 py-1.5 pl-3 pr-8 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
                    />
                    <ComboboxTrigger
                      aria-label="Mostrar catálogo de tonos Roland FP-30X"
                      className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </ComboboxTrigger>
                  </div>
                  <ComboboxContent
                    sideOffset={6}
                    className="z-50 max-h-64 w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-stone-700/90 bg-[#191613] p-1.5 text-stone-100 shadow-2xl shadow-black/70"
                  >
                    <ComboboxEmpty className="px-2.5 py-3 text-center text-[11px] text-stone-400">
                      Sin tonos que coincidan.
                    </ComboboxEmpty>
                    <ComboboxList className="space-y-1">
                      {categoryFilter === 'all' && favoriteToneIds.length > 0 && (
                        <ComboboxGroup>
                          <ComboboxGroupLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300/80">
                            Favoritos
                          </ComboboxGroupLabel>
                          {favoriteToneIds.map((favId) => {
                            const tone = ROLAND_FP30X_TONES.find(
                              (t) => t.id === favId
                            );
                            if (!tone) return null;
                            return (
                              <ComboboxItem
                                key={`fav-${tone.id}`}
                                value={tone.id}
                                label={tone.name}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-stone-200 outline-none data-[highlighted]:bg-amber-400/15 data-[highlighted]:text-amber-200 data-[selected]:font-semibold"
                              >
                                <span className="flex min-w-0 items-center gap-1.5 truncate">
                                  <Star
                                    className="h-3 w-3 shrink-0 text-amber-300"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{tone.name}</span>
                                </span>
                                <ComboboxItemIndicator>
                                  <Check
                                    className="h-3.5 w-3.5 text-amber-300"
                                    aria-hidden="true"
                                  />
                                </ComboboxItemIndicator>
                              </ComboboxItem>
                            );
                          })}
                        </ComboboxGroup>
                      )}
                      {visibleCategories.map((category) => {
                        const categoryTones = getRolandTonesByCategory(
                          category
                        ).filter(
                          (t) =>
                            categoryFilter !== 'all' ||
                            !favoriteToneIds.includes(t.id)
                        );
                        if (categoryTones.length === 0) return null;
                        return (
                          <ComboboxGroup key={category}>
                            <ComboboxGroupLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                              {ROLAND_TONE_CATEGORY_LABELS[category]}
                            </ComboboxGroupLabel>
                            {categoryTones.map((tone) => (
                              <ComboboxItem
                                key={tone.id}
                                value={tone.id}
                                label={tone.name}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-stone-200 outline-none data-[highlighted]:bg-amber-400/15 data-[highlighted]:text-amber-200 data-[selected]:font-semibold"
                              >
                                <span className="truncate">{tone.name}</span>
                                <ComboboxItemIndicator>
                                  <Check
                                    className="h-3.5 w-3.5 text-amber-300"
                                    aria-hidden="true"
                                  />
                                </ComboboxItemIndicator>
                              </ComboboxItem>
                            ))}
                          </ComboboxGroup>
                        );
                      })}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </div>

              <StudioTooltip label="Agregar o quitar de favoritos" side="left">
                <Button
                  onClick={() => {
                    if (selectedToneId) {
                      toggleFavoriteTone(selectedToneId);
                    }
                  }}
                  disabled={!selectedToneId}
                  aria-pressed={
                    selectedToneId
                      ? favoriteToneIds.includes(selectedToneId)
                      : false
                  }
                  aria-label="Marcar o desmarcar tono favorito"
                  className={cn(
                    'inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40',
                    selectedToneId && favoriteToneIds.includes(selectedToneId)
                      ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                      : 'border-stone-700/80 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
                  )}
                >
                  <Star
                    className="h-3.5 w-3.5"
                    fill={
                      selectedToneId && favoriteToneIds.includes(selectedToneId)
                        ? 'currentColor'
                        : 'none'
                    }
                    aria-hidden="true"
                  />
                </Button>
              </StudioTooltip>
            </div>

            <div className="flex items-center justify-between gap-1.5 rounded-xl border border-stone-800/90 bg-stone-900/60 px-2 py-1.5">
              <div className="flex items-center gap-1">
                <StudioTooltip label="Sonido anterior" side="bottom">
                  <Button
                    onClick={() => handleStepTone(-1)}
                    disabled={midi.status !== 'connected' || !midi.selectedOutputId}
                    aria-label="Sonido anterior"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900 text-stone-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </StudioTooltip>

                <StudioTooltip label="Siguiente sonido" side="bottom">
                  <Button
                    onClick={() => handleStepTone(1)}
                    disabled={midi.status !== 'connected' || !midi.selectedOutputId}
                    aria-label="Siguiente sonido"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900 text-stone-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </StudioTooltip>
              </div>

              <div className="min-w-0 flex-1 px-1 text-center text-[10px] text-stone-400">
                {activeTone ? (
                  <span className="inline-flex max-w-full items-center gap-1.5 truncate">
                    <span className="font-medium tabular-nums text-stone-200">
                      {activeFilteredIndex >= 0
                        ? `${activeFilteredIndex + 1}/${filteredTones.length}`
                        : ROLAND_TONE_CATEGORY_LABELS[activeTone.category]}
                    </span>
                    <span className="truncate">
                      {ROLAND_TONE_CATEGORY_LABELS[activeTone.category]}
                    </span>
                    <span className="shrink-0 rounded border border-amber-400/25 bg-amber-400/10 px-1 py-0.5 text-[9px] font-medium text-amber-200">
                      {toneUsesBankProgram(activeTone) ? 'Bank+PC' : 'DT1'}
                    </span>
                  </span>
                ) : (
                  <span>
                    {filteredTones.length} sonidos listos para probar
                  </span>
                )}
              </div>

              <StudioTooltip label="Escuchar nota de prueba" side="bottom">
                <Button
                  onClick={handleAuditionNote}
                  disabled={
                    midi.status !== 'connected' ||
                    !midi.selectedOutputId ||
                    !midi.sendNotePing
                  }
                  aria-label="Probar nota en el piano"
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/15 px-2 text-[10px] font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                >
                  <Volume2 className="h-3 w-3" aria-hidden="true" />
                  <span>Probar</span>
                </Button>
              </StudioTooltip>
            </div>

            {favoriteToneIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {favoriteToneIds.map((toneId) => {
                  const tone = ROLAND_FP30X_TONES.find((t) => t.id === toneId);
                  if (!tone) return null;
                  const isActive = selectedToneId === tone.id;
                  return (
                    <Button
                      key={tone.id}
                      onClick={() => selectAndSendTone(tone)}
                      aria-pressed={isActive}
                      aria-label={`Seleccionar sonido favorito ${tone.name}`}
                      className={cn(
                        'rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                        isActive
                          ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                          : 'border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-400/35 hover:text-amber-200'
                      )}
                    >
                      {tone.name}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-stone-800/70 pt-3">
            <p className="text-[11px] font-medium text-stone-300">
              Modo de teclado
            </p>
            <ToggleGroup
              aria-label="Modo de teclado del Roland FP-30X"
              value={[String(keyboardModeState.mode)]}
              disabled={!canUseSysexSettings}
              onValueChange={(next) => {
                const picked = next[0];
                if (picked !== undefined && canUseSysexSettings) {
                  midi.setKeyboardMode?.(
                    Number(picked) as 0 | 1 | 2 | 3
                  );
                }
              }}
              className={cn(
                'grid grid-cols-4 gap-1 rounded-xl border border-stone-800/80 bg-stone-950/60 p-1',
                !canUseSysexSettings && 'opacity-55'
              )}
            >
              {KEYBOARD_MODE_OPTIONS.map((opt) => (
                <Toggle
                  key={opt.value}
                  value={String(opt.value)}
                  className="rounded-lg px-2 py-1 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 data-pressed:bg-amber-400/20 data-pressed:text-amber-200"
                >
                  {opt.label}
                </Toggle>
              ))}
            </ToggleGroup>

            {keyboardModeState.mode === 1 && (
              <div
                data-testid="midi-split-columns"
                className="space-y-2.5 rounded-xl border border-stone-800/80 bg-stone-900/40 p-2.5"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-sky-400/20 bg-sky-950/20 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-sky-200">
                        Piano 1 · Izquierda
                      </span>
                      <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-medium text-sky-200">
                        Bajo
                      </span>
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Tono mano izquierda (Split)</span>
                      <StudioSelect
                        ariaLabel="Tono mano izquierda en Split"
                        value={splitLeftToneId}
                        onValueChange={(id) => {
                          if (canUseSysexSettings) midi.setSplitLeftTone?.(id);
                        }}
                        placeholder="Seleccionar tono..."
                        options={dt1ToneOptions}
                      />
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Octava Izq.</span>
                      <StudioSelect
                        ariaLabel="Octava mano izquierda"
                        value={String(keyboardModeState.splitLeftOctaveShift)}
                        onValueChange={(val) => {
                          if (canUseSysexSettings)
                            midi.setSplitLeftOctaveShift?.(Number(val));
                        }}
                        options={Array.from({ length: 7 }, (_, i) => {
                          const oct = i - 3;
                          return {
                            value: String(oct),
                            label: oct > 0 ? `+${oct}` : String(oct),
                          };
                        })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-950/15 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-amber-200">
                        Piano 2 · Derecha
                      </span>
                      <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-200">
                        Principal
                      </span>
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Tono mano derecha (Split)</span>
                      <StudioSelect
                        ariaLabel="Tono mano derecha en Split"
                        value={mainDt1ToneId}
                        onValueChange={(id) => {
                          if (!canUseSysexSettings) return;
                          const found = ROLAND_FP30X_TONES.find(
                            (t) => t.id === id
                          );
                          if (found) selectAndSendTone(found);
                        }}
                        placeholder="Seleccionar tono..."
                        options={dt1ToneOptions}
                      />
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Octava Der.</span>
                      <StudioSelect
                        ariaLabel="Octava mano derecha"
                        value={String(keyboardModeState.splitRightOctaveShift)}
                        onValueChange={(val) => {
                          if (canUseSysexSettings)
                            midi.setSplitRightOctaveShift?.(Number(val));
                        }}
                        options={Array.from({ length: 7 }, (_, i) => {
                          const oct = i - 3;
                          return {
                            value: String(oct),
                            label: oct > 0 ? `+${oct}` : String(oct),
                          };
                        })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-stone-800/70 bg-stone-950/40 p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-stone-400">
                    <span>Punto de división</span>
                    <div className="flex items-center gap-1">
                      <Button
                        onClick={() =>
                          midi.setSplitPoint?.(keyboardModeState.splitPoint - 1)
                        }
                        disabled={!canUseSysexSettings}
                        aria-label="Bajar punto de split"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-400/40 disabled:opacity-40"
                      >
                        -
                      </Button>
                      <span className="min-w-10 text-center font-medium tabular-nums text-stone-200">
                        {midiNumberToNoteName(keyboardModeState.splitPoint)}
                      </span>
                      <Button
                        onClick={() =>
                          midi.setSplitPoint?.(keyboardModeState.splitPoint + 1)
                        }
                        disabled={!canUseSysexSettings}
                        aria-label="Subir punto de split"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-400/40 disabled:opacity-40"
                      >
                        +
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>Balance Split (Izq:Der)</span>
                      <span className="font-medium tabular-nums text-stone-200">
                        {splitLeftL}:{splitLeftR}
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={18}
                      step={1}
                      disabled={!canUseSysexSettings}
                      value={keyboardModeState.splitBalance}
                      onValueChange={(next) => {
                        const val = Array.isArray(next) ? next[0] : next;
                        midi.setSplitBalance?.(val);
                      }}
                    >
                      <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                          <SliderIndicator className="h-full rounded-full bg-amber-400" />
                          <SliderThumb
                            aria-label="Balance Split"
                            className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </div>
                </div>
              </div>
            )}

            {keyboardModeState.mode === 2 && (
              <div
                data-testid="midi-dual-columns"
                className="space-y-2.5 rounded-xl border border-stone-800/80 bg-stone-900/40 p-2.5"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-950/15 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-amber-200">
                        Piano 1 · Principal
                      </span>
                      <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-200">
                        Capa 1
                      </span>
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Primera capa (Dual)</span>
                      <StudioSelect
                        ariaLabel="Tono de primera capa en Dual"
                        value={mainDt1ToneId}
                        onValueChange={(id) => {
                          if (!canUseSysexSettings) return;
                          const found = ROLAND_FP30X_TONES.find(
                            (t) => t.id === id
                          );
                          if (found) selectAndSendTone(found);
                        }}
                        placeholder="Seleccionar tono..."
                        options={dt1ToneOptions}
                      />
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Octava Tono 1</span>
                      <StudioSelect
                        ariaLabel="Octava tono 1 en Dual"
                        value={String(keyboardModeState.dualTone1OctaveShift)}
                        onValueChange={(val) => {
                          if (canUseSysexSettings)
                            midi.setDualTone1OctaveShift?.(Number(val));
                        }}
                        options={Array.from({ length: 7 }, (_, i) => {
                          const oct = i - 3;
                          return {
                            value: String(oct),
                            label: oct > 0 ? `+${oct}` : String(oct),
                          };
                        })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-sky-400/20 bg-sky-950/20 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-sky-200">
                        Piano 2 · Layer
                      </span>
                      <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-medium text-sky-200">
                        Capa 2
                      </span>
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Segunda capa (Dual)</span>
                      <StudioSelect
                        ariaLabel="Tono de segunda capa en Dual"
                        value={dualLayerToneId}
                        onValueChange={(id) => {
                          if (canUseSysexSettings) midi.setDualLayerTone?.(id);
                        }}
                        placeholder="Seleccionar tono..."
                        options={dt1ToneOptions}
                      />
                    </div>
                    <div className="space-y-1 text-[10px] text-stone-400">
                      <span>Octava Tono 2</span>
                      <StudioSelect
                        ariaLabel="Octava tono 2 en Dual"
                        value={String(keyboardModeState.dualTone2OctaveShift)}
                        onValueChange={(val) => {
                          if (canUseSysexSettings)
                            midi.setDualTone2OctaveShift?.(Number(val));
                        }}
                        options={Array.from({ length: 7 }, (_, i) => {
                          const oct = i - 3;
                          return {
                            value: String(oct),
                            label: oct > 0 ? `+${oct}` : String(oct),
                          };
                        })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1 rounded-lg border border-stone-800/70 bg-stone-950/40 p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-stone-400">
                    <span>Balance Dual (T1:T2)</span>
                    <span className="font-medium tabular-nums text-stone-200">
                      {dualL}:{dualR}
                    </span>
                  </div>
                  <Slider
                    min={0}
                    max={18}
                    step={1}
                    disabled={!canUseSysexSettings}
                    value={keyboardModeState.dualBalance}
                    onValueChange={(next) => {
                      const val = Array.isArray(next) ? next[0] : next;
                      midi.setDualBalance?.(val);
                    }}
                  >
                    <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                      <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                        <SliderIndicator className="h-full rounded-full bg-amber-400" />
                        <SliderThumb
                          aria-label="Balance Dual"
                          className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                        />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </div>
              </div>
            )}

            {keyboardModeState.mode === 3 && (
              <div className="space-y-1.5 rounded-xl border border-stone-800/80 bg-stone-900/50 p-2.5 text-[10px] text-stone-400">
                <span>Modo Twin Piano</span>
                <StudioSelect
                  ariaLabel="Submodo Twin Piano"
                  value={String(keyboardModeState.twinMode)}
                  onValueChange={(val) => {
                    if (canUseSysexSettings)
                      midi.setTwinPianoMode?.(Number(val) as 0 | 1);
                  }}
                  options={TWIN_PIANO_MODE_OPTIONS.map((opt) => ({
                    value: String(opt.value),
                    label: opt.label,
                  }))}
                />
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-stone-800/70 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-stone-300">
                Ajustes del piano (FP-30X)
              </p>
              <StudioTooltip label="Leer ajustes actuales del piano" side="left">
                <Button
                  onClick={() => midi.syncPianoSettings?.()}
                  disabled={!canUseSysexSettings || !midi.syncPianoSettings}
                  aria-label="Sincronizar ajustes desde el piano"
                  className="inline-flex h-6 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900 px-2 text-[10px] font-medium text-stone-300 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Sincronizar</span>
                </Button>
              </StudioTooltip>
            </div>

            {!canUseSysexSettings && midi.status === 'connected' && (
              <p className="text-[10px] text-stone-500">
                Requiere SysEx habilitado para leer y editar los ajustes del panel.
              </p>
            )}

            <div className={cn('space-y-3', !canUseSysexSettings && 'opacity-55')}>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Volumen maestro (LEDs)</span>
                  <span className="font-medium tabular-nums text-stone-200">
                    {pianoSettings.masterVolume}
                  </span>
                </div>
                <Slider
                  min={0}
                  max={MASTER_VOLUME_DT1_MAX}
                  step={1}
                  disabled={!canUseSysexSettings}
                  value={pianoSettings.masterVolume}
                  onValueChange={(next) => {
                    const val = Array.isArray(next) ? next[0] : next;
                    midi.setMasterVolume?.(val);
                  }}
                >
                  <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                      <SliderIndicator className="h-full rounded-full bg-amber-400" />
                      <SliderThumb
                        aria-label="Volumen maestro del piano"
                        className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Ambience</span>
                  <span className="font-medium tabular-nums text-stone-200">
                    {pianoSettings.ambience}
                  </span>
                </div>
                <Slider
                  min={0}
                  max={10}
                  step={1}
                  disabled={!canUseSysexSettings}
                  value={pianoSettings.ambience}
                  onValueChange={(next) => {
                    const val = Array.isArray(next) ? next[0] : next;
                    midi.setAmbience?.(val);
                  }}
                >
                  <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                      <SliderIndicator className="h-full rounded-full bg-amber-400" />
                      <SliderThumb
                        aria-label="Ambience del piano"
                        className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Afinación maestra</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium tabular-nums text-stone-200">
                      {pianoSettings.masterTuningHz.toFixed(1)} Hz
                    </span>
                    {pianoSettings.masterTuningHz !== MASTER_TUNING_REF_HZ && (
                      <Button
                        onClick={() => midi.setMasterTuningHz?.(MASTER_TUNING_REF_HZ)}
                        disabled={!canUseSysexSettings}
                        aria-label="Restablecer afinación maestra a 440 Hz"
                        className="rounded px-1 text-[9px] text-amber-300 hover:bg-amber-400/15"
                      >
                        440
                      </Button>
                    )}
                  </div>
                </div>
                <Slider
                  min={MASTER_TUNING_MIN_HZ}
                  max={MASTER_TUNING_MAX_HZ}
                  step={0.1}
                  disabled={!canUseSysexSettings}
                  value={pianoSettings.masterTuningHz}
                  onValueChange={(next) => {
                    const val = Array.isArray(next) ? next[0] : next;
                    midi.setMasterTuningHz?.(val);
                  }}
                >
                  <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                      <SliderIndicator className="h-full rounded-full bg-amber-400" />
                      <SliderThumb
                        aria-label="Afinación maestra en Hz"
                        className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1 text-[10px] text-stone-400">
                  <span>Sensibilidad (Key Touch)</span>
                  <StudioSelect
                    ariaLabel="Sensibilidad del teclado"
                    value={String(pianoSettings.keyTouch)}
                    onValueChange={(val) => {
                      if (canUseSysexSettings) midi.setKeyTouch?.(Number(val));
                    }}
                    options={KEY_TOUCH_OPTIONS.map((opt) => ({
                      value: String(opt.value),
                      label: opt.label,
                    }))}
                  />
                </div>

                <div className="space-y-1 text-[10px] text-stone-400">
                  <span>Brillo (Brilliance)</span>
                  <StudioSelect
                    ariaLabel="Brillo del piano"
                    value={String(pianoSettings.brilliance)}
                    onValueChange={(val) => {
                      if (canUseSysexSettings) midi.setBrilliance?.(Number(val));
                    }}
                    options={BRILLIANCE_OPTIONS.map((opt) => ({
                      value: String(opt.value),
                      label: opt.label,
                    }))}
                  />
                </div>
              </div>

              <div className="space-y-1 text-[10px] text-stone-400">
                <span>Transposición de teclado (SysEx)</span>
                <StudioSelect
                  ariaLabel="Transposición del teclado físico"
                  value={String(pianoSettings.keyTranspose ?? 0)}
                  onValueChange={(val) => {
                    if (canUseSysexSettings) midi.setKeyTranspose?.(Number(val));
                  }}
                  options={Array.from({ length: 12 }, (_, idx) => {
                    const st = idx - 6;
                    return {
                      value: String(st),
                      label:
                        st === 0
                          ? '0 st (Original)'
                          : `${st > 0 ? `+${st}` : st} st`,
                    };
                  })}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-stone-800/70 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-stone-300">
                Metrónomo interno (FP-30X)
              </p>
              <Button
                onClick={() =>
                  midi.setPianoMetronomeOn?.(!pianoMetronomeState.on)
                }
                disabled={!canUseSysexSettings}
                aria-pressed={pianoMetronomeState.on}
                aria-label={
                  pianoMetronomeState.on
                    ? 'Detener metrónomo del piano'
                    : 'Iniciar metrónomo del piano'
                }
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40',
                  pianoMetronomeState.on
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                    : 'border-stone-700/80 bg-stone-900 text-stone-300 hover:border-amber-400/35 hover:text-amber-200'
                )}
              >
                {pianoMetronomeState.on ? (
                  <>
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Detener</span>
                  </>
                ) : (
                  <>
                    <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Iniciar</span>
                  </>
                )}
              </Button>
            </div>

            <div className={cn('space-y-3', !canUseSysexSettings && 'opacity-55')}>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Tempo del piano</span>
                  <span className="font-medium tabular-nums text-stone-200">
                    {pianoMetronomeState.bpm} BPM
                  </span>
                </div>
                <Slider
                  min={10}
                  max={500}
                  step={1}
                  disabled={!canUseSysexSettings}
                  value={pianoMetronomeState.bpm}
                  onValueChange={(next) => {
                    const val = Array.isArray(next) ? next[0] : next;
                    midi.setPianoMetronomeTempo?.(val);
                  }}
                >
                  <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                      <SliderIndicator className="h-full rounded-full bg-amber-400" />
                      <SliderThumb
                        aria-label="Tempo del metrónomo del piano"
                        className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-400">
                  <span>Volumen click</span>
                  <span className="font-medium tabular-nums text-stone-200">
                    {pianoMetronomeState.volume}
                  </span>
                </div>
                <Slider
                  min={0}
                  max={10}
                  step={1}
                  disabled={!canUseSysexSettings}
                  value={pianoMetronomeState.volume}
                  onValueChange={(next) => {
                    const val = Array.isArray(next) ? next[0] : next;
                    midi.setPianoMetronomeVolume?.(val);
                  }}
                >
                  <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                      <SliderIndicator className="h-full rounded-full bg-amber-400" />
                      <SliderThumb
                        aria-label="Volumen del metrónomo del piano"
                        className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1 text-[10px] text-stone-400">
                  <span>Sonido</span>
                  <StudioSelect
                    ariaLabel="Sonido del metrónomo del piano"
                    value={String(pianoMetronomeState.tone)}
                    onValueChange={(val) => {
                      if (canUseSysexSettings)
                        midi.setPianoMetronomeTone?.(Number(val));
                    }}
                    options={METRONOME_TONE_OPTIONS.map((opt) => ({
                      value: String(opt.value),
                      label: opt.label,
                    }))}
                  />
                </div>
                <div className="space-y-1 text-[10px] text-stone-400">
                  <span>Compás</span>
                  <StudioSelect
                    ariaLabel="Compás del metrónomo del piano"
                    value={String(pianoMetronomeState.beat)}
                    onValueChange={(val) => {
                      if (canUseSysexSettings)
                        midi.setPianoMetronomeBeat?.(Number(val));
                    }}
                    options={METRONOME_BEAT_OPTIONS.map((opt) => ({
                      value: String(opt.value),
                      label: opt.label,
                    }))}
                  />
                </div>
              </div>

              <div className="space-y-1 text-[10px] text-stone-400">
                <span>Patrón rítmico</span>
                <StudioSelect
                  ariaLabel="Patrón del metrónomo del piano"
                  value={String(pianoMetronomeState.pattern)}
                  onValueChange={(val) => {
                    if (canUseSysexSettings)
                      midi.setPianoMetronomePattern?.(Number(val));
                  }}
                  options={METRONOME_PATTERN_OPTIONS.map((opt) => ({
                    value: String(opt.value),
                    label: opt.label,
                  }))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-stone-800/70 pt-3">
            <p className="text-[11px] font-medium text-stone-300">
              Expresión y efectos (CC)
            </p>
            <div className="grid grid-cols-1 gap-3">
              {CC_SLIDER_CONFIG.map((item) => {
                const value = ccValues[item.cc] ?? item.defaultValue;
                const displayValue = item.relative
                  ? `${value - 64 > 0 ? `+${value - 64}` : value - 64}`
                  : `${Math.round((value / 127) * 100)}%`;
                return (
                  <div key={item.cc} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span className="truncate">{item.label}</span>
                      <span className="ml-2 shrink-0 font-medium tabular-nums text-stone-200">
                        {displayValue}
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={127}
                      step={1}
                      value={value}
                      onValueChange={(next) => {
                        const val = Array.isArray(next) ? next[0] : next;
                        setCcValue(item.cc, val);
                      }}
                    >
                      <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                          <SliderIndicator className="h-full rounded-full bg-amber-400" />
                          <SliderThumb
                            aria-label={item.label}
                            className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-stone-800/70 pt-3">
            <div className="space-y-1 text-[10px] text-stone-400">
              <span>Afinación (RPN #1)</span>
              <StudioSelect
                ariaLabel="Afinación en Hz"
                value={String(tuningHz)}
                onValueChange={(val) => setTuning(Number(val))}
                options={FP30X_TUNING_PRESETS.map((preset) => ({
                  value: String(preset.hz),
                  label: preset.label,
                }))}
              />
            </div>

            <div className="space-y-1 text-[10px] text-stone-400">
              <span>Transposición (RPN #2)</span>
              <StudioSelect
                ariaLabel="Transposición en semitonos"
                value={String(transposeSemitones)}
                onValueChange={(val) => setTranspose(Number(val))}
                options={Array.from({ length: 25 }, (_, idx) => {
                  const st = idx - 12;
                  return {
                    value: String(st),
                    label:
                      st === 0
                        ? '0 st (Original)'
                        : `${st > 0 ? `+${st}` : st} st`,
                  };
                })}
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-800/70 pt-3">
            <p className="text-[11px] font-medium text-stone-300">
              Presets guardados
            </p>
            <div className="flex items-center gap-1.5">
              <Input
                type="text"
                value={presetDraftName}
                onValueChange={(val) => setPresetDraftName(val)}
                placeholder="Nombre del preset (ej. Jazz cálido)"
                aria-label="Nombre del preset de sonido"
                className="min-h-8 min-w-0 flex-1 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none"
              />
              <Button
                onClick={handleSavePreset}
                aria-label="Guardar preset de sonido"
                className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Guardar
              </Button>
            </div>

            {soundPresets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {soundPresets.map((preset) => {
                  const isActive = activeSoundPresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={cn(
                        'inline-flex items-center rounded-xl border text-[11px] transition-colors',
                        isActive
                          ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                          : 'border-stone-700/80 bg-stone-900/80 text-stone-300'
                      )}
                    >
                      <Button
                        onClick={() => handleApplyPreset(preset)}
                        aria-label={`Aplicar preset de sonido ${preset.name}`}
                        className="rounded-l-xl px-2.5 py-1 font-medium hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        {preset.name}
                      </Button>
                      <Button
                        onClick={() => onDeleteSoundPreset(preset.id)}
                        aria-label={`Eliminar preset de sonido ${preset.name}`}
                        className="rounded-r-xl px-1.5 py-1 text-stone-500 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
