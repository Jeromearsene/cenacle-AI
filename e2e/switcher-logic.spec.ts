// What a switch of accounts is, and what each key means during one, with no Electron and no
// window: the session (its timers are made up), the keys, the keys held for a shortcut and the
// way up and down go through the panel's rows, and what the menu does meanwhile. The real thing, with key events sent to the
// app, is in switcher-panel.spec.ts.

import type { MenuItemConstructorOptions } from 'electron';
import { ignoreShortcutsWhile } from '../src/main/menu-guard';
import { createSwitcherSession, switcherKey } from '../src/main/switcher-session';
import { heldKeys, reverseAccelerator } from '../src/shared/shortcuts';
import { rowNeighbor } from '../src/shared/switcher';
import { expect, test } from './fixtures';

test.describe('a switch with the shortcut held (pure logic)', () => {
  // Fake timer: fired by hand.
  function setup() {
    const log: string[] = [];
    // how many switches were told to be over
    const ends: number[] = [];
    const timers = new Map<number, () => void>();
    let next = 1;
    const session = createSwitcherSession({
      onPanel: (p) => log.push(`panel ${p.selectedId} [${p.ids.join('')}]`),
      onHide: () => log.push('hide'),
      onCommit: (id) => log.push(`go ${id}`),
      onEnd: () => ends.push(ends.length + 1),
      setTimer: (fn) => {
        timers.set(next, fn);
        return next++;
      },
      clearTimer: (t) => timers.delete(t as number),
    });
    const elapse = () => {
      for (const [id, fn] of [...timers]) {
        timers.delete(id);
        fn();
      }
    };
    return { session, log, ends, elapse };
  }
  const ids = ['a', 'b', 'c', 'd'];

  test('a quick press goes straight on, with no panel', () => {
    const { session, log } = setup();
    session.press(ids, 'a', 1);
    expect(session.active).toBe(true);
    session.commit();
    expect(log).toEqual(['go b']);
    expect(session.active).toBe(false);
  });

  test('holding shows the panel on the selected account, each press moves it, letting go goes', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'b', 1);
    expect(log).toEqual([]);
    elapse();
    expect(log).toEqual(['panel c [abcd]']);
    session.press(ids, 'b', 1);
    session.press(ids, 'b', 1);
    // loops round to the start
    expect(log.slice(1)).toEqual(['panel d [abcd]', 'panel a [abcd]']);
    session.press(ids, 'b', -1);
    expect(log.at(-1)).toBe('panel d [abcd]');
    session.commit();
    expect(log.slice(-2)).toEqual(['hide', 'go d']);
  });

  test('presses before the panel is up count, and the first one goes the way it was pressed', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'a', -1);
    session.press(ids, 'a', -1);
    expect(log).toEqual([]);
    elapse();
    expect(log).toEqual(['panel c [abcd]']);
  });

  test('cancelling goes nowhere, and a switch that is over cannot be committed again', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'a', 1);
    elapse();
    session.cancel();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
    session.commit();
    session.cancel();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
    // cancelled before the delay: the timer is gone, the panel never shows
    session.press(ids, 'a', 1);
    session.cancel();
    elapse();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
  });

  test('the mouse selects an account of the list, and nothing else', () => {
    const { session, log, elapse } = setup();
    session.select('c');
    expect(log).toEqual([]);
    session.press(ids, 'a', 1);
    elapse();
    session.select('d');
    session.select('d');
    session.select('zzz');
    expect(log).toEqual(['panel b [abcd]', 'panel d [abcd]']);
    session.commit();
    expect(log.at(-1)).toBe('go d');
  });

  test('accounts that come and go during the switch: the list follows, the selection stays', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'a', 1);
    elapse();
    // a new account goes to the end; nothing else moves
    session.update(['a', 'b', 'c', 'd', 'e']);
    expect(log.at(-1)).toBe('panel b [abcde]');
    // an account that is gone leaves; the selection (b) stays
    session.update(['a', 'b', 'd', 'e']);
    expect(log.at(-1)).toBe('panel b [abde]');
    // the same list again says nothing
    const before = log.length;
    session.update(['a', 'b', 'd', 'e']);
    expect(log).toHaveLength(before);
    // the selected account is the one that goes: the one that took its place is selected
    session.update(['a', 'd', 'e']);
    expect(log.at(-1)).toBe('panel d [ade]');
    session.update(['a']);
    expect(log.at(-1)).toBe('panel a [a]');
    // no account left: the switch is over
    session.update([]);
    expect(session.active).toBe(false);
    expect(log.at(-1)).toBe('hide');
    session.update(['a', 'b']);
    expect(session.active).toBe(false);
  });

  test('nothing to switch to, no switch', () => {
    const { session, log } = setup();
    session.press([], 'a', 1);
    expect(session.active).toBe(false);
    expect(log).toEqual([]);
  });

  test('select says whether the account is in the list', () => {
    const { session, elapse } = setup();
    // no switch under way
    expect(session.select('b')).toBe(false);
    session.press(ids, 'a', 1);
    elapse();
    expect(session.select('d')).toBe(true);
    // the one that is selected already is in the list all the same
    expect(session.select('d')).toBe(true);
    expect(session.select('zzz')).toBe(false);
    session.cancel();
    expect(session.select('d')).toBe(false);
  });

  test('the end of a switch is told, whether or not the panel was shown', () => {
    const { session, ends, elapse } = setup();
    // a quick press that goes: no panel was ever shown, yet the switch is over
    session.press(ids, 'a', 1);
    session.commit();
    expect(ends).toHaveLength(1);
    // a panel that was shown and cancelled
    session.press(ids, 'a', 1);
    elapse();
    session.cancel();
    expect(ends).toHaveLength(2);
    // cancelled before the panel shows
    session.press(ids, 'a', 1);
    session.cancel();
    expect(ends).toHaveLength(3);
    // no account left
    session.press(ids, 'a', 1);
    session.update([]);
    expect(ends).toHaveLength(4);
    // nothing under way: nothing to end
    session.commit();
    session.cancel();
    expect(ends).toHaveLength(4);
  });
});

