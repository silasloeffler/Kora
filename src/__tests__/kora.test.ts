import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  adjustWallClockTimer,
  computeRemainingSeconds,
  formatSecondsClock,
  startWallClockTimer
} from '../services/timer';
import {
  cloneSnapshot,
  CURRENT_SCHEMA_VERSION,
  deduplicateExercisesKeepingHighest,
  exportSnapshotToJson,
  mergeActiveWorkoutRecovery,
  migrateSnapshot,
  parseImportedSnapshot
} from '../services/storage';
import {
  parseNumericInputDraft,
  sanitizeNumericDraft
} from '../services/numericInput';
import {
  buildBackupFilename,
  formatRoadmapForClipboard
} from '../services/backup';
import {
  advanceNextSetOrExercise,
  extendRestTimerBySeconds,
  importPlanIntoSession,
  isWorkoutFinishReminderDue,
  mergeReorderedOrderPreservingRemoved,
  reorderListById,
  resetSessionAfterWorkout
} from '../services/workoutSession';
import {
  computeEstimated1RM,
  computeExerciseAnalytics,
  computeGamificationStats,
  pickNextMotivation,
  thinAxisIndices
} from '../services/gamification';
import { PLAN_TEMPLATES, materializePlanTemplate } from '../data/planTemplates';
import { computeReadinessScore } from '../services/healthConnect';
import { extractSuggestedPlan, isCronScheduleDueToday } from '../services/aiCoach';
import {
  cancelRestTimerNotification,
  claimNotificationActionOnce,
  getNotificationPermissionStatus,
  resetProcessedNotificationActionsForTest,
  scheduleRestTimerNotification
} from '../services/notifications';
import {
  LOGO_VARIANTS,
  normalizeLogoVariant,
  readSyncLogoVariant,
  writeSyncLogoVariant
} from '../components/KoraLogo';
import { DEFAULT_ROADMAP_ITEMS, DEMO_SEED } from '../data/demoSeed';
import {
  createExerciseFromCatalogItem,
  EXERCISE_CATALOG,
  findMatchingExerciseForCatalogItem
} from '../data/exerciseCatalog';
import { isForbiddenPath } from '../../scripts/privacy-check.mjs';

describe('Wall-Clock Rest Timer (Background-safe across YouTube switches)', () => {
  it('computes exact remaining seconds from targetEndTime timestamp', () => {
    const startNow = 1_700_000_000_000;
    const timer = startWallClockTimer(90, startNow);
    expect(timer.restTimerTargetEndTime).toBe(startNow + 90_000);

    // User switches to YouTube for 42 seconds, app gets killed & reopened:
    const after42s = startNow + 42_000;
    expect(computeRemainingSeconds(timer.restTimerTargetEndTime, null, 90, after42s)).toBe(48);
    expect(formatSecondsClock(48)).toBe('00:48');

    // Past completion time clamps cleanly at 0
    expect(computeRemainingSeconds(timer.restTimerTargetEndTime, null, 90, startNow + 120_000)).toBe(0);
  });

  it('adjusts running and paused timers cleanly', () => {
    const now = 1_700_000_000_000;
    const adjusted = adjustWallClockTimer(now + 30_000, null, 90, 15, now);
    expect(adjusted.restTimerTargetEndTime).toBe(now + 45_000);
    expect(adjusted.restTimerTotalSeconds).toBe(90);

    const pausedAdj = adjustWallClockTimer(null, 20, 90, -15, now);
    expect(pausedAdj.restTimerPausedRemaining).toBe(5);
  });
});

describe('0-Click Instant Workout Recovery', () => {
  it('prefers the newer synchronous recovery pointer after OS process kill', () => {
    const dbState = {
      ...DEMO_SEED.activeWorkout,
      isWorkoutActive: false,
      focusedExerciseId: null,
      lastUpdatedAt: 1000
    };
    const syncRecovery = {
      ...DEMO_SEED.activeWorkout,
      isWorkoutActive: true,
      focusedExerciseId: 'demo_lat_pulldown',
      gym: 'Metro Gym',
      lastUpdatedAt: 2500
    };

    const merged = mergeActiveWorkoutRecovery(dbState, syncRecovery);
    expect(merged.isWorkoutActive).toBe(true);
    expect(merged.focusedExerciseId).toBe('demo_lat_pulldown');
    expect(merged.gym).toBe('Metro Gym');
  });
});

