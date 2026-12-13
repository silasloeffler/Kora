import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import Dexie, { type Table } from 'dexie';
import { writeSyncLogoVariant } from '../components/KoraLogo';
import { DEMO_SEED } from '../data/demoSeed';
import {
  ActiveWorkoutState,
  BackgroundTheme,
  Exercise,
  KoraSnapshot,
  LogoVariant,
  WorkoutSessionExerciseSummary
} from '../types/kora';

export const CURRENT_SCHEMA_VERSION = 2;

const ACTIVE_SESSION_LS_KEY = 'kora_active_workout_v1';
const SNAPSHOT_BACKUP_LS_KEY = 'kora_snapshot_backup_v2';
const LAST_SAVED_LS_KEY = 'kora_last_saved_v2';
const NATIVE_MIRROR_KEY = 'kora_snapshot_mirror_v2';
const THEME_LS_KEY = 'kora_theme_v1';
const BG_THEME_LS_KEY = 'kora_bg_theme_v1';
const ACCENT_LS_KEY = 'kora_accent_v1';
const VALID_BG_THEMES: ReadonlySet<string> = new Set([
  'neutral',
  'oled',
  'slate',
  'emerald',
  'ocean',
  'plum'
]);

export function normalizeBackgroundTheme(value?: string | null): BackgroundTheme {
  return value && VALID_BG_THEMES.has(value) ? (value as BackgroundTheme) : 'neutral';
}

interface SnapshotRow {
  id: string;
  snapshot: KoraSnapshot;
  updatedAt: number;
}

class KoraDatabase extends Dexie {
  snapshots!: Table<SnapshotRow, string>;

  constructor() {
    super('KoraWellnessCoreDB');
    this.version(1).stores({
      snapshots: 'id, updatedAt'
    });
  }
}

export const koraDb = new KoraDatabase();

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function cloneSnapshot(snapshot: KoraSnapshot): KoraSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as KoraSnapshot;
}

export function mergeActiveWorkoutRecovery(
  base: ActiveWorkoutState,
  candidate: ActiveWorkoutState | null
): ActiveWorkoutState {
  if (!candidate) return base;
  if (candidate.lastUpdatedAt > base.lastUpdatedAt) {
    return {
      ...base,
      ...candidate
    };
  }
  return base;
}

function normalizeExerciseNameKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

function parseLeadingWeight(value: string | undefined): number {
  if (!value) return 0;
  const match = value.replace(',', '.').match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) || 0 : 0;
}

/**
 * Merges exercises that share the same normalized name (e.g. legacy studio
 * duplicates) into a single canonical exercise, always keeping the highest
 * topWeight, highest per-set weight, and unified notes/history references.
 */
