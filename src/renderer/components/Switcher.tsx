import { useEffect, useRef, useState } from 'preact/hooks';
import { translator } from '../../shared/i18n';
import { accountShortcutLabel, formatAccelerator } from '../../shared/shortcuts';
import { rowNeighbor, type SwitcherPanel } from '../../shared/switcher';
import type { PublicState } from '../../shared/types';
import { I18nProvider, useT } from '../i18n';
import { useAppearance } from '../use-appearance';
import { api, useMultiState } from '../use-multi';
import { useNow } from '../use-now';
import { ProviderLogo } from './ProviderLogo';
import { QuotaPill } from './Quota';

const isMac = api.platform === 'darwin';

/** How far the mouse must travel before it selects: a panel that appears under a resting pointer
 * must not take the selection away from the keyboard. */
const MOUSE_SLOP = 4;

/** What the interface asks of the main process: the panel is open while `panel` is not null. */
function useSwitcherPanel(): SwitcherPanel | null {
  const [panel, setPanel] = useState<SwitcherPanel | null>(null);
  useEffect(() => {
    const off = api.onSwitcherPanel(setPanel);
    void api.getSwitcherPanel().then(setPanel);
    return off;
  }, []);
  return panel;
}

/** The page of the account switcher: a transparent window-sized layer with the panel in its middle. */
export function Switcher() {
  const state = useMultiState();
  const panel = useSwitcherPanel();
  useAppearance(state);
  useEffect(() => {
    // The page lies over the service pages: nothing of its own may show but the panel.
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
  }, []);
  if (!state || !panel) return null;
  return (
    <I18nProvider value={translator(state.locale)}>
      <Panel state={state} panel={panel} />
    </I18nProvider>
  );
}

function Panel({ state, panel }: { state: PublicState; panel: SwitcherPanel }) {
  const t = useT();
  const now = useNow(30_000);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = state.accounts.find((a) => a.id === panel.selectedId);

  // The keys of the switch are heard by the main process (which moves with Tab, Left and Right);
  // here the page must only not do what a page does with them: move its focus, press a button.
  // Up and Down go to the tile in the row above or below, which only this page can tell.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        ['Tab', ' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      ) {
        e.preventDefault();
      }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      const tiles = [...(list.current?.querySelectorAll('button') ?? [])];
      const at = tiles.findIndex((t) => t.getAttribute('aria-current') === 'true');
      const rects = tiles.map((t) => t.getBoundingClientRect());
      const to = rowNeighbor(rects, at, e.key === 'ArrowDown' ? 1 : -1);
      const id = to === null ? undefined : panel.ids[to];
      if (id) void api.selectSwitcherAccount(id);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [panel.ids]);
  // A long list scrolls: the selected account stays in view.
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [panel.selectedId]);
  // In the grid, the cell that would be gone to is framed, and the rest of the window dimmed.
  const cell =
    state.layout === 'grid' ? state.rects.find((r) => r.id === panel.selectedId) : undefined;
  const providerLabel = (id: string) => state.providers.find((p) => p.id === id)?.label ?? id;
  const select = (id: string, e: MouseEvent) => {
    const from = origin.current ?? { x: e.clientX, y: e.clientY };
    origin.current = from;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > MOUSE_SLOP) {
      void api.selectSwitcherAccount(id);
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the backdrop only dismisses the panel; the keys (Escape…) are handled by the main process
    <div
      role="presentation"
      class={`fixed inset-0 grid place-items-center overflow-hidden ${cell ? '' : 'bg-black/45'}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) void api.cancelSwitcher();
      }}
    >
      {cell && selected && (
        <div
          data-testid="switcher-cell"
          class="pointer-events-none absolute rounded-[3px] border-2"
          style={{
            left: `${cell.x}px`,
            top: `${cell.y}px`,
            width: `${cell.width}px`,
            height: `${cell.height}px`,
            borderColor: selected.color,
            boxShadow: `0 0 0 9999px rgb(0 0 0 / 0.45), 0 0 22px 2px ${selected.color}`,
          }}
        />
      )}
      <div
        role="dialog"
        aria-label={t('switcher.title')}
        class="relative flex max-h-[calc(100vh-48px)] max-w-[calc(100vw-48px)] flex-col items-center gap-3 rounded-2xl border border-line bg-panel px-5 pt-4 pb-3 text-ink shadow-2xl"
      >
        <div role="status" class="max-w-full flex-none truncate text-[14px] font-semibold">
          {selected?.name}
          <span class="ml-2 text-[12px] font-normal text-muted">
            {selected ? providerLabel(selected.provider) : ''}
          </span>
        </div>
        <ul
          ref={list}
          aria-label={t('switcher.title')}
          class="m-0 flex min-h-0 max-w-[calc(6*148px+5*12px+8px)] list-none flex-wrap justify-center gap-3 overflow-y-auto p-1"
        >
          {panel.ids.map((id) => {
            const acc = state.accounts.find((a) => a.id === id);
            if (!acc) return null;
            const isSelected = id === panel.selectedId;
            const quota = state.quotas[id];
            const key = accountShortcutLabel(
              state.accounts.findIndex((a) => a.id === id),
              isMac
            );
            return (
              <li key={id}>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-current={isSelected}
                  class="tile block w-[148px] cursor-pointer rounded-xl border-2 bg-transparent p-2 text-left transition-colors"
                  style={{
                    borderColor: isSelected ? acc.color : 'transparent',
                    background: isSelected ? 'var(--color-hover)' : 'transparent',
                  }}
                  onMouseMove={(e) => select(id, e)}
                  onClick={() => void api.commitSwitcher(id)}
                >
                  <Skeleton color={acc.color} />
                  <div class="mt-2 flex items-center gap-1.5">
                    <ProviderLogo
                      label={providerLabel(acc.provider)}
                      icon={state.providers.find((p) => p.id === acc.provider)?.icon}
                      class="size-4 text-[9px]"
                    />
                    <span class="name min-w-0 flex-1 truncate text-[12px] font-medium">
                      {acc.name}
                    </span>
                    {key && <span class="flex-none text-[11px] text-muted">{key}</span>}
                  </div>
                  <div class="mt-1 flex min-h-[18px] flex-wrap gap-1">
                    {id === state.activeId && <Pill>{t('switcher.current')}</Pill>}
                    {quota && <QuotaPill info={quota} now={now} t={t} locale={state.locale} />}
                    {state.unread.includes(id) && <Pill>{t('switcher.unread')}</Pill>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <div class="flex-none text-[11px] text-muted">
          {t('switcher.hint', { shortcut: formatAccelerator(state.switcherShortcut, isMac) })}
        </div>
      </div>
    </div>
  );
}

function Pill({ children }: { children: string }) {
  return (
    <span class="flex-none whitespace-nowrap rounded-full bg-active px-1.5 py-px text-[11px] font-medium text-muted">
      {children}
    </span>
  );
}

/** A stand-in for the page of the account: a header bar and a few lines, in the account's color. */
function Skeleton({ color }: { color: string }) {
  return (
    <div
      aria-hidden="true"
      class="flex h-[88px] flex-col gap-1.5 overflow-hidden rounded-lg border border-line bg-bg p-2"
    >
      <div class="h-1.5 w-1/2 rounded-full" style={{ background: color }} />
      <div class="h-1.5 w-full rounded-full bg-ink/10" />
      <div class="h-1.5 w-4/5 rounded-full bg-ink/10" />
      <div class="mt-auto h-3 w-full rounded-md bg-ink/10" />
    </div>
  );
}
