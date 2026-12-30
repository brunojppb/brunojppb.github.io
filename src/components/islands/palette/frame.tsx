import type { Ref } from 'react';
import type { Filter } from '../../../lib/search';

export function ChromeBar({
  filter,
  status,
  onClose,
}: {
  filter: Filter;
  status: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center gap-2.25 border-b border-line-chrome bg-surface-chrome px-3 py-2.25 sm:gap-3 sm:px-3.5">
      <span className="hidden text-2xs tracking-chrome text-accent-lift sm:inline">⌘K</span>
      <span className="text-2xs tracking-chrome text-accent-lift sm:hidden">SEARCH</span>
      <span className="text-2xs tracking-chrome text-ink-muted">
        <span className="hidden sm:inline">bruno@bpaulino: ~ · search</span>
        <span className="sm:hidden">bpaulino ~</span>
      </span>
      <span className="ml-auto hidden text-2xs tracking-chrome text-ink-muted sm:inline" aria-hidden="true">
        {filter !== 'all' && `${filter.toUpperCase()} · `}
        {status}
      </span>
      <button
        type="button"
        onClick={onClose}
        className="ml-auto text-2xs tracking-chrome text-accent-lift sm:hidden"
      >
        CLOSE
      </button>
    </div>
  );
}

export function QueryInput({
  inputRef,
  query,
  activeOption,
  onQuery,
}: {
  inputRef: Ref<HTMLInputElement>;
  query: string;
  activeOption: string | undefined;
  onQuery: (query: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-line-hairline bg-surface-code px-4 py-3.5 text-lg sm:px-4.5 sm:py-4">
      <span className="text-accent">$</span>
      <span className="hidden text-ink-secondary sm:inline">grep</span>
      <div className="relative flex-1">
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={activeOption}
          aria-label="Search posts, tags and pages"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          // The block caret below is the design's cursor, so the
          // native one is hidden. The input itself is real, because
          // mobile keyboards and IME composition depend on it.
          className="w-full appearance-none bg-transparent font-mono text-lg text-ink caret-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <span
          aria-hidden="true"
          // One character wide, at the end of the typed text: exact
          // rather than approximate, because the face is monospaced.
          style={{ left: `${query.length}ch` }}
          className="caret pointer-events-none absolute top-0 h-5.5 w-[1ch] animate-blink bg-accent"
        ></span>
        {query.trim() === '' && (
          <span className="pointer-events-none absolute left-[3ch] top-0.5 hidden text-sm text-ink-muted sm:inline">
            search posts, tags and pages
          </span>
        )}
      </div>
    </div>
  );
}

export function KeyHints({ noMatch }: { noMatch: boolean }) {
  return (
    <div className="hidden gap-5 border-t border-line-hairline bg-surface-tabbar px-4.5 py-2.5 text-2xs tracking-chrome text-ink-muted sm:flex">
      {noMatch ? (
        <span>
          <span className="text-accent-lift">BACKSPACE</span> EDIT
        </span>
      ) : (
        <>
          <span>
            <span className="text-accent-lift">↑↓</span> MOVE
          </span>
          <span>
            <span className="text-accent-lift">ENTER</span> OPEN
          </span>
          <span>
            <span className="text-accent-lift">TAB</span> FILTER
          </span>
        </>
      )}
      <span className="ml-auto">
        <span className="text-accent-lift">ESC</span> CLOSE
      </span>
    </div>
  );
}
