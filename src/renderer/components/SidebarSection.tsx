import type { ComponentChildren } from 'preact';
import { useT } from '../i18n';
import { CountPill } from './CountPill';
import { ChevronIcon } from './icons';

interface Props {
  label: string;
  count?: number;
  collapsed: boolean;
  onToggle: () => void;
  children: ComponentChildren;
}

/**
 * A labeled, collapsible group of sidebar rows (used for the "Spaces" list and, once there is at
 * least one, the "Pinned" list — see Sidebar.tsx): a header with a chevron that shows or hides
 * what follows it. Collapsed state lives only for the session, not saved: a simplification given
 * the size of the pinning feature this was built for, not a firm design choice either way.
 */
export function SidebarSection({ label, count, collapsed, onToggle, children }: Props) {
  const t = useT();
  const hint = t(collapsed ? 'sidebar.expandSection' : 'sidebar.collapseSection', { label });
  return (
    <div class="sidebar-section flex flex-col">
      <button
        type="button"
        aria-expanded={!collapsed}
        title={hint}
        aria-label={hint}
        class="section-head flex h-[26px] cursor-pointer items-center gap-2 rounded-[7px] border-0 bg-transparent px-2 text-left text-muted [-webkit-app-region:no-drag] hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        onClick={onToggle}
      >
        <span class="text-[12px] font-semibold">{label}</span>
        {count !== undefined && <CountPill>{count}</CountPill>}
        <span class="h-px flex-1 bg-line" aria-hidden="true" />
        <span
          aria-hidden="true"
          class={`flex-none transition-transform ${collapsed ? '' : 'rotate-90'}`}
        >
          <ChevronIcon />
        </span>
      </button>
      {!collapsed && <div class="flex flex-col gap-0.5">{children}</div>}
    </div>
  );
}
