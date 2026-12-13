import React, { useEffect, useState } from 'react';
import { Award, Flame, Gauge, HeartPulse, LineChart, Sparkles, Trophy, X } from 'lucide-react';
import { GamificationStats } from '../services/gamification';
import { WorkoutSessionRecord } from '../types/kora';

export interface SessionCelebrationData {
  record: WorkoutSessionRecord;
  newPRs: Array<{ name: string; weight: number; previousPeak: number | null }>;
  headline: string;
}

export interface SessionEffortFeedback {
  effortRpe: number;
  bodyFeel: number;
  sessionNote?: string;
}

interface SessionCelebrationModalProps {
  data: SessionCelebrationData | null;
  stats: GamificationStats;
  onSaveFeedback: (sessionId: string, feedback: SessionEffortFeedback) => void;
  onViewInsights: () => void;
  onClose: () => void;
}

function describeEffort(rpe: number): string {
  if (rpe <= 3) return 'Leicht';
  if (rpe <= 5) return 'Moderat';
  if (rpe <= 7) return 'Fordernd';
  if (rpe <= 9) return 'Hart';
  return 'Maximum';
}

function describeBodyFeel(feel: number): string {
  if (feel <= 3) return 'Erschöpft';
  if (feel <= 5) return 'Okay';
  if (feel <= 7) return 'Gut';
  if (feel <= 9) return 'Stark';
  return 'Top';
}

export const SessionCelebrationModal: React.FC<SessionCelebrationModalProps> = ({
  data,
  stats,
  onSaveFeedback,
  onViewInsights,
  onClose
}) => {
  const [effortRpe, setEffortRpe] = useState(7);
  const [bodyFeel, setBodyFeel] = useState(7);
  const [sessionNote, setSessionNote] = useState('');

  useEffect(() => {
    if (data) {
      setEffortRpe(data.record.effortRpe ?? 7);
      setBodyFeel(data.record.bodyFeel ?? 7);
      setSessionNote(data.record.sessionNote ?? '');
    }
  }, [data?.record.id]);

  if (!data) return null;

  const { record, newPRs, headline } = data;

  const commitFeedback = () => {
    onSaveFeedback(record.id, {
      effortRpe: Math.round(effortRpe),
      bodyFeel: Math.round(bodyFeel),
      sessionNote: sessionNote.trim() || undefined
    });
  };

  const handleFinish = () => {
    commitFeedback();
    onClose();
  };

  const handleGoInsights = () => {
    commitFeedback();
    onViewInsights();
  };

  const renderSlider = (
    label: string,
    value: number,
    qualifier: string,
    onChange: (val: number) => void,
    icon: React.ReactNode
  ) => {
    const pct = Math.min(100, Math.max(8, ((value - 1) / 9) * 100));
    const displayValue = Math.round(value);
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className="font-medium flex items-center gap-1.5">
            {icon}
            <span>{label}</span>
          </span>
          <span className="font-mono font-semibold tabular-nums kora-muted">
            {displayValue}/10 · {qualifier}
          </span>
        </div>
        <div className="h-8 rounded-full kora-liquid-bar-track p-0.5 flex items-center select-none relative">
          <div
            className="kora-liquid-bar-fill h-full rounded-full"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            aria-label={label}
            min={1}
            max={10}
            step={0.1}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
          />
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
      onClick={handleFinish}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated kora-sheet rounded-[28px] p-5 w-full max-w-md space-y-4 max-h-[88vh] overflow-y-auto relative"
      >
        <button
          type="button"
          onClick={handleFinish}
          aria-label="Abschluss schließen"
          className="absolute top-4 right-4 liquid-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Celebration Hero */}
        <div className="text-center space-y-1.5 pt-1">
          <div className="w-12 h-12 mx-auto rounded-full btn-accent flex items-center justify-center">
            {newPRs.length > 0 ? (
              <Trophy className="w-6 h-6" />
            ) : (
              <Sparkles className="w-6 h-6" />
            )}
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-positive">
            Session abgeschlossen
          </p>
          <h3 className="text-xl font-bold tracking-tight">{record.planName}</h3>
          <p className="text-[13px] kora-muted leading-snug max-w-xs mx-auto">{headline}</p>
        </div>

        {/* 3 Core Stat Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="kora-card-nested rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Dauer</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{record.durationMinutes} Min</p>
          </div>
          <div className="kora-card-nested rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Sätze</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{record.totalSets}</p>
          </div>
          <div className="kora-card-nested rounded-2xl p-3 text-center">
            <p className="text-[11px] kora-muted">Volumen</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">
              {record.totalVolumeKg.toLocaleString('de-DE')} kg
            </p>
          </div>
        </div>

        {/* Post-Workout Effort Check-in (Minimal Liquid Sliders) */}
        <div className="kora-card-nested rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold">Wie intensiv war das Training?</p>
            <span className="text-[11px] kora-muted">Optional</span>
          </div>

          {renderSlider(
            'Anstrengung (RPE)',
            effortRpe,
            describeEffort(Math.round(effortRpe)),
            setEffortRpe,
            <Gauge className="w-3.5 h-3.5 kora-muted" />
          )}

          {renderSlider(
            'Körpergefühl',
            bodyFeel,
            describeBodyFeel(Math.round(bodyFeel)),
            setBodyFeel,
            <HeartPulse className="w-3.5 h-3.5 kora-muted" />
          )}

          <input
            type="text"
            value={sessionNote}
            onChange={(e) => setSessionNote(e.target.value)}
            placeholder="Kurze Notiz zur Session (optional)..."
            className="w-full rounded-xl liquid-pill px-3 min-h-[42px] text-[13px] focus:outline-none"
          />
        </div>

        {/* Unlocked PRs */}
        {newPRs.length > 0 && (
          <div className="kora-card-nested rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-positive">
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
                  <span className="font-mono font-bold text-positive shrink-0 tabular-nums">
                    {pr.weight} kg
                    {pr.previousPeak !== null ? ` (vorher ${pr.previousPeak})` : ' · Erster PR'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Compact Streak & Level Row */}
        <div className="flex items-center justify-between px-1 text-xs kora-muted">
          <span className="font-medium flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5" />
            <span>
              Level {stats.level} · {stats.rankTitle}
            </span>
          </span>
          <span className="font-semibold flex items-center gap-1 tabular-nums">
            <Flame className="w-3.5 h-3.5 text-positive" />
            <span>{stats.weeklyStreak}W Streak</span>
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleGoInsights}
            className="flex-1 liquid-pill min-h-[48px] px-4 rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <LineChart className="w-4 h-4 kora-muted" />
            <span>Zu Insights</span>
          </button>
          <button
            type="button"
            onClick={handleFinish}
            className="flex-1 btn-accent min-h-[48px] px-4 rounded-full text-[13px] font-semibold cursor-pointer active:scale-95 transition"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
};
