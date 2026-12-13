#!/usr/bin/env node
/**
 * Copies the version-controlled native overlay (android-native/) into the
 * Capacitor-generated android/ project: Java sources, AndroidManifest and the
 * Kora Orbit launcher / notification resources (adaptive + Nothing OS themed icon).
 *
 * Runs automatically as part of `npm run cap:sync`.
 */
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'android-native');
const DEST = join(ROOT, 'android');

if (!existsSync(SRC)) {
  console.warn('⚠ android-native/ not found next to this project — overlay skipped.');
  process.exit(0);
}

if (!existsSync(DEST)) {
  console.warn('⚠ android/ not found — run `npx cap add android` first. Overlay skipped.');
  process.exit(0);
}

cpSync(SRC, DEST, { recursive: true, force: true });

// Remove legacy Capacitor raster splash.png files and obsolete opaque launcher background color
const resDir = join(DEST, 'app', 'src', 'main', 'res');
if (existsSync(resDir)) {
  rmSync(join(resDir, 'values', 'kora_launcher_background.xml'), { force: true });
  for (const entry of readdirSync(resDir, { withFileTypes: true })) {
    if (entry.isDirectory() && /^drawable/.test(entry.name)) {
      const legacySplash = join(resDir, entry.name, 'splash.png');
      if (existsSync(legacySplash)) {
        rmSync(legacySplash, { force: true });
      }
    }
  }
}

console.log('✓ android-native/ overlay applied to android/ (Kora Orbit icons, splash, manifest, native sources)');
