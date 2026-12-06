import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Monitor, Moon, Palette, Smartphone, Sun } from 'lucide-react';
import {
  AppSettings,
  AppTab,
  CoachMessage,
  CronSchedule,
  Exercise,
  KoraSnapshot,
  SuggestedPlanPayload,
  WorkoutSessionRecord
} from './types/kora';
import {
  cloneSnapshot,
  fetchPersonalSeedIfPresent,
  loadInitialSnapshot,
  parseImportedSnapshot,
  persistSnapshot,
  requestPersistentStorage,
  switchSeedProfile,
  writeSyncAccent,
  writeSyncTheme
} from './services/storage';
import {
  copyTextToClipboard,
  exportBackupFile,
  formatRoadmapForClipboard
} from './services/backup';
import {
  adjustWallClockTimer,
  computeRemainingSeconds,
  startWallClockTimer
} from './services/timer';
import { syncHealthConnectTelemetry } from './services/healthConnect';
import { askKoraCoach } from './services/aiCoach';
import {
  cancelRestTimerNotification,
  cancelWorkoutFinishReminder,
  drainPendingNotificationActions,
  initNotificationChannels,
  NotificationActionEvent,
  requestNotificationPermission,
  scheduleRestTimerNotification,
  scheduleWorkoutFinishReminder,
  sendImmediateNotification,
  subscribeNotificationActions
} from './services/notifications';
import {
  advanceNextSetOrExercise,
  extendRestTimerBySeconds,
  getEffectiveSessionExerciseIds,
  importPlanIntoSession,
  isWorkoutFinishReminderDue,
  resetSessionAfterWorkout
} from './services/workoutSession';
import {
  computeEstimated1RM,
  computeGamificationStats,
  MotivationKind,
  pickNextMotivation
} from './services/gamification';
import { FloatingWorkoutPill, KoraDock, TopGlassHeader } from './components/FloatingChrome';
import { KoraLogo, writeSyncLogoVariant } from './components/KoraLogo';
import { AddExerciseModal, SettingsModal, TimerModal } from './components/Modals';
import { ExerciseHistoryModal } from './components/ExerciseHistoryModal';
import { ConfettiCelebration } from './components/ConfettiCelebration';
import {
  SessionCelebrationData,
  SessionCelebrationModal
} from './components/SessionCelebrationModal';
import { CoreDashboardView } from './views/CoreDashboardView';
import { TrainView } from './views/TrainView';
import { MindJournalView } from './views/MindJournalView';
import { CoachView } from './views/CoachView';
import { InsightsView } from './views/InsightsView';

