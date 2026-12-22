import { Fragment } from 'preact';
import { focusRing } from '../../shared/focus-ring';
import { FOCUS_FRAME } from '../../shared/grid';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { useNow } from '../use-now';
import { useRecentChange } from '../use-recent-change';
import { IconButton } from './IconButton';
import {
  CloseIcon,
  GripIcon,
  RelaunchIcon,
  ReloadIcon,
  ResumeIcon,
  ScheduleIcon,
  SidebarIcon,
} from './icons';
import {
  QuotaBar,
  QuotaPill,
  quotaTooltip,
  SessionAt,
  SessionBar,
  sessionTooltip,
  toneClasses,
} from './Quota';
import { ResumeMark, ResumeStrip } from './ResumeStrip';
import { ScheduledMark } from './ScheduledBadge';

interface Props {
  state: PublicState;
  isMac: boolean;
  providerLabel: (id: string) => string;
  shortcutOf: (id: string) => string | null;
  /** A press on the grip of a header: the start of a drag. */
  onDragStart: (id: string, event: PointerEvent) => void;
  /** The button that schedules a message for an account. */
  onSchedule: (id: string) => void;
}

/** How long the frame keeps its transition after the focus changed: a little more than the
 * duration set in styles.css, so a render that comes in the middle of it does not cut it short. */
const FOCUS_SWITCH_MS = 250;

/** Below this width (px) a header keeps the icon of the relaunch and drops its word. */
const NARROW_CELL = 360;

