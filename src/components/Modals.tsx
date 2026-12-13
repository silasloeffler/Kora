import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Check,
  Clock,
  Compass,
  Copy,
  Database,
  Download,
  KeyRound,
  Moon,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Upload,
  X
} from 'lucide-react';
import {
  AppSettings,
  CronSchedule,
  Exercise,
  ExercisePattern,
  MuscleCategory,
  RoadmapItem,
  RoadmapItemStatus,
  WorkoutSessionRecord
} from '../types/kora';
import { formatSecondsClock } from '../services/timer';
import { getStoragePersistenceInfo } from '../services/storage';
import { ExerciseIllustration } from './ExerciseIllustration';
import {
  ACCENT_PALETTE,
  BACKGROUND_THEMES,
  KoraBadge,
  KoraLogo
} from './KoraLogo';
import { Segmented } from './ui';
import {
  createExerciseFromCatalogItem,
  EXERCISE_CATALOG,
  ExerciseCatalogItem,
  findMatchingExerciseForCatalogItem
} from '../data/exerciseCatalog';

interface TimerModalProps {
  isOpen: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  onClose: () => void;
  onToggle: () => void;
  onReset: () => void;
  onSelectDuration: (seconds: number) => void;
  onAdjust: (delta: number) => void;
  onStopSession?: () => void;
}

export const TimerModal: React.FC<TimerModalProps> = ({
  isOpen,
  remainingSeconds,
  totalSeconds,
  isRunning,
  onClose,
  onToggle,
  onReset,
  onSelectDuration,
  onAdjust,
  onStopSession
}) => {
  if (!isOpen) return null;

  const radius = 82;
  const circumference = 2 * Math.PI * radius;
  const fraction = totalSeconds > 0 ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds)) : 0;
  const offset = circumference - fraction * circumference;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="liquid-glass-elevated kora-sheet rounded-3xl p-6 w-full max-w-xs text-center space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Timer schließen"
          className="absolute top-4 right-4 liquid-pill w-10 h-10 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <X className="w-4 h-4" />
        </button>

        <div>
          <p className="kora-eyebrow">Satzpause</p>
          <p className="text-[11px] kora-muted mt-0.5">Läuft im Hintergrund exakt weiter</p>
        </div>

        <div className="relative w-52 h-52 mx-auto flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 192 192">
            <circle
              cx="96"
              cy="96"
              r={radius}
              stroke="currentColor"
              strokeWidth="4.5"
              className="opacity-12"
              fill="none"
            />
            <circle
              cx="96"
              cy="96"
              r={radius}
              stroke="var(--kora-text)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-all duration-300"
              fill="none"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[42px] font-light tracking-wider tabular-nums leading-none">
              {formatSecondsClock(remainingSeconds)}
            </span>
            <span className="text-[10px] uppercase tracking-widest kora-muted mt-2">
              {remainingSeconds === 0 ? 'Zeit um' : isRunning ? 'Läuft' : 'Bereit'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-xs">
          {[60, 75, 90, 120].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => onSelectDuration(sec)}
              className={`kora-chip ${
                totalSeconds === sec ? 'is-active' : ''
              } min-h-[42px] py-2 rounded-full cursor-pointer active:scale-95 transition`}
            >
              {sec}s
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            className="liquid-pill min-h-[46px] px-3.5 rounded-full text-[13px] font-semibold cursor-pointer active:scale-95 transition"
          >
            -15s
          </button>
          <button
            type="button"
            onClick={onToggle}
            className="flex-1 min-h-[46px] rounded-full btn-accent font-semibold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            {isRunning ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isRunning ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => onAdjust(30)}
            className="liquid-pill min-h-[46px] px-3.5 rounded-full text-[13px] font-semibold cursor-pointer active:scale-95 transition"
          >
            +30s
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Zurücksetzen"
            className="liquid-pill w-[46px] h-[46px] rounded-full text-xs flex items-center justify-center cursor-pointer active:scale-95 transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {onStopSession && (
          <button
            type="button"
            onClick={() => {
              onStopSession();
              onClose();
            }}
            className="w-full min-h-[42px] rounded-full liquid-pill text-xs font-semibold kora-muted hover:text-accent cursor-pointer active:scale-95 transition"
          >
            Session &amp; Player beenden
          </button>
        )}
      </div>
    </div>
  );
};

interface AddExerciseModalProps {
  isOpen: boolean;
  activeGym: string;
  activeTargetExerciseIds: string[];
  allExercises: Exercise[];
  history: WorkoutSessionRecord[];
  onClose: () => void;
  onAddExistingExercise: (exerciseId: string) => void;
  onRemoveFromTarget?: (exerciseId: string) => void;
  onSaveNewExercise: (exercise: Exercise) => void;
}

