import type { Cell } from '../../shared/grid';
import { formatRemaining, formatTime, type QuotaInfo, type QuotaSession } from '../../shared/quota';
import type { ResumeStage } from '../../shared/resume';
import type { Account } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { AccountBadge } from './AccountBadge';
import { AccountEditor } from './AccountEditor';
import { GridPlaceMark } from './GridPlaceMark';
import { IconButton } from './IconButton';
import { CloseIcon, EditIcon, RelaunchIcon, ResumeIcon } from './icons';
import {
  QuotaBar,
  QuotaPill,
  quotaTooltip,
  SessionAt,
  SessionBar,
  sessionTooltip,
  toneClasses,
} from './Quota';
import { ScheduledMark } from './ScheduledBadge';

interface Props {
  account: Account;
  providerLabel: string;
  /** The service's own icon, once known. */
  providerIcon?: string;
  /** Shortcut to show (⌘ / Ctrl held), or null. */
  shortcut: string | null;
  active: boolean;
  /** A notification from this account has not been seen yet. */
  unread: boolean;
  /** A message waits for the end of the usage window of this account. */
  scheduled?: boolean;
  /** The resume of its interrupted conversation: offered, planned, or turned off. */
  resume?: ResumeStage;
  /** Whether the account relaunches its usage window by itself; undefined when it cannot. */
  relaunch?: boolean;
  /** Grid mode, and this account is not in the grid. */
  outsideGrid: boolean;
  /** Grid mode, and this account is in the grid: the cells on screen, to draw where it is. */
  gridCells?: Cell[];
  onDragStart: (event: PointerEvent) => void;
  /** This account is the one being dragged. */
  dragging: boolean;
  /** The drag would drop it just before or just after this row: a line shows it. */
  dropEdge: 'before' | 'after' | null;
  /** Alt+↑ / Alt+↓: moves the account one place up or down (resolves once it has moved). */
  onMove: (step: -1 | 1) => Promise<unknown> | undefined;
  removable: boolean;
  editing: boolean;
  /** Usage limit state of the account, if it is close or reached. */
  quota?: QuotaInfo;
  /** Usage window whose end is deduced; unused when `quota` (the exact time) is known. */
  session?: QuotaSession;
  now: number;
  locale: string;
  /** The colors an account can be given. */
  palette: string[];
  onStartRename: () => void;
  onEdit: (edit: { name: string; color: string }) => void;
  onCancelEdit: () => void;
}

