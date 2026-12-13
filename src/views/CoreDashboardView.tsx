import React from 'react';
import {
  ChevronRight,
  Dumbbell,
  LineChart,
  Play,
  RefreshCw
} from 'lucide-react';
import {
  ActiveWorkoutState,
  AppTab,
  HealthConnectDailyMetric,
  WorkoutPlan,
  WorkoutSessionRecord
} from '../types/kora';
import { formatElapsedMinutes } from '../services/timer';
import { KoraLogo } from '../components/KoraLogo';

interface CoreDashboardViewProps {
  userName: string;
  activeWorkout: ActiveWorkoutState;
  plans: WorkoutPlan[];
  latestHealth: HealthConnectDailyMetric | undefined;
  history: WorkoutSessionRecord[];
  isSyncingHealth: boolean;
  finishReminderDue?: boolean;
  onSyncHealth: () => void;
  onStartWorkout: (planId?: string) => void;
  onResumeWorkout: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const CoreDashboardView: React.FC<CoreDashboardViewProps> = ({
  userName,
  activeWorkout,
  plans,
  latestHealth,
  history,
  isSyncingHealth,
  finishReminderDue = false,
  onSyncHealth,
  onStartWorkout,
  onResumeWorkout,
  onNavigateTab
}) => {
  const readiness = latestHealth?.readinessScore ?? 85;
  const activePlan = activeWorkout.activePlanId
    ? plans.find((p) => p.id === activeWorkout.activePlanId)
    : undefined;
  const sessionTitle = activeWorkout.sessionName || activePlan?.name || 'Freie Session';
  const recentSessions = history.slice(-3).reverse();

  return (
    <div className="space-y-6">
      {/* C24-Inspired Centered Hero Readiness Display */}
      <section className="pt-4 pb-1 text-center space-y-3">
        <div className="space-y-1">
          <p className="text-[13px] font-medium kora-muted">Readiness · {userName}</p>
          <p className="text-[46px] font-bold tracking-tight tabular-nums leading-none">
            {readiness}
            <span className="text-[24px] font-semibold kora-muted ml-1">%</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('insights')}
          className="liquid-pill inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full text-[12.5px] font-medium kora-muted hover:text-[var(--kora-text)] cursor-pointer active:scale-95 transition tabular-nums"
        >
          <span>HRV {latestHealth?.hrvMs ?? 62} ms</span>
          <span className="opacity-40">·</span>
          <span>{latestHealth?.sleepHours ?? 7.8} h Schlaf</span>
          <span className="opacity-40">·</span>
          <span>RHR {latestHealth?.restingHrBpm ?? 55}</span>
        </button>

        {/* C24-Inspired 4 Focused Quick-Action Tiles */}
        <div className="grid grid-cols-4 gap-2 pt-3 max-w-sm mx-auto">
          <button
            type="button"
            onClick={() =>
              activeWorkout.isWorkoutActive
                ? onResumeWorkout()
                : onStartWorkout(activePlan?.id)
            }
            className="flex flex-col items-center gap-2 group cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center group-hover:opacity-85 transition">
              <Dumbbell className="w-5 h-5" />
            </span>
            <span className="text-[12px] font-medium kora-muted group-hover:text-[var(--kora-text)] transition">
              {activeWorkout.isWorkoutActive ? 'Weiter' : 'Trainieren'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('insights')}
            className="flex flex-col items-center gap-2 group cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center group-hover:opacity-85 transition">
              <LineChart className="w-5 h-5" />
            </span>
            <span className="text-[12px] font-medium kora-muted group-hover:text-[var(--kora-text)] transition">
              Verlauf
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('coach')}
            className="flex flex-col items-center gap-2 group cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center group-hover:opacity-85 transition">
              <KoraLogo mono className="w-5 h-5" />
            </span>
            <span className="text-[12px] font-medium kora-muted group-hover:text-[var(--kora-text)] transition">
              Coach
            </span>
          </button>

          <button
            type="button"
            onClick={onSyncHealth}
            className="flex flex-col items-center gap-2 group cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center group-hover:opacity-85 transition">
              <RefreshCw
                className={`w-5 h-5 ${isSyncingHealth ? 'animate-spin text-positive' : ''}`}
              />
            </span>
            <span className="text-[12px] font-medium kora-muted group-hover:text-[var(--kora-text)] transition">
              Sync
            </span>
          </button>
        </div>
      </section>

      {/* Primary Session Card (C24 calm matte card + monochrome CTA) */}
      <section className="liquid-glass rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="kora-card-nested w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              {activeWorkout.isWorkoutActive ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="w-2 h-2 rounded-full bg-[var(--kora-positive)] animate-pulse shrink-0" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-positive tabular-nums">
                    Aktiv · {formatElapsedMinutes(activeWorkout.startedAt)}
                  </span>
                  {finishReminderDue && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full liquid-pill kora-muted">
                      Abschluss offen
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-[12px] font-medium kora-muted">Nächste Session</p>
              )}
              <h2 className="text-[16px] font-semibold tracking-tight truncate mt-0.5">
                {sessionTitle}
              </h2>
              <p className="text-[12.5px] kora-muted truncate">
                {activeWorkout.isWorkoutActive
                  ? finishReminderDue
                    ? 'Training abschließen & zurücksetzen'
                    : 'Direkt im Training weitermachen'
                  : 'Tippe auf Starten für Timer & Fortschritt'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              activeWorkout.isWorkoutActive
                ? onResumeWorkout()
                : onStartWorkout(activePlan?.id)
            }
            className="btn-accent min-h-[46px] px-5 py-2.5 rounded-full font-semibold text-[13px] flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{activeWorkout.isWorkoutActive ? 'Weiter' : 'Starten'}</span>
          </button>
        </div>
      </section>

      {/* C24-Style Grouped Recent Workouts List */}
      {recentSessions.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[16px] font-semibold tracking-tight">Letzte Workouts</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('insights')}
              className="text-[13px] font-medium kora-muted hover:text-[var(--kora-text)] cursor-pointer transition min-h-[44px] px-2 flex items-center gap-0.5"
            >
              <span>Alle</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="liquid-glass rounded-[22px] p-2 space-y-1.5">
            {recentSessions.map((session, idx) => (
              <button
                key={session.id}
                type="button"
                onClick={() => onNavigateTab('insights')}
                className={`w-full text-left rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition ${
                  idx === 0 ? 'kora-card-nested hover:opacity-90' : 'hover:bg-[var(--kora-fill)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                    <Dumbbell className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold truncate">{session.planName}</p>
                    <p className="text-[12px] kora-muted truncate tabular-nums">
                      {session.dateLabel} · {session.totalSets} Sätze · {session.durationMinutes} Min
                      {typeof session.effortRpe === 'number' ? ` · RPE ${session.effortRpe}/10` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-[13.5px] font-semibold text-positive tabular-nums shrink-0">
                  {session.totalVolumeKg.toLocaleString('de-DE')} kg
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