describe('Health Connect Readiness & Proactive Cron Engine', () => {
  it('computes higher readiness for solid sleep & HRV and lower readiness under high stress', () => {
    const high = computeReadinessScore({
      sleepHours: 8.1,
      hrvMs: 70,
      restingHrBpm: 53,
      recentMood: 9,
      recentStress: 2
    });
    const low = computeReadinessScore({
      sleepHours: 5.5,
      hrvMs: 38,
      restingHrBpm: 68,
      recentMood: 4,
      recentStress: 9
    });
    expect(high).toBeGreaterThan(low);
    expect(high).toBeLessThanOrEqual(99);
    expect(low).toBeGreaterThanOrEqual(25);
  });

  it('evaluates daily cron check-ins accurately without double firing', () => {
    const cron = {
      id: 'cron_test',
      name: 'Morning Readiness',
      cronExpression: '0 8 * * *',
      timeLabel: '08:00 Täglich',
      category: 'readiness' as const,
      promptTemplate: 'Check',
      enabled: true,
      lastRunAt: null
    };

    const morningBefore = new Date(2026, 10, 14, 7, 45, 0).getTime();
    const morningAfter = new Date(2026, 10, 14, 8, 15, 0).getTime();
    expect(isCronScheduleDueToday(cron, morningBefore)).toBe(false);
    expect(isCronScheduleDueToday(cron, morningAfter)).toBe(true);

    const alreadyRan = { ...cron, lastRunAt: new Date(2026, 10, 14, 8, 5, 0).getTime() };
    expect(isCronScheduleDueToday(alreadyRan, morningAfter)).toBe(false);
  });

  it('extracts 1-click AI suggested workout plans safely using valid exercise IDs', () => {
    const aiReply = [
      'Hier ist dein 45-Min Express-Plan:',
      '```kora-plan',
      '{"name":"Express Core","subtitle":"Schnell","exerciseIds":["demo_leg_press","demo_chest_press","non_existent_id"]}',
      '```'
    ].join('\n');

    const parsed = extractSuggestedPlan(aiReply, DEMO_SEED.exercises);
    expect(parsed.cleanText).toBe('Hier ist dein 45-Min Express-Plan:');
    expect(parsed.suggestedPlan?.name).toBe('Express Core');
    expect(parsed.suggestedPlan?.exerciseIds).toEqual(['demo_leg_press', 'demo_chest_press']);
  });
});

describe('Exercise Catalog (80+ structured exercises)', () => {
  it('provides at least 80 unique exercises across all 6 muscle groups', () => {
    expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(80);
    const categories = new Set(EXERCISE_CATALOG.map((c) => c.category));
    expect(categories).toEqual(new Set(['Beine', 'Rücken', 'Brust', 'Schultern', 'Arme', 'Core']));
    const ids = new Set(EXERCISE_CATALOG.map((c) => c.id));
    expect(ids.size).toBe(EXERCISE_CATALOG.length);
  });

  it('materializes an active Exercise with prefilled sets and optional gym note', () => {
    const sample = EXERCISE_CATALOG[0];
    const ex = createExerciseFromCatalogItem(sample, 'Giga Gym Berlin');
    expect(ex.name).toBe(sample.name);
    expect(ex.sets.length).toBe(sample.defaultSets);
    expect(ex.sets.every((s) => !s.done)).toBe(true);
    if (sample.defaultNote) {
      expect(ex.gymSettings['Giga Gym Berlin']).toBe(sample.defaultNote);
    }
  });
});

describe('Privacy Guard (Personal Data Separation)', () => {
  it('blocks personal data screenshots, feedback folders, local seeds, HTML prototypes, Kora.apk, and env files', () => {
    expect(isForbiddenPath('Data/Screenshot_20261114-112845.png')).toBe(true);
    expect(isForbiddenPath('Feedback/Screenshot_20261114-195040.png')).toBe(true);
    expect(isForbiddenPath('Screenshot_20261114-195040.png')).toBe(true);
    expect(isForbiddenPath('personal-data/silas-seed.local.json')).toBe(true);
    expect(isForbiddenPath('public/personal-seed.local.json')).toBe(true);
    expect(isForbiddenPath('technogym_workout_logger.html')).toBe(true);
    expect(isForbiddenPath('Kora.apk')).toBe(true);
    expect(isForbiddenPath('.env.local')).toBe(true);
  });

  it('allows public app source files and .env.example', () => {
    expect(isForbiddenPath('src/App.tsx')).toBe(false);
    expect(isForbiddenPath('src/data/demoSeed.ts')).toBe(false);
    expect(isForbiddenPath('src/data/exerciseCatalog.ts')).toBe(false);
    expect(isForbiddenPath('.env.example')).toBe(false);
  });
});

