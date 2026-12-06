import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { rowNeighbor, type SwitcherPanel } from '../shared/switcher';
import { api } from './use-multi';

/** What the interface asks of the main process: the panel is open while `panel` is not null. */
export function useSwitcherPanel(): SwitcherPanel | null {
  const [panel, setPanel] = useState<SwitcherPanel | null>(null);
  useEffect(() => {
    const off = api.onSwitcherPanel(setPanel);
    void api.getSwitcherPanel().then(setPanel);
    return off;
  }, []);
  return panel;
}

/**
 * The keys of the switch are heard by the main process (which moves with Tab, Left and Right);
 * here the page must only not do what a page does with them: move its focus, press a button.
 * Up and Down go to the tile in the row above or below, which only this page can tell: `list`
 * holds the tiles, `ids` the accounts they show, in the same order.
 */
export function useSwitcherKeys(list: RefObject<HTMLElement | null>, ids: readonly string[]): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        ['Tab', ' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
      }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      const tiles = [...(list.current?.querySelectorAll('button') ?? [])];
      const at = tiles.findIndex((t) => t.getAttribute('aria-current') === 'true');
      const rects = tiles.map((t) => t.getBoundingClientRect());
      const to = rowNeighbor(rects, at, e.key === 'ArrowDown' ? 1 : -1);
      const id = to === null ? undefined : ids[to];
      if (id) void api.selectSwitcherAccount(id);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [list, ids]);
}

/** A long list scrolls: the selected account stays in view. */
export function useSelectedInView(list: RefObject<HTMLElement | null>, selectedId: string): void {
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [list, selectedId]);
}
