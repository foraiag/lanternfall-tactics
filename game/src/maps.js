// LANTERNFALL battlefields: three hand-built 12x9 maps as ASCII rows, so
// terrain intent is visible in the source. Legend: . meadow, f forest
// (cover, cost 2), h height (ranged bonus), ~ deep water, ! cinder
// fissure, s lantern shrine (heals), # basalt wall (blocks sight).
export const TERRAIN = {
  '.': {
    id: 'plain', name: 'Meadow', icon: '',
    walkable: true, cost: 1, defense: 0, color: '#445e54'
  },
  f: {
    id: 'forest', name: 'Forest', icon: '♠',
    walkable: true, cost: 2, defense: 1, color: '#31534c'
  },
  h: {
    id: 'height', name: 'Height', icon: '▲',
    walkable: true, cost: 1, defense: 0, color: '#77755d'
  },
  '~': {
    id: 'water', name: 'Deep water', icon: '≈',
    walkable: false, cost: 99, defense: 0, color: '#244e62'
  },
  '!': {
    id: 'lava', name: 'Cinder fissure', icon: '≈',
    walkable: false, cost: 99, defense: 0, color: '#754435'
  },
  s: {
    id: 'shrine', name: 'Lantern shrine', icon: '✧',
    walkable: true, cost: 1, defense: 0, color: '#536b60'
  },
  '#': {
    id: 'wall', name: 'Basalt wall', icon: '▤',
    walkable: false, cost: 99, defense: 0, color: '#414a50'
  }
};

// The campaign chain the map screen draws: three lanterns, then the crown.
export const CAMPAIGN_CHAIN = [
  {
    title: 'Mosswake Gate',
    subtitle: 'Break the siege beneath the pines.',
    emblem: '♠',
    reward: 'Mosswake’s lantern is rekindled.'
  },
  {
    title: 'The Drowned Steps',
    subtitle: 'Cross the river. Hold the high bridges.',
    emblem: '≈',
    reward: 'The river road burns with light again.'
  },
  {
    title: 'Crown of Cinders',
    subtitle: 'Slay the Regent before the last dawn.',
    emblem: '♜',
    reward: 'The crown is broken. Dawn belongs to everyone.'
  }
];

export const BATTLE_MAPS = [
  {
    ...CAMPAIGN_CHAIN[0],
    rows: [
      '....f....h..',
      '..ff..#.....',
      '......#..f..',
      '..h...#..ff.',
      '....s.......',
      '.ff...~~....',
      '..f...~~.h..',
      '....h.......',
      '............'
    ],
    heroes: [[1, 3], [2, 5], [1, 6], [0, 4], [2, 7]],
    enemies: [
      ['brute', 7, 4], ['spitter', 9, 2], ['stalker', 8, 5],
      ['bulwark', 10, 6], ['spitter', 9, 0], ['brute', 9, 7]
    ]
  },
  {
    ...CAMPAIGN_CHAIN[1],
    rows: [
      '....f.~~..hh',
      '.ff...~~....',
      '......hh....',
      '..#...~~.ff.',
      '..#s..~~....',
      '......~~.h..',
      '..hh........',
      '.ff...~~..f.',
      '......~~....'
    ],
    heroes: [[2, 2], [1, 4], [2, 6], [0, 5], [3, 7]],
    enemies: [
      ['bulwark', 8, 2], ['spitter', 10, 0], ['stalker', 8, 6],
      ['brute', 10, 5], ['spitter', 10, 7], ['stalker', 5, 0], ['brute', 11, 3]
    ]
  },
  {
    ...CAMPAIGN_CHAIN[2],
    rows: [
      '..hh...#....',
      '....!..#..h.',
      '.ff.!!......',
      '.....!..##..',
      '..s.........',
      '...#..!..h..',
      '.h.#.!!.....',
      '...#........',
      '......hh....'
    ],
    heroes: [[2, 3], [1, 4], [2, 5], [0, 4], [2, 7]],
    enemies: [
      ['boss', 10, 4], ['bulwark', 8, 2], ['brute', 8, 7],
      ['spitter', 10, 1], ['stalker', 6, 3], ['stalker', 7, 6], ['brute', 10, 8]
    ]
  }
];

export function terrainForTile(mapIndex, x, y) {
  const glyph = BATTLE_MAPS[mapIndex]?.rows[y]?.[x];
  return TERRAIN[glyph] ?? null;
}