describe('Logo Variants, Persistence & Background Notifications', () => {
  it('ships the single Kora Orbit mark and maps every legacy variant onto it', () => {
    expect(LOGO_VARIANTS.map((v) => v.id)).toEqual(['orbit']);
    for (const legacy of ['holmes', 'kao', 'orbital', 'eclipse', 'yinyang', 'monogram', 'compass']) {
      expect(normalizeLogoVariant(legacy)).toBe('orbit');
    }
    expect(normalizeLogoVariant(undefined)).toBe('orbit');
  });

  it('keeps legacy logoVariant values importable while always rendering Orbit', () => {
    writeSyncLogoVariant('kao');
    expect(readSyncLogoVariant()).toBe('orbit');

    const exported = JSON.stringify({
      ...DEMO_SEED,
      settings: { ...DEMO_SEED.settings, logoVariant: 'holmes' }
    });
    const imported = parseImportedSnapshot(exported);
    expect(normalizeLogoVariant(imported.settings.logoVariant)).toBe('orbit');
  });

  it('safely handles background notification calls in non-browser/test runtimes', async () => {
    const perm = await getNotificationPermissionStatus();
    expect(['granted', 'denied', 'prompt']).toContain(perm);
    await expect(
      scheduleRestTimerNotification(Date.now() + 60_000, 'Chest Press', true)
    ).resolves.toBeUndefined();
    await expect(cancelRestTimerNotification()).resolves.toBeUndefined();
  });
});

describe('Schema Migration Across Updates (v1 -> v2)', () => {
  it('migrates a v1 snapshot without wiping weights, PRs, gym notes or history', () => {
    const v1Raw = cloneSnapshot(DEMO_SEED);
    delete v1Raw.schemaVersion;
    delete v1Raw.activeWorkout.sessionExerciseIds;
    delete v1Raw.activeWorkout.removedInSessionIds;
    delete v1Raw.activeWorkout.sessionName;
    delete v1Raw.settings.workoutFinishReminderMinutes;
    v1Raw.exercises[0].topWeight = 195;
    v1Raw.exercises[0].sets[0].weight = 142.5;
    v1Raw.exercises[0].sets[0].done = true;

    const migrated = migrateSnapshot(v1Raw);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.exercises[0].topWeight).toBe(195);
    expect(migrated.exercises[0].sets[0].weight).toBe(142.5);
    expect(migrated.exercises[0].sets[0].done).toBe(true);
    expect(migrated.settings.workoutFinishReminderMinutes).toBe(30);
    expect(migrated.activeWorkout.sessionExerciseIds).toEqual(v1Raw.plans[0].exerciseIds);
    expect(migrated.activeWorkout.sessionName).toBe(v1Raw.plans[0].name);
  });

  it('auto-resets stale >3h active workouts and clears unsolicited seed coach messages', () => {
    const stale = cloneSnapshot(DEMO_SEED);
    stale.activeWorkout.isWorkoutActive = true;
    stale.activeWorkout.startedAt = Date.now() - 21 * 3600_000;
    stale.activeWorkout.lastActivityAt = Date.now() - 21 * 3600_000;
    stale.coachMessages = [
      {
        id: 'seed_proactive',
        role: 'proactive',
        content: 'Willkommen!',
        createdAt: Date.now() - 1000
      }
    ];

    const migratedStale = migrateSnapshot(stale);
    expect(migratedStale.activeWorkout.isWorkoutActive).toBe(false);
    expect(migratedStale.activeWorkout.startedAt).toBeNull();
    expect(migratedStale.coachMessages).toEqual([]);

    const activeChat = cloneSnapshot(DEMO_SEED);
    activeChat.activeWorkout.isWorkoutActive = true;
    activeChat.activeWorkout.startedAt = Date.now() - 20 * 60_000;
    activeChat.activeWorkout.lastActivityAt = Date.now() - 5 * 60_000;
    activeChat.coachMessages = [
      { id: 'u1', role: 'user', content: 'Hallo Kora', createdAt: Date.now() - 2000 },
      { id: 'm1', role: 'assistant', content: 'Hi Silas!', createdAt: Date.now() - 1000 }
    ];

    const migratedActive = migrateSnapshot(activeChat);
    expect(migratedActive.activeWorkout.isWorkoutActive).toBe(true);
    expect(migratedActive.coachMessages.length).toBe(2);
  });
});

