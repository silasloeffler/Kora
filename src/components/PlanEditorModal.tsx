import React, { useEffect, useState } from 'react';
import { GripVertical, Minus, Plus, Trash2, X } from 'lucide-react';
import { Exercise, PlanExerciseConfig, PlanSplitType, WorkoutPlan } from '../types/kora';
import { usePointerReorder } from '../hooks/usePointerReorder';

interface PlanEditorModalProps {
  isOpen: boolean;
  initialPlan: WorkoutPlan | null;
  allExercises: Exercise[];
  onClose: () => void;
  onSave: (plan: WorkoutPlan) => void;
  onOpenCatalogForPlan: (draftPlan: WorkoutPlan) => void;
}

const SPLIT_TYPES: PlanSplitType[] = [
  'Ganzkörper',
  'Push',
  'Pull',
  'Beine',
  'Oberkörper',
  'Unterkörper',
  'Custom'
];

const FREQUENCIES = [1, 2, 3, 4, 5, 6];
const REST_PRESETS = [60, 75, 90, 120];
const STEP_PRESETS = [1.25, 2.5, 5];

export const PlanEditorModal: React.FC<PlanEditorModalProps> = ({
  isOpen,
  initialPlan,
  allExercises,
  onClose,
  onSave,
  onOpenCatalogForPlan
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [splitType, setSplitType] = useState<PlanSplitType>('Ganzkörper');
  const [weeklyFrequency, setWeeklyFrequency] = useState(3);
  const [defaultSetsPerExercise, setDefaultSetsPerExercise] = useState(3);
  const [defaultRestSeconds, setDefaultRestSeconds] = useState(90);
  const [progressionStepKg, setProgressionStepKg] = useState(2.5);
  const [notes, setNotes] = useState('');
  const [exerciseIds, setExerciseIds] = useState<string[]>([]);
  const [exerciseConfigs, setExerciseConfigs] = useState<
    Record<string, Omit<PlanExerciseConfig, 'exerciseId'>>
  >({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialPlan) {
      setName(initialPlan.name);
      setSubtitle(initialPlan.subtitle);
      setSplitType(initialPlan.splitType ?? 'Ganzkörper');
      setWeeklyFrequency(initialPlan.weeklyFrequency ?? 3);
      setDefaultSetsPerExercise(initialPlan.defaultSetsPerExercise ?? 3);
      setDefaultRestSeconds(initialPlan.defaultRestSeconds ?? 90);
      setProgressionStepKg(initialPlan.progressionStepKg ?? 2.5);
      setNotes(initialPlan.notes ?? '');
      setExerciseIds([...initialPlan.exerciseIds]);
      setExerciseConfigs({ ...(initialPlan.exerciseConfigs ?? {}) });
    } else {
      setName('');
      setSubtitle('');
      setSplitType('Ganzkörper');
      setWeeklyFrequency(3);
      setDefaultSetsPerExercise(3);
      setDefaultRestSeconds(90);
      setProgressionStepKg(2.5);
      setNotes('');
      setExerciseIds([]);
      setExerciseConfigs({});
    }
  }, [initialPlan, isOpen]);

  const reorder = usePointerReorder({
    ids: exerciseIds,
    getLabel: (id) => allExercises.find((e) => e.id === id)?.name ?? 'Übung',
    onReorder: setExerciseIds
  });

  if (!isOpen) return null;

  const buildPlanDraft = (): WorkoutPlan => {
    const cleanName = name.trim() || `${splitType} Plan`;
    const badge =
      weeklyFrequency > 0 && splitType === 'Ganzkörper'
        ? `${weeklyFrequency}× / Woche`
        : splitType;
    return {
      id: initialPlan?.id ?? `plan_user_${Date.now()}`,
      name: cleanName,
      subtitle:
        subtitle.trim() ||
        `${splitType} • ${weeklyFrequency}×/Woche • +${progressionStepKg} kg Progression`,
      badge,
      exerciseIds,
      createdBy: initialPlan?.createdBy ?? 'user',
      splitType,
      weeklyFrequency,
      defaultSetsPerExercise,
      defaultRestSeconds,
      progressionStepKg,
      notes: notes.trim() || undefined,
      exerciseConfigs
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(buildPlanDraft());
  };

  const updateExConfig = (
    exId: string,
    patch: Partial<Omit<PlanExerciseConfig, 'exerciseId'>>
  ) => {
    setExerciseConfigs((prev) => ({
      ...prev,
      [exId]: {
        ...(prev[exId] ?? {}),
        ...patch
      }
    }));
  };

  const planExercises = exerciseIds
    .map((id) => allExercises.find((e) => e.id === id))
    .filter((e): e is Exercise => Boolean(e));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated kora-sheet rounded-3xl p-5 w-full max-w-md space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[17px] font-bold tracking-tight">
              {initialPlan ? 'Trainingsplan konfigurieren' : 'Neuer Trainingsplan'}
            </h3>
            <p className="text-xs kora-muted">
              Übergreifende Vorgaben für alle Workouts dieses Plans
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Plan-Editor schließen"
            className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
          <div className="space-y-2.5">
            <div>
              <label className="block text-xs kora-muted font-medium mb-1">Plan-Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Oberkörper Kraft-Fokus"
                className="w-full liquid-pill rounded-2xl px-3.5 min-h-[46px] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs kora-muted font-medium mb-1">
                Kurzbeschreibung / Fokus
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="z. B. Fokus Rücken & Brust, RIR 1-2"
                className="w-full liquid-pill rounded-2xl px-3.5 min-h-[44px] focus:outline-none"
              />
            </div>
          </div>

          {/* Split Type */}
          <div className="space-y-1.5">
            <label className="block text-xs kora-muted font-medium">Split-Typ</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {SPLIT_TYPES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSplitType(st)}
                  className={`kora-chip ${
                    splitType === st ? 'is-active' : ''
                  } min-h-[40px] px-3 rounded-full text-xs cursor-pointer active:scale-95 transition`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Weekly Frequency & Default Sets */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs kora-muted font-medium">Frequenz / Woche</label>
              <div className="flex items-center gap-1 flex-wrap">
                {FREQUENCIES.map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setWeeklyFrequency(freq)}
                    className={`kora-chip ${
                      weeklyFrequency === freq ? 'is-active' : ''
                    } min-w-[38px] min-h-[40px] px-2.5 rounded-full text-xs tabular-nums cursor-pointer`}
                  >
                    {freq}×
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs kora-muted font-medium">Standard-Sätze</label>
              <div className="flex items-center gap-1">
                {[2, 3, 4, 5].map((sets) => (
                  <button
                    key={sets}
                    type="button"
                    onClick={() => setDefaultSetsPerExercise(sets)}
                    className={`kora-chip ${
                      defaultSetsPerExercise === sets ? 'is-active' : ''
                    } flex-1 min-h-[40px] rounded-full text-xs tabular-nums cursor-pointer`}
                  >
                    {sets}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Default Rest & Progression Step */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs kora-muted font-medium">Standard-Pause</label>
              <div className="flex items-center gap-1">
                {REST_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDefaultRestSeconds(sec)}
                    className={`kora-chip ${
                      defaultRestSeconds === sec ? 'is-active' : ''
                    } flex-1 min-h-[40px] rounded-full text-xs tabular-nums cursor-pointer`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs kora-muted font-medium">Progressions-Schritt</label>
              <div className="flex items-center gap-1">
                {STEP_PRESETS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setProgressionStepKg(step)}
                    className={`kora-chip ${
                      progressionStepKg === step ? 'is-active' : ''
                    } flex-1 min-h-[40px] rounded-full text-xs tabular-nums cursor-pointer`}
                  >
                    +{step}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Multi-workout cycle notes */}
          <div className="space-y-1.5">
            <label className="block text-xs kora-muted font-medium">
              Zyklus- &amp; Progressionsregel (über mehrere Trainings)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="z. B. Bei 3×10 sauberem Gewicht nächstes Mal +2,5 kg steigern"
              className="w-full liquid-pill rounded-2xl p-3 text-[13px] focus:outline-none"
            />
          </div>

          {/* Ordered Exercises + per-exercise target overrides */}
          <div className="space-y-2 pt-1 border-t kora-hairline-divider">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                Übungen im Plan ({planExercises.length})
              </span>
              <button
                type="button"
                onClick={() => onOpenCatalogForPlan(buildPlanDraft())}
                className="kora-chip is-active min-h-[40px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Übung hinzufügen</span>
              </button>
            </div>

            <div className="sr-only" aria-live="polite">
              {reorder.announcement}
            </div>

            {planExercises.length === 0 ? (
              <p className="liquid-pill rounded-2xl p-4 text-center text-xs kora-muted">
                Noch keine Übungen in diesem Plan. Füge Übungen aus dem Katalog hinzu.
              </p>
            ) : (
              <div ref={reorder.registerListRef} className="kora-drag-list space-y-2">
                {planExercises.map((ex) => {
                  const cfg = exerciseConfigs[ex.id] ?? {};
                  const targetSets = cfg.targetSets ?? defaultSetsPerExercise;
                  const targetReps = cfg.targetReps ?? ex.sets[0]?.reps ?? 10;
                  const restSec = cfg.restSeconds ?? defaultRestSeconds;
                  const isDragging = reorder.draggingId === ex.id;

                  return (
                    <div
                      key={ex.id}
                      ref={reorder.registerItemRef(ex.id)}
                      data-dragging={isDragging ? 'true' : undefined}
                      className="kora-drag-item liquid-pill rounded-2xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            {...reorder.getHandleProps(ex.id)}
                            className="kora-drag-handle w-9 h-9 rounded-full flex items-center justify-center kora-muted shrink-0"
                          >
                            <GripVertical className="w-4 h-4" />
                          </button>
                          <div className="min-w-0">
                            <p className="font-semibold text-[13px] truncate">{ex.name}</p>
                            <p className="text-[11px] kora-muted">{ex.category}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExerciseIds((prev) => prev.filter((id) => id !== ex.id))
                          }
                          aria-label={`${ex.name} aus Plan entfernen`}
                          className="w-9 h-9 rounded-full flex items-center justify-center kora-muted hover:text-accent cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div className="liquid-pill rounded-xl px-2 py-1.5 flex items-center justify-between">
                          <span className="kora-muted">Sätze</span>
                          <div className="flex items-center gap-1 tabular-nums font-semibold">
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { targetSets: Math.max(1, targetSets - 1) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Ziel-Sätze verringern"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span>{targetSets}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { targetSets: Math.min(8, targetSets + 1) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Ziel-Sätze erhöhen"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="liquid-pill rounded-xl px-2 py-1.5 flex items-center justify-between">
                          <span className="kora-muted">Wdh</span>
                          <div className="flex items-center gap-1 tabular-nums font-semibold">
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { targetReps: Math.max(1, targetReps - 1) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Ziel-Wdh verringern"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span>{targetReps}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { targetReps: Math.min(30, targetReps + 1) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Ziel-Wdh erhöhen"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="liquid-pill rounded-xl px-2 py-1.5 flex items-center justify-between">
                          <span className="kora-muted">Pause</span>
                          <div className="flex items-center gap-1 tabular-nums font-semibold">
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { restSeconds: Math.max(30, restSec - 15) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Pause verringern"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span>{restSec}s</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateExConfig(ex.id, { restSeconds: Math.min(240, restSec + 15) })
                              }
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-accent cursor-pointer"
                              aria-label="Pause erhöhen"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 liquid-pill min-h-[48px] rounded-full font-semibold cursor-pointer active:scale-95 transition"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="flex-1 btn-accent min-h-[48px] rounded-full font-semibold cursor-pointer active:scale-95 transition"
            >
              Plan speichern
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
