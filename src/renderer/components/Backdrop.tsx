import type { ComponentChildren, TargetedMouseEvent, TargetedPointerEvent } from 'preact';
import type { Rect } from '../../shared/types';

interface Props {
  /** Where the cells are: each one keeps its outline on the veil, so the window is still readable. */
  rects: Rect[];
  testId: string;
  /** How the dialog or the menu is placed on it (flex, padding…). */
  class?: string;
  onClick?: (e: TargetedMouseEvent<HTMLDivElement>) => void;
  onPointerDown?: (e: TargetedPointerEvent<HTMLDivElement>) => void;
  children: ComponentChildren;
}

/**
 * The veil under every dialog and menu that covers the window (search, settings, scheduling, the
 * menu of a scheduled message): one look for all of them, so they behave alike.
 *
 * It dims everything below it, the headers and the focus frame included: with the focus on the
 * overlay, no cell may still look like the active one. The service pages are native views that are
 * hidden while it is shown (see views-hidden.ts), so the cells would otherwise vanish; their
 * outlines are drawn on the veil to show where they are.
 */
export function Backdrop({ rects, testId, class: layout = '', children, ...handlers }: Props) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the backdrop only dismisses; the keyboard closes the overlay with Escape
    // biome-ignore lint/a11y/noStaticElementInteractions: a click or press beside the overlay dismisses it
    <div
      data-testid={testId}
      class={`fixed inset-0 z-50 bg-black/45 ${layout}`}
      onClick={handlers.onClick}
      onPointerDown={handlers.onPointerDown}
    >
      {/* A single cell has no neighbour to tell it from: there is nothing to outline.
          The outlines go below the children (-z-10): a positioned layer would otherwise be painted
          over a dialog that is not positioned itself, and run across it. */}
      {rects.length > 1 && (
        <div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10">
          {rects.map((r) => (
            <div
              key={r.id}
              data-testid="backdrop-cell"
              class="absolute box-border rounded-[3px] border border-white/30"
              style={{
                left: `${r.x}px`,
                top: `${r.y}px`,
                width: `${r.width}px`,
                height: `${r.height}px`,
              }}
            />
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