describe('Drag-and-Drop Reorder, Session Reset & Plan Separation', () => {
  it('reorders exercises by id and preserves new order while restoring removed exercises on reset', () => {
    const original = ['A', 'B', 'C', 'D'];
    // User removes B during workout and drags D to index 0 => ['D', 'A', 'C']
    const reordered = reorderListById(['A', 'C', 'D'], 'D', 0);
    expect(reordered).toEqual(['D', 'A', 'C']);

    const merged = mergeReorderedOrderPreservingRemoved(original, reordered);
    // B returns while D, A, C keep their drag-and-drop relative order
    expect(merged).toEqual(['D', 'B', 'A', 'C']);
  });

  it('restores completed & deleted exercises after workout finish while preserving reordered order', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    const planId = snap.plans[0].id;
    const origIds = [...snap.plans[0].exerciseIds];
    const removedId = origIds[1];
    const movedId = origIds[3];

    snap.activeWorkout.activePlanId = planId;
    snap.activeWorkout.isWorkoutActive = true;
    snap.activeWorkout.sessionExerciseIds = reorderListById(
      origIds.filter((id) => id !== removedId),
      movedId,
      0
    );
    snap.activeWorkout.removedInSessionIds = [removedId];
    snap.exercises[0].sets[0].done = true;

    resetSessionAfterWorkout(snap);

    expect(snap.activeWorkout.isWorkoutActive).toBe(false);
    expect(snap.activeWorkout.removedInSessionIds).toEqual([]);
    expect(snap.exercises[0].sets[0].done).toBe(false);
    expect(snap.plans[0].exerciseIds).toContain(removedId);
    expect(snap.plans[0].exerciseIds.indexOf(movedId)).toBe(0);
    expect(snap.activeWorkout.sessionExerciseIds).toEqual(snap.plans[0].exerciseIds);
  });

  it('imports a plan cleanly into session with replace vs append modes', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    snap.activeWorkout.activePlanId = null;
    snap.activeWorkout.sessionExerciseIds = [];

    importPlanIntoSession(snap, snap.plans[1].id, 'replace');
    expect(snap.activeWorkout.activePlanId).toBe(snap.plans[1].id);
    expect(snap.activeWorkout.sessionExerciseIds).toEqual(snap.plans[1].exerciseIds);

    importPlanIntoSession(snap, snap.plans[0].id, 'append');
    expect(snap.activeWorkout.sessionExerciseIds?.length).toBe(snap.plans[0].exerciseIds.length);
  });
});

