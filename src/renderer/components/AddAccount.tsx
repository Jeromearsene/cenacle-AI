import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProviderInfo } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { PlusIcon } from './icons';
import { ProviderLogo } from './ProviderLogo';

/** `compact`: a "+" button and a menu of service icons, for the narrow icon rail. */
export function AddAccount({
  providers,
  compact = false,
}: {
  providers: ProviderInfo[];
  compact?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const onClick = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
        return;
      }
      // Keep Tab inside the open menu: there's no backdrop to make it obvious that the page
      // behind it shouldn't be reachable while it's shown.
      if (e.key !== 'Tab') return;
      const focusable = menu.current?.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])');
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
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} class={`relative ${compact ? 'mt-1' : 'mt-2'}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={compact ? t('sidebar.addAccountLabel') : undefined}
        title={compact ? t('sidebar.addAccountLabel') : undefined}
        class={`cursor-pointer border border-dashed border-line bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${compact ? 'grid size-10 place-items-center rounded-[10px]' : 'h-8 w-full rounded-[7px]'}`}
        onClick={() => setOpen((v) => !v)}
      >
        {compact ? <PlusIcon /> : t('sidebar.addAccount')}
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          class={`absolute top-[calc(100%+4px)] z-10 flex flex-col rounded-lg border border-line bg-bg p-1 shadow-lg ${compact ? 'left-1/2 -translate-x-1/2 items-center' : 'inset-x-0'}`}
        >
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              aria-label={compact ? p.label : undefined}
              title={compact ? p.label : undefined}
              class={
                compact
                  ? 'grid size-10 cursor-pointer place-items-center rounded-md border-0 bg-transparent hover:bg-hover focus-visible:bg-hover'
                  : 'h-[30px] cursor-pointer rounded-md border-0 bg-transparent px-2.5 text-left hover:bg-hover focus-visible:bg-hover'
              }
              onClick={() => {
                setOpen(false);
                void api.addAccount(p.id);
              }}
            >
              {compact ? (
                <ProviderLogo label={p.label} icon={p.icon} class="size-[24px] text-[12px]" />
              ) : (
                p.label
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
