import { useState, type FormEvent } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { BookMarked, Check, ChevronLeft, ChevronRight, FolderPlus, Pencil, Plus, RotateCcw, Target, Trash2, X } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import {
  DAILY_GOAL_OPTIONS,
  type RepertoireList,
  type RepertoirePreset,
} from '@/lib/repertoire';
import { MAX_BPM, MIN_BPM, TIME_SIGNATURES, type TimeSignature } from '@/lib/tempo';
import { cn } from '@/lib/utils';

interface RepertoireCardProps {
  todaySeconds: number;
  dailyGoalMinutes: number;
  onChangeDailyGoal: (minutes: number) => void;
  lists: RepertoireList[];
  activeListId: string;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string) => void;
  onRenameList: (listId: string, name: string) => void;
  onDeleteList: (listId: string) => void;
  currentBpm: number;
  currentTimeSignature: TimeSignature;
  currentTopic: string;
  isMetronomePlaying: boolean;
  onSavePreset: (name: string) => void;
  onSelectPreset: (preset: RepertoirePreset) => void;
  onTogglePresetDone: (id: string) => void;
  onUpdatePreset: (
    id: string,
    patch: Pick<RepertoirePreset, 'name' | 'bpm' | 'timeSignature'>
  ) => void;
  onDeletePreset: (id: string) => void;
  onResetDoneInActiveList: () => void;
  embedded?: boolean;
}

