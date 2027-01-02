import { app } from 'electron';
import { autoUpdater } from 'electron-updater';

/** Where a newer version is downloaded from. */
export const RELEASES_URL = 'https://github.com/Jeromearsene/cenacle-AI/releases/latest';

/**
 * Checks GitHub Releases for a newer version and downloads it in the background; the update is
 * applied the next time the app quits. Only in a packaged app: from source (`yarn dev`) there is
 * nothing to update. Gives back the newer version, or null if there is none (or no answer).
 * `announce` lets the system tell when it is downloaded. CENACLE_TEST_UPDATE_VERSION stands for a
 * newer version in the tests (ignored in a packaged app).
 *
 * Notes:
 * - macOS only installs updates for a signed app. Until the app is signed, the check fails and
 *   the failure is only logged: macOS users download the new version by hand.
 * - Linux updates work for the AppImage, not for the .deb.
 */
export async function checkForUpdates({ announce = true } = {}): Promise<string | null> {
  if (!app.isPackaged) return process.env.CENACLE_TEST_UPDATE_VERSION || null;
  if (process.env.CENACLE_DISABLE_UPDATES) return null;
  autoUpdater.logger = console;
  try {
    const result = await (announce
      ? autoUpdater.checkForUpdatesAndNotify()
      : autoUpdater.checkForUpdates());
    result?.downloadPromise?.catch((err) => console.error('Update download failed:', err));
    return result?.isUpdateAvailable ? result.updateInfo.version : null;
  } catch (err) {
    console.error('Update check failed:', err);
    return null;
  }
}
