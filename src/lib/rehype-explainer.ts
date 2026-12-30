import { visit } from 'unist-util-visit';
import type { Root } from 'hast';
import { explainerMarkup } from './explainers/markup';

const PLACEHOLDER = /<figure data-explainer="([\w:-]+)"><\/figure>/g;

/** Fills each `<figure data-explainer="name"></figure>` in a post with its first frame. */
export function rehypeExplainer() {
  return (tree: Root) => {
    // Raw HTML from Markdown has no hast element yet, so this matches its text.
    visit(tree, 'raw', (node: { value: string }) => {
      node.value = node.value.replace(
        PLACEHOLDER,
        (_, name: string) =>
          `<figure class="explain" data-explainer="${name}" data-pagefind-ignore>${explainerMarkup(name)}</figure>`
      );
    });
  };
}
