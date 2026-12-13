import { ActiveWorkoutState, Exercise, KoraSnapshot } from '../types/kora';

/** Moves `draggedId` to `targetIndex` cleanly without mutating the input array. */
export function reorderListById(
  ids: string[],
  draggedId: string,
  targetIndex: number
): string[] {
  const currentIndex = ids.indexOf(draggedId);
  if (currentIndex === -1 || ids.length <= 1) return ids;
  const clampedTarget = Math.max(0, Math.min(ids.length - 1, targetIndex));
  if (clampedTarget === currentIndex) return ids;

  const next = [...ids];
  const [moved] = next.splice(currentIndex, 1);
  next.splice(clampedTarget, 0, moved);
  return next;
}

/**
 * Reconciles a reordered active session order back onto the underlying plan order:
 * - Any exercises that remained in the session keep their exact new drag-and-drop relative order.
 * - Any exercises that were temporarily deleted/skipped during the session are restored
 *   so everything is visible again for the next workout while preserving the user's new order.
 */
export function mergeReorderedOrderPreservingRemoved(
  originalPlanOrder: string[],
  currentSessionOrder: string[]
): string[] {
  const originalSet = new Set(originalPlanOrder);
  const survivingReordered: string[] = [];
  const seen = new Set<string>();

  for (const id of currentSessionOrder) {
    if (originalSet.has(id) && !seen.has(id)) {
      survivingReordered.push(id);
      seen.add(id);
    }
  }

  const result = [...survivingReordered];
  originalPlanOrder.forEach((id, origIndex) => {
    if (!seen.has(id)) {
      const insertAt = Math.max(0, Math.min(origIndex, result.length));
      result.splice(insertAt, 0, id);
      seen.add(id);
    }
  });

  return result;
}

export function getEffectiveSessionExerciseIds(snapshot: KoraSnapshot): string[] {
  const validIds = new Set(snapshot.exercises.map((e) => e.id));
  if (Array.isArray(snapshot.activeWorkout.sessionExerciseIds)) {
    return snapshot.activeWorkout.sessionExerciseIds.filter((id) => validIds.has(id));
  }
  const activePlan = snapshot.activeWorkout.activePlanId
    ? snapshot.plans.find((p) => p.id === snapshot.activeWorkout.activePlanId)
    : undefined;
  return (activePlan?.exerciseIds ?? []).filter((id) => validIds.has(id));
}

export function resetSessionAfterWorkout(snapshot: KoraSnapshot): void {
  snapshot.exercises.forEach((ex) => {
    ex.sets.forEach((s) => {
      s.done = false;
      delete s.completedAt;
    });
  });

  const currentSessionIds = getEffectiveSessionExerciseIds(snapshot);
  const activePlan = snapshot.activeWorkout.activePlanId
    ? snapshot.plans.find((p) => p.id === snapshot.activeWorkout.activePlanId)
    : undefined;

  if (activePlan) {
    const mergedOrder = mergeReorderedOrderPreservingRemoved(
      activePlan.exerciseIds,
      currentSessionIds
    );
    activePlan.exerciseIds = mergedOrder;
    snapshot.activeWorkout.sessionExerciseIds = [...mergedOrder];
    snapshot.activeWorkout.sessionName = activePlan.name;
  } else {
    const removed = snapshot.activeWorkout.removedInSessionIds ?? [];
    const mergedFree = [...currentSessionIds];
    for (const id of removed) {
      if (!mergedFree.includes(id)) {
        mergedFree.push(id);
      }
    }
    snapshot.activeWorkout.sessionExerciseIds = mergedFree;
  }

  snapshot.activeWorkout.removedInSessionIds = [];
  snapshot.activeWorkout.isWorkoutActive = false;
  snapshot.activeWorkout.startedAt = null;
  snapshot.activeWorkout.lastActivityAt = null;
  snapshot.activeWorkout.finishReminderNotifiedAt = null;
  snapshot.activeWorkout.focusedExerciseId = null;
  snapshot.activeWorkout.restTimerTargetEndTime = null;
  snapshot.activeWorkout.restTimerPausedRemaining = null;
}

