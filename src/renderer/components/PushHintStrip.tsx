import type { Rect } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { BellIcon } from './icons';

const button =
  'flex-none cursor-pointer whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[11.5px] font-medium [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent';

/**
 * The strip under the header of a cell whose service can send its own notifications but has none
 * set up for this account: it tells what is missing and leads to the settings that say how, or is
 * sent away for good.
 */
export function PushHintStrip({
  rect,
  accountId,
  onSetup,
}: {
  rect: Rect;
  accountId: string;
  onSetup: (id: string) => void;
}) {
  const t = useT();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div
      role="group"
      aria-label={t('pushHint.label')}
      data-testid="push-hint-strip"
      class="pointer-events-auto absolute flex items-center gap-2 border-proposal/30 border-b bg-proposal/10 pr-2 pl-3 text-[12px]"
      style={{
        left: `${rect.x}px`,
        top: `${rect.y + rect.headerH - rect.stripH}px`,
        width: `${rect.width}px`,
        height: `${rect.stripH}px`,
      }}
    >
      <span class="flex-none text-proposal-ink">
        <BellIcon />
      </span>
      <span class="min-w-0 flex-1 truncate text-ink">
        <span class="font-semibold">{t('pushHint.title')}</span>
        <span class="text-muted">
          {' · '}
          {t('pushHint.text')}
        </span>
      </span>
      <button
        type="button"
        data-testid="push-hint-dismiss"
        class={`${button} border-line bg-transparent text-muted hover:bg-hover hover:text-ink`}
        onClick={() => void api.dismissPushHint(accountId)}
      >
        {t('pushHint.dismiss')}
      </button>
      <button
        type="button"
        data-testid="push-hint-setup"
        class={`${button} border-proposal bg-bg text-ink hover:bg-proposal/10`}
        onClick={() => onSetup(accountId)}
      >
        {t('pushHint.setup')}
      </button>
    </div>
  );
}
