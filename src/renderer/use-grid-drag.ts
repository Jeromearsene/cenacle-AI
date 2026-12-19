import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { type ReorderSlot, reorderSlot } from '../shared/account-order';
import { clampShare, type Divider, type DropPlan, planDrop } from '../shared/grid';
import { visibleAccounts } from '../shared/provider-view';
import { clampSidebarW } from '../shared/sidebar';
import type { PublicState } from '../shared/types';
import { api } from './use-multi';

/** Distance (px) the pointer must travel before a press becomes a drag: a click stays a click. */
const DRAG_THRESHOLD = 5;

export interface DragState {
  /** The account being dragged and where the pointer is. */
  id: string;
  x: number;
  y: number;
  /** Where it would land on the grid. */
  over: DropPlan | null;
  /** Where it would land in the sidebar's list, when it was picked up from there. */
  slot: ReorderSlot | null;
}

/** Runs `onMove` / `onEnd` for the pointer until it is released, Escape is pressed, the system
 * cancels the pointer (touch screens) or the window loses focus. Returns a function that stops listening. */
function trackPointer(
  onMove: (e: PointerEvent) => void,
  onEnd: (e: PointerEvent | null, cancelled: boolean) => void
): () => void {
  const stop = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
    window.removeEventListener('blur', blur);
  };
  const up = (e: PointerEvent) => {
    stop();
    onEnd(e, false);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    stop();
    onEnd(null, true);
  };
  const cancel = () => {
    stop();
    onEnd(null, true);
  };
  const blur = () => {
    stop();
    onEnd(null, true);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key);
  window.addEventListener('blur', blur);
  return stop;
}

/** The click that ends a drag must not also select or rename an account. */
function swallowNextClick(): void {
  const block = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener('click', block, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', block, { capture: true }), 50);
}

/** The list row under the pointer, and which half of it the pointer is in: a drop in the upper
 * half goes before the row, in the lower half after it. */
function slotAt(s: PublicState, id: string, x: number, y: number): ReorderSlot | null {
  const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-account-id]');
  const targetId = row?.dataset.accountId;
  if (!row || !targetId) return null;
  const box = row.getBoundingClientRect();
  const listed = visibleAccounts(s.accounts, s.providers, s.accountView);
  const after = y > box.top + box.height / 2;
  return reorderSlot(s.accounts, listed, s.accountView.sort, id, targetId, after);
}

/**
 * Dragging an account onto a cell of the grid (from the sidebar or from a cell header), or, when
 * it is picked up from the sidebar (`reorder`), to another place in the list.
 */
export function useAccountDrag(state: PublicState | null) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const latest = useRef(state);
  latest.current = state;

  const start = useCallback((id: string, down: PointerEvent, reorder = false) => {
    // Outside grid mode there is nothing to drop on, except the list itself.
    if (down.button !== 0 || (latest.current?.layout !== 'grid' && !reorder)) return;
    const origin = { x: down.clientX, y: down.clientY };
    let active = false;
    let over: DropPlan | null = null;
    let slot: ReorderSlot | null = null;

    const targetAt = (x: number, y: number): DropPlan | null => {
      const s = latest.current;
      return s?.layout === 'grid' ? planDrop(s.grid, s.area, s.rects, id, x, y) : null;
    };
    const slotFor = (x: number, y: number): ReorderSlot | null => {
      const s = latest.current;
      return reorder && s ? slotAt(s, id, x, y) : null;
    };

    trackPointer(
      (e) => {
        if (!active) {
          if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < DRAG_THRESHOLD) return;
          active = true;
          void api.setDragging(true);
        }
        over = targetAt(e.clientX, e.clientY);
        slot = slotFor(e.clientX, e.clientY);
        setDrag({ id, x: e.clientX, y: e.clientY, over, slot });
      },
      (e, cancelled) => {
        if (active) {
          if (!cancelled && e) {
            over = targetAt(e.clientX, e.clientY);
            slot = slotFor(e.clientX, e.clientY);
          }
          // The pointer is over the grid or over the list, never both.
          if (!cancelled && over?.allowed) void api.placeAccount(id, over.target, over.zone);
          else if (!cancelled && slot) void api.moveAccount(id, slot.targetId, slot.after);
          void api.setDragging(false);
          swallowNextClick();
        }
        setDrag(null);
      }
    );
  }, []);

  return { drag, start };
}

