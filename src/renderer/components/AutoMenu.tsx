import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatTime } from '../../shared/quota';
import { relaunchStatus, SEND_ORDER, type SendKind } from '../../shared/relaunch-status';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { Backdrop } from './Backdrop';
import { CloseIcon, EditIcon, RelaunchIcon, ResumeIcon, ScheduleIcon } from './icons';

/** Width of the menu, and the space kept between it and the edges of the window (px). */
const MENU_WIDTH = 288;
const MARGIN = 8;
const GAP = 6;

const ITEMS = '[role=menuitem],[role=menuitemcheckbox]';
const ICONS = { scheduled: ScheduleIcon, resume: ResumeIcon, greeting: RelaunchIcon };

const clickable =
  'w-full cursor-pointer border-0 text-left hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';
const tool =
  'grid size-[24px] flex-none cursor-pointer place-items-center rounded-[5px] border-0 bg-transparent p-0 text-muted hover:bg-active hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`relative h-4 w-7 flex-none rounded-full ${on ? 'bg-accent' : 'bg-line'}`}
    >
      <span
        class={`absolute top-0.5 size-3 rounded-full bg-white transition-[left] ${on ? 'left-[14px]' : 'left-0.5'}`}
      />
    </span>
  );
}

/**
 * The menu of what an account sends by itself when its usage window ends: the scheduled message,
 * the resume and the automatic greeting, in the order they go out. Only the first one that is on is
 * sent, and it is the one marked. Like the dialogs, the menu needs the service pages out of the way
 * while it is open (they are native views above this interface).
 */
