import { contrastRatio } from '../../shared/contrast';
import type { GridNode } from '../../shared/grid';
import { MAX_ACCOUNT_SHORTCUTS } from '../../shared/shortcuts';
import type { Account } from '../../shared/types';

/** The darker or the lighter text, whichever reads best on an account color. */
export const textOn = (color: string): string =>
  contrastRatio(color, '#000000') >= contrastRatio(color, '#ffffff') ? '#000000' : '#ffffff';

/** What tells an account apart in a small square: its ⌘ / Ctrl number, else its initial. */
export function accountMark(accounts: Account[], id: string): string {
  const index = accounts.findIndex((a) => a.id === id);
  if (index >= 0 && index < MAX_ACCOUNT_SHORTCUTS) return String(index + 1);
  return accounts[index]?.name.slice(0, 1).toUpperCase() ?? '';
}

/** The part of the whole grid a cell takes, as "50 %" or "50 % × 25 %". */
const share = (width: number, height: number): string => {
  const percent = (part: number) => `${Math.round(part * 100)} %`;
  return height > 0.999 ? percent(width) : `${percent(width)} × ${percent(height)}`;
};

interface NodeProps {
  node: GridNode;
  accounts: Account[];
  look: 'marks' | 'blocks' | 'details';
  width: number;
  height: number;
}

function Node({ node, accounts, look, width, height }: NodeProps) {
  if (node.type === 'leaf') {
    const account = accounts.find((a) => a.id === node.id);
    const color = account?.color ?? '#8d8d8d';
    return (
      <span
        class="flex size-full min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-[3px] text-[11px] font-bold"
        style={{ backgroundColor: color, color: textOn(color) }}
      >
        {look === 'marks' && accountMark(accounts, node.id)}
        {look === 'details' && (
          <>
            <span class="max-w-full truncate px-1 text-[12px]">{account?.name}</span>
            <span class="font-medium">{share(width, height)}</span>
          </>
        )}
      </span>
    );
  }
  const row = node.axis === 'row';
  return (
    <span class={`flex size-full min-h-0 min-w-0 gap-0.5 ${row ? '' : 'flex-col'}`}>
      {node.children.map((child, i) => {
        const size = node.sizes[i] ?? 0;
        return (
          <span key={i} class="flex min-h-0 min-w-0 basis-0" style={{ flexGrow: size }}>
            <Node
              node={child}
              accounts={accounts}
              look={look}
              width={row ? width * size : width}
              height={row ? height : height * size}
            />
          </span>
        );
      })}
    </span>
  );
}

/**
 * A small drawing of a grid, in the colors of its accounts. `accounts`: in the sidebar order.
 * `marks` numbers the cells, `blocks` leaves them bare (too small to read) and `details` names them.
 */
export function LayoutThumbnail({
  grid,
  accounts,
  look = 'marks',
  class: size = 'h-[72px] w-28',
}: {
  grid: GridNode;
  accounts: Account[];
  look?: NodeProps['look'];
  class?: string;
}) {
  return (
    <span aria-hidden="true" data-testid="layout-thumbnail" class={`flex flex-none ${size}`}>
      <Node node={grid} accounts={accounts} look={look} width={1} height={1} />
    </span>
  );
}