export function deduplicateExercisesKeepingHighest(snapshot: KoraSnapshot): KoraSnapshot {
  const groups = new Map<string, Exercise[]>();
  const orderedKeys: string[] = [];

  for (const ex of snapshot.exercises) {
    const key = normalizeExerciseNameKey(ex.name);
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = [];
      groups.set(key, bucket);
      orderedKeys.push(key);
    }
    bucket.push(ex);
  }

  let hasDuplicates = false;
  for (const bucket of groups.values()) {
    if (bucket.length > 1) {
      hasDuplicates = true;
      break;
    }
  }
  if (!hasDuplicates) return snapshot;

  const idRemap = new Map<string, string>();
  const dedupedExercises: Exercise[] = [];

  for (const key of orderedKeys) {
    const bucket = groups.get(key)!;
    const primary = bucket[0];
    if (bucket.length === 1) {
      dedupedExercises.push(primary);
      continue;
    }

    for (let i = 1; i < bucket.length; i++) {
      idRemap.set(bucket[i].id, primary.id);
    }

    const peakValues = bucket
      .map((item) => item.topWeight)
      .filter((w): w is number => typeof w === 'number' && Number.isFinite(w));
    const mergedTopWeight = peakValues.length > 0 ? Math.max(...peakValues) : null;

    const maxSetCount = Math.max(0, ...bucket.map((item) => item.sets.length));
    const mergedSets = Array.from({ length: maxSetCount }, (_, idx) => {
      const candidates = bucket
        .map((item) => item.sets[idx])
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      const bestSet = candidates.reduce(
        (best, curr) => ((curr.weight || 0) > (best.weight || 0) ? curr : best),
        candidates[0]
      );
      return {
        ...bestSet,
        id: primary.sets[idx]?.id ?? bestSet.id,
        done: candidates.some((s) => s.done)
      };
    });

    const mergedGymSettings: Record<string, string> = {};
    for (const item of bucket) {
      for (const [k, v] of Object.entries(item.gymSettings ?? {})) {
        if (v && v.trim() && !mergedGymSettings[k]) {
          mergedGymSettings[k] = v;
        }
      }
    }

    const bestTargetWeight = bucket.reduce((best, item) => {
      return parseLeadingWeight(item.targetWeight) > parseLeadingWeight(best)
        ? item.targetWeight
        : best;
    }, primary.targetWeight);

    dedupedExercises.push({
      ...primary,
      topWeight: mergedTopWeight,
      targetWeight: bestTargetWeight,
      gymSettings: mergedGymSettings,
      sets: mergedSets
    });
  }

  const remapUniqueIds = (ids: string[] | undefined): string[] | undefined => {
    if (!Array.isArray(ids)) return ids;
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of ids) {
      const mapped = idRemap.get(id) ?? id;
      if (!seen.has(mapped)) {
        seen.add(mapped);
        out.push(mapped);
      }
    }
    return out;
  };

  snapshot.exercises = dedupedExercises;

  snapshot.plans = snapshot.plans.map((plan) => {
    const nextIds = remapUniqueIds(plan.exerciseIds) ?? [];
    let nextConfigs = plan.exerciseConfigs;
    if (plan.exerciseConfigs) {
      nextConfigs = {};
      for (const [exId, cfg] of Object.entries(plan.exerciseConfigs)) {
        const mapped = idRemap.get(exId) ?? exId;
        if (!nextConfigs[mapped]) {
          nextConfigs[mapped] = cfg;
        }
      }
    }
    return {
      ...plan,
      exerciseIds: nextIds,
      exerciseConfigs: nextConfigs
    };
  });

  snapshot.activeWorkout.sessionExerciseIds = remapUniqueIds(
    snapshot.activeWorkout.sessionExerciseIds
  );
  snapshot.activeWorkout.removedInSessionIds = remapUniqueIds(
    snapshot.activeWorkout.removedInSessionIds
  );
  if (snapshot.activeWorkout.focusedExerciseId) {
    snapshot.activeWorkout.focusedExerciseId =
      idRemap.get(snapshot.activeWorkout.focusedExerciseId) ??
      snapshot.activeWorkout.focusedExerciseId;
  }

  snapshot.history = snapshot.history.map((record) => {
    const byId = new Map<string, WorkoutSessionExerciseSummary>();
    for (const item of record.summary) {
      const mappedId = idRemap.get(item.exerciseId) ?? item.exerciseId;
      const existing = byId.get(mappedId);
      if (!existing) {
        byId.set(mappedId, { ...item, exerciseId: mappedId });
      } else {
        byId.set(mappedId, {
          ...existing,
          sets: existing.sets + item.sets,
          maxWeight: Math.max(existing.maxWeight, item.maxWeight),
          volumeKg: existing.volumeKg + item.volumeKg,
          bestSetReps:
            item.maxWeight >= existing.maxWeight
              ? (item.bestSetReps ?? existing.bestSetReps)
              : existing.bestSetReps,
          estimated1RM: Math.max(existing.estimated1RM ?? 0, item.estimated1RM ?? 0) || undefined,
          isNewPR: Boolean(existing.isNewPR || item.isNewPR)
        });
      }
    }
    return {
      ...record,
      summary: Array.from(byId.values())
    };
  });

  return snapshot;
}

