import { createContext } from 'preact';
import { useContext, useRef } from 'preact/hooks';
import type { ResumeStage } from '../../shared/resume';
import { useT } from '../i18n';
import { ChevronIcon, RelaunchIcon, ResumeIcon, ScheduleIcon } from './icons';

/** What the button of the automatic messages can do (provided by the app, see AutoMenu). */
export interface AutoActions {
  /** Opens the menu of an account's automatic messages under the element that was pressed. */
  openMenu: (accountId: string, anchor: HTMLElement) => void;
  /** The element the open menu hangs from, if a menu is open. */
  openAnchor: HTMLElement | null;
  /** The account whose scheduled message was just cancelled, and can still be restored. */
  cancelledId: string | null;
  restore: (accountId: string) => void;
}

export const AutoActionsContext = createContext<AutoActions>({
  openMenu: () => {},
  openAnchor: null,
  cancelledId: null,
  restore: () => {},
});

const base =
  'auto-button h-[22px] flex-none cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-full border text-[11px] font-medium [-webkit-app-region:no-drag] focus-visible:outline-2 focus-visible:outline-accent';
const once = 'border-transparent bg-accent/10 text-accent-ink hover:bg-accent/20';

/**
 * How the button looks for what it shows: a full pill for what is sent once, an outlined one for
 * the greeting (a standing setting), a dashed one for a resume that is only offered.
 */
const LOOK = {
  scheduled: once,
  resume: once,
  proposed:
    'border-proposal/70 border-dashed bg-transparent text-proposal-ink hover:bg-proposal/10',
  greeting: 'border-accent/50 bg-transparent text-accent-ink hover:bg-accent/10',
  none: 'border-transparent bg-transparent text-[color:var(--icon-ink,var(--color-muted))] hover:bg-active hover:text-ink',
};

const ICONS = {
  scheduled: ScheduleIcon,
  resume: ResumeIcon,
  proposed: ResumeIcon,
  greeting: RelaunchIcon,
  none: ScheduleIcon,
};

const WORDS = {
  scheduled: 'scheduled.badge',
  resume: 'resume.badge',
  proposed: 'resume.proposedBadge',
  greeting: 'relaunch.label',
} as const;

/**
 * The one button of an account for what it sends by itself: a scheduled message, a resume and the
 * automatic greeting. It shows the next one to go out, and opens the menu that holds all three.
 * For a few seconds after a scheduled message was cancelled, a way to take that back comes with it.
 */
export function AutoButton({
  accountId,
  scheduled,
  resume,
  greeting,
  withText = false,
  quiet = false,
}: {
  accountId: string;
  scheduled: boolean;
  resume?: ResumeStage;
  greeting: boolean;
  /** Says in words what goes out next (the headers of the grid, when wide enough). */
  withText?: boolean;
  /** With nothing planned, only shows while its row is hovered or focused (the sidebar). */
  quiet?: boolean;
}) {
  const t = useT();
  const actions = useContext(AutoActionsContext);
  const button = useRef<HTMLButtonElement>(null);
  const kind = scheduled
    ? 'scheduled'
    : resume === 'armed'
      ? 'resume'
      : resume === 'proposed'
        ? 'proposed'
        : greeting
          ? 'greeting'
          : 'none';
  // The menu hangs from the button: it must not vanish when the pointer leaves the row for it.
  const open = actions.openAnchor !== null && actions.openAnchor === button.current;
  const hidden = quiet && kind === 'none' && !open;
  const Icon = ICONS[kind];
  return (
    <>
      {actions.cancelledId === accountId && !scheduled && (
        <button
          type="button"
          aria-label={t('scheduled.undoLabel')}
          data-testid="scheduled-undo"
          class="inline-flex flex-none cursor-pointer items-center whitespace-nowrap rounded-full border-0 bg-hover px-1.5 text-[11px] font-medium text-ink [-webkit-app-region:no-drag] hover:bg-active focus-visible:outline-2 focus-visible:outline-accent"
          onClick={(e) => {
            e.stopPropagation();
            actions.restore(accountId);
          }}
        >
          {t('scheduled.undo')}
        </button>
      )}
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t(`auto.button.${kind}`)}
        title={t(`auto.button.${kind}`)}
        data-testid="auto-button"
        data-kind={kind}
        class={`${base} ${LOOK[kind]} ${hidden ? 'hidden group-focus-within:inline-flex group-hover:inline-flex' : 'inline-flex'} ${withText ? 'px-1.5' : kind === 'none' ? 'px-1' : 'w-[34px] px-0'}`}
        onClick={(e) => {
          e.stopPropagation();
          actions.openMenu(accountId, e.currentTarget);
        }}
      >
        <Icon size={13} />
        {withText && kind !== 'none' && <span aria-hidden="true">{t(WORDS[kind])}</span>}
        {/* Drawn, not typed: the "▾" character is tiny and depends on the system font. */}
        <span aria-hidden="true" class="inline-flex rotate-90">
          <ChevronIcon size={12} />
        </span>
      </button>
    </>
  );
}
