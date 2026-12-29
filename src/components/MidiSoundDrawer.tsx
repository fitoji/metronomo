import { useState } from 'react';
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
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { BookmarkPlus, Check, ChevronDown, RotateCcw, Sliders, Star, Trash2, X } from 'lucide-react';
import {
  CC_SLIDER_CONFIG,
  type UseMidiSoundStateResult,
} from '@/hooks/useMidiSoundState';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import {
  FP30X_TUNING_PRESETS,
  ROLAND_FP30X_TONES,
  type RolandSoundPreset,
  type RolandToneCategory,
} from '@/lib/rolandFp30x';
import { cn } from '@/lib/utils';

const TONE_CATEGORIES: readonly RolandToneCategory[] = ['Piano', 'E.Piano', 'Other'];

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

  const handleApplyPreset = (preset: RolandSoundPreset) => {
    syncFromPreset(preset);
    onApplySoundPreset(preset);
  };

  const handleSavePreset = () => {
    const toneId = midi.activeToneId ?? ROLAND_FP30X_TONES[0].id;
    const toneName = ROLAND_FP30X_TONES.find((t) => t.id === toneId)?.name ?? 'Ajuste';
    const finalName = presetDraftName.trim() || toneName;
    onSaveSoundPreset(finalName, toneId, { ...ccValues }, tuningHz, transposeSemitones);
    setPresetDraftName('');
  };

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
        className="flex w-[calc(100vw-2rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-amber-200/20 bg-[#191613]/95 text-stone-100 shadow-2xl shadow-black/60 backdrop-blur-md focus-visible:outline-none"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-800/80 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-400/10">
              <Sliders className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DrawerTitle className="truncate text-xs font-semibold text-stone-100">
                Control de sonido (FP-30X)
              </DrawerTitle>
              <DrawerDescription className="truncate text-[10px] text-stone-400">
                {midi.status === 'connected'
                  ? 'Puedes seguir tocando el piano'
                  : 'Piano desconectado'}
              </DrawerDescription>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              onClick={resetSoundControllers}
              aria-label="Restaurar controladores MIDI"
              title="Restaurar efectos"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <DrawerClose
              aria-label="Cerrar control de sonido"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DrawerClose>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex items-center gap-2">
            {midi.outputs.length > 0 ? (
              <select
                aria-label="Salida MIDI"
                value={midi.selectedOutputId ?? ''}
                onChange={(e) => midi.selectOutput(e.target.value)}
                className="min-h-8 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
              >
                {midi.outputs.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="flex-1 text-[11px] text-stone-500">
                Sin puertos de salida MIDI
              </span>
            )}

            <select
              aria-label="Canal de salida MIDI"
              value={outputChannel}
              onChange={(e) => onChangeOutputChannel(Number(e.target.value))}
              className="min-h-8 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
            >
              {Array.from({ length: 16 }, (_, idx) => idx + 1).map((ch) => (
                <option key={ch} value={ch}>
                  Canal {ch}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <Combobox
                  value={midi.activeToneId ?? null}
                  onValueChange={(nextValue) => {
                    const id = typeof nextValue === 'string' ? nextValue : null;
                    if (!id) return;
                    const found = ROLAND_FP30X_TONES.find((t) => t.id === id);
                    if (found) {
                      midi.sendTone(found.msb, found.lsb, found.pc, outputChannel);
                    }
                  }}
                >
                  <div className="relative flex items-center">
                    <ComboboxInput
                      aria-label="Buscar o seleccionar tono Roland FP-30X"
                      placeholder="Buscar tono (56 sonidos)..."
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
                      {favoriteToneIds.length > 0 && (
                        <ComboboxGroup>
                          <ComboboxGroupLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300/80">
                            ★ Favoritos
                          </ComboboxGroupLabel>
                          {favoriteToneIds.map((favId) => {
                            const tone = ROLAND_FP30X_TONES.find((t) => t.id === favId);
                            if (!tone) return null;
                            return (
                              <ComboboxItem
                                key={`fav-${tone.id}`}
                                value={tone.id}
                                label={tone.name}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-stone-200 outline-none data-[highlighted]:bg-amber-400/15 data-[highlighted]:text-amber-200 data-[selected]:font-semibold"
                              >
                                <span className="truncate">★ {tone.name}</span>
                                <ComboboxItemIndicator>
                                  <Check className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                                </ComboboxItemIndicator>
                              </ComboboxItem>
                            );
                          })}
                        </ComboboxGroup>
                      )}
                      {TONE_CATEGORIES.map((category) => {
                        const categoryTones = ROLAND_FP30X_TONES.filter(
                          (t) => t.category === category && !favoriteToneIds.includes(t.id)
                        );
                        if (categoryTones.length === 0) return null;
                        return (
                          <ComboboxGroup key={category}>
                            <ComboboxGroupLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                              {category}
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
                                  <Check className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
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

              <Button
                onClick={() => {
                  if (midi.activeToneId) {
                    toggleFavoriteTone(midi.activeToneId);
                  }
                }}
                disabled={!midi.activeToneId}
                aria-pressed={
                  midi.activeToneId ? favoriteToneIds.includes(midi.activeToneId) : false
                }
                aria-label="Marcar o desmarcar tono favorito"
                title="Agregar o quitar de favoritos"
                className={cn(
                  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40',
                  midi.activeToneId && favoriteToneIds.includes(midi.activeToneId)
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                    : 'border-stone-700/80 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
                )}
              >
                <Star
                  className="h-3.5 w-3.5"
                  fill={
                    midi.activeToneId && favoriteToneIds.includes(midi.activeToneId)
                      ? 'currentColor'
                      : 'none'
                  }
                  aria-hidden="true"
                />
              </Button>
            </div>

            {favoriteToneIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {favoriteToneIds.map((toneId) => {
                  const tone = ROLAND_FP30X_TONES.find((t) => t.id === toneId);
                  if (!tone) return null;
                  const isActive = midi.activeToneId === tone.id;
                  return (
                    <Button
                      key={tone.id}
                      onClick={() => midi.sendTone(tone.msb, tone.lsb, tone.pc, outputChannel)}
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
            <p className="text-[11px] font-medium text-stone-300">Expresión y efectos (CC)</p>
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
            <label className="space-y-1 text-[10px] text-stone-400">
              <span>Afinación (RPN #1)</span>
              <select
                aria-label="Afinación en Hz"
                value={tuningHz}
                onChange={(e) => setTuning(Number(e.target.value))}
                className="min-h-8 w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
              >
                {FP30X_TUNING_PRESETS.map((preset) => (
                  <option key={preset.hz} value={preset.hz}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[10px] text-stone-400">
              <span>Transposición (RPN #2)</span>
              <select
                aria-label="Transposición en semitonos"
                value={transposeSemitones}
                onChange={(e) => setTranspose(Number(e.target.value))}
                className="min-h-8 w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
              >
                {Array.from({ length: 25 }, (_, idx) => idx - 12).map((st) => (
                  <option key={st} value={st}>
                    {st === 0 ? '0 st (Original)' : `${st > 0 ? `+${st}` : st} st`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2 border-t border-stone-800/70 pt-3">
            <p className="text-[11px] font-medium text-stone-300">Presets guardados</p>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={presetDraftName}
                onChange={(e) => setPresetDraftName(e.target.value)}
                placeholder="Nombre del preset (ej. Jazz cálido)"
                aria-label="Nombre del preset de sonido MIDI"
                className="min-h-8 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none"
              />
              <Button
                onClick={handleSavePreset}
                aria-label="Guardar preset de sonido MIDI"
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
