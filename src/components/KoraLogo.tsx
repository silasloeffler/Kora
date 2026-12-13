import React from 'react';
import { BackgroundTheme, LogoVariant } from '../types/kora';

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export interface BackgroundThemePreset {
  id: BackgroundTheme;
  label: string;
  subtitle: string;
  preview: string;
}

export const BACKGROUND_THEMES: BackgroundThemePreset[] = [
  {
    id: 'neutral',
    label: 'Neutral',
    subtitle: 'C24 Anthrazit',
    preview: 'linear-gradient(160deg, #1b1d20 0%, #0e0f10 100%)'
  },
  {
    id: 'oled',
    label: 'OLED',
    subtitle: 'Tiefschwarz',
    preview: 'linear-gradient(160deg, #111214 0%, #000000 100%)'
  },
  {
    id: 'slate',
    label: 'Schiefer',
    subtitle: 'C24 Glas-Blau',
    preview: 'linear-gradient(160deg, #4b6173 0%, #1a232b 58%, #0e1114 100%)'
  },
  {
    id: 'emerald',
    label: 'Waldgrün',
    subtitle: 'C24 Smaragd',
    preview: 'linear-gradient(160deg, #10703f 0%, #0f291c 60%, #0e0f10 100%)'
  },
  {
    id: 'ocean',
    label: 'Ozean',
    subtitle: 'Banking-Blau',
    preview: 'linear-gradient(160deg, #1a4b8c 0%, #102033 60%, #0e0f10 100%)'
  },
  {
    id: 'plum',
    label: 'Graphit',
    subtitle: 'Abend-Violett',
    preview: 'linear-gradient(160deg, #4e285c 0%, #1d1522 60%, #0e0f10 100%)'
  }
];

export const ACCENT_PALETTE: AccentPreset[] = [
  { id: 'nothing-gray', label: 'Monochrom', hex: '#e4e4e7' },
  { id: 'c24-mint', label: 'C24 Mint', hex: '#34d399' },
  { id: 'silver', label: 'Graphit Silber', hex: '#a1a1aa' },
  { id: 'ocean', label: 'Ocean Blue', hex: '#3b82f6' },
  { id: 'coral', label: 'Apple Coral', hex: '#fa2d48' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' }
];

/* ─────────────────────────────────────────────────────────────────────────────
 * Kora "Orbit" mark — Core + Orbit + Moon (40×40 grid).
 *
 * The moon cuts a gap into the orbit, so the ring is an open arc (no SVG masks,
 * no duplicate DOM ids, crisp down to 16 px). Geometry mirrors
 * scripts/generate-brand-icons.mjs, which renders all launcher / PWA /
 * Android (Nothing OS themed icon) assets. Keep both in sync.
 * ──────────────────────────────────────────────────────────────────────────── */
const ORBIT_CENTER = 20;
const ORBIT_RADIUS = 14;
const MOON_ANGLE_DEG = -35;
const MOON_RADIUS = 2.4;
const MOON_KNOCKOUT_RADIUS = 4.5;
const CORE_RADIUS = 6.4;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const onOrbit = (deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [
    round3(ORBIT_CENTER + ORBIT_RADIUS * Math.cos(a)),
    round3(ORBIT_CENTER + ORBIT_RADIUS * Math.sin(a))
  ];
};

const GAP_HALF_DEG =
  (Math.acos(1 - MOON_KNOCKOUT_RADIUS ** 2 / (2 * ORBIT_RADIUS ** 2)) * 180) / Math.PI;
const [RING_START_X, RING_START_Y] = onOrbit(MOON_ANGLE_DEG + GAP_HALF_DEG);
const [RING_END_X, RING_END_Y] = onOrbit(MOON_ANGLE_DEG - GAP_HALF_DEG + 360);

/** Open orbit arc (≈ 323°) leaving room for the moon. */
export const KORA_ORBIT_PATH = `M${RING_START_X} ${RING_START_Y}A${ORBIT_RADIUS} ${ORBIT_RADIUS} 0 1 1 ${RING_END_X} ${RING_END_Y}`;
export const KORA_MOON = (() => {
  const [cx, cy] = onOrbit(MOON_ANGLE_DEG);
  return { cx, cy, r: MOON_RADIUS };
})();

/* ─────────────────────────────────────────────────────────────────────────────
 * Logo-variant compatibility layer.
 *
 * Kora used to ship 4 selectable exploration marks. The brand is now the single
 * Orbit mark; legacy values stored in snapshots / backups / localStorage are
 * accepted and normalized to 'orbit' so old data keeps importing cleanly.
 * ──────────────────────────────────────────────────────────────────────────── */
export type CanonicalLogoVariant = 'orbit';

export interface LogoVariantInfo {
  id: CanonicalLogoVariant;
  name: string;
  subtitle: string;
}

export const LOGO_VARIANTS: LogoVariantInfo[] = [
  {
    id: 'orbit',
    name: 'Kora Orbit',
    subtitle: 'Core, Umlaufbahn & Mond — du im Zentrum, Fortschritt im Orbit'
  }
];

export const DEFAULT_LOGO_VARIANT: CanonicalLogoVariant = 'orbit';
const LEGACY_LOGO_LS_KEY = 'kora_logo_v1';

/** Every stored value (incl. legacy 'holmes', 'kao', 'orbital', 'eclipse' …) maps to Orbit. */
export function normalizeLogoVariant(_variant?: LogoVariant | string | null): CanonicalLogoVariant {
  return DEFAULT_LOGO_VARIANT;
}

export function readSyncLogoVariant(): CanonicalLogoVariant {
  return DEFAULT_LOGO_VARIANT;
}

/**
 * Kept for API compatibility with storage/App sync calls. Clears the legacy
 * localStorage key once and mirrors the canonical variant on <html>.
 */
export function writeSyncLogoVariant(_variant?: LogoVariant | string | null): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LEGACY_LOGO_LS_KEY);
    } catch {
      // Ignore storage errors in restricted webviews
    }
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    try {
      document.documentElement.dataset.logoVariant = DEFAULT_LOGO_VARIANT;
    } catch {
      // Ignore dataset restrictions
    }
  }
}

