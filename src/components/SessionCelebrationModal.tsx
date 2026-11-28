import React from 'react';
import { Award, Flame, LineChart, Sparkles, Trophy, X } from 'lucide-react';
import { GamificationStats } from '../services/gamification';
import { WorkoutSessionRecord } from '../types/kora';

export interface SessionCelebrationData {
  record: WorkoutSessionRecord;
  newPRs: Array<{ name: string; weight: number; previousPeak: number | null }>;
  headline: string;
}

interface SessionCelebrationModalProps {
  data: SessionCelebrationData | null;
  stats: GamificationStats;
  onViewInsights: () => void;
  onClose: () => void;
}

export const SessionCelebrationModal: React.FC<SessionCelebrationModalProps> = ({
  data,
  stats,
  onViewInsights,
  onClose
}) => {
  if (!data) return null;

  const { record, newPRs, headline } = data;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated kora-sheet rounded-3xl p-5 w-full max-w-md space-y-4 max-h-[88vh] overflow-y-auto relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Feier schließen"
          className="absolute top-4 right-4 liquid-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Celebration Hero */}
        <div className="text-center space-y-2 pt-2">
          <div className="w-14 h-14 mx-auto rounded-full btn-accent flex items-center justify-center shadow-lg">
            {newPRs.length > 0 ? (
              <Trophy className="w-7 h-7" />
            ) : (
              <Sparkles className="w-7 h-7" />
            )}
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Session abgeschlossen • {record.gym}
          </p>
          <h3 className="text-2xl font-bold tracking-tight">{record.planName}</h3>
          <p className="text-[14px] kora-muted leading-snug max-w-xs mx-auto">{headline}</p>
        </div>

        {/* 3 Core Stat Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="liquid-pill rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Dauer</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{record.durationMinutes} Min</p>
          </div>
          <div className="liquid-pill rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Sätze</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{record.totalSets}</p>
          </div>
          <div className="liquid-pill rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Volumen</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">
              {record.totalVolumeKg.toLocaleString('de-DE')} kg
            </p>
          </div>
        </div>

        {/* Unlocked PRs */}
        {newPRs.length > 0 && (
          <div className="liquid-pill rounded-2xl p-3.5 space-y-2 border border-accent/30">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Neue persönliche Rekorde ({newPRs.length})</span>
            </div>
            <div className="space-y-1.5">
              {newPRs.map((pr) => (
                <div
                  key={pr.name}
                  className="flex items-center justify-between gap-2 text-[13px]"
                >
                  <span className="font-medium truncate">{pr.name}</span>
                  <span className="font-mono font-bold text-accent shrink-0 tabular-nums">
                    {pr.weight} kg
                    {pr.previousPeak !== null ? ` (vorher ${pr.previousPeak})` : ' • Erster PR!'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Streak & Level Progress */}
        <div className="liquid-pill rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-accent" />
              <span>
                Level {stats.level} • {stats.rankTitle}
              </span>
            </span>
            <span className="text-xs font-semibold flex items-center gap-1 text-accent tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              <span>{stats.weeklyStreak}W Streak</span>
            </span>
          </div>
          <div className="h-2 rounded-full kora-liquid-bar-track overflow-hidden">
            <div
              className="h-full rounded-full kora-liquid-bar-fill"
              style={{ width: `${Math.max(10, stats.nextLevelProgressPct)}%` }}
            />
          </div>
          <p className="text-xs kora-muted">
            Alle abgehakten &amp; ausgeblendeten Übungen wurden in deiner Reihenfolge fürs nächste Training zurückgesetzt.
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onViewInsights}
            className="flex-1 liquid-pill min-h-[48px] px-4 rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <LineChart className="w-4 h-4 text-accent" />
            <span>Zu Insights</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 btn-accent min-h-[48px] px-4 rounded-full text-[13px] font-semibold cursor-pointer active:scale-95 transition"
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
};
