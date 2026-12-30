import { TABS } from '../../../lib/nav';
import type { Group, PostEntry, TagEntry } from '../../../lib/search';
import { Chip, PostRow, ResultRow } from './rows';

const BUNDLE_URL = '/pagefind/pagefind.js';
export const OPTION_ID = 'palette-option';

/** The id and the selection state of the option at `index`. */
function option(index: number, selected: number) {
  return { id: `${OPTION_ID}-${index}`, selected: index === selected };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** `tight` drops the top gap: the first rule in the pane sits right under the input. */
function Rule({ label, meta, tight }: { label: string; meta?: string; tight?: boolean }) {
  return (
    <div
      className={`flex items-center gap-3.5 px-4 pb-2 sm:px-4.5 ${tight ? '' : 'pt-3.5'}`}
    >
      <span className="text-2xs tracking-section text-ink-muted">{label}</span>
      <span className="h-px flex-1 bg-line" aria-hidden="true"></span>
      {meta && <span className="text-2xs tracking-chrome text-ink-muted">{meta}</span>}
    </div>
  );
}

export function IndexError() {
  return (
    <div className="px-4 py-6 sm:px-4.5">
      <p className="text-ink">grep: {BUNDLE_URL}: cannot open index</p>
      <p className="mt-3.5 max-w-[50ch] text-sm text-ink-muted">
        The search index did not load. Reload the page to try again, or press ESC and keep
        reading.
      </p>
    </div>
  );
}

/** The empty query: the newest posts, then the six pages. */
export function Suggestions({ recent, selected }: { recent: PostEntry[]; selected: number }) {
  return (
    <>
      <Rule label="RECENT" tight />
      {recent.map((entry, i) => (
        <PostRow
          key={entry.url}
          result={{ entry, matchedIn: 'title', term: '' }}
          {...option(i, selected)}
        />
      ))}
      <Rule label="JUMP TO" />
      <div role="none" className="flex flex-wrap gap-2 px-4 pb-2.5 pt-0.5 sm:px-4.5">
        {TABS.map((tab, i) => (
          <Chip
            key={tab.href}
            href={tab.href}
            label={tab.label}
            {...option(recent.length + i, selected)}
          />
        ))}
      </div>
    </>
  );
}

/** A query with no match: the closest tags. */
export function Miss({
  term,
  postCount,
  tags,
  selected,
}: {
  term: string;
  postCount: number;
  tags: TagEntry[];
  selected: number;
}) {
  return (
    <div className="px-4 pb-6 pt-3 sm:px-4.5">
      <p className="text-ink">
        grep: {term}: no matches in {postCount} files
      </p>
      <p className="mt-3.5 max-w-[50ch] text-sm text-ink-muted">
        Nothing on that yet. The closest tags are below, or press ESC and keep reading.
      </p>
      <div role="none" className="mt-4.5 flex flex-wrap gap-2">
        {tags.map((tag, i) => (
          <Chip
            key={tag.url}
            href={tag.url}
            label={`${tag.label} ${tag.count}`}
            {...option(i, selected)}
          />
        ))}
      </div>
    </div>
  );
}

export function Matches({ groups, selected }: { groups: Group[]; selected: number }) {
  // Options count on from one group to the next, the order the arrow keys follow.
  const firstOption = (group: number) =>
    groups.slice(0, group).reduce((sum, g) => sum + g.results.length, 0);

  return groups.map((group, groupIndex) => (
    <div key={group.label} role="group" aria-label={group.label}>
      <Rule label={group.label} meta={pad(group.total)} tight={groupIndex === 0} />
      {group.results.map((result, i) => (
        <ResultRow
          key={result.entry.url}
          result={result}
          {...option(firstOption(groupIndex) + i, selected)}
        />
      ))}
    </div>
  ));
}
