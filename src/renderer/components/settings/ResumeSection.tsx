import { effectiveResumeMode, MAX_RESUME_TEXT, type ResumeMode } from '../../../shared/resume';
import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { AccountBadge } from '../AccountBadge';
import { SegmentedControl } from '../SegmentedControl';
import { Subtitle } from './parts';
import { relaunchable } from './RelaunchSwitch';

export const RESUME_MODES: readonly ResumeMode[] = ['off', 'propose', 'auto'];
const HELP = {
  off: 'settings.resumeHelpOff',
  propose: 'settings.resumeHelpPropose',
  auto: 'settings.resumeHelpAuto',
} as const;

/**
 * What an account does when the usage limit cuts an answer short: for every account, then for
 * each one that wants something else. The message written to resume can be changed too.
 */
export function ResumeSection({ state }: { state: PublicState }) {
  const t = useT();
  const { accounts, services } = relaunchable(state);
  const mode = state.resume.mode;
  const label = (m: ResumeMode) => t(`resume.mode.${m}`);
  return (
    <div>
      <p class="mt-0 mb-2.5 text-muted">{t('settings.resumeIntro')}</p>
      {accounts.length === 0 ? (
        <p class="m-0 text-muted">{t('settings.resumeNoAccount', { services })}</p>
      ) : (
        <>
          <SegmentedControl
            label={t('settings.resumeDefault')}
            value={mode}
            options={RESUME_MODES.map((m) => ({ value: m, label: label(m) }))}
            onChange={(m) => void api.setResumeMode(null, m)}
          />
          <p class="mt-1.5 mb-0 text-[11px] text-muted" data-testid="resume-help">
            {t(HELP[mode])}
          </p>
          <label class="mt-3 block">
            <span class="mb-1 block px-0.5 text-[11px] text-muted">{t('settings.resumeText')}</span>
            <input
              // Written when the field is left: one message per change, not one per key.
              key={state.resume.text}
              type="text"
              data-testid="resume-text"
              maxLength={MAX_RESUME_TEXT}
              defaultValue={state.resume.text}
              placeholder={t('resume.text')}
              class="h-7 w-full rounded-[7px] border border-line bg-transparent px-2 text-[12px] text-ink placeholder:text-muted focus-visible:-outline-offset-1 focus-visible:outline-2 focus-visible:outline-accent"
              onBlur={(e) => {
                const text = e.currentTarget.value.trim();
                if (text !== state.resume.text) void api.setResumeText(text);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            <span class="mt-1 block px-0.5 text-[11px] text-muted">
              {t('settings.resumeTextHelp', { text: t('resume.text') })}
            </span>
          </label>
          <Subtitle>{t('settings.resumeAccounts')}</Subtitle>
          <div class="rounded-[10px] border border-line p-1">
            {accounts.map((account) => {
              const own = account.resumeMode;
              const effective = effectiveResumeMode(own, mode);
              const provider = state.providers.find((p) => p.id === account.provider);
              return (
                <div key={account.id} class="flex items-center gap-2.5 px-2.5 py-1.5">
                  <AccountBadge
                    label={provider?.label ?? account.provider}
                    icon={provider?.icon}
                    color={account.color}
                  />
                  <span class="min-w-0 flex-1 truncate font-medium">{account.name}</span>
                  <div class="min-w-[290px] flex-none" data-effective={effective}>
                    <SegmentedControl
                      label={t('settings.resumeAccountLabel', { name: account.name })}
                      hideLabel
                      value={own ?? 'default'}
                      options={[
                        { value: 'default', label: t('resume.mode.default') },
                        ...RESUME_MODES.map((m) => ({ value: m, label: label(m) })),
                      ]}
                      onChange={(m) =>
                        void api.setResumeMode(account.id, m === 'default' ? null : m)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p class="mt-2 mb-0 text-[11px] text-muted">{t('settings.resumeNote')}</p>
        </>
      )}
    </div>
  );
}
