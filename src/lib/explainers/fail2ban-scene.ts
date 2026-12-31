import type { Point } from './geometry';

export const MAP_HEIGHT = 208;

const Y = { attacker: 22, firewall: 104, ssh: 186 };

export type Place = keyof typeof Y;

export const pointOf = (place: Place): Point => ({ x: 50, y: Y[place] });
