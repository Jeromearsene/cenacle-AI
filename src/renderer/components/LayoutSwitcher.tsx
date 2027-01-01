import { useEffect, useRef, useState } from 'preact/hooks';
import { layoutStatus, MAX_LAYOUTS } from '../../shared/layouts';
import { displayOrder } from '../../shared/provider-view';
import { formatAccelerator } from '../../shared/shortcuts';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { ChevronIcon, EqualizeIcon } from './icons';
import { LayoutThumbnail } from './LayoutThumbnail';

const ENTRY_CLASS =
  'flex w-full cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 py-1.5 text-left text-[12px] text-ink hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent';

interface Props {
  state: PublicState;
  /** A button naming the layout in the full sidebar, an icon in the rail. */
  variant: 'bar' | 'icon';
  /** Opens the dialog that saves the grid on screen. */
  onSave: () => void;
  /** Opens the Layouts page of the settings. */
  onManage: () => void;
}

/**
 * The saved layouts at hand in the sidebar: which one is on screen, and the others one click away.
 * In the full sidebar the list stays inside it; from the rail it goes over the pages, which step
 * aside meanwhile.
 */
export function LayoutSwitcher({ state, variant, onSave, onManage }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  // The layout this window is too small for, once it was asked for.
  const [refused, setRefused] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const icon = variant === 'icon';

  useEffect(() => (open && icon ? hideServiceViews() : undefined), [open, icon]);
  // A click on a page does not reach this interface: it only takes the focus away from it.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('blur', close);
    return () => window.removeEventListener('blur', close);
  }, [open]);

  const grid = state.layout === 'grid' ? state.grid : null;
  // Nothing to offer: no layout to show, and no grid to save.
  if (!grid && state.layouts.length === 0) return null;

  const accounts = displayOrder(state.accounts, state.providers, state.accountView);
  const status = layoutStatus(state.layouts, state.currentLayout, grid);
  const name = status
    ? status.modified
      ? `${status.layout.name} · ${t('layouts.modified')}`
      : status.layout.name
    : null;
  const label = name ? t('layouts.button', { name }) : t('settings.layouts');

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const show = async (id: string) => {
    setRefused(false);
    if (await api.showLayout(id)) close();
    else setRefused(true);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches the focus and Esc of the buttons inside
    <div
      class={`relative ${icon ? 'mb-1' : 'mt-2'}`}
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        close();
      }}
    >
      {open && (
        <div
          data-testid="layout-menu"
          class={`absolute z-20 max-h-[60vh] overflow-y-auto rounded-[10px] border border-line bg-bg p-1 shadow-xl ${icon ? 'bottom-0 left-full ml-2 w-64' : 'inset-x-0 bottom-full mb-1'}`}
        >
          {status?.modified && (
            <button
              type="button"
              class={`${ENTRY_CLASS} mb-1 border-b border-line font-semibold`}
              onClick={() => {
                close();
                void api.updateLayout(status.layout.id);
              }}
            >
              {t('layouts.update', { name: status.layout.name })}
            </button>
          )}
          {state.layouts.map((layout) => {
            const current = status?.layout.id === layout.id;
            return (
              <button
                key={layout.id}
                type="button"
                aria-current={current && !status?.modified}
                class={ENTRY_CLASS}
                onClick={() => void show(layout.id)}
              >
                <span aria-hidden="true" class="w-3 flex-none">
                  {current && !status?.modified ? '✓' : ''}
                </span>
                <LayoutThumbnail
                  grid={layout.grid}
                  accounts={accounts}
                  look="blocks"
                  class="h-4 w-6"
                />
                {/* Two lines: the sidebar is too narrow for the name and the rest on one. */}
                <span class="min-w-0 flex-1">
                  <span class="block truncate" title={layout.name}>
                    {layout.name}
                  </span>
                  {(layout.shortcut || (current && status?.modified)) && (
                    <span class="block truncate text-[10px] text-muted">
                      {[
                        layout.shortcut &&
                          formatAccelerator(layout.shortcut, api.platform === 'darwin'),
                        current && status?.modified && t('layouts.revert'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {refused && (
            <p role="alert" class="m-0 px-2 py-1 text-[12px] text-danger">
              {t('layouts.noRoom')}
            </p>
          )}
          <div class={state.layouts.length ? 'mt-1 border-t border-line pt-1' : ''}>
            <button
              type="button"
              disabled={!grid || state.layouts.length >= MAX_LAYOUTS}
              class={ENTRY_CLASS}
              onClick={() => {
                setOpen(false);
                onSave();
              }}
            >
              {t('layouts.saveGrid')}
            </button>
            <button
              type="button"
              class={ENTRY_CLASS}
              onClick={() => {
                setOpen(false);
                onManage();
              }}
            >
              {t('layouts.manage')}
            </button>
          </div>
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={label}
        title={icon ? label : undefined}
        class={`layout-switcher cursor-pointer bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${icon ? 'grid size-10 place-items-center rounded-[10px] border-0 p-0' : 'flex h-[28px] w-full items-center gap-2 rounded-lg border border-line px-2.5 text-[12px]'}`}
        onClick={() => {
          setRefused(false);
          setOpen(!open);
        }}
      >
        {status ? (
          <LayoutThumbnail
            grid={status.layout.grid}
            accounts={accounts}
            look="blocks"
            class="h-4 w-6"
          />
        ) : (
          <EqualizeIcon />
        )}
        {!icon && (
          <>
            <span class="min-w-0 flex-1 truncate text-left text-ink">
              {name ?? t('settings.layouts')}
            </span>
            <span aria-hidden="true" class="inline-flex flex-none rotate-90">
              <ChevronIcon size={12} />
            </span>
          </>
        )}
      </button>
    </div>
  );
}
