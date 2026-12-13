import { useEffect, useRef } from 'preact/hooks';
import { translator } from '../../shared/i18n';
import { displayOrder } from '../../shared/provider-view';
import { accountShortcutLabel, formatAccelerator } from '../../shared/shortcuts';
import type { SwitcherPanel } from '../../shared/switcher';
import type { PublicState } from '../../shared/types';
import { I18nProvider, useT } from '../i18n';
import { useAppearance } from '../use-appearance';
import { api, useMultiState } from '../use-multi';
import { useNow } from '../use-now';
import { useSelectedInView, useSwitcherKeys, useSwitcherPanel } from '../use-switcher';
import { providerLabel, SwitcherTile } from './SwitcherTile';

const isMac = api.platform === 'darwin';

/** How far the mouse must travel before it selects: a panel that appears under a resting pointer
 * must not take the selection away from the keyboard. */
const MOUSE_SLOP = 4;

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
  // The order of the sidebar, which the shortcut numbers follow.
  const ordered = displayOrder(state.accounts, state.providers, state.accountView);

  useSwitcherKeys(list, panel.ids);
  useSelectedInView(list, panel.selectedId);
  // In the grid, the cell that would be gone to is framed, and the rest of the window dimmed.
  const cell =
    state.layout === 'grid' ? state.rects.find((r) => r.id === panel.selectedId) : undefined;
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
            {selected ? providerLabel(state, selected.provider) : ''}
          </span>
        </div>
        <ul
          ref={list}
          aria-label={t('switcher.title')}
          class="m-0 flex min-h-0 max-w-[calc(6*148px+5*12px+8px)] list-none flex-wrap justify-center gap-3 overflow-y-auto p-1"
        >
          {panel.ids.map((id) => {
            const account = state.accounts.find((a) => a.id === id);
            if (!account) return null;
            return (
              <li key={id}>
                <SwitcherTile
                  state={state}
                  account={account}
                  selected={id === panel.selectedId}
                  shortcut={accountShortcutLabel(
                    ordered.findIndex((a) => a.id === id),
                    isMac
                  )}
                  now={now}
                  onMove={(e) => select(id, e)}
                  onChoose={() => void api.commitSwitcher(id)}
                />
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
