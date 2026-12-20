import { useEffect, useRef, useState } from 'preact/hooks';
import { formatTime } from '../../shared/quota';
import { MAX_SCHEDULED_LENGTH, type PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { Backdrop } from './Backdrop';

/**
 * The dialog that schedules a message for an account: written now, sent once when its usage
 * window ends. It does not close on a click outside, so that a message being written is not lost.
 */
export function ScheduleDialog({
  state,
  accountId,
  onClose,
}: {
  state: PublicState;
  accountId: string;
  onClose: () => void;
}) {
  const t = useT();
  const account = state.accounts.find((a) => a.id === accountId);
  const existing = state.scheduled[accountId];
  const [text, setText] = useState(existing?.text ?? '');
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  // The service pages are native views above this interface: they step aside while it is open
  // (the same way as for the settings, see Settings.tsx).
  useEffect(() => hideServiceViews(), []);
  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>(
        'textarea, button:not([disabled])'
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // A window that is closed has nothing to wait for: the message goes at the end of the next one.
  const endsAt = state.quotas[accountId]?.resetsAt ?? state.sessions[accountId]?.resetsAt;
  const clean = text.trim();
  const save = async () => {
    if (!clean) return;
    if (await api.setScheduledMessage(accountId, clean)) onClose();
    else setFailed(true);
  };
  const remove = async () => {
    await api.setScheduledMessage(accountId, null);
    onClose();
  };

  if (!account) return null;
  // The colors are not shared: two utilities for the same property (a transparent background, then
  // the accent one) are not ordered by the class attribute but by the stylesheet, so the second
  // would not always win.
  const shape =
    'h-8 cursor-pointer rounded-[7px] border px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-accent';
  const button = `${shape} border-line bg-transparent text-ink hover:bg-hover focus-visible:-outline-offset-2`;
  // Its ring goes outside, with a gap: drawn inside, it would be accent on accent.
  const primary = `${shape} border-accent bg-accent font-medium text-white hover:opacity-90 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-40`;
  return (
    <Backdrop
      rects={state.rects}
      testId="schedule-backdrop"
      class="flex items-center justify-center p-6"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-heading"
        class="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-2xl"
      >
        <div class="flex items-center gap-2 border-b border-line px-5 py-4">
          <span
            aria-hidden="true"
            class="size-2.5 flex-none rounded-full"
            style={{ backgroundColor: account.color }}
          />
          <h2 id="schedule-heading" class="min-w-0 truncate text-[15px] font-semibold text-ink">
            {t('scheduled.title', { name: account.name })}
          </h2>
        </div>
        <div class="flex flex-col gap-3 overflow-y-auto p-5">
          <label class="flex flex-col gap-1">
            <span class="px-0.5 text-[11px] text-muted">{t('scheduled.label')}</span>
            <textarea
              ref={field}
              rows={5}
              maxLength={MAX_SCHEDULED_LENGTH}
              value={text}
              placeholder={t('scheduled.placeholder')}
              class="w-full resize-y rounded-[7px] border border-line bg-panel p-2 text-[13px] text-ink focus-visible:outline-2 focus-visible:outline-accent"
              onInput={(e) => {
                setText((e.target as HTMLTextAreaElement).value);
                setFailed(false);
              }}
            />
          </label>
          <p class="m-0 px-0.5 text-[11px] text-muted">
            {existing
              ? t(existing.newChat ? 'scheduled.targetNewChat' : 'scheduled.targetChat')
              : t('scheduled.target')}
          </p>
          <p class="m-0 px-0.5 text-[11px] text-muted">
            {endsAt === undefined
              ? t('scheduled.whenNext')
              : t('scheduled.whenAt', { time: formatTime(endsAt, state.locale) })}
          </p>
          {failed && (
            <p role="alert" class="m-0 px-0.5 text-[11px] text-danger">
              {t('scheduled.failed')}
            </p>
          )}
        </div>
        <div class="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          {existing && (
            <button type="button" class={`${button} mr-auto`} onClick={() => void remove()}>
              {t('scheduled.remove')}
            </button>
          )}
          <button type="button" class={button} onClick={onClose}>
            {t('scheduled.cancel')}
          </button>
          <button type="button" disabled={!clean} class={primary} onClick={() => void save()}>
            {t('scheduled.save')}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}
