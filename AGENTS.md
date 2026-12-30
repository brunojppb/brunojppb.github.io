# AGENTS.md, bpaulino.com

Instructions for every coding agent in this repository. Codex and other harnesses read this file
directly. Claude Code reads it through the import in `CLAUDE.md`.

## Start in a new worktree

Before the first change for a task, create a new git worktree from `origin/master` and do all the
work there. This applies to every task that changes a file, however small. Several agents work on
this machine at the same time, and two agents in one checkout overwrite each other's files,
branches and builds.

- Follow the `work-in-worktree` skill (`.agents/skills/work-in-worktree/SKILL.md`). It covers
  creation, setup, ports and cleanup.
- If your harness already started this task in its own new worktree, use that one.
- A subagent works in the worktree of the task it belongs to, unless its brief gives it another.
- Leave the main checkout and the other worktrees as they are. Their uncommitted changes belong to
  someone else.
- A task that only reads needs no worktree.

## Project

Personal blog of Bruno Paulino. Astro, static, Tailwind v4, Cloudflare Pages. The visual language is
**CONSOLE**: a dark, monospaced, terminal-shaped design system.

A merge to `master` deploys to production.

| Read this | When |
|---|---|
| `docs/design-system.md` | before you change anything a reader sees. The values are in `src/styles/theme.css` |
| `docs/verification.md` | before you call a page done |
| `.claude/skills/build-explainer/SKILL.md` | before you add an animation or an interactive figure to a post, or replace a GIF or a diagram |
| `README.md` | to add a post, a book or a project, or to change a tool version or the deployment |

## Setup

mise installs Node, pnpm, `cf` (the Cloudflare CLI) and `fallow` from `mise.toml`. Use pnpm, never npm.
Versions are exact, never ranges. A pnpm bump in `mise.toml` also needs `packageManager` in
`package.json` changed, and a Node bump also needs `.node-version` changed. Each new worktree needs
its own install.

```bash
mise install
pnpm install
pnpm dev
```

## Checks

CI runs the first three on every pull request.

```bash
pnpm check                                   # types, in .astro files too
pnpm test                                    # unit tests
pnpm test:e2e                                # builds, then serves on port 4321
pnpm build && pnpm exec serve dist -p 4321   # verify against the build, not the dev server
fallow audit --base origin/master            # code structure, only what your change adds
pnpm check:fallow                            # code structure, the whole repository
```

`pnpm test:e2e` always uses port 4321, so only one worktree can run it at a time. If the port is
taken, another agent is probably testing. Wait for it, and never stop a server you did not start.

Verify visually at all four test viewports (390, 768, 1024, 1440) with Playwright before calling
any page done. The `verify-blog` skill starts the built site and drives it. The
`verify-search-grouping` skill checks `src/lib/search.ts`.

### Fallow