interface KoraLogoProps {
  /** @deprecated Kora ships a single Orbit mark; accepted for backwards compatibility. */
  variant?: LogoVariant;
  className?: string;
  /**
   * `mono` draws the whole mark in currentColor (Nothing-OS-style monochrome glyph
   * for nav icons / inline AI hints); otherwise the core uses the accent color.
   */
  mono?: boolean;
  strokeWidth?: number;
  /** Accessible label; when omitted the mark is decorative (aria-hidden). */
  title?: string;
}

export const KoraLogo: React.FC<KoraLogoProps> = ({
  className = 'w-8 h-8',
  mono = false,
  strokeWidth = 2.3,
  title
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role={title ? 'img' : undefined}
    aria-hidden={title ? undefined : true}
    aria-label={title}
  >
    <path d={KORA_ORBIT_PATH} stroke="currentColor" strokeWidth={strokeWidth} />
    <circle
      cx={ORBIT_CENTER}
      cy={ORBIT_CENTER}
      r={CORE_RADIUS}
      fill={mono ? 'currentColor' : 'var(--kora-accent)'}
    />
    <circle cx={KORA_MOON.cx} cy={KORA_MOON.cy} r={KORA_MOON.r} fill="currentColor" />
  </svg>
);

/** Flat circular brand badge (Nothing OS graphite plate) used wherever Kora speaks. */
export const KoraBadge: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  /** @deprecated single Orbit mark */
  variant?: LogoVariant;
  className?: string;
}> = ({ size = 'md', className = '' }) => {
  const box = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  const mark = size === 'sm' ? 'w-[22px] h-[22px]' : size === 'lg' ? 'w-8 h-8' : 'w-7 h-7';
  return (
    <span className={`kora-badge ${box} rounded-full flex items-center justify-center shrink-0 ${className}`}>
      <KoraLogo className={mark} />
    </span>
  );
};