export function App() {
  const [snapshot, setSnapshot] = useState<KoraSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('core');
  const [recoveredBannerVisible, setRecoveredBannerVisible] = useState(false);
  const [hasPersonalLocalSeed, setHasPersonalLocalSeed] = useState(false);

  const [timerModalOpen, setTimerModalOpen] = useState(false);
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyModalExerciseId, setHistoryModalExerciseId] = useState<string | null>(null);

  const [celebrationData, setCelebrationData] = useState<SessionCelebrationData | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [currentMotivation, setCurrentMotivation] = useState('');
  const [finishReminderDue, setFinishReminderDue] = useState(false);

  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(90);
  const [isSyncingHealth, setIsSyncingHealth] = useState(false);
  const [isSendingCoach, setIsSendingCoach] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [hasUnreadProactive, setHasUnreadProactive] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 820 && !Capacitor.isNativePlatform()
      : false
  );
  const [phonePreview, setPhonePreview] = useState(true);

  const appSurfaceRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerFinishedAlertedRef = useRef(false);
  const lastMotivationRef = useRef<string>('');
  const finishWorkoutActionRef = useRef<() => void>(() => {});
  const drainedOnBootRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const scrollToTopSmooth = useCallback(() => {
    appSurfaceRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options?: {
        actionLabel?: string;
        onAction?: () => void;
        durationMs?: number;
      }
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        message,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, options?.durationMs ?? 2800);
    },
    []
  );

  const nextMotivation = useCallback(
    (kind: MotivationKind, context?: { exerciseName?: string; weight?: number }) => {
      const msg = pickNextMotivation(kind, context, lastMotivationRef.current);
      lastMotivationRef.current = msg;
      setCurrentMotivation(msg);
      return msg;
    },
    []
  );

  const playCompletionBeep = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Ignore audio errors when autoplay is blocked
    }
  }, []);

  const scheduleFinishReminderForDraft = useCallback((snap: KoraSnapshot, anchorNow: number) => {
    const mins = snap.settings.workoutFinishReminderMinutes ?? 30;
    if (!snap.activeWorkout.isWorkoutActive || mins <= 0 || !snap.settings.notificationsEnabled) {
      void cancelWorkoutFinishReminder();
      return;
    }
    const label = snap.activeWorkout.sessionName || 'Training';
    void scheduleWorkoutFinishReminder(anchorNow + mins * 60_000, label, mins, true);
  }, []);

  // Apply theme class on document root
  useEffect(() => {
    if (!snapshot) return;
    const theme = snapshot.settings.theme;
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    writeSyncTheme(theme);
  }, [snapshot?.settings.theme]);

  // Apply custom accent color variable on document root
  useEffect(() => {
    if (!snapshot) return;
    writeSyncAccent(snapshot.settings.accentColor || '#fa2d48');
  }, [snapshot?.settings.accentColor]);

  // Sync active logo variant across root & KoraLogo subscribers
  useEffect(() => {
    if (!snapshot) return;
    writeSyncLogoVariant(snapshot.settings.logoVariant || 'orbit');
  }, [snapshot?.settings.logoVariant]);

  // Initialize Android notification channels & persistent storage once on mount
  useEffect(() => {
    void initNotificationChannels();
    void requestPersistentStorage();
  }, []);

  // Track responsive desktop viewport for optional Nothing Phone 2a preview frame
  useEffect(() => {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return;
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 820);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Initial load + 0-Click Instant Workout Recovery
  useEffect(() => {
    let mounted = true;
    async function boot() {
      const [{ snapshot: loaded, recoveredActiveWorkout }, personalCheck] = await Promise.all([
        loadInitialSnapshot(),
        fetchPersonalSeedIfPresent()
      ]);
      if (!mounted) return;
      setHasPersonalLocalSeed(Boolean(personalCheck));
      setSnapshot(loaded);

      if (recoveredActiveWorkout) {
        setActiveTab('train');
        setRecoveredBannerVisible(true);
        window.setTimeout(() => setRecoveredBannerVisible(false), 4000);
      }
    }
    void boot();
    return () => {
      mounted = false;
    };
  }, []);

  const commitSnapshot = useCallback((updater: (draft: KoraSnapshot) => void) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const next = cloneSnapshot(prev);
      updater(next);
      next.activeWorkout.lastUpdatedAt = Date.now();
      void persistSnapshot(next);
      return next;
    });
  }, []);

  const applyNotificationAction = useCallback(
    (evt: NotificationActionEvent) => {
      const actionTime = evt.timestamp || Date.now();

      if (evt.action === 'finish_workout') {
        setActiveTab('train');
        window.setTimeout(() => {
          finishWorkoutActionRef.current();
        }, 120);
        return;
      }

      if (evt.action === 'snooze_finish_30') {
        setSnapshot((prev) => {
          if (!prev) return prev;
          const next = cloneSnapshot(prev);
          next.activeWorkout.lastActivityAt = actionTime;
          next.activeWorkout.finishReminderNotifiedAt = null;
          next.activeWorkout.lastUpdatedAt = Date.now();
          void persistSnapshot(next);
          if (next.settings.notificationsEnabled) {
            void scheduleWorkoutFinishReminder(
              actionTime + 30 * 60_000,
              next.activeWorkout.sessionName || 'Training',
              30,
              true
            );
          }
          return next;
        });
        setFinishReminderDue(false);
        showToast('Erinnerung um 30 Min verschoben');
        return;
      }

      if (evt.action === 'extend_30') {
        timerFinishedAlertedRef.current = false;
        let notifPayload: { targetEndTime: number; exerciseName?: string; enabled: boolean } | null =
          null;

        setSnapshot((prev) => {
          if (!prev) return prev;
          const next = cloneSnapshot(prev);
          const ext = extendRestTimerBySeconds(next, evt.seconds ?? 30, actionTime);
          void persistSnapshot(next);
          notifPayload = {
            targetEndTime: ext.targetEndTime,
            exerciseName: ext.exerciseName,
            enabled: next.settings.notificationsEnabled
          };
          scheduleFinishReminderForDraft(next, actionTime);
          return next;
        });

        if (notifPayload) {
          const p = notifPayload as {
            targetEndTime: number;
            exerciseName?: string;
            enabled: boolean;
          };
          if (p.enabled && p.targetEndTime > Date.now()) {
            void scheduleRestTimerNotification(p.targetEndTime, p.exerciseName, true, {
              showOngoingControls: true
            });
          }
        }
        showToast('+30s Pause über Benachrichtigung verlängert');
        return;
      }

      if (evt.action === 'next_set') {
        timerFinishedAlertedRef.current = false;
        let nextSideEffect: {
          allExercisesDone: boolean;
          targetEndTime: number | null;
          exerciseName: string;
          nextExerciseName: string | null;
          restSeconds: number;
          isNewPR: boolean;
          weight: number;
          enabled: boolean;
        } | null = null;

        setSnapshot((prev) => {
          if (!prev) return prev;
          const next = cloneSnapshot(prev);
          const res = advanceNextSetOrExercise(next, actionTime);
          void persistSnapshot(next);
          if (res.completedSet) {
            nextSideEffect = {
              allExercisesDone: res.allExercisesDone,
              targetEndTime: next.activeWorkout.restTimerTargetEndTime,
              exerciseName: res.exerciseName,
              nextExerciseName: res.nextExerciseName,
              restSeconds: res.restSeconds,
              isNewPR: res.isNewPR,
              weight: res.weight,
              enabled: next.settings.notificationsEnabled
            };
            scheduleFinishReminderForDraft(next, actionTime);
          }
          return next;
        });

        if (nextSideEffect) {
          const se = nextSideEffect as {
            allExercisesDone: boolean;
            targetEndTime: number | null;
            exerciseName: string;
            nextExerciseName: string | null;
            restSeconds: number;
            isNewPR: boolean;
            weight: number;
            enabled: boolean;
          };
          if (se.allExercisesDone) {
            void cancelRestTimerNotification();
            nextMotivation('exercise_done');
            showToast('Letzter Satz erledigt — Session bereit zum Abschließen!');
          } else {
            if (se.isNewPR) {
              nextMotivation('new_pr', { exerciseName: se.exerciseName, weight: se.weight });
            } else {
              nextMotivation('set_done');
            }
            if (se.enabled && se.targetEndTime && se.targetEndTime > Date.now()) {
              void scheduleRestTimerNotification(
                se.targetEndTime,
                se.nextExerciseName ?? se.exerciseName,
                true,
                {
                  restSeconds: se.restSeconds,
                  nextActionLabel: '→ Nächster Satz',
                  showOngoingControls: true
                }
              );
            }
            showToast(`Satz abgehakt: ${se.exerciseName}`);
          }
        }
      }
    },
    [nextMotivation, scheduleFinishReminderForDraft, showToast]
  );

  // Subscribe to live background notification actions + drain queued actions
  useEffect(() => {
    const unsubscribe = subscribeNotificationActions(applyNotificationAction);

    const drain = () => {
      void drainPendingNotificationActions().then((actions) => {
        actions.forEach((act) => applyNotificationAction(act));
      });
    };

    const onVisOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        drain();
      }
    };

    if (snapshot && !drainedOnBootRef.current) {
      drainedOnBootRef.current = true;
      drain();
    }

    document.addEventListener('visibilitychange', onVisOrFocus);
    window.addEventListener('focus', onVisOrFocus);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisOrFocus);
      window.removeEventListener('focus', onVisOrFocus);
    };
  }, [snapshot !== null, applyNotificationAction]);

  // Wall-clock Rest Timer Loop + 30/60m Finish Reminder Check
  useEffect(() => {
    if (!snapshot) return;

    const syncClock = () => {
      const now = Date.now();
      const aw = snapshot.activeWorkout;
      const rem = computeRemainingSeconds(
        aw.restTimerTargetEndTime,
        aw.restTimerPausedRemaining,
        aw.restTimerTotalSeconds,
        now
      );
      setRemainingSeconds(rem);

      if (aw.restTimerTargetEndTime !== null && rem === 0 && !timerFinishedAlertedRef.current) {
        timerFinishedAlertedRef.current = true;
        playCompletionBeep();
        showToast('Pause beendet — nächster Satz!');
        if (
          !Capacitor.isNativePlatform() &&
          typeof document !== 'undefined' &&
          (document.visibilityState === 'hidden' || !document.hasFocus()) &&
          snapshot.settings.notificationsEnabled
        ) {
          const activeEx = snapshot.exercises.find(
            (e) => e.id === snapshot.activeWorkout.focusedExerciseId
          );
          void sendImmediateNotification(
            'Satzpause beendet 💪',
            activeEx?.name
              ? `Weiter geht's mit ${activeEx.name} — nächster Satz!`
              : 'Deine Pause ist um — bereit für den nächsten Satz!',
            'kora-rest-timer'
          );
        }
        commitSnapshot((draft) => {
          draft.activeWorkout.restTimerTargetEndTime = null;
          draft.activeWorkout.restTimerPausedRemaining = 0;
        });
      }

      const reminderMin = snapshot.settings.workoutFinishReminderMinutes ?? 30;
      const due = isWorkoutFinishReminderDue(aw, reminderMin, now);
      setFinishReminderDue(due);
      if (due && aw.finishReminderNotifiedAt === null) {
        commitSnapshot((draft) => {
          draft.activeWorkout.finishReminderNotifiedAt = now;
        });
        if (
          !Capacitor.isNativePlatform() &&
          typeof document !== 'undefined' &&
          (document.visibilityState === 'hidden' || !document.hasFocus()) &&
          snapshot.settings.notificationsEnabled
        ) {
          void sendImmediateNotification(
            'Training noch aktiv ⏱️',
            `${aw.sessionName || 'Dein Training'} läuft seit über ${reminderMin} Min — jetzt abschließen?`,
            'kora-finish-reminder'
          );
        }
      }
    };

    syncClock();
    const interval = window.setInterval(syncClock, 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [snapshot, playCompletionBeep, showToast, commitSnapshot]);

  const gamificationStats = useMemo(
    () =>
      snapshot
        ? computeGamificationStats(snapshot.history, snapshot.exercises)
        : {
            totalSessions: 0,
            weeklyStreak: 0,
            totalTonnes: 0,
            totalPRs: 0,
            level: 1,
            rankTitle: 'Core Starter',
            nextLevelProgressPct: 0
          },
    [snapshot]
  );

  if (!snapshot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--kora-bg)] text-[var(--kora-text)]">
        <div className="flex flex-col items-center gap-3">
          <KoraLogo className="w-12 h-12 animate-kora-breath" />
          <p className="text-xs font-semibold tracking-wide kora-muted">Kora Core wird geladen...</p>
        </div>
      </div>
    );
  }

  const latestHealth = snapshot.healthMetrics.slice(-1)[0];
  const latestJournal = snapshot.journal.slice(-1)[0];
  const latestCoachMsg = snapshot.coachMessages.slice(-1)[0];
  const isTimerRunning = snapshot.activeWorkout.restTimerTargetEndTime !== null;
  const focusedExercise = snapshot.exercises.find(
    (e) => e.id === snapshot.activeWorkout.focusedExerciseId
  );
  const effectiveSessionIds = getEffectiveSessionExerciseIds(snapshot);

  const handleStartRestTimer = (
    seconds: number,
    exerciseNameOverride?: string,
    nextActionLabel?: string
  ) => {
    timerFinishedAlertedRef.current = false;
    const started = startWallClockTimer(seconds);
    const now = Date.now();
    commitSnapshot((draft) => {
      draft.activeWorkout.restTimerTargetEndTime = started.restTimerTargetEndTime;
      draft.activeWorkout.restTimerTotalSeconds = started.restTimerTotalSeconds;
      draft.activeWorkout.restTimerPausedRemaining = null;
      draft.activeWorkout.lastActivityAt = now;
      draft.activeWorkout.finishReminderNotifiedAt = null;
    });
    if (snapshot.settings.notificationsEnabled) {
      const targetExerciseName = exerciseNameOverride ?? focusedExercise?.name;
      void requestNotificationPermission().then((granted) => {
        if (granted) {
          void scheduleRestTimerNotification(
            started.restTimerTargetEndTime,
            targetExerciseName,
            true,
            {
              restSeconds: seconds,
              nextActionLabel: nextActionLabel ?? '→ Nächster Satz',
              showOngoingControls: true
            }
          );
        }
      });
    }
  };

  const handleToggleTimer = () => {
    const aw = snapshot.activeWorkout;
    if (aw.restTimerTargetEndTime !== null) {
      const rem = computeRemainingSeconds(aw.restTimerTargetEndTime, null, aw.restTimerTotalSeconds);
      commitSnapshot((draft) => {
        draft.activeWorkout.restTimerTargetEndTime = null;
        draft.activeWorkout.restTimerPausedRemaining = rem;
      });
      void cancelRestTimerNotification();
    } else {
      const startFrom =
        aw.restTimerPausedRemaining && aw.restTimerPausedRemaining > 0
          ? aw.restTimerPausedRemaining
          : aw.restTimerTotalSeconds;
      handleStartRestTimer(startFrom);
    }
  };

  const handleAdjustTimer = (delta: number) => {
    const aw = snapshot.activeWorkout;
    timerFinishedAlertedRef.current = false;
    const nextTimer = adjustWallClockTimer(
      aw.restTimerTargetEndTime,
      aw.restTimerPausedRemaining,
      aw.restTimerTotalSeconds,
      delta
    );
    commitSnapshot((draft) => {
      draft.activeWorkout.restTimerTargetEndTime = nextTimer.restTimerTargetEndTime;
      draft.activeWorkout.restTimerTotalSeconds = nextTimer.restTimerTotalSeconds;
      draft.activeWorkout.restTimerPausedRemaining = nextTimer.restTimerPausedRemaining;
      draft.activeWorkout.lastActivityAt = Date.now();
    });
    if (nextTimer.restTimerTargetEndTime !== null && snapshot.settings.notificationsEnabled) {
      void scheduleRestTimerNotification(
        nextTimer.restTimerTargetEndTime,
        focusedExercise?.name,
        true,
        {
          restSeconds: nextTimer.restTimerTotalSeconds,
          showOngoingControls: true
        }
      );
    } else {
      void cancelRestTimerNotification();
    }
  };

  const handleResetTimer = () => {
    timerFinishedAlertedRef.current = false;
    commitSnapshot((draft) => {
      draft.activeWorkout.restTimerTargetEndTime = null;
      draft.activeWorkout.restTimerPausedRemaining = draft.activeWorkout.restTimerTotalSeconds;
    });
    void cancelRestTimerNotification();
  };

  const handleStartWorkout = (planId?: string) => {
    const now = Date.now();
    let updatedSnap: KoraSnapshot | null = null;
    commitSnapshot((draft) => {
      if (planId && planId !== draft.activeWorkout.activePlanId) {
        importPlanIntoSession(draft, planId, 'replace');
      }
      draft.activeWorkout.isWorkoutActive = true;
      draft.activeWorkout.startedAt = draft.activeWorkout.startedAt ?? now;
      draft.activeWorkout.lastActivityAt = now;
      draft.activeWorkout.finishReminderNotifiedAt = null;
      const sessionIds = getEffectiveSessionExerciseIds(draft);
      if (sessionIds.length > 0 && !draft.activeWorkout.focusedExerciseId) {
        draft.activeWorkout.focusedExerciseId = sessionIds[0];
      }
      updatedSnap = draft;
    });
    if (snapshot.settings.notificationsEnabled) {
      void requestNotificationPermission();
    }
    if (updatedSnap) {
      scheduleFinishReminderForDraft(updatedSnap, now);
    }
    nextMotivation('session_start');
    setActiveTab('train');
  };

  const handleFinishWorkout = () => {
    const sessionIdSet = new Set(effectiveSessionIds);
    const sessionExercises = effectiveSessionIds
      .map((id) => snapshot.exercises.find((e) => e.id === id))
      .filter((e): e is Exercise => Boolean(e))
      .filter((e) => sessionIdSet.has(e.id));

    const newPRs: Array<{ name: string; weight: number; previousPeak: number | null }> = [];
    const completedSummary = sessionExercises
      .map((ex) => {
        const doneSets = ex.sets.filter((s) => s.done);
        if (doneSets.length === 0) return null;
        const maxWeight = Math.max(...doneSets.map((s) => s.weight));
        const bestSet = doneSets.reduce(
          (best, s) => (s.weight >= best.weight ? s : best),
          doneSets[0]
        );
        const volumeKg = doneSets.reduce((acc, s) => acc + s.weight * s.reps, 0);
        const isNewPR = maxWeight > 0 && (ex.topWeight === null || maxWeight > ex.topWeight);
        if (isNewPR) {
          newPRs.push({
            name: ex.name,
            weight: maxWeight,
            previousPeak: ex.topWeight
          });
        }
        return {
          exerciseId: ex.id,
          name: ex.name,
          category: ex.category,
          sets: doneSets.length,
          maxWeight,
          volumeKg,
          bestSetReps: bestSet.reps,
          estimated1RM: computeEstimated1RM(bestSet.weight, bestSet.reps),
          isNewPR
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (completedSummary.length === 0) {
      commitSnapshot((draft) => {
        resetSessionAfterWorkout(draft);
      });
      void cancelRestTimerNotification();
      void cancelWorkoutFinishReminder();
      setFinishReminderDue(false);
      setCurrentMotivation('');
      showToast('Session beendet');
      return;
    }

    const now = Date.now();
    const startedAt = snapshot.activeWorkout.startedAt ?? now - 40 * 60_000;
    const totalVolumeKg = completedSummary.reduce((acc, s) => acc + s.volumeKg, 0);
    const totalSets = completedSummary.reduce((acc, s) => acc + s.sets, 0);
    const activePlan = snapshot.activeWorkout.activePlanId
      ? snapshot.plans.find((p) => p.id === snapshot.activeWorkout.activePlanId)
      : undefined;

    const record: WorkoutSessionRecord = {
      id: `sess_${now}`,
      startedAt,
      completedAt: now,
      dateLabel: new Date(now).toLocaleDateString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      gym: snapshot.activeWorkout.gym,
      planName: snapshot.activeWorkout.sessionName || activePlan?.name || 'Workout',
      durationMinutes: Math.max(1, Math.round((now - startedAt) / 60_000)),
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
      summary: completedSummary
    };

    commitSnapshot((draft) => {
      draft.history.push(record);
      draft.exercises.forEach((ex) => {
        const match = completedSummary.find((s) => s.exerciseId === ex.id);
        if (match && (ex.topWeight === null || match.maxWeight > ex.topWeight)) {
          ex.topWeight = match.maxWeight;
        }
      });
      resetSessionAfterWorkout(draft);
    });

    void cancelRestTimerNotification();
    void cancelWorkoutFinishReminder();
    setFinishReminderDue(false);
    setCurrentMotivation('');
    setShowConfetti(true);
    window.setTimeout(() => setShowConfetti(false), 3800);
    setCelebrationData({
      record,
      newPRs,
      headline: nextMotivation('session_complete')
    });
  };
  finishWorkoutActionRef.current = handleFinishWorkout;

  const handleSnoozeFinishReminder = () => {
    const now = Date.now();
    let updated: KoraSnapshot | null = null;
    commitSnapshot((draft) => {
      draft.activeWorkout.lastActivityAt = now;
      draft.activeWorkout.finishReminderNotifiedAt = null;
      updated = draft;
    });
    setFinishReminderDue(false);
    if (updated && (updated as KoraSnapshot).settings.notificationsEnabled) {
      void scheduleWorkoutFinishReminder(
        now + 30 * 60_000,
        (updated as KoraSnapshot).activeWorkout.sessionName || 'Training',
        30,
        true
      );
    }
    showToast('Abschluss-Erinnerung um 30 Min verschoben');
  };

  const handleDiscardAndResetSession = () => {
    commitSnapshot((draft) => {
      resetSessionAfterWorkout(draft);
    });
    void cancelRestTimerNotification();
    void cancelWorkoutFinishReminder();
    setFinishReminderDue(false);
    setCurrentMotivation('');
    showToast('Session zurückgesetzt (Reihenfolge behalten)');
  };

  const handleStartEmptySession = () => {
    commitSnapshot((draft) => {
      draft.activeWorkout.activePlanId = null;
      draft.activeWorkout.sessionName = 'Freie Session';
      draft.activeWorkout.sessionExerciseIds = [];
      draft.activeWorkout.removedInSessionIds = [];
      draft.activeWorkout.focusedExerciseId = null;
    });
    showToast('Session geleert');
  };

  const handleRemoveExerciseFromSession = (exId: string) => {
    const exName = snapshot.exercises.find((e) => e.id === exId)?.name ?? 'Übung';
    const prevIndex = effectiveSessionIds.indexOf(exId);
    commitSnapshot((draft) => {
      const current = getEffectiveSessionExerciseIds(draft);
      draft.activeWorkout.sessionExerciseIds = current.filter((id) => id !== exId);
      const removed = draft.activeWorkout.removedInSessionIds ?? [];
      if (!removed.includes(exId)) {
        draft.activeWorkout.removedInSessionIds = [...removed, exId];
      }
    });
    showToast(`${exName} entfernt`, {
      actionLabel: 'Rückgängig',
      durationMs: 4500,
      onAction: () => {
        commitSnapshot((draft) => {
          const current = getEffectiveSessionExerciseIds(draft);
          if (!current.includes(exId)) {
            const next = [...current];
            const insertAt = prevIndex >= 0 ? Math.min(prevIndex, next.length) : next.length;
            next.splice(insertAt, 0, exId);
            draft.activeWorkout.sessionExerciseIds = next;
          }
          draft.activeWorkout.removedInSessionIds = (
            draft.activeWorkout.removedInSessionIds ?? []
          ).filter((id) => id !== exId);
        });
      }
    });
  };

  const handleSyncHealth = async () => {
    setIsSyncingHealth(true);
    const res = await syncHealthConnectTelemetry(
      snapshot.healthMetrics,
      snapshot.journal,
      snapshot.history
    );
    commitSnapshot((draft) => {
      draft.healthMetrics = res.metrics;
    });
    setIsSyncingHealth(false);
    showToast(
      res.mode === 'native_bridge'
        ? `Health Connect synchronisiert (${res.latest.readinessScore}% Ready)`
        : `Health Telemetry aktualisiert (${res.latest.readinessScore}% Ready)`
    );
  };

  const handleSendCoachMessage = async (prompt: string, triggerSource?: string) => {
    if (!triggerSource) {
      const userMsg: CoachMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: prompt,
        createdAt: Date.now()
      };
      commitSnapshot((draft) => {
        draft.coachMessages.push(userMsg);
      });
    }

    setIsSendingCoach(true);
    const prevId = [...snapshot.coachMessages]
      .reverse()
      .find((m) => Boolean(m.interactionId))?.interactionId;

    const result = await askKoraCoach({
      prompt,
      apiKey: snapshot.settings.geminiApiKey,
      model: snapshot.settings.geminiModel,
      previousInteractionId: prevId,
      context: {
        userName: snapshot.settings.userName,
        currentGym: snapshot.activeWorkout.gym,
        exercises: snapshot.exercises,
        plans: snapshot.plans,
        history: snapshot.history,
        journal: snapshot.journal,
        healthMetrics: snapshot.healthMetrics
      },
      triggerSource
    });

    commitSnapshot((draft) => {
      draft.coachMessages.push(result.message);
    });
    setIsSendingCoach(false);
    return result.message;
  };

  const handleRunCronNow = async (cronId: string) => {
    const job = snapshot.cronSchedules.find((c) => c.id === cronId);
    if (!job) return;
    const msg = await handleSendCoachMessage(job.promptTemplate, `cron:${job.id}`);
    commitSnapshot((draft) => {
      draft.cronSchedules = draft.cronSchedules.map((c) =>
        c.id === cronId
          ? { ...c, lastRunAt: Date.now(), lastSummary: msg.content.slice(0, 90) }
          : c
      );
    });
    showToast(`Proaktiver Check-in "${job.name}" ausgeführt`);
  };

  const handleSaveJournal = async (entryInput: {
    mood: number;
    energy: number;
    stress: number;
    sleepQuality: number;
    tags: string[];
    note: string;
  }) => {
    const id = `j_${Date.now()}`;
    const dateKey = new Date().toISOString().slice(0, 10);
    commitSnapshot((draft) => {
      draft.journal.push({
        id,
        createdAt: Date.now(),
        dateKey,
        ...entryInput
      });
    });

    const reflectionPrompt = `Der Nutzer hat einen neuen Mental-Health-Tagebuch-Eintrag erstellt: Mood ${entryInput.mood}/10, Energie ${entryInput.energy}/10, Stress ${entryInput.stress}/10, Schlaf ${entryInput.sleepQuality}/10, Tags: ${entryInput.tags.join(', ')}. Notiz: "${entryInput.note}". Gib eine einfühlsame, 2-Satz-Reflexion für Körper & Geist.`;
    const reply = await askKoraCoach({
      prompt: reflectionPrompt,
      apiKey: snapshot.settings.geminiApiKey,
      model: snapshot.settings.geminiModel,
      context: {
        userName: snapshot.settings.userName,
        currentGym: snapshot.activeWorkout.gym,
        exercises: snapshot.exercises,
        plans: snapshot.plans,
        history: snapshot.history,
        journal: snapshot.journal,
        healthMetrics: snapshot.healthMetrics
      },
      triggerSource: 'journal:reflection'
    });

    commitSnapshot((draft) => {
      const target = draft.journal.find((j) => j.id === id);
      if (target) {
        target.aiReflection = reply.message.content;
      }
    });
  };

  const handleApplySuggestedPlan = (payload: SuggestedPlanPayload) => {
    const newId = `plan_ai_${Date.now()}`;
    commitSnapshot((draft) => {
      draft.plans.unshift({
        id: newId,
        name: payload.name,
        subtitle: payload.subtitle,
        badge: 'Kora KI',
        exerciseIds: payload.exerciseIds,
        createdBy: 'ai',
        splitType: 'Custom'
      });
      importPlanIntoSession(draft, newId, 'replace');
    });
    showToast(`Plan "${payload.name}" in Session geladen!`);
  };

  const handleExportBackup = async (mode: 'save' | 'share' = 'save') => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    try {
      const result = await exportBackupFile(snapshot, mode);
      showToast(result.message);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleAddRoadmapItem = (title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    commitSnapshot((draft) => {
      const list = Array.isArray(draft.roadmap) ? draft.roadmap : [];
      list.unshift({
        id: `rm_${Date.now()}`,
        title: trimmed,
        status: 'idea',
        createdAt: Date.now()
      });
      draft.roadmap = list;
    });
    showToast('Zur Roadmap hinzugefügt');
  };

  const handleCycleRoadmapStatus = (id: string) => {
    commitSnapshot((draft) => {
      const list = Array.isArray(draft.roadmap) ? draft.roadmap : [];
      draft.roadmap = list.map((item) => {
        if (item.id !== id) return item;
        const nextStatus =
          item.status === 'idea'
            ? 'planned'
            : item.status === 'planned'
              ? 'done'
              : 'idea';
        return { ...item, status: nextStatus };
      });
    });
  };

  const handleDeleteRoadmapItem = (id: string) => {
    commitSnapshot((draft) => {
      const list = Array.isArray(draft.roadmap) ? draft.roadmap : [];
      draft.roadmap = list.filter((item) => item.id !== id);
    });
    showToast('Eintrag entfernt');
  };

  const handleCopyRoadmap = async () => {
    const text = formatRoadmapForClipboard(snapshot.roadmap ?? []);
    const copied = await copyTextToClipboard(text);
    showToast(
      copied
        ? 'Roadmap in Zwischenablage kopiert'
        : 'Zwischenablage blockiert — Export über JSON-Backup möglich'
    );
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseImportedSnapshot(text);
      await persistSnapshot(parsed);
      setSnapshot(parsed);
      setSettingsOpen(false);
      showToast('Backup erfolgreich wiederhergestellt!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup ungültig');
    }
  };

  const handleSwitchSeed = async (source: 'personal' | 'demo') => {
    const next = await switchSeedProfile(source);
    setSnapshot(next);
    setSettingsOpen(false);
    showToast(source === 'personal' ? 'Silas Seed geladen' : 'Portfolio Demo geladen');
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    if (patch.notificationsEnabled === true) {
      void requestNotificationPermission().then((granted) => {
        if (!granted) {
          showToast('Bitte Benachrichtigungen im System erlauben');
        }
      });
    } else if (patch.notificationsEnabled === false) {
      void cancelRestTimerNotification();
      void cancelWorkoutFinishReminder();
    }

    let updated: KoraSnapshot | null = null;
    commitSnapshot((draft) => {
      draft.settings = { ...draft.settings, ...patch };
      updated = draft;
    });

    if (
      updated &&
      (patch.workoutFinishReminderMinutes !== undefined || patch.notificationsEnabled !== undefined)
    ) {
      scheduleFinishReminderForDraft(updated, Date.now());
    }
  };

  const handleTestNotification = async () => {
    const sent = await sendImmediateNotification(
      'Kora Core Test 💪',
      'Satzpausen- & Coach-Benachrichtigungen funktionieren auch außerhalb der App.',
      'kora-test'
    );
    showToast(
      sent
        ? 'Test-Benachrichtigung gesendet'
        : 'Bitte Benachrichtigungen im Browser/System erlauben'
    );
  };

  const handleToggleCron = (cronId: string) => {
    commitSnapshot((draft) => {
      draft.cronSchedules = draft.cronSchedules.map((c) =>
        c.id === cronId ? { ...c, enabled: !c.enabled } : c
      );
    });
  };

  const handleAddCron = (newCron: Omit<CronSchedule, 'id' | 'lastRunAt'>) => {
    commitSnapshot((draft) => {
      const item: CronSchedule = {
        ...newCron,
        id: `cron_${Date.now()}`,
        lastRunAt: null
      };
      draft.cronSchedules.push(item);
    });
    showToast(`Automatisierung "${newCron.name}" aktiviert`);
  };

  const showFloatingWorkoutPill = snapshot.activeWorkout.isWorkoutActive;
  const isCoachTab = activeTab === 'coach';

  const historyExercise = historyModalExerciseId
    ? snapshot.exercises.find((e) => e.id === historyModalExerciseId) ?? null
    : null;

  const showPhoneFrame = isDesktopViewport && phonePreview;

  const appSurface = (
    <div
      ref={appSurfaceRef}
      className={
        isCoachTab
          ? `${
              showPhoneFrame ? 'relative h-full w-full' : 'relative h-[100dvh]'
            } overflow-hidden flex flex-col ${
              showFloatingWorkoutPill
                ? 'pb-[calc(var(--safe-bottom,0px)+9.8rem)]'
                : 'pb-[calc(var(--safe-bottom,0px)+5.3rem)]'
            }`
          : showPhoneFrame
            ? 'relative h-full w-full overflow-y-auto overflow-x-clip no-scrollbar pb-44'
            : 'relative min-h-screen overflow-x-clip pb-44'
      }
    >
      {/* Ambient Mesh Background */}
      <div className="kora-ambient-canvas" aria-hidden="true" />

      {/* Confetti Overlay */}
      <ConfettiCelebration active={showConfetti} />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-50 liquid-glass-elevated rounded-full pl-4 pr-3 py-2 text-[13px] font-bold shadow-xl max-w-[92%] flex items-center gap-2.5 ${
            toast.onAction ? 'pointer-events-auto' : 'pointer-events-none pr-4 text-center'
          }`}
          style={{ top: 'calc(var(--safe-top, 0px) + 4.5rem)' }}
        >
          <span className="truncate">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                const action = toast.onAction;
                if (toastTimerRef.current !== null) {
                  window.clearTimeout(toastTimerRef.current);
                  toastTimerRef.current = null;
                }
                setToast(null);
                action?.();
              }}
              className="btn-accent min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer active:scale-95 transition"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Floating Top Glass Header */}
      <TopGlassHeader
        userName={snapshot.settings.userName}
        logoVariant={snapshot.settings.logoVariant || 'orbit'}
        readinessScore={latestHealth?.readinessScore ?? 85}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Content Container */}
      <main
        className={
          isCoachTab
            ? 'relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden mx-auto w-full max-w-xl px-4 pt-2 pb-1'
            : 'relative z-10 mx-auto w-full max-w-xl px-4 pt-3 overflow-x-clip'
        }
      >
        {activeTab === 'core' && (
          <CoreDashboardView
            userName={snapshot.settings.userName}
            activeWorkout={snapshot.activeWorkout}
            plans={snapshot.plans}
            latestHealth={latestHealth}
            latestCoachMessage={latestCoachMsg}
            latestJournal={latestJournal}
            history={snapshot.history}
            isSyncingHealth={isSyncingHealth}
            finishReminderDue={finishReminderDue}
            onSyncHealth={() => void handleSyncHealth()}
            onStartWorkout={handleStartWorkout}
            onResumeWorkout={() => {
              setActiveTab('train');
              scrollToTopSmooth();
            }}
            onNavigateTab={(tab) => {
              if (tab === 'coach') setHasUnreadProactive(false);
              setActiveTab(tab);
              scrollToTopSmooth();
            }}
            onRunProactiveCheckin={() => {
              const firstCron = snapshot.cronSchedules[0];
              if (firstCron) void handleRunCronNow(firstCron.id);
              setActiveTab('coach');
              scrollToTopSmooth();
            }}
          />
        )}

        {activeTab === 'train' && (
          <TrainView
            exercises={snapshot.exercises}
            activeWorkout={snapshot.activeWorkout}
            recoveredBannerVisible={recoveredBannerVisible}
            finishReminderDue={finishReminderDue}
            currentMotivation={currentMotivation}
            onStartEmptySession={handleStartEmptySession}
            onStartWorkout={() => handleStartWorkout()}
            onFinishWorkout={handleFinishWorkout}
            onSnoozeFinishReminder={handleSnoozeFinishReminder}
            onDiscardAndResetSession={handleDiscardAndResetSession}
            onFocusExercise={(exerciseId) =>
              commitSnapshot((draft) => {
                draft.activeWorkout.focusedExerciseId = exerciseId || null;
              })
            }
            onUpdateSet={(exId, setId, field, value) => {
              const now = Date.now();
              const wasActive = snapshot.activeWorkout.isWorkoutActive;
              let updated: KoraSnapshot | null = null;
              commitSnapshot((draft) => {
                if (draft.activeWorkout.isWorkoutActive) {
                  draft.activeWorkout.lastActivityAt = now;
                  draft.activeWorkout.finishReminderNotifiedAt = null;
                }
                draft.activeWorkout.focusedExerciseId = exId;
                const ex = draft.exercises.find((e) => e.id === exId);
                const st = ex?.sets.find((s) => s.id === setId);
                if (st) st[field] = value;
                updated = draft;
              });
              if (wasActive) {
                setFinishReminderDue(false);
                if (updated) scheduleFinishReminderForDraft(updated, now);
              }
            }}
            onToggleSetDone={(exId, setId) => {
              const now = Date.now();
              const sessionAlreadyActive = snapshot.activeWorkout.isWorkoutActive;
              let completedNow = false;
              let restSec = 90;
              let exName: string | undefined;
              let isNewPR = false;
              let setWeight = 0;
              let exerciseCompletedNow = false;
              let allSessionDoneNow = false;
              let isHalfwayNow = false;
              let nextActionLabel = '→ Nächster Satz';
              let updatedSnap: KoraSnapshot | null = null;

              commitSnapshot((draft) => {
                if (draft.activeWorkout.isWorkoutActive) {
                  draft.activeWorkout.lastActivityAt = now;
                  draft.activeWorkout.finishReminderNotifiedAt = null;
                }
                draft.activeWorkout.focusedExerciseId = exId;

                const ex = draft.exercises.find((e) => e.id === exId);
                const st = ex?.sets.find((s) => s.id === setId);
                if (st && ex) {
                  st.done = !st.done;
                  st.completedAt = st.done ? now : undefined;
                  completedNow = st.done;
                  restSec = ex.defaultRestSeconds ?? 90;
                  exName = ex.name;
                  setWeight = st.weight;

                  if (completedNow) {
                    isNewPR = st.weight > 0 && (ex.topWeight === null || st.weight > ex.topWeight);
                    const hasMoreInEx = ex.sets.some((s) => !s.done);
                    exerciseCompletedNow = !hasMoreInEx;
                    nextActionLabel = hasMoreInEx ? '→ Nächster Satz' : '→ Nächste Übung';

                    const sessionIds = getEffectiveSessionExerciseIds(draft);
                    const sessionExs = sessionIds
                      .map((id) => draft.exercises.find((e) => e.id === id))
                      .filter((e): e is Exercise => Boolean(e));
                    const totalSets = sessionExs.reduce((acc, e) => acc + e.sets.length, 0);
                    const doneSets = sessionExs.reduce(
                      (acc, e) => acc + e.sets.filter((s) => s.done).length,
                      0
                    );
                    allSessionDoneNow = totalSets > 0 && doneSets >= totalSets;
                    isHalfwayNow =
                      totalSets >= 4 &&
                      doneSets === Math.ceil(totalSets / 2);
                  }
                }
                updatedSnap = draft;
              });

              if (!sessionAlreadyActive) {
                if (completedNow) {
                  showToast('Satz abgehakt — starte oben „Session starten“ für Player & Timer');
                }
                return;
              }

              setFinishReminderDue(false);
              if (updatedSnap) {
                scheduleFinishReminderForDraft(updatedSnap, now);
              }

              if (completedNow) {
                if (allSessionDoneNow) {
                  void cancelRestTimerNotification();
                  const msg = nextMotivation('exercise_done');
                  showToast(`Alles erledigt! ${msg}`);
                } else {
                  if (isNewPR && exName) {
                    const msg = nextMotivation('new_pr', {
                      exerciseName: exName,
                      weight: setWeight
                    });
                    showToast(`🏆 ${msg}`);
                  } else if (exerciseCompletedNow) {
                    const msg = nextMotivation('exercise_done');
                    showToast(msg);
                  } else if (isHalfwayNow) {
                    const msg = nextMotivation('halfway');
                    showToast(msg);
                  } else {
                    nextMotivation('set_done');
                  }
                  handleStartRestTimer(restSec, exName, nextActionLabel);
                }
              }
            }}
            onAddSet={(exId) =>
              commitSnapshot((draft) => {
                const ex = draft.exercises.find((e) => e.id === exId);
                if (!ex) return;
                const last = ex.sets.slice(-1)[0];
                ex.sets.push({
                  id: `set_${Date.now()}`,
                  weight: last?.weight ?? 40,
                  reps: last?.reps ?? 10,
                  done: false
                });
              })
            }
            onDeleteSet={(exId, setId) =>
              commitSnapshot((draft) => {
                const ex = draft.exercises.find((e) => e.id === exId);
                if (!ex || ex.sets.length <= 1) return;
                ex.sets = ex.sets.filter((s) => s.id !== setId);
              })
            }
            onUpdatePinNote={(exId, _gym, note) => {
              commitSnapshot((draft) => {
                const ex = draft.exercises.find((e) => e.id === exId);
                if (ex) {
                  const trimmed = note.trim();
                  ex.gymSettings = trimmed ? { default: trimmed } : {};
                }
              });
              showToast('Notiz gespeichert');
            }}
            onRemoveExerciseFromSession={handleRemoveExerciseFromSession}
            onReorderSessionExercises={(nextIds) =>
              commitSnapshot((draft) => {
                draft.activeWorkout.sessionExerciseIds = nextIds;
              })
            }
            onOpenAddExercise={() => setAddExerciseOpen(true)}
            onOpenExerciseHistory={(exId) => setHistoryModalExerciseId(exId)}
            onStartRestTimer={(sec) => handleStartRestTimer(sec)}
          />
        )}

        {activeTab === 'mind' && (
          <MindJournalView
            entries={snapshot.journal}
            isGeneratingReflection={isSendingCoach}
            onSaveEntry={(entry) => void handleSaveJournal(entry)}
          />
        )}

        {activeTab === 'coach' && (
          <CoachView
            messages={snapshot.coachMessages}
            hasGeminiKey={Boolean(snapshot.settings.geminiApiKey.trim())}
            modelName={snapshot.settings.geminiModel}
            isSending={isSendingCoach}
            onSendMessage={(p) => void handleSendCoachMessage(p)}
            onStartNewChat={() => {
              commitSnapshot((draft) => {
                draft.coachMessages = [];
              });
              showToast('Neuer Chat gestartet');
            }}
            onApplySuggestedPlan={handleApplySuggestedPlan}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            exercises={snapshot.exercises}
            history={snapshot.history}
            healthMetrics={snapshot.healthMetrics}
            onDeleteHistory={(sessionId) =>
              commitSnapshot((draft) => {
                draft.history = draft.history.filter((h) => h.id !== sessionId);
              })
            }
            onOpenExerciseHistory={(exId) => setHistoryModalExerciseId(exId)}
          />
        )}
      </main>

      {/* Floating Rest Timer & Active Workout Mini-Pill */}
      <FloatingWorkoutPill
        isVisible={showFloatingWorkoutPill}
        exerciseName={focusedExercise?.name ?? 'Aktives Training'}
        startedAt={snapshot.activeWorkout.startedAt}
        remainingSeconds={remainingSeconds}
        totalSeconds={snapshot.activeWorkout.restTimerTotalSeconds}
        isTimerRunning={isTimerRunning}
        onToggleTimer={handleToggleTimer}
        onAdd30s={() => handleAdjustTimer(30)}
        onOpenTimerModal={() => setTimerModalOpen(true)}
      />

      {/* Floating Bottom Pill Navigation Dock */}
      <KoraDock
        activeTab={activeTab}
        hasUnreadProactive={hasUnreadProactive}
        isWorkoutActive={snapshot.activeWorkout.isWorkoutActive}
        onSelectTab={(tab) => {
          if (tab === 'coach') setHasUnreadProactive(false);
          if (tab === activeTab) {
            scrollToTopSmooth();
          } else {
            setActiveTab(tab);
            scrollToTopSmooth();
          }
        }}
      />

      {/* Modals */}
      <TimerModal
        isOpen={timerModalOpen}
        remainingSeconds={remainingSeconds}
        totalSeconds={snapshot.activeWorkout.restTimerTotalSeconds}
        isRunning={isTimerRunning}
        onClose={() => setTimerModalOpen(false)}
        onToggle={handleToggleTimer}
        onReset={handleResetTimer}
        onSelectDuration={(sec) => handleStartRestTimer(sec)}
        onAdjust={handleAdjustTimer}
        onStopSession={snapshot.activeWorkout.isWorkoutActive ? handleDiscardAndResetSession : undefined}
      />

      <AddExerciseModal
        isOpen={addExerciseOpen}
        activeGym={snapshot.activeWorkout.gym}
        activeTargetExerciseIds={effectiveSessionIds}
        allExercises={snapshot.exercises}
        history={snapshot.history}
        onClose={() => setAddExerciseOpen(false)}
        onAddExistingExercise={(exerciseId) => {
          commitSnapshot((draft) => {
            const current = getEffectiveSessionExerciseIds(draft);
            if (!current.includes(exerciseId)) {
              draft.activeWorkout.sessionExerciseIds = [...current, exerciseId];
            }
            draft.activeWorkout.removedInSessionIds = (
              draft.activeWorkout.removedInSessionIds ?? []
            ).filter((id) => id !== exerciseId);
          });
          showToast('Zur Session hinzugefügt');
        }}
        onRemoveFromTarget={handleRemoveExerciseFromSession}
        onSaveNewExercise={(newEx: Exercise) => {
          commitSnapshot((draft) => {
            draft.exercises.push(newEx);
            const current = getEffectiveSessionExerciseIds(draft);
            draft.activeWorkout.sessionExerciseIds = [...current, newEx.id];
          });
          showToast(`"${newEx.name}" hinzugefügt`);
        }}
      />

      <ExerciseHistoryModal
        exercise={historyExercise}
        history={snapshot.history}
        onClose={() => setHistoryModalExerciseId(null)}
      />

      <SessionCelebrationModal
        data={celebrationData}
        stats={gamificationStats}
        onViewInsights={() => {
          setCelebrationData(null);
          setActiveTab('insights');
          scrollToTopSmooth();
        }}
        onClose={() => setCelebrationData(null)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={snapshot.settings}
        cronSchedules={snapshot.cronSchedules}
        roadmap={snapshot.roadmap ?? []}
        isSendingCoach={isSendingCoach}
        isExportingBackup={isExportingBackup}
        hasPersonalLocalSeed={hasPersonalLocalSeed}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onToggleCron={handleToggleCron}
        onRunCronNow={(cronId) => void handleRunCronNow(cronId)}
        onAddCron={handleAddCron}
        onTestNotification={() => void handleTestNotification()}
        onExportBackup={(mode) => void handleExportBackup(mode)}
        onImportBackup={(f) => void handleImportBackup(f)}
        onSwitchSeed={(source) => void handleSwitchSeed(source)}
        onAddRoadmapItem={handleAddRoadmapItem}
        onCycleRoadmapStatus={handleCycleRoadmapStatus}
        onDeleteRoadmapItem={handleDeleteRoadmapItem}
        onCopyRoadmap={() => void handleCopyRoadmap()}
      />
    </div>
  );

  if (!isDesktopViewport) {
    return appSurface;
  }

  return (
    <div className="min-h-screen w-full bg-[#e5e5ea] dark:bg-[#070709] text-[var(--kora-text)] flex flex-col items-center justify-center p-4 sm:p-6 gap-4">
      {/* Desktop Preview Toolbar (Laptop-Only) */}
      <div className="fixed top-4 right-4 z-50 liquid-glass-elevated rounded-full p-1.5 flex items-center gap-1.5 shadow-xl">
        <button
          type="button"
          onClick={() => setPhonePreview((v) => !v)}
          className="liquid-pill min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition"
        >
          {showPhoneFrame ? (
            <>
              <Monitor className="w-3.5 h-3.5" />
              <span>Vollbild</span>
            </>
          ) : (
            <>
              <Smartphone className="w-3.5 h-3.5 text-accent" />
              <span>Nothing Phone 2a (412×892)</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            commitSnapshot((draft) => {
              draft.settings.theme = draft.settings.theme === 'dark' ? 'light' : 'dark';
            })
          }
          aria-label="Dark/Light Mode wechseln"
          className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer hover:opacity-85 transition"
        >
          {snapshot.settings.theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Design, Logo & Farbe anpassen"
          className="liquid-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer hover:opacity-85 transition text-accent"
        >
          <Palette className="w-4 h-4" />
        </button>
      </div>

      {showPhoneFrame ? (
        <div className="phone-preview-bezel relative w-[412px] h-[892px] max-h-[calc(100vh-3rem)] rounded-[48px] border-[9px] border-neutral-800 bg-[var(--kora-bg)] shadow-[0_32px_90px_rgba(0,0,0,0.6)] overflow-hidden">
          {/* Simulated Nothing Phone 2a Status Bar + Centered Selfie Punch-Hole Camera */}
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 z-50 h-[44px] px-7 flex items-center justify-between text-[11px] font-semibold pointer-events-none select-none"
          >
            <span className="tabular-nums">20:00</span>
            <div className="w-[18px] h-[18px] rounded-full bg-black border border-white/15 shadow-inner" />
            <div className="flex items-center gap-1.5 tabular-nums">
              <span className="text-[10px] opacity-80">5G</span>
              <div className="w-5 h-2.5 rounded-[3px] border border-current opacity-80 p-[1px] flex items-center">
                <div className="w-3/4 h-full bg-current rounded-[1px]" />
              </div>
            </div>
          </div>

          {appSurface}

          {/* Android Gesture Navigation Pill */}
          <div
            aria-hidden="true"
            className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-50 w-28 h-1 rounded-full bg-current opacity-30 pointer-events-none"
          />
        </div>
      ) : (
        <div className="w-full">{appSurface}</div>
      )}
    </div>
  );
}

export default App;