/** A header above each cell; the service views are placed by the main process. */
export function CellHeaders({
  state,
  isMac,
  providerLabel,
  shortcutOf,
  onDragStart,
  onSchedule,
}: Props) {
  const t = useT();
  const now = useNow(
    30_000,
    Object.keys(state.quotas).length > 0 || Object.keys(state.sessions).length > 0
  );
  const grid = state.layout === 'grid';
  // Services whose accounts can send a message by themselves.
  const canSchedule = new Set(state.providers.filter((p) => p.autoSend).map((p) => p.id));
  // With a single cell there is nothing to rearrange and the last one cannot be removed.
  const editable = grid && state.rects.length > 1;
  // The frame around the focused cell: with a single cell there is no other to tell it from.
  const focused = editable ? state.rects.find((r) => r.id === state.activeId) : undefined;
  const frameColor = focused ? state.accounts.find((a) => a.id === focused.id)?.color : undefined;
  const ring = frameColor ? focusRing(frameColor) : undefined;
  const switching = useRecentChange(state.activeId, FOCUS_SWITCH_MS);
  return (
    <div class="pointer-events-none absolute inset-0">
      {focused && ring && (
        // One element for the whole grid: when the focus moves, it slides to the next cell.
        // It is drawn just outside the cell (an outline), in the margin the grid keeps free.
        <div
          class="focus-frame absolute"
          data-switching={switching}
          style={{
            left: `${focused.x}px`,
            top: `${focused.y}px`,
            width: `${focused.width}px`,
            height: `${focused.height}px`,
            outlineWidth: `${FOCUS_FRAME}px`,
            '--ring-light': ring.light,
            '--ring-dark': ring.dark,
          }}
        />
      )}
      {state.rects.map((r) => {
        const acc = state.accounts.find((a) => a.id === r.id);
        if (!acc) return null;
        const current = grid && acc.id === state.activeId;
        const quota = state.quotas[acc.id];
        // The exact time from the page wins over the deduced one.
        const session = quota ? undefined : state.sessions[acc.id];
        // On macOS the top row of headers is the title bar: it moves the window, so only the grip
        // starts a drag there. Everywhere else the whole header does. In grid mode the top row
        // starts below the margin kept for the frame, hence `<=`.
        const titleBar = isMac && r.y <= FOCUS_FRAME;
        const windowDrag = titleBar ? '[-webkit-app-region:drag]' : '';
        const headerDrag = editable && !titleBar;
        // With the sidebar hidden the top left cell starts at the window's edge: it holds the
        // button that brings the sidebar back, and on macOS it leaves room for the window buttons.
        const corner = state.sidebarMode === 'hidden' && r.x <= FOCUS_FRAME && r.y <= FOCUS_FRAME;
        const windowButtons = corner && isMac && !state.fullscreen;
        return (
          <Fragment key={r.id}>
            <div
              class={`cell-head pointer-events-auto absolute flex items-center gap-2 border-b border-line pr-2 pl-3 ${windowDrag} ${current ? 'active' : ''} ${headerDrag ? 'cursor-grab' : ''}`}
              onPointerDown={(e) => {
                if (headerDrag && !(e.target as Element).closest('button')) onDragStart(acc.id, e);
              }}
              title={
                quota
                  ? quotaTooltip(t, state.locale, acc.name, quota, now)
                  : session
                    ? sessionTooltip(t, state.locale, acc.name, session, now)
                    : undefined
              }
              style={{
                left: `${r.x}px`,
                top: `${r.y}px`,
                width: `${r.width}px`,
                height: `${r.headerH - r.stripH}px`,
                '--account': acc.color,
                paddingLeft: windowButtons ? '84px' : undefined,
              }}
            >
              {/* The wash of the usage tone goes under the tint of the focused cell: the two would
                muddy each other, and the pill and the bar already carry the tone. */}
              {quota && !current && (
                <span
                  class={`quota-wash pointer-events-none absolute inset-0 ${toneClasses(quota, now).tint}`}
                />
              )}
              {corner && (
                <button
                  type="button"
                  title={t('sidebar.toFull')}
                  aria-label={t('sidebar.toFull')}
                  class="sidebar-mode grid size-[22px] flex-none cursor-pointer place-items-center rounded-[5px] border-0 bg-transparent p-0 text-[color:var(--icon-ink)] [-webkit-app-region:no-drag] hover:bg-active hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() => void api.cycleSidebarMode()}
                >
                  <SidebarIcon />
                </button>
              )}
              {editable && (
                <button
                  type="button"
                  title={t('cell.move')}
                  aria-label={t('cell.move')}
                  class="grip -ml-1.5 grid size-[22px] flex-none cursor-grab place-items-center rounded-[5px] border-0 bg-transparent p-0 text-[color:var(--icon-ink)] [-webkit-app-region:no-drag] hover:bg-active hover:text-ink"
                  onPointerDown={(e) => onDragStart(acc.id, e)}
                >
                  <GripIcon />
                </button>
              )}
              <span
                class="dot size-[11px] flex-none rounded-full"
                style={{ backgroundColor: acc.color }}
              />
              <span class={`name min-w-0 flex-1 truncate ${current ? 'font-bold' : 'font-medium'}`}>
                {acc.name}
              </span>
              <ScheduledMark accountId={acc.id} scheduled={acc.id in state.scheduled} withText />
              {state.resumes[acc.id] === 'armed' && (
                <ResumeMark
                  accountId={acc.id}
                  withText={!(acc.id in state.scheduled) && r.width >= NARROW_CELL}
                />
              )}
              {/* Turned off (refused, or cancelled): it can be turned on again until the limit is lifted. */}
              {state.resumes[acc.id] === 'paused' && (
                <IconButton
                  label={t('resume.turnOn')}
                  glyph={<ResumeIcon />}
                  pressed={false}
                  testId="resume-toggle"
                  onClick={() => void api.acceptResume(acc.id, false)}
                />
              )}
              {state.unread.includes(acc.id) && (
                <span
                  role="img"
                  aria-label={t('account.unread')}
                  title={t('account.unread')}
                  class="unread-dot size-[7px] flex-none rounded-full bg-accent"
                />
              )}
              {quota && !shortcutOf(acc.id) ? (
                <QuotaPill info={quota} now={now} t={t} locale={state.locale} withTime />
              ) : session && !shortcutOf(acc.id) ? (
                <span class="flex-none text-[11px] text-quota-est">
                  <SessionAt session={session} now={now} t={t} locale={state.locale} withLeft />
                </span>
              ) : shortcutOf(acc.id) ? (
                <kbd class="shortcut flex-none rounded-full border border-line bg-panel px-2 font-sans text-[11px] font-medium text-[color:var(--icon-ink)]">
                  {shortcutOf(acc.id)}
                </kbd>
              ) : (
                <span class="tag flex-none text-[11px] text-[color:var(--icon-ink)]">
                  {providerLabel(acc.provider)}
                </span>
              )}
              {canSchedule.has(acc.provider) &&
                (acc.autoGreeting ? (
                  <button
                    type="button"
                    title={t('relaunch.turnOff')}
                    aria-label={t('relaunch.turnOff')}
                    aria-pressed="true"
                    data-testid="relaunch-toggle"
                    class="relaunch flex h-5 flex-none cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-accent/50 bg-transparent px-1.5 text-[11px] font-medium text-accent-ink [-webkit-app-region:no-drag] hover:bg-accent/10 focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={(e) => {
                      e.stopPropagation();
                      void api.setAutoGreeting(acc.id, false);
                    }}
                  >
                    <RelaunchIcon size={13} />
                    {/* With a scheduled message too, or in a narrow cell, the icon alone is enough. */}
                    {!(acc.id in state.scheduled) && r.width >= NARROW_CELL && (
                      <span aria-hidden="true">{t('relaunch.label')}</span>
                    )}
                  </button>
                ) : (
                  <IconButton
                    label={t('relaunch.turnOn')}
                    glyph={<RelaunchIcon />}
                    pressed={false}
                    testId="relaunch-toggle"
                    onClick={() => void api.setAutoGreeting(acc.id, true)}
                  />
                ))}
              {canSchedule.has(acc.provider) && !(acc.id in state.scheduled) && (
                <IconButton
                  label={t('scheduled.open')}
                  glyph={<ScheduleIcon />}
                  onClick={() => onSchedule(acc.id)}
                />
              )}
              <IconButton
                label={t('cell.reload')}
                glyph={<ReloadIcon />}
                onClick={() => void api.reloadAccount(acc.id)}
              />
              {editable && (
                <IconButton
                  label={t('cell.remove')}
                  glyph={<CloseIcon />}
                  onClick={() => void api.removeFromGrid(acc.id)}
                />
              )}
              {session && (
                <SessionBar
                  session={session}
                  now={now}
                  class="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] rounded-none"
                />
              )}
              {quota && (
                <QuotaBar
                  info={quota}
                  now={now}
                  class="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] rounded-none"
                />
              )}
            </div>
            {r.stripH > 0 && (
              <ResumeStrip rect={r} accountId={acc.id} scheduled={acc.id in state.scheduled} />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
