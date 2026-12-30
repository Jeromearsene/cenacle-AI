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
