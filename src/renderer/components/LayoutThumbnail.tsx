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

function Node({ node, accounts }: { node: GridNode; accounts: Account[] }) {
  if (node.type === 'leaf') {
    const color = accounts.find((a) => a.id === node.id)?.color ?? '#8d8d8d';
    return (
      <span
        class="grid size-full min-h-0 min-w-0 place-items-center rounded-[3px] text-[11px] font-bold"
        style={{ backgroundColor: color, color: textOn(color) }}
      >
        {accountMark(accounts, node.id)}
      </span>
    );
  }
  return (
    <span
      class={`flex size-full min-h-0 min-w-0 gap-0.5 ${node.axis === 'column' ? 'flex-col' : ''}`}
    >
      {node.children.map((child, i) => (
        <span key={i} class="flex min-h-0 min-w-0 basis-0" style={{ flexGrow: node.sizes[i] }}>
          <Node node={child} accounts={accounts} />
        </span>
      ))}
    </span>
  );
}

/** A small drawing of a grid, in the colors of its accounts. `accounts`: in the sidebar order. */
export function LayoutThumbnail({ grid, accounts }: { grid: GridNode; accounts: Account[] }) {
  return (
    <span aria-hidden="true" data-testid="layout-thumbnail" class="flex h-[72px] w-28 flex-none">
      <Node node={grid} accounts={accounts} />
    </span>
  );
}
