import { BALANCE, BOARD, DIRECTIONS, clamp, distance, inBounds, tileKey } from './config.js';
import { createRandom, nextRandom, randomInteger } from './rng.js';
import { BATTLE_MAPS, terrainForTile } from './maps.js';
import { HERO_ROSTER, createUnit, createInitialSquad } from './units.js';

export function createCampaign(seed = 7) {
  return { seed, index: 0, squad: createInitialSquad(), completed: [], totalKills: 0 };
}

export function createBattle(mapIndex = 0, squad = createInitialSquad(), seed = 7) {
  const map = BATTLE_MAPS[mapIndex];
  const units = HERO_ROSTER.map((hero, index) => {
    const [x, y] = map.heroes[index];
    const unit = createUnit(hero.classId, 'hero', hero.id, hero.name, x, y, hero.initial);
    const carried = squad.find(member => member.id === hero.id);
    unit.hp = clamp(carried?.hp ?? unit.maxHp, 0, unit.maxHp);
    return unit;
  });
  map.enemies.forEach(([classId, x, y], index) => {
    units.push(createUnit(classId, 'enemy', `e${index}`, null, x, y));
  });
  const order = units.filter(unit => unit.hp > 0)
    .sort((a, b) => b.speed - a.speed || a.id.localeCompare(b.id))
    .map(unit => unit.id);
  const state = {
    mapIndex, seed, random: createRandom(Number(seed) + mapIndex * 997),
    units, order, turnIndex: 0, round: 1, status: 'battle',
    activation: { moved: false, acted: false, origin: null },
    danger: null, events: [], log: [], revision: 0,
    stats: { damage: 0, healing: 0, kills: 0, misses: 0, activations: 0 },
    startingSquad: squad.map(unit => ({ ...unit }))
  };
  addLog(state, `${map.title} — keep every lantern burning.`, 'system');
  beginActivation(state);
  return state;
}

export const terrainAt = (state, x, y) => terrainForTile(state.mapIndex, x, y);
export const livingUnits = (state, team) => state.units.filter(unit => unit.hp > 0 && (!team || unit.team === team));
export const activeUnit = state => state.units.find(unit => unit.id === state.order[state.turnIndex] && unit.hp > 0) || null;
export const unitAt = (state, x, y) => state.units.find(unit => unit.hp > 0 && unit.x === x && unit.y === y) || null;
export const unitById = (state, id) => state.units.find(unit => unit.id === id) || null;

export function addLog(state, text, type = '') {
  state.log.push({ text, type });
  if (state.log.length > 50) state.log.shift();
  state.revision++;
}

export function emitEvent(state, type, data = {}) {
  state.events.push({ type, ...data });
  state.revision++;
}

export function setStatus(state, unit, id, turns, value = 0) {
  if (!unit || unit.hp <= 0) return;
  const old = unit.statuses[id];
  unit.statuses[id] = {
    turns: Math.max(turns, old?.turns || 0),
    value: Math.max(value, old?.value || 0)
  };
  state.revision++;
}

export function movementAllowance(unit) {
  return Math.max(1, unit.move - (unit.statuses.slow ? 2 : 0));
}

export function legalMoves(state, unit, budget = movementAllowance(unit)) {
  const moves = new Map();
  if (!unit || unit.hp <= 0) return moves;
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  moves.set(tileKey(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    if (current.cost !== moves.get(tileKey(current.x, current.y))?.cost) continue;
    for (const direction of DIRECTIONS) {
      const x = current.x + direction.x;
      const y = current.y + direction.y;
      const terrain = terrainAt(state, x, y);
      if (!terrain?.walkable) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.id !== unit.id) continue;
      const cost = current.cost + terrain.cost;
      const key = tileKey(x, y);
      if (cost > budget || (moves.has(key) && moves.get(key).cost <= cost)) continue;
      const node = { x, y, cost, path: [...current.path, { x, y }] };
      moves.set(key, node);
      frontier.push(node);
    }
  }
  return moves;
}

