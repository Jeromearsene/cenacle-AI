import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';

/**
 * One switch per account that can say hello by itself when its usage window ends. A button with
 * the `switch` role, not a checkbox: the dialog keeps Tab inside by looking at its buttons.
 */
export function AutoGreetingField({ state }: { state: PublicState }) {
  const t = useT();
  const capable = new Set(state.providers.filter((p) => p.autoSend).map((p) => p.id));
  const accounts = state.accounts.filter((a) => capable.has(a.provider));
  if (accounts.length === 0) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div role="group" aria-label={t('settings.autoGreeting')}>
      <div class="mb-1 px-0.5 text-[11px] text-muted">{t('settings.autoGreeting')}</div>
      <div class="flex flex-col gap-1">
        {accounts.map((acc) => {
          const on = acc.autoGreeting === true;
          return (
            <button
              key={acc.id}
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`${acc.name} · ${t('settings.autoGreetingLabel')}`}
              data-testid={`auto-greeting-${acc.id}`}
              class="flex w-full cursor-pointer items-center gap-2.5 rounded-[7px] border border-line bg-transparent px-2.5 py-2 text-left text-[13px] text-ink hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
              onClick={() => void api.setAutoGreeting(acc.id, !on)}
            >
              <span
                aria-hidden="true"
                class="size-2.5 shrink-0 rounded-full"
                style={{ background: acc.color }}
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{acc.name}</span>
                <span class="block text-[11px] text-muted">{t('settings.autoGreetingLabel')}</span>
              </span>
              <span
                aria-hidden="true"
                class={`relative h-[18px] w-8 shrink-0 rounded-full ${on ? 'bg-accent' : 'bg-line'}`}
              >
                <span
                  class={`absolute top-0.5 size-3.5 rounded-full bg-white transition-[left] ${on ? 'left-[16px]' : 'left-0.5'}`}
                />
              </span>
            </button>
          );
        })}
      </div>
      <p class="mt-1.5 px-0.5 text-[11px] text-muted">{t('settings.autoGreetingHint')}</p>
    </div>
  );
}
