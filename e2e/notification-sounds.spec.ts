import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  APP_SOUND,
  installSounds,
  notificationSound,
  SERVICE_SOUND,
} from '../src/main/notification-sounds';
import { NOTIFICATION_KINDS } from '../src/shared/notifications';
import { expect, test } from './fixtures';

const root = path.join(__dirname, '..');
const shipped = path.join(root, 'resources/sounds');

test('the services have one sound, Cénacle another', () => {
  for (const kind of NOTIFICATION_KINDS) {
    expect(notificationSound(kind)).toBe(kind === 'site' ? SERVICE_SOUND : APP_SOUND);
  }
  expect(SERVICE_SOUND).not.toBe(APP_SOUND);
});

test('the sounds are copied where macOS looks for them, over older ones', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-sounds-'));
  const library = path.join(home, 'Library', 'Sounds');
  try {
    await installSounds(shipped, library);
    fs.writeFileSync(path.join(library, APP_SOUND), 'older');
    await installSounds(shipped, library);
    for (const file of [SERVICE_SOUND, APP_SOUND]) {
      const copy = fs.readFileSync(path.join(library, file));
      expect(copy.equals(fs.readFileSync(path.join(shipped, file)))).toBe(true);
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('the sounds are shipped in the resources of the macOS app', () => {
  for (const file of [SERVICE_SOUND, APP_SOUND]) {
    const sound = fs.readFileSync(path.join(shipped, file));
    expect(sound.toString('ascii', 0, 4)).toBe('caff');
    // Linear PCM, one of the formats macOS takes for a notification.
    expect(sound.toString('ascii', 28, 32)).toBe('lpcm');
  }
  const config = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  expect(config).toContain('{ from: resources/sounds, to: . }');
});

test('uninstalling with Homebrew can remove the copies', () => {
  const cask = fs.readFileSync(path.join(root, 'Casks/cenacle.rb'), 'utf8');
  for (const file of [SERVICE_SOUND, APP_SOUND]) {
    expect(cask).toContain(`"~/Library/Sounds/${file}"`);
  }
});
