import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { highlightSegments, type TextSegment } from '../../shared/highlight';
import type { PinnedConversation } from '../../shared/pinned';
import type { SearchResultEvent } from '../../shared/search';
import {
  applySearchResult,
  type FlatHit,
  flattenHits,
  type SearchGroups,
  sameIds,
  searchSettled,
  splitBufferedResults,
  startSearchGroups,
} from '../../shared/search-groups';
import { formatAccelerator } from '../../shared/shortcuts';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { Backdrop } from './Backdrop';
import { CountPill } from './CountPill';
import { IconButton } from './IconButton';
import { PinIcon, SearchIcon } from './icons';
import { ProviderLogo } from './ProviderLogo';

/** The existing pin (see shared/pinned.ts) this search hit already has, if any. Compared with the
 * hit's own url, fragment cut off, approximating restorableUrl's own normalization well enough to
 * decide whether to show the hit as already pinned — the exact check is in main/index.ts. */
function pinnedFor(
  pinned: readonly PinnedConversation[],
  accountId: string,
  hit: FlatHit['hit']
): PinnedConversation | undefined {
  if (hit.target.kind !== 'url') return undefined;
  const url = hit.target.url.split('#')[0];
  return pinned.find(
    (p) => p.accountId === accountId && p.target.kind === 'url' && p.target.url === url
  );
}

// Typing drives every account's own, live search (see search-drive.ts): each keystroke would mean
// reopening and retyping into four or more real pages, so this waits for a pause before firing.
// A query still running when the pause ends again is superseded, not waited on: main cancels it
// (see runSearch and searchAccountChains in index.ts, and DriveOptions.signal in search-drive.ts),
// so the account it was still mid-search on stops touching that page at its very next checkpoint
// rather than running out its full schedule — this used to be the renderer's own job instead
// (queuing the latest query and waiting for every account to settle before firing it), which is
// what let a superseded query's own results sit on screen, unexplained, for however long the
// slowest account's full schedule took to run out. Confirmed live: a screen recording caught a
// query's own results flashing back to "loading" several seconds after the input had stopped
// changing — the queued query firing, at last, long after the person had moved on.
const DEBOUNCE_MS = 300;

function Segments({ segments }: { segments: TextSegment[] }) {
  return (
    <>
      {segments.map((s, i) =>
        s.match ? (
          <b key={i} class="font-bold text-ink">
            {s.text}
          </b>
        ) : (
          <span key={i}>{s.text}</span>
        )
      )}
    </>
  );
}

function FooterKey({ children }: { children: ComponentChildren }) {
  return (
    <kbd class="grid h-4 min-w-4 place-items-center rounded border border-line bg-bg px-1 font-sans text-[10px] leading-none text-muted">
      {children}
    </kbd>
  );
}

function GroupSkeleton() {
  return (
    <div class="flex flex-col gap-1.5 px-2 pb-2">
      <div class="h-3 w-[70%] rounded bg-hover" />
      <div class="h-3 w-[44%] rounded bg-hover" />
    </div>
  );
}

function HitRow({
  hit,
  query,
  selected,
  onHover,
  onOpen,
  accountId,
  accountColor,
  pinned,
}: {
  hit: FlatHit['hit'];
  query: string;
  selected: boolean;
  onHover: () => void;
  onOpen: () => void;
  accountId: string;
  accountColor: string;
  /** The pin this exact hit already has, if any (see pinnedFor above). */
  pinned: PinnedConversation | undefined;
}) {
  const t = useT();
  return (
    // This follows the combobox/listbox pattern (ARIA 1.2): the search input above keeps real
    // keyboard focus the whole time, and ArrowUp/ArrowDown/Enter are handled once, globally, by
    // the dialog's own keydown listener (see the `onKey` effect) rather than by each option —
    // so, on purpose, an option is never itself a separate Tab stop.
    // biome-ignore lint/a11y/useFocusableInteractive: see above
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above
    <div
      role="option"
      aria-selected={selected}
      data-selected={selected || undefined}
      class={`group flex cursor-pointer items-baseline justify-between gap-3.5 rounded-[7px] px-2 py-1.5 ${selected ? 'bg-hover' : 'hover:bg-hover'}`}
      onMouseEnter={onHover}
      onClick={onOpen}
    >
      <div class="min-w-0 flex-1">
        <div class="truncate text-[13px] text-ink">
          <Segments segments={highlightSegments(hit.title, query)} />
        </div>
        {hit.snippet && (
          <div class="mt-0.5 truncate text-[12px] text-muted">
            <Segments segments={highlightSegments(hit.snippet, query)} />
          </div>
        )}
      </div>
      {hit.date && (
        <span class="flex-none whitespace-nowrap text-[11px] text-muted">{hit.date}</span>
      )}
      {/* Perplexity has none of these (see shared/pinned.ts's own comment on addPinned): its
        search has no direct, stable url, only a `replay` target. */}
      {hit.target.kind === 'url' && (
        <button
          type="button"
          title={pinned ? t('pin.unpin') : t('pin.pinOpen')}
          aria-label={pinned ? t('pin.unpin') : t('pin.pinOpen')}
          class={`flex flex-none cursor-pointer flex-col items-center gap-0.5 self-center rounded-md border-0 bg-transparent p-1 [-webkit-app-region:no-drag] ${
            pinned ? '' : 'opacity-40 hover:opacity-100 group-hover:opacity-100'
          }`}
          style={{ color: pinned ? accountColor : undefined }}
          onClick={(e) => {
            e.stopPropagation();
            if (pinned) void api.removePinned(pinned.id);
            else void api.addPinned(accountId, hit.title, hit.target);
          }}
        >
          <PinIcon />
          {pinned && <span class="text-[9px] font-semibold">{t('pin.pinnedLabel')}</span>}
        </button>
      )}
    </div>
  );
}

