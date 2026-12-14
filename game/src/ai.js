// LANTERNFALL enemy AI: one readable plan per activation. Enemies advance
// on the keepers, prefer wounded and flanked targets, take cover and high
// ground when it is free, ranged foes keep their distance, and the Regent
// telegraphs eruptions over clustered keepers.
import { distance } from './config.js';
import {
  livingUnits, legalMoves, canAttackFrom, terrainAt, attackForecast,
  abilityTargetInfo, blastTiles, flankBonus
} from './engine.js';

// How good a shot at `target` looks from `position`: expected damage,
// finishing blows, and flank angles all pull the enemy's aim.
function shotValue(state, enemy, target, position) {
  const ghost = { ...enemy, x: position.x, y: position.y };
  const forecast = attackForecast(state, ghost, target);
  if (!forecast.valid) return -1000;
  const expected = forecast.damage * forecast.hit / 100;
  const finishing = forecast.maximum >= target.hp ? 15 : 0;
  const wounded = (target.maxHp - target.hp) * .6;
  return expected * 2 + wounded + finishing + flankBonus(ghost, target) * 3;
}

// The Regent erupts where the blast catches the most keepers.
function eruptionCenter(state, boss, heroes) {
  let best = null;
  for (const hero of heroes) {
    if (!abilityTargetInfo(state, boss, hero).valid) continue;
    const tiles = blastTiles(hero, 2);
    const caught = heroes.filter(
      (h) => tiles.some((t) => t.x === h.x && t.y === h.y)).length;
    const score = caught * 12 + (hero.maxHp - hero.hp) * .2;
    if (!best || score > best.score) best = { x: hero.x, y: hero.y, score };
  }
  return best;
}

function groundBonus(enemy, terrain, position, heroes) {
  let bonus = 0;
  if (terrain.id === 'forest') bonus += 3;
  if (terrain.id === 'height' && enemy.range > 1) bonus += 5;
  if (terrain.id === 'shrine' && enemy.hp < enemy.maxHp) bonus += 4;
  if (enemy.range > 2) {
    // Spitters hate melee: reward a firing pocket, punish being crowded.
    const nearest = Math.min(...heroes.map((hero) => distance(position, hero)));
    bonus += nearest >= 3 && nearest <= enemy.range
      ? 7 : -Math.max(0, 3 - nearest) * 5;
  }
  return bonus;
}

export function chooseEnemyPlan(state, enemy) {
  const heroes = livingUnits(state, 'hero');
  if (!heroes.length || !enemy || enemy.hp <= 0) return { type: 'wait' };
  if (enemy.classId === 'boss' && enemy.cooldown === 0) {
    const center = eruptionCenter(state, enemy, heroes);
    if (center) return { type: 'ability', target: { x: center.x, y: center.y } };
  }
  let best = null;
  for (const position of legalMoves(state, enemy).values()) {
    const inReach = heroes.filter(
      (hero) => canAttackFrom(state, enemy, hero, position));
    let target = null;
    let score;
    if (inReach.length) {
      target = inReach.sort(
        (a, b) => shotValue(state, enemy, b, position)
          - shotValue(state, enemy, a, position))[0];
      score = 30 + shotValue(state, enemy, target, position);
    } else {
      const nearest = Math.min(...heroes.map((hero) => distance(position, hero)));
      score = -nearest * 3;
    }
    score += groundBonus(enemy, terrainAt(state, position.x, position.y), position, heroes);
    score -= position.cost * .13;
    if (!best || score > best.score) best = { position, target, score };
  }
  const moved = best
    && (best.position.x !== enemy.x || best.position.y !== enemy.y);
  return {
    type: 'attack',
    move: moved ? { x: best.position.x, y: best.position.y } : null,
    targetId: best?.target?.id ?? null
  };
}

// After moving, re-pick the best target actually in reach from here.
export function chooseEnemyTarget(state, enemy) {
  const reachable = livingUnits(state, 'hero')
    .filter((hero) => canAttackFrom(state, enemy, hero));
  reachable.sort(
    (a, b) => shotValue(state, enemy, b, enemy) - shotValue(state, enemy, a, enemy));
  return reachable[0] ?? null;
}
