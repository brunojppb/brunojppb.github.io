/** `x` in percent of the width, `y` in pixels. */
export interface Point {
  x: number;
  y: number;
}

/** Centers an element on a point. `cqw` follows the width of the map, so nothing is measured. */
export const at = ({ x, y }: Point): string => `translate(calc(${x}cqw - 50%), calc(${y}px - 50%))`;

/** The left edge of a column in a timeline. */
export const columnAt = (column: number, columns: number, y = 0): string =>
  `translate(calc(${(column / columns) * 100}cqw), ${y}px)`;
