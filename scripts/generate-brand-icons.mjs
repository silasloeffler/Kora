#!/usr/bin/env node
/**
 * Kora "Orbit" brand asset generator.
 *
 * Single source for every launcher / PWA / notification asset of the Orbit mark:
 *   - public/            → favicon, PWA icons (any / maskable / monochrome), apple-touch, notification badge
 *   - android-native/    → Android adaptive icon (foreground + background + monochrome layer for
 *                          Nothing OS / Android 13+ themed icons), legacy PNG mipmaps, status-bar icon
 *
 * Geometry is defined on a 40×40 grid and mirrors src/components/KoraLogo.tsx.
 * If you change it here, update KoraLogo.tsx as well (and vice versa).
 *
 * Usage:  node scripts/generate-brand-icons.mjs
 * PNG rendering uses a locally installed Chrome / Edge in headless mode (no npm deps).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const RES = join(ROOT, 'android-native', 'app', 'src', 'main', 'res');

// ─── Brand tokens (matched to Nothing OS translucent dark obsidian icons) ────
const INK = '#FFFFFF'; // pure monochrome white glyph matching Nothing OS icons
const SURFACE = '#11181E'; // exact Nothing OS dark obsidian-slate plate rgb(17, 24, 30)
// Translucent frosted obsidian plate for Android launcher icons (88 % alpha so
// wallpaper colors softly tint the dark glass without looking milky or glossy).
const LAUNCHER_GLASS = 'rgba(17,24,30,0.88)';

// ─── Orbit geometry (40×40 grid) ─────────────────────────────────────────────
const C = 20; // center
const RING_R = 14;
const MOON_DEG = -35; // moon position on the orbit (screen coords, 0° = 3 o'clock)

const r3 = (n) => Math.round(n * 1000) / 1000;
const polar = (deg, r = RING_R) => {
  const a = (deg * Math.PI) / 180;
  return [r3(C + r * Math.cos(a)), r3(C + r * Math.sin(a))];
};

/**
 * Build the Orbit mark for a given weight. The moon "cuts" the ring: the ring is an open
 * arc whose gap is sized by `knockR` (moon radius + breathing space), so no masks are needed
 * (works identically in SVG, Android VectorDrawable and at tiny sizes).
 */
function orbit({ stroke = 2.3, moonR = 2.4, knockR = 4.5, coreR = 6.4 } = {}) {
  const half = (Math.acos(1 - (knockR * knockR) / (2 * RING_R * RING_R)) * 180) / Math.PI;
  const [sx, sy] = polar(MOON_DEG + half);
  const [ex, ey] = polar(MOON_DEG - half + 360);
  const [mx, my] = polar(MOON_DEG);
  return {
    stroke,
    ringPath: `M${sx} ${sy}A${RING_R} ${RING_R} 0 1 1 ${ex} ${ey}`,
    moon: { cx: mx, cy: my, r: moonR },
    core: { cx: C, cy: C, r: coreR }
  };
}

const REGULAR = orbit();
// Slightly crisper stroke for standard adaptive foreground scaled to ~39 % of the 72 dp mask
const LAUNCHER_FG = orbit({ stroke: 2.4, moonR: 2.45, knockR: 4.6, coreR: 6.4 });
// Heavier cut for status-bar / notification badge sizes (16–24 dp)
const BOLD = orbit({ stroke: 3.1, moonR: 2.9, knockR: 5.3, coreR: 6.6 });

// ─── SVG builders ────────────────────────────────────────────────────────────
const svgMark = (g, { ring = INK, core = INK, moon = ring } = {}) =>
  `<path d="${g.ringPath}" stroke="${ring}" stroke-width="${g.stroke}" fill="none"/>` +
  `<circle cx="${g.core.cx}" cy="${g.core.cy}" r="${g.core.r}" fill="${core}"/>` +
  `<circle cx="${g.moon.cx}" cy="${g.moon.cy}" r="${g.moon.r}" fill="${moon}"/>`;

/** 512×512 icon. shape: 'squircle' | 'circle' | 'full' | 'none'; scale = px per grid unit.
 *  glass=true renders the Nothing OS translucent dark obsidian plate with subtle rim. */