export function migrateSnapshot(raw: Partial<KoraSnapshot>): KoraSnapshot {
  const defaults = cloneSnapshot(DEMO_SEED);
  const exercises = Array.isArray(raw.exercises) ? raw.exercises : defaults.exercises;
  const plans = Array.isArray(raw.plans) ? raw.plans : defaults.plans;
  const exerciseIdSet = new Set(exercises.map((e) => e.id));

  const rawActive = (raw.activeWorkout ?? {}) as Partial<ActiveWorkoutState>;
  const activePlanId =
    rawActive.activePlanId !== undefined
      ? rawActive.activePlanId
      : plans[0]?.id ?? defaults.activeWorkout.activePlanId;
  const matchedPlan = activePlanId ? plans.find((p) => p.id === activePlanId) : undefined;

  const sessionExerciseIds = Array.isArray(rawActive.sessionExerciseIds)
    ? rawActive.sessionExerciseIds.filter((id) => exerciseIdSet.has(id))
    : matchedPlan
      ? matchedPlan.exerciseIds.filter((id) => exerciseIdSet.has(id))
      : [];

  const removedInSessionIds = Array.isArray(rawActive.removedInSessionIds)
    ? rawActive.removedInSessionIds.filter((id) => exerciseIdSet.has(id))
    : [];

  const rawSettings = (raw.settings ?? {}) as Partial<KoraSnapshot['settings']>;
  const reminderMin = rawSettings.workoutFinishReminderMinutes;
  const normalizedReminder: 0 | 30 | 60 =
    reminderMin === 0 || reminderMin === 30 || reminderMin === 60 ? reminderMin : 30;

  const rawLastActivity = rawActive.lastActivityAt ?? rawActive.startedAt ?? 0;
  const isStaleSession =
    rawActive.isWorkoutActive === true &&
    (!rawLastActivity || Date.now() - rawLastActivity > 3 * 3600_000);

  const normalizedCoachMessages =
    Array.isArray(raw.coachMessages) && raw.coachMessages.some((m) => m.role === 'user')
      ? raw.coachMessages
      : [];

  return deduplicateExercisesKeepingHighest({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exercises,
    plans,
    history: Array.isArray(raw.history) ? raw.history : defaults.history,
    journal: Array.isArray(raw.journal) ? raw.journal : defaults.journal,
    healthMetrics: Array.isArray(raw.healthMetrics) ? raw.healthMetrics : defaults.healthMetrics,
    coachMessages: normalizedCoachMessages,
    cronSchedules: Array.isArray(raw.cronSchedules) ? raw.cronSchedules : defaults.cronSchedules,
    roadmap: Array.isArray(raw.roadmap) ? raw.roadmap : defaults.roadmap,
    activeWorkout: {
      ...defaults.activeWorkout,
      ...rawActive,
      isWorkoutActive: isStaleSession ? false : (rawActive.isWorkoutActive ?? defaults.activeWorkout.isWorkoutActive),
      startedAt: isStaleSession ? null : (rawActive.startedAt ?? defaults.activeWorkout.startedAt),
      restTimerTargetEndTime: isStaleSession
        ? null
        : (rawActive.restTimerTargetEndTime ?? defaults.activeWorkout.restTimerTargetEndTime),
      restTimerPausedRemaining: isStaleSession
        ? null
        : (rawActive.restTimerPausedRemaining ?? defaults.activeWorkout.restTimerPausedRemaining),
      activePlanId,
      sessionName:
        rawActive.sessionName ??
        matchedPlan?.name ??
        (activePlanId === null ? 'Freie Session' : 'Aktuelle Session'),
      sessionExerciseIds,
      removedInSessionIds,
      lastActivityAt: isStaleSession
        ? null
        : (rawActive.lastActivityAt ?? rawActive.startedAt ?? null),
      finishReminderNotifiedAt: isStaleSession
        ? null
        : (rawActive.finishReminderNotifiedAt ?? null)
    },
    settings: {
      ...defaults.settings,
      ...rawSettings,
      backgroundTheme: normalizeBackgroundTheme(rawSettings.backgroundTheme),
      workoutFinishReminderMinutes: normalizedReminder
    }
  });
}

export function readSyncActiveWorkout(): ActiveWorkoutState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveWorkoutState;
    if (typeof parsed.isWorkoutActive !== 'boolean') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSyncActiveWorkout(activeWorkout: ActiveWorkoutState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_SESSION_LS_KEY, JSON.stringify(activeWorkout));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function readSyncTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  try {
    const t = window.localStorage.getItem(THEME_LS_KEY);
    return t === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function writeSyncTheme(theme: 'dark' | 'light'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_LS_KEY, theme);
  } catch {
    // Ignore
  }
}

