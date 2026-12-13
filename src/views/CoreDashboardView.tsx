import React from 'react';
import {
  ArrowUpRight,
  Brain,
  ChevronRight,
  Dumbbell,
  Play,
  RefreshCw
} from 'lucide-react';
import {
  ActiveWorkoutState,
  AppTab,
  CoachMessage,
  HealthConnectDailyMetric,
  JournalEntry,
  WorkoutPlan,
  WorkoutSessionRecord
} from '../types/kora';
import { formatElapsedMinutes } from '../services/timer';
import { KoraBadge, KoraLogo } from '../components/KoraLogo';
import { RichText } from '../components/ui';

interface CoreDashboardViewProps {
  userName: string;
  activeWorkout: ActiveWorkoutState;
  plans: WorkoutPlan[];
  latestHealth: HealthConnectDailyMetric | undefined;
  latestCoachMessage: CoachMessage | undefined;
  latestJournal: JournalEntry | undefined;
  history: WorkoutSessionRecord[];
  isSyncingHealth: boolean;
  finishReminderDue?: boolean;
  onSyncHealth: () => void;
  onStartWorkout: (planId?: string) => void;
  onResumeWorkout: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onRunProactiveCheckin: () => void;
}

export const CoreDashboardView: React.FC<CoreDashboardViewProps> = ({
  userName,
  activeWorkout,
  plans,
  latestHealth,
  latestCoachMessage,
  latestJournal,
  history,
  isSyncingHealth,
  finishReminderDue = false,
  onSyncHealth,
  onStartWorkout,
  onResumeWorkout,
  onNavigateTab,
  onRunProactiveCheckin
}) => {
  const readiness = latestHealth?.readinessScore ?? 85;
  const activePlan = activeWorkout.activePlanId
    ? plans.find((p) => p.id === activeWorkout.activePlanId)
    : undefined;
  const sessionTitle = activeWorkout.sessionName || activePlan?.name || 'Freie Session';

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

        {/* C24-Inspired 4 Quick-Action Frosted Square Tiles */}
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
            onClick={() => onNavigateTab('mind')}
            className="flex flex-col items-center gap-2 group cursor-pointer active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center group-hover:opacity-85 transition">
              <Brain className="w-5 h-5" />
            </span>
            <span className="text-[12px] font-medium kora-muted group-hover:text-[var(--kora-text)] transition">
              Tagebuch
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

      {/* Kora Coach Brief (C24 nested card structure) */}
      <section className="liquid-glass rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <KoraBadge size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="text-[14px] font-semibold tracking-tight">Kora Coach</p>
              <p className="text-[12px] kora-muted">Täglicher Check-in</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRunProactiveCheckin}
            className="liquid-pill min-h-[42px] px-3.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-85 active:scale-95 transition"
          >
            <KoraLogo mono className="w-3.5 h-3.5" />
            <span>Check-in</span>
          </button>
        </div>

        <div className="kora-card-nested rounded-2xl p-3.5">
          <p className="text-[13.5px] leading-relaxed opacity-90 whitespace-pre-line">
            <RichText
              text={
                latestCoachMessage?.content ??
                'Kora überwacht Trainingslast, Regeneration und Mental-Journal für dein optimales Tempo.'
              }
            />
          </p>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[12px] kora-muted tabular-nums">
            {latestHealth?.steps.toLocaleString('de-DE') ?? '6.120'} Schritte ·{' '}
            {latestHealth?.activeCalories ?? 290} kcal
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab('coach')}
            className="text-[13px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-75 transition min-h-[44px] px-2"
          >
            <span>Öffnen</span>
            <ArrowUpRight className="w-4 h-4 kora-muted" />
          </button>
        </div>
      </section>

      {/* C24-Style Grouped Activity List */}
      {(latestJournal || history.length > 0) && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[16px] font-semibold tracking-tight">Letzte Aktivität</h3>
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
            {history.slice(-1).map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => onNavigateTab('insights')}
                className="w-full text-left kora-card-nested rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:opacity-90 active:scale-[0.99] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                    <Dumbbell className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold truncate">{session.planName}</p>
                    <p className="text-[12px] kora-muted truncate tabular-nums">
                      {session.dateLabel} · {session.totalSets} Sätze · {session.durationMinutes} Min
                    </p>
                  </div>
                </div>
                <span className="text-[13.5px] font-semibold text-positive tabular-nums shrink-0">
                  {session.totalVolumeKg.toLocaleString('de-DE')} kg
                </span>
              </button>
            ))}

            {latestJournal && (
              <button
                type="button"
                onClick={() => onNavigateTab('mind')}
                className="w-full text-left px-3.5 py-3 rounded-2xl flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--kora-fill)] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                    <Brain className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold truncate">
                      Tagebuch · {latestJournal.dateKey}
                    </p>
                    <p className="text-[12px] kora-muted truncate">{latestJournal.note}</p>
                  </div>
                </div>
                <span className="text-[12.5px] font-semibold kora-muted tabular-nums shrink-0">
                  {latestJournal.mood}/10
                </span>
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
