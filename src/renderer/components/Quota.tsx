import type { Translate } from '../../shared/i18n';
import {
  formatRemaining,
  formatTime,
  type QuotaInfo,
  type QuotaSession,
  type QuotaTone,
  quotaTone,
  remainingRatio,
} from '../../shared/quota';
import { ClockIcon } from './icons';

// One color family per tone (see --color-quota-* in styles.css). Full class names, so that
// Tailwind can see them.
const TONE: Record<
  QuotaTone,
  { text: string; pill: string; bar: string; tint: string; rail: string }
> = {
  warning: {
    text: 'text-quota-warn',
    pill: 'bg-quota-warn/18 text-quota-warn',
    bar: 'bg-quota-warn',
    tint: 'bg-quota-warn/10',
    rail: 'text-[color:color-mix(in_srgb,var(--color-quota-warn)_80%,var(--color-ink))]',
  },
  full: {
    text: 'text-quota-full',
    pill: 'bg-quota-full/18 text-quota-full',
    bar: 'bg-quota-full',
    tint: 'bg-quota-full/10',
    rail: 'text-[color:color-mix(in_srgb,var(--color-quota-full)_80%,var(--color-ink))]',
  },
  ok: {
    text: 'text-quota-ok',
    pill: 'bg-quota-ok/18 text-quota-ok',
    bar: 'bg-quota-ok',
    tint: 'bg-quota-ok/10',
    rail: 'text-[color:color-mix(in_srgb,var(--color-quota-ok)_80%,var(--color-ink))]',
  },
};

export const toneClasses = (info: QuotaInfo, now: number) => TONE[quotaTone(info, now)];

/** Hover text: what happened, how long is left, when it resets. */
export function quotaTooltip(
  t: Translate,
  locale: string,
  name: string,
  info: QuotaInfo,
  now: number
): string {
  const head = t(info.level === 'reached' ? 'quota.tooltipFull' : 'quota.tooltipWarning', { name });
  const detail = t('quota.tooltipDetail', {
    left: formatRemaining(info.resetsAt - now),
    time: formatTime(info.resetsAt, locale),
  });
  return `${head}\n${detail}`;
}

/** "Full" / "90%+" pill, with the reset time in column headers. */
export function QuotaPill({
  info,
  now,
  t,
  locale,
  withTime = false,
}: {
  info: QuotaInfo;
  now: number;
  t: Translate;
  locale: string;
  withTime?: boolean;
}) {
  const label = t(info.level === 'reached' ? 'quota.pillFull' : 'quota.pillWarning');
  const time = withTime ? ` · ${t('quota.back', { time: formatTime(info.resetsAt, locale) })}` : '';
  return (
    <span
      class={`quota-pill flex-none whitespace-nowrap rounded-full px-1.5 py-px text-[11px] font-medium ${toneClasses(info, now).pill}`}
    >
      {label}
      {time}
    </span>
  );
}

/**
 * The time of day without "AM" / "PM" ("2:24"), which would not fit under an icon: the limit is
 * at most a few hours away, and the hover text has the full time.
 */
const shortTime = (ms: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' })
    .formatToParts(ms)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();

/**
 * What the icon rail writes under an account's icon, where there is room for a few characters:
 * the time the limit comes back once it is reached, "90%+" before that, and the minutes left when
 * it is about to come back. The ink is mixed in so that it stays readable on the active tint.
 */
export function QuotaRailLabel({
  info,
  now,
  t,
  locale,
}: {
  info: QuotaInfo;
  now: number;
  t: Translate;
  locale: string;
}) {
  const tone = quotaTone(info, now);
  const text =
    tone === 'ok'
      ? formatRemaining(info.resetsAt - now)
      : tone === 'warning'
        ? t('quota.pillWarning')
        : shortTime(info.resetsAt, locale);
  return (
    <span
      aria-hidden="true"
      class={`quota-rail whitespace-nowrap text-[10px] font-semibold leading-3 tabular-nums ${TONE[tone].rail}`}
    >
      {text}
    </span>
  );
}

/** Hourglass bar: full when the window opens, empty at the reset. */
export function QuotaBar({
  info,
  now,
  class: className = '',
}: {
  info: QuotaInfo;
  now: number;
  class?: string;
}) {
  const percent = Math.round(remainingRatio(info, now) * 100);
  return (
    <div
      class={`quota-bar overflow-hidden rounded-full bg-ink/10 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div
        class={`h-full rounded-full transition-[width] duration-1000 ease-linear ${toneClasses(info, now).bar}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

// A usage window whose end is deduced (the first message after a reset), not read from the page.
// It is shown the way an exact one is, but in gray and hatched: it reads as an estimate.

/** Hover text: when the window opened, how long is left, when it resets (about). */
export function sessionTooltip(
  t: Translate,
  locale: string,
  name: string,
  session: QuotaSession,
  now: number
): string {
  const head = t('quota.sessionTooltip', { name, start: formatTime(session.startedAt, locale) });
  const detail = t('quota.sessionTooltipDetail', {
    left: formatRemaining(session.resetsAt - now),
    time: formatTime(session.resetsAt, locale),
  });
  return `${head}\n${detail}`;
}

/** "resets ≈ 00:12" with a clock, and the time left when `withLeft` is set. */
export function SessionAt({
  session,
  now,
  t,
  locale,
  withLeft = false,
}: {
  session: QuotaSession;
  now: number;
  t: Translate;
  locale: string;
  withLeft?: boolean;
}) {
  const at = t('quota.sessionAt', { time: formatTime(session.resetsAt, locale) });
  return (
    <span class="session-at inline-flex items-center gap-[5px] whitespace-nowrap tabular-nums">
      <ClockIcon />
      {at}
      {withLeft && ` · ${t('quota.left', { left: formatRemaining(session.resetsAt - now) })}`}
    </span>
  );
}

/** Hourglass bar of a deduced window: hatched, full when it opens, empty at the reset. */
export function SessionBar({
  session,
  now,
  class: className = '',
}: {
  session: QuotaSession;
  now: number;
  class?: string;
}) {
  const percent = Math.round(remainingRatio(session, now) * 100);
  return (
    <div
      class={`session-bar overflow-hidden rounded-full bg-ink/10 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div
        class="quota-hatch h-full rounded-full transition-[width] duration-1000 ease-linear"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