export function writeSyncBackgroundTheme(bgTheme?: BackgroundTheme): void {
  const safe = normalizeBackgroundTheme(bgTheme);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BG_THEME_LS_KEY, safe);
    } catch {
      // Ignore
    }
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    try {
      document.documentElement.dataset.bgTheme = safe;
    } catch {
      // Ignore
    }
  }
}

export function writeSyncAccent(accentColor: string): void {
  if (typeof window === 'undefined') return;
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#e4e4e7';
  try {
    window.localStorage.setItem(ACCENT_LS_KEY, safeColor);
    document.documentElement.style.setProperty('--kora-accent', safeColor);
  } catch {
    // Ignore
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted()
          : false;
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore in unsupported runtimes
  }
  return false;
}

export async function getStoragePersistenceInfo(): Promise<{
  persisted: boolean;
  hasNativeMirror: boolean;
  lastSavedAt: number | null;
}> {
  let persisted = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = false;
  }

  let hasNativeMirror = false;
  if (isNativePlatform()) {
    try {
      const res = await Preferences.get({ key: NATIVE_MIRROR_KEY });
      hasNativeMirror = Boolean(res.value);
    } catch {
      hasNativeMirror = false;
    }
  }

  let lastSavedAt: number | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LAST_SAVED_LS_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          lastSavedAt = parsed;
        }
      }
    } catch {
      // Ignore
    }
  }

  return { persisted, hasNativeMirror, lastSavedAt };
}

export async function fetchPersonalSeedIfPresent(): Promise<KoraSnapshot | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const response = await fetch('/personal-seed.local.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await response.json()) as Partial<KoraSnapshot>;
    if (!Array.isArray(data.exercises) || !Array.isArray(data.plans)) return null;
    return migrateSnapshot(data);
  } catch {
    return null;
  }
}

function applyEnvDefaults(snapshot: KoraSnapshot): KoraSnapshot {
  const envApiKey =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY
      ? String(import.meta.env.VITE_GEMINI_API_KEY)
      : '';
  if (envApiKey && !snapshot.settings.geminiApiKey) {
    snapshot.settings.geminiApiKey = envApiKey;
  }
  const defaultLogoVariant: LogoVariant = 'orbit';
  snapshot.settings.accentColor = snapshot.settings.accentColor || '#fa2d48';
  snapshot.settings.logoVariant = snapshot.settings.logoVariant || defaultLogoVariant;
  snapshot.settings.workoutFinishReminderMinutes =
    snapshot.settings.workoutFinishReminderMinutes ?? 30;
  return snapshot;
}

function readLocalStorageSnapshotMirror(): { snapshot: Partial<KoraSnapshot>; updatedAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_BACKUP_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { snapshot?: Partial<KoraSnapshot>; updatedAt?: number };
    if (!parsed?.snapshot || !Array.isArray(parsed.snapshot.exercises)) return null;
    return {
      snapshot: parsed.snapshot,
      updatedAt: Number(parsed.updatedAt) || parsed.snapshot.activeWorkout?.lastUpdatedAt || 0
    };
  } catch {
    return null;
  }
}

async function readNativeSnapshotMirror(): Promise<{ snapshot: Partial<KoraSnapshot>; updatedAt: number } | null> {
  if (!isNativePlatform()) return null;
  try {
    const res = await Preferences.get({ key: NATIVE_MIRROR_KEY });
    if (!res.value) return null;
    const parsed = JSON.parse(res.value) as { snapshot?: Partial<KoraSnapshot>; updatedAt?: number };
    if (!parsed?.snapshot || !Array.isArray(parsed.snapshot.exercises)) return null;
    return {
      snapshot: parsed.snapshot,
      updatedAt: Number(parsed.updatedAt) || parsed.snapshot.activeWorkout?.lastUpdatedAt || 0
    };
  } catch {
    return null;
  }
}

