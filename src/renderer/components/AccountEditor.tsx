import { useEffect, useRef, useState } from 'preact/hooks';
import type { Account } from '../../shared/types';
import { useT } from '../i18n';
import { AccountBadge } from './AccountBadge';
import { ColorSwatches } from './ColorSwatches';

interface Props {
  account: Account;
  providerLabel: string;
  providerIcon?: string;
  /** The colors the account can be given. */
  palette: string[];
  onCommit: (edit: { name: string; color: string }) => void;
  onCancel: () => void;
}

/**
 * The row of an account being edited: its name and its color. Enter, or the focus leaving the
 * row, confirms; Escape cancels both. The color shows on the badge as soon as it is picked.
 */
export function AccountEditor({
  account,
  providerLabel,
  providerIcon,
  palette,
  onCommit,
  onCancel,
}: Props) {
  const t = useT();
  const [color, setColor] = useState(account.color);
  // What `finish` reads, so a pick and the Enter that follows it in the same event agree.
  const latest = useRef({ name: account.name, color: account.color });
  const done = useRef(false); // avoids confirming twice (Enter then focus leaving)
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit({ ...latest.current });
    else onCancel();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only routes the keys and the focus of the field and the colors it holds
    <div
      class="editor"
      onClick={(e) => e.stopPropagation()}
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) finish(true);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') finish(false);
      }}
    >
      <div class="flex h-9 items-center gap-2.5">
        <AccountBadge label={providerLabel} icon={providerIcon} color={color} />
        <input
          ref={input}
          type="text"
          maxLength={40}
          spellcheck={false}
          aria-label={t('account.nameLabel')}
          aria-describedby="account-edit-hint"
          value={account.name}
          class="rename h-6 min-w-0 flex-1 select-text rounded-[5px] border border-accent bg-bg px-1.5 text-ink [font:inherit]"
          onInput={(e) => {
            latest.current.name = e.currentTarget.value;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              finish(true);
            }
          }}
        />
      </div>
      <div class="flex flex-col gap-1.5 pr-0.5 pb-2 pl-[32px]">
        <ColorSwatches
          colors={palette}
          value={color}
          label={t('account.color')}
          optionLabel={(n) => t('account.colorOption', { n })}
          onPick={(c) => {
            latest.current.color = c;
            setColor(c);
          }}
          onSubmit={() => finish(true)}
        />
        <span id="account-edit-hint" class="text-[11px] text-muted">
          {t('account.editHint')}
        </span>
      </div>
    </div>
  );
}
