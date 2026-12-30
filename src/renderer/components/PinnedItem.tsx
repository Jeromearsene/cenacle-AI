import type { PinnedConversation } from '../../shared/pinned';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { AccountBadge } from './AccountBadge';
import { IconButton } from './IconButton';
import { CloseIcon, WarningIcon } from './icons';

interface Props {
  pin: PinnedConversation;
  /** The color of the account this pin belongs to (see shared/pinned.ts): the badge's corner dot
   * ties the two together. Undefined only if that account is somehow already gone — prunePinned
   * keeps that from lasting past the next reload. */
  accountColor?: string;
  /** The name of the account this pin belongs to, for the tooltip — the only place it is spelled
   * out, since two accounts of the same service can otherwise look alike here. Undefined when that
   * account is gone. */
  accountName?: string;
  /** The service this pin's own account belongs to (kept on the pin itself; see shared/pinned.ts),
   * for the same badge an account's own row uses. */
  providerLabel: string;
  providerIcon?: string;
  onDragStart: (event: PointerEvent) => void;
  /** This pin is the one being dragged. */
  dragging: boolean;
}

/**
 * A pinned conversation's row in the sidebar (see shared/pinned.ts). Unlike AccountItem, it has no
 * click action at all — a pin is never selected or made active (see main/index.ts's own comment on
 * placeGridLeaf): only dragged onto the grid, or removed. A broken pin (no longer reachable) shows
 * that plainly instead of offering the drag.
 */
export function PinnedItem({
  pin,
  accountColor,
  accountName,
  providerLabel,
  providerIcon,
  onDragStart,
  dragging,
}: Props) {
  const t = useT();
  const title = pin.broken
    ? t('pinned.brokenBody')
    : accountName
      ? `${pin.title}\n${accountName}`
      : pin.title;
  return (
    <div
      data-pin-id={pin.id}
      title={title}
      class={`pin group relative flex h-9 items-center gap-2.5 rounded-[7px] px-2 ${pin.broken ? 'bg-danger/10' : 'cursor-grab hover:bg-hover'} ${dragging ? 'dragging opacity-40' : ''}`}
      onPointerDown={(e) => {
        if (!pin.broken && !(e.target as Element).closest('button')) onDragStart(e);
      }}
    >
      {pin.broken ? (
        <span class="flex-none text-danger">
          <WarningIcon size={15} />
        </span>
      ) : (
        <AccountBadge
          label={providerLabel}
          icon={providerIcon}
          color={accountColor ?? 'var(--color-muted)'}
        />
      )}
      {pin.broken ? (
        <>
          <span class="min-w-0 flex-1 truncate text-muted italic">{pin.title}</span>
          <button
            type="button"
            class="remove flex-none cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium text-accent-ink underline [-webkit-app-region:no-drag]"
            onClick={() => void api.removePinned(pin.id)}
          >
            {t('pinned.remove')}
          </button>
        </>
      ) : (
        <>
          <span class="min-w-0 flex-1 truncate">{pin.title}</span>
          <span class="actions hidden flex-none gap-0.5 group-hover:flex group-focus-within:flex">
            <IconButton
              label={t('pin.unpin')}
              glyph={<CloseIcon />}
              onClick={() => void api.removePinned(pin.id)}
            />
          </span>
        </>
      )}
    </div>
  );
}
