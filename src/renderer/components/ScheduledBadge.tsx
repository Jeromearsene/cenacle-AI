import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { useT } from '../i18n';
import { ScheduleIcon } from './icons';

/** What the marks of a scheduled message can do (provided by the app, see ScheduledMenu). */
export interface ScheduledActions {
  /** Opens the menu of an account's scheduled message under the element that was pressed. */
  openMenu: (accountId: string, anchor: HTMLElement) => void;
  /** The account whose scheduled message was just cancelled, and can still be restored. */
  cancelledId: string | null;
  restore: (accountId: string) => void;
}

export const ScheduledActionsContext = createContext<ScheduledActions>({
  openMenu: () => {},
  cancelledId: null,
  restore: () => {},
});

const pill =
  'inline-flex flex-none items-center gap-1 cursor-pointer whitespace-nowrap rounded-full border-0 px-1.5 text-[11px]';
const focus = 'focus-visible:outline-2 focus-visible:outline-accent';

/**
 * The mark of an account: "Scheduled" while a message waits for the end of its usage window, and
 * for a few seconds after it was cancelled, a way to take that back. Nothing otherwise.
 */
export function ScheduledMark({
  accountId,
  scheduled,
  withText = false,
}: {
  accountId: string;
  scheduled: boolean;
  withText?: boolean;
}) {
  const t = useT();
  const actions = useContext(ScheduledActionsContext);
  if (scheduled) {
    return (
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={t('scheduled.badgeOpen')}
        title={t('scheduled.badgeTitle')}
        data-testid="scheduled-badge"
        class={`${pill} bg-accent/10 font-medium text-accent-ink hover:bg-accent/20 [-webkit-app-region:no-drag] ${focus}`}
        onClick={(e) => {
          e.stopPropagation();
          actions.openMenu(accountId, e.currentTarget);
        }}
      >
        <ScheduleIcon size={12} />
        {withText && <span aria-hidden="true">{t('scheduled.badge')}</span>}
        {withText && (
          <span aria-hidden="true" class="text-[9px] opacity-80">
            ▾
          </span>
        )}
      </button>
    );
  }
  if (actions.cancelledId === accountId) {
    return (
      <button
        type="button"
        aria-label={t('scheduled.undoLabel')}
        data-testid="scheduled-undo"
        class={`${pill} bg-hover font-medium text-ink hover:bg-active [-webkit-app-region:no-drag] ${focus}`}
        onClick={(e) => {
          e.stopPropagation();
          actions.restore(accountId);
        }}
      >
        {t('scheduled.undo')}
      </button>
    );
  }
  return null;
}