export function hasLineOfSight(state, from, to) {
  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - x);
  const dy = Math.abs(to.y - y);
  const sx = x < to.x ? 1 : -1;
  const sy = y < to.y ? 1 : -1;
  let error = dx - dy;
  while (x !== to.x || y !== to.y) {
    const twice = 2 * error;
    const oldX = x;
    const oldY = y;
    if (twice > -dy) { error -= dy; x += sx; }
    if (twice < dx) { error += dx; y += sy; }
    if (x !== oldX && y !== oldY) {
      if (terrainAt(state, x, oldY)?.id === 'wall' &&
          terrainAt(state, oldX, y)?.id === 'wall') return false;
    }
    if (terrainAt(state, x, y)?.id === 'wall') return false;
  }
  return true;
}

export function effectiveRange(state, unit, position = unit) {
  return unit.range + (unit.range > 1 && terrainAt(state, position.x, position.y)?.id === 'height' ? 1 : 0);
}

export function canAttackFrom(state, attacker, target, position = attacker) {
  if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0 || attacker.team === target.team) return false;
  const length = distance(position, target);
  return length >= attacker.minRange && length <= effectiveRange(state, attacker, position) &&
    (length <= 1 || hasLineOfSight(state, position, target));
}

export function attackTiles(state, unit, position = unit, overrideRange = null) {
  const tiles = [];
  const range = overrideRange ?? effectiveRange(state, unit, position);
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      const tile = { x, y };
      const length = distance(position, tile);
      if (length >= (overrideRange === null ? unit.minRange : 0) && length <= range &&
          terrainAt(state, x, y)?.id !== 'wall' && hasLineOfSight(state, position, tile)) tiles.push(tile);
    }
  }
  return tiles;
}

export function threatTiles(state, enemy) {
  const threat = new Map();
  for (const position of legalMoves(state, enemy).values()) {
    for (const tile of attackTiles(state, enemy, position)) threat.set(tileKey(tile.x, tile.y), tile);
  }
  return [...threat.values()];
}

