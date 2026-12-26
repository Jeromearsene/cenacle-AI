import { useState } from 'preact/hooks';
import { SEND_ORDER } from '../../../shared/relaunch-status';
import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { KindPill } from '../SendOrder';
import { WakeField } from '../WakeField';
import { RelaunchTimeline } from './diagrams';
import { type AutomationTab, Disclosure, Facts, LINK_CLASS, Steps, Subtitle } from './parts';
import { RelaunchSwitch, relaunchable } from './RelaunchSwitch';
import { ResumeSection } from './ResumeSection';

const SEND_TEXTS = {
  scheduled: 'settings.sendScheduled',
  resume: 'settings.sendResume',
  greeting: 'settings.sendGreeting',
} as const;

const TAB_TITLES = {
  resume: 'send.kind.resume',
  greeting: 'send.kind.greeting',
  wake: 'settings.wake',
} as const;

/**
 * What goes out when the quota comes back, then one tab per subject. `initial` is where a link of
 * another page leads: it comes for the explanations, so they are open.
 */
export function AutomationPage({
  state,
  initial,
}: {
  state: PublicState;
  initial?: AutomationTab;
}) {
  const t = useT();
  const [tab, setTab] = useState<AutomationTab>(initial ?? 'resume');
  // The note of the greeting tab leads to the wake switch, which takes the focus.
  const [toWake, setToWake] = useState(false);
  const tabs: AutomationTab[] = state.wake.supported
    ? ['resume', 'greeting', 'wake']
    : ['resume', 'greeting'];
  const select = (next: AutomationTab) => {
    setToWake(false);
    setTab(next);
  };

  // The WAI-ARIA "tabs" pattern: one Tab stop, the arrows move and select.
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    if (!next) return;
    select(next);
    document.getElementById(`automation-tab-${next}`)?.focus();
  };

  return (
    <>
      <SendOrderSummary />
      <div
        role="tablist"
        aria-label={t('settings.automation')}
        onKeyDown={onKeyDown}
        class="flex gap-6 border-b border-line"
      >
        {tabs.map((id) => (
          <button
            key={id}
            id={`automation-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls="automation-tab-panel"
            tabIndex={tab === id ? 0 : -1}
            class="-mb-px cursor-pointer border-0 border-b-2 border-transparent bg-transparent px-0.5 pb-2 text-muted aria-selected:border-accent aria-selected:font-semibold aria-selected:text-ink hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => select(id)}
          >
            {t(TAB_TITLES[id])}
          </button>
        ))}
      </div>
      <div
        // a new element for each tab: nothing of the previous one stays
        key={tab}
        id="automation-tab-panel"
        role="tabpanel"
        aria-labelledby={`automation-tab-${tab}`}
      >
        {tab === 'resume' && <ResumeSection state={state} />}
        {tab === 'greeting' && (
          <GreetingTab
            state={state}
            explained={initial === 'greeting'}
            onShowWake={() => {
              setToWake(true);
              setTab('wake');
            }}
          />
        )}
        {tab === 'wake' && <WakeField state={state} focus={toWake} />}
      </div>
    </>
  );
}

/** The order of sending on one line; what each kind does is one press away. */
function SendOrderSummary() {
  const t = useT();
  return (
    <Disclosure
      title={
        <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span class="mr-auto">{t('settings.sendTitle')}</span>
          {SEND_ORDER.map((kind, index) => (
            <span key={kind} class="flex items-center gap-1.5">
              <span class="text-[11px] font-normal text-muted">{index + 1}</span>
              <KindPill kind={kind} />
            </span>
          ))}
        </span>
      }
    >
      <p class="mt-0 mb-2 text-muted">{t('settings.sendIntro')}</p>
      <ol class="m-0 list-none p-0">
        {SEND_ORDER.map((kind) => (
          <li
            key={kind}
            data-testid={`send-how-${kind}`}
            class="flex items-start gap-3 border-t border-line py-2.5"
          >
            <span class="w-[132px] flex-none">
              <KindPill kind={kind} />
            </span>
            <span class="min-w-0 flex-1 text-muted">{t(SEND_TEXTS[kind])}</span>
          </li>
        ))}
      </ol>
    </Disclosure>
  );
}

function GreetingTab({
  state,
  explained,
  onShowWake,
}: {
  state: PublicState;
  explained: boolean;
  onShowWake: () => void;
}) {
  const t = useT();
  const { accounts, services } = relaunchable(state);
  return (
    <div class="flex flex-col gap-3">
      <p class="m-0 text-muted">{t('settings.relaunchIntro')}</p>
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
              badge
            />
          ))}
        </div>
      )}
      <Disclosure title={t('settings.howItWorks')} initiallyOpen={explained}>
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
                    <button type="button" class={LINK_CLASS} onClick={onShowWake}>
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
      </Disclosure>
    </div>
  );
}
