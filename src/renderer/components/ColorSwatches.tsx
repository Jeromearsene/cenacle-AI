interface Props {
  /** The colors offered, in order. */
  colors: string[];
  /** How many chips on a row: all of them, or fewer to make a block. */
  columns?: number;
  /** The color the account has: checked when it is one of `colors`. */
  value: string;
  label: string;
  /** Accessible name of the color at this (1-based) position. */
  optionLabel: (position: number) => string;
  onPick: (color: string) => void;
  /** Enter on a color: pick it and be done. */
  onSubmit?: () => void;
}

const CHECK = (
  <svg
    width="11"
    height="11"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M2.5 6.3l2.4 2.4 4.6-5" />
  </svg>
);

/** A row of colors to choose from. One tab stop; the arrow keys move the choice. */
export function ColorSwatches({
  colors,
  columns = 4,
  value,
  label,
  optionLabel,
  onPick,
  onSubmit,
}: Props) {
  const current = colors.findIndex((c) => c.toLowerCase() === value.toLowerCase());
  return (
    <div
      role="radiogroup"
      aria-label={label}
      class="colors grid w-fit gap-2.5"
      style={{ gridTemplateColumns: `repeat(${columns}, 18px)` }}
    >
      {colors.map((color, i) => {
        const checked = i === current;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a round color chip; a native radio cannot be drawn like this
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={optionLabel(i + 1)}
            title={optionLabel(i + 1)}
            data-color={color}
            tabIndex={checked || (current < 0 && i === 0) ? 0 : -1}
            class={`swatch grid size-[18px] cursor-pointer place-items-center rounded-full border-0 p-0 text-[#2b2a27] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.2)] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${checked ? 'outline-2 outline-ink outline-offset-2' : ''}`}
            style={{ backgroundColor: color }}
            // keeps the focus where it is on a mouse click, so the name field is not left
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onPick(color);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                onPick(color);
                onSubmit?.();
                return;
              }
              const step =
                e.key === 'ArrowRight' || e.key === 'ArrowDown'
                  ? 1
                  : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                    ? -1
                    : 0;
              if (!step) return;
              e.preventDefault();
              e.stopPropagation();
              const next = (i + step + colors.length) % colors.length;
              const chips = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('.swatch');
              chips?.[next]?.focus();
              onPick(colors[next] as string);
            }}
          >
            {checked && CHECK}
          </button>
        );
      })}
    </div>
  );
}
