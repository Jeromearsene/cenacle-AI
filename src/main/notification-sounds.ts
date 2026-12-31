// Which sound a system notification plays. macOS only: it looks the file up by name in the
// app's Contents/Resources, where electron-builder.yml copies resources/sounds/. Where the file
// is missing (`yarn dev`) or the system takes no sound, the default one is played. No dependency
// on Electron: testable without launching the app.
import type { NotificationKind } from '../shared/notifications';

/** What a service has to say (Claude's finished answer, say). */
export const SERVICE_SOUND = 'cenacle-service.wav';
/** What Cénacle has to say (limit back, message sent or not). */
export const APP_SOUND = 'cenacle-app.wav';

export const notificationSound = (kind: NotificationKind): string =>
  kind === 'site' ? SERVICE_SOUND : APP_SOUND;
