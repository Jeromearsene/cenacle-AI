import { useEffect, useRef, useState } from 'preact/hooks';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { WakeTimeline } from './settings/diagrams';
import { BUTTON_CLASS, Disclosure, Facts, Steps, Subtitle, SwitchTrack } from './settings/parts';

/**
 * The setting that wakes the Mac from sleep at the end of a usage window. A button with the
 * `switch` role, like the other switches of the settings (the dialog keeps Tab inside by looking
 * at its buttons).
 */
export function WakeField({ state, focus = false }: { state: PublicState; focus?: boolean }) {
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toggleButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus) toggleButton.current?.focus();
  }, [focus]);
  const { supported, enabled, allowed } = state.wake;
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
  // The rule was taken away behind the app's back: nothing will wake the Mac.
  const missing = enabled && !allowed;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div role="group" aria-label={t('settings.wake')} class="flex flex-col items-start gap-3">
      <button
        ref={toggleButton}
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t('settings.wakeLabel')}
        disabled={busy}
        data-testid="wake-mac"
        class="flex w-full cursor-pointer items-center gap-3 rounded-[10px] border border-line bg-transparent px-3.5 py-3 text-left text-ink disabled:cursor-default disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        onClick={() => void toggle()}
      >
        <span class="min-w-0 flex-1">
          <span class="block text-[14px] font-semibold">{t('settings.wake')}</span>
          <span class="block text-muted">{t('settings.wakeHint')}</span>
        </span>
        <SwitchTrack on={enabled} />
      </button>
      {missing && (
        <p data-testid="wake-status" class="m-0 text-[12px] text-danger">
          {t('settings.wakeMissing')}
        </p>
      )}
      {message && (
        <p role="alert" class="m-0 text-[12px] text-danger">
          {message}
        </p>
      )}
      <div class="w-full">
        <Disclosure title={t('settings.howItWorks')}>
          <Subtitle>{t('settings.onYourMac')}</Subtitle>
          <WakeTimeline />
          <Steps
            steps={[
              [t('settings.wakeStep1'), t('settings.wakeStep1Text')],
              [t('settings.wakeStep2'), t('settings.wakeStep2Text')],
              [t('settings.wakeStep3'), t('settings.wakeStep3Text')],
              [t('settings.wakeStep4'), t('settings.wakeStep4Text')],
            ]}
          />
          <Subtitle>{t('settings.goodToKnow')}</Subtitle>
          <Facts
            facts={[
              [t('settings.factPermission'), t('settings.factPermissionText')],
              [t('settings.factQuit'), t('settings.factQuitText')],
              [t('settings.factLimits'), t('settings.factLimitsText')],
            ]}
          />
        </Disclosure>
      </div>
      {allowed && (
        <button type="button" disabled={busy} class={BUTTON_CLASS} onClick={() => void remove()}>
          {t('settings.wakeRemove')}
        </button>
      )}
    </div>
  );
}
