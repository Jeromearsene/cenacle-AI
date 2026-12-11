import type { ComponentChildren } from 'preact';

interface Props {
  label: string;
  glyph: ComponentChildren;
  onClick: () => void;
  /** A button that turns something on and off: whether it is on. */
  pressed?: boolean;
  testId?: string;
}

export function IconButton({ label, glyph, onClick, pressed, testId }: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-testid={testId}
      class="icon grid size-[22px] cursor-pointer place-items-center rounded-[5px] border-0 bg-transparent p-0 text-[color:var(--icon-ink,var(--color-muted))] [-webkit-app-region:no-drag] hover:bg-active hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {glyph}
    </button>
  );
}
