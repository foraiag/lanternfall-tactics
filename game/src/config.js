// LANTERNFALL constants: stage geometry, palette, and the balance numbers
// every rule in engine.js shares. One place to tune the whole game.
export const VIEW = Object.freeze({ width: 1280, height: 800 });

// The battlefield: 12x9 tiles of 68px, sidebar HUD to its right.
export const BOARD = Object.freeze({
  x: 28,
  y: 142,
  cols: 12,
  rows: 9,
  tile: 68
});

export const PALETTE = Object.freeze({
  sky: '#111c29',
  gold: '#ffd282',
  cyan: '#7be4da',
  red: '#fa887c',
  purple: '#d5a2ff',
  ink: '#edf2e9',
  muted: '#9aabae',
  hero: '#79dccb',
  enemy: '#f18c79'
});

export const BALANCE = Object.freeze({
  forestHitPenalty: 18,   // shooting into pines is hard
  heightHitBonus: 10,     // shooting down from a plateau is easy
  heightDamageBonus: 2,
  flankHitBonus: 12,      // rear/side attacks land more often
  flankDamageBonus: 2,
  markDamage: 2,          // Iris's signal arrow: +2 taken from everyone
  burnDamage: 3,          // per activation while burning
  shrineHeal: 3,         // standing on a lantern shrine
  recoveryHeal: 9,        // sanctuary between battles
  reviveHealth: 6,       // fallen keepers return at this HP
  counterChance: 70,      // melee defenders answer back this often
  minHit: 25,
  maxHit: 98
});

export const DIRECTIONS = Object.freeze([
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 }
]);

export const clamp = (value, low, high) =>
  Math.max(low, Math.min(high, value));

export const tileKey = (x, y) => `${x},${y}`;

export const distance = (a, b) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const inBounds = (x, y) =>
  x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
