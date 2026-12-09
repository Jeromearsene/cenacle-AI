// The menu of the app, held back while a switch of accounts holds the keys: the shortcuts of its
// items (⌘1…⌘9, ⌘, …) would act behind the panel, and the switch would then go over what they
// did. Only the menu is held back, not the key: Chromium would drop the release of the held key,
// which is what ends the switch (see `switcherKey`). An item chosen with the mouse works as
// always. No Electron in here but its types, so that it can be tested without launching the app.

import type { MenuItemConstructorOptions } from 'electron';

/**
 * The items, with those that have a shortcut (and something to do) doing nothing when it is the
 * shortcut that was pressed while `busy()`. `remake` makes the menu again: a radio item has
 * already changed its mark by then, and the menu shows the truth once it is made again.
 */
export function ignoreShortcutsWhile(
  busy: () => boolean,
  items: MenuItemConstructorOptions[],
  remake: () => void
): MenuItemConstructorOptions[] {
  return items.map((item) => {
    const { click, submenu } = item;
    const guarded: MenuItemConstructorOptions = { ...item };
    if (Array.isArray(submenu)) guarded.submenu = ignoreShortcutsWhile(busy, submenu, remake);
    if (click && item.accelerator) {
      guarded.click = (menuItem, window, event) => {
        if (event?.triggeredByAccelerator && busy()) {
          if (item.type === 'radio') remake();
          return;
        }
        click(menuItem, window, event);
      };
    }
    return guarded;
  });
}
