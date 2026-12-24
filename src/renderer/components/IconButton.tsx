import type { ComponentChildren } from 'preact';

interface Props {
  label: string;
  glyph: ComponentChildren;
  onClick: () => void;
  /** A button that turns something on and off: whether it is on. */
  pressed?: boolean;
  /** An outline that tells a setting that is on (solid), or a resume turned off (dashed). */
  ring?: 'solid' | 'dashed';
  testId?: string;
}

export function IconButton({ label, glyph, onClick, pressed, ring, testId }: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-testid={testId}
      class={`icon grid size-[22px] cursor-pointer place-items-center rounded-[5px] bg-transparent p-0 [-webkit-app-region:no-drag] ${ring === 'solid' ? 'border border-accent/50 text-accent-ink' : ring === 'dashed' ? 'border border-accent/60 border-dashed text-accent-ink' : 'border-0 text-[color:var(--icon-ink,var(--color-muted))]'} hover:bg-active hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {glyph}
    </button>
  );
}
