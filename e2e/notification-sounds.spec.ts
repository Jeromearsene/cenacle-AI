import fs from 'node:fs';
import path from 'node:path';
import { APP_SOUND, notificationSound, SERVICE_SOUND } from '../src/main/notification-sounds';
import { NOTIFICATION_KINDS } from '../src/shared/notifications';
import { expect, test } from './fixtures';

const root = path.join(__dirname, '..');

test('the services have one sound, Cénacle another', () => {
  for (const kind of NOTIFICATION_KINDS) {
    expect(notificationSound(kind)).toBe(kind === 'site' ? SERVICE_SOUND : APP_SOUND);
  }
  expect(SERVICE_SOUND).not.toBe(APP_SOUND);
});

test('the sounds are shipped in the resources of the macOS app', () => {
  for (const file of [SERVICE_SOUND, APP_SOUND]) {
    const sound = fs.readFileSync(path.join(root, 'resources/sounds', file));
    expect(sound.toString('ascii', 0, 4)).toBe('RIFF');
    // 1 is linear PCM, one of the formats macOS takes for a notification.
    expect(sound.readUInt16LE(20)).toBe(1);
  }
  const config = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  expect(config).toContain('{ from: resources/sounds, to: . }');
});