test.describe('the keys of a switch (pure logic)', () => {
  const input = (over: Record<string, unknown>) => ({
    type: 'keyDown',
    key: 'Tab',
    code: 'Tab',
    control: true,
    meta: false,
    alt: false,
    shift: false,
    ...over,
  });
  const ctx = (
    active: boolean,
    isMac = false,
    accelerator = 'CmdOrCtrl+Tab',
    fromPanel = false
  ) => ({
    accelerator,
    reverse: reverseAccelerator(accelerator),
    isMac,
    active,
    fromPanel,
  });

  test('the shortcut goes on, with Shift it goes back', () => {
    expect(switcherKey(input({}), ctx(false))).toEqual({ action: 'press', step: 1 });
    expect(switcherKey(input({ shift: true }), ctx(false))).toEqual({ action: 'press', step: -1 });
    // on macOS the default is Control, not ⌘
    expect(switcherKey(input({}), ctx(false, true, 'Ctrl+Tab'))).toEqual({
      action: 'press',
      step: 1,
    });
    expect(
      switcherKey(input({ control: false, meta: true }), ctx(false, true, 'Ctrl+Tab'))
    ).toBeNull();
    // another key, or Tab alone: not the shortcut
    expect(switcherKey(input({ code: 'KeyA', key: 'a' }), ctx(false))).toBeNull();
    // a shortcut that holds nothing (a function key) goes at once, both ways
    const f5 = ctx(false, false, 'F5');
    expect(switcherKey(input({ code: 'F5', key: 'F5', control: false }), f5)).toEqual({
      action: 'go',
      step: 1,
    });
    expect(switcherKey(input({ code: 'F5', key: 'F5', control: false, shift: true }), f5)).toEqual({
      action: 'go',
      step: -1,
    });
    expect(switcherKey(input({ control: false }), ctx(false))).toBeNull();
  });

  test('a shortcut with Shift already in it has no way back', () => {
    const c = ctx(false, false, 'CmdOrCtrl+Shift+Tab');
    expect(switcherKey(input({ shift: true }), c)).toEqual({ action: 'press', step: 1 });
  });

  test('letting go of the held key ends the switch, but only one that is under way', () => {
    const up = (key: string) => input({ type: 'keyUp', key });
    expect(switcherKey(up('Control'), ctx(true))).toEqual({ action: 'commit' });
    expect(switcherKey(up('Control'), ctx(false))).toBeNull();
    // Shift is not held for the switch to go on, and other keys are not the shortcut's
    expect(switcherKey(up('Shift'), ctx(true))).toBeNull();
    expect(switcherKey(up('Alt'), ctx(true))).toBeNull();
    expect(switcherKey(up('Tab'), ctx(true))).toBeNull();
    // ⌘ is the held key on macOS when the shortcut says so
    expect(switcherKey(up('Meta'), ctx(true, true, 'Ctrl+Tab'))).toBeNull();
    expect(switcherKey(up('Meta'), ctx(true, true, 'CmdOrCtrl+Tab'))).toEqual({
      action: 'commit',
    });
  });

  test('during a switch: Enter goes, Escape cancels, the arrows move once the panel has the focus', () => {
    const k = (code: string, fromPanel = false) =>
      switcherKey(input({ code, key: code }), ctx(true, false, undefined, fromPanel));
    expect(k('Enter')).toEqual({ action: 'commit' });
    expect(k('Escape')).toEqual({ action: 'cancel' });
    expect(k('ArrowRight', true)).toEqual({ action: 'press', step: 1 });
    expect(k('ArrowLeft', true)).toEqual({ action: 'press', step: -1 });
    // Up and Down go from row to row: the panel's page decides where
    expect(k('ArrowDown', true)).toBeNull();
    expect(k('ArrowUp', true)).toBeNull();
    // in a page, the arrows move its caret: not ours
    expect(k('ArrowRight')).toBeNull();
    // any other key, the modifiers included, is none of the switcher's business
    expect(k('KeyA', true)).toBeNull();
    expect(k('ControlLeft', true)).toBeNull();
    // outside a switch none of these is the switcher's
    const idle = (code: string) =>
      switcherKey(input({ code, key: code }), ctx(false, false, undefined, true));
    expect(idle('Escape')).toBeNull();
    expect(idle('Enter')).toBeNull();
    expect(idle('ArrowRight')).toBeNull();
  });

  test('a key press that shows the held key is no longer down ends the switch', () => {
    // the release was lost: the next key press says Control is up
    expect(switcherKey(input({ code: 'KeyA', key: 'a', control: false }), ctx(true))).toEqual({
      action: 'commit',
    });
    expect(switcherKey(input({ control: false }), ctx(true))).toEqual({ action: 'commit' });
    // still down: business as usual
    expect(switcherKey(input({ code: 'KeyA', key: 'a' }), ctx(true))).toBeNull();
    // outside a switch there is nothing to end
    expect(switcherKey(input({ code: 'KeyA', key: 'a', control: false }), ctx(false))).toBeNull();
    // ⌘ as the held key on macOS
    expect(
      switcherKey(
        input({ code: 'KeyA', key: 'a', control: false, meta: true }),
        ctx(true, true, 'CmdOrCtrl+Tab')
      )
    ).toBeNull();
    expect(
      switcherKey(
        input({ code: 'KeyA', key: 'a', control: true, meta: false }),
        ctx(true, true, 'CmdOrCtrl+Tab')
      )
    ).toEqual({ action: 'commit' });
  });

  test('the keys held for a shortcut', () => {
    expect(heldKeys('CmdOrCtrl+Tab', false)).toEqual(['Control']);
    expect(heldKeys('CmdOrCtrl+Tab', true)).toEqual(['Meta']);
    expect(heldKeys('Ctrl+Tab', true)).toEqual(['Control']);
    expect(heldKeys('CmdOrCtrl+Alt+Q', false)).toEqual(['Control', 'Alt']);
    expect(heldKeys('CmdOrCtrl+Shift+Tab', false)).toEqual(['Control']);
    expect(heldKeys('F5', false)).toEqual([]);
  });
});

