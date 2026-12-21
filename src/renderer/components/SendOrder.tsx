import { relaunchStatus, SEND_ORDER, type SendKind } from '../../shared/relaunch-status';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { RelaunchIcon, ResumeIcon, ScheduleIcon } from './icons';

const ICONS = { scheduled: ScheduleIcon, resume: ResumeIcon, greeting: RelaunchIcon };

/**
 * What a kind of message looks like wherever it is named: a full pill for what is sent once (it
 * can be cancelled), an outlined one for what is a standing setting of the account (it comes back
 * at every window).
 */
export function KindPill({ kind }: { kind: SendKind }) {
  const t = useT();
  const once = kind !== 'greeting';
  const Icon = ICONS[kind];
  return (
    <span
      class={`inline-flex flex-none items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-medium text-accent-ink ${once ? 'border-transparent bg-accent/10' : 'border-accent/50 bg-transparent'}`}
    >
      <Icon size={12} />
      {t(`send.kind.${kind}`)}
    </span>
  );
}

/**
 * The order a window end is answered in, with the one that goes out marked: the first that
 * exists. The others wait, they are not lost.
 */
export function SendOrder({ state, accountId }: { state: PublicState; accountId: string }) {
  const t = useT();
  const status = relaunchStatus(state, accountId);
  const present: Record<SendKind, boolean> = {
    scheduled: status.scheduled,
    resume: status.resume,
    greeting: status.on,
  };
  return (
    <div class="px-1 pb-1">
      <p class="m-0 px-1.5 pb-1 text-[11px] uppercase tracking-wide text-muted">
        {t('send.order')}
      </p>
      <ol class="m-0 flex list-none flex-col gap-px p-0">
        {SEND_ORDER.map((kind, index) => {
          const chosen = status.next === kind;
          const label = chosen
            ? t('send.state.chosen')
            : present[kind]
              ? t('send.state.waiting')
              : t(kind === 'greeting' ? 'send.state.off' : 'send.state.none');
          return (
            <li
              key={kind}
              data-testid={`send-order-${kind}`}
              data-chosen={chosen}
              class={`flex items-center gap-2.5 rounded-[7px] px-2 py-1 text-[12px] ${chosen ? 'bg-accent/10' : ''}`}
            >
              <span
                aria-hidden="true"
                class="grid size-[18px] flex-none place-items-center rounded-full border border-line text-[10.5px] text-muted"
              >
                {index + 1}
              </span>
              <span class={`flex-1 ${chosen ? 'font-semibold text-ink' : 'text-muted'}`}>
                {t(`send.kind.${kind}`)}
              </span>
              <span class={chosen ? 'font-semibold text-accent-ink' : 'text-muted'}>{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