describe('Background Notification Actions (+30s, Next Set) & 30/60m Finish Reminder', () => {
  it('extends active rest timer by +30s and starts 30s if expired', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    const now = 1_700_000_000_000;
    snap.activeWorkout.focusedExerciseId = snap.exercises[0].id;
    snap.activeWorkout.restTimerTargetEndTime = now + 20_000;

    const ext1 = extendRestTimerBySeconds(snap, 30, now);
    expect(ext1.targetEndTime).toBe(now + 50_000);
    expect(ext1.exerciseName).toBe(snap.exercises[0].name);

    // If timer already expired, starts fresh 30s from now
    snap.activeWorkout.restTimerTargetEndTime = now - 5_000;
    const ext2 = extendRestTimerBySeconds(snap, 30, now);
    expect(ext2.targetEndTime).toBe(now + 30_000);
  });

  it('advances ONLY ONE set per next_set action, keeps focus on same exercise while sets remain, and deduplicates live+drain replays', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    const now = 1_700_000_000_000;
    const firstEx = snap.exercises[0];
    const secondEx = snap.exercises[1];
    expect(firstEx.sets.length).toBeGreaterThanOrEqual(3);
    snap.activeWorkout.focusedExerciseId = firstEx.id;
    // Simulate Set 1 already completed in app
    firstEx.sets[0].done = true;

    // Tap "→ Nächster Satz" once in push notification -> MUST only check off Set 2, NOT finish whole exercise
    const res1 = advanceNextSetOrExercise(snap, now);
    expect(res1.completedSet).toBe(true);
    expect(res1.exerciseName).toBe(firstEx.name);
    expect(res1.nextExerciseName).toBe(firstEx.name);
    expect(res1.exerciseCompleted).toBe(false);
    expect(res1.completedSetsInExercise).toBe(2);
    expect(res1.totalSetsInExercise).toBe(firstEx.sets.length);
    expect(firstEx.sets[0].done).toBe(true);
    expect(firstEx.sets[1].done).toBe(true);
    expect(firstEx.sets[2].done).toBe(false);
    expect(snap.activeWorkout.focusedExerciseId).toBe(firstEx.id);
    expect(snap.activeWorkout.isWorkoutActive).toBe(true);
    expect(snap.activeWorkout.restTimerTargetEndTime).toBe(now + firstEx.defaultRestSeconds * 1000);

    // Same action ID delivered both live and via foreground queue drain must only claim ONCE
    resetProcessedNotificationActionsForTest();
    const evt = { id: '1700000000000_999', action: 'next_set' as const, timestamp: now };
    expect(claimNotificationActionOnce(evt)).toBe(true);
    expect(claimNotificationActionOnce({ ...evt })).toBe(false);

    // Next distinct tap checks off Set 3 (final set) and ONLY THEN advances focus to the next exercise
    const res2 = advanceNextSetOrExercise(snap, now + 90_000);
    expect(res2.completedSet).toBe(true);
    expect(res2.exerciseCompleted).toBe(true);
    expect(firstEx.sets.every((s) => s.done)).toBe(true);
    expect(snap.activeWorkout.focusedExerciseId).toBe(secondEx.id);
    expect(secondEx.sets.every((s) => !s.done)).toBe(true);
  });

  it('prevents native Android double-replay via ackAction, non-retained notifyListeners, and next_set debounce', () => {
    const testDir = path.dirname(fileURLToPath(import.meta.url));
    const pluginJava = fs.readFileSync(
      path.resolve(testDir, '../../android-native/app/src/main/java/com/silasloeffler/kora/KoraRestNotificationPlugin.java'),
      'utf8'
    );
    const receiverJava = fs.readFileSync(
      path.resolve(testDir, '../../android-native/app/src/main/java/com/silasloeffler/kora/KoraRestActionReceiver.java'),
      'utf8'
    );
    expect(pluginJava).toContain('notifyListeners("notificationAction", data, false)');
    expect(pluginJava).toContain('public void ackAction(');
    expect(receiverJava).toContain('removeActionById(');
    expect(receiverJava).toContain('NEXT_SET_DEBOUNCE_MS');
  });

  it('evaluates 30/60 minute inactivity finish reminder accurately', () => {
    const now = 1_700_000_000_000;
    const active = {
      ...DEMO_SEED.activeWorkout,
      isWorkoutActive: true,
      startedAt: now - 40 * 60_000,
      lastActivityAt: now - 31 * 60_000,
      finishReminderNotifiedAt: null
    };

    expect(isWorkoutFinishReminderDue(active, 30, now)).toBe(true);
    expect(isWorkoutFinishReminderDue(active, 60, now)).toBe(false);
    expect(isWorkoutFinishReminderDue(active, 0, now)).toBe(false);

    // Snoozed / notified after lastActivityAt should suppress re-trigger
    expect(
      isWorkoutFinishReminderDue(
        { ...active, finishReminderNotifiedAt: now - 60_000 },
        30,
        now
      )
    ).toBe(false);
  });
});

