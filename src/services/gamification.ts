import { Exercise, WorkoutSessionRecord } from '../types/kora';

export interface ExerciseChartPoint {
  dateShort: string;
  fullDate: string;
  gym: string;
  maxWeight: number;
  estimated1RM: number;
  volumeKg: number;
  sets: number;
  isPR: boolean;
}

export type ExerciseTierLabel = 'Aufbau' | 'Im Flow' | 'Peak-Jäger' | 'PR-Modus';

export interface ExerciseAnalytics {
  points: ExerciseChartPoint[];
  allTimePR: number;
  currentWeight: number;
  best1RM: number;
  bestVolumeKg: number;
  sessionsCount: number;
  trendPercent: number;
  peakRatioPct: number;
  tierLabel: ExerciseTierLabel;
  nextMilestoneKg: number;
  milestoneLabel: string;
  prSession: { dateLabel: string; gym: string; maxWeight: number } | null;
}

export interface GamificationStats {
  totalSessions: number;
  weeklyStreak: number;
  totalTonnes: number;
  totalPRs: number;
  level: number;
  rankTitle: string;
  nextLevelProgressPct: number;
}

export type MotivationKind =
  | 'set_done'
  | 'exercise_done'
  | 'halfway'
  | 'new_pr'
  | 'session_start'
  | 'session_complete';

