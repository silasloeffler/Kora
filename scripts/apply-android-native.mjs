#!/usr/bin/env node
/**
 * Copies the version-controlled native overlay (android-native/) into the
 * Capacitor-generated android/ project: Java sources, AndroidManifest and the
 * Kora Orbit launcher / notification resources (adaptive + Nothing OS themed icon).
 *
 * Runs automatically as part of `npm run cap:sync`.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'android-native');
const DEST = join(ROOT, 'android');

// Canonical monotonic Android release version (must ALWAYS be >= previously installed APK
// so Android 15–17 / Nothing OS 5 allows seamless in-place updates without downgrade errors).
const ANDROID_VERSION_CODE = 5;
const ANDROID_VERSION_NAME = '1.5';

if (!existsSync(SRC)) {
  console.warn('⚠ android-native/ not found next to this project — overlay skipped.');
  process.exit(0);
}

if (!existsSync(DEST)) {
  console.warn('⚠ android/ not found — run `npx cap add android` first. Overlay skipped.');
  process.exit(0);
}

cpSync(SRC, DEST, { recursive: true, force: true });

// Enforce monotonic versionCode / versionName in android/app/build.gradle so fresh
// `npx cap add android` scaffolds never regress back to versionCode 1.
const appGradlePath = join(DEST, 'app', 'build.gradle');
if (existsSync(appGradlePath)) {
  const rawGradle = readFileSync(appGradlePath, 'utf8');
  const nextGradle = rawGradle
    .replace(/versionCode\s+\d+/, `versionCode ${ANDROID_VERSION_CODE}`)
    .replace(/versionName\s+["'][^"']+["']/, `versionName "${ANDROID_VERSION_NAME}"`);
  if (nextGradle !== rawGradle) {
    writeFileSync(appGradlePath, nextGradle);
  }
}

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

console.log(
  `✓ android-native/ overlay applied to android/ (v${ANDROID_VERSION_NAME} / code ${ANDROID_VERSION_CODE}, Kora Orbit translucent icons, splash, manifest, native sources)`
);
