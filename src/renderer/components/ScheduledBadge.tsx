import { useT } from '../i18n';

/** Tells that a message waits for the end of the usage window of an account. */
export function ScheduledBadge({ withText = false }: { withText?: boolean }) {
  const t = useT();
  return (
    <span
      role="img"
      aria-label={t('scheduled.badge')}
      title={t('scheduled.badgeTitle')}
      data-testid="scheduled-badge"
      class="flex-none whitespace-nowrap rounded-full bg-accent/10 px-1.5 text-[11px] font-medium text-accent"
    >
      <span aria-hidden="true">◷</span>
      {withText && <span aria-hidden="true"> {t('scheduled.badge')}</span>}
    </span>
  );
}