export function importPlanIntoSession(
  snapshot: KoraSnapshot,
  planId: string,
  mode: 'replace' | 'append' = 'replace'
): void {
  const plan = snapshot.plans.find((p) => p.id === planId);
  if (!plan) return;

  const validIds = new Set(snapshot.exercises.map((e) => e.id));
  const cleanPlanIds = plan.exerciseIds.filter((id) => validIds.has(id));

  // Apply multi-workout plan defaults & per-exercise configurations cleanly
  for (const exId of cleanPlanIds) {
    const ex = snapshot.exercises.find((e) => e.id === exId);
    if (!ex) continue;
    const cfg = plan.exerciseConfigs?.[exId];
    const targetRest = cfg?.restSeconds ?? plan.defaultRestSeconds;
    if (typeof targetRest === 'number' && targetRest >= 15) {
      ex.defaultRestSeconds = targetRest;
    }
    const targetSets = cfg?.targetSets ?? plan.defaultSetsPerExercise;
    if (typeof targetSets === 'number' && targetSets >= 1) {
      while (ex.sets.length < targetSets) {
        const last = ex.sets[ex.sets.length - 1];
        ex.sets.push({
          id: `set_${ex.id}_${Date.now()}_${ex.sets.length + 1}`,
          weight: last?.weight ?? 40,
          reps: cfg?.targetReps ?? last?.reps ?? 10,
          done: false
        });
      }
      while (ex.sets.length > targetSets && !ex.sets[ex.sets.length - 1].done) {
        ex.sets.pop();
      }
    }
    if (typeof cfg?.targetReps === 'number' && cfg.targetReps >= 1) {
      ex.sets.forEach((s) => {
        if (!s.done) {
          s.reps = cfg.targetReps!;
        }
      });
    }
  }

  if (mode === 'replace') {
    snapshot.activeWorkout.activePlanId = plan.id;
    snapshot.activeWorkout.sessionName = plan.name;
    snapshot.activeWorkout.sessionExerciseIds = [...cleanPlanIds];
    snapshot.activeWorkout.removedInSessionIds = [];
  } else {
    const current = getEffectiveSessionExerciseIds(snapshot);
    const merged = [...current];
    for (const id of cleanPlanIds) {
      if (!merged.includes(id)) {
        merged.push(id);
      }
    }
    snapshot.activeWorkout.sessionExerciseIds = merged;
    snapshot.activeWorkout.removedInSessionIds = (
      snapshot.activeWorkout.removedInSessionIds ?? []
    ).filter((id) => !cleanPlanIds.includes(id));
    if (!snapshot.activeWorkout.sessionName) {
      snapshot.activeWorkout.sessionName = plan.name;
    }
  }
}

export function extendRestTimerBySeconds(
  snapshot: KoraSnapshot,
  deltaSeconds: number = 30,
  now: number = Date.now()
): { targetEndTime: number; totalSeconds: number; exerciseName?: string } {
  const aw = snapshot.activeWorkout;
  const safeDelta = Math.max(5, Math.round(deltaSeconds));
  let targetEndTime: number;

  if (aw.restTimerTargetEndTime !== null && aw.restTimerTargetEndTime > now) {
    targetEndTime = aw.restTimerTargetEndTime + safeDelta * 1000;
  } else {
    targetEndTime = now + safeDelta * 1000;
  }

  const remainingSec = Math.max(safeDelta, Math.ceil((targetEndTime - now) / 1000));
  const totalSeconds = Math.max(aw.restTimerTotalSeconds || 90, remainingSec);

  aw.restTimerTargetEndTime = targetEndTime;
  aw.restTimerTotalSeconds = totalSeconds;
  aw.restTimerPausedRemaining = null;
  aw.lastActivityAt = now;
  aw.lastUpdatedAt = now;

  const focusedEx = snapshot.exercises.find((e) => e.id === aw.focusedExerciseId);
  return {
    targetEndTime,
    totalSeconds,
    exerciseName: focusedEx?.name
  };
}

