// A passive check of what Cénacle relies on in a service's page: for now the message box, which
// automatic messages are typed in. The markup is the service's to change and nothing says when it
// does, so, on the pages the user has open anyway, the app looks whether the box is there and
// writes in the journal when it is not. Nothing is sent, typed, focused or read: only "is it
// there". No dependency on Electron.

import type { AutoSendShape } from './auto-send';
import type { Detail } from './diagnostics-log';

/** The page being looked at. */
export interface LandmarkPage {
  /** The current address, or an empty string once the page is gone. */
  url(): string;
  /** Runs a script in the page and gives back what it returns. */
  run(script: string): Promise<unknown>;
}

export interface LandmarkTimeouts {
  /** How long the box is given to show up. */
  appear: number;
  /** For one look: a page can leave a script unanswered. */
  read: number;
  /** Between two looks. */
  poll: number;
}

export const DEFAULT_LANDMARK_TIMEOUTS: LandmarkTimeouts = {
  appear: 20_000,
  read: 3_000,
  poll: 500,
};

/**
 * Misses before the box is taken as gone: one page alone can be odd (a deleted conversation), so
 * the same conversation only counts once.
 */
export const LOST_AFTER = 2;

/** `unknown`: this page cannot tell (an error page, another site, no answer). */
type Look = 'found' | 'missing' | 'unknown';

/** Is the box in the page? An error page or an anti-bot challenge does not count as a page. */
export function landmarkScript(selector: string, origin: string): string {
  return `(() => {
    if (location.origin !== ${JSON.stringify(origin)}) return 'unknown';
    const status = performance.getEntriesByType('navigation')[0]?.responseStatus ?? 0;
    if (status >= 400) return 'unknown';
    return document.querySelector(${JSON.stringify(selector)}) ? 'found' : 'missing';
  })()`;
}

/** The path of `url` when it is a page where the box is expected (a new chat, a conversation). */
export function checkedPath(url: string, origin: string, shape: AutoSendShape): string | null {
  try {
    const { origin: at, pathname } = new URL(url);
    if (at !== origin) return null;
    return pathname === shape.newChatPath || shape.conversationPath.test(pathname)
      ? pathname
      : null;
  } catch {
    return null;
  }
}

export interface LandmarkCheck {
  /**
   * The page of an account shows another address. `loaded` is true for a full load, false when
   * the page changed its address by itself.
   */
  navigated(
    id: string,
    page: LandmarkPage,
    origin: string,
    shape: AutoSendShape,
    loaded: boolean
  ): void;
  /** Forgets an account (its page is closed). */
  forget(id: string): void;
}

interface Watched {
  /** Bumped to drop the look in progress. */
  run: number;
  /** The path being looked at, or null. */
  pending: string | null;
  misses: number;
  lastMiss: string | null;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createLandmarkCheck({
  record,
  changed = () => {},
  timeouts = DEFAULT_LANDMARK_TIMEOUTS,
}: {
  record: (event: string, id: string, detail: Detail) => void;
  /** The box of an account is taken as gone (`lost`), or is there again. */
  changed?: (id: string, lost: boolean) => void;
  timeouts?: LandmarkTimeouts;
}): LandmarkCheck {
  const watched = new Map<string, Watched>();

  const look = async (page: LandmarkPage, script: string): Promise<Look> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unanswered = new Promise<Look>((resolve) => {
      timer = setTimeout(resolve, timeouts.read, 'unknown');
    });
    const answer = page.run(script).then(
      (value): Look => (value === 'found' || value === 'missing' ? value : 'unknown'),
      (): Look => 'unknown'
    );
    const result = await Promise.race([answer, unanswered]);
    clearTimeout(timer);
    return result;
  };

  const found = (id: string, state: Watched) => {
    const wasLost = state.misses >= LOST_AFTER;
    if (state.misses > 0) record('landmark-found', id, { landmark: 'composer' });
    state.misses = 0;
    state.lastMiss = null;
    if (wasLost) changed(id, false);
  };

  const missing = (id: string, state: Watched, path: string, shape: AutoSendShape) => {
    if (state.misses >= LOST_AFTER) return;
    if (path === state.lastMiss && path !== shape.newChatPath) return;
    state.misses++;
    state.lastMiss = path;
    record('landmark-missing', id, {
      landmark: 'composer',
      miss: state.misses,
      lost: state.misses >= LOST_AFTER,
    });
    if (state.misses >= LOST_AFTER) changed(id, true);
  };

  return {
    navigated(id, page, origin, shape, loaded) {
      const state = watched.get(id) ?? { run: 0, pending: null, misses: 0, lastMiss: null };
      watched.set(id, state);
      const path = checkedPath(page.url(), origin, shape);
      // The same address again, without a load: the look in progress goes on.
      if (!loaded && path !== null && path === state.pending) return;
      const run = ++state.run;
      state.pending = path;
      if (path === null) return;
      const script = landmarkScript(shape.composer, origin);
      const deadline = Date.now() + timeouts.appear;
      void (async () => {
        const current = () => state.run === run && checkedPath(page.url(), origin, shape) === path;
        while (current()) {
          const result = await look(page, script);
          if (!current()) return;
          if (result === 'found' || Date.now() >= deadline) {
            state.pending = null;
            if (result === 'found') found(id, state);
            else if (result === 'missing') missing(id, state, path, shape);
            return;
          }
          await sleep(timeouts.poll);
        }
      })();
    },
    forget(id) {
      const state = watched.get(id);
      if (state) state.run++;
      watched.delete(id);
    },
  };
}
