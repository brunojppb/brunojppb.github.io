# Rules for explainers, with sources

The core comes from a thread by Sam Rose (samwho.dev), posted on 2026-12-30. Each rule says what
this repository does about it.

## From the thread

| Rule | Here |
|---|---|
| Do not use `requestAnimationFrame`. It works on the main thread, so the browser cannot give the move to the GPU. Some browsers also hold it at 60 fps. Use CSS or the Web Animations API. | `Stage.play()` |
| Avoid `<canvas>` unless you must. | HTML boxes and SVG lines |
| Pause animations that are off screen, with `IntersectionObserver`. | `Stage` does it |
| Prevent layout shift. When the reader acts, only the thing they changed may move. Give the figure a fixed size. | Fixed stage heights, tested |
| Put controls below the visual, so a hand on a phone does not cover it. | `shell()` order |
| Let the reader decide when things happen. Move nothing before a press. This gives control over speed and links cause to effect. | `Runner`, tested |
| Do not trap the scroll gesture. Look up `touch-action`. | `pan-y pinch-zoom` on sliders |
| Prevent the double-tap zoom on buttons. | `touch-action: manipulation` |
| When the reader drags something, call `setPointerCapture` on `pointerdown`, so a finger that slides off keeps the drag. | Prefer `<input type="range">` |
| Do heavy computation in a web worker. A worker can also draw with `OffscreenCanvas`. | Not needed so far |
| Check accessibility: emulate color blindness, low contrast and blur, read the accessibility tree, and listen with VoiceOver. | axe runs on every figure in `explainers.spec.ts` |
| Use paint flashing in the DevTools Rendering tab to find paints you did not expect. The FPS counter there is not accurate, because open DevTools slow the page. | Manual check |
| You do not need a library. | No dependency |

If a canvas is the only way:

- To set `width` or `height` clears it. Draw again in the same task, or it flashes on resize.
- Multiply its size by `window.devicePixelRatio`, or it looks blurry.
- That ratio can change (zoom, another monitor). Listen with `window.matchMedia`.

## Motion

- `transform`, `opacity`, `filter` and `clip-path` can run on the compositor. This site uses the
  first two. Layout and paint properties cannot. SVG `d`, `cx` and `r` repaint each frame.
  https://motion.dev/magazine/web-animation-performance-tier-list
- A change to a CSS variable always paints. Do not animate one. (same source)
- A fill mode that keeps the last frame is not recommended. Put the end state in the style.
  https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Using_the_Web_Animations_API
- `cancel()` rejects `finished` with an `AbortError`. Catch that one, and rethrow the rest.
  https://developer.mozilla.org/en-US/docs/Web/API/Animation/cancel
- `play()` starts a finished animation again. Resume only the ones in flight.
  https://developer.mozilla.org/en-US/docs/Web/API/Animation
- A CSS media query does not stop `el.animate()`. Check reduced motion in the script too.
  https://web.dev/articles/prefers-reduced-motion
- The main thread is expensive. A long task there freezes script animations, and a compositor
  animation continues. https://kciter.so/posts/the-expensive-main-thread/

## Teaching

- Animation helps with state changes, causes and order. A still picture can be better for a
  specific question. https://distill.pub/2020/communicating-with-interactive-articles/
- Readers learn more from short segments at their own speed. (same source)
- A guess before the answer helps recall. Let the caption ask for one when it fits. (same source)
- Use interaction only where it works best. Teach A, then B, then A with B.
  https://blog.ncase.me/explorable-explanations/
- Do not drop readers into a sandbox. Guide them first, and open more controls last.
  https://blog.ncase.me/explorable-explanations-4-more-design-patterns/
- The post must make sense to a reader who touches nothing. The first frame shows a useful state.
  https://worrydream.com/ExplorableExplanations/
- Design the figure around the idea. It need not mirror the algorithm.
  https://www.redblobgames.com/making-of/circle-drawing/
- Change one thing per figure, and show the failure before the fix. https://samwho.dev/load-balancing/
- Say what the simulation leaves out. (same source)
- Two to four controls. Remove a control when the reader cannot see its effect.
  https://github.com/andrewalumkal/VisualLearning.Skill

## Accessibility

- Motion that starts by itself and lasts over five seconds needs a way to pause it. "By itself"
  includes a start on scroll. https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
- One polite live region tells what happened, in a sentence. Update it on events, not on each tick.
  https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- Do not use color alone. A word names every state, and an ignored control has a dashed border.
- Do not put `<output>` in a `<label>`. It takes the label, and it is a second live region.
- Reduced motion removes the move, not the information. Show the same content at rest, and hold it.
