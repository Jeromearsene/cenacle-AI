// The sounds of the system notifications, on macOS only. The notification is raised silent and
// Cénacle plays the file itself when it is shown: named in the notification, a sound of the app
// stayed silent on a real Mac. No dependency on Electron: testable without launching the app.
import type { NotificationKind } from '../shared/notifications';

/** What a service has to say (Claude's finished answer, say). */
export const SERVICE_SOUND = 'cenacle-service.wav';
/** What Cénacle has to say (limit back, message sent or not). */
export const APP_SOUND = 'cenacle-app.wav';

export const notificationSound = (kind: NotificationKind): string =>
  kind === 'site' ? SERVICE_SOUND : APP_SOUND;

/**
 * A notification with its sound. `create` builds it, silent when told to; `play` is then called
 * once the system has shown it. Elsewhere than on macOS, the system keeps its own sound.
 */
export function withSound<N extends { once(event: 'show', listener: () => void): unknown }>(
  create: (silent: boolean) => N,
  file: string,
  platform: NodeJS.Platform,
  play: (file: string) => void
): N {
  const own = platform === 'darwin';
  const notification = create(own);
  if (own) notification.once('show', () => play(file));
  return notification;
}
