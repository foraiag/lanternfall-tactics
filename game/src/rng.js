// LANTERNFALL seeded RNG (mulberry-style): same seed, same battle —
// hit rolls and damage variance replay identically, which the bot test
// and the ?seed= screenshot staging both rely on.
export function createRandom(seed = 7) {
  const numeric = Number(seed);
  return { state: (Number.isFinite(numeric) ? numeric : 7) >>> 0 };
}

export function nextRandom(random) {
  random.state = (random.state + 0x6d2b79f5) >>> 0;
  let value = random.state;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
}

export function randomInteger(random, low, high) {
  return low + Math.floor(nextRandom(random) * (high - low + 1));
}

export function chooseRandom(random, values) {
  return values[Math.floor(nextRandom(random) * values.length)];
}
