import { readFileSync } from 'node:fs';

/** The source of `theme.css`, the one place every design token is defined. */
export const themeCss = readFileSync('src/styles/theme.css', 'utf-8');

/** The value of one token in `theme.css`, named without its leading dashes. */
export function token(name: string): string {
  const match = themeCss.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`token not found in theme.css: --${name}`);
  return match[1].trim();
}