export function blastTiles(center, radius = 2) {
  const tiles = [];
  for (let y = center.y - radius; y <= center.y + radius; y++) {
    for (let x = center.x - radius; x <= center.x + radius; x++) {
      if (inBounds(x, y) && distance(center, { x, y }) <= radius) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function flankBonus(attacker, target) {
  const dot = (attacker.x - target.x) * target.facing.x + (attacker.y - target.y) * target.facing.y;
  return dot < 0 ? 2 : dot === 0 ? 1 : 0;
}

export function attackForecast(state, attacker, target, options = {}) {
  if (!attacker || !target || target.hp <= 0 || attacker.hp <= 0 || attacker.team === target.team) {
    return { valid: false, reason: 'Choose a living enemy.' };
  }
  const length = distance(attacker, target);
  const maxRange = options.range ?? effectiveRange(state, attacker);
  const valid = length >= (options.ignoreMin ? 0 : attacker.minRange) && length <= maxRange &&
    (length <= 1 || hasLineOfSight(state, attacker, target));
  if (!valid) return { valid: false, reason: hasLineOfSight(state, attacker, target) ? 'Outside weapon range' : 'Wall blocks line of sight' };
  const targetTerrain = terrainAt(state, target.x, target.y);
  const sourceTerrain = terrainAt(state, attacker.x, attacker.y);
  const forest = targetTerrain.id === 'forest';
  const height = sourceTerrain.id === 'height' && attacker.range > 1;
  const flank = flankBonus(attacker, target);
  const reasons = [];
  let hit = attacker.hit;
  let damage = options.power ?? attacker.damage;
  if (forest) { hit -= BALANCE.forestHitPenalty; reasons.push('forest cover −18%'); }
  if (height) { hit += BALANCE.heightHitBonus; damage += BALANCE.heightDamageBonus; reasons.push('height +10% / +2'); }
  if (flank) {
    hit += flank === 2 ? 12 : 7;
    damage += flank === 2 ? 2 : 1;
    if (attacker.classId === 'skirmisher') damage += 2;
    reasons.push(flank === 2 ? 'backstrike' : 'flank');
  }
  if (target.statuses.mark) { damage += BALANCE.markDamage; reasons.push('marked +2'); }
  if (attacker.enraged) damage += 3;
  damage = Math.max(1, damage - target.defense - targetTerrain.defense);
  const shield = target.statuses.shield?.value || 0;
  const minimum = Math.max(0, damage - 1 - shield);
  const maximum = Math.max(0, damage + 1 - shield);
  const counter = !options.noCounter && length <= 1 && !target.statuses.stun &&
    canAttackFrom(state, target, attacker)
    ? { hit: BALANCE.counterChance, damage: Math.max(1, Math.floor(target.damage / 2) - attacker.defense) }
    : null;
  return {
    valid: true, hit: options.guaranteed ? 100 : clamp(hit, BALANCE.minHit, BALANCE.maxHit),
    damage, minimum, maximum, shield, counter, reasons,
    kill: minimum >= target.hp,
    missReason: forest ? 'forest cover' : length > 3 ? 'range & evasion' : 'evasive target'
  };
}

export function applyDamage(state, target, amount, source = null, label = '') {
  if (!target || target.hp <= 0) return 0;
  let remaining = Math.max(0, Math.round(amount));
  const ward = target.statuses.shield;
  if (ward && remaining > 0) {
    const absorbed = Math.min(remaining, ward.value);
    ward.value -= absorbed;
    remaining -= absorbed;
    emitEvent(state, 'ward', { x: target.x, y: target.y, text: `${absorbed} absorbed` });
    if (ward.value <= 0) delete target.statuses.shield;
  }
  const actual = Math.min(target.hp, remaining);
  target.hp -= actual;
  if (source?.team === 'hero') state.stats.damage += actual;
  emitEvent(state, 'hit', { x: target.x, y: target.y, unitId: target.id, amount: actual, label, big: actual >= 9 });
  if (target.hp <= 0) {
    if (target.team === 'enemy') state.stats.kills++;
    emitEvent(state, 'death', { x: target.x, y: target.y, unitId: target.id });
    addLog(state, `${target.name} falls.`, target.team === 'enemy' ? 'good' : 'damage');
    if (state.danger?.ownerId === target.id) state.danger = null;
  }
  if (target.classId === 'boss' && target.hp > 0 && target.hp <= target.maxHp / 2 && !target.enraged) {
    target.enraged = true;
    addLog(state, 'The Regent ENRAGES. Its attacks gain +3 damage.', 'damage');
    emitEvent(state, 'enrage', { x: target.x, y: target.y, text: 'ENRAGED' });
  }
  return actual;
}

export function restoreHealth(state, unit, amount, source = null) {
  if (!unit || unit.hp <= 0) return 0;
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  if (source?.team === 'hero') state.stats.healing += healed;
  if (healed) emitEvent(state, 'heal', { x: unit.x, y: unit.y, amount: healed });
  return healed;
}

function faceTarget(unit, target) {
  const dx = target.x - unit.x;
  const dy = target.y - unit.y;
  unit.facing = Math.abs(dx) >= Math.abs(dy)
    ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
}

function performStrike(state, attacker, target, options = {}) {
  const forecast = attackForecast(state, attacker, target, options);
  if (!forecast.valid) return null;
  emitEvent(state, 'attack', {
    from: { x: attacker.x, y: attacker.y }, to: { x: target.x, y: target.y },
    unitId: attacker.id, ranged: distance(attacker, target) > 1, color: attacker.color
  });
  faceTarget(attacker, target);
  const hit = nextRandom(state.random) * 100 < forecast.hit;
  if (hit) {
    const damage = randomInteger(state.random, Math.max(1, forecast.damage - 1), forecast.damage + 1);
    const actual = applyDamage(state, target, damage, attacker);
    addLog(state, `${attacker.name} → ${target.name}: ${actual} damage${forecast.shield ? ' through ward' : ''}.`, 'damage');
    if (attacker.classId === 'spitter' && target.hp > 0) {
      setStatus(state, target, 'slow', 2);
      addLog(state, `${target.name} is slowed by clinging soot.`);
    }
  } else {
    if (attacker.team === 'hero') state.stats.misses++;
    emitEvent(state, 'miss', { x: target.x, y: target.y, text: `MISS — ${forecast.missReason}` });
    addLog(state, `${attacker.name} misses — ${forecast.missReason}.`);
  }
  if (forecast.counter && target.hp > 0 && attacker.hp > 0) {
    faceTarget(target, attacker);
    if (nextRandom(state.random) * 100 < forecast.counter.hit) {
      applyDamage(state, attacker, forecast.counter.damage, target, 'COUNTER');
      addLog(state, `${target.name} counters for ${forecast.counter.damage}.`, 'damage');
    } else {
      emitEvent(state, 'miss', { x: attacker.x, y: attacker.y, text: 'COUNTER MISSED — evasion' });
      addLog(state, `${target.name}'s counter misses — evasion.`);
    }
  }
  return { hit, forecast };
}

export function moveUnit(state, unit, x, y) {
  if (state.status !== 'battle' || activeUnit(state)?.id !== unit?.id ||
      state.activation.moved || state.activation.acted) return false;
  const destination = legalMoves(state, unit).get(tileKey(x, y));
  if (!destination || destination.cost === 0) return false;
  state.activation.origin = { x: unit.x, y: unit.y, facing: { ...unit.facing } };
  state.activation.moved = true;
  faceTarget(unit, destination);
  unit.x = x;
  unit.y = y;
  emitEvent(state, 'move', { unitId: unit.id, path: destination.path });
  return true;
}

export function undoMove(state) {
  const unit = activeUnit(state);
  const origin = state.activation.origin;
  if (!unit || unit.team !== 'hero' || !origin || state.activation.acted || state.status !== 'battle') return false;
  unit.x = origin.x;
  unit.y = origin.y;
  unit.facing = origin.facing;
  state.activation.moved = false;
  state.activation.origin = null;
  addLog(state, `${unit.name} reconsiders the move.`);
  return true;
}

export function applyAttack(state, attacker, target) {
  if (state.status !== 'battle' || activeUnit(state)?.id !== attacker?.id || state.activation.acted) return false;
  if (!canAttackFrom(state, attacker, target)) return false;
  state.activation.acted = true;
  performStrike(state, attacker, target);
  checkOutcome(state);
  state.revision++;
  return true;
}

export function abilityTargetInfo(state, unit, targetTile) {
  if (!unit?.ability || !targetTile || unit.hp <= 0) return { valid: false, reason: 'No class ability.' };
  if (unit.cooldown > 0) return { valid: false, reason: `Ready in ${unit.cooldown} activation${unit.cooldown === 1 ? '' : 's'}.` };
  if (!inBounds(targetTile.x, targetTile.y)) return { valid: false, reason: 'Choose a board tile.' };
  const ability = unit.ability;
  const target = unitAt(state, targetTile.x, targetTile.y);
  if (ability.id === 'slipknife') {
    if (!target || target.team === unit.team) return { valid: false, reason: 'Choose an enemy.' };
    const landings = [...legalMoves(state, unit, ability.range).values()]
      .filter(tile => distance(tile, target) === 1);
    landings.sort((a, b) => {
      const aFlank = flankBonus(a, target);
      const bFlank = flankBonus(b, target);
      return bFlank - aFlank || a.cost - b.cost;
    });
    return landings.length ? { valid: true, target, landing: landings[0] } : { valid: false, reason: 'No clear dash route.' };
  }
  if (distance(unit, targetTile) > ability.range) return { valid: false, reason: 'Outside ability range.' };
  if (!hasLineOfSight(state, unit, targetTile)) return { valid: false, reason: 'Wall blocks line of sight.' };
  if (ability.target === 'enemy' && (!target || target.team === unit.team)) return { valid: false, reason: 'Choose an enemy.' };
  if (ability.target === 'ally' && (!target || target.team !== unit.team)) return { valid: false, reason: 'Choose a living ally.' };
  if (terrainAt(state, targetTile.x, targetTile.y)?.id === 'wall') return { valid: false, reason: 'Choose open ground.' };
  return { valid: true, target, tiles: ability.radius ? blastTiles(targetTile, ability.radius) : [targetTile] };
}

export function applyAbility(state, unit, targetTile) {
  if (state.status !== 'battle' || activeUnit(state)?.id !== unit?.id || state.activation.acted) return false;
  const info = abilityTargetInfo(state, unit, targetTile);
  if (!info.valid) return false;
  const ability = unit.ability;
  unit.cooldown = ability.cooldown;
  state.activation.acted = true;
  addLog(state, `${unit.name} uses ${ability.name}.`, 'system');
  if (ability.id === 'kindle') {
    const healed = restoreHealth(state, info.target, 10, unit);
    setStatus(state, info.target, 'shield', 3, 5);
    addLog(state, `${info.target.name}: +${healed} HP, ward absorbs 5.`, 'good');
    emitEvent(state, 'ward', { x: info.target.x, y: info.target.y, text: 'WARD +5' });
  } else if (ability.id === 'sunburst') {
    emitEvent(state, 'blast', { tiles: info.tiles, x: targetTile.x, y: targetTile.y });
    for (const tile of info.tiles) {
      const target = unitAt(state, tile.x, tile.y);
      if (target && target.team !== unit.team) {
        const damage = Math.max(1, 6 - target.defense - terrainAt(state, tile.x, tile.y).defense + (target.statuses.mark ? 2 : 0));
        applyDamage(state, target, damage, unit, 'SUNBURST');
        setStatus(state, target, 'burn', 3);
        addLog(state, `${target.name} takes ${damage} and burns for 3 turns.`, 'damage');
      }
    }
  } else if (ability.id === 'eruption') {
    state.danger = {
      ownerId: unit.id, center: { ...targetTile }, tiles: info.tiles,
      damage: unit.enraged ? 10 : 8
    };
    emitEvent(state, 'warning', { x: targetTile.x, y: targetTile.y, text: 'ERUPTION NEXT REGENT TURN' });
    addLog(state, 'Crown of ruin: leave the red tiles before the Regent returns!', 'damage');
  } else if (ability.id === 'slipknife') {
    const origin = { x: unit.x, y: unit.y };
    unit.x = info.landing.x;
    unit.y = info.landing.y;
    emitEvent(state, 'move', { unitId: unit.id, path: info.landing.path.length > 1 ? info.landing.path : [origin, origin] });
    performStrike(state, unit, info.target, { power: unit.damage + 3, range: 1, noCounter: true });
  } else if (ability.id === 'signal') {
    const result = performStrike(state, unit, info.target, {
      power: unit.damage - 1, range: ability.range, ignoreMin: true, noCounter: true
    });
    if (result?.hit) {
      setStatus(state, info.target, 'mark', 3);
      addLog(state, `${info.target.name} is marked: incoming damage +2.`, 'good');
    }
  } else if (ability.id === 'shieldbreak') {
    const result = performStrike(state, unit, info.target, { power: unit.damage + 2, noCounter: true });
    if (result?.hit && info.target.hp > 0) {
      const target = info.target;
      setStatus(state, target, 'stun', 1);
      const dx = Math.sign(target.x - unit.x);
      const dy = Math.sign(target.y - unit.y);
      const x = target.x + dx;
      const y = target.y + dy;
      if (terrainAt(state, x, y)?.walkable && !unitAt(state, x, y)) {
        const path = [{ x: target.x, y: target.y }, { x, y }];
        target.x = x;
        target.y = y;
        emitEvent(state, 'move', { unitId: target.id, path });
      }
      addLog(state, `${target.name} is stunned and driven back.`, 'good');
    }
  }
  checkOutcome(state);
  state.revision++;
  return true;
}

export function waitActivation(state) {
  const unit = activeUnit(state);
  if (state.status !== 'battle' || !unit || state.activation.acted) return false;
  state.activation.acted = true;
  addLog(state, `${unit.name} holds position.`);
  return true;
}

function resolveRegentTelegraph(state, unit) {
  if (state.danger?.ownerId !== unit.id) return;
  const danger = state.danger;
  state.danger = null;
  emitEvent(state, 'blast', { ...danger, x: danger.center.x, y: danger.center.y });
  let victims = 0;
  for (const tile of danger.tiles) {
    const target = unitAt(state, tile.x, tile.y);
    if (target?.team === 'hero') {
      applyDamage(state, target, danger.damage, unit, 'ERUPTION');
      setStatus(state, target, 'burn', 2);
      victims++;
    }
  }
  addLog(state, victims ? `Crown of ruin erupts: ${victims} keeper${victims === 1 ? '' : 's'} caught.` : 'Crown of ruin erupts into empty ground. Well read.', victims ? 'damage' : 'good');
  checkOutcome(state);
}

function beginActivation(state) {
  const unit = activeUnit(state);
  if (!unit) return false;
  state.activation = { moved: false, acted: false, origin: null };
  unit.cooldown = Math.max(0, unit.cooldown - 1);
  resolveRegentTelegraph(state, unit);
  if (state.status !== 'battle') return false;
  const stunned = Boolean(unit.statuses.stun);
  if (unit.statuses.burn) {
    applyDamage(state, unit, BALANCE.burnDamage, null, 'BURN');
    addLog(state, `${unit.name} suffers ${BALANCE.burnDamage} burn damage.`, 'damage');
  }
  for (const [id, status] of Object.entries(unit.statuses)) {
    status.turns--;
    if (status.turns <= 0) delete unit.statuses[id];
  }
  checkOutcome(state);
  if (state.status !== 'battle' || unit.hp <= 0) return false;
  if (terrainAt(state, unit.x, unit.y).id === 'shrine') {
    const healed = restoreHealth(state, unit, BALANCE.shrineHeal);
    if (healed) addLog(state, `Lantern shrine restores ${unit.name}: +${healed} HP.`, 'good');
  }
  if (stunned) {
    addLog(state, `${unit.name} is stunned — activation lost.`, 'system');
    emitEvent(state, 'stun', { x: unit.x, y: unit.y, text: 'STUNNED' });
    return false;
  }
  state.revision++;
  return true;
}

export function advanceTurn(state) {
  if (state.status !== 'battle') return;
  state.stats.activations++;
  for (let attempts = 0; attempts < state.order.length * 3; attempts++) {
    state.turnIndex++;
    if (state.turnIndex >= state.order.length) {
      state.turnIndex = 0;
      state.round++;
      addLog(state, `Round ${state.round} — the lanterns endure.`, 'system');
    }
    if (!activeUnit(state)) continue;
    if (beginActivation(state)) return;
    if (state.status !== 'battle') return;
  }
  checkOutcome(state);
}

export function checkOutcome(state) {
  if (state.status !== 'battle') return state.status;
  const heroes = livingUnits(state, 'hero');
  const enemies = livingUnits(state, 'enemy');
  const boss = state.units.find(unit => unit.classId === 'boss');
  if (!heroes.length) state.status = 'defeat';
  else if (!enemies.length || (boss && boss.hp <= 0)) state.status = 'victory';
  if (state.status !== 'battle') {
    state.danger = null;
    addLog(state, state.status === 'victory' ? 'Battle won. The light remains.' : 'Every lantern has fallen.', 'system');
    emitEvent(state, state.status, {});
  }
  return state.status;
}

export function recoverSquad(state) {
  return state.units.filter(unit => unit.team === 'hero').map(unit => ({
    id: unit.id, classId: unit.classId, name: unit.name, initial: unit.initial,
    maxHp: unit.maxHp,
    hp: unit.hp > 0 ? Math.min(unit.maxHp, unit.hp + BALANCE.recoveryHeal) : BALANCE.reviveHealth
  }));
}
