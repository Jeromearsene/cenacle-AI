import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { highlightSegments, type TextSegment } from '../../shared/highlight';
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
import { CountPill } from './CountPill';
import { IconButton } from './IconButton';
import { SearchIcon } from './icons';
import { ProviderLogo } from './ProviderLogo';

// Typing drives every account's own, live search (see search-drive.ts): each keystroke would mean
// reopening and retyping into four or more real pages, so this waits for a pause before firing —
// and, if one is still running when the pause ends again, queues just the latest query rather
// than starting a second one on top of it (see the gen/pending refs below): overlapping the same
// account's own dialog with two open/type/close sequences at once is asking for trouble.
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
}: {
  hit: FlatHit['hit'];
  query: string;
  selected: boolean;
  onHover: () => void;
  onOpen: () => void;
}) {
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
      class={`flex cursor-pointer items-baseline justify-between gap-3.5 rounded-[7px] px-2 py-1.5 ${selected ? 'bg-hover' : 'hover:bg-hover'}`}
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
  // The generation currently in flight (see shared/search.ts's SearchResultEvent), or null once
  // it has fully settled. A query typed while one is still running is only queued (`pendingRef`),
  // never fired on top of it — see DEBOUNCE_MS.
  const genRef = useRef<number | null>(null);
  const pendingRef = useRef<string | null>(null);
  // Mirrors "pendingRef.current !== null" into actual render state: `groups` can keep showing an
  // older query's results — found for whatever was typed before the person kept going, not for
  // what's in the box now (see SearchGroup.query's own comment) — for as long as the account that's
  // still running takes to answer, with nothing on screen saying so, right up until they're all
  // silently swapped out for the query that's actually current. `stale` drives a visual hint for
  // that whole stretch (see `showResults` below), so it stops looking like an unexplained reset.
  const [stale, setStale] = useState(false);
  const setPending = useCallback((q: string | null) => {
    pendingRef.current = q;
    setStale(q !== null);
  }, []);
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
    setPending(null);
    bufferedRef.current = [];
    input.current?.focus();
  }, [open, setPending]);

  // Debounced: waits for a pause in typing before actually driving anything (see DEBOUNCE_MS).
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const q = query.trim();
      if (q.length === 0) {
        setPending(null);
        return;
      }
      if (genRef.current === null) fireSearch(q);
      else setPending(q);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, open, fireSearch, setPending]);

  // One account's search settled — fold it in (dropping a stale generation's own late arrival),
  // then, once every account has, run whatever query was queued meanwhile, if any. An event whose
  // generation isn't known yet (see bufferedRef above) is held rather than dropped.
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
  useEffect(() => {
    if (genRef.current === null || !searchSettled(groups, accountIds)) return;
    genRef.current = null;
    const next = pendingRef.current;
    if (next !== null) {
      setPending(null);
      fireSearch(next);
    }
  }, [groups, accountIds, fireSearch, setPending]);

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
    <div
      data-testid="search-backdrop"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-6 py-16"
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
          <div
            role="listbox"
            // `stale`: what's below is what an older keystroke found, kept on screen only because
            // the account still running hasn't answered yet (see the `stale` state's own comment) —
            // dimmed and inert so it doesn't read as this query's own answer, right up until it's
            // replaced the moment that account finally settles.
            aria-busy={stale || undefined}
            class={`flex-1 overflow-y-auto px-2.5 py-2 transition-opacity duration-150 ${stale ? 'pointer-events-none opacity-40' : 'opacity-100'}`}
          >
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
    </div>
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
