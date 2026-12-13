import { useT } from '../i18n';
import { CountPill } from './CountPill';
import { GripIcon } from './icons';
import { ProviderLogo } from './ProviderLogo';

interface Props {
  id: string;
  label: string;
  icon?: string;
  count: number;
  /** There is another group to trade places with. */
  movable: boolean;
  /** This group is the one being dragged. */
  dragging: boolean;
  /** The dragged group would land just before this one: a line shows it. */
  dropBefore: boolean;
  onDragStart: (event: PointerEvent) => void;
  /** Alt+↑ / Alt+↓: moves the group one place up or down (resolves once it has moved). */
  onMove: (step: -1 | 1) => Promise<unknown> | undefined;
}

/** The line that opens a service's accounts when the list is grouped by service. It is also the
 * handle that moves the whole group. */
export function ProviderGroupHead({
  id,
  label,
  icon,
  count,
  movable,
  dragging,
  dropBefore,
  onDragStart,
  onMove,
}: Props) {
  const t = useT();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only has a role, and takes the focus, when the group can be moved
    <div
      role={movable ? 'button' : undefined}
      tabIndex={movable ? 0 : undefined}
      aria-keyshortcuts={movable ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
      title={movable ? t('view.moveGroup') : undefined}
      data-group-id={id}
      class={`group-head group relative flex items-center gap-2 rounded-[7px] px-2 pt-2.5 pb-1 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${movable ? 'cursor-grab' : ''} ${dragging ? 'dragging opacity-40' : ''}`}
      onPointerDown={(e) => {
        if (movable) onDragStart(e);
      }}
      onKeyDown={(e) => {
        if (!movable || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        // The header is moved in the DOM, which drops its focus: give it back once it has moved.
        const head = e.currentTarget;
        const moved = onMove(e.key === 'ArrowUp' ? -1 : 1);
        void moved?.then(() => requestAnimationFrame(() => head.focus()));
      }}
    >
      {dropBefore && (
        <span
          aria-hidden="true"
          data-edge="before"
          class="drop-line pointer-events-none absolute inset-x-1 top-0.5 h-0.5 rounded-full bg-accent"
        />
      )}
      <ProviderLogo label={label} icon={icon} />
      <span class="text-[12px] font-semibold">{label}</span>
      <CountPill>{count}</CountPill>
      <span class="h-px flex-1 bg-line" aria-hidden="true" />
      {movable && (
        <span
          aria-hidden="true"
          class="flex-none text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <GripIcon />
        </span>
      )}
    </div>
  );
}