test.describe('the menu during a switch (pure logic)', () => {
  // what the menu hands to an item that is chosen: the click, with or without the shortcut
  const choose = (item: MenuItemConstructorOptions | undefined, byShortcut?: boolean) =>
    item?.click?.(
      {} as never,
      undefined,
      (byShortcut === undefined ? undefined : { triggeredByAccelerator: byShortcut }) as never
    );

  test('an item does nothing when its shortcut is pressed during a switch, but when clicked', () => {
    const log: string[] = [];
    let busy = true;
    const [item] = ignoreShortcutsWhile(
      () => busy,
      [{ label: 'Go', accelerator: 'CmdOrCtrl+1', click: () => log.push('go') }],
      () => log.push('remade')
    );
    choose(item, true);
    expect(log).toEqual([]);
    // chosen with the mouse, or by a click with no event at all
    choose(item, false);
    choose(item, undefined);
    expect(log).toEqual(['go', 'go']);
    // once the switch is over, the shortcut works again
    busy = false;
    choose(item, true);
    expect(log).toEqual(['go', 'go', 'go']);
  });

  test('the items of a submenu are held back too, the others are left as they were', () => {
    const log: string[] = [];
    const noShortcut = { label: 'Plain', click: () => log.push('plain') };
    const noClick = { label: 'Quit', accelerator: 'CmdOrCtrl+Q', role: 'quit' as const };
    const [menu] = ignoreShortcutsWhile(
      () => true,
      [
        {
          label: 'Accounts',
          submenu: [
            { label: 'Two', accelerator: 'CmdOrCtrl+2', click: () => log.push('two') },
            noShortcut,
            noClick,
          ],
        },
      ],
      () => {}
    );
    const items = (menu?.submenu ?? []) as MenuItemConstructorOptions[];
    const [two, plain, quit] = items;
    choose(two, true);
    choose(plain, true);
    expect(log).toEqual(['plain']);
    // an item with no click keeps what it had (its role does the work), and the one with no
    // shortcut still does what it did
    expect(quit).toEqual(noClick);
    expect(plain).toEqual(noShortcut);
  });

  test('a radio item is made again when its shortcut is ignored, so that the menu shows the truth', () => {
    const log: string[] = [];
    const [radio] = ignoreShortcutsWhile(
      () => true,
      [
        {
          label: 'Account',
          type: 'radio',
          accelerator: 'CmdOrCtrl+1',
          click: () => log.push('go'),
        },
      ],
      () => log.push('remade')
    );
    choose(radio, true);
    expect(log).toEqual(['remade']);
    // chosen with the mouse, it is the item's business
    choose(radio, false);
    expect(log).toEqual(['remade', 'go']);
  });
});

