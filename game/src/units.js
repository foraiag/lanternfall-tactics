// LANTERNFALL unit tables: five keeper classes whose abilities combine
// (mark -> blast, stun -> flank, ward -> hold), five ash-side kinds, and
// the status vocabulary both sides share. Balance lives here and in
// config.js; engine.js only reads these tables.
export const HERO_CLASSES = {
  vanguard: {
    label: 'Shieldbearer', symbol: '▣', color: '#91cbd8',
    hp: 29, move: 4, minRange: 1, range: 1,
    damage: 8, hit: 90, defense: 2, speed: 8,
    ability: {
      id: 'shieldbreak', name: 'Shieldbreak', cooldown: 3, range: 1,
      target: 'enemy', description: 'Strike +2 • push • stun 1 turn'
    }
  },
  ranger: {
    label: 'Waywatcher', symbol: '➶', color: '#a9da8b',
    hp: 22, move: 4, minRange: 2, range: 6,
    damage: 7, hit: 87, defense: 0, speed: 11,
    ability: {
      id: 'signal', name: 'Signal arrow', cooldown: 2, range: 7,
      target: 'enemy', description: 'Piercing shot • mark: +2 damage taken'
    }
  },
  pyro: {
    label: 'Firecaller', symbol: '✦', color: '#ffb477',
    hp: 21, move: 4, minRange: 1, range: 4,
    damage: 6, hit: 88, defense: 0, speed: 9,
    ability: {
      id: 'sunburst', name: 'Sunburst', cooldown: 3, range: 5, radius: 2,
      target: 'tile', description: '13-tile blast • 6 damage • burn 3'
    }
  },
  warden: {
    label: 'Dawnmender', symbol: '✚', color: '#89e2cf',
    hp: 25, move: 4, minRange: 1, range: 3,
    damage: 5, hit: 92, defense: 1, speed: 7,
    ability: {
      id: 'kindle', name: 'Kindle ward', cooldown: 2, range: 4,
      target: 'ally', description: 'Restore 10 HP • absorb 5 damage'
    }
  },
  skirmisher: {
    label: 'Kniferunner', symbol: 'ϟ', color: '#c2acff',
    hp: 22, move: 6, minRange: 1, range: 1,
    damage: 7, hit: 92, defense: 0, speed: 13,
    ability: {
      id: 'slipknife', name: 'Slipknife', cooldown: 3, range: 7,
      target: 'enemy', description: 'Dash beside enemy • strike +3'
    }
  }
};

export const ENEMY_CLASSES = {
  brute: {
    label: 'Ash mauler', symbol: '◆', color: '#e89480',
    hp: 17, move: 3, minRange: 1, range: 1,
    damage: 6, hit: 80, defense: 0, speed: 6
  },
  spitter: {
    label: 'Soot spitter', symbol: '※', color: '#dbbc73',
    hp: 14, move: 3, minRange: 2, range: 5,
    damage: 5, hit: 80, defense: 0, speed: 9
  },
  stalker: {
    label: 'Gloam hound', symbol: 'ϟ', color: '#d29cba',
    hp: 15, move: 6, minRange: 1, range: 1,
    damage: 5, hit: 86, defense: 0, speed: 12
  },
  bulwark: {
    label: 'Iron mourner', symbol: '▣', color: '#b7a8a1',
    hp: 24, move: 2, minRange: 1, range: 1,
    damage: 7, hit: 83, defense: 3, speed: 4
  },
  boss: {
    label: 'Cinder Regent', symbol: '♜', color: '#ffb373',
    hp: 42, move: 3, minRange: 1, range: 2,
    damage: 8, hit: 88, defense: 1, speed: 10,
    ability: {
      id: 'eruption', name: 'Crown of ruin', cooldown: 3, range: 6, radius: 2,
      target: 'tile', description: 'Telegraph an eruption • enrages at half HP'
    }
  }
};

export const HERO_ROSTER = [
  { id: 'h0', classId: 'vanguard', name: 'Bram', initial: 'B' },
  { id: 'h1', classId: 'ranger', name: 'Iris', initial: 'I' },
  { id: 'h2', classId: 'pyro', name: 'Sol', initial: 'S' },
  { id: 'h3', classId: 'warden', name: 'Mara', initial: 'M' },
  { id: 'h4', classId: 'skirmisher', name: 'Nyx', initial: 'N' }
];

export const STATUS_DEFINITIONS = {
  burn: { label: 'Burn', icon: 'B', color: '#ffad74' },
  mark: { label: 'Marked', icon: 'M', color: '#ffd77c' },
  shield: { label: 'Ward', icon: 'W', color: '#8ce7e1' },
  stun: { label: 'Stun', icon: '!', color: '#e3c2ff' },
  slow: { label: 'Slow', icon: 'S', color: '#a3c8ff' }
};

export function createUnit(classId, team, id, name, x, y, initial) {
  const def = (team === 'hero' ? HERO_CLASSES : ENEMY_CLASSES)[classId];
  return {
    ...def,
    ability: def.ability ? { ...def.ability } : null,
    id,
    classId,
    team,
    name: name || def.label,
    initial: initial || def.label[0],
    maxHp: def.hp,
    hp: def.hp,
    x,
    y,
    facing: team === 'hero' ? { x: 1, y: 0 } : { x: -1, y: 0 },
    cooldown: 0,
    statuses: {},
    enraged: false
  };
}

export function createInitialSquad() {
  return HERO_ROSTER.map((hero) => ({
    ...hero,
    hp: HERO_CLASSES[hero.classId].hp,
    maxHp: HERO_CLASSES[hero.classId].hp
  }));
}

export function describeStatuses(unit) {
  return Object.entries(unit.statuses).map(([id, status]) => {
    const def = STATUS_DEFINITIONS[id];
    const ward = id === 'shield' ? ` · ${status.value} HP` : '';
    return `${def.label} ${status.turns}${ward}`;
  });
}