export function RepertoireCard({
  todaySeconds,
  dailyGoalMinutes,
  onChangeDailyGoal,
  lists,
  activeListId,
  onSelectList,
  onCreateList,
  onRenameList,
  onDeleteList,
  currentBpm,
  currentTimeSignature,
  currentTopic,
  isMetronomePlaying,
  onSavePreset,
  onSelectPreset,
  onTogglePresetDone,
  onUpdatePreset,
  onDeletePreset,
  onResetDoneInActiveList,
  embedded = false,
}: RepertoireCardProps) {
  const [draftName, setDraftName] = useState('');
  const [showCustomGoal, setShowCustomGoal] = useState(false);
  const [customGoalDraft, setCustomGoalDraft] = useState(String(dailyGoalMinutes));
  const [goalCollapsed, setGoalCollapsed] = useState(false);
  const [goalHovered, setGoalHovered] = useState(false);
  const goalOptionsOpen = !goalCollapsed || goalHovered || showCustomGoal;
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [renamingList, setRenamingList] = useState(false);
  const [renameListDraft, setRenameListDraft] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemBpm, setEditItemBpm] = useState(120);
  const [editItemSignature, setEditItemSignature] = useState<TimeSignature>('4/4');

  const activeList = lists.find((l) => l.id === activeListId) ?? lists[0];
  const presets = activeList?.items ?? [];
  const doneCount = presets.filter((item) => item.done).length;

  const todayMinutes = Math.floor(Math.max(0, todaySeconds) / 60);
  const goalProgress = Math.min(100, Math.round((todaySeconds / (dailyGoalMinutes * 60)) * 100));
  const goalReached = goalProgress >= 100;
  const isCustomGoal = !(DAILY_GOAL_OPTIONS as readonly number[]).includes(dailyGoalMinutes);

  const handleSubmitCustomGoal = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number(customGoalDraft);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(480, Math.max(5, Math.round(parsed)));
    onChangeDailyGoal(clamped);
    setShowCustomGoal(false);
    setGoalCollapsed(true);
    setGoalHovered(false);
  };

  const handleSubmitPreset = (event: FormEvent) => {
    event.preventDefault();
    const resolvedName =
      draftName.trim() || currentTopic.trim() || `${currentTimeSignature} · ${currentBpm} BPM`;
    onSavePreset(resolvedName);
    setDraftName('');
  };

  const handleSubmitNewList = (event: FormEvent) => {
    event.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    onCreateList(name);
    setNewListName('');
    setCreatingList(false);
  };

  const handleStartRenameList = () => {
    if (!activeList) return;
    setRenameListDraft(activeList.name);
    setRenamingList(true);
    setCreatingList(false);
  };

  const handleSubmitRenameList = (event: FormEvent) => {
    event.preventDefault();
    const name = renameListDraft.trim();
    if (name && activeList) {
      onRenameList(activeList.id, name);
    }
    setRenamingList(false);
  };

  const startEditingItem = (preset: RepertoirePreset) => {
    setEditingItemId(preset.id);
    setEditItemName(preset.name);
    setEditItemBpm(preset.bpm);
    setEditItemSignature(preset.timeSignature);
  };

  const handleSubmitEditItem = (event: FormEvent, id: string) => {
    event.preventDefault();
    const name = editItemName.trim();
    if (!name) return;
    const clampedBpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(editItemBpm)));
    onUpdatePreset(id, {
      name,
      bpm: Number.isFinite(clampedBpm) ? clampedBpm : currentBpm,
      timeSignature: editItemSignature,
    });
    setEditingItemId(null);
  };

  const inner = (
    <div className={cn('min-w-0', embedded ? 'p-4 space-y-4' : 'p-8 space-y-5')}>
        <section aria-label="Meta diaria de práctica" className="min-w-0">
          <div className={cn('flex flex-wrap items-center justify-between gap-2 mb-3', !embedded && 'pr-7')}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 shrink-0 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
                <Target className="w-4 h-4 text-amber-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-stone-100 leading-tight">Meta diaria</h2>
                <p
                  data-testid="daily-goal-summary"
                  className="text-xs text-stone-400 tabular-nums leading-tight"
                >
                  {todayMinutes} / {dailyGoalMinutes} min
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div
                className="flex items-center justify-end gap-1"
                onMouseEnter={() => setGoalHovered(true)}
                onMouseLeave={() => setGoalHovered(false)}
              >
                <div
                  data-testid="daily-goal-options"
                  aria-hidden={!goalOptionsOpen}
                  className={cn(
                    'flex items-center gap-1 overflow-hidden transition-all duration-200 ease-out',
                    goalOptionsOpen
                      ? 'max-w-[260px] opacity-100'
                      : 'max-w-0 opacity-0 pointer-events-none'
                  )}
                >
                  {goalOptionsOpen && (
                    <>
                      {DAILY_GOAL_OPTIONS.map((minutes) => {
                        const active = minutes === dailyGoalMinutes;
                        const label = minutes === 120 ? '2h' : `${minutes}m`;
                        return (
                          <Button
                            key={minutes}
                            type="button"
                            onClick={() => {
                              onChangeDailyGoal(minutes);
                              setShowCustomGoal(false);
                              setGoalCollapsed(true);
                              setGoalHovered(false);
                            }}
                            aria-label={
                              minutes === 120 ? 'Meta de 2 horas' : `Meta de ${minutes} minutos`
                            }
                            aria-pressed={active}
                            className={cn(
                              'shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                              active
                                ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                                : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-amber-400/30 hover:text-stone-200'
                            )}
                          >
                            {label}
                          </Button>
                        );
                      })}
                      <Button
                        type="button"
                        onClick={() => {
                          setCustomGoalDraft(String(dailyGoalMinutes));
                          setShowCustomGoal((open) => !open);
                        }}
                        aria-label="Meta diaria personalizada"
                        aria-pressed={isCustomGoal || showCustomGoal}
                        className={cn(
                          'shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                          isCustomGoal || showCustomGoal
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-amber-400/30 hover:text-stone-200'
                        )}
                      >
                        {isCustomGoal ? `${dailyGoalMinutes}m` : 'Custom'}
                      </Button>
                    </>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={() => setGoalCollapsed((prev) => !prev)}
                  aria-expanded={goalOptionsOpen}
                  aria-label="Opciones de meta diaria"
                  title={goalOptionsOpen ? 'Ocultar tiempos de meta' : 'Cambiar tiempo de meta'}
                  className={cn(
                    'inline-flex h-6 shrink-0 items-center gap-0.5 rounded-md border px-1.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    !goalOptionsOpen
                      ? 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                      : 'border-stone-800 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
                  )}
                >
                  {goalOptionsOpen ? (
                    <ChevronRight className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{dailyGoalMinutes === 120 ? '2h' : `${dailyGoalMinutes}m`}</span>
                </Button>
              </div>

              <span
                className={cn(
                  'shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                  goalReached
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                    : 'border-stone-800 bg-stone-900/70 text-stone-400'
                )}
              >
                {goalProgress}%
              </span>
            </div>
          </div>

          <Progress value={goalProgress} aria-label="Progreso de meta diaria">
            <ProgressTrack className="h-2 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
              <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition-[width] duration-300 ease-out" />
            </ProgressTrack>
          </Progress>

          {showCustomGoal && (
            <form onSubmit={handleSubmitCustomGoal} className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                min={5}
                max={480}
                value={customGoalDraft}
                onChange={(e) => setCustomGoalDraft(e.target.value)}
                aria-label="Minutos de meta personalizada"
                className="h-8 flex-1 min-w-0 rounded-lg border border-stone-700 bg-stone-900/90 px-2.5 text-xs text-stone-100 tabular-nums focus:border-amber-400/50 focus:outline-none"
              />
              <span className="text-[11px] text-stone-400">min</span>
              <Button
                type="submit"
                aria-label="Guardar meta personalizada"
                className="h-8 rounded-lg bg-amber-400 px-2.5 text-xs font-semibold text-stone-950 hover:bg-amber-300"
              >
                Guardar
              </Button>
            </form>
          )}
        </section>

        <section aria-label="Repertorio personal" className="border-t border-stone-800/80 pt-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-stone-100">Repertorio</h2>
              {presets.length > 0 && (
                <span
                  data-testid="repertoire-done-count"
                  className="rounded-full border border-stone-800 bg-stone-900/70 px-2 py-0.5 text-[10px] font-medium text-stone-400 tabular-nums"
                >
                  {doneCount}/{presets.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {doneCount > 0 && (
                <Button
                  type="button"
                  onClick={onResetDoneInActiveList}
                  aria-label="Desmarcar todos los ejercicios"
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-stone-800 bg-stone-900/60 px-2 text-[11px] text-stone-400 transition-colors hover:border-amber-400/35 hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reiniciar
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  setCreatingList((open) => !open);
                  setRenamingList(false);
                }}
                aria-label="Nueva lista de repertorio"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/60 text-stone-400 transition-colors hover:border-amber-400/35 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {lists.map((list) => {
              const isSelected = list.id === activeList?.id;
              return (
                <Button
                  key={list.id}
                  type="button"
                  onClick={() => {
                    onSelectList(list.id);
                    setRenamingList(false);
                    setEditingItemId(null);
                  }}
                  aria-label={`Lista ${list.name}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    isSelected
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                      : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-amber-400/30 hover:text-stone-200'
                  )}
                >
                  {list.name}
                </Button>
              );
            })}
            {activeList && (
              <>
                <Button
                  type="button"
                  onClick={handleStartRenameList}
                  aria-label="Renombrar lista actual"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-stone-800 bg-stone-900/50 text-stone-500 transition-colors hover:border-amber-400/35 hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                </Button>
                {lists.length > 1 && (
                  <Button
                    type="button"
                    onClick={() => onDeleteList(activeList.id)}
                    aria-label="Eliminar lista actual"
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-stone-800 bg-stone-900/50 text-stone-500 transition-colors hover:border-red-500/40 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </Button>
                )}
              </>
            )}
          </div>

          {creatingList && (
            <form onSubmit={handleSubmitNewList} className="flex items-center gap-1.5 mb-3">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Nombre de nueva lista"
                aria-label="Nombre de nueva lista"
                maxLength={40}
                className="h-8 flex-1 min-w-0 rounded-lg border border-stone-700 bg-stone-900/90 px-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none"
              />
              <Button
                type="submit"
                aria-label="Crear lista"
                className="h-8 rounded-lg bg-amber-400 px-2.5 text-xs font-semibold text-stone-950 hover:bg-amber-300"
              >
                Crear
              </Button>
              <Button
                type="button"
                onClick={() => setCreatingList(false)}
                aria-label="Cancelar nueva lista"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-800 text-stone-400 hover:text-stone-200"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </form>
          )}

          {renamingList && (
            <form onSubmit={handleSubmitRenameList} className="flex items-center gap-1.5 mb-3">
              <input
                type="text"
                value={renameListDraft}
                onChange={(e) => setRenameListDraft(e.target.value)}
                aria-label="Nuevo nombre de la lista"
                maxLength={40}
                className="h-8 flex-1 min-w-0 rounded-lg border border-stone-700 bg-stone-900/90 px-2.5 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
              />
              <Button
                type="submit"
                aria-label="Guardar nombre de lista"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-stone-950 hover:bg-amber-300"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                onClick={() => setRenamingList(false)}
                aria-label="Cancelar renombrar lista"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-800 text-stone-400 hover:text-stone-200"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </form>
          )}

          <form onSubmit={handleSubmitPreset} className="flex items-center gap-2 mb-3">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={currentTopic.trim() || 'Ej. Escala Do mayor'}
              aria-label="Nombre del preset de repertorio"
              maxLength={60}
              className="h-9 flex-1 min-w-0 rounded-xl border border-stone-800 bg-stone-900/80 px-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
            />
            <Button
              type="submit"
              aria-label="Guardar preset en repertorio"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Guardar
            </Button>
          </form>

          {presets.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-2">
              Guarda ejercicios en &ldquo;{activeList?.name}&rdquo; e irás tachándolos al practicar.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {presets.map((preset) => {
                if (editingItemId === preset.id) {
                  return (
                    <li key={preset.id}>
                      <form
                        onSubmit={(e) => handleSubmitEditItem(e, preset.id)}
                        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-400/35 bg-stone-900/90 p-2"
                      >
                        <input
                          type="text"
                          value={editItemName}
                          onChange={(e) => setEditItemName(e.target.value)}
                          aria-label={`Editar nombre de ${preset.name}`}
                          maxLength={60}
                          className="h-7 flex-1 min-w-[120px] rounded-lg border border-stone-700 bg-stone-950 px-2 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        />
                        <input
                          type="number"
                          min={MIN_BPM}
                          max={MAX_BPM}
                          value={editItemBpm}
                          onChange={(e) => setEditItemBpm(Number(e.target.value))}
                          aria-label={`Editar BPM de ${preset.name}`}
                          className="h-7 w-16 rounded-lg border border-stone-700 bg-stone-950 px-2 text-xs text-stone-100 tabular-nums focus:border-amber-400/50 focus:outline-none"
                        />
                        <select
                          value={editItemSignature}
                          onChange={(e) => setEditItemSignature(e.target.value as TimeSignature)}
                          aria-label={`Editar ritmo de ${preset.name}`}
                          className="h-7 rounded-lg border border-stone-700 bg-stone-950 px-1.5 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        >
                          {TIME_SIGNATURES.map((sig) => (
                            <option key={sig} value={sig}>
                              {sig}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="submit"
                          aria-label={`Guardar cambios de ${preset.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400 text-stone-950 hover:bg-amber-300"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          aria-label={`Cancelar edición de ${preset.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-700 text-stone-400 hover:text-stone-200"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                      </form>
                    </li>
                  );
                }

                return (
                  <li key={preset.id} className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      onClick={() => onTogglePresetDone(preset.id)}
                      aria-label={`Marcar ${preset.name} como ${preset.done ? 'pendiente' : 'completado'}`}
                      aria-pressed={preset.done}
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                        preset.done
                          ? 'border-amber-400/50 bg-amber-400 text-stone-950'
                          : 'border-stone-700 bg-stone-900/70 text-transparent hover:border-amber-400/40'
                      )}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      disabled={isMetronomePlaying}
                      onClick={() => onSelectPreset(preset)}
                      aria-label={`Cargar ${preset.name}`}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-900/60 px-2.5 py-1.5 text-left transition-colors hover:border-amber-400/35 hover:bg-stone-900 disabled:opacity-45 data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <span
                        className={cn(
                          'truncate text-xs font-medium',
                          preset.done ? 'line-through text-stone-500' : 'text-stone-200'
                        )}
                      >
                        {preset.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-amber-300/90 tabular-nums">
                        {preset.bpm} · {preset.timeSignature}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      onClick={() => startEditingItem(preset)}
                      aria-label={`Editar ${preset.name}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/60 text-stone-400 transition-colors hover:border-amber-400/35 hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      aria-label={`Eliminar ${preset.name}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/60 text-stone-400 transition-colors hover:border-red-500/40 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
  );

  if (embedded) return inner;

  return (
    <BorderGlow
      edgeSensitivity={25}
      glowColor="40 90 68"
      backgroundColor="#191613"
      borderRadius={24}
      glowRadius={36}
      glowIntensity={0.95}
      coneSpread={25}
      animated
      colors={['#fbbf24', '#f59e0b', '#fde68a']}
    >
      {inner}
    </BorderGlow>
  );
}