/**
 * The global-search panel: ⌘⇧F / Ctrl+Shift+F or the "Search all spaces" menu item opens it (see
 * App.tsx). Mounted once, like Settings, and for the same reason — it must open even when there
 * is no button for it on screen (sidebar hidden, icons-only rail…).
 */
export function SearchPanel({
  state,
  isMac,
  open,
  onClose,
}: {
  state: PublicState;
  isMac: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const dialog = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<SearchGroups>({});
  const [selected, setSelected] = useState(0);
  // The generation currently in flight (see shared/search.ts's SearchResultEvent). Every debounced
  // query fires immediately now (see DEBOUNCE_MS), so this just tags incoming 'search:result'
  // events as current or stale — it no longer gates whether a query is allowed to fire at all.
  const genRef = useRef<number | null>(null);
  // 'search:result' can genuinely reach this page before api.search(q)'s own promise does — both
  // are separate IPC messages from main, and nothing guarantees their relative order (main/index.ts's
  // runSearch defers every dispatch past its own return with setImmediate specifically to make that
  // rare, but "rare" isn't "never", and under load it has been observed to still happen). Rather
  // than lean on that ordering, an event that arrives before genRef.current is known is held here
  // and replayed once it is — so a result is never silently dropped just because it arrived early.
  const bufferedRef = useRef<SearchResultEvent[]>([]);

  // The service pages are native views stacked above this one (see main/index.ts), so, like
  // Settings, this can only cover them if main hides those views while it's open.
  useEffect(() => {
    void api.setSearchOpen(open);
  }, [open]);

  // Kept at the same reference across renders where the id list itself hasn't actually changed
  // (see sameIds): `state` is a whole new object on every push from main — even one that has
  // nothing to do with search, like a title or an unread badge — because Electron's IPC clones it
  // on the way over, so `state.accounts` never survives that trip by reference. Memoizing on
  // `state.accounts` alone would still hand out a new `accountIds` array on every one of those,
  // which would in turn re-identify `fireSearch` (it closes over accountIds) and re-arm the
  // debounce effect below purely from that background noise — silently queueing the query that's
  // already running, then firing it all over again the moment it settles, flashing every account's
  // group back to "loading" for a query that never actually changed. Confirmed live: this is what a
  // screen recording caught happening mid-search, with the input never changing on screen at all.
  const accountIdsRef = useRef<string[]>([]);
  const accountIds = useMemo(() => {
    const ids = state.accounts.map((a) => a.id);
    if (!sameIds(accountIdsRef.current, ids)) accountIdsRef.current = ids;
    return accountIdsRef.current;
  }, [state.accounts]);

  // Replays whatever this generation's own events were buffered while genRef.current was still
  // unknown: matching ones are folded in now, older ones (a stale generation that only resolved
  // this late) are dropped, and anything for a generation not yet reached is kept for next time.
  const applyBuffered = useCallback(() => {
    const gen = genRef.current;
    if (gen === null || bufferedRef.current.length === 0) return;
    const { matched, remaining } = splitBufferedResults(bufferedRef.current, gen);
    bufferedRef.current = remaining;
    if (matched.length > 0) {
      setGroups((prev) => matched.reduce((acc, event) => applySearchResult(acc, event), prev));
    }
  }, []);

  const fireSearch = useCallback(
    (q: string) => {
      setGroups(startSearchGroups(accountIds, q));
      setSelected(0);
      void api.search(q).then((gen) => {
        genRef.current = gen;
        applyBuffered();
      });
    },
    [accountIds, applyBuffered]
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setGroups({});
    setSelected(0);
    genRef.current = null;
    bufferedRef.current = [];
    input.current?.focus();
  }, [open]);

  // Debounced: waits for a pause in typing before actually driving anything (see DEBOUNCE_MS).
  // Fires every time, even over a query still running — that one is superseded, not waited on
  // (see DEBOUNCE_MS's own comment and runSearch in main/index.ts).
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const q = query.trim();
      if (q.length > 0) fireSearch(q);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, open, fireSearch]);

  // A stale generation's own late arrival is dropped (main also stops sending them past its own
  // supersede guard — see runSearch — but this is a second, independent check on the renderer's
  // side too). An event whose generation isn't known yet (see bufferedRef above) is held rather
  // than dropped.
  useEffect(
    () =>
      api.onSearchResult((event) => {
        if (genRef.current === null) {
          bufferedRef.current.push(event);
          return;
        }
        if (event.gen !== genRef.current) return;
        setGroups((prev) => applySearchResult(prev, event));
      }),
    []
  );

  const trimmedQuery = query.trim();
  const showResults = trimmedQuery.length > 0;
  const flatHits = useMemo(
    () => (showResults ? flattenHits(groups, accountIds) : []),
    [showResults, groups, accountIds]
  );
  useEffect(() => {
    setSelected((s) => (flatHits.length === 0 ? 0 : Math.min(s, flatHits.length - 1)));
  }, [flatHits.length]);

  const openHit = useCallback(
    async (flat: FlatHit) => {
      if (await api.openSearchHit(flat.accountId, flat.hit.target, flat.query)) onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!dialog.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelected((s) => Math.min(s + 1, Math.max(flatHits.length - 1, 0)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === 'Enter') {
        const flat = flatHits[selected];
        if (flat) {
          e.preventDefault();
          void openHit(flat);
        }
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, flatHits, selected, openHit]);

  if (!open) return null;

  const settled = searchSettled(groups, accountIds);
  let runningIndex = 0;

  return (
    <Backdrop
      rects={state.rects}
      testId="search-backdrop"
      class="flex items-start justify-center px-6 py-16"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t('search.placeholder')}
        class="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-2xl"
      >
        <div class="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <SearchIcon />
          <label for="global-search-input" class="sr-only">
            {t('search.placeholder')}
          </label>
          <input
            ref={input}
            id="global-search-input"
            type="search"
            value={query}
            placeholder={t('search.placeholder')}
            class="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          <kbd class="flex-none rounded-full border border-line bg-bg px-2 py-0.5 font-sans text-[11px] font-medium text-muted">
            {formatAccelerator('CmdOrCtrl+Shift+F', isMac)}
          </kbd>
          <IconButton label={t('search.close')} glyph="✕" onClick={onClose} />
        </div>

        {showResults && (
          <div role="listbox" class="flex-1 overflow-y-auto px-2.5 py-2">
            {state.accounts.map((acc) => {
              const group = groups[acc.id];
              if (!group) return null;
              if (group.status === 'loading') {
                return (
                  <div key={acc.id} class="pt-2.5">
                    <GroupHeader state={state} accountId={acc.id} />
                    <GroupSkeleton />
                  </div>
                );
              }
              if (group.hits.length === 0) return null;
              const startIndex = runningIndex;
              runningIndex += group.hits.length;
              return (
                <div key={acc.id} class="pt-2.5">
                  <GroupHeader state={state} accountId={acc.id} count={group.hits.length} />
                  {group.hits.map((hit, i) => (
                    <HitRow
                      key={i}
                      hit={hit}
                      query={group.query}
                      selected={startIndex + i === selected}
                      onHover={() => setSelected(startIndex + i)}
                      onOpen={() => void openHit({ accountId: acc.id, hit, query: group.query })}
                      accountId={acc.id}
                      accountColor={acc.color}
                      pinned={pinnedFor(state.pinned, acc.id, hit)}
                    />
                  ))}
                </div>
              );
            })}
            {settled && flatHits.length === 0 && (
              <div class="flex flex-col items-center gap-2.5 px-5 py-12 text-center text-muted">
                <SearchIcon size={22} />
                <div class="text-[13px]">{t('search.empty', { query: trimmedQuery })}</div>
              </div>
            )}
          </div>
        )}

        <div class="flex items-center gap-4 border-t border-line px-4 py-2 text-[11px] text-muted">
          <span class="flex items-center gap-1">
            <FooterKey>↑</FooterKey>
            <FooterKey>↓</FooterKey> {t('search.hintNavigate')}
          </span>
          <span class="flex items-center gap-1">
            <FooterKey>↵</FooterKey> {t('search.hintOpen')}
          </span>
          <span class="flex items-center gap-1">
            <FooterKey>Esc</FooterKey> {t('search.hintClose')}
          </span>
        </div>
      </div>
    </Backdrop>
  );
}

/** The line that opens one account's own group: its service icon and color, "{provider} ·
 * {account}", and, once resolved, how many hits it found. */
function GroupHeader({
  state,
  accountId,
  count,
}: {
  state: PublicState;
  accountId: string;
  count?: number;
}) {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc) return null;
  const provider = state.providers.find((p) => p.id === acc.provider);
  const providerLabel = provider?.label ?? acc.provider;
  return (
    <div class="flex items-center gap-2 px-1.5 pb-1.5">
      <span class="relative flex-none">
        <ProviderLogo label={providerLabel} icon={provider?.icon} class="size-5 text-[10px]" />
        <span class="absolute -right-[3px] -bottom-[3px] grid size-[11px] place-items-center rounded-full bg-panel">
          <span class="size-[7px] rounded-full" style={{ backgroundColor: acc.color }} />
        </span>
      </span>
      <span class="text-[12px] font-semibold text-ink">
        {providerLabel} · {acc.name}
      </span>
      {count !== undefined && <CountPill>{count}</CountPill>}
      <span class="h-px flex-1 bg-line" aria-hidden="true" />
    </div>
  );
}
