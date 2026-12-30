import { visit } from 'unist-util-visit';
import type { Element, ElementContent, Properties, Root, Text } from 'hast';
import { codeBlockClasses as c } from './code-block-classes';
import { COPY_LABEL } from './copy-button';

/**
 * Restructures Shiki's markdown output into the CodeBlock anatomy (§7.9):
 * a header strip (language label + copy control) over a body where every
 * source line is its own block element.
 *
 * Astro's markdown pipeline runs Shiki before the plugins in
 * `markdown.rehypePlugins`, so by the time this runs, each fenced code
 * block is already `<pre class="astro-code" data-language="…"><code>` with
 * one `<span class="line">` per line, holding Shiki's own colour spans.
 * Shiki's own hast output stores classes on `properties.class` (a string),
 * not the usual hast `properties.className` (an array) — `classesOf` below
 * reads both so this still works if that ever changes.
 *
 * This plugin does not touch tokenising or colour — it only regroups the
 * inline line spans into block-level `<div>`s and adds the chrome around
 * them. Token colour is remapped from Shiki's inline `--astro-code-*`
 * variables to CONSOLE's ink/accent tokens in `src/styles/code-vars.css`.
 */
export function rehypeCodeBlock() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      const figure = codeBlockFigure(node);
      if (figure && parent && index !== undefined) (parent as Root).children[index] = figure;
    });
  };
}

/** The CodeBlock figure around a Shiki `pre`, or undefined for any other element. */
function codeBlockFigure(pre: Element): Element | undefined {
  const code = shikiCode(pre);
  if (!code) return undefined;
  const lines = code.children.filter(isLineSpan);
  if (lines.length === 0) return undefined;

  const header = headerStrip(languageOf(pre), lines.map(lineText).join('\n'));
  code.children = lines.map(lineBlock);
  pre.properties = {
    ...pre.properties,
    className: [...classesOf(pre), ...classNameTokens(c.pre)],
  };
  delete pre.properties.class;

  return element('figure', { className: classNameTokens(c.figure) }, [header, pre]);
}

function headerStrip(lang: string, source: string): Element {
  const label = element('span', { className: classNameTokens(c.label) }, [text(lang.toUpperCase())]);
  const copyButton = element(
    'button',
    {
      type: 'button',
      className: classNameTokens(c.copyButton),
      dataCopy: '',
      dataCopySource: '',
      dataCode: source,
    },
    [text(COPY_LABEL)]
  );
  return element(
    'figcaption',
    { className: classNameTokens(c.header), dataPagefindIgnore: '' },
    [label, copyButton]
  );
}

function lineBlock(line: Element, index: number): Element {
  const lineNumber = element(
    'span',
    { className: classNameTokens(c.lineNumber), dataPagefindIgnore: '' },
    [text(String(index + 1))]
  );
  // An empty line still needs a text node, a non-breaking space, or the block
  // collapses to zero height and the baseline count (the test this plugin
  // exists for) goes dishonest.
  const content = line.children.length > 0 ? line.children : [text('\u{A0}')];
  return element('div', { className: classNameTokens(c.line) }, [
    lineNumber,
    element('span', {}, content),
  ]);
}

function element(tagName: string, properties: Properties, children: ElementContent[]): Element {
  return { type: 'element', tagName, properties, children };
}

function text(value: string): Text {
  return { type: 'text', value };
}

function shikiCode(pre: Element): Element | undefined {
  if (!isShikiPre(pre)) return undefined;
  return pre.children.find(
    (child): child is Element => child.type === 'element' && child.tagName === 'code'
  );
}

function languageOf(pre: Element): string {
  const { dataLanguage } = pre.properties;
  return typeof dataLanguage === 'string' ? dataLanguage : '';
}

function isShikiPre(node: Element): boolean {
  return node.tagName === 'pre' && classesOf(node).includes('astro-code');
}

function isLineSpan(node: ElementContent): node is Element {
  return node.type === 'element' && node.tagName === 'span' && classesOf(node).includes('line');
}

/** Reads an element's classes whether Shiki stored them as `class` (string) or hast's own `className` (array). */
function classesOf(node: Element): string[] {
  const { className, class: shikiClass } = node.properties;
  if (Array.isArray(className)) return className.map(String);
  return typeof shikiClass === 'string' ? classNameTokens(shikiClass) : [];
}

function classNameTokens(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

function lineText(node: Element): string {
  return node.children.map(textOf).join('');
}

function textOf(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') return node.children.map(textOf).join('');
  return '';
}
