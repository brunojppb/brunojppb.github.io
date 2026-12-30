import { useEffect, useState } from 'react';
import { openSearch, runSearch, type SearchSession } from '../../../lib/pagefind';
import type { Filter, Group } from '../../../lib/search';

/** The groups for one query and filter, kept until the next search settles. */
type View = { term: string; filter: Filter; groups: Group[] };

/**
 * The search for `term` and `filter`. `onFound` runs with each new set of groups.
 * It must keep its identity between renders, or the search starts again.
 */
export function usePaletteSearch(open: boolean, term: string, filter: Filter, onFound: () => void) {
  const [session, setSession] = useState<SearchSession | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const isEmptyQuery = term === '';

  useEffect(() => {
    if (!open || session) return;
    openSearch().then(setSession, () => setFailed(true));
  }, [open, session]);

  useEffect(() => {
    if (!open || !session || isEmptyQuery) return;
    const control = new AbortController();
    runSearch(session, term, filter, control.signal).then(
      (found) => {
        if (found) {
          setView({ term, filter, groups: found });
          onFound();
        }
      },
      () => setFailed(true)
    );
    return () => control.abort();
  }, [open, session, term, filter, isEmptyQuery, onFound]);

  // The last settled view stays on screen while the next search runs. A stale
  // view never counts as a result or a miss, and Enter never opens its rows.
  const settled = view !== null && view.term === term && view.filter === filter;
  const groups = isEmptyQuery || view === null ? [] : view.groups;
  return { session, failed, settled, groups };
}