export function AutoMenu({
  state,
  accountId,
  anchor,
  onClose,
  onEdit,
  onCancel,
}: {
  state: PublicState;
  accountId: string;
  /** The button that opened it: the menu hangs from it, and gets the focus back when it closes. */
  anchor: HTMLElement;
  onClose: () => void;
  /** Opens the dialog of the scheduled message, to write it or to change it. */
  onEdit: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const menu = useRef<HTMLDivElement>(null);
  // Where the button was when it was pressed: it may change width while the menu is open.
  const [box] = useState(() => anchor.getBoundingClientRect());
  const [top, setTop] = useState(box.bottom + GAP);
  const account = state.accounts.find((a) => a.id === accountId);
  const message = state.scheduled[accountId];
  const resume = state.resumes[accountId];
  const status = relaunchStatus(state, accountId);

  useEffect(() => hideServiceViews(), []);
  useEffect(() => {
    menu.current?.querySelector<HTMLElement>(ITEMS)?.focus();
  }, []);
  // Too low to hang under its button (the last accounts of the list): it goes above it.
  useLayoutEffect(() => {
    const height = menu.current?.offsetHeight ?? 0;
    const under = box.bottom + GAP;
    setTop(
      under + height <= window.innerHeight - MARGIN
        ? under
        : Math.max(MARGIN, box.top - GAP - height)
    );
  }, [box]);
  useEffect(() => {
    if (!account) onClose();
  }, [account, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        // Tab leaves the menu, as in a native one; the focus goes back where it was.
        e.preventDefault();
        if (anchor.isConnected) anchor.focus();
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [anchor, onClose]);

  if (!account) return null;
  const present: Record<SendKind, boolean> = {
    scheduled: status.scheduled,
    resume: status.resume,
    greeting: status.on,
  };
  const left = Math.max(
    MARGIN,
    Math.min(box.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - MARGIN)
  );

  // One line of the menu: its rank, what it is, and its control at the end.
  const line = (kind: SendKind, detail: ComponentChildren, control?: ComponentChildren) => {
    const chosen = status.next === kind;
    const Icon = ICONS[kind];
    const idle = kind === 'resume' && !resume;
    return (
      <>
        <span
          aria-hidden="true"
          class="grid size-[18px] flex-none place-items-center rounded-full border border-line text-[10.5px] text-muted"
        >
          {SEND_ORDER.indexOf(kind) + 1}
        </span>
        <span class={`flex flex-none ${idle ? 'text-muted opacity-50' : 'text-accent-ink'}`}>
          <Icon size={14} />
        </span>
        <span class={`min-w-0 flex-1 ${idle ? 'opacity-60' : ''}`}>
          <span class={`block text-[13px] text-ink ${chosen ? 'font-semibold' : ''}`}>
            {t(`send.kind.${kind}`)}
          </span>
          {detail}
          <span class="sr-only">
            {chosen
              ? t('send.state.chosen')
              : present[kind]
                ? t('send.state.waiting')
                : t(kind === 'greeting' ? 'send.state.off' : 'send.state.none')}
          </span>
        </span>
        {control}
      </>
    );
  };
  const row = (kind: SendKind) => ({
    'data-testid': `send-order-${kind}`,
    'data-chosen': status.next === kind,
    class: `flex items-center gap-2.5 rounded-[7px] px-2 py-1.5 ${status.next === kind ? 'bg-accent/10' : 'bg-transparent'}`,
  });
  const small = 'block text-[11px] text-muted leading-snug';

  return (
    <Backdrop
      rects={state.rects}
      testId="auto-menu-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={menu}
        role="menu"
        aria-label={t('auto.menu')}
        class="absolute flex flex-col gap-px rounded-[10px] border border-line bg-bg p-1.5 shadow-2xl"
        style={{ top: `${top}px`, left: `${left}px`, width: `${MENU_WIDTH}px` }}
      >
        <p class="m-0 mb-1 border-line border-b px-2 pt-1 pb-2 text-[11px] text-muted">
          {status.endsAt === null
            ? t('auto.menuNext')
            : t('auto.menuAt', { time: formatTime(status.endsAt, state.locale) })}
        </p>
        {message ? (
          <div {...row('scheduled')}>
            {line(
              'scheduled',
              <>
                <span
                  data-testid="scheduled-menu-text"
                  class="line-clamp-2 break-words text-[12px] text-ink leading-snug"
                >
                  {message.text}
                </span>
                <span class={small}>
                  {t(message.newChat ? 'scheduled.targetNewChat' : 'scheduled.targetChat')}
                </span>
              </>,
              <span class="flex flex-none gap-0.5">
                <button
                  type="button"
                  role="menuitem"
                  aria-label={t('scheduled.modify')}
                  title={t('scheduled.modify')}
                  class={tool}
                  onClick={onEdit}
                >
                  <EditIcon />
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-label={t('scheduled.cancelSchedule')}
                  title={t('scheduled.cancelSchedule')}
                  class={tool}
                  onClick={onCancel}
                >
                  <CloseIcon />
                </button>
              </span>
            )}
          </div>
        ) : (
          <button
            type="button"
            role="menuitem"
            {...row('scheduled')}
            class={`${row('scheduled').class} ${clickable}`}
            onClick={onEdit}
          >
            {line(
              'scheduled',
              <span class={small}>{t('auto.scheduledNone')}</span>,
              <span class="flex-none rounded-full border border-line px-2 py-0.5 text-[11px] text-ink">
                {t('auto.write')}
              </span>
            )}
          </button>
        )}
        {resume ? (
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={resume === 'armed'}
            {...row('resume')}
            class={`${row('resume').class} ${clickable}`}
            onClick={() =>
              void (resume === 'armed'
                ? api.dismissResume(accountId)
                : api.acceptResume(accountId, false))
            }
          >
            {line(
              'resume',
              <span class={small}>{t('resume.menuText')}</span>,
              <Switch on={resume === 'armed'} />
            )}
          </button>
        ) : (
          <div {...row('resume')}>
            {line('resume', <span class={small}>{t('auto.resumeNone')}</span>)}
          </div>
        )}
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={status.on}
          {...row('greeting')}
          class={`${row('greeting').class} ${clickable}`}
          onClick={() => void api.setAutoGreeting(accountId, !status.on)}
        >
          {line(
            'greeting',
            <span class={small}>{t('auto.greetingWhen')}</span>,
            <Switch on={status.on} />
          )}
        </button>
        <p class="m-0 mt-1 border-line border-t px-2 pt-2 pb-1 text-[11px] text-muted">
          {t(status.next ? 'auto.onlyOne' : 'auto.nothing')}
        </p>
      </div>
    </Backdrop>
  );
}
