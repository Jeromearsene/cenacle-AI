import type { LandmarkAlert, Rect } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { CloseIcon, WarningIcon } from './icons';

const button =
  'flex-none cursor-pointer whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[11.5px] font-medium [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent';
const quiet = `${button} border-line bg-transparent text-muted hover:bg-hover hover:text-ink`;
const main = `${button} border-quota-warn bg-bg text-ink hover:bg-quota-warn/10`;

/** Below this width (px) the strip keeps one action and a cross, with shorter words. */
const NARROW_STRIP = 560;

/**
 * The strip under the header of a cell whose page no longer has what Cénacle relies on: it tells
 * what may fail, leads to the details, and to the newer version when there is one.
 */
export function LandmarkStrip({
  rect,
  accountId,
  alert,
  updateVersion,
  onDetail,
}: {
  rect: Rect;
  accountId: string;
  alert: LandmarkAlert;
  updateVersion: string | null;
  onDetail: () => void;
}) {
  const t = useT();
  const narrow = rect.width < NARROW_STRIP;
  const title = t('landmark.title', { site: alert.site });
  const text = t('landmark.text');
  const full = `${title} · ${text}`;
  const dismiss = () => void api.dismissLandmarkAlert(accountId);
  const update = () => void api.openUpdatePage();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div
      role="group"
      aria-label={t('landmark.label')}
      data-testid="landmark-strip"
      class="pointer-events-auto absolute flex items-center gap-2 border-quota-warn/30 border-b bg-quota-warn/10 pr-2 pl-3 text-[12px]"
      style={{
        left: `${rect.x}px`,
        top: `${rect.y + rect.headerH - rect.stripH}px`,
        width: `${rect.width}px`,
        height: `${rect.stripH}px`,
      }}
    >
      <span class="flex-none text-quota-warn">
        <WarningIcon size={14} />
      </span>
      {narrow ? (
        // The words are the way to the details when there is no room for a button of their own.
        <button
          type="button"
          data-testid="landmark-summary"
          title={full}
          class="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold text-ink [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent"
          onClick={onDetail}
        >
          {t('landmark.titleShort', { site: alert.site })}
        </button>
      ) : (
        <span class="min-w-0 flex-1 truncate text-ink" title={full}>
          <span class="font-semibold">{title}</span>
          <span class="text-muted">
            {' · '}
            {text}
          </span>
        </span>
      )}
      {/* With less room, "Ignore" shrinks to a cross to leave the words theirs. */}
      {narrow || updateVersion ? (
        <button
          type="button"
          data-testid="landmark-dismiss"
          aria-label={t('landmark.dismiss')}
          title={t('landmark.dismiss')}
          class={`${quiet} grid h-[22px] place-items-center`}
          onClick={dismiss}
        >
          <CloseIcon />
        </button>
      ) : (
        <button type="button" data-testid="landmark-dismiss" class={quiet} onClick={dismiss}>
          {t('landmark.dismiss')}
        </button>
      )}
      {!(narrow && updateVersion) && (
        <button
          type="button"
          data-testid="landmark-detail"
          class={updateVersion ? quiet : main}
          onClick={onDetail}
        >
          {t(narrow ? 'landmark.detailShort' : 'landmark.detail')}
        </button>
      )}
      {updateVersion && (
        <button type="button" data-testid="landmark-update" class={main} onClick={update}>
          {t(narrow ? 'landmark.updateShort' : 'landmark.update')}
        </button>
      )}
    </div>
  );
}
