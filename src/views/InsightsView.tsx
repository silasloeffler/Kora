import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  ChevronRight,
  Dumbbell,
  Flame,
  Search,
  Trash2,
  TrendingUp,
  Trophy
} from 'lucide-react';
import { Exercise, HealthConnectDailyMetric, WorkoutSessionRecord } from '../types/kora';
import { computeGamificationStats } from '../services/gamification';
import { PageHeader } from '../components/ui';

interface InsightsViewProps {
  exercises: Exercise[];
  history: WorkoutSessionRecord[];
  healthMetrics: HealthConnectDailyMetric[];
  onDeleteHistory: (sessionId: string) => void;
  onOpenExerciseHistory: (exerciseId: string) => void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  exercises,
  history,
  healthMetrics,
  onDeleteHistory,
  onOpenExerciseHistory
}) => {
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [showAllExercises, setShowAllExercises] = useState(false);

  const stats = useMemo(
    () => computeGamificationStats(history, exercises),
    [history, exercises]
  );

  const trackedExercises = useMemo(() => {
    const base = exercises
      .map((ex) => {
        const current = Math.max(...ex.sets.map((s) => s.weight), 0);
        const peak = ex.topWeight ?? (current > 0 ? current : null);
        const pct =
          peak && peak > 0 ? Math.min(100, Math.round((current / peak) * 100)) : 0;
        const sessionsCount = history.filter((h) =>
          h.summary.some(
            (s) =>
              s.exerciseId === ex.id ||
              s.name.toLowerCase().trim() === ex.name.toLowerCase().trim()
          )
        ).length;
        return { ex, current, peak, pct, sessionsCount };
      })
      .filter((item) => {
        if (!exerciseSearch.trim()) return true;
        return `${item.ex.name} ${item.ex.category}`
          .toLowerCase()
          .includes(exerciseSearch.toLowerCase());
      });

    return showAllExercises || exerciseSearch.trim() ? base : base.slice(0, 8);
  }, [exercises, history, exerciseSearch, showAllExercises]);

  const peakItems = exercises.filter((ex) => ex.topWeight && ex.topWeight > 0);
  const avgRecovery =
    peakItems.length > 0
      ? Math.round(
          peakItems.reduce((acc, ex) => {
            const current = Math.max(...ex.sets.map((s) => s.weight), 0);
            return acc + Math.min(100, Math.round((current / (ex.topWeight as number)) * 100));
          }, 0) / peakItems.length
        )
      : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Analytics, PRs & Progression"
        title="Insights"
        action={
          <span className="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold tabular-nums">
            {exercises.length} Übungen
          </span>
        }
      />

      {/* Gamified Momentum Hero Card */}
      <div className="liquid-glass rounded-[22px] p-4 space-y-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold kora-muted flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>
                Level {stats.level} · {stats.rankTitle}
              </span>
            </p>
            <p className="text-2xl font-bold tracking-tight mt-0.5 tabular-nums">
              {stats.totalSessions} Workouts abgeschlossen
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <div className="h-2 rounded-full kora-liquid-bar-track overflow-hidden">
            <div
              className="h-full rounded-full kora-liquid-bar-fill transition-all duration-500"
              style={{ width: `${Math.max(10, stats.nextLevelProgressPct)}%` }}
            />
          </div>
          <p className="text-[11px] kora-muted tabular-nums">
            {stats.nextLevelProgressPct}% bis Level {stats.level + 1}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="kora-card-nested rounded-2xl p-3 space-y-0.5">
            <p className="text-[11px] kora-muted flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 kora-muted shrink-0" />
              <span>Streak</span>
            </p>
            <p className="text-lg font-bold tabular-nums">{stats.weeklyStreak}W</p>
          </div>

          <div className="kora-card-nested rounded-2xl p-3 space-y-0.5">
            <p className="text-[11px] kora-muted flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-positive shrink-0" />
              <span>PRs</span>
            </p>
            <p className="text-lg font-bold tabular-nums text-positive">{stats.totalPRs}</p>
          </div>

          <div className="kora-card-nested rounded-2xl p-3 space-y-0.5">
            <p className="text-[11px] kora-muted flex items-center gap-1">
              <Dumbbell className="w-3.5 h-3.5 kora-muted shrink-0" />
              <span>Bewegt</span>
            </p>
            <p className="text-lg font-bold tabular-nums">{stats.totalTonnes} t</p>
          </div>
        </div>
      </div>

      {/* Interactive Per-Exercise Progression & PR Drilldown */}
      <div className="liquid-glass rounded-[22px] p-4 space-y-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs kora-muted flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 kora-muted" />
              <span>Übungs-Verlauf &amp; PRs (antippen für Kurve)</span>
            </p>
            <p className="text-2xl font-bold tracking-tight mt-0.5 tabular-nums">
              {avgRecovery}% Ø Kraft-Basis
            </p>
          </div>
        </div>

        <div className="liquid-pill rounded-full min-h-[42px] px-3.5 flex items-center gap-2">
          <Search className="w-4 h-4 kora-muted shrink-0" />
          <input
            type="text"
            value={exerciseSearch}
            onChange={(e) => setExerciseSearch(e.target.value)}
            placeholder="Übung für Verlauf & PR-Details suchen..."
            className="flex-1 bg-transparent text-[13px] focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          {trackedExercises.map(({ ex, current, peak, pct, sessionsCount }) => {
            const isAtPeak = Boolean(ex.topWeight && current >= ex.topWeight);
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onOpenExerciseHistory(ex.id)}
                className="w-full text-left kora-card-nested rounded-2xl p-3 space-y-1.5 overflow-hidden cursor-pointer hover:opacity-90 active:scale-[0.99] transition"
              >
                <div className="flex items-center justify-between gap-2 text-[13px] min-w-0">
                  <span className="font-semibold flex items-center gap-1.5 min-w-0 flex-1">
                    {isAtPeak && <Trophy className="w-3.5 h-3.5 text-positive shrink-0" />}
                    <span className="truncate">{ex.name}</span>
                  </span>
                  <span className="font-mono kora-muted shrink-0 tabular-nums text-xs flex items-center gap-1">
                    <span>
                      {peak ? `${current} / ${peak} kg (${pct}%)` : `${current} kg`}
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  </span>
                </div>
                <div className="h-1.5 rounded-full kora-liquid-bar-track overflow-hidden">
                  <div
                    className="h-full rounded-full kora-liquid-bar-fill transition-all duration-500"
                    style={{ width: `${Math.max(8, pct || 40)}%` }}
                  />
                </div>
                <p className="text-[11px] kora-muted">
                  {ex.category} • {sessionsCount} geloggte {sessionsCount === 1 ? 'Session' : 'Sessions'}
                </p>
              </button>
            );
          })}
        </div>

        {!exerciseSearch.trim() && exercises.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAllExercises((v) => !v)}
            className="w-full liquid-pill min-h-[42px] rounded-full text-xs font-semibold cursor-pointer active:scale-95 transition"
          >
            {showAllExercises
              ? 'Weniger anzeigen'
              : `Alle ${exercises.length} Übungen anzeigen`}
          </button>
        )}

        {/* Semantic Accessible Fallback Table */}
        <table className="sr-only">
          <caption>Re-Entry Trainingsgewicht im Vergleich zum bisherigen Peak</caption>
          <thead>
            <tr>
              <th>Übung</th>
              <th>Aktuell (kg)</th>
              <th>Peak (kg)</th>
              <th>Prozent</th>
            </tr>
          </thead>
          <tbody>
            {trackedExercises.map(({ ex, current, peak, pct }) => (
              <tr key={ex.id}>
                <td>{ex.name}</td>
                <td>{current}</td>
                <td>{peak ?? '-'}</td>
                <td>{pct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 7-Day Health Connect Chart */}
      <div className="liquid-glass rounded-[22px] p-4 space-y-3 overflow-hidden">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-semibold flex items-center gap-1.5">
            <Activity className="w-4 h-4 kora-muted" />
            <span>Health Connect Readiness (7 Tage)</span>
          </h3>
          <span className="text-xs kora-muted">HRV &amp; Schlaf</span>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {healthMetrics.slice(-7).map((m) => (
            <div key={m.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[11px] font-mono kora-muted tabular-nums">
                {m.readinessScore}
              </span>
              <div className="w-full max-w-[24px] flex-1 flex items-end kora-liquid-bar-track rounded-full overflow-hidden p-0.5">
                <div
                  className="w-full rounded-full kora-liquid-bar-fill transition-all"
                  style={{ height: `${m.readinessScore}%` }}
                />
              </div>
              <span className="text-[10px] kora-muted tabular-nums">{m.dateKey.slice(5)}</span>
            </div>
          ))}
        </div>

        <table className="sr-only">
          <caption>7-Tage Health Connect Readiness und HRV</caption>
          <thead>
            <tr>
              <th>Datum</th>
              <th>Readiness</th>
              <th>HRV (ms)</th>
              <th>Schlaf (h)</th>
            </tr>
          </thead>
          <tbody>
            {healthMetrics.slice(-7).map((m) => (
              <tr key={m.dateKey}>
                <td>{m.dateKey}</td>
                <td>{m.readinessScore}</td>
                <td>{m.hrvMs}</td>
                <td>{m.sleepHours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Compact Workout History List */}
      <div className="liquid-glass rounded-[22px] overflow-hidden divide-y kora-hairline-divider">
        <div className="px-4 py-3.5 flex items-center justify-between">
          <h3 className="kora-eyebrow">Workout-Historie</h3>
          <span className="text-xs kora-muted tabular-nums">{history.length} Einheiten</span>
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-center text-[13px] kora-muted">
            Noch keine abgeschlossenen Workouts gespeichert.
          </div>
        ) : (
          history
            .slice()
            .reverse()
            .map((session) => (
              <div key={session.id} className="p-4 space-y-2.5 text-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-[14.5px] truncate">{session.planName}</p>
                      {typeof session.effortRpe === 'number' && (
                        <span className="liquid-pill px-2 py-0.5 rounded-full text-[11px] font-medium kora-muted tabular-nums shrink-0">
                          RPE {session.effortRpe}/10
                          {typeof session.bodyFeel === 'number' ? ` · Gefühl ${session.bodyFeel}/10` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs kora-muted mt-0.5 truncate tabular-nums">
                      {session.dateLabel} · {session.durationMinutes} Min ·{' '}
                      {session.totalVolumeKg.toLocaleString('de-DE')} kg
                    </p>
                    {session.sessionNote && (
                      <p className="text-xs kora-muted mt-1 italic">„{session.sessionNote}“</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteHistory(session.id)}
                    aria-label="Eintrag löschen"
                    className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center kora-muted hover:text-red-400 cursor-pointer transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5 pt-2 border-t kora-hairline-divider">
                  {session.summary.map((item) => (
                    <div key={item.exerciseId} className="flex justify-between items-center text-xs gap-2">
                      <span className="truncate opacity-85 flex items-center gap-1 min-w-0 flex-1">
                        {item.isNewPR && <span title="Neuer PR">🏆</span>}
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-mono kora-muted shrink-0 tabular-nums">
                        {item.sets} Sätze • max {item.maxWeight} kg
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
        )}
      </div>
    </div>
  );
};