describe('Gamification, Exercise History Analytics & Plan Templates', () => {
  it('computes e1RM, PRs, thinned non-overlapping axis ticks, and non-repeating motivations', () => {
    expect(computeEstimated1RM(100, 10)).toBeCloseTo(133.3, 1);
    expect(thinAxisIndices(60, 4)).toEqual([0, 20, 39, 59]);
    expect(thinAxisIndices(3, 4)).toEqual([0, 1, 2]);

    const ex = DEMO_SEED.exercises[0];
    const analytics = computeExerciseAnalytics(ex, DEMO_SEED.history);
    expect(analytics.allTimePR).toBe(150);
    expect(analytics.points.length).toBeGreaterThanOrEqual(3);
    expect(analytics.best1RM).toBeGreaterThan(100);

    const stats = computeGamificationStats(DEMO_SEED.history, DEMO_SEED.exercises);
    expect(stats.totalSessions).toBe(DEMO_SEED.history.length);
    expect(stats.level).toBeGreaterThanOrEqual(1);

    const first = pickNextMotivation('set_done');
    const second = pickNextMotivation('set_done', undefined, first);
    expect(second).not.toBe(first);
  });

  it('validates all curated PLAN_TEMPLATES against EXERCISE_CATALOG and reuses existing exercises', () => {
    const catalogIds = new Set(EXERCISE_CATALOG.map((c) => c.id));
    expect(PLAN_TEMPLATES.length).toBeGreaterThanOrEqual(5);

    for (const tpl of PLAN_TEMPLATES) {
      expect(tpl.catalogIds.length).toBeGreaterThanOrEqual(5);
      for (const cid of tpl.catalogIds) {
        expect(catalogIds.has(cid)).toBe(true);
      }
    }

    const { plan, newExercises } = materializePlanTemplate(
      PLAN_TEMPLATES[0].id,
      DEMO_SEED.exercises,
      'Studio North'
    );
    expect(plan.exerciseIds.length).toBe(PLAN_TEMPLATES[0].catalogIds.length);
    // Should reuse matching existing exercises (e.g. Leg Press, Chest Press) rather than recreating all
    expect(newExercises.length).toBeLessThan(PLAN_TEMPLATES[0].catalogIds.length);
  });

  it('does not false-match generic German equipment terms like Maschine across unrelated exercises', () => {
    const situpEx = createExerciseFromCatalogItem(
      EXERCISE_CATALOG.find((c) => c.id === 'cat_situp_machine')!,
      'Studio North'
    );
    const hipThrust = EXERCISE_CATALOG.find((c) => c.id === 'cat_hip_thrust')!;
    const inclinePress = EXERCISE_CATALOG.find((c) => c.id === 'cat_incline_chest_press')!;

    expect(findMatchingExerciseForCatalogItem(hipThrust.id, hipThrust.name, [situpEx])).toBeUndefined();
    expect(findMatchingExerciseForCatalogItem(inclinePress.id, inclinePress.name, [situpEx])).toBeUndefined();
    expect(findMatchingExerciseForCatalogItem('cat_situp_machine', situpEx.name, [situpEx])?.id).toBe(situpEx.id);
  });
});