export function computeEstimated1RM(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  if (!Number.isFinite(reps) || reps <= 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function thinAxisIndices(length: number, maxTicks: number = 4): number[] {
  if (length <= 0) return [];
  if (length <= maxTicks) {
    return Array.from({ length }, (_, i) => i);
  }
  const safeMax = Math.max(2, maxTicks);
  const indices = new Set<number>([0, length - 1]);
  const step = (length - 1) / (safeMax - 1);
  for (let i = 1; i < safeMax - 1; i++) {
    indices.add(Math.round(i * step));
  }
  return Array.from(indices).sort((a, b) => a - b);
}

function formatShortDate(timestamp: number): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

export function computeExerciseAnalytics(
  exercise: Exercise,
  history: WorkoutSessionRecord[]
): ExerciseAnalytics {
  const normalizedName = exercise.name.toLowerCase().trim();
  const matchedEntries: Array<{
    session: WorkoutSessionRecord;
    item: WorkoutSessionRecord['summary'][number];
  }> = [];

  for (const session of history) {
    const match = session.summary.find(
      (item) =>
        item.exerciseId === exercise.id ||
        item.name.toLowerCase().trim() === normalizedName
    );
    if (match) {
      matchedEntries.push({ session, item: match });
    }
  }

  matchedEntries.sort((a, b) => a.session.completedAt - b.session.completedAt);

  let runningPeak = 0;
  const points: ExerciseChartPoint[] = matchedEntries.map(({ session, item }) => {
    const isChronoPR = item.maxWeight > runningPeak && runningPeak > 0;
    if (item.maxWeight > runningPeak) {
      runningPeak = item.maxWeight;
    }
    const e1rm =
      item.estimated1RM ?? computeEstimated1RM(item.maxWeight, item.bestSetReps ?? 10);
    return {
      dateShort: formatShortDate(session.completedAt) || session.dateLabel.slice(0, 6),
      fullDate: session.dateLabel,
      gym: session.gym,
      maxWeight: item.maxWeight,
      estimated1RM: e1rm,
      volumeKg: Math.round(item.volumeKg),
      sets: item.sets,
      isPR: Boolean(item.isNewPR || isChronoPR)
    };
  });

  const currentWeight = Math.max(...exercise.sets.map((s) => s.weight), 0);
  const currentBestSet = exercise.sets.reduce(
    (best, s) => (s.weight > best.weight ? s : best),
    exercise.sets[0] ?? { weight: 0, reps: 10 }
  );

  if (points.length === 0 && currentWeight > 0) {
    points.push({
      dateShort: 'Heute',
      fullDate: 'Aktuelles Arbeitsgewicht',
      gym: Object.keys(exercise.gymSettings)[0] ?? 'Studio',
      maxWeight: currentWeight,
      estimated1RM: computeEstimated1RM(currentWeight, currentBestSet?.reps ?? 10),
      volumeKg: Math.round(
        exercise.sets.reduce((acc, s) => acc + s.weight * s.reps, 0)
      ),
      sets: exercise.sets.length,
      isPR: false
    });
  }

  const historyMax = matchedEntries.reduce(
    (max, e) => Math.max(max, e.item.maxWeight),
    0
  );
  const allTimePR = Math.max(exercise.topWeight ?? 0, historyMax, 0);
  const best1RM = Math.max(
    ...points.map((p) => p.estimated1RM),
    computeEstimated1RM(currentWeight, currentBestSet?.reps ?? 10),
    0
  );
  const bestVolumeKg = Math.max(...points.map((p) => p.volumeKg), 0);
  const sessionsCount = matchedEntries.length;

  let trendPercent = 0;
  if (points.length >= 2 && points[0].maxWeight > 0) {
    const first = points[0].maxWeight;
    const latest = points[points.length - 1].maxWeight;
    trendPercent = Math.round(((latest - first) / first) * 100);
  }

  const peakRatioPct =
    allTimePR > 0 ? Math.min(100, Math.round((currentWeight / allTimePR) * 100)) : 0;

  let tierLabel: ExerciseTierLabel = 'Aufbau';
  if ((allTimePR > 0 && currentWeight >= allTimePR) || points[points.length - 1]?.isPR) {
    tierLabel = 'PR-Modus';
  } else if (peakRatioPct >= 85) {
    tierLabel = 'Peak-Jäger';
  } else if (peakRatioPct >= 65) {
    tierLabel = 'Im Flow';
  }

  let nextMilestoneKg = Math.round((currentWeight + 2.5) * 2) / 2;
  let milestoneLabel = `Nächster Schritt: ${nextMilestoneKg} kg sauber bewegen`;
  if (allTimePR > currentWeight) {
    const gap = Math.round((allTimePR - currentWeight) * 10) / 10;
    if (gap <= 5) {
      nextMilestoneKg = allTimePR;
      milestoneLabel = `Nur noch +${gap} kg bis zu deinem All-Time PR (${allTimePR} kg)!`;
    } else {
      milestoneLabel = `Nächster Meilenstein: ${nextMilestoneKg} kg (${peakRatioPct}% vom ${allTimePR} kg Peak)`;
    }
  } else if (currentWeight > 0) {
    milestoneLabel = `Neuer PR-Bereich! Nächstes Ziel: ${nextMilestoneKg} kg`;
  }

  let prSession: { dateLabel: string; gym: string; maxWeight: number } | null = null;
  if (matchedEntries.length > 0) {
    const bestEntry = matchedEntries.reduce((best, curr) =>
      curr.item.maxWeight >= best.item.maxWeight ? curr : best
    );
    prSession = {
      dateLabel: bestEntry.session.dateLabel,
      gym: bestEntry.session.gym,
      maxWeight: bestEntry.item.maxWeight
    };
  } else if (exercise.topWeight) {
    prSession = {
      dateLabel: exercise.topSummary || 'Bisheriger All-Time Peak',
      gym: Object.keys(exercise.gymSettings)[0] || 'Studio',
      maxWeight: exercise.topWeight
    };
  }

  return {
    points,
    allTimePR,
    currentWeight,
    best1RM,
    bestVolumeKg,
    sessionsCount,
    trendPercent,
    peakRatioPct,
    tierLabel,
    nextMilestoneKg,
    milestoneLabel,
    prSession
  };
}

function getMondayStartMs(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function computeGamificationStats(
  history: WorkoutSessionRecord[],
  exercises: Exercise[],
  now: number = Date.now()
): GamificationStats {
  const totalSessions = history.length;
  const totalTonnes =
    Math.round((history.reduce((acc, h) => acc + h.totalVolumeKg, 0) / 1000) * 10) / 10;

  let historyPRs = 0;
  for (const h of history) {
    for (const item of h.summary) {
      if (item.isNewPR) historyPRs += 1;
    }
  }
  const activePeaks = exercises.filter(
    (ex) => ex.topWeight !== null && Math.max(...ex.sets.map((s) => s.weight), 0) >= ex.topWeight
  ).length;
  const totalPRs = Math.max(historyPRs, activePeaks);

  // Weekly streak across consecutive Monday-Sunday buckets
  const weekStarts = new Set(history.map((h) => getMondayStartMs(h.completedAt)));
  const currentWeek = getMondayStartMs(now);
  const oneWeekMs = 7 * 86_400_000;
  let cursor = weekStarts.has(currentWeek) ? currentWeek : currentWeek - oneWeekMs;
  let weeklyStreak = 0;
  while (weekStarts.has(cursor)) {
    weeklyStreak += 1;
    cursor -= oneWeekMs;
  }

  const xp = totalSessions * 10 + totalPRs * 5;
  const level = Math.max(1, 1 + Math.floor(xp / 30));
  const nextLevelProgressPct = Math.round(((xp % 30) / 30) * 100);

  const rankTitles = [
    'Core Starter',
    'Studio-Routine',
    'Eisen-Fokus',
    'Kraft-Athlet',
    'Peak-Jäger',
    'Kora Titan'
  ];
  const rankTitle = rankTitles[Math.min(rankTitles.length - 1, level - 1)];

  return {
    totalSessions,
    weeklyStreak,
    totalTonnes,
    totalPRs,
    level,
    rankTitle,
    nextLevelProgressPct
  };
}

const MOTIVATION_POOL: Record<MotivationKind, string[]> = {
  session_start: [
    'Fokus an, Handy weg — jeder saubere Satz zählt.',
    'Stark, dass du da bist. Starte kontrolliert ins erste Gewicht!',
    'Warm machen, tief durchatmen und den ersten Reiz setzen.',
    'Heute baust du das Fundament für nächste Woche.',
    'Dein Körper erinnert sich — hol dir heute ein starkes Gefühl!',
    'Volle Konzentration auf Technik und Spannung im Zielmuskel.'
  ],
  set_done: [
    'Sauberer Satz! Jetzt kurz durchatmen und frische Energie sammeln.',
    'Stark durchgezogen — die Pause gehört der Regeneration.',
    'Stabiler Reiz! Genau diese Konstanz bringt dich nach vorn.',
    'Check! Trink einen Schluck Wasser und bleib im Tunnel.',
    'Kontrollierte Wiederholungen zahlen sich doppelt aus.',
    'Richtig guter Fokus — der nächste Satz wird noch solider!',
    'Maschine läuft! Spannung halten und im eigenen Tempo bleiben.'
  ],
  halfway: [
    'Halbzeit geknackt! Die zweite Hälfte gehört deinem Mindset.',
    'Über 50% der Session im Kasten — Tempo halten, sauber bleiben!',
    'Starker Flow! Mehr als die Hälfte hast du bereits abgeliefert.',
    'Bergfest im Training — jetzt die wichtigsten Arbeitssätze sichern!',
    'Richtig gutes Pacing heute. Weiter Schritt für Schritt!',
    'Die Basis steht — jetzt kommt der Feinschliff für heute.'
  ],
  exercise_done: [
    'Übung komplett abgehakt! Nächster Baustein wartet.',
    'Starkes Finish bei dieser Übung — weiter zur nächsten Station!',
    'Volles Pensum erledigt! Kurz lockern und Fokus neu ausrichten.',
    'Sauber abgeräumt! Wieder ein Haken mehr in deiner Progression.',
    'Alle Sätze im Sack — top Disziplin an diesem Gerät!',
    'Übung gemeistert! Dein ZNS und deine Muskeln danken dir.'
  ],
  new_pr: [
    'NEUER PR! Stärker als je zuvor — feier diesen Moment!',
    'Bestmarke geknackt! Dein Progress zahlt sich sichtbar aus!',
    'All-Time Peak übertroffen — absolut stark abgeliefert!',
    'Neuer Rekord im Kasten! Das ist pures Momentum!',
    'Wahnsinn! Neues Top-Gewicht sauber bewegt!',
    'PR-Alarm! Du verschiebst gerade deine eigene Grenze nach oben.'
  ],
  session_complete: [
    'Training im Kasten! Konfetti verdient — erhol dich gut!',
    'Starke Session abgeliefert! Regeneration startet ab jetzt.',
    'Geschafft! Jedes beendete Training macht dich spürbar belastbarer.',
    'Voll durchgezogen! Proteine, Wasser und Ruhe für maximale Adaption.',
    'Feierabend im Studio! Deine Progression wurde sauber gespeichert.',
    'Top Leistung heute — dein nächstes Ich dankt dir dafür!'
  ]
};

export function pickNextMotivation(
  kind: MotivationKind,
  context?: { exerciseName?: string; weight?: number },
  lastMessage?: string
): string {
  const pool = MOTIVATION_POOL[kind];
  const filtered = lastMessage ? pool.filter((m) => m !== lastMessage) : pool;
  const candidates = filtered.length > 0 ? filtered : pool;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];

  if (kind === 'new_pr' && context?.exerciseName && context?.weight) {
    return `${picked} (${context.exerciseName}: ${context.weight} kg)`;
  }
  return picked;
}
