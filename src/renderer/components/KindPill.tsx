import type { SendKind } from '../../shared/relaunch-status';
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