function svgIcon({ shape = 'full', scale = 6.8, mark = REGULAR, colors, bg = SURFACE, glass = false } = {}) {
  const off = 256 - C * scale;
  const plateFill = glass ? LAUNCHER_GLASS : bg;
  const plate =
    shape === 'squircle'
      ? `<rect width="512" height="512" rx="120" fill="${plateFill}"/>`
      : shape === 'circle'
        ? `<circle cx="256" cy="256" r="256" fill="${plateFill}"/>`
        : shape === 'full'
          ? `<rect width="512" height="512" fill="${plateFill}"/>`
          : '';
  // Subtle Nothing OS frosted-obsidian glass depth + hairline perimeter rim (no glossy diagonal wedge).
  const sheen = glass
    ? `<defs>` +
      `<linearGradient id="kora-obsidian-depth" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.06"/>` +
      `<stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0.015"/>` +
      `<stop offset="1" stop-color="#000000" stop-opacity="0.08"/></linearGradient>` +
      `<linearGradient id="kora-obsidian-rim" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.14"/>` +
      `<stop offset="1" stop-color="#FFFFFF" stop-opacity="0.04"/></linearGradient></defs>` +
      (shape === 'circle'
        ? `<circle cx="256" cy="256" r="254.5" fill="url(#kora-obsidian-depth)" stroke="url(#kora-obsidian-rim)" stroke-width="3"/>`
        : `<rect x="1.5" y="1.5" width="509" height="509" rx="118.5" fill="url(#kora-obsidian-depth)" stroke="url(#kora-obsidian-rim)" stroke-width="3"/>`)
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">` +
    plate +
    sheen +
    `<g transform="translate(${r3(off)} ${r3(off)}) scale(${scale})">${svgMark(mark, colors)}</g></svg>\n`
  );
}

// ─── Android VectorDrawable builders ─────────────────────────────────────────
const circlePath = ({ cx, cy, r }) =>
  `M${r3(cx - r)},${cy} a${r},${r} 0 1,0 ${r3(2 * r)},0 a${r},${r} 0 1,0 ${r3(-2 * r)},0`;

function vector({ size, viewport, scale, mark, ring, core, moon = ring }) {
  const t = r3(viewport / 2 - C * scale);
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-brand-icons.mjs — do not edit by hand. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${viewport}"
    android:viewportHeight="${viewport}">
    <group
        android:scaleX="${scale}"
        android:scaleY="${scale}"
        android:translateX="${t}"
        android:translateY="${t}">
        <path
            android:pathData="${mark.ringPath.replace(/A/g, ' A')}"
            android:strokeColor="${ring}"
            android:strokeWidth="${mark.stroke}"
            android:strokeLineCap="butt"
            android:fillColor="#00000000" />
        <path
            android:pathData="${circlePath(mark.core)}"
            android:fillColor="${core}" />
        <path
            android:pathData="${circlePath(mark.moon)}"
            android:fillColor="${moon}" />
    </group>
</vector>
`;
}

const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-brand-icons.mjs — Kora Orbit adaptive icon.
     Translucent frosted-glass background (Nothing OS translucent style): the
     background drawable carries alpha, so the wallpaper shines through the plate.
     <monochrome> enables Nothing OS / Android 13+ themed (monochrome) launcher icons. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/kora_launcher_background" />
    <foreground android:drawable="@drawable/kora_launcher_foreground" />
    <monochrome android:drawable="@drawable/kora_launcher_monochrome" />
</adaptive-icon>
`;

/**
 * Adaptive-icon background (108×108 dp canvas): Nothing OS translucent dark obsidian plate.
 *
 * Calibrated directly against Nothing OS translucent icons (#11181E / rgb(17, 24, 30)):
 *   - Deep frosted obsidian fill (~86–93 % alpha) so underlying wallpaper hues subtly tint
 *     the dark glass without turning milky gray.
 *   - Ultra-subtle circular frosted rim positioned right along the 72 dp visible adaptive
 *     circle mask (r = 35.4 dp around center 54,54), avoiding clipped y=0 bars or loud wedges.
 */
const launcherBackgroundXml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by scripts/generate-brand-icons.mjs — do not edit by hand.
     Nothing OS translucent dark obsidian plate (#11181E family, subtle frosted depth). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:startX="54"
                android:startY="18"
                android:endX="54"
                android:endY="90"
                android:type="linear">
                <item android:offset="0" android:color="#DB182129" />
                <item android:offset="0.52" android:color="#E611181E" />
                <item android:offset="1" android:color="#EE0D1318" />
            </gradient>
        </aapt:attr>
    </path>
    <path
        android:pathData="M18.6,54 a35.4,35.4 0 1,0 70.8,0 a35.4,35.4 0 1,0 -70.8,0"
        android:fillColor="#00000000"
        android:strokeWidth="0.85">
        <aapt:attr name="android:strokeColor">
            <gradient
                android:startX="54"
                android:startY="18.6"
                android:endX="54"
                android:endY="89.4"
                android:type="linear">
                <item android:offset="0" android:color="#1EFFFFFF" />
                <item android:offset="0.5" android:color="#0CFFFFFF" />
                <item android:offset="1" android:color="#06FFFFFF" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`;

// ─── IO helpers ──────────────────────────────────────────────────────────────
function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log('  ✓', path.replace(ROOT + '\\', '').replace(ROOT + '/', ''));
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

const TMP = join(tmpdir(), `kora-icons-${process.pid}`);

function renderPng(svg, size, outPath, browser) {
  mkdirSync(TMP, { recursive: true });
  const html = join(TMP, `r-${size}-${Math.random().toString(36).slice(2)}.html`);
  writeFileSync(
    html,
    `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`
  );
  mkdirSync(dirname(outPath), { recursive: true });
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${outPath}`,
      pathToFileURL(html).href
    ],
    { stdio: 'ignore' }
  );
  console.log('  ✓', outPath.replace(ROOT + '\\', '').replace(ROOT + '/', ''), `(${size}px)`);
}

