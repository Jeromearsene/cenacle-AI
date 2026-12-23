import { type Area, type Cell, cellShares } from '../../shared/grid';
import { useT } from '../i18n';

const WIDTH = 30;
const HEIGHT = 20;
const GAP = 2;
/** Smallest side a cell is drawn with, so that it stays visible in a crowded grid. */
const MIN_SIDE = 3;

/** Where a share of the grid lands along a side of the drawing, gaps included. */
const span = ({ x, y, width, height }: Area) => ({
  left: x * (WIDTH + GAP),
  top: y * (HEIGHT + GAP),
  width: Math.max(MIN_SIDE, width * (WIDTH + GAP) - GAP),
  height: Math.max(MIN_SIDE, height * (HEIGHT + GAP) - GAP),
});

/**
 * A tiny drawing of the grid on screen, with the cell of one account filled with its color: it
 * says that the account is shown, and where.
 */
export function GridPlaceMark({ cells, id, color }: { cells: Cell[]; id: string; color: string }) {
  const t = useT();
  return (
    <span
      role="img"
      aria-label={t('account.inGrid')}
      title={t('account.inGrid')}
      data-testid="grid-place"
      class="relative block flex-none"
      style={{ width: `${WIDTH}px`, height: `${HEIGHT}px` }}
    >
      {cellShares(cells).map((cell) => {
        const own = cell.id === id;
        const box = span(cell);
        return (
          <span
            key={cell.id}
            data-own={own || undefined}
            class="absolute rounded-[2px] border border-muted"
            style={{
              left: `${box.left}px`,
              top: `${box.top}px`,
              width: `${box.width}px`,
              height: `${box.height}px`,
              // A slightly darker (lighter in the dark theme) edge keeps a pale color readable.
              ...(own && {
                backgroundColor: color,
                borderColor: `color-mix(in srgb, ${color} 80%, var(--color-ink))`,
              }),
            }}
          />
        );
      })}
    </span>
  );
}
