#!/usr/bin/env node
// Signs the packaged macOS app again with the project's own self-signed certificate, when there
// is one (electron-builder's `afterSign` hook).
//
// An ad-hoc signature has no identity of its own: the requirement macOS derives from it (the
// "designated requirement") is the hash of that very build. Homebrew compares it from one version
// to the next, and warns "cenacle's signer changed" at every upgrade. With one certificate kept
// across releases, the requirement names the certificate and stays the same. This is free, but it
// is not a Developer ID signature: Gatekeeper still does not know the app.
//
// electron-builder only picks up certificates the system trusts, which a self-signed one is not:
// it signs ad hoc (`mac.identity`), then this replaces that signature.
//
// The certificate comes from MAC_SIGN_P12 (the .p12 in base64) and MAC_SIGN_P12_PASSWORD (see
// scripts/signing/create-mac-cert.sh). Without them the app stays signed ad hoc.
//
//   node scripts/signing/sign-mac.mjs path/to/Cenacle.app

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The certificate given by the environment, or null when there is none. */
export function readCertificate(env) {
  const p12 = env.MAC_SIGN_P12 ?? '';
  const password = env.MAC_SIGN_P12_PASSWORD ?? '';
  if (!p12 && !password) return null;
  if (!p12 || !password) {
    throw new Error('Set both MAC_SIGN_P12 and MAC_SIGN_P12_PASSWORD, or neither');
  }
  return { p12: Buffer.from(p12, 'base64'), password };
}

/** The SHA-1 of the first identity listed by `security find-identity`. */
export function parseIdentity(output) {
  return /^\s*\d+\)\s+([0-9A-F]{40})\s/m.exec(output)?.[1] ?? null;
}

/** The paths printed by `security list-keychains`, one quoted path per line. */
export function parseKeychains(output) {
  return output
    .split('\n')
    .map((line) => line.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);
}

export function signArguments(app, identity, keychain) {
  return [
    '--force',
    '--deep',
    '--sign',
    identity,
    '--keychain',
    keychain,
    // Keeps what electron-builder put on each binary of the bundle.
    '--preserve-metadata=identifier,entitlements',
    app,
  ];
}

/** Does this `codesign -d -r-` output name a certificate, rather than the hash of one build? */
export function survivesUpdates(requirement) {
  return (
    /^(# )?designated => .*\bcertificate (leaf|root)\b/m.test(requirement) &&
    !/\bcdhash\b/.test(requirement)
  );
}

// The arguments of `security` hold passwords: an error must not repeat the command line.
function run(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe' });
  } catch (error) {
    throw new Error(`${command} ${args[0]} failed: ${error.stderr ?? error.code}`);
  }
}

/** Signs `app` with the certificate, through a keychain that only lives for this call. */
export function signMac(app, certificate, log = console.log) {
  const folder = mkdtempSync(path.join(tmpdir(), 'cenacle-sign-'));
  const keychain = path.join(folder, 'signing.keychain');
  const keychainPassword = randomBytes(24).toString('hex');
  const searchList = parseKeychains(run('security', ['list-keychains', '-d', 'user']));
  const setSearchList = (keychains) =>
    run('security', ['list-keychains', '-d', 'user', '-s', ...keychains]);

  try {
    const p12 = path.join(folder, 'certificate.p12');
    writeFileSync(p12, certificate.p12, { mode: 0o600 });
    run('security', ['create-keychain', '-p', keychainPassword, keychain]);
    run('security', ['unlock-keychain', '-p', keychainPassword, keychain]);
    run('security', [
      'import',
      p12,
      '-k',
      keychain,
      '-P',
      certificate.password,
      '-T',
      '/usr/bin/codesign',
    ]);
    // Lets codesign use the key without a dialog.
    run('security', [
      'set-key-partition-list',
      '-S',
      'apple-tool:,apple:',
      '-s',
      '-k',
      keychainPassword,
      keychain,
    ]);
    setSearchList([keychain, ...searchList]);

    // Without `-v`: a self-signed certificate is not "valid" for the system, only usable.
    const identity = parseIdentity(
      run('security', ['find-identity', '-p', 'codesigning', keychain])
    );
    if (!identity) throw new Error('No code signing identity in MAC_SIGN_P12');

    run('codesign', signArguments(app, identity, keychain));
    run('codesign', ['--verify', '--deep', '--strict', app]);
    const requirement = run('codesign', ['-d', '-r-', app]);
    if (!survivesUpdates(requirement)) {
      throw new Error(`The signature would not survive an update: ${requirement}`);
    }
    log(`Signed ${path.basename(app)} with the release certificate. ${requirement.trim()}`);
  } finally {
    setSearchList(searchList);
    rmSync(folder, { recursive: true, force: true });
  }
}

export default async function afterSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const certificate = readCertificate(process.env);
  if (!certificate) {
    const prefix = process.env.GITHUB_ACTIONS ? '::warning::' : '';
    console.log(`${prefix}No release certificate (MAC_SIGN_P12): the app stays signed ad hoc.`);
    return;
  }
  const name = `${context.packager.appInfo.productFilename}.app`;
  signMac(path.join(context.appOutDir, name), certificate);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const certificate = readCertificate(process.env);
  if (!process.argv[2] || !certificate) {
    console.error('Usage: MAC_SIGN_P12=… MAC_SIGN_P12_PASSWORD=… node sign-mac.mjs <app>');
    process.exit(1);
  }
  signMac(process.argv[2], certificate);
}
