import { Exercise, PlanSplitType, WorkoutPlan } from '../types/kora';
import {
  createExerciseFromCatalogItem,
  EXERCISE_CATALOG,
  findMatchingExerciseForCatalogItem
} from './exerciseCatalog';

export interface PlanTemplate {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  splitType: PlanSplitType;
  weeklyFrequency: number;
  defaultSetsPerExercise: number;
  defaultRestSeconds: number;
  progressionStepKg: number;
  notes: string;
  catalogIds: string[];
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'tpl_fullbody_foundation',
    name: 'Ganzkörper Foundation',
    subtitle: 'Ausgewogener 3×/Woche Ganzkörper-Plan für Kraft & saubere Basis',
    badge: '3× / Woche',
    splitType: 'Ganzkörper',
    weeklyFrequency: 3,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 90,
    progressionStepKg: 2.5,
    notes: 'Sobald alle 3 Sätze mit Ziel-Wdh. sauber sitzen (RIR 1-2), nächstes Training +2,5 kg steigern.',
    catalogIds: [
      'cat_leg_press',
      'cat_vertical_traction',
      'cat_chest_press',
      'cat_low_row_machine',
      'cat_shoulder_press',
      'cat_seated_leg_curl',
      'cat_cable_crunch'
    ]
  },
  {
    id: 'tpl_push_focus',
    name: 'Push — Brust, Schulter & Trizeps',
    subtitle: 'Druckkette mit sauberer Schulterbalance & Isolations-Finish',
    badge: 'Push',
    splitType: 'Push',
    weeklyFrequency: 2,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 90,
    progressionStepKg: 2.5,
    notes: 'Schwere Verbundübungen zuerst mit 90-120s Pause, Seitheben & Trizeps kontrolliert mit 60-75s.',
    catalogIds: [
      'cat_chest_press',
      'cat_incline_chest_press',
      'cat_butterfly',
      'cat_shoulder_press',
      'cat_cable_lateral_raise',
      'cat_triceps_rope',
      'cat_overhead_triceps_cable'
    ]
  },
  {
    id: 'tpl_pull_focus',
    name: 'Pull — Rücken, Rear Delt & Bizeps',
    subtitle: 'Vertikaler & horizontaler Zug plus hintere Schulter für Haltung',
    badge: 'Pull',
    splitType: 'Pull',
    weeklyFrequency: 2,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 90,
    progressionStepKg: 2.5,
    notes: 'Voller Stretch am Latzug, Schulterblätter beim Rudern aktiv zusammenführen.',
    catalogIds: [
      'cat_vertical_traction',
      'cat_low_row_machine',
      'cat_cable_row',
      'cat_reverse_pec_deck',
      'cat_face_pulls',
      'cat_scott_curl',
      'cat_hammer_curl'
    ]
  },
  {
    id: 'tpl_legs_core',
    name: 'Legs & Core — Beinkette & Rumpf',
    subtitle: 'Quadrizeps, Hamstrings, Gluteus & stabiler Core',
    badge: 'Legs',
    splitType: 'Beine',
    weeklyFrequency: 2,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 105,
    progressionStepKg: 5,
    notes: 'Bei Beinpresse & Hack-Squat volle kontrollierte Tiefe wählen; 105-120s Pause zwischen schweren Sätzen.',
    catalogIds: [
      'cat_leg_press',
      'cat_hack_squat',
      'cat_seated_leg_curl',
      'cat_leg_extension',
      'cat_hip_abduction',
      'cat_back_extension',
      'cat_situp_machine'
    ]
  },
  {
    id: 'tpl_upper_split',
    name: 'Oberkörper Fokus (OK/UK)',
    subtitle: 'Kompletter Oberkörper-Tag für 4er OK/UK-Wochenstruktur',
    badge: 'Oberkörper',
    splitType: 'Oberkörper',
    weeklyFrequency: 2,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 90,
    progressionStepKg: 2.5,
    notes: 'Zug- und Druckübungen im Wechsel halten die Schulter frisch.',
    catalogIds: [
      'cat_vertical_traction',
      'cat_chest_press',
      'cat_low_row_machine',
      'cat_butterfly',
      'cat_cable_lateral_raise',
      'cat_scott_curl',
      'cat_triceps_rope'
    ]
  },
  {
    id: 'tpl_express_45',
    name: '45-Min Express Ganzkörper',
    subtitle: 'Zeiteffiziente Session für volle Gym-Tage',
    badge: 'Express',
    splitType: 'Ganzkörper',
    weeklyFrequency: 2,
    defaultSetsPerExercise: 3,
    defaultRestSeconds: 75,
    progressionStepKg: 2.5,
    notes: 'Kurze 60-75s Pausen, 6 Kernübungen ohne Wartezeit-Engpässe.',
    catalogIds: [
      'cat_leg_press',
      'cat_lat_pulldown_wide',
      'cat_chest_press',
      'cat_cable_row',
      'cat_lateral_raise_seated',
      'cat_triceps_rope'
    ]
  }
];

export function materializePlanTemplate(
  templateId: string,
  existingExercises: Exercise[],
  activeGym: string
): { plan: WorkoutPlan; newExercises: Exercise[] } {
  const tpl = PLAN_TEMPLATES.find((t) => t.id === templateId) ?? PLAN_TEMPLATES[0];
  const newExercises: Exercise[] = [];
  const exerciseIds: string[] = [];
  const now = Date.now();

  tpl.catalogIds.forEach((catId, idx) => {
    const item = EXERCISE_CATALOG.find((c) => c.id === catId);
    if (!item) return;

    const existing = findMatchingExerciseForCatalogItem(item.id, item.name, existingExercises);
    if (existing) {
      exerciseIds.push(existing.id);
      return;
    }

    const created = createExerciseFromCatalogItem(item, activeGym);
    created.id = `${item.id}_${now}_${idx}`;
    created.defaultRestSeconds = tpl.defaultRestSeconds;
    while (created.sets.length < tpl.defaultSetsPerExercise) {
      const last = created.sets[created.sets.length - 1];
      created.sets.push({
        id: `s_${now}_${idx}_${created.sets.length}`,
        weight: last?.weight ?? item.defaultWeight,
        reps: last?.reps ?? item.defaultReps,
        done: false
      });
    }
    if (created.sets.length > tpl.defaultSetsPerExercise) {
      created.sets = created.sets.slice(0, tpl.defaultSetsPerExercise);
    }
    newExercises.push(created);
    exerciseIds.push(created.id);
  });

  const plan: WorkoutPlan = {
    id: `plan_${tpl.id}_${now}`,
    name: tpl.name,
    subtitle: tpl.subtitle,
    badge: tpl.badge,
    exerciseIds,
    createdBy: 'preset',
    splitType: tpl.splitType,
    weeklyFrequency: tpl.weeklyFrequency,
    defaultSetsPerExercise: tpl.defaultSetsPerExercise,
    defaultRestSeconds: tpl.defaultRestSeconds,
    progressionStepKg: tpl.progressionStepKg,
    notes: tpl.notes
  };

  return { plan, newExercises };
}
