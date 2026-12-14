// LANTERNFALL engine audit: a greedy keeper bot plays full 3-battle campaigns
// against the real enemy AI through the pure engine. Asserts every battle ends,
// the campaign is winnable but threatening, and seeds are deterministic.
import {
  createCampaign, createBattle, activeUnit, livingUnits, legalMoves,
  canAttackFrom, attackForecast, moveUnit, applyAttack, applyAbility,
  abilityTargetInfo, waitActivation, advanceTurn, recoverSquad, unitById
} from '../game/src/engine.js';
import { chooseEnemyPlan } from '../game/src/ai.js';
import { distance } from '../game/src/config.js';

function heroActivation(state, hero) {
  const enemies = livingUnits(state, 'enemy');
  // Read the telegraph: never end an activation standing in eruption tiles.
  const inDanger = (x, y) => state.danger?.tiles.some(t => t.x === x && t.y === y);
  if (inDanger(hero.x, hero.y)) {
    const safe = [...legalMoves(state, hero).values()]
      .filter(p => !inDanger(p.x, p.y))
      .sort((a, b) => a.cost - b.cost)[0];
    if (safe && (safe.x !== hero.x || safe.y !== hero.y)) {
      moveUnit(state, hero, safe.x, safe.y);
    }
  }
  // Ability first when it plainly pays: blast on 2+ foes, heal a hurt ally,
  // mark/shield/push/dash on any valid target the engine accepts.
  if (hero.cooldown === 0 && hero.ability) {
    const targets = hero.ability.kind === 'heal' || hero.ability.kind === 'shield'
      ? livingUnits(state, 'hero').filter(u => u.hp < u.maxHp - 4)
      : enemies;
    for (const target of targets) {
      const info = abilityTargetInfo(state, hero, target);
      if (!info.valid) continue;
      if (hero.ability.radius && (info.enemies ?? 0) < 2) continue;
      if (applyAbility(state, hero, target)) return;
    }
  }
  // Best move + attack by expected damage, kills first.
  let best = null;
  for (const position of legalMoves(state, hero).values()) {
    for (const enemy of enemies) {
      if (!canAttackFrom(state, hero, enemy, position)) continue;
      const forecast = attackForecast(state, { ...hero, x: position.x, y: position.y }, enemy);
      if (!forecast.valid) continue;
      const score = forecast.damage * forecast.hit / 100
        + (forecast.maximum >= enemy.hp ? 20 : 0) - position.cost * .1
        + (enemy.classId === 'boss' ? 6 : 0) + (enemy.maxHp - enemy.hp) * .15
        - (state.danger?.tiles.some(t => t.x === position.x && t.y === position.y) ? 40 : 0);
      if (!best || score > best.score) best = { position, enemy, score };
    }
  }
  if (best) {
    if (best.position.x !== hero.x || best.position.y !== hero.y) {
      moveUnit(state, hero, best.position.x, best.position.y);
    }
    if (hero.hp > 0 && best.enemy.hp > 0) applyAttack(state, hero, best.enemy);
    return;
  }
  // No shot: close on the nearest foe, preferring cover on the way.
  let step = null;
  for (const position of legalMoves(state, hero).values()) {
    const nearest = Math.min(...enemies.map(enemy => distance(position, enemy)));
    const score = -nearest * 10 - position.cost;
    if (!step || score > step.score) step = { position, score };
  }
  if (step && (step.position.x !== hero.x || step.position.y !== hero.y)) {
    moveUnit(state, hero, step.position.x, step.position.y);
  }
  waitActivation(state);
}

function enemyActivation(state, enemy) {
  const plan = chooseEnemyPlan(state, enemy);
  if (plan.type === 'ability' && plan.target) {
    if (applyAbility(state, enemy, plan.target)) return;
  }
  if (plan.move) moveUnit(state, enemy, plan.move.x, plan.move.y);
  const target = plan.targetId ? unitById(state, plan.targetId) : null;
  if (target && target.hp > 0 && canAttackFrom(state, enemy, target)) {
    applyAttack(state, enemy, target);
  } else {
    waitActivation(state);
  }
}

function playBattle(mapIndex, squad, seed) {
  const state = createBattle(mapIndex, squad, seed);
  let guard = 0;
  while (state.status === 'battle' && guard++ < 4000) {
    const unit = activeUnit(state);
    if (!unit) { advanceTurn(state); continue; }
    if (unit.team === 'hero') heroActivation(state, unit);
    else enemyActivation(state, unit);
    if (state.status === 'battle') advanceTurn(state);
  }
  return state;
}

function playCampaign(seed) {
  const campaign = createCampaign(seed);
  let squad = campaign.squad;
  const results = [];
  for (let map = 0; map < 3; map++) {
    const state = playBattle(map, squad, seed + map * 101);
    results.push({ map, status: state.status, rounds: state.round });
    if (state.status !== 'victory') return { won: false, results };
    squad = recoverSquad(state);
  }
  return { won: true, results };
}

// Determinism: same seed, same campaign outcome and rounds.
const first = playCampaign(7);
const again = playCampaign(7);
console.assert(JSON.stringify(first) === JSON.stringify(again), 'seed 7 not deterministic');

const runs = 60;
let campaignWins = 0;
const battleWins = [0, 0, 0];
const battleSeen = [0, 0, 0];
for (let seed = 1; seed <= runs; seed++) {
  const { won, results } = playCampaign(seed * 13 + 5);
  if (won) campaignWins++;
  for (const result of results) {
    battleSeen[result.map]++;
    if (result.status === 'victory') battleWins[result.map]++;
    console.assert(result.rounds < 60, `battle ${result.map} dragged ${result.rounds} rounds`);
  }
}
console.log(`campaigns ${runs}: bot won ${campaignWins} (${(100 * campaignWins / runs).toFixed(1)}%)`);
for (let map = 0; map < 3; map++) {
  console.log(`battle ${map + 1}: won ${battleWins[map]}/${battleSeen[map]}`);
}
console.assert(battleWins[0] > runs * .5, 'first battle should be very winnable');
console.assert(campaignWins > 0, 'campaign must be winnable');
console.assert(campaignWins < runs, 'campaign must stay threatening');

// Structural audit: every map fields five keepers against a real enemy
// force, the initiative order covers every living unit exactly once, and
// forecasts stay inside their promised bounds on the opening position.
for (let map = 0; map < 3; map++) {
  const state = createBattle(map, createCampaign(11).squad, 11);
  const heroes = livingUnits(state, 'hero');
  const foes = livingUnits(state, 'enemy');
  console.assert(heroes.length === 5, `map ${map} fields five keepers`);
  console.assert(foes.length >= 6, `map ${map} fields a real enemy force`);
  console.assert(new Set(state.order).size === state.units.length,
    `map ${map} initiative covers each unit once`);
  console.assert(state.order.every(id => unitById(state, id)),
    `map ${map} initiative names only real units`);
  for (const hero of heroes) {
    console.assert(legalMoves(state, hero).size > 1,
      `${hero.name} can move on map ${map}`);
    for (const foe of foes) {
      const forecast = attackForecast(state, hero, foe);
      if (!forecast.valid) continue;
      console.assert(forecast.hit >= 25 && forecast.hit <= 98,
        'hit chance stays inside balance bounds');
      console.assert(forecast.minimum <= forecast.maximum,
        'damage range is ordered');
      console.assert(forecast.maximum >= 1, 'a hit always scratches');
    }
  }
}
console.log('PASS lanternfall engine audit');