export function advanceNextSetOrExercise(
  snapshot: KoraSnapshot,
  now: number = Date.now()
): {
  completedSet: boolean;
  exerciseName: string;
  nextExerciseName: string | null;
  completedSetsInExercise: number;
  totalSetsInExercise: number;
  exerciseCompleted: boolean;
  nextSetProgress: string;
  nextActionLabel: string;
  restSeconds: number;
  allExercisesDone: boolean;
  isNewPR: boolean;
  weight: number;
} {
  const aw = snapshot.activeWorkout;
  const sessionIds = getEffectiveSessionExerciseIds(snapshot);
  const sessionExercises = sessionIds
    .map((id) => snapshot.exercises.find((e) => e.id === id))
    .filter((e): e is Exercise => Boolean(e));

  const hasOpenSet = (ex: Exercise) => ex.sets.some((s) => !s.done);

  let targetEx = aw.focusedExerciseId
    ? sessionExercises.find((e) => e.id === aw.focusedExerciseId && hasOpenSet(e))
    : undefined;
  if (!targetEx) {
    targetEx = sessionExercises.find(hasOpenSet);
  }

  if (!targetEx) {
    aw.restTimerTargetEndTime = null;
    aw.restTimerPausedRemaining = null;
    return {
      completedSet: false,
      exerciseName: '',
      nextExerciseName: null,
      completedSetsInExercise: 0,
      totalSetsInExercise: 0,
      exerciseCompleted: false,
      nextSetProgress: '',
      nextActionLabel: '→ Nächster Satz',
      restSeconds: snapshot.settings.defaultRestSeconds || 90,
      allExercisesDone: true,
      isNewPR: false,
      weight: 0
    };
  }

  // Check off ONLY the single next open set of the currently focused exercise
  const targetSet = targetEx.sets.find((s) => !s.done)!;
  targetSet.done = true;
  targetSet.completedAt = now;

  const completedSetsInExercise = targetEx.sets.filter((s) => s.done).length;
  const totalSetsInExercise = targetEx.sets.length;
  const exerciseCompleted = !hasOpenSet(targetEx);

  const isNewPR =
    targetSet.weight > 0 &&
    (targetEx.topWeight === null || targetSet.weight > targetEx.topWeight);

  aw.isWorkoutActive = true;
  aw.startedAt = aw.startedAt ?? now;
  aw.lastActivityAt = now;
  aw.lastUpdatedAt = now;

  let nextEx: Exercise | null = null;
  if (!exerciseCompleted) {
    // Stay on the exact same exercise while open sets remain
    nextEx = targetEx;
    aw.focusedExerciseId = targetEx.id;
  } else {
    const idx = sessionExercises.findIndex((e) => e.id === targetEx!.id);
    const orderedCandidates = [
      ...sessionExercises.slice(idx + 1),
      ...sessionExercises.slice(0, idx)
    ];
    nextEx = orderedCandidates.find(hasOpenSet) ?? null;
    aw.focusedExerciseId = nextEx ? nextEx.id : targetEx.id;
  }

  const allExercisesDone = nextEx === null;
  const restSeconds =
    nextEx?.defaultRestSeconds ??
    targetEx.defaultRestSeconds ??
    snapshot.settings.defaultRestSeconds ??
    90;

  if (!allExercisesDone) {
    aw.restTimerTargetEndTime = now + restSeconds * 1000;
    aw.restTimerTotalSeconds = restSeconds;
    aw.restTimerPausedRemaining = null;
  } else {
    aw.restTimerTargetEndTime = null;
    aw.restTimerPausedRemaining = null;
  }

  const nextDoneInTarget = nextEx ? nextEx.sets.filter((s) => s.done).length : 0;
  const nextTotalInTarget = nextEx ? nextEx.sets.length : 0;
  const nextSetProgress =
    nextEx && nextTotalInTarget > 0
      ? `Satz ${Math.min(nextDoneInTarget + 1, nextTotalInTarget)}/${nextTotalInTarget}`
      : '';
  const nextActionLabel = exerciseCompleted ? '→ Nächste Übung' : '→ Nächster Satz';

  return {
    completedSet: true,
    exerciseName: targetEx.name,
    nextExerciseName: nextEx?.name ?? null,
    completedSetsInExercise,
    totalSetsInExercise,
    exerciseCompleted,
    nextSetProgress,
    nextActionLabel,
    restSeconds,
    allExercisesDone,
    isNewPR,
    weight: targetSet.weight
  };
}

export function isWorkoutFinishReminderDue(
  activeWorkout: ActiveWorkoutState,
  reminderMinutes: 0 | 30 | 60,
  now: number = Date.now()
): boolean {
  if (!activeWorkout.isWorkoutActive || reminderMinutes <= 0) {
    return false;
  }
  const anchor = activeWorkout.lastActivityAt ?? activeWorkout.startedAt;
  if (!anchor) return false;
  if (activeWorkout.finishReminderNotifiedAt && activeWorkout.finishReminderNotifiedAt >= anchor) {
    return false;
  }
  return now - anchor >= reminderMinutes * 60_000;
}
