import { useEffect, useRef, useState } from 'preact/hooks';
import { leaves, sameGrid } from '../../../shared/grid';
import { MAX_LAYOUT_NAME, MAX_LAYOUTS, type SavedLayout } from '../../../shared/layouts';
import { displayOrder } from '../../../shared/provider-view';
import { formatAccelerator, layoutTarget } from '../../../shared/shortcuts';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { useShortcutCapture } from '../../use-shortcut-capture';
import { accountMark, LayoutThumbnail, textOn } from '../LayoutThumbnail';
import { BUTTON_CLASS, LINK_CLASS, Section } from './parts';

const MENU_ITEM_CLASS =
  'w-full cursor-pointer rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left text-[12px] text-ink hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent';

/** The name of a layout while it is being changed: Enter or leaving keeps it, Esc does not. */
function NameField({ layout, onDone }: { layout: SavedLayout; onDone: () => void }) {
  const t = useT();
  const field = useRef<HTMLInputElement>(null);
  // Set once the edit is over, so that leaving the field then does not save it again.
  const done = useRef(false);
  useEffect(() => field.current?.select(), []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const name = field.current?.value ?? '';
    if (save && name.trim()) void api.renameLayout(layout.id, name);
    onDone();
  };
  return (
    <input
      ref={field}
      aria-label={t('layouts.nameLabel')}
      defaultValue={layout.name}
      maxLength={MAX_LAYOUT_NAME}
      class="w-full rounded-[7px] border border-line bg-panel px-2 py-1 text-[13px] text-ink focus-visible:outline-2 focus-visible:outline-accent"
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        // Esc ends the edit, not the whole dialog.
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Enter');
      }}
    />
  );
}

