import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { KindPill } from '../SendOrder';
import { showWakeField, WakeField } from '../WakeField';
import { RelaunchTimeline } from './diagrams';
import { Facts, LINK_CLASS, Section, Steps, Subtitle } from './parts';
import { RelaunchSwitch, relaunchable } from './RelaunchSwitch';
import { ResumeSection } from './ResumeSection';

const SEND_TEXTS = {
  scheduled: 'settings.sendScheduled',
  resume: 'settings.sendResume',
  greeting: 'settings.sendGreeting',
} as const;

export function AutomationPage({ state }: { state: PublicState }) {
  const t = useT();
  const { accounts, services } = relaunchable(state);
  return (
    <>
      <Section title={t('settings.sendTitle')} hint={t('settings.sendIntro')}>
        <ol class="m-0 list-none rounded-[10px] border border-line px-3.5 py-1">
          {(['scheduled', 'resume', 'greeting'] as const).map((kind, index) => (
            <li
              key={kind}
              data-testid={`send-how-${kind}`}
              class="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0"
            >
              <span
                aria-hidden="true"
                class="mt-px grid size-[18px] flex-none place-items-center rounded-full border border-line text-[10.5px] text-muted"
              >
                {index + 1}
              </span>
              <span class="w-[132px] flex-none">
                <KindPill kind={kind} />
              </span>
              <span class="min-w-0 flex-1 text-muted">{t(SEND_TEXTS[kind])}</span>
            </li>
          ))}
        </ol>
      </Section>
      <ResumeSection state={state} />
      <Section title={t('settings.autoGreeting')} hint={t('settings.relaunchIntro')}>
        {accounts.length === 0 ? (
          <p class="m-0 text-muted">{t('settings.relaunchNoAccount', { services })}</p>
        ) : (
          // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
          <div
            role="group"
            aria-label={t('settings.autoGreeting')}
            class="rounded-[10px] border border-line p-1"
          >
            {accounts.map((account) => (
              <RelaunchSwitch
                key={account.id}
                state={state}
                account={account}
                title={account.name}
                color={account.color}
              />
            ))}
          </div>
        )}
        <Subtitle>{t('settings.onYourAccount')}</Subtitle>
        <RelaunchTimeline />
        <Steps
          steps={[
            [t('settings.relaunchStep1'), t('settings.relaunchStep1Text')],
            [t('settings.relaunchStep2'), t('settings.relaunchStep2Text')],
            [t('settings.relaunchStep3'), t('settings.relaunchStep3Text')],
            [t('settings.relaunchStep4'), t('settings.relaunchStep4Text')],
          ]}
        />
        <Subtitle>{t('settings.goodToKnow')}</Subtitle>
        <Facts
          facts={[
            [t('settings.factHistory'), t('settings.factHistoryText')],
            [t('settings.factQuota'), t('settings.factQuotaText')],
            [t('settings.factNothing'), t('settings.factNothingText')],
            [t('settings.factFailure'), t('settings.factFailureText')],
            [
              t('settings.factAsleep'),
              <>
                {t('settings.factAsleepText')}
                {state.wake.supported && (
                  <>
                    {' '}
                    {t('settings.factAsleepWake')}{' '}
                    <button type="button" class={LINK_CLASS} onClick={showWakeField}>
                      {t('settings.factAsleepWakeLink')}
                    </button>
                  </>
                )}
              </>,
            ],
            [
              t('settings.factClosed'),
              state.wake.supported
                ? `${t('settings.factClosedText')} ${t('settings.factClosedWake')}`
                : t('settings.factClosedText'),
            ],
          ]}
        />
      </Section>
      <WakeField state={state} />
    </>
  );
}