const PATTERNS: Array<{ id: ExercisePattern; label: string }> = [
  { id: 'chest_press', label: 'Brustpresse' },
  { id: 'lat_pulldown', label: 'Latzug' },
  { id: 'seated_row', label: 'Rudern' },
  { id: 'leg_press', label: 'Beinpresse' },
  { id: 'leg_extension', label: 'Beinstrecker' },
  { id: 'leg_curl', label: 'Beinbeuger' },
  { id: 'shoulder_press', label: 'Schulter' },
  { id: 'lateral_raise', label: 'Seitheben' },
  { id: 'bicep_curl', label: 'Bizeps' },
  { id: 'tricep_pushdown', label: 'Trizeps' },
  { id: 'back_extension', label: 'Rückenstrecker' },
  { id: 'core_crunch', label: 'Core' }
];

const CATALOG_CATEGORIES: Array<'Alle' | MuscleCategory> = [
  'Alle',
  'Brust',
  'Rücken',
  'Beine',
  'Schultern',
  'Arme',
  'Core'
];

const CUSTOM_CATEGORIES: MuscleCategory[] = [
  'Beine',
  'Rücken',
  'Brust',
  'Schultern',
  'Arme',
  'Core'
];

interface CatalogDisplayRow {
  key: string;
  name: string;
  category: MuscleCategory;
  pattern: ExercisePattern;
  subtitle: string;
  sessionsCount: number;
  isPersonal: boolean;
  peakWeight: number | null;
  catalogIndex: number;
  matchedExisting: Exercise | null;
  catalogItem: ExerciseCatalogItem | null;
}

