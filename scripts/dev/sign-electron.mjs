#!/usr/bin/env node
// Signs the Electron.app that `yarn dev` runs (node_modules/electron/dist) so that macOS displays
// its notifications. Electron ships it with only the linker's automatic signature, which does not
// cover the bundle: the system then refuses every notification (`UNErrorDomain error 1`) and
// nothing appears. An ad-hoc signature (free, no Apple account) is enough.
//
// It runs before `yarn dev` and `yarn start`, not after `yarn install`: Yarn 4 only runs the
// project's `postinstall` when the project has to be built, so a reinstall or an update of
// Electron does not reliably run it. The check costs a few milliseconds. Run it by hand with
// `yarn sign:electron`.
//
// A copy that is already signed properly is left alone, so a certificate of your own (for
// example a self-signed "Cenacle Dev") is never replaced. It never stops the app from starting:
// the worst case is a warning. Packaged builds are not concerned: electron-builder signs them
// (`mac.identity` in electron-builder.yml).
//
//   node scripts/dev/sign-electron.mjs
//
// CENACLE_SKIP_DEV_SIGN=1 turns it off. Nothing is done outside macOS, nor in CI.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const ELECTRON_APP = path.join(ROOT, 'node_modules/electron/dist/Electron.app');

/**
 * Why nothing should be done, or null when the app should be looked at. Pure: no file, no process.
 */
export function skipReason({ platform, env, appExists }) {
  if (platform !== 'darwin') return 'not macOS';
  if (env.CENACLE_SKIP_DEV_SIGN) return 'turned off by CENACLE_SKIP_DEV_SIGN';
  if (env.CI) return 'running in CI';
  if (!appExists) return 'Electron.app is not installed';
  return null;
}

/**
 * Does this `codesign -dv` output describe an app that still needs signing? Electron's own copy
 * says `linker-signed` and `Sealed Resources=none`: only the executable is signed, not the bundle.
 * A bundle that is really signed (ad hoc or with a certificate) says `Sealed Resources version=…`.
 */
export function needsSigning(codesignOutput) {
  return !/Sealed Resources version=/.test(codesignOutput);
}

/** The command that signs the bundle ad hoc, as an argument list (no shell involved). */
export function signArguments(app) {
  return ['--force', '--deep', '--sign', '-', app];
}

// `codesign -dv` writes what it finds on stderr (even when it succeeds), and exits with an error
// when nothing is signed: read both streams whatever the exit code is.
function describeSignature(app) {
  const result = spawnSync('codesign', ['-dv', app], { encoding: 'utf8' });
  return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

export function signElectron({ app = ELECTRON_APP, log = console.log } = {}) {
  const reason = skipReason({
    platform: process.platform,
    env: process.env,
    appExists: existsSync(app),
  });
  if (reason) return log(`Electron.app signing skipped: ${reason}.`);

  const described = describeSignature(app);
  if (!needsSigning(described)) return log('Electron.app is already signed: left as it is.');

  execFileSync('codesign', signArguments(app), { stdio: 'pipe' });
  if (needsSigning(describeSignature(app))) {
    throw new Error('codesign ran, but the bundle still does not look signed');
  }
  log('Electron.app signed (ad hoc): macOS can now display notifications in `yarn dev`.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    signElectron();
  } catch (error) {
    // Notifications are a nicety of development: never break `yarn install` for them.
    console.warn(`Could not sign Electron.app: ${error.message}`);
    console.warn('Notifications will not show in `yarn dev`. See "Testing notifications on macOS"');
    console.warn('in CONTRIBUTING.md to sign it by hand.');
  }
}
