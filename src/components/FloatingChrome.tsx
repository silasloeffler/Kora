import React, { useEffect, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  CircleDot,
  Dumbbell,
  LineChart,
  Pause,
  Play,
  Plus,
  Settings
} from 'lucide-react';
import { AppTab, LogoVariant } from '../types/kora';
import { formatElapsedMinutes, formatSecondsClock } from '../services/timer';
import { KoraLogo } from './KoraLogo';

interface TopGlassHeaderProps {
  userName: string;
  activeGym: string;
  gyms: string[];
  logoVariant: LogoVariant;
  readinessScore: number;
  onChangeGym: (gym: string) => void;
  onOpenSettings: () => void;
}

export const TopGlassHeader: React.FC<TopGlassHeaderProps> = ({
  userName,
  activeGym,
  gyms,
  logoVariant,
  readinessScore,
  onChangeGym,
  onOpenSettings
}) => {
  const [gymMenuOpen, setGymMenuOpen] = useState(false);

  useEffect(() => {
    if (!gymMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGymMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gymMenuOpen]);

  return (
    <>
      <div className="kora-statusbar-scrim fixed top-0 left-0 right-0 z-20" aria-hidden="true" />
      {gymMenuOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setGymMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <header className="sticky top-0 z-40 mx-auto w-full max-w-xl px-4 pt-[calc(var(--safe-top,0px)+8px)] pb-1">
        <div className="w-full liquid-glass-elevated rounded-full px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="kora-badge w-10 h-10 rounded-full flex items-center justify-center shrink-0">
              <KoraLogo variant={logoVariant} className="w-6 h-6" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-semibold text-[16px] tracking-tight shrink-0">Kora</span>
                <span className="text-xs text-accent font-semibold tabular-nums shrink-0">
                  {readinessScore}%
                </span>
              </div>
              <p className="text-xs kora-muted truncate">{userName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                aria-label="Aktives Fitnessstudio auswählen"
                aria-haspopup="listbox"
                aria-expanded={gymMenuOpen}
                onClick={() => setGymMenuOpen((v) => !v)}
                className="liquid-pill h-11 rounded-full pl-3.5 pr-3 flex items-center gap-1.5 max-w-[175px] cursor-pointer active:scale-95 transition-transform"
              >
                <span className="text-[13px] font-semibold truncate">{activeGym}</span>
                <ChevronDown
                  className={`w-4 h-4 kora-muted shrink-0 transition-transform duration-200 ${
                    gymMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {gymMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Fitnessstudios"
                  className="absolute right-0 top-[calc(100%+8px)] z-50 min-w-[210px] max-w-[260px] liquid-glass-elevated kora-sheet rounded-2xl p-1.5 shadow-2xl space-y-0.5"
                >
                  {gyms.map((g) => {
                    const selected = g === activeGym;
                    return (
                      <button
                        key={g}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onChangeGym(g);
                          setGymMenuOpen(false);
                        }}
                        className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-[13px] flex items-center justify-between gap-2 cursor-pointer transition ${
                          selected
                            ? 'kora-chip is-active font-semibold'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="truncate">{g}</span>
                        {selected && <Check className="w-4 h-4 text-accent shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Einstellungen, Design & Backup öffnen"
              className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px] opacity-85" />
            </button>
          </div>
        </div>
      </header>
    </>
  );
};

interface FloatingWorkoutPillProps {
  isVisible: boolean;
  exerciseName: string;
  startedAt: number | null;
  remainingSeconds: number;
  totalSeconds: number;
  isTimerRunning: boolean;
  onToggleTimer: () => void;
  onAdd30s: () => void;
  onOpenTimerModal: () => void;
}

/** Apple-Music-style floating "now playing" Gaussian bar for the active workout / rest timer. */
export const FloatingWorkoutPill: React.FC<FloatingWorkoutPillProps> = ({
  isVisible,
  exerciseName,
  startedAt,
  remainingSeconds,
  totalSeconds,
  isTimerRunning,
  onToggleTimer,
  onAdd30s,
  onOpenTimerModal
}) => {
  if (!isVisible) return null;

  const pct =
    totalSeconds > 0
      ? Math.min(100, Math.max(0, (remainingSeconds / totalSeconds) * 100))
      : 0;
  const showClock = isTimerRunning || remainingSeconds !== totalSeconds;

  return (
    <div
      className="fixed left-0 right-0 z-40 pointer-events-none"
      style={{ bottom: 'calc(var(--safe-bottom, 0px) + 5.75rem)' }}
    >
      <div className="mx-auto w-full max-w-xl px-4">
        <div className="w-full pointer-events-auto liquid-glass-elevated rounded-full px-2.5 py-2">
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onOpenTimerModal}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="liquid-pill min-h-[46px] min-w-[72px] px-3 rounded-full flex items-center justify-center gap-1.5 shrink-0">
                {isTimerRunning && (
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse shrink-0" />
                )}
                <span className="text-[14px] font-semibold tabular-nums leading-none">
                  {showClock ? formatSecondsClock(remainingSeconds) : 'LIVE'}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-[14px] font-semibold truncate">
                  {exerciseName || 'Aktives Training'}
                </p>
                <p className="text-xs kora-muted tabular-nums truncate">
                  {isTimerRunning
                    ? 'Satzpause läuft'
                    : `Session • ${formatElapsedMinutes(startedAt)}`}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onAdd30s}
                className="liquid-pill min-h-[46px] px-3.5 rounded-full text-[13px] font-semibold cursor-pointer flex items-center gap-0.5 active:scale-95 transition-transform"
                title="+30 Sekunden"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>30s</span>
              </button>

              <button
                type="button"
                onClick={onToggleTimer}
                aria-label={isTimerRunning ? 'Pause anhalten' : 'Pausen-Timer starten'}
                className="w-[46px] h-[46px] rounded-full btn-accent flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              >
                {isTimerRunning ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5 fill-current" />
                )}
              </button>
            </div>
          </div>

          {isTimerRunning && (
            <div className="absolute inset-x-6 bottom-0 h-[2.5px] rounded-full overflow-hidden pointer-events-none">
              <div
                className="h-full bg-accent transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface KoraDockProps {
  activeTab: AppTab;
  hasUnreadProactive: boolean;
  isWorkoutActive: boolean;
  onSelectTab: (tab: AppTab) => void;
}

const KoraNavIcon: React.FC<{ className?: string }> = ({ className }) => (
  <KoraLogo mono strokeWidth={2.5} className={className} />
);

const DOCK_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'core', label: 'Core', icon: CircleDot },
  { id: 'train', label: 'Train', icon: Dumbbell },
  { id: 'mind', label: 'Mind', icon: Brain },
  { id: 'coach', label: 'Kora', icon: KoraNavIcon },
  { id: 'insights', label: 'Insights', icon: LineChart }
];

export const KoraDock: React.FC<KoraDockProps> = ({
  activeTab,
  hasUnreadProactive,
  isWorkoutActive,
  onSelectTab
}) => {
  const activeIndex = Math.max(
    0,
    DOCK_ITEMS.findIndex((item) => item.id === activeTab)
  );

  return (
    <>
      <div className="kora-bottom-scrim fixed bottom-0 left-0 right-0 z-30" aria-hidden="true" />
      <nav
        aria-label="Hauptnavigation"
        className="fixed left-0 right-0 z-40 pointer-events-none"
        style={{ bottom: 'calc(var(--safe-bottom, 0px) + 10px)' }}
      >
        <div className="mx-auto w-full max-w-xl px-4">
          <div className="w-full pointer-events-auto liquid-glass-elevated rounded-full p-1">
            {/* Flat minimalist sliding thumb matching the Train segmented filter */}
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 pointer-events-none"
              style={{
                left: `calc(4px + ${activeIndex} * ((100% - 8px) / 5))`,
                width: 'calc((100% - 8px) / 5)',
                transition: 'left 320ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              <div className="w-full h-full rounded-full kora-dock-bubble" />
            </div>

            <div className="relative z-10 grid grid-cols-5 gap-0">
              {DOCK_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative rounded-full min-h-[56px] px-1 flex flex-col items-center justify-center gap-1 transition-colors duration-200 cursor-pointer ${
                      active ? 'text-accent font-semibold' : 'kora-muted'
                    }`}
                  >
                    <div className="relative">
                      <Icon className="w-[22px] h-[22px]" />
                      {item.id === 'coach' && hasUnreadProactive && (
                        <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-accent" />
                      )}
                      {item.id === 'train' && isWorkoutActive && (
                        <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-accent animate-pulse" />
                      )}
                    </div>
                    <span className="text-[11px] leading-none tracking-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </nav>
    </>
  );
};