export const AddExerciseModal: React.FC<AddExerciseModalProps> = ({
  isOpen,
  activeGym,
  activeTargetExerciseIds,
  allExercises,
  history,
  onClose,
  onAddExistingExercise,
  onRemoveFromTarget,
  onSaveNewExercise
}) => {
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'Alle' | MuscleCategory>('Alle');

  // Custom form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MuscleCategory>('Rücken');
  const [pattern, setPattern] = useState<ExercisePattern>('seated_row');
  const [targetWeight, setTargetWeight] = useState('50');
  const [topWeight, setTopWeight] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setShowCustomForm(false);
    }
  }, [isOpen]);

  const displayRows = useMemo(() => {
    const idCountMap = new Map<string, number>();
    const nameCountMap = new Map<string, number>();
    for (const session of history) {
      for (const item of session.summary) {
        idCountMap.set(item.exerciseId, (idCountMap.get(item.exerciseId) ?? 0) + 1);
        const norm = item.name.toLowerCase().trim();
        nameCountMap.set(norm, (nameCountMap.get(norm) ?? 0) + 1);
      }
    }

    const getSessionsCount = (ex: Exercise | null, fallbackName: string): number => {
      if (ex) {
        const byId = idCountMap.get(ex.id) ?? 0;
        const byName = nameCountMap.get(ex.name.toLowerCase().trim()) ?? 0;
        return Math.max(byId, byName);
      }
      return nameCountMap.get(fallbackName.toLowerCase().trim()) ?? 0;
    };

    const formatRowSubtitle = (
      cat: MuscleCategory,
      sessionsCount: number,
      peakWeight: number | null,
      fallbackDetail: string
    ): string => {
      const parts: string[] = [];
      if (sessionsCount > 0) {
        parts.push(`${sessionsCount}× trainiert`);
      } else {
        parts.push(cat);
      }
      if (peakWeight !== null && peakWeight > 0) {
        parts.push(`Peak ${peakWeight} kg`);
      } else if (sessionsCount === 0 && fallbackDetail) {
        parts.push(fallbackDetail);
      }
      return parts.join(' • ');
    };

    // Pass 1: Claim exact-name or ID-prefix matches first so one existing exercise
    // never binds to two catalog rows when fuzzy tokens are evaluated next.
    const seenExistingIds = new Set<string>();
    const pass1Matches = EXERCISE_CATALOG.map((item) => {
      const normTarget = item.name.toLowerCase().trim();
      const exact = allExercises.find(
        (ex) => !seenExistingIds.has(ex.id) && ex.name.toLowerCase().trim() === normTarget
      );
      const byPrefix =
        exact ??
        allExercises.find(
          (ex) =>
            !seenExistingIds.has(ex.id) &&
            (ex.id === item.id || ex.id.startsWith(`${item.id}_`))
        );
      if (byPrefix) seenExistingIds.add(byPrefix.id);
      return byPrefix ?? null;
    });

    const rows: CatalogDisplayRow[] = EXERCISE_CATALOG.map((item, idx) => {
      const available = allExercises.filter((ex) => !seenExistingIds.has(ex.id));
      const matched =
        pass1Matches[idx] ??
        findMatchingExerciseForCatalogItem(item.id, item.name, available) ??
        null;
      if (matched) seenExistingIds.add(matched.id);
      const displayName = matched?.name ?? item.name;
      const sessionsCount = getSessionsCount(matched, displayName);
      const peakWeight = matched?.topWeight ?? null;
      return {
        key: item.id,
        name: displayName,
        category: item.category,
        pattern: item.pattern,
        subtitle: formatRowSubtitle(item.category, sessionsCount, peakWeight, item.equipment),
        sessionsCount,
        isPersonal: Boolean(matched),
        peakWeight,
        catalogIndex: idx,
        matchedExisting: matched,
        catalogItem: item
      };
    });

    allExercises.forEach((ex, extraIdx) => {
      if (!seenExistingIds.has(ex.id)) {
        const sessionsCount = getSessionsCount(ex, ex.name);
        const peakWeight = ex.topWeight ?? null;
        rows.push({
          key: ex.id,
          name: ex.name,
          category: ex.category,
          pattern: ex.pattern,
          subtitle: formatRowSubtitle(ex.category, sessionsCount, peakWeight, 'Eigene Übung'),
          sessionsCount,
          isPersonal: true,
          peakWeight,
          catalogIndex: EXERCISE_CATALOG.length + extraIdx,
          matchedExisting: ex,
          catalogItem: null
        });
      }
    });

    rows.sort((a, b) => {
      if (b.sessionsCount !== a.sessionsCount) return b.sessionsCount - a.sessionsCount;
      if (b.isPersonal !== a.isPersonal) return Number(b.isPersonal) - Number(a.isPersonal);
      const peakDiff = (b.peakWeight ?? 0) - (a.peakWeight ?? 0);
      if (peakDiff !== 0) return peakDiff;
      return a.catalogIndex - b.catalogIndex;
    });

    return rows;
  }, [allExercises, history]);

  if (!isOpen) return null;

  const targetIdSet = new Set(activeTargetExerciseIds);
  const filteredRows = displayRows.filter((row) => {
    if (catFilter !== 'Alle' && row.category !== catFilter) return false;
    if (!search.trim()) return true;
    return `${row.name} ${row.category} ${row.subtitle}`
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  const handleToggleOrAdd = (row: CatalogDisplayRow) => {
    if (row.matchedExisting) {
      if (targetIdSet.has(row.matchedExisting.id)) {
        onRemoveFromTarget?.(row.matchedExisting.id);
        return;
      }
      onAddExistingExercise(row.matchedExisting.id);
      return;
    }
    if (row.catalogItem) {
      const newEx = createExerciseFromCatalogItem(row.catalogItem, activeGym);
      onSaveNewExercise(newEx);
    }
  };

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const baseWeight = Number(targetWeight.split('-')[0]) || 40;
    const newEx: Exercise = {
      id: `custom_${Date.now()}`,
      name: name.trim(),
      category,
      pattern,
      primaryMuscle: category,
      targetWeight: targetWeight.trim() || String(baseWeight),
      topWeight: topWeight ? Number(topWeight) : null,
      gymSettings: note.trim() ? { [activeGym]: note.trim() } : {},
      defaultRestSeconds: 90,
      sets: [
        { id: `s_${Date.now()}_1`, weight: baseWeight, reps: 10, done: false },
        { id: `s_${Date.now()}_2`, weight: baseWeight, reps: 10, done: false },
        { id: `s_${Date.now()}_3`, weight: baseWeight, reps: 10, done: false }
      ]
    };
    onSaveNewExercise(newEx);
    setName('');
    setNote('');
    setShowCustomForm(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated kora-sheet rounded-3xl p-4 sm:p-5 w-full max-w-md space-y-3 max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold tracking-tight truncate">
              {showCustomForm ? 'Eigene Übung' : 'Übung hinzufügen'}
            </h3>
            <p className="text-xs kora-muted truncate">
              {showCustomForm
                ? 'Freie Übung oder Gerät anlegen'
                : 'Meist trainierte Übungen & Katalog'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="liquid-pill min-h-[38px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              {showCustomForm ? (
                <>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Suche</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Eigene</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Modal schließen"
              className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!showCustomForm ? (
          <>
            <div className="liquid-pill rounded-full min-h-[44px] px-3.5 py-1.5 flex items-center gap-2 shrink-0">
              <Search className="w-4 h-4 kora-muted shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Übung oder Gerät suchen..."
                className="flex-1 bg-transparent text-[13.5px] focus:outline-none min-w-0"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Suche löschen"
                  className="w-6 h-6 rounded-full flex items-center justify-center kora-muted hover:text-[var(--kora-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Single Compact Muscle Category Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar kora-scroll-fade shrink-0">
              {CATALOG_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`kora-chip ${
                    catFilter === cat ? 'is-active' : ''
                  } shrink-0 min-h-[36px] px-3.5 py-1 rounded-full text-xs cursor-pointer active:scale-95 transition`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto divide-y kora-hairline-divider pr-0.5">
              {!search.trim() && catFilter === 'Alle' && filteredRows.length > 0 && (
                <p className="kora-eyebrow pb-2 pt-0.5">Meist trainiert &amp; Katalog</p>
              )}
              {filteredRows.map((row) => {
                const isInTarget = Boolean(
                  row.matchedExisting && targetIdSet.has(row.matchedExisting.id)
                );

                return (
                  <button
                    key={row.key}
                    type="button"
                    disabled={isInTarget && !onRemoveFromTarget}
                    onClick={() => handleToggleOrAdd(row)}
                    className="w-full text-left py-2.5 flex items-center justify-between gap-2.5 cursor-pointer hover:opacity-90 active:scale-[0.99] transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ExerciseIllustration
                        pattern={row.pattern}
                        className="w-11 h-9 shrink-0 opacity-85"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold truncate">{row.name}</p>
                        <p className="text-xs kora-muted truncate">{row.subtitle}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 ${
                        isInTarget ? 'liquid-pill kora-muted' : 'btn-accent'
                      }`}
                    >
                      {isInTarget ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-accent" />
                          <span>Drin</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
              {filteredRows.length === 0 && (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs kora-muted">Keine passende Übung gefunden.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setName(search.trim());
                      setShowCustomForm(true);
                    }}
                    className="kora-chip is-active min-h-[38px] px-4 rounded-full text-xs font-semibold cursor-pointer active:scale-95 transition"
                  >
                    „{search.trim() || 'Neue Übung'}“ selbst anlegen
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmitCustom} className="space-y-3 overflow-y-auto pr-0.5">
            <div className="flex items-center gap-3 p-3 rounded-2xl liquid-pill">
              <ExerciseIllustration pattern={pattern} className="w-14 h-11 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">S/W Vektor-Vorschau</p>
                <p className="text-[11px] kora-muted">
                  Wird direkt zu deiner Session &amp; Bibliothek hinzugefügt.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block kora-muted font-medium mb-1">Übungsname / Gerät</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="z. B. TechnoGym Chest Incline"
                  className="w-full liquid-pill rounded-xl px-3 py-2.5 focus:outline-none"
                />
              </div>

              <div>
                <label className="block kora-muted font-medium mb-1.5">Muskelgruppe</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {CUSTOM_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`kora-chip ${
                        category === cat ? 'is-active' : ''
                      } min-h-[34px] px-3 rounded-full text-xs cursor-pointer active:scale-95 transition`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block kora-muted font-medium mb-1.5">S/W Grafik</label>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar kora-scroll-fade">
                  {PATTERNS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPattern(p.id)}
                      className={`kora-chip ${
                        pattern === p.id ? 'is-active' : ''
                      } shrink-0 min-h-[34px] px-3 rounded-full text-xs cursor-pointer active:scale-95 transition`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block kora-muted font-medium mb-1">Start-Ziel (kg)</label>
                  <input
                    type="text"
                    value={targetWeight}
                    onChange={(e) => setTargetWeight(e.target.value)}
                    placeholder="z. B. 50-60"
                    className="w-full liquid-pill rounded-xl px-3 py-2.5 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block kora-muted font-medium mb-1">Früherer Peak (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={topWeight}
                    onChange={(e) => setTopWeight(e.target.value)}
                    placeholder="z. B. 90"
                    className="w-full liquid-pill rounded-xl px-3 py-2.5 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block kora-muted font-medium mb-1">
                  Sitzeinstellung / Gerätenotiz
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="z. B. Sitz Stufe 4, Brustpolster 2"
                  className="w-full liquid-pill rounded-xl px-3 py-2.5 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="flex-1 min-h-[44px] py-2.5 rounded-full liquid-pill text-xs font-semibold cursor-pointer active:scale-95 transition"
              >
                Zurück
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] py-2.5 rounded-full btn-accent font-semibold text-xs cursor-pointer active:scale-95 transition"
              >
                Speichern
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  cronSchedules: CronSchedule[];
  roadmap: RoadmapItem[];
  isSendingCoach?: boolean;
  isExportingBackup?: boolean;
  hasPersonalLocalSeed: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleCron: (cronId: string) => void;
  onRunCronNow: (cronId: string) => void;
  onAddCron: (schedule: Omit<CronSchedule, 'id' | 'lastRunAt'>) => void;
  onTestNotification: () => void;
  onExportBackup: (mode?: 'save' | 'share') => void;
  onImportBackup: (file: File) => void;
  onSwitchSeed: (source: 'personal' | 'demo') => void;
  onAddRoadmapItem: (title: string) => void;
  onCycleRoadmapStatus: (id: string) => void;
  onDeleteRoadmapItem: (id: string) => void;
  onCopyRoadmap: () => void;
}

const ROADMAP_STATUS_META: Record<
  RoadmapItemStatus,
  { label: string; className: string }
> = {
  idea: {
    label: 'Idee',
    className: 'kora-chip is-active'
  },
  planned: {
    label: 'Geplant',
    className: 'liquid-pill kora-muted'
  },
  done: {
    label: 'Erledigt',
    className: 'liquid-pill kora-muted opacity-60 line-through'
  }
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  cronSchedules,
  roadmap,
  isSendingCoach = false,
  isExportingBackup = false,
  hasPersonalLocalSeed,
  onClose,
  onUpdateSettings,
  onToggleCron,
  onRunCronNow,
  onAddCron,
  onTestNotification,
  onExportBackup,
  onImportBackup,
  onSwitchSeed,
  onAddRoadmapItem,
  onCycleRoadmapStatus,
  onDeleteRoadmapItem,
  onCopyRoadmap
}) => {
  const [apiKeyDraft, setApiKeyDraft] = useState(settings.geminiApiKey);
  const [savedKeyTick, setSavedKeyTick] = useState(false);
  const [showNewCron, setShowNewCron] = useState(false);
  const [cronName, setCronName] = useState('');
  const [cronTime, setCronTime] = useState('12:30');
  const [cronPrompt, setCronPrompt] = useState('');
  const [roadmapDraft, setRoadmapDraft] = useState('');
  const [copiedRoadmap, setCopiedRoadmap] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{
    persisted: boolean;
    hasNativeMirror: boolean;
    lastSavedAt: number | null;
  } | null>(null);

  useEffect(() => {
    setApiKeyDraft(settings.geminiApiKey);
    if (isOpen) {
      void getStoragePersistenceInfo().then(setStorageInfo);
    } else {
      setCopiedRoadmap(false);
    }
  }, [settings.geminiApiKey, isOpen]);

  if (!isOpen) return null;

  const handleSubmitRoadmap = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = roadmapDraft.trim();
    if (!trimmed) return;
    onAddRoadmapItem(trimmed);
    setRoadmapDraft('');
  };

  const handleCopyRoadmapClick = () => {
    onCopyRoadmap();
    setCopiedRoadmap(true);
    window.setTimeout(() => setCopiedRoadmap(false), 1800);
  };

  const handleSaveKey = () => {
    onUpdateSettings({ geminiApiKey: apiKeyDraft.trim() });
    setSavedKeyTick(true);
    setTimeout(() => setSavedKeyTick(false), 1800);
  };

  const handleCreateCron = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cronName.trim() || !cronPrompt.trim()) return;
    const [hh, mm] = cronTime.split(':').map((n) => Number(n) || 0);
    onAddCron({
      name: cronName.trim(),
      cronExpression: `${mm} ${hh} * * *`,
      timeLabel: `${cronTime} Täglich`,
      category: 'readiness',
      promptTemplate: cronPrompt.trim(),
      enabled: true
    });
    setCronName('');
    setCronPrompt('');
    setShowNewCron(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="liquid-glass-elevated kora-sheet rounded-3xl p-5 w-full max-w-md space-y-4 max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Kora Design &amp; Daten</h3>
            <p className="text-[11px] kora-muted">Look, Benachrichtigungen &amp; Coach</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Einstellungen schließen"
            className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme + C24 Background Theme Picker + Subtle Accent */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-4 text-xs">
          {/* Dark / Light Switch using Segmented */}
          <div className="space-y-1.5">
            <span className="font-semibold block">Modus</span>
            <Segmented
              options={[
                {
                  id: 'dark',
                  label: (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dunkel</span>
                    </>
                  )
                },
                {
                  id: 'light',
                  label: (
                    <>
                      <Sun className="w-3.5 h-3.5" />
                      <span>Hell</span>
                    </>
                  )
                }
              ]}
              value={settings.theme}
              onChange={(t) => onUpdateSettings({ theme: t })}
            />
          </div>

          {/* C24-Inspired Single Background Theme Grid */}
          <div className="space-y-2 pt-2 border-t kora-hairline-divider">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Hintergrund-Stil</span>
              <span className="text-[11px] kora-muted">Ruhige Grundfarbe</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BACKGROUND_THEMES.map((bg) => {
                const activeBg = (settings.backgroundTheme ?? 'neutral') === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onUpdateSettings({ backgroundTheme: bg.id })}
                    className={`relative rounded-2xl p-2.5 h-[72px] flex flex-col justify-between text-left cursor-pointer transition-transform active:scale-95 overflow-hidden border ${
                      activeBg
                        ? 'border-white/90 ring-1 ring-white/50'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                    style={{ background: bg.preview }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-white/95 leading-none">
                        {bg.label}
                      </span>
                      {activeBg && (
                        <span className="w-4 h-4 rounded-full bg-white text-[#0e0f10] flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-white/65 leading-none truncate">
                      {bg.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Restrained Accent Highlight */}
          <div className="space-y-2 pt-2 border-t kora-hairline-divider">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 kora-muted" />
                <span>Dezent-Akzent</span>
              </span>
              <span className="text-[11px] font-mono kora-muted uppercase">
                {settings.accentColor}
              </span>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {ACCENT_PALETTE.map((preset) => {
                const selected =
                  settings.accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateSettings({ accentColor: preset.hex })}
                    aria-label={preset.label}
                    title={preset.label}
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-90 border border-white/15 ${
                      selected
                        ? 'ring-2 ring-offset-2 ring-offset-transparent ring-current scale-105'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && (
                      <Check
                        className={`w-4 h-4 ${
                          preset.hex === '#e4e4e7' ? 'text-[#0e0f10]' : 'text-white drop-shadow'
                        }`}
                      />
                    )}
                  </button>
                );
              })}

              <label
                title="Eigene Farbe frei wählen"
                className="w-9 h-9 rounded-full liquid-pill flex items-center justify-center cursor-pointer hover:scale-105 transition overflow-hidden relative"
              >
                <input
                  type="color"
                  aria-label="Freie Akzentfarbe wählen"
                  value={settings.accentColor}
                  onChange={(e) => onUpdateSettings({ accentColor: e.target.value })}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <Plus className="w-4 h-4" />
              </label>
            </div>
          </div>

          {/* Kora Orbit brand mark preview */}
          <div className="pt-3 border-t kora-hairline-divider flex items-center gap-3">
            <KoraBadge size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-tight">Kora Orbit</p>
              <p className="text-[10px] kora-muted mt-0.5 leading-snug">
                Monochrom-Marke · nahtlos für Nothing OS Translucent Icons
              </p>
            </div>
          </div>
        </div>

        {/* System Notifications (Outside the App) */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 kora-muted" />
              <span>Push außerhalb der App</span>
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ notificationsEnabled: !settings.notificationsEnabled })
              }
              className={`min-h-[40px] px-3.5 rounded-full text-[11px] font-semibold cursor-pointer active:scale-95 transition ${
                settings.notificationsEnabled ? 'kora-chip is-active' : 'liquid-pill kora-muted'
              }`}
            >
              {settings.notificationsEnabled ? 'Aktiv' : 'Aus'}
            </button>
          </div>
          <p className="text-[11px] kora-muted leading-relaxed">
            Benachrichtigt dich am Satzpausen-Ende und bei Coach Check-ins zuverlässig auf dem
            Sperrbildschirm — auch wenn du in YouTube oder Spotify bist.
          </p>
          <button
            type="button"
            onClick={onTestNotification}
            className="w-full min-h-[46px] px-3.5 rounded-full liquid-pill font-semibold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition hover:opacity-90"
          >
            <Bell className="w-4 h-4 kora-muted" />
            <span>Test-Push senden</span>
          </button>

          <div className="pt-2.5 border-t kora-hairline-divider space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Workout Abschluss-Erinnerung</span>
              <span className="text-[11px] kora-muted">bei Inaktivität</span>
            </div>
            <Segmented
              size="sm"
              options={[
                { id: '30', label: '30 Min' },
                { id: '60', label: '60 Min' },
                { id: '0', label: 'Aus' }
              ]}
              value={String(settings.workoutFinishReminderMinutes ?? 30)}
              onChange={(val) =>
                onUpdateSettings({
                  workoutFinishReminderMinutes: Number(val) as 0 | 30 | 60
                })
              }
            />
          </div>
        </div>

        {/* Coach Automatisierungen (Cron Schedules moved from CoachView) */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 kora-muted" />
                <span>Coach Automatisierungen</span>
              </span>
              <p className="text-[10px] kora-muted mt-0.5">
                Proaktive Check-ins aus Health Connect &amp; Tagebuch
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewCron((v) => !v)}
              className="kora-chip is-active min-h-[38px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Cron</span>
            </button>
          </div>

          {showNewCron && (
            <form onSubmit={handleCreateCron} className="space-y-2 pt-1">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={cronName}
                  onChange={(e) => setCronName(e.target.value)}
                  placeholder="Titel (z. B. Mittagspuls)"
                  className="col-span-2 liquid-pill rounded-xl px-3 min-h-[40px] focus:outline-none"
                />
                <input
                  type="time"
                  value={cronTime}
                  onChange={(e) => setCronTime(e.target.value)}
                  className="liquid-pill rounded-xl px-2.5 min-h-[40px] focus:outline-none"
                />
              </div>
              <input
                type="text"
                required
                value={cronPrompt}
                onChange={(e) => setCronPrompt(e.target.value)}
                placeholder="Prompt für den proaktiven Coach..."
                className="w-full liquid-pill rounded-xl px-3 min-h-[40px] focus:outline-none"
              />
              <button
                type="submit"
                className="btn-accent w-full min-h-[44px] rounded-full font-semibold cursor-pointer active:scale-95 transition"
              >
                Cron-Job aktivieren
              </button>
            </form>
          )}

          <div className="divide-y kora-hairline-divider">
            {cronSchedules.map((job) => (
              <div key={job.id} className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold truncate">{job.name}</span>
                    <span className="text-[10px] font-mono kora-muted px-2 py-0.5 rounded-full liquid-pill shrink-0">
                      {job.timeLabel}
                    </span>
                  </div>
                  <p className="text-[10px] kora-muted truncate mt-0.5">
                    {job.lastSummary || job.promptTemplate}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunCronNow(job.id)}
                    disabled={isSendingCoach}
                    title="Jetzt proaktiv ausführen"
                    className="liquid-pill min-h-[40px] px-3 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer active:scale-95 transition disabled:opacity-45"
                  >
                    <Play className="w-3 h-3 text-accent fill-current" />
                    <span>Run</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleCron(job.id)}
                    className={`min-h-[40px] px-3 rounded-full text-[11px] font-semibold cursor-pointer active:scale-95 transition ${
                      job.enabled ? 'kora-chip is-active' : 'liquid-pill kora-muted'
                    }`}
                  >
                    {job.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Gemini API Key Section */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Gemini KI-Coach Key (nur lokal)</span>
            </span>
            <span className="text-[10px] kora-muted">{settings.geminiModel}</span>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIza... (optional)"
              className="flex-1 liquid-pill rounded-full px-3.5 min-h-[44px] text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveKey}
              className="min-h-[44px] px-4 rounded-full btn-accent font-semibold text-xs cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
            >
              {savedKeyTick ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <KoraLogo mono className="w-3.5 h-3.5" />
              )}
              <span>{savedKeyTick ? 'Gespeichert' : 'Save'}</span>
            </button>
          </div>
        </div>

        {/* Health Connect */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-accent" />
              <span>Google Health Connect Bridge</span>
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ healthConnectConnected: !settings.healthConnectConnected })
              }
              className={`min-h-[40px] px-3.5 rounded-full text-[11px] font-semibold cursor-pointer active:scale-95 transition ${
                settings.healthConnectConnected ? 'kora-chip is-active' : 'liquid-pill kora-muted'
              }`}
            >
              {settings.healthConnectConnected ? 'Aktiv' : 'Pausiert'}
            </button>
          </div>
          <p className="text-[11px] kora-muted leading-relaxed">
            Bereit für native Android Health Connect Sync (Schlaf, HRV, Ruhepuls, Schritte) und
            adaptive Web-Telemetrie.
          </p>
        </div>

        {/* Update-sicherer Speicher & Backup */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-accent" />
              <span>Update-sicherer Speicher</span>
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full kora-chip is-active">
              {storageInfo?.persisted || storageInfo?.hasNativeMirror ? 'Geschützt' : 'Aktiv'}
            </span>
          </div>
          <p className="text-[11px] kora-muted leading-relaxed">
            Dein Fortschritt liegt 3-fach gesichert in IndexedDB, Sync-Spiegel und nativem
            Android-Speicher. WebAPK-Reloads und direkte APK-Updates (ohne vorherige
            Deinstallation) behalten alle Gewichte, PRs und Pläne automatisch.
          </p>
          {storageInfo?.lastSavedAt && (
            <p className="text-[11px] kora-muted tabular-nums">
              Letzte Sicherung:{' '}
              {new Date(storageInfo.lastSavedAt).toLocaleTimeString('de-DE', {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </p>
          )}
        </div>

        {/* Backup & Seed Management */}
        <div className="space-y-2 text-xs">
          <button
            type="button"
            disabled={isExportingBackup}
            onClick={() => onExportBackup('save')}
            className="w-full liquid-pill min-h-[44px] py-2.5 px-3 rounded-full font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition disabled:opacity-50"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Vollständiges JSON-Backup speichern</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isExportingBackup}
              onClick={() => onExportBackup('share')}
              className="min-w-0 liquid-pill min-h-[44px] py-2 px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition disabled:opacity-50 text-center leading-tight"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>In Drive / Apps teilen</span>
            </button>

            <label className="min-w-0 liquid-pill min-h-[44px] py-2 px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition text-center leading-tight">
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>JSON-Backup laden</span>
              <input
                type="file"
                accept=".json,application/json,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onImportBackup(file);
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {hasPersonalLocalSeed && (
              <button
                type="button"
                onClick={() => onSwitchSeed('personal')}
                className="min-h-[44px] py-2.5 px-3 rounded-full kora-chip is-active flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>Silas Seed laden</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSwitchSeed('demo')}
              className={`min-h-[44px] py-2.5 px-3 rounded-full liquid-pill font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition ${
                hasPersonalLocalSeed ? '' : 'col-span-2'
              }`}
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>Portfolio Demo laden</span>
            </button>
          </div>
        </div>

        {/* Dynamic Roadmap & Ideas */}
        <div className="p-3.5 rounded-2xl liquid-pill space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5 min-w-0">
              <Compass className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">Roadmap &amp; Ideen</span>
            </span>
            <button
              type="button"
              onClick={handleCopyRoadmapClick}
              className="liquid-pill min-h-[32px] px-2.5 rounded-full text-[10px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition shrink-0"
            >
              {copiedRoadmap ? (
                <>
                  <Check className="w-3 h-3 text-accent" />
                  <span>Kopiert</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Kopieren</span>
                </>
              )}
            </button>
          </div>

          <form onSubmit={handleSubmitRoadmap} className="flex gap-2">
            <input
              type="text"
              value={roadmapDraft}
              onChange={(e) => setRoadmapDraft(e.target.value)}
              placeholder="Neue Idee oder Bug notieren..."
              className="flex-1 min-w-0 liquid-pill rounded-full px-3.5 min-h-[42px] text-xs focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Zur Roadmap hinzufügen"
              className="min-h-[42px] w-[42px] shrink-0 rounded-full btn-accent font-semibold flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {roadmap.length === 0 ? (
            <p className="text-[11px] kora-muted py-1">
              Noch keine Einträge — notiere oben direkt deine nächste Idee.
            </p>
          ) : (
            <div className="space-y-2 divide-y kora-hairline-divider">
              {roadmap.map((item) => {
                const statusMeta = ROADMAP_STATUS_META[item.status] ?? ROADMAP_STATUS_META.idea;
                const isDone = item.status === 'done';
                return (
                  <div
                    key={item.id}
                    className="pt-2 first:pt-0 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-semibold break-words leading-snug ${
                          isDone ? 'line-through opacity-60' : ''
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.desc && (
                        <p className="text-[10px] kora-muted break-words mt-0.5 leading-snug">
                          {item.desc}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCycleRoadmapStatus(item.id)}
                        title="Status wechseln (Idee / Geplant / Erledigt)"
                        className={`min-h-[32px] px-2.5 rounded-full text-[10px] font-semibold cursor-pointer active:scale-95 transition ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRoadmapItem(item.id)}
                        aria-label={`Eintrag „${item.title}“ löschen`}
                        className="min-w-[32px] min-h-[32px] rounded-full liquid-pill kora-muted flex items-center justify-center cursor-pointer active:scale-95 transition hover:text-[var(--kora-text)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[10px] kora-muted leading-snug pt-0.5">
            Tippe auf Status zum Wechseln • Wird lokal &amp; im JSON-Backup gespeichert.
          </p>
        </div>
      </div>
    </div>
  );
};
