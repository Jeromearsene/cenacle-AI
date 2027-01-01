// The sounds of the system notifications, on macOS only. A notification names its sound and macOS
// plays it, so Focus modes and the sound switch of System Settings apply to it. macOS played the
// default sound when the file was only in the app's Contents/Resources (seen on a real Mac), so
// the app also copies it to ~/Library/Sounds, where macOS finds it. Where the file is missing
// (`yarn dev`) or the system takes no sound, the default one is played. No dependency on
// Electron: testable without launching the app.
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { NotificationKind } from '../shared/notifications';

/** What a service has to say (Claude's finished answer, say). */
export const SERVICE_SOUND = 'cenacle-bois.caf';
/** What Cénacle has to say (limit back, message sent or not). */
export const APP_SOUND = 'cenacle-cercle.caf';

export const notificationSound = (kind: NotificationKind): string =>
  kind === 'site' ? SERVICE_SOUND : APP_SOUND;

/** Copies the sounds from one folder to another, over the ones of an earlier version. */
export async function installSounds(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true });
  for (const file of [SERVICE_SOUND, APP_SOUND]) {
    await copyFile(path.join(from, file), path.join(to, file));
  }
}
