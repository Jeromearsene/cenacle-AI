import { useEffect, useRef } from 'preact/hooks';
import { formatTime } from '../../shared/quota';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { Backdrop } from './Backdrop';
import { CloseIcon, EditIcon, ResumeIcon } from './icons';
import { SendOrder } from './SendOrder';

/** Width of the menu, and the space kept between it and the edges of the window (px). */
const MENU_WIDTH = 288;
const MARGIN = 8;

/**
 * The menu of a scheduled message, opened from its mark: edit it, or cancel it. Like the dialogs,
 * it needs the service pages out of the way while it is open (they are native views above this
 * interface), so the page behind it is blank for as long as it stays open.
 */
export function ScheduledMenu({
  state,
  accountId,
  anchor,
  onClose,
  onEdit,
  onCancel,
}: {
  state: PublicState;
  accountId: string;
  /** The mark that opened it: the menu hangs under it, and gets the focus back when it closes. */
  anchor: HTMLElement;
  onClose: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const menu = useRef<HTMLDivElement>(null);
  const message = state.scheduled[accountId];

  useEffect(() => hideServiceViews(), []);
  useEffect(() => {
    menu.current?.querySelector<HTMLElement>('[role=menuitem],[role=menuitemcheckbox]')?.focus();
  }, []);
  // Gone with its message (it was sent, or removed from elsewhere): nothing left to show.
  useEffect(() => {
    if (!message) onClose();
  }, [message, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        // Tab leaves the menu, as in a native one; the focus goes back where it was.
        e.preventDefault();
        onClose();
        if (anchor.isConnected) anchor.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [
        ...(menu.current?.querySelectorAll<HTMLElement>(
          '[role=menuitem],[role=menuitemcheckbox]'
        ) ?? []),
      ];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [anchor, onClose]);

  if (!message) return null;
  const endsAt = state.quotas[accountId]?.resetsAt ?? state.sessions[accountId]?.resetsAt;
  const box = anchor.getBoundingClientRect();
  const left = Math.max(
    MARGIN,
    Math.min(box.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - MARGIN)
  );
  // A resume that is on, or that was turned off and can be turned on again: a switch here, as the
  // header only shows one "once" mark (the scheduled message goes out first).
  const resume = state.resumes[accountId];
  const resumeOn = resume === 'armed';
  const item =
    'flex h-[34px] w-full cursor-pointer items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-[13px] text-ink hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';
  return (
    <Backdrop
      rects={state.rects}
      testId="scheduled-menu-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={menu}
        role="menu"
        aria-label={t('scheduled.edit')}
        class="absolute rounded-[10px] border border-line bg-bg p-1.5 shadow-2xl"
        style={{ top: `${box.bottom + 6}px`, left: `${left}px`, width: `${MENU_WIDTH}px` }}
      >
        <div class="mb-1.5 border-line border-b px-2.5 pt-2 pb-2.5">
          <p class="m-0 mb-1 text-[11px] text-muted">
            {endsAt === undefined
              ? t('scheduled.menuNext')
              : t('scheduled.menuAt', { time: formatTime(endsAt, state.locale) })}
          </p>
          <p
            data-testid="scheduled-menu-text"
            class="m-0 line-clamp-2 break-words text-[13px] text-ink leading-snug"
          >
            {message.text}
          </p>
          <p class="m-0 mt-1.5 text-[11px] text-muted leading-snug">
            {t(message.newChat ? 'scheduled.targetNewChat' : 'scheduled.targetChat')}
          </p>
        </div>
        <div class="mb-1.5 border-line border-b pb-1.5">
          <SendOrder state={state} accountId={accountId} />
        </div>
        {(resumeOn || resume === 'paused') && (
          <div class="mb-1.5 border-line border-b pb-1.5">
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={resumeOn}
              data-testid="scheduled-menu-resume"
              class={`${item} h-auto py-1.5`}
              onClick={() =>
                void (resumeOn ? api.dismissResume(accountId) : api.acceptResume(accountId, false))
              }
            >
              <span class="flex w-4 justify-center text-muted">
                <ResumeIcon />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block">{t('resume.badge')}</span>
                <span class="block text-[11px] text-muted">{t('resume.menuText')}</span>
              </span>
              <span
                aria-hidden="true"
                class={`relative h-4 w-7 flex-none rounded-full ${resumeOn ? 'bg-accent' : 'bg-line'}`}
              >
                <span
                  class={`absolute top-0.5 size-3 rounded-full bg-white transition-[left] ${resumeOn ? 'left-[14px]' : 'left-0.5'}`}
                />
              </span>
            </button>
          </div>
        )}
        <button type="button" role="menuitem" class={item} onClick={onEdit}>
          <span class="flex w-4 justify-center text-muted">
            <EditIcon />
          </span>
          {t('scheduled.modify')}
        </button>
        <button type="button" role="menuitem" class={`${item} text-danger`} onClick={onCancel}>
          <span class="flex w-4 justify-center">
            <CloseIcon />
          </span>
          {t('scheduled.cancelSchedule')}
        </button>
      </div>
    </Backdrop>
  );
}
