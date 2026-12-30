import { highlightParts, postFilename, type PageEntry, type Result } from '../../../lib/search';

/** The typed term, drawn in the accent wherever it appears. */
function Highlight({ text, term }: { text: string; term: string }) {
  return (
    <>
      {highlightParts(text, term).map((part, i) =>
        part.hit ? (
          <span key={i} className="text-accent-lift">
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </>
  );
}

/**
 * The shared row frame. Selection is a wash plus a 2px left accent bar, never
 * the inverted fill the active tab uses: selection moves on every keypress and
 * a fill would strobe.
 */
function Row({
  href,
  id,
  selected,
  children,
}: {
  href: string;
  id: string;
  selected: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      id={id}
      role="option"
      aria-selected={selected}
      data-palette-row
      className={`block min-h-11 border-l-2 px-4 py-3 sm:px-4.5 sm:py-2.75 ${
        selected ? 'border-accent bg-wash-code' : 'border-transparent'
      }`}
    >
      {children}
    </a>
  );
}

/**
 * The colour of a row's secondary text. `--color-ink-muted` measures 4.45:1
 * against the selection wash, just under the floor, so a selected row lifts
 * its date and provenance to `--color-ink-secondary` (6.07:1).
 */
function metaInk(selected: boolean): string {
  return selected ? 'text-ink-secondary' : 'text-ink-muted';
}

export function PostRow({ result, id, selected }: { result: Result; id: string; selected: boolean }) {
  const post = result.entry;
  if (post.kind !== 'post') return null;
  const provenance =
    result.matchedIn === 'tag'
      ? 'tag'
      : result.matchedIn === 'description'
        ? 'summary'
        : result.matchedIn === 'body'
          ? 'body'
          : null;
  // The empty state's RECENT rows carry no query, so there is nothing to
  // report about how they matched.
  const quiet = result.term === '';

  return (
    <Row href={post.url} id={id} selected={selected}>
      <div className="sm:flex sm:gap-3">
        <span
          className={`block text-2xs sm:whitespace-nowrap sm:pt-0.75 sm:text-xs ${metaInk(selected)}`}
        >
          {post.date}
        </span>
        <span className="mt-1.25 block sm:mt-0 sm:flex-1">
          <span className="block text-ink">
            <Highlight text={post.title} term={result.term} />
          </span>
          {!quiet && (
          <span className={`mt-0.5 block text-xs ${metaInk(selected)}`}>
            <span className="hidden sm:inline">{postFilename(post.url)}</span>
            {provenance && (
              <>
                <span className="hidden sm:inline"> · </span>
                matched{' '}
                {provenance === 'tag' ? (
                  <span className="text-accent-lift">
                    #{post.tags.find((t) => t.includes(result.term.toLowerCase())) ?? result.term}
                  </span>
                ) : (
                  <>
                    <span className="text-accent-lift">{result.term}</span> in {provenance}
                  </>
                )}
              </>
            )}
          </span>
          )}
        </span>
        {selected && (
          <span className="hidden text-2xs tracking-chrome text-accent-lift sm:block sm:whitespace-nowrap sm:pt-1">
            ENTER
          </span>
        )}
      </div>
    </Row>
  );
}

function TagRow({ result, id, selected }: { result: Result; id: string; selected: boolean }) {
  const tag = result.entry;
  if (tag.kind !== 'tag') return null;
  return (
    <Row href={tag.url} id={id} selected={selected}>
      <div className="flex items-baseline gap-3">
        <span className="text-xs text-accent-lift">#{tag.label}</span>
        <span className={`ml-auto text-xs sm:ml-0 sm:flex-1 ${metaInk(selected)}`}>
          {tag.count} post{tag.count === 1 ? '' : 's'}
          <span className="hidden sm:inline"> tagged {tag.label}</span>
        </span>
        <span className={`hidden text-2xs tracking-chrome sm:inline ${metaInk(selected)}`}>
          {tag.url}
        </span>
      </div>
    </Row>
  );
}

function PageRow({ result, id, selected }: { result: Result; id: string; selected: boolean }) {
  const page = result.entry as PageEntry;
  return (
    <Row href={page.url} id={id} selected={selected}>
      <div className="sm:flex sm:items-baseline sm:gap-3">
        <span className="text-ink">{page.label}</span>
        <span className={`mt-1.25 block text-xs sm:mt-0 sm:flex-1 ${metaInk(selected)}`}>
          <Highlight text={page.description} term={result.term} />
        </span>
      </div>
    </Row>
  );
}

/** The row for one search result, by the kind of page it opens. */
export function ResultRow(props: { result: Result; id: string; selected: boolean }) {
  switch (props.result.entry.kind) {
    case 'post':
      return <PostRow {...props} />;
    case 'tag':
      return <TagRow {...props} />;
    default:
      return <PageRow {...props} />;
  }
}

/** A chip destination: the six pages when empty, the nearest tags on a miss. */
export function Chip({
  href,
  label,
  id,
  selected,
}: {
  href: string;
  label: string;
  id: string;
  selected: boolean;
}) {
  return (
    <a
      href={href}
      id={id}
      role="option"
      aria-selected={selected}
      data-palette-row
      className={`inline-flex min-h-11 items-center border px-2.75 py-1.25 text-xs sm:min-h-0 ${
        selected ? 'border-accent text-accent-lift' : 'border-line-strong text-ink-body'
      }`}
    >
      {label}
    </a>
  );
}