/** The "⋯" button of a layout and what it offers. */
function LayoutMenu({
  layout,
  canReplace,
  canDuplicate,
  onRename,
}: {
  layout: SavedLayout;
  canReplace: boolean;
  canDuplicate: boolean;
  onRename: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const run = (action: () => unknown) => {
    setOpen(false);
    button.current?.focus();
    void action();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches the focus and Esc of the buttons inside
    <div
      class="relative flex-none"
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t('layouts.actions', { name: layout.name })}
        class={BUTTON_CLASS}
        onClick={() => setOpen(!open)}
      >
        ⋯
      </button>
      {open && (
        <div class="absolute right-0 z-10 mt-1 w-60 rounded-[10px] border border-line bg-bg p-1 shadow-xl">
          <button type="button" class={MENU_ITEM_CLASS} onClick={() => run(onRename)}>
            {t('layouts.rename')}
          </button>
          {canReplace && (
            <button
              type="button"
              class={MENU_ITEM_CLASS}
              onClick={() => run(() => api.updateLayout(layout.id))}
            >
              {t('layouts.replace')}
            </button>
          )}
          {canDuplicate && (
            <button
              type="button"
              class={MENU_ITEM_CLASS}
              onClick={() =>
                run(() =>
                  api.duplicateLayout(layout.id, t('layouts.copyName', { name: layout.name }))
                )
              }
            >
              {t('layouts.duplicate')}
            </button>
          )}
          <button
            type="button"
            class={`${MENU_ITEM_CLASS} text-danger`}
            onClick={() => run(() => api.removeLayout(layout.id))}
          >
            {t('layouts.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

/** The accounts of a layout, each with the mark it has in the drawing. */
function Members({ layout, accounts }: { layout: SavedLayout; accounts: Account[] }) {
  return (
    <ul class="m-0 mt-1 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[12px] text-ink">
      {leaves(layout.grid).map((id) => {
        const account = accounts.find((a) => a.id === id);
        if (!account) return null;
        return (
          <li key={id} class="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              class="grid size-4 place-items-center rounded-[4px] text-[10px] font-bold"
              style={{ backgroundColor: account.color, color: textOn(account.color) }}
            >
              {accountMark(accounts, id)}
            </span>
            {account.name}
          </li>
        );
      })}
    </ul>
  );
}

/** The shortcut of a layout, which it may not have, and the way to give or take it. */
function LayoutShortcut({ layout }: { layout: SavedLayout }) {
  const t = useT();
  const { recording, problem, toggle, button } = useShortcutCapture(layoutTarget(layout.id));
  const { name, shortcut } = layout;
  const named = shortcut ? 'layouts.changeShortcutNamed' : 'layouts.addShortcutNamed';
  const label = shortcut ? 'settings.shortcutChange' : 'layouts.addShortcut';
  return (
    <div class="mt-1.5">
      <div class="flex flex-wrap items-center gap-2.5">
        {shortcut && (
          <kbd
            data-testid="layout-shortcut"
            class="rounded-md border border-line bg-panel px-1.5 py-0.5 font-sans text-[12px] font-medium text-ink"
          >
            {formatAccelerator(shortcut, api.platform === 'darwin')}
          </kbd>
        )}
        <button
          ref={button}
          type="button"
          aria-label={recording ? undefined : t(named, { name })}
          class={LINK_CLASS}
          onClick={() => void toggle()}
        >
          {recording ? t('settings.shortcutRecording') : t(label)}
        </button>
        {shortcut && !recording && (
          <button
            type="button"
            aria-label={t('layouts.removeShortcutNamed', { name })}
            class={LINK_CLASS}
            onClick={() => void api.removeLayoutShortcut(layout.id)}
          >
            {t('layouts.removeShortcut')}
          </button>
        )}
      </div>
      {problem && (
        <p role="alert" class="m-0 mt-1 text-[12px] text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

/** The library of saved grid layouts. `onShown`: a layout was applied, the dialog can go. */
export function LayoutsPage({ state, onShown }: { state: PublicState; onShown: () => void }) {
  const t = useT();
  const [renaming, setRenaming] = useState<string | null>(null);
  // The layout this window is too small for, once it was asked for.
  const [refused, setRefused] = useState<string | null>(null);
  const accounts = displayOrder(state.accounts, state.providers, state.accountView);
  // Only a grid that is on screen can be saved: in single mode there is nothing to look at.
  const grid = state.layout === 'grid' ? state.grid : null;
  const full = state.layouts.length >= MAX_LAYOUTS;

  const save = async () => {
    let n = 1;
    const names = new Set(state.layouts.map((l) => l.name));
    while (names.has(t('layouts.defaultName', { n: String(n) }))) n += 1;
    const id = await api.saveLayout(t('layouts.defaultName', { n: String(n) }));
    if (id) setRenaming(id);
  };
  const show = async (id: string) => {
    setRefused(null);
    if (await api.showLayout(id)) onShown();
    else setRefused(id);
  };

  return (
    <Section
      title={t('layouts.title')}
      hint={t('layouts.hint')}
      aside={
        <button
          type="button"
          disabled={!grid || full}
          class={BUTTON_CLASS}
          onClick={() => void save()}
        >
          {t('layouts.save')}
        </button>
      }
    >
      {(!grid || full) && (
        <p class="mt-0 mb-2.5 text-[12px] text-muted">
          {full ? t('layouts.full', { n: String(MAX_LAYOUTS) }) : t('layouts.needsGrid')}
        </p>
      )}
      {state.layouts.length === 0 ? (
        <p class="m-0 rounded-[10px] border border-line px-3.5 py-3 text-muted">
          {t('layouts.empty')}
        </p>
      ) : (
        <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
          {state.layouts.map((layout) => (
            <li
              key={layout.id}
              data-testid="layout-card"
              class="rounded-[10px] border border-line p-3"
            >
              <div class="flex items-center gap-3.5">
                <LayoutThumbnail grid={layout.grid} accounts={accounts} />
                <div class="min-w-0 flex-1">
                  {renaming === layout.id ? (
                    <NameField layout={layout} onDone={() => setRenaming(null)} />
                  ) : (
                    <div class="flex items-baseline gap-2">
                      <h4 class="m-0 truncate text-[14px] font-semibold text-ink">{layout.name}</h4>
                      {sameGrid(grid, layout.grid) && (
                        <span class="text-[11px] font-semibold text-quota-ok">
                          {t('layouts.shown')}
                        </span>
                      )}
                    </div>
                  )}
                  <Members layout={layout} accounts={accounts} />
                  <LayoutShortcut layout={layout} />
                </div>
                <button
                  type="button"
                  aria-label={t('layouts.showNamed', { name: layout.name })}
                  class={BUTTON_CLASS}
                  onClick={() => void show(layout.id)}
                >
                  {t('layouts.show')}
                </button>
                <LayoutMenu
                  layout={layout}
                  canReplace={grid !== null}
                  canDuplicate={!full}
                  onRename={() => setRenaming(layout.id)}
                />
              </div>
              {refused === layout.id && (
                <p role="alert" class="m-0 mt-2 text-[12px] text-danger">
                  {t('layouts.noRoom')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p class="mt-3 mb-0 text-[11px] text-muted">{t('layouts.note')}</p>
    </Section>
  );
}
