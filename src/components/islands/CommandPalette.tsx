import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGES, topTags, type Filter, type Result } from '../../lib/search';
import { ChromeBar, KeyHints, QueryInput } from './palette/frame';
import { IndexError, Matches, Miss, OPTION_ID, Suggestions } from './palette/results';
import { usePaletteOpen } from './palette/use-palette-open';
import { usePaletteSearch } from './palette/use-palette-search';

/**
 * The ⌘K palette: a search window over the dimmed page, keyboard first.
 * Mounted once in BaseLayout; opened by ⌘K, Ctrl+K, `/`, or either of the
 * server-rendered `[data-palette-open]` buttons in the chrome.
 *
 * It redraws the chrome bar, prompt line, section rules and rows rather than
 * importing Window, PromptLine, SectionRule and FileRow: those are `.astro`
 * components and cannot render inside a React island. Every value here still
 * comes from the same tokens, so the two stay in step.
 */

const FILTERS: Filter[] = ['all', 'posts', 'tags', 'pages'];

/** What the search has to say about the current query. */
interface Outcome {
  failed: boolean;
  isEmptyQuery: boolean;
  noMatch: boolean;
  settled: boolean;
  matches: number;
  /** Null until the index is open. */
  postCount: number | null;
}

/** The exit status in the chrome bar, the way grep reports one. */
function statusText(o: Outcome): string {
  if (o.failed) return 'EXIT 2';
  if (o.noMatch) return 'EXIT 1';
  if (o.isEmptyQuery) return o.postCount === null ? '' : `${o.postCount} INDEXED`;
  return o.settled ? `${o.matches} MATCH${o.matches === 1 ? '' : 'ES'}` : '';
}

/** The same outcome for a screen reader. */
function announcement(o: Outcome): string {
  if (o.failed) return 'Search index unavailable';
  if (o.isEmptyQuery || !o.settled) return '';
  return `${o.matches} result${o.matches === 1 ? '' : 's'}`;
}

export default function CommandPalette() {
  const { open, close } = usePaletteOpen();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setFilter('all');
    setSelected(0);
    inputRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const term = query.trim();
  const isEmptyQuery = term === '';
  const selectFirst = useCallback(() => setSelected(0), []);
  const { session, failed, settled, groups } = usePaletteSearch(open, term, filter, selectFirst);

  const matches = groups.reduce((sum, g) => sum + g.total, 0);
  const noMatch = !isEmptyQuery && settled && matches === 0;

  const recent = useMemo(() => session?.catalog.recent ?? [], [session]);
  const tags = useMemo(() => (session ? topTags(session.catalog.tags) : []), [session]);
  const postCount = session?.catalog.postCount ?? null;

  // One flat list of destinations, in the order they are drawn. Arrow keys
  // cross group boundaries and reach the chips too, so every offer in the
  // palette is reachable without a mouse.
  const rows: Result[] = useMemo(() => {
    if (isEmptyQuery) {
      return [
        ...recent.map((entry) => ({ entry, matchedIn: 'title' as const, term: '' })),
        ...PAGES.map((entry) => ({ entry, matchedIn: 'title' as const, term: '' })),
      ];
    }
    if (noMatch) {
      return tags.map((entry) => ({ entry, matchedIn: 'title' as const, term }));
    }
    return groups.flatMap((g) => g.results);
  }, [isEmptyQuery, noMatch, recent, tags, groups, term]);

  const move = useCallback(
    (step: number) => {
      setSelected((i) => (rows.length === 0 ? 0 : (i + step + rows.length) % rows.length));
    },
    [rows.length]
  );

  const cycleFilter = useCallback((step: number) => {
    setFilter((f) => FILTERS[(FILTERS.indexOf(f) + step + FILTERS.length) % FILTERS.length]);
    setSelected(0);
  }, []);

  // Keep the selected row in view inside the results pane. The dialog is
  // fixed and the body cannot scroll, so the document never moves.
  useEffect(() => {
    resultsRef.current
      ?.querySelector(`#${OPTION_ID}-${selected}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selected, rows]);

  if (!open) return null;

  function onDialogKeyDown(event: React.KeyboardEvent) {
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        close();
        break;
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Tab':
        // Cycles the group filter rather than moving focus, which is also
        // what keeps focus inside the dialog.
        event.preventDefault();
        cycleFilter(event.shiftKey ? -1 : 1);
        break;
      case 'Enter': {
        const row = !isEmptyQuery && !settled ? undefined : rows[selected];
        if (!row) break;
        event.preventDefault();
        window.location.href = row.entry.url;
        break;
      }
      case 'Backspace':
        if (query === '') {
          event.preventDefault();
          close();
        }
        break;
    }
  }

  function results() {
    if (failed) return <IndexError />;
    if (isEmptyQuery) return <Suggestions recent={recent} selected={selected} />;
    if (noMatch) {
      return <Miss term={term} postCount={postCount ?? 0} tags={tags} selected={selected} />;
    }
    return <Matches groups={groups} selected={selected} />;
  }

  const outcome: Outcome = { failed, isEmptyQuery, noMatch, settled, matches, postCount };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      <div className="absolute inset-0 bg-scrim" aria-hidden="true" onClick={close}></div>

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onKeyDown={onDialogKeyDown}
        className="relative flex h-full w-full flex-col border border-line-palette bg-surface-window sm:mt-24 sm:h-auto sm:max-h-[calc(100vh-192px)] sm:w-165"
      >
        <ChromeBar filter={filter} status={statusText(outcome)} onClose={close} />

        <QueryInput
          inputRef={inputRef}
          query={query}
          activeOption={rows.length ? `${OPTION_ID}-${selected}` : undefined}
          onQuery={(next) => {
            setQuery(next);
            setSelected(0);
          }}
        />

        <div
          ref={resultsRef}
          id="palette-results"
          role="listbox"
          aria-label="Search results"
          aria-busy={!isEmptyQuery && !settled}
          // The scrollbar is hidden the same way the tab strip hides its own:
          // the group counts say how much is there, and the arrow keys scroll.
          className="flex-1 overflow-y-auto py-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {results()}
        </div>

        <KeyHints noMatch={noMatch} />

        <p className="sr-only" role="status" aria-live="polite">
          {announcement(outcome)}
        </p>
      </div>
    </div>
  );
}
