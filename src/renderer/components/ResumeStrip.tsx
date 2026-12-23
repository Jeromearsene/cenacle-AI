import type { Rect } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { ResumeIcon } from './icons';

const button =
  'flex-none cursor-pointer whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[11.5px] font-medium [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent';

/**
 * The strip under the header of a cell whose answer was cut by the usage limit: it offers to carry
 * on in this conversation when the quota is back. With a scheduled message waiting (it goes out
 * first), it offers the resume instead of it, or to keep the message.
 */
export function ResumeStrip({
  rect,
  accountId,
  scheduled,
}: {
  rect: Rect;
  accountId: string;
  scheduled: boolean;
}) {
  const t = useT();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div
      role="group"
      aria-label={t('resume.stripLabel')}
      data-testid="resume-strip"
      class="pointer-events-auto absolute flex items-center gap-2 border-proposal/30 border-b bg-proposal/10 pr-2 pl-3 text-[12px]"
      style={{
        left: `${rect.x}px`,
        top: `${rect.y + rect.headerH - rect.stripH}px`,
        width: `${rect.width}px`,
        height: `${rect.stripH}px`,
      }}
    >
      <span class="flex-none text-proposal-ink">
        <ResumeIcon size={14} />
      </span>
      <span class="min-w-0 flex-1 truncate text-ink">
        <span class="font-semibold">{t('resume.stripTitle')}</span>
        <span class="text-muted">
          {' · '}
          {t(scheduled ? 'resume.stripScheduled' : 'resume.stripText')}
        </span>
      </span>
      <button
        type="button"
        data-testid="resume-dismiss"
        class={`${button} border-line bg-transparent text-muted hover:bg-hover hover:text-ink`}
        onClick={() => void api.dismissResume(accountId)}
      >
        {t(scheduled ? 'resume.keep' : 'resume.dismiss')}
      </button>
      <button
        type="button"
        data-testid="resume-accept"
        class={`${button} border-proposal bg-bg text-ink hover:bg-proposal/10`}
        onClick={() => void api.acceptResume(accountId, scheduled)}
      >
        {t(scheduled ? 'resume.acceptInstead' : 'resume.accept')}
      </button>
    </div>
  );
}

/**
 * The mark of an account whose conversation will be resumed when the usage window ends: a full pill
 * (it is sent once), pressed to turn it off. Turned off, the header keeps a button to turn it on
 * again (see CellHeaders).
 */
export function ResumeMark({ accountId, withText }: { accountId: string; withText: boolean }) {
  const t = useT();
  return (
    <button
      type="button"
      aria-label={t('resume.badgeOpen')}
      aria-pressed="true"
      title={t('resume.badgeTitle')}
      data-testid="resume-badge"
      class="inline-flex flex-none cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border-0 bg-accent/10 px-1.5 text-[11px] font-medium text-accent-ink hover:bg-accent/20 [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent"
      onClick={(e) => {
        e.stopPropagation();
        void api.dismissResume(accountId);
      }}
    >
      <ResumeIcon size={12} />
      {withText && <span aria-hidden="true">{t('resume.badge')}</span>}
    </button>
  );
}

/**
 * The mark of an account that is offered a resume (the strip under its header waits for an answer):
 * a dashed pill, it is not decided yet. It does nothing by itself, the answer is in the strip.
 */
export function ResumeProposedMark({ withText }: { withText: boolean }) {
  const t = useT();
  return (
    <span
      role="img"
      aria-label={t('resume.proposedMark')}
      title={t('resume.proposedMark')}
      data-testid="resume-proposed"
      class="inline-flex flex-none items-center gap-1 whitespace-nowrap rounded-full border border-proposal/70 border-dashed px-1.5 text-[11px] font-medium text-proposal-ink"
    >
      <ResumeIcon size={12} />
      {withText && <span aria-hidden="true">{t('resume.proposedBadge')}</span>}
    </span>
  );
}