describe('Mobile Scroll & Overflow Guardrails', () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(testDir, '../index.css'), 'utf8');
  const appTsx = fs.readFileSync(path.resolve(testDir, '../App.tsx'), 'utf8');

  it('uses overflow-x: clip instead of overflow-x: hidden on html, body, and #root so vertical scrolling and position: sticky work', () => {
    const rootSelectors = css.match(/(?:^|\n)\s*(?:html|body|#root)(?:\s*,\s*(?:html|body|#root))*\s*\{[^}]*\}/g) ?? [];
    expect(rootSelectors.length).toBeGreaterThanOrEqual(2);
    for (const block of rootSelectors) {
      expect(block).not.toMatch(/overflow-x\s*:\s*hidden/);
    }
    expect(css).toMatch(/html\s*\{[^}]*overflow-x\s*:\s*clip/s);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x\s*:\s*clip/s);
  });

  it('does not apply overscroll-behavior-y: contain to body or #root', () => {
    const bodyOrRootBlocks = css.match(/(?:^|\n)\s*(?:body|#root)(?:\s*,\s*(?:body|#root))*\s*\{[^}]*\}/g) ?? [];
    for (const block of bodyOrRootBlocks) {
      expect(block).not.toMatch(/overscroll-behavior-y\s*:\s*contain/);
    }
  });

  it('uses overflow-x-clip instead of overflow-x-hidden on appSurface and main in App.tsx', () => {
    expect(appTsx).not.toContain('overflow-x-hidden');
    expect(appTsx).toContain('overflow-x-clip');
  });
});

describe('Backup Export & Dynamic Roadmap', () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const backupPluginJava = fs.readFileSync(
    path.resolve(testDir, '../../android-native/app/src/main/java/com/silasloeffler/kora/KoraBackupPlugin.java'),
    'utf8'
  );
  const mainActivityJava = fs.readFileSync(
    path.resolve(testDir, '../../android-native/app/src/main/java/com/silasloeffler/kora/MainActivity.java'),
    'utf8'
  );

  it('builds a local calendar dated JSON backup filename', () => {
    const fixedDate = new Date(2026, 10, 5, 9, 15, 0); // 2026-11-05 local
    expect(buildBackupFilename(fixedDate)).toBe('kora-backup-2026-11-05.json');
  });

  it('populates default roadmap when missing, preserves custom items, and keeps intentional empty array', () => {
    const legacy = cloneSnapshot(DEMO_SEED);
    delete legacy.roadmap;
    const migratedLegacy = migrateSnapshot(legacy);
    expect(migratedLegacy.roadmap).toEqual(DEFAULT_ROADMAP_ITEMS);

    const custom = cloneSnapshot(DEMO_SEED);
    custom.roadmap = [
      { id: 'rm_custom', title: 'CSV Export', status: 'idea', createdAt: 123456 }
    ];
    const migratedCustom = migrateSnapshot(custom);
    expect(migratedCustom.roadmap).toEqual(custom.roadmap);

    const cleared = cloneSnapshot(DEMO_SEED);
    cleared.roadmap = [];
    const migratedCleared = migrateSnapshot(cleared);
    expect(migratedCleared.roadmap).toEqual([]);
  });

  it('round-trips custom roadmap entries via JSON export and import while stripping geminiApiKey', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    snap.settings.geminiApiKey = 'AIzaSecretShouldNotExport';
    snap.roadmap = [
      { id: 'rm_1', title: 'Neue Beinpresse Übung', status: 'idea', createdAt: 1000 },
      { id: 'rm_2', title: 'Live Capsule', desc: 'HyperOS', status: 'done', createdAt: 2000 }
    ];

    const json = exportSnapshotToJson(snap);
    const reimported = parseImportedSnapshot(json);

    expect(reimported.settings.geminiApiKey).toBe('');
    expect(reimported.roadmap).toEqual(snap.roadmap);
  });

  it('formats roadmap items cleanly as Markdown checklist for clipboard copy', () => {
    expect(formatRoadmapForClipboard([])).toBe('Keine Roadmap-Einträge vorhanden.');

    const md = formatRoadmapForClipboard([
      { id: '1', title: 'Live Capsule', desc: 'Sperrbildschirm', status: 'planned', createdAt: 1 },
      { id: '2', title: 'Bugfix Export', status: 'done', createdAt: 2 },
      { id: '3', title: 'Spontan-Modus', status: 'idea', createdAt: 3 }
    ]);
    expect(md).toContain('- [ ] Live Capsule (Geplant) — Sperrbildschirm');
    expect(md).toContain('- [x] Bugfix Export');
    expect(md).toContain('- [ ] Spontan-Modus (Idee)');
  });

  it('exposes native SAF Save As + FileProvider Share bridge in KoraBackupPlugin and registers it in MainActivity', () => {
    expect(backupPluginJava).toContain('ACTION_CREATE_DOCUMENT');
    expect(backupPluginJava).toContain('ACTION_SEND');
    expect(backupPluginJava).toContain('FileProvider.getUriForFile');
    expect(mainActivityJava).toContain('registerPlugin(KoraBackupPlugin.class);');
  });
});

