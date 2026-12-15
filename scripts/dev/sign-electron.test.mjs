import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsSigning, signArguments, skipReason } from './sign-electron.mjs';

// What `codesign -dv` printed on a fresh Electron.app (linker signature only).
const LINKER_SIGNED = `Executable=/x/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron
Identifier=Electron
Format=app bundle with Mach-O thin (arm64)
CodeDirectory v=20400 size=392 flags=0x20002(adhoc,linker-signed) hashes=9+0 location=embedded
Signature=adhoc
Info.plist=not bound
TeamIdentifier=not set
Sealed Resources=none
Internal requirements=none`;

const AD_HOC_BUNDLE = `Identifier=com.github.Electron
Format=app bundle with Mach-O thin (arm64)
CodeDirectory v=20400 size=1058 flags=0x2(adhoc) hashes=24+7 location=embedded
Signature=adhoc
Info.plist entries=28
TeamIdentifier=not set
Sealed Resources version=2 rules=13 files=120`;

const CERTIFICATE = `Identifier=com.github.Electron
CodeDirectory v=20400 size=1058 flags=0x0(none) hashes=24+7 location=embedded
Authority=Cenacle Dev
Info.plist entries=28
Sealed Resources version=2 rules=13 files=120`;

const macOS = { platform: 'darwin', env: {}, appExists: true };

test('a fresh Electron.app (linker signature only) needs signing', () => {
  assert.equal(needsSigning(LINKER_SIGNED), true);
});

test('an app that codesign says is not signed at all needs signing', () => {
  assert.equal(needsSigning('/x/Electron.app: code object is not signed at all'), true);
  assert.equal(needsSigning(''), true);
});

test('a bundle signed ad hoc is left alone', () => {
  assert.equal(needsSigning(AD_HOC_BUNDLE), false);
});

test("the developer's own certificate is never replaced", () => {
  assert.equal(needsSigning(CERTIFICATE), false);
});

test('only macOS, outside CI, with Electron installed, gets looked at', () => {
  assert.equal(skipReason(macOS), null);
  assert.match(skipReason({ ...macOS, platform: 'linux' }), /not macOS/);
  assert.match(skipReason({ ...macOS, platform: 'win32' }), /not macOS/);
  assert.match(skipReason({ ...macOS, env: { CI: 'true' } }), /CI/);
  assert.match(skipReason({ ...macOS, env: { CENACLE_SKIP_DEV_SIGN: '1' } }), /CENACLE_SKIP/);
  assert.match(skipReason({ ...macOS, appExists: false }), /not installed/);
});

test('signs the whole bundle ad hoc, forcing over the linker signature', () => {
  assert.deepEqual(signArguments('/x/Electron.app'), [
    '--force',
    '--deep',
    '--sign',
    '-',
    '/x/Electron.app',
  ]);
});