export function AccountItem({
  account,
  providerLabel,
  providerIcon,
  shortcut,
  active,
  unread,
  scheduled,
  resume,
  relaunch,
  outsideGrid,
  gridCells,
  onDragStart,
  dragging,
  dropEdge,
  onMove,
  removable,
  editing,
  quota,
  session,
  now,
  locale,
  palette,
  onStartRename,
  onEdit,
  onCancelEdit,
}: Props) {
  const t = useT();
  const tone = quota ? toneClasses(quota, now) : null;
  // What the hover says: that the account is out of the grid and, if close, its usage limit.
  const accountTitle =
    [
      outsideGrid ? t('account.notInGrid') : null,
      quota
        ? quotaTooltip(t, locale, account.name, quota, now)
        : session
          ? sessionTooltip(t, locale, account.name, session, now)
          : null,
    ]
      .filter(Boolean)
      .join('\n') || undefined;
  // "in {left}" cut around the duration, so a narrow sidebar can show the duration alone.
  const [beforeLeft, afterLeft] = t('quota.left', { left: '\n' }).split('\n');
  const quotaLeft = quota ? formatRemaining(quota.resetsAt - now) : '';
  // A shortcut being shown hides the hover buttons, so nothing has to make room for them.
  const giveWay = shortcut ? '' : 'group-focus-within:hidden group-hover:hidden';

  return (
    // biome-ignore lint/a11y/useSemanticElements: the row contains other buttons (rename, delete); a nested <button> would be invalid
    <div
      role="button"
      tabIndex={0}
      aria-current={active}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      data-account-id={account.id}
      title={accountTitle}
      class={`account group relative flex cursor-pointer flex-col justify-center rounded-[7px] px-2 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${active ? 'active bg-active' : 'hover:bg-hover'} ${outsideGrid ? 'outside' : ''} ${dragging ? 'dragging opacity-40' : ''}`}
      onPointerDown={(e) => {
        // A press on the buttons or the rename field stays a plain click.
        if (!editing && !(e.target as Element).closest('button, input')) onDragStart(e);
      }}
      onClick={() => void api.selectAccount(account.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          // The row is moved in the DOM, which drops its focus: give it back once it has moved.
          const row = e.currentTarget;
          const moved = onMove(e.key === 'ArrowUp' ? -1 : 1);
          void moved?.then(() => requestAnimationFrame(() => row.focus()));
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void api.selectAccount(account.id);
        }
      }}
    >
      {dropEdge && (
        <span
          aria-hidden="true"
          data-edge={dropEdge}
          class={`drop-line pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-accent ${dropEdge === 'before' ? '-top-[2px]' : '-bottom-[2px]'}`}
        />
      )}
      {editing ? (
        <AccountEditor
          account={account}
          providerLabel={providerLabel}
          providerIcon={providerIcon}
          palette={palette}
          onCommit={onEdit}
          onCancel={onCancelEdit}
        />
      ) : (
        <div class="flex h-9 items-center gap-2.5">
          <AccountBadge label={providerLabel} icon={providerIcon} color={account.color} />
          {/* The icon says which service it is; screen readers get its name. */}
          <span class="provider-name sr-only">{providerLabel}</span>

          {/* biome-ignore lint/a11y/noStaticElementInteractions: mouse shortcut; the keyboard equivalent is the "Rename" button */}
          <span
            class={`name min-w-0 flex-1 truncate ${quota?.level === 'reached' ? 'opacity-70' : ''} ${unread ? 'font-semibold' : ''}`}
            title={account.name}
            onDblClick={onStartRename}
          >
            {account.name}
          </span>
          {/* One mark, the next thing to go out: a scheduled message, else a resume (a dot while it
            is only offered), else the greeting. */}
          <ScheduledMark accountId={account.id} scheduled={scheduled === true} />
          {scheduled !== true && (resume === 'armed' || resume === 'proposed') && (
            <span
              role="img"
              aria-label={t(resume === 'armed' ? 'resume.mark' : 'resume.proposedMark')}
              title={t(resume === 'armed' ? 'resume.mark' : 'resume.proposedMark')}
              data-testid={resume === 'armed' ? 'resume-mark' : 'resume-proposed-mark'}
              class={`relative grid size-[18px] flex-none place-items-center ${resume === 'proposed' ? 'text-proposal-ink' : 'text-accent-ink'} ${giveWay}`}
            >
              <ResumeIcon />
              {resume === 'proposed' && (
                <span class="absolute top-0 right-0 size-[7px] rounded-full border border-bg bg-proposal" />
              )}
            </span>
          )}
          {relaunch && scheduled !== true && resume !== 'armed' && resume !== 'proposed' && (
            // The hover buttons hold the same icon, pressed.
            <span
              role="img"
              aria-label={t('relaunch.mark')}
              title={t('relaunch.mark')}
              data-testid="relaunch-mark"
              class={`grid size-[18px] flex-none place-items-center text-accent ${giveWay}`}
            >
              <RelaunchIcon />
            </span>
          )}
          {gridCells && (
            <span class={`flex flex-none ${giveWay}`}>
              <GridPlaceMark cells={gridCells} id={account.id} color={account.color} />
            </span>
          )}
          {unread && (
            <span
              role="img"
              aria-label={t('account.unread')}
              title={t('account.unread')}
              class={`unread-dot size-[7px] flex-none rounded-full bg-accent ${giveWay}`}
            />
          )}
          {shortcut && (
            <kbd class="shortcut flex-none rounded-full border border-line bg-bg px-2 font-sans text-[11px] font-medium text-muted">
              {shortcut}
            </kbd>
          )}
          {/* They take the place of the marks, at the far end: nothing slides under the pointer, and
            the middle of the row still opens the account. */}
          <span
            class={`actions gap-0.5 ${shortcut ? 'hidden' : 'hidden group-focus-within:flex group-hover:flex'}`}
          >
            {relaunch !== undefined && (
              <IconButton
                label={t(relaunch ? 'relaunch.turnOff' : 'relaunch.turnOn')}
                glyph={<RelaunchIcon />}
                pressed={relaunch}
                onClick={() => void api.setAutoGreeting(account.id, !relaunch)}
              />
            )}
            <IconButton label={t('account.rename')} glyph={<EditIcon />} onClick={onStartRename} />
            {removable && (
              <IconButton
                label={t('account.delete')}
                glyph={<CloseIcon />}
                onClick={() => void api.removeAccount(account.id)}
              />
            )}
          </span>
        </div>
      )}
      {quota && !editing && tone && (
        <div class="quota-detail @container flex flex-col gap-1.5 pb-1.5">
          <span class={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] ${tone.text}`}>
            <span class="quota-at">
              {t('quota.backAt', { time: formatTime(quota.resetsAt, locale) })}
            </span>
            {/* In a narrow sidebar, the word around the duration goes: the line stays one. */}
            <span class="quota-left whitespace-nowrap tabular-nums">
              · <span class="@max-[164px]:hidden">{beforeLeft}</span>
              {quotaLeft}
              <span class="@max-[164px]:hidden">{afterLeft}</span>
            </span>
          </span>
          {/* The pill ends the line of the bar, which shrinks for it: it can never wrap. */}
          <div class="flex items-center gap-1.5">
            <QuotaBar info={quota} now={now} class="h-1 min-w-0 flex-1" />
            <QuotaPill info={quota} now={now} t={t} locale={locale} />
          </div>
        </div>
      )}
      {!quota && session && !editing && (
        <div class="session-detail flex flex-col gap-1.5 pb-1.5">
          <span class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-quota-est">
            <SessionAt session={session} now={now} t={t} locale={locale} />
            <span class="session-left whitespace-nowrap tabular-nums">
              · {t('quota.left', { left: formatRemaining(session.resetsAt - now) })}
            </span>
          </span>
          <SessionBar session={session} now={now} class="h-1" />
        </div>
      )}
    </div>
  );
}
