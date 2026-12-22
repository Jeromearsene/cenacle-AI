import { useEffect, useRef, useState } from 'preact/hooks';
import { leaves } from '../../shared/grid';
import { freeLayoutName, MAX_LAYOUT_NAME } from '../../shared/layouts';
import { displayOrder } from '../../shared/provider-view';
import { formatAccelerator, suggestLayoutShortcut } from '../../shared/shortcuts';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { useShortcutCapture } from '../use-shortcut-capture';
import { hideServiceViews } from '../views-hidden';
import { Backdrop } from './Backdrop';
import { LayoutThumbnail } from './LayoutThumbnail';
import { LINK_CLASS } from './settings/parts';

const BUTTON =
  'h-8 cursor-pointer rounded-[7px] border px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-accent';

/** Saves the grid on screen under a name, with a shortcut if the user wants one. */
export function SaveLayoutDialog({ state, onClose }: { state: PublicState; onClose: () => void }) {
  const t = useT();
  const isMac = api.platform === 'darwin';
  const dialog = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(() =>
    freeLayoutName(state.layouts, (n) => t('layouts.defaultName', { n: String(n) }))
  );
  const [shortcut, setShortcut] = useState(() =>
    suggestLayoutShortcut(
      {
        sidebar: state.sidebarShortcut,
        layout: state.layoutShortcut,
        switcher: state.switcherShortcut,
      },
      state.layouts,
      isMac
    )
  );
  const [failed, setFailed] = useState(false);
  const { recording, problem, toggle, button } = useShortcutCapture('draft', setShortcut);

  useEffect(() => hideServiceViews(), []);
  useEffect(() => field.current?.select(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>(
        'input, button:not([disabled])'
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

  const accounts = displayOrder(state.accounts, state.providers, state.accountView);
  const inGrid = new Set(leaves(state.grid));
  const leftOut = accounts.filter((a) => !inGrid.has(a.id)).map((a) => a.name);
  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (await api.saveLayout(name, shortcut ?? undefined)) onClose();
    else setFailed(true);
  };

  return (
    <Backdrop
      rects={state.rects}
      testId="layout-backdrop"
      class="flex items-center justify-center p-6"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="layout-heading"
        class="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-bg p-5 shadow-2xl"
      >
        <form onSubmit={(e) => void save(e)} class="flex flex-col gap-3">
          <h2 id="layout-heading" class="m-0 text-[15px] font-semibold text-ink">
            {t('layouts.dialogTitle')}
          </h2>
          {state.grid && (
            <LayoutThumbnail
              grid={state.grid}
              accounts={accounts}
              look="details"
              class="h-36 w-full"
            />
          )}
          <label class="flex flex-col gap-1 text-[12px] font-semibold text-ink">
            {t('layouts.nameLabel')}
            <input
              ref={field}
              value={name}
              maxLength={MAX_LAYOUT_NAME}
              onInput={(e) => setName(e.currentTarget.value)}
              class="rounded-[7px] border border-line bg-panel px-2 py-1.5 text-[13px] font-normal text-ink focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
          {/* biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout */}
          <div role="group" aria-label={t('layouts.shortcutLabel')}>
            <div class="text-[12px] font-semibold text-ink">
              {t('layouts.shortcutLabel')}{' '}
              <span class="font-normal text-muted">{t('layouts.optional')}</span>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-2.5">
              {shortcut && (
                <kbd
                  data-testid="draft-shortcut"
                  class="rounded-md border border-line bg-panel px-2 py-1 font-sans text-[12px] font-medium text-ink"
                >
                  {formatAccelerator(shortcut, isMac)}
                </kbd>
              )}
              <button ref={button} type="button" class={LINK_CLASS} onClick={() => void toggle()}>
                {recording
                  ? t('settings.shortcutRecording')
                  : t(shortcut ? 'settings.shortcutChange' : 'layouts.addShortcut')}
              </button>
              {shortcut && !recording && (
                <button type="button" class={LINK_CLASS} onClick={() => setShortcut(null)}>
                  {t('layouts.noShortcut')}
                </button>
              )}
            </div>
            {problem && (
              <p role="alert" class="m-0 mt-1 text-[12px] text-danger">
                {problem}
              </p>
            )}
          </div>
          {leftOut.length > 0 && (
            <p class="m-0 text-[12px] text-muted">
              {t('layouts.leftOut', { names: leftOut.join(', ') })}
            </p>
          )}
          {failed && (
            <p role="alert" class="m-0 text-[12px] text-danger">
              {t('layouts.saveFailed')}
            </p>
          )}
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class={`${BUTTON} border-line bg-transparent text-ink hover:bg-hover focus-visible:-outline-offset-2`}
              onClick={onClose}
            >
              {t('dialog.cancel')}
            </button>
            {/* A darker accent than elsewhere, so that the white text reads well on it. */}
            <button
              type="submit"
              disabled={!name.trim()}
              class={`${BUTTON} border-[#8d3b20] bg-[#8d3b20] font-medium text-white hover:opacity-90 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-40`}
            >
              {t('layouts.saveButton')}
            </button>
          </div>
        </form>
      </div>
    </Backdrop>
  );
}
