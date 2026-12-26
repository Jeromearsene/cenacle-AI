import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import afterSign, {
  parseIdentity,
  parseKeychains,
  readCertificate,
  signArguments,
  survivesUpdates,
} from './sign-mac.mjs';

const CREATE = fileURLToPath(new URL('./create-mac-cert.sh', import.meta.url));

test('no certificate means the app stays as electron-builder signed it', () => {
  assert.equal(readCertificate({}), null);
  // GitHub gives an empty string for a secret that does not exist.
  assert.equal(readCertificate({ MAC_SIGN_P12: '', MAC_SIGN_P12_PASSWORD: '' }), null);
});

test('half a certificate is an error, not a silent ad-hoc release', () => {
  assert.throws(() => readCertificate({ MAC_SIGN_P12: 'QUJD' }), /both/);
  assert.throws(() => readCertificate({ MAC_SIGN_P12_PASSWORD: 'secret' }), /both/);
});

test('the certificate is decoded from base64', () => {
  const read = readCertificate({ MAC_SIGN_P12: 'QUJD\n', MAC_SIGN_P12_PASSWORD: 'secret' });
  assert.equal(read.p12.toString(), 'ABC');
  assert.equal(read.password, 'secret');
});

test('nothing is done for the other systems', async () => {
  await afterSign({ electronPlatformName: 'linux' });
  await afterSign({ electronPlatformName: 'win32' });
});

test('finds an identity the system does not trust', () => {
  const output = [
    'Policy: Code Signing',
    '  Matching identities',
    '  1) 0123456789ABCDEF0123456789ABCDEF01234567 "Cenacle Release Signing" (CSSMERR_TP_NOT_TRUSTED)',
    '     1 identities found',
  ].join('\n');
  assert.equal(parseIdentity(output), '0123456789ABCDEF0123456789ABCDEF01234567');
  assert.equal(parseIdentity('     0 identities found'), null);
});

test('reads the keychain search list', () => {
  assert.deepEqual(parseKeychains('    "/a/login.keychain-db"\n    "/b b/x.keychain"\n'), [
    '/a/login.keychain-db',
    '/b b/x.keychain',
  ]);
});

test('signs the whole bundle with the given identity', () => {
  const args = signArguments('/x/Cenacle.app', 'ABC', '/k');
  assert.deepEqual(args.slice(0, 6), ['--force', '--deep', '--sign', 'ABC', '--keychain', '/k']);
  assert.equal(args.at(-1), '/x/Cenacle.app');
});

test('only a requirement naming a certificate survives an update', () => {
  const identifier = 'identifier "io.github.jeromearsene.cenacle"';
  assert.equal(survivesUpdates(`designated => ${identifier} and certificate leaf = H"ab"`), true);
  assert.equal(survivesUpdates(`designated => ${identifier} and certificate root = H"ab"`), true);
  assert.equal(survivesUpdates('# designated => cdhash H"ab" or cdhash H"cd"'), false);
  assert.equal(survivesUpdates(''), false);
});

test('the certificate script makes a code signing .p12, and never overwrites one', {
  skip: process.platform === 'win32',
}, () => {
  const root = mkdtempSync(path.join(tmpdir(), 'cenacle-cert-'));
  const folder = path.join(root, 'signing');
  // macOS keeps the system's own openssl: its .p12 files are the ones `security` reads.
  const openssl = existsSync('/usr/bin/openssl') ? '/usr/bin/openssl' : 'openssl';
  const env = { ...process.env, OPENSSL: openssl };
  try {
    execFileSync('sh', [CREATE, folder], { env, stdio: 'pipe' });
    const certificate = execFileSync(
      openssl,
      ['x509', '-in', path.join(folder, 'cert.pem'), '-noout', '-text'],
      { encoding: 'utf8' }
    );
    assert.match(certificate, /Code Signing/);
    assert.ok(readFileSync(path.join(folder, 'cenacle-signing.p12')).length > 0);
    assert.ok(readFileSync(path.join(folder, 'password.txt'), 'utf8').length >= 32);
    assert.equal(existsSync(path.join(folder, 'key.pem')), false);
    assert.throws(() => execFileSync('sh', [CREATE, folder], { env, stdio: 'pipe' }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
