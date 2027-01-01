import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readSecret,
  type SafeStorage,
  type Secrets,
  systemSecrets,
  writeSecret,
} from '../src/main/secret-file';
import { expect, test } from './fixtures';

// A key of the test's own: the bytes are reversed, so a file that holds the text as it is shows.
const keyed = (key: string, available = true): Secrets => ({
  available: () => available,
  encrypt: (text) => Buffer.from(`${key}:${[...text].reverse().join('')}`),
  decrypt: (data) => {
    const [given, ...rest] = data.toString().split(':');
    if (given !== key) throw new Error('wrong key');
    return [...rest.join(':')].reverse().join('');
  },
});

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'secret-'));

test.describe('a file of secrets', () => {
  test('is encrypted when the system can, and read back', () => {
    const file = path.join(folder(), 'store.json');
    const text = JSON.stringify({ privateKey: 'a-private-key', n: 1 });
    expect(writeSecret(file, text, keyed('k1'))).toBe(true);
    const onDisk = fs.readFileSync(file, 'utf8');
    expect(onDisk).not.toContain('a-private-key');
    expect(readSecret(file, keyed('k1'))).toEqual({ status: 'ok', text, plain: false });
    if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  test('stays plain text, as it always was, when the system cannot', () => {
    const file = path.join(folder(), 'store.json');
    expect(writeSecret(file, '{"a":1}', keyed('k1', false))).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"a":1}');
    expect(readSecret(file, keyed('k1', false))).toEqual({
      status: 'ok',
      text: '{"a":1}',
      plain: true,
    });
  });

  test('a plain file written before is read, and said to be one so it can be encrypted', () => {
    const file = path.join(folder(), 'store.json');
    fs.writeFileSync(file, '{"old":true}');
    expect(readSecret(file, keyed('k1'))).toEqual({
      status: 'ok',
      text: '{"old":true}',
      plain: true,
    });
  });

  test('a file whose key is gone is unreadable, and nothing is guessed from it', () => {
    const file = path.join(folder(), 'store.json');
    writeSecret(file, '{"a":1}', keyed('k1'));
    expect(readSecret(file, keyed('k2'))).toEqual({ status: 'unreadable' });
    expect(readSecret(file, keyed('k1', false))).toEqual({ status: 'unreadable' });
  });

  test('a missing file says so', () => {
    expect(readSecret(path.join(folder(), 'none.json'), keyed('k1'))).toEqual({
      status: 'missing',
    });
  });

  test('an encryption that fails writes the text as it was, and no temporary file stays', () => {
    const dir = folder();
    const file = path.join(dir, 'store.json');
    const broken: Secrets = {
      available: () => true,
      encrypt: () => {
        throw new Error('no key');
      },
      decrypt: () => '',
    };
    expect(writeSecret(file, '{"a":1}', broken)).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"a":1}');
    expect(fs.readdirSync(dir)).toEqual(['store.json']);
  });

  test('a write that cannot be made throws and leaves nothing half written', () => {
    const dir = folder();
    expect(() => writeSecret(path.join(dir, 'missing', 'store.json'), '{}', keyed('k1'))).toThrow();
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

test.describe('what the system keeps for the app', () => {
  // A storage that notes what it is asked.
  const storage = (backend = 'gnome_libsecret') => {
    const calls: string[] = [];
    const safeStorage: SafeStorage = {
      isEncryptionAvailable: () => {
        calls.push('available');
        return true;
      },
      getSelectedStorageBackend: () => backend,
      encryptString: (text) => Buffer.from(text),
      decryptString: (data) => data.toString(),
    };
    return { calls, safeStorage };
  };

  test('the Keychain of macOS is never asked, so no password is asked after an update', () => {
    const { calls, safeStorage } = storage();
    const file = path.join(folder(), 'store.json');
    const secrets = systemSecrets('darwin', safeStorage);
    expect(writeSecret(file, '{"a":1}', secrets)).toBe(false);
    expect(readSecret(file, secrets)).toEqual({ status: 'ok', text: '{"a":1}', plain: true });
    expect(calls).toEqual([]);
  });

  test('it is used on Windows and on Linux, but not a Linux store with a fixed key', () => {
    expect(systemSecrets('win32', storage().safeStorage).available()).toBe(true);
    expect(systemSecrets('linux', storage().safeStorage).available()).toBe(true);
    expect(systemSecrets('linux', storage('basic_text').safeStorage).available()).toBe(false);
  });
});
