import { useState } from 'preact/hooks';
import { formatTime } from '../../shared/quota';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';

/**
 * The setting that wakes the Mac from sleep at the end of a usage window. A button with the
 * `switch` role, like the other switches of the settings (the dialog keeps Tab inside by looking
 * at its buttons).
 */
export function WakeField({ state }: { state: PublicState }) {
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { supported, enabled, allowed, at } = state.wake;
  if (!supported) return null;

  const toggle = async () => {
    setBusy(true);
    setMessage(null);
    const outcome = await api.setWakeMac(!enabled);
    setBusy(false);
    if (outcome === 'cancelled') setMessage(t('settings.wakeCancelled'));
    else if (outcome === 'failed') setMessage(t('settings.wakeFailed'));
  };
  const remove = async () => {
    setBusy(true);
    setMessage(null);
    await api.removeWakePermission();
    setBusy(false);
  };
  const status = !enabled
    ? null
    : !allowed
      ? t('settings.wakeMissing')
      : at === null
        ? t('settings.wakeNone')
        : t('settings.wakeAt', { time: formatTime(at, state.locale) });
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div role="group" aria-label={t('settings.wake')}>
      <div class="mb-1 px-0.5 text-[11px] text-muted">{t('settings.wake')}</div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        disabled={busy}
        data-testid="wake-mac"
        class="flex w-full cursor-pointer items-center gap-2.5 rounded-[7px] border border-line bg-transparent px-2.5 py-2 text-left text-[13px] text-ink hover:bg-hover disabled:cursor-default disabled:opacity-60 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        onClick={() => void toggle()}
      >
        <span class="min-w-0 flex-1">{t('settings.wakeLabel')}</span>
        <span
          aria-hidden="true"
          class={`relative h-[18px] w-8 shrink-0 rounded-full ${enabled ? 'bg-accent' : 'bg-line'}`}
        >
          <span
            class={`absolute top-0.5 size-3.5 rounded-full bg-white transition-[left] ${enabled ? 'left-[16px]' : 'left-0.5'}`}
          />
        </span>
      </button>
      <p class="mt-1.5 px-0.5 text-[11px] text-muted">{t('settings.wakeHint')}</p>
      {status && (
        <p
          data-testid="wake-status"
          class={`mt-1 px-0.5 text-[11px] ${allowed ? 'text-muted' : 'text-danger'}`}
        >
          {status}
        </p>
      )}
      {message && (
        <p role="alert" class="mt-1 px-0.5 text-[11px] text-danger">
          {message}
        </p>
      )}
      {allowed && (
        <button
          type="button"
          disabled={busy}
          class="mt-1.5 cursor-pointer rounded-[7px] border border-line bg-transparent px-2.5 py-1 text-[12px] text-ink hover:bg-hover disabled:opacity-60 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void remove()}
        >
          {t('settings.wakeRemove')}
        </button>
      )}
    </div>
  );
}