export async function loadInitialSnapshot(): Promise<{
  snapshot: KoraSnapshot;
  recoveredActiveWorkout: boolean;
}> {
  void requestPersistentStorage();

  const candidates: Array<{ snapshot: Partial<KoraSnapshot>; updatedAt: number }> = [];

  try {
    const existing = await koraDb.snapshots.get('primary');
    if (existing?.snapshot) {
      candidates.push({
        snapshot: existing.snapshot,
        updatedAt: existing.updatedAt || existing.snapshot.activeWorkout?.lastUpdatedAt || 0
      });
    }
  } catch {
    // Fallback to mirror layers if IndexedDB is temporarily blocked
  }

  const [nativeMirror, lsMirror] = await Promise.all([
    readNativeSnapshotMirror(),
    Promise.resolve(readLocalStorageSnapshotMirror())
  ]);
  if (nativeMirror) candidates.push(nativeMirror);
  if (lsMirror) candidates.push(lsMirror);

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.updatedAt - a.updatedAt);
    const chosen = candidates[0];
    const snap = applyEnvDefaults(migrateSnapshot(cloneSnapshot(chosen.snapshot as KoraSnapshot)));
    const syncActive = readSyncActiveWorkout();
    snap.activeWorkout = mergeActiveWorkoutRecovery(snap.activeWorkout, syncActive);
    writeSyncTheme(snap.settings.theme);
    writeSyncBackgroundTheme(snap.settings.backgroundTheme);
    writeSyncAccent(snap.settings.accentColor);
    writeSyncLogoVariant(snap.settings.logoVariant);
    return {
      snapshot: snap,
      recoveredActiveWorkout: snap.activeWorkout.isWorkoutActive
    };
  }

  const personal = await fetchPersonalSeedIfPresent();
  const initial = applyEnvDefaults(migrateSnapshot(cloneSnapshot(personal ?? DEMO_SEED)));
  await persistSnapshot(initial);

  return {
    snapshot: initial,
    recoveredActiveWorkout: initial.activeWorkout.isWorkoutActive
  };
}

export async function persistSnapshot(snapshot: KoraSnapshot): Promise<void> {
  const now = Date.now();
  writeSyncActiveWorkout(snapshot.activeWorkout);
  writeSyncTheme(snapshot.settings.theme);
  writeSyncBackgroundTheme(snapshot.settings.backgroundTheme);
  writeSyncAccent(snapshot.settings.accentColor);
  writeSyncLogoVariant(snapshot.settings.logoVariant);

  // Layer 3: Synchronous localStorage mirror (also backs up WebAPK / WebView state)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAST_SAVED_LS_KEY, String(now));
      window.localStorage.setItem(
        SNAPSHOT_BACKUP_LS_KEY,
        JSON.stringify({ snapshot, updatedAt: now })
      );
    } catch {
      // Ignore quota exceeded errors cleanly
    }
  }

  // Layer 1: Primary IndexedDB persistence
  try {
    await koraDb.snapshots.put({
      id: 'primary',
      snapshot,
      updatedAt: now
    });
  } catch {
    // Non-fatal fallback
  }

  // Layer 2: Native Android SharedPreferences mirror via Capacitor Preferences
  if (isNativePlatform()) {
    try {
      await Preferences.set({
        key: NATIVE_MIRROR_KEY,
        value: JSON.stringify({ snapshot, updatedAt: now })
      });
    } catch {
      // Non-fatal fallback
    }
  }
}

export async function switchSeedProfile(source: 'personal' | 'demo'): Promise<KoraSnapshot> {
  let next: KoraSnapshot;
  if (source === 'personal') {
    const personal = await fetchPersonalSeedIfPresent();
    next = migrateSnapshot(cloneSnapshot(personal ?? DEMO_SEED));
  } else {
    next = migrateSnapshot(cloneSnapshot(DEMO_SEED));
  }
  applyEnvDefaults(next);
  writeSyncLogoVariant(next.settings.logoVariant);
  await persistSnapshot(next);
  return next;
}

export function exportSnapshotToJson(snapshot: KoraSnapshot): string {
  const safeCopy = cloneSnapshot(snapshot);
  // Strip API key from exported backup by default for safety
  safeCopy.settings.geminiApiKey = '';
  return JSON.stringify(safeCopy, null, 2);
}

export function parseImportedSnapshot(rawJson: string): KoraSnapshot {
  const parsed = JSON.parse(rawJson) as Partial<KoraSnapshot>;
  if (!Array.isArray(parsed.exercises) || !Array.isArray(parsed.plans)) {
    throw new Error('Ungültige Kora-Backup-Datei: exercises oder plans fehlen.');
  }
  return applyEnvDefaults(migrateSnapshot(parsed));
}
