import { api } from './use-multi';

// The service pages are native views stacked above this interface (see main/index.ts), so what is
// drawn here can only cover them while main hides them. Several things can ask for it, one after
// the other (a menu, then the dialog it opens): the pages come back once the last one is gone.
let holders = 0;
let hidden = false;

/** Hides the service pages until the returned function is called. */
export function hideServiceViews(): () => void {
  holders += 1;
  if (!hidden) {
    hidden = true;
    void api.setSettingsOpen(true);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    // One thing that replaces another releases and asks in the same render: wait for the end of it,
    // so that the pages do not flash back in between.
    queueMicrotask(() => {
      if (holders === 0 && hidden) {
        hidden = false;
        void api.setSettingsOpen(false);
      }
    });
  };
}
