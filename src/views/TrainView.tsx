import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp
} from 'lucide-react';
import { ActiveWorkoutState, Exercise } from '../types/kora';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { PageHeader } from '../components/ui';

interface TrainViewProps {
  exercises: Exercise[];
  activeWorkout: ActiveWorkoutState;
  recoveredBannerVisible: boolean;
  finishReminderDue: boolean;
  currentMotivation: string;
  onStartEmptySession: () => void;
  onStartWorkout: () => void;
  onFinishWorkout: () => void;
  onSnoozeFinishReminder: () => void;
  onDiscardAndResetSession: () => void;
  onFocusExercise: (exerciseId: string) => void;
  onUpdateSet: (exerciseId: string, setId: string, field: 'weight' | 'reps', value: number) => void;
  onToggleSetDone: (exerciseId: string, setId: string) => void;
  onAddSet: (exerciseId: string) => void;
  onDeleteSet: (exerciseId: string, setId: string) => void;
  onUpdatePinNote: (exerciseId: string, gym: string, note: string) => void;
  onRemoveExerciseFromSession: (exerciseId: string) => void;
  onReorderSessionExercises: (nextIds: string[]) => void;
  onOpenAddExercise: () => void;
  onOpenExerciseHistory: (exerciseId: string) => void;
  onStartRestTimer: (seconds: number) => void;
}

const isExerciseAllDone = (ex: Exercise): boolean =>
  ex.sets.length > 0 && ex.sets.every((s) => s.done);