export interface GroupDrag {
  /** The service whose group is being dragged. */
  id: string;
  /** The group it would be put before or after, if the drop would move it. */
  target: { id: string; after: boolean } | null;
}

/** The group under the pointer (its header or one of its rows). A group dragged down goes after
 * the one it is dropped on, a group dragged up goes before it. */
function groupTargetAt(s: PublicState, id: string, x: number, y: number): GroupDrag['target'] {
  const row = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('[data-group-id], [data-account-id]');
  const targetId =
    row?.dataset.groupId ?? s.accounts.find((a) => a.id === row?.dataset.accountId)?.provider;
  if (!targetId || targetId === id) return null;
  const listed = visibleAccounts(s.accounts, s.providers, s.accountView);
  const groups = [...new Set(listed.map((a) => a.provider))];
  return { id: targetId, after: groups.indexOf(targetId) > groups.indexOf(id) };
}

/** Dragging the header of a group, in the grouped view, to another place among the groups. */
export function useGroupDrag(state: PublicState) {
  const [groupDrag, setGroupDrag] = useState<GroupDrag | null>(null);
  const latest = useRef(state);
  latest.current = state;

  const start = useCallback((id: string, down: PointerEvent) => {
    if (down.button !== 0) return;
    const origin = { x: down.clientX, y: down.clientY };
    let active = false;
    trackPointer(
      (e) => {
        if (!active) {
          if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < DRAG_THRESHOLD) return;
          active = true;
          void api.setDragging(true);
        }
        setGroupDrag({ id, target: groupTargetAt(latest.current, id, e.clientX, e.clientY) });
      },
      (e, cancelled) => {
        if (active) {
          const target =
            !cancelled && e ? groupTargetAt(latest.current, id, e.clientX, e.clientY) : null;
          if (target) void api.moveGroup(id, target.id, target.after);
          void api.setDragging(false);
          swallowNextClick();
        }
        setGroupDrag(null);
      }
    );
  }, []);

  return { groupDrag, start };
}

/** Dragging a resize handle between two cells. `resizing` is that handle meanwhile. */
export function useDividerDrag() {
  const [resizing, setResizing] = useState<Divider | null>(null);

  const start = useCallback((divider: Divider, down: PointerEvent) => {
    if (down.button !== 0) return;
    down.preventDefault();
    const row = divider.axis === 'row';
    const origin = row ? down.clientX : down.clientY;
    let frame = 0;
    let size = divider.size;
    const send = () => {
      frame = 0;
      void api.resizeGrid(divider.path, divider.index, size);
    };
    setResizing(divider);
    void api.setDragging(true);
    trackPointer(
      (e) => {
        const delta = (row ? e.clientX : e.clientY) - origin;
        const shift = divider.total > 0 ? delta / divider.total : 0;
        size = clampShare(divider.size + shift, divider.min, divider.max);
        if (!frame) frame = requestAnimationFrame(send);
      },
      () => {
        if (frame) cancelAnimationFrame(frame);
        void api.resizeGrid(divider.path, divider.index, size);
        void api.setDragging(false);
        setResizing(null);
      }
    );
  }, []);

  return { resizing, start };
}

/** Dragging the sidebar's own resize handle, at its right edge. */
export function useSidebarDrag() {
  const [resizingSidebar, setResizingSidebar] = useState(false);

  const start = useCallback((startWidth: number, down: PointerEvent) => {
    if (down.button !== 0) return;
    down.preventDefault();
    const origin = down.clientX;
    let frame = 0;
    let width = startWidth;
    const send = () => {
      frame = 0;
      void api.resizeSidebar(width);
    };
    setResizingSidebar(true);
    void api.setDragging(true);
    trackPointer(
      (e) => {
        width = clampSidebarW(startWidth + (e.clientX - origin));
        if (!frame) frame = requestAnimationFrame(send);
      },
      () => {
        if (frame) cancelAnimationFrame(frame);
        void api.resizeSidebar(width);
        void api.setDragging(false);
        setResizingSidebar(false);
      }
    );
  }, []);

  return { resizingSidebar, start };
}

/** The cursor of the drag, everywhere (the pointer leaves the thin handle it started on), and no
 * text selection while it lasts. `null`: nothing is being dragged. */
export function useDragCursor(cursor: string | null): void {
  useEffect(() => {
    if (!cursor) return;
    document.body.style.cursor = cursor;
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [cursor]);
}
