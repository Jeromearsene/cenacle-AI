// The pieces the pages of the settings are made of.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { MessageKey } from '../../../shared/i18n';
import { formatAccelerator, type ShortcutTarget } from '../../../shared/shortcuts';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { ChevronIcon } from '../icons';

export const isMac = api.platform === 'darwin';

export type SettingsPageId =
  | 'general'
  | 'display'
  | 'layouts'
  | 'accounts'
  | 'automation'
  | 'notifications'
  | 'shortcuts'
  | 'diagnostics';

/** The subjects of the Automation page, one tab each. */
export type AutomationTab = 'resume' | 'greeting' | 'wake';

/**
 * Goes to another page of the settings; `shortcut` also brings that shortcut to the front, and
 * `account` opens the page on that account, `tab` the Automation page on that subject.
 */
export type Navigate = (
  page: SettingsPageId,
  shortcut?: ShortcutTarget,
  account?: string,
  tab?: AutomationTab
) => void;

export const BUTTON_CLASS =
  'h-7 cursor-pointer rounded-[7px] border border-line bg-transparent px-2.5 text-[12px] text-ink hover:bg-hover disabled:cursor-default disabled:opacity-60 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent';

export const LINK_CLASS =
  'cursor-pointer border-0 bg-transparent p-0 text-[11px] text-muted underline hover:text-ink focus-visible:outline-2 focus-visible:outline-accent';

/** A part of a page: a title, a sentence, then its controls. */
export function Section({
  title,
  hint,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  /** What sits at the right of the title. */
  aside?: ComponentChildren;
  children?: ComponentChildren;
}) {
  return (
    <section class="border-t border-line pt-5 first:border-t-0 first:pt-0">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="m-0 text-[14px] font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {hint && <p class="mt-0.5 mb-0 text-muted">{hint}</p>}
      {children && <div class="mt-2.5">{children}</div>}
    </section>
  );
}

/** A shortcut as it is set now, and the way to the place where it is changed. */
export function ShortcutLink({
  target,
  accelerator,
  name,
  prefix,
  navigate,
}: {
  target: ShortcutTarget;
  accelerator: string;
  /** What the shortcut does, for the accessible name of the link. */
  name: MessageKey;
  prefix?: string;
  navigate: Navigate;
}) {
  const t = useT();
  return (
    <span class="flex items-center gap-2 text-[11px] text-muted">
      {prefix}
      <kbd
        data-testid={`${target}-shortcut-shown`}
        class="rounded-md border border-line bg-panel px-1.5 py-0.5 font-sans text-[12px] font-medium text-ink"
      >
        {formatAccelerator(accelerator, isMac)}
      </kbd>
      <button
        type="button"
        class={LINK_CLASS}
        aria-label={t('settings.editShortcutOf', { name: t(name) })}
        onClick={() => navigate('shortcuts', target)}
      >
        {t('settings.editShortcut')}
      </button>
    </span>
  );
}

/** The look of a switch, inside a button with the `switch` role. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`relative h-[18px] w-8 shrink-0 rounded-full ${on ? 'bg-accent' : 'bg-line'}`}
    >
      <span
        class={`absolute top-0.5 size-3.5 rounded-full bg-white transition-[left] ${on ? 'left-[16px]' : 'left-0.5'}`}
      />
    </span>
  );
}

/** What is only read once in a while: closed until asked for. */
export function Disclosure({
  title,
  initiallyOpen = false,
  children,
}: {
  title: ComponentChildren;
  initiallyOpen?: boolean;
  children: ComponentChildren;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div class="rounded-[10px] border border-line">
      <button
        type="button"
        aria-expanded={open}
        class="flex w-full cursor-pointer items-center gap-3 rounded-[10px] border-0 bg-transparent px-3.5 py-2.5 text-left font-semibold text-ink hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        onClick={() => setOpen(!open)}
      >
        <span class="flex min-w-0 flex-1">{title}</span>
        <span
          aria-hidden="true"
          class={`inline-flex flex-none text-muted ${open ? '-rotate-90' : 'rotate-90'}`}
        >
          <ChevronIcon />
        </span>
      </button>
      {open && <div class="px-3.5 pb-3">{children}</div>}
    </div>
  );
}

/** A small title inside a section. */
export function Subtitle({ children }: { children: string }) {
  return <h4 class="mt-4 mb-2 text-[12px] font-semibold text-ink">{children}</h4>;
}

/** What happens, one numbered card after the other. */
export function Steps({ steps }: { steps: [title: string, text: string][] }) {
  return (
    <ol class="m-0 grid list-none grid-cols-4 gap-2 p-0 max-[760px]:grid-cols-2">
      {steps.map(([title, text], i) => (
        <li key={title} class="rounded-[10px] border border-line p-2.5">
          <span
            aria-hidden="true"
            class="grid size-5 place-items-center rounded-full bg-accent text-[11px] font-bold text-[#2b2a27]"
          >
            {i + 1}
          </span>
          <span class="mt-1.5 block font-semibold text-ink">{title}</span>
          <span class="block text-[11px] text-muted">{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** The cases worth knowing, as pairs. */
export function Facts({ facts }: { facts: [title: string, text: ComponentChildren][] }) {
  return (
    <dl class="m-0 rounded-[10px] border border-line px-3.5 py-1">
      {facts.map(([title, text]) => (
        <div key={title} class="flex gap-3.5 border-t border-line py-2 first:border-t-0">
          <dt class="w-32 flex-none font-semibold text-ink">{title}</dt>
          <dd class="m-0 text-muted">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