test.describe('up and down in the panel (pure logic)', () => {
  // three rows of up to three tiles, 160 px apart
  const tile = (col: number, row: number) => ({ x: col * 160, y: row * 100 });
  const tiles = [
    tile(0, 0),
    tile(1, 0),
    tile(2, 0),
    tile(0, 1),
    tile(1, 1),
    tile(2, 1),
    tile(0, 2),
  ];

  test('goes to the tile of the next row that is in the same column', () => {
    expect(rowNeighbor(tiles, 1, 1)).toBe(4);
    expect(rowNeighbor(tiles, 4, -1)).toBe(1);
    expect(rowNeighbor(tiles, 0, 1)).toBe(3);
    expect(rowNeighbor(tiles, 3, 1)).toBe(6);
  });

  test('a short last row: the nearest column', () => {
    expect(rowNeighbor(tiles, 5, 1)).toBe(6);
    expect(rowNeighbor(tiles, 4, 1)).toBe(6);
  });

  test('nowhere to go: first and last rows, one row, a tile that does not exist', () => {
    expect(rowNeighbor(tiles, 1, -1)).toBeNull();
    expect(rowNeighbor(tiles, 6, 1)).toBeNull();
    expect(rowNeighbor([tile(0, 0), tile(1, 0)], 0, 1)).toBeNull();
    expect(rowNeighbor(tiles, 99, 1)).toBeNull();
    expect(rowNeighbor([], 0, 1)).toBeNull();
  });

  test('tiles a pixel apart in height are in the same row', () => {
    const uneven = [
      { x: 0, y: 0 },
      { x: 160, y: 1 },
      { x: 0, y: 100 },
    ];
    expect(rowNeighbor(uneven, 1, 1)).toBe(2);
    expect(rowNeighbor(uneven, 0, 1)).toBe(2);
  });
});
