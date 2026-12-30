---
name: build-explainer
description: Builds interactive animated figures ("explainers") for posts on bpaulino.com with plain TypeScript, CSS and the Web Animations API. Use to add an animation or an interactive diagram to a post, to replace a GIF, a screenshot or a static diagram, to change an existing explainer, or to record one for a pull request.
---

# Build an explainer

An explainer is a figure inside a post that the reader operates. It shows how a system behaves, in
the CONSOLE style of the site, with no library.

Read [references/rules.md](references/rules.md) before you design one. It holds the rules with
their sources. For a finished example, see `src/content/posts/distributed-lock-in-node-js.md`.

## 1. Decide if the post needs one

Animate a process: an order, a race, a wait, a failure, a feedback loop. Keep a static picture for
a structure, and text for an abstract idea. Keep screenshots of real products.

Write these four lines first. If you cannot, do not build it.

- **Question:** what does the reader ask here?
- **Wrong idea:** what do most readers believe before they press anything?
- **Press:** what one action shows the answer?
- **Number:** what count on the screen proves it? (seconds without work, requests lost)

## 2. Model first

Write the system as pure functions in `src/lib/explainers/<name>-sim.ts`: state in, state and
events out. No DOM, no clock, no random number inside. Pass a random order in as input.

- Take every constant and rule from the code the post shows. If the source of truth is in another
  repository, link it with a permalink and keep a copy of that commit in `tests/unit/fixtures/`. See `tests/unit/explainer-lock-machine.test.ts`.
- Test the claim that the figure makes, for every input in its range, and at each limit. See
  `tests/unit/explainer-lock-sim.test.ts`.
- Labels and messages must be true in every state. Keep them in a pure module, and test them. A worker that lost its key is `WORKING`, it does not
  "have the lock".

## 3. Build the figure

| Piece | Where |
|---|---|
| Placeholder in the post, alone on its line | `<figure data-explainer="name"></figure>` |
| First frame, rendered at build time | `EXPLAINERS` in `src/lib/explainers/markup.ts` |
| Behaviour in the browser | `MOUNTS` in `src/lib/explainers/mount.ts` |
| Shared styles, from the tokens in `theme.css` | `src/styles/explainers.css` |
| Styles of the figures of one post | `src/styles/explainers-<post>.css`, imported in `src/styles/global.css` |

Use the shared parts:

- `shell()` gives the fixed order: title bar, stage, status line, controls, caption.
- `Stage` owns all motion. `play()` moves an element and `wait()` replaces `setTimeout`. Both stop
  on pause, on reset and off screen. Under reduced motion `play()` moves nothing.
- `Runner` repeats a step: `run(() => done)`, `play()`, `step()`, `pause()`, `reset()`.
- A press can arrive during a step. After each `await`, check that the state is still yours before
  you write a message.

Set the final style on the element, then animate toward it. Do not use `fill: 'forwards'`.
Move things in `cqw` and `cqh` units of the stage, so a resize needs no measuring.

Do not extract a new shared part until a second figure needs it.

## 4. Style

- The figure is a console window. Labels are 11px Departure Mono. The caption is JetBrains Mono.
- An accent fill means "active now", "accepted" or "time left". Use it for nothing else on the
  stage. Show failure with a dashed border, the dither and a word. There is no red.
- Show amounts as cells (one cell is one second), and messages as small labels with the real
  command on them (`SET NX`, `(nil)`).
- Moves take 250 to 900 ms, with `cubic-bezier(.4, 0, .2, 1)`. State changes are instant.
- The caption tells the reader what to press and what to look at. Do not rewrite the text of the
  post. Follow the content voice in `AGENTS.md`.

## 5. Prove it

`tests/e2e/explainers.spec.ts` finds every explainer by itself. It checks that the figure is still
at first, that only `transform` and `opacity` animate, that no control moves, that targets are 44px,
that reduced motion moves nothing, that the figure fits 320px, and that axe finds no violation. Add one test for the behaviour of your figure.

```bash
pnpm exec playwright test explainers
```

Then look at it. Start the built site with `verify-blog` and record each figure:

```bash
BASE_URL=http://localhost:4400 node .claude/skills/build-explainer/scripts/record.mjs \
  distributed-lock-in-node-js lock-pool:crash 390 crash "press:CRASH HOLDER" wait:9600
```

It writes an MP4 and a PNG to `runs/`. Watch the frames, not only the test result. Ask: can a
reader who skips the text say what happened?

Attach the videos and the screenshots to the pull request. `AGENTS.md` has the command.

## Known traps

- Astro caches rendered posts. `pnpm build` passes `--force`, so it is safe. In `pnpm dev`, restart
  with `pnpm dev --force` after a change to `markup.ts`.
- The placeholder is matched as text. Extra attributes on it stop the match.
- An unknown name fails the build. That is on purpose.
- Playwright records CSS pixels, so `record.mjs` draws the page at double size in a frame.