// ─── Generate ────────────────────────────────────────────────────────────────
console.log('\nKora Orbit · vector assets');

// PWA / web
const iconAny = svgIcon({ shape: 'squircle', scale: 7.2, glass: true });
const iconMaskable = svgIcon({ shape: 'full', scale: 6.8 }); // inside the 80 % maskable safe zone
const iconMono = svgIcon({ shape: 'none', scale: 10, colors: { ring: '#FFFFFF', core: '#FFFFFF' } });
const badgeSvg = svgIcon({ shape: 'none', scale: 11.6, mark: BOLD, colors: { ring: '#FFFFFF', core: '#FFFFFF' } });
const appleTouch = svgIcon({ shape: 'full', scale: 7.2 });

write(join(PUBLIC, 'kora-icon.svg'), iconAny);
write(join(PUBLIC, 'icons', 'kora-maskable.svg'), iconMaskable);
write(join(PUBLIC, 'icons', 'kora-monochrome.svg'), iconMono);

// Android adaptive icon (108 dp canvas, 72 dp visible, 66 dp safe zone)
// Translucent obsidian background drawable replaces the former opaque color plate.
// Foreground uses pure monochrome white at scale 0.96 (~40 % of visible 72 dp circle)
// to match Nothing OS's translucent monochrome icon set seamlessly; <monochrome> stays
// at scale 1.2 because Nothing Launcher scales themed <monochrome> layers to ~37 %.
rmSync(join(RES, 'values', 'kora_launcher_background.xml'), { force: true });
write(join(RES, 'drawable', 'kora_launcher_background.xml'), launcherBackgroundXml);
write(join(RES, 'drawable', 'kora_launcher_foreground.xml'),
  vector({ size: 108, viewport: 108, scale: 0.96, mark: LAUNCHER_FG, ring: '#FFFFFFFF', core: '#FFFFFFFF' }));
write(join(RES, 'drawable', 'kora_launcher_monochrome.xml'),
  vector({ size: 108, viewport: 108, scale: 1.2, mark: REGULAR, ring: '#FFFFFFFF', core: '#FFFFFFFF' }));
write(join(RES, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveIconXml);
write(join(RES, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveIconXml);

// Status-bar / notification small icon (white alpha silhouette, 24 dp)
write(join(RES, 'drawable', 'ic_stat_kora.xml'),
  vector({ size: 24, viewport: 40, scale: 1, mark: BOLD, ring: '#FFFFFFFF', core: '#FFFFFFFF' }));

const browser = findBrowser();
if (!browser) {
  console.warn('\n⚠ No Chrome/Edge found (set CHROME_PATH). Skipping PNG rendering.\n');
  process.exit(0);
}

console.log('\nKora Orbit · raster assets');
try {
  renderPng(iconAny, 192, join(PUBLIC, 'icons', 'kora-192.png'), browser);
  renderPng(iconAny, 512, join(PUBLIC, 'icons', 'kora-512.png'), browser);
  renderPng(iconMaskable, 192, join(PUBLIC, 'icons', 'kora-maskable-192.png'), browser);
  renderPng(iconMaskable, 512, join(PUBLIC, 'icons', 'kora-maskable-512.png'), browser);
  renderPng(appleTouch, 180, join(PUBLIC, 'icons', 'apple-touch-icon.png'), browser);
  renderPng(badgeSvg, 96, join(PUBLIC, 'icons', 'kora-badge-96.png'), browser);

  // Legacy launcher PNGs (API < 26). Adaptive XML above takes precedence on API 26+.
  const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const legacySquare = svgIcon({ shape: 'squircle', scale: 6.8, mark: LAUNCHER_FG, glass: true });
  const legacyRound = svgIcon({ shape: 'circle', scale: 6.8, mark: LAUNCHER_FG, glass: true });
  for (const [dpi, px] of Object.entries(densities)) {
    renderPng(legacySquare, px, join(RES, `mipmap-${dpi}`, 'ic_launcher.png'), browser);
    renderPng(legacyRound, px, join(RES, `mipmap-${dpi}`, 'ic_launcher_round.png'), browser);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log('\nDone. Run `npm run cap:sync` to copy android-native/ into the Capacitor android/ project.\n');