[Fallow](https://github.com/fallow-rs/fallow) finds unused code, duplicate code, complex functions,
long files and imports that cross a boundary. The limits, the zones and the allowed imports are in
`.fallowrc.json`.

- Run `fallow audit --base origin/master` before you open a pull request. Fix every real finding
  that your change adds.
- Put a new file in the zone that matches its job. A file outside every zone is a finding.
- Split a long file by responsibility, not into numbered parts.
- When a finding is wrong, change `.fallowrc.json` so that the whole class of wrong findings stops,
  and give the reason there. Never add a suppression comment to the code.
- Never change the config to hide a real finding. Ask before you allow a new import between zones or
  raise a limit.

## Pull requests that change the UI

Every pull request that changes what a reader sees has screenshots **and** a video in its
description. This applies to every feature, however small. Take them from the built site, at 390 at
least, and at 1440 when the wide layout differs. For an interactive figure, use the recorder in the
`build-explainer` skill.

`gh` uploads images and videos itself (2.102 or later). Name each file in the body, on its own line,
then attach it. `gh` replaces each name with the uploaded URL:

```bash
# body.md holds: ![The crash figure](./crash.png) and ![](./crash.mp4)
gh pr edit <number> --body-file body.md --attach ./crash.png --attach ./crash.mp4
gh pr view <number> --json body -q .body   # one user-attachments URL per file
```

Use MP4 with H.264, so it plays on a phone. Never commit the recordings.

## Standing rules

**The design is decided.** Reproduce it; do not improve it. If something is missing, ask. Do not
improvise in a different visual language.

**Two faces, one weight each.** Departure Mono 400 is the console voice: chrome, tab bar, prompts,
headings, listings, 11px labels, the ASCII art. JetBrains Mono 400 is the reading surface:
post body, inline code, code blocks. There is no third face and no second weight. No `font-bold`,
no `<strong>` styled heavier. Emphasis is `text-accent-lift`, an inverted fill, a leading `█`, or
uppercase with `tracking-label`.

**`font-mono` is the console face; `font-prose` is the reading face.** Preflight styles every `code`
and `pre` from `--default-mono-font-family`, which points at `--font-prose`. That is what puts code
on JetBrains Mono without a class, so a `pre` that is really pixel art has to ask for `font-mono`
back, the way `AsciiBanner` does.

**No ligatures.** JetBrains Mono ships code ligatures and they are off, globally, via
`font-variant-ligatures: none` in the base layer. One character is one cell: `=>` reads as two
characters, not as a drawn arrow. Do not switch them back on for a single block.

**Type sizes are multiples of 11 or 5.5**, the pixel grid Departure Mono is drawn on. Use the
`text-*` tokens. Never 14, 18 or 24px. JetBrains Mono is not bound to that grid but shares the same
tokens; the two x-heights match within 1%, so no size needs adding for its sake.

**Radius 0, no shadows.** Depth is a 1px border. Both Tailwind scales are deleted on purpose.

**No arbitrary Tailwind values where a token exists.** `text-[#a98bf5]` and `p-[30px]` are failures.

**`text-accent` is a fill; `text-accent-lift` is the accent as text.** Getting these backwards is
the most common mistake in this system.

**Check glyphs against the allowlist** in the spec before using any symbol. `● ▶ ✓ ★ ≡ ⧉ ✕ ⚠` are
not in the font and fall back to a system sans. `░ ▒ ▓ █ ▲ ▼ ← → ↑ ↓ ↗ ⌘ §` are genuine. The
allowlist is Departure Mono's, and Departure Mono sits second in the `--font-prose` stack, so a
block or arrow glyph in post copy lands on it rather than on a system sans.

**Code blocks emit one block element per line.** Newlines between inline elements are not reliable.

**`.astro` by default.** React islands only for `CopyButton`, `OutlineDisclosure` and
`CommandPalette`, the ⌘K search overlay mounted once in `BaseLayout`. Adding a fourth island needs
a reason.

**Post URLs never change.** They are indexed and linked. Section pages may move with a 301 in
`public/_redirects`.

**Body copy is 16.5px at every width.** The frame shrinks on mobile; the text does not.

**Ambient motion is two animations**, the scanline overlay and the caret, and both stop under
`prefers-reduced-motion: reduce`. No page transitions, no scroll animation, no hover transitions.

**Explainers move only when the reader presses something.** They are the interactive figures inside
posts. They use plain TypeScript and the Web Animations API: no library, no
`requestAnimationFrame`, no React island. Only `transform` and `opacity` animate, controls sit below
the visual, and nothing moves a control. The `build-explainer` skill has the full rules.

**A figure replaces a diagram or a GIF in place.** Keep the text of the post as it is.

**Dark only.** There is no theme toggle. The old site had one; this one does not.

## Content voice

First person, plain, specific. Sentence case for prose; lowercase for anything imitating shell
output; uppercase only for 11px labels. Counts are always shown. No emoji, no exclamation marks,
no marketing voice. The user's own copy (course descriptions, post text) is reproduced verbatim
and never rewritten or shortened.

**Never use an em dash.** Not in page copy, not in code comments, not in commit messages, PR
descriptions, docs, or chat. This holds for everything written for this project, with no
exceptions. Use a full stop, a comma, a colon, or brackets instead. The character is `—`; search
for it before you commit.

## Skills and instruction files

Shared skills live in `.claude/skills/`. `.agents/skills` is a symlink to that directory, because
Codex looks there. Add a skill once, in `.claude/skills/<name>/`, with `name` and `description` in
its frontmatter.

Shared rules go in this file. `CLAUDE.md` holds only what is specific to Claude Code.
