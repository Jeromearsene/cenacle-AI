import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { onRadioKeyDown } from '../radio-keys';

interface Choice<T extends string> {
  value: T;
  label: string;
  /** A sentence under the label. */
  hint?: string;
  /** A drawing of what the choice does, for the eyes only. */
  drawing: ComponentChildren;
}

/**
 * A single choice among a few options that are better shown than named. The same radio group as
 * SegmentedControl, drawn as cards. The drawing of a card moves while it is hovered or focused.
 */
export function ChoiceCards<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: Choice<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      class="grid auto-cols-fr grid-flow-col gap-2.5"
      onKeyDown={(e) =>
        onRadioKeyDown(
          e,
          choices.map((c) => c.value),
          value,
          onChange
        )
      }
    >
      {choices.map((choice) => (
        // biome-ignore lint/a11y/useSemanticElements: a card holding a drawing; a native radio cannot be drawn like this
        <button
          key={choice.value}
          type="button"
          role="radio"
          aria-checked={value === choice.value}
          aria-label={choice.label}
          aria-describedby={choice.hint ? `${id}-${choice.value}` : undefined}
          tabIndex={value === choice.value ? 0 : -1}
          class="demo flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl border-2 border-line bg-transparent p-2 text-left text-ink aria-checked:border-accent aria-checked:shadow-[0_0_0_3px_rgb(217_119_87/0.22)] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          onClick={() => onChange(choice.value)}
        >
          <span data-drawing aria-hidden="true" class="block">
            {choice.drawing}
          </span>
          <span class="block font-semibold">{choice.label}</span>
          {choice.hint && (
            <span id={`${id}-${choice.value}`} class="block text-[11px] text-muted">
              {choice.hint}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