describe('3.50 Fixes: Direct Numeric Input, Deduplication (Highest Weight), & Catalog Contradictions', () => {
  it('sanitizes and parses weight/reps input without leading zeros and supports German comma decimals', () => {
    expect(sanitizeNumericDraft('065', true)).toBe('65');
    expect(sanitizeNumericDraft('00', true)).toBe('0');
    expect(sanitizeNumericDraft('065,5', true)).toBe('65,5');
    expect(sanitizeNumericDraft('0,5', true)).toBe('0,5');
    expect(sanitizeNumericDraft('', true)).toBe('');
    expect(sanitizeNumericDraft('012', false)).toBe('12');

    expect(
      parseNumericInputDraft('65,5', { allowDecimal: true, min: 0, fallback: 50 })
    ).toBe(65.5);
    expect(
      parseNumericInputDraft('0', { allowDecimal: true, min: 0, fallback: 50 })
    ).toBe(0);
    expect(
      parseNumericInputDraft('', { allowDecimal: true, min: 0, fallback: 50 })
    ).toBe(50);
    expect(
      parseNumericInputDraft('0', { allowDecimal: false, min: 1, fallback: 10 })
    ).toBe(1);
  });

  it('deduplicates identical exercises on migration while keeping the highest topWeight, set weights, notes, and history', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    const primary = snap.exercises[0];
    const duplicate = JSON.parse(JSON.stringify(primary)) as typeof primary;
    duplicate.id = 'dup_leg_press_studio_b';
    duplicate.name = `  ${primary.name.toLowerCase()}  `;
    duplicate.topWeight = 210;
    duplicate.sets = [
      { id: 'dup_s1', weight: 160, reps: 10, done: false },
      { id: 'dup_s2', weight: 100, reps: 10, done: false },
      { id: 'dup_s3', weight: 175, reps: 8, done: true },
      { id: 'dup_s4', weight: 180, reps: 6, done: false }
    ];
    duplicate.gymSettings = { GigaGym: 'Sitz 3' };

    primary.topWeight = 150;
    primary.sets[0].weight = 120;
    primary.sets[1].weight = 135;
    primary.sets[2].weight = 140;

    snap.exercises.push(duplicate);
    snap.activeWorkout.sessionExerciseIds = [primary.id, duplicate.id];
    snap.plans[0].exerciseIds = [primary.id, duplicate.id];
    snap.history[0].summary.push({
      exerciseId: duplicate.id,
      name: duplicate.name,
      category: duplicate.category,
      sets: 2,
      maxWeight: 195,
      volumeKg: 2100,
      isNewPR: true
    });

    const migrated = migrateSnapshot(snap);
    const matches = migrated.exercises.filter(
      (e) => e.name.toLowerCase().trim() === primary.name.toLowerCase().trim()
    );
    expect(matches).toHaveLength(1);
    const merged = matches[0];
    expect(merged.topWeight).toBe(210);
    expect(merged.sets.map((s) => s.weight)).toEqual([160, 135, 175, 180]);
    expect(merged.sets[2].done).toBe(true);
    expect(merged.gymSettings.GigaGym).toBe('Sitz 3');
    expect(migrated.activeWorkout.sessionExerciseIds).toEqual([primary.id]);
    expect(migrated.plans[0].exerciseIds).toEqual([primary.id]);
    expect(migrated.history[0].summary.filter((s) => s.exerciseId === primary.id)).toHaveLength(1);
  });

  it('prevents conflicting equipment false-matches in findMatchingExerciseForCatalogItem', () => {
    const smithEx = createExerciseFromCatalogItem(
      EXERCISE_CATALOG.find((c) => c.id === 'cat_smith_squat')!,
      'Studio'
    );
    const barbellSquat = EXERCISE_CATALOG.find((c) => c.id === 'cat_barbell_squat')!;
    expect(
      findMatchingExerciseForCatalogItem(barbellSquat.id, barbellSquat.name, [smithEx])
    ).toBeUndefined();

    const ropeEx = createExerciseFromCatalogItem(
      EXERCISE_CATALOG.find((c) => c.id === 'cat_triceps_rope')!,
      'Studio'
    );
    const barItem = EXERCISE_CATALOG.find((c) => c.id === 'cat_triceps_bar')!;
    expect(
      findMatchingExerciseForCatalogItem(barItem.id, barItem.name, [ropeEx])
    ).toBeUndefined();
  });

  it('round-trips post-workout effort RPE, body feel, and session notes via backup export/import', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    snap.history[0].effortRpe = 8;
    snap.history[0].bodyFeel = 9;
    snap.history[0].sessionNote = 'Starker Fokus, Beine gut getroffen';

    const json = exportSnapshotToJson(snap);
    const reimported = parseImportedSnapshot(json);

    expect(reimported.history[0].effortRpe).toBe(8);
    expect(reimported.history[0].bodyFeel).toBe(9);
    expect(reimported.history[0].sessionNote).toBe('Starker Fokus, Beine gut getroffen');
  });

  it('keeps deduplicateExercisesKeepingHighest exported cleanly as a no-op when exercises are already unique', () => {
    const snap = cloneSnapshot(DEMO_SEED);
    const beforeCount = snap.exercises.length;
    const out = deduplicateExercisesKeepingHighest(snap);
    expect(out.exercises).toHaveLength(beforeCount);
  });
});