export const TrainView: React.FC<TrainViewProps> = ({
  exercises,
  activeWorkout,
  recoveredBannerVisible,
  finishReminderDue,
  currentMotivation,
  onStartEmptySession,
  onStartWorkout,
  onFinishWorkout,
  onSnoozeFinishReminder,
  onDiscardAndResetSession,
  onFocusExercise,
  onUpdateSet,
  onToggleSetDone,
  onAddSet,
  onDeleteSet,
  onUpdatePinNote,
  onRemoveExerciseFromSession,
  onReorderSessionExercises,
  onOpenAddExercise,
  onOpenExerciseHistory,
  onStartRestTimer
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const prevAllDoneRef = useRef<Record<string, boolean>>({});

  const rawSessionIds = Array.isArray(activeWorkout.sessionExerciseIds)
    ? activeWorkout.sessionExerciseIds
    : [];

  const sessionExercises = rawSessionIds
    .map((id) => exercises.find((e) => e.id === id))
    .filter((e): e is Exercise => Boolean(e));

  const completedSetsCount = sessionExercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.done).length,
    0
  );
  const totalSetsCount = sessionExercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const sessionProgressPct =
    totalSetsCount > 0 ? Math.round((completedSetsCount / totalSetsCount) * 100) : 0;

  // Auto-collapse exercises when the last remaining set transitions to done
  useEffect(() => {
    const toCollapse: string[] = [];
    for (const ex of exercises) {
      const nowDone = isExerciseAllDone(ex);
      const wasDone = prevAllDoneRef.current[ex.id];
      if (wasDone === false && nowDone) {
        toCollapse.push(ex.id);
      }
      prevAllDoneRef.current[ex.id] = nowDone;
    }
    if (toCollapse.length > 0) {
      setExpandedIds((prev) => {
        const next = { ...prev };
        for (const id of toCollapse) {
          next[id] = false;
        }
        return next;
      });
    }
  }, [exercises]);

  // Seamless recovery scroll to last focused exercise
  useEffect(() => {
    const focusId = activeWorkout.focusedExerciseId;
    if (!focusId) return;
    const el = cardRefs.current[focusId];
    if (el) {
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [activeWorkout.focusedExerciseId]);

  const toggleExpanded = (exId: string) => {
    setExpandedIds((prev) => ({ ...prev, [exId]: !prev[exId] }));
  };

  const moveExercise = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= sessionExercises.length) return;
    const nextIds = sessionExercises.map((item) => item.id);
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(targetIndex, 0, moved);
    onReorderSessionExercises(nextIds);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        eyebrow={`${activeWorkout.gym} • ${completedSetsCount}/${totalSetsCount} Sätze`}
        title="Training"
        action={
          <div className="flex items-center gap-1.5">
            {sessionExercises.length > 0 && (
              <button
                type="button"
                onClick={onStartEmptySession}
                aria-label="Session leeren"
                title="Aktuelle Session leeren"
                className="liquid-pill min-h-[40px] px-3 py-1.5 rounded-full text-[12.5px] font-semibold kora-muted hover:text-[var(--kora-text)] flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Leeren</span>
              </button>
            )}
            {activeWorkout.isWorkoutActive ? (
              <button
                type="button"
                onClick={onFinishWorkout}
                className="btn-accent min-h-[40px] px-3 py-1.5 rounded-full font-semibold text-[12.5px] flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Abschließen</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartWorkout}
                className="btn-accent min-h-[40px] px-3.5 py-1.5 rounded-full font-semibold text-[12.5px] flex items-center gap-1 cursor-pointer active:scale-95 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Session starten</span>
              </button>
            )}
          </div>
        }
      />

      {recoveredBannerVisible && (
        <div className="liquid-pill rounded-2xl px-4 py-3 text-[13px] font-medium flex items-center justify-between">
          <span>Session aus dem Hintergrund wiederhergestellt</span>
          <Check className="w-4 h-4 text-accent" />
        </div>
      )}

      {/* 30/60-Min Finish Reminder Banner */}
      {finishReminderDue && (
        <div className="liquid-glass rounded-[24px] p-4 space-y-3 border border-accent/35">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold">Training noch abschließen?</p>
              <p className="text-xs kora-muted mt-0.5 leading-relaxed">
                Nach Abschluss werden alle erledigten Übungen zurückgesetzt, während deine Auswahl
                gespeichert bleibt.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onFinishWorkout}
              className="btn-accent min-h-[44px] px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Abschließen &amp; Reset</span>
            </button>
            <button
              type="button"
              onClick={onSnoozeFinishReminder}
              className="liquid-pill min-h-[44px] px-3.5 rounded-full text-xs font-semibold cursor-pointer active:scale-95 transition"
            >
              +30 Min
            </button>
            <button
              type="button"
              onClick={onDiscardAndResetSession}
              className="liquid-pill min-h-[44px] px-3.5 rounded-full text-xs font-medium kora-muted hover:text-accent flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Verwerfen</span>
            </button>
          </div>
        </div>
      )}

      {/* Prominent Big Add Button for Spontaneous Training */}
      <button
        type="button"
        onClick={onOpenAddExercise}
        className="w-full min-h-[50px] rounded-[22px] liquid-glass border border-accent/35 text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
      >
        <Plus className="w-4 h-4 text-accent" />
        <span>Übung hinzufügen</span>
      </button>

      {/* Live Motivation & Momentum Strip during active workout */}
      {activeWorkout.isWorkoutActive && currentMotivation && (
        <div className="liquid-pill rounded-2xl px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-accent flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Kora Momentum</span>
            </span>
            <span className="text-xs font-mono kora-muted tabular-nums">
              {sessionProgressPct}% ({completedSetsCount}/{totalSetsCount})
            </span>
          </div>
          <p className="text-[13px] leading-snug">{currentMotivation}</p>
          <div className="h-1.5 rounded-full kora-liquid-bar-track overflow-hidden">
            <div
              className="h-full rounded-full kora-liquid-bar-fill"
              style={{ width: `${Math.max(4, sessionProgressPct)}%` }}
            />
          </div>
        </div>
      )}

      {/* Exercise Cards */}
      <div className="space-y-2.5">
        {sessionExercises.map((ex, index) => {
          const isFocused = activeWorkout.focusedExerciseId === ex.id;
          const isExpanded = Boolean(expandedIds[ex.id]);
          const isCollapsed = !isExpanded;
          const doneCount = ex.sets.filter((s) => s.done).length;
          const allDone = isExerciseAllDone(ex);
          const isCompletedCollapsed = allDone && isCollapsed;
          const gymNote =
            ex.gymSettings[activeWorkout.gym] || Object.values(ex.gymSettings)[0] || '';

          return (
            <div
              key={ex.id}
              ref={(el) => {
                cardRefs.current[ex.id] = el;
              }}
              onClick={() => {
                if (isCollapsed) {
                  onFocusExercise(ex.id);
                  toggleExpanded(ex.id);
                }
              }}
              className={`liquid-glass rounded-[22px] transition-all ${
                isCompletedCollapsed
                  ? 'opacity-45 border-transparent py-2 px-3'
                  : isCollapsed
                    ? 'py-2.5 px-3 space-y-2'
                    : 'p-3 sm:p-3.5 space-y-2.5'
              } ${isCollapsed ? 'cursor-pointer' : ''} ${
                isFocused && !allDone ? 'kora-focus-ring' : ''
              }`}
            >
              {/* Header Row */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onFocusExercise(ex.id);
                  toggleExpanded(ex.id);
                }}
                className="flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={
                      isCompletedCollapsed
                        ? 'w-9 h-8 rounded-lg liquid-pill flex items-center justify-center shrink-0 p-1 opacity-40 grayscale'
                        : 'w-11 h-10 rounded-xl liquid-pill flex items-center justify-center shrink-0 p-1'
                    }
                  >
                    <ExerciseIllustration pattern={ex.pattern} className="w-full h-full" />
                  </div>

                  <div className="min-w-0">
                    <h3
                      className={
                        isCompletedCollapsed
                          ? 'text-[13.5px] font-semibold leading-tight tracking-tight line-through decoration-current/40 kora-muted'
                          : 'text-[14px] sm:text-[14.5px] font-semibold leading-tight tracking-tight'
                      }
                    >
                      {ex.name}
                    </h3>
                    {isCompletedCollapsed ? (
                      <p className="text-[11.5px] kora-muted mt-0.5 tabular-nums">
                        ✓ Erledigt • {doneCount}/{ex.sets.length} Sätze
                      </p>
                    ) : (
                      <>
                        <p className="text-[11.5px] kora-muted mt-0.5 tabular-nums">
                          {ex.category} • {doneCount}/{ex.sets.length} Sätze
                        </p>
                        {(ex.targetWeight !== undefined ||
                          (ex.topWeight !== undefined && ex.topWeight !== null)) && (
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            {ex.targetWeight !== undefined && (
                              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full liquid-pill tabular-nums whitespace-nowrap">
                                Ziel {ex.targetWeight} kg
                              </span>
                            )}
                            {ex.topWeight !== undefined && ex.topWeight !== null && (
                              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full kora-muted liquid-pill tabular-nums whitespace-nowrap">
                                Peak {ex.topWeight} kg
                              </span>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenExerciseHistory(ex.id);
                    }}
                    aria-label={`Verlauf & PRs für ${ex.name}`}
                    title="Verlauf & PRs"
                    className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center kora-muted hover:text-accent cursor-pointer active:scale-95 transition-transform"
                  >
                    <TrendingUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpanded(ex.id);
                    }}
                    aria-label={isCollapsed ? 'Sätze einblenden' : 'Sätze einklappen'}
                    className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Exercise progress bar ONLY once started (doneCount > 0) */}
              {isCollapsed && !allDone && doneCount > 0 && (
                <div className="h-[3px] w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        ex.sets.length > 0 ? Math.round((doneCount / ex.sets.length) * 100) : 0
                      }%`
                    }}
                  />
                </div>
              )}

              {!isCollapsed && (
                <>
                  {/* Optional Seat / Gym Note */}
                  <div className="rounded-2xl liquid-pill px-3.5 py-2 text-[13px]">
                    {editingNoteId === ex.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder={`Sitzeinstellung / Notiz für ${activeWorkout.gym}...`}
                          className="flex-1 bg-transparent focus:outline-none text-[13px] min-h-[42px]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdatePinNote(ex.id, activeWorkout.gym, noteDraft);
                            setEditingNoteId(null);
                          }}
                          className="btn-accent min-h-[42px] px-3.5 rounded-full font-semibold text-xs cursor-pointer"
                        >
                          Sichern
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate kora-muted flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {gymNote || `Optional: Sitz- & Gerätenotiz (${activeWorkout.gym})`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(ex.id);
                            setNoteDraft(ex.gymSettings[activeWorkout.gym] || '');
                          }}
                          className="font-semibold flex items-center gap-1 shrink-0 cursor-pointer hover:text-accent transition min-h-[42px] px-2"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Notiz</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Ergonomic Set Rows */}
                  <div className="rounded-2xl overflow-hidden divide-y kora-hairline-divider liquid-pill">
                    {ex.sets.map((st, idx) => (
                      <div
                        key={st.id}
                        className={`px-2 min-[390px]:px-2.5 py-2.5 flex items-center justify-between gap-1 transition ${
                          st.done ? 'opacity-50 bg-black/[0.05] dark:bg-white/[0.03]' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center w-5 shrink-0 gap-1">
                          <span className="text-[13px] font-semibold kora-muted tabular-nums">
                            {idx + 1}
                          </span>
                          {ex.sets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteSet(ex.id, st.id)}
                              aria-label="Satz löschen"
                              className="kora-muted opacity-45 hover:opacity-100 hover:text-accent cursor-pointer p-0.5"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Weight Stepper */}
                        <div className="flex items-center gap-0.5 justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSet(ex.id, st.id, 'weight', Math.max(0, st.weight - 2.5))
                            }
                            aria-label="Gewicht verringern"
                            className="liquid-pill w-9 h-[42px] min-[400px]:w-10 min-[400px]:h-11 rounded-full flex items-center justify-center active:scale-90 cursor-pointer transition-transform shrink-0"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <div className="flex flex-col items-center w-10 min-[400px]:w-11">
                            <input
                              type="number"
                              step="0.5"
                              value={st.weight}
                              onChange={(e) =>
                                onUpdateSet(ex.id, st.id, 'weight', Number(e.target.value) || 0)
                              }
                              className="w-10 min-[400px]:w-11 text-center bg-transparent font-mono text-[14.5px] font-bold tabular-nums focus:outline-none leading-tight [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <span className="text-[10px] kora-muted leading-none">kg</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onUpdateSet(ex.id, st.id, 'weight', st.weight + 2.5)}
                            aria-label="Gewicht erhöhen"
                            className="liquid-pill w-9 h-[42px] min-[400px]:w-10 min-[400px]:h-11 rounded-full flex items-center justify-center active:scale-90 cursor-pointer transition-transform shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Reps Stepper */}
                        <div className="flex items-center gap-0.5 justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSet(ex.id, st.id, 'reps', Math.max(1, st.reps - 1))
                            }
                            aria-label="Wiederholungen verringern"
                            className="liquid-pill w-9 h-[42px] min-[400px]:w-10 min-[400px]:h-11 rounded-full flex items-center justify-center active:scale-90 cursor-pointer transition-transform shrink-0"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <div className="flex flex-col items-center w-7 min-[400px]:w-8">
                            <input
                              type="number"
                              value={st.reps}
                              onChange={(e) =>
                                onUpdateSet(ex.id, st.id, 'reps', Number(e.target.value) || 0)
                              }
                              className="w-7 min-[400px]:w-8 text-center bg-transparent font-mono text-[14.5px] font-bold tabular-nums focus:outline-none leading-tight [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <span className="text-[10px] kora-muted leading-none">Wdh</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onUpdateSet(ex.id, st.id, 'reps', st.reps + 1)}
                            aria-label="Wiederholungen erhöhen"
                            className="liquid-pill w-9 h-[42px] min-[400px]:w-10 min-[400px]:h-11 rounded-full flex items-center justify-center active:scale-90 cursor-pointer transition-transform shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Complete Set Check Button */}
                        <button
                          type="button"
                          onClick={() => onToggleSetDone(ex.id, st.id)}
                          aria-label={st.done ? 'Satz als offen markieren' : 'Satz abschließen'}
                          className={`w-[42px] h-[42px] min-[400px]:w-11 min-[400px]:h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 active:scale-90 ${
                            st.done ? 'btn-accent' : 'liquid-pill kora-muted'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Card Footer Actions: Add Set, Rest Timer + Minimalist Up/Down & Remove */}
                  <div className="flex items-center justify-between pt-0.5 text-[12.5px] gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddSet(ex.id)}
                        className="min-h-[38px] px-3 py-1.5 liquid-pill rounded-full font-semibold flex items-center gap-1 cursor-pointer hover:text-accent active:scale-95 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Satz</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartRestTimer(ex.defaultRestSeconds)}
                        className="min-h-[38px] px-3 py-1.5 liquid-pill rounded-full kora-muted flex items-center gap-1 cursor-pointer tabular-nums active:scale-95 transition"
                      >
                        <Timer className="w-3.5 h-3.5" />
                        <span>{ex.defaultRestSeconds}s</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {sessionExercises.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveExercise(index, -1)}
                            aria-label={`${ex.name} nach oben verschieben`}
                            title="Nach oben"
                            className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center kora-muted hover:text-[var(--kora-text)] cursor-pointer active:scale-95 transition-transform disabled:opacity-30 disabled:cursor-default"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={index === sessionExercises.length - 1}
                            onClick={() => moveExercise(index, 1)}
                            aria-label={`${ex.name} nach unten verschieben`}
                            title="Nach unten"
                            className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center kora-muted hover:text-[var(--kora-text)] cursor-pointer active:scale-95 transition-transform disabled:opacity-30 disabled:cursor-default"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveExerciseFromSession(ex.id)}
                        aria-label="Aus Session entfernen"
                        title="Aus aktueller Session entfernen"
                        className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center kora-muted hover:text-accent cursor-pointer active:scale-95 transition-transform"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}

        {sessionExercises.length === 0 && (
          <div className="liquid-glass rounded-[24px] p-6 text-center space-y-3.5">
            <div className="space-y-1">
              <p className="text-[15px] font-semibold">Noch keine Übungen ausgewählt</p>
              <p className="text-[13px] kora-muted leading-relaxed">
                Wähle spontan die Geräte oder Übungen aus, die gerade frei sind.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddExercise}
              className="btn-accent min-h-[46px] px-5 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Erste Übung wählen</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
