// LANTERNFALL shell: owns app state and timing, wires input to the pure
// engine, schedules enemy activations with readable pauses, and drives the
// render/HUD loop. Rules live in engine.js; this file only conducts.
import { clamp, tileKey } from './config.js';
import {
  createCampaign, createBattle, activeUnit, unitById, unitAt, livingUnits,
  moveUnit, undoMove, applyAttack, applyAbility, advanceTurn,
  waitActivation, abilityTargetInfo, recoverSquad
} from './engine.js';
import { chooseEnemyPlan, chooseEnemyTarget } from './ai.js';
import { createEffects, consumeEffectEvent, updateEffects } from './fx.js';
import { createAudio } from './audio.js';
import { renderBoard } from './render.js';
import { updateHud } from './hud.js';
import { installInput } from './input.js';
import { stageScreenshot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedValue = Number(params.get('seed') ?? 7);
const seed = Number.isFinite(seedValue) ? seedValue >>> 0 : 7;
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const app = {
  campaign: createCampaign(seed),
  battle: null,
  screen: 'title',
  selectedId: 'h4',
  cursor: { x: 2, y: 7 },
  hover: null,
  mode: 'attack',
  help: false,
  audio: createAudio(),
  effects: createEffects(),
  busy: false,
  busyUntil: 0,
  pending: null,
  enemyDue: null,
  notice: '',
  noticeUntil: 0,
  dirty: true,
  threatCache: null
};
app.battle = createBattle(0, app.campaign.squad, seed);
app.battle.events = [];
stageScreenshot(app, params.get('shot'));

const redraw = () => { app.dirty = true; };

function notify(text) {
  app.notice = text;
  app.noticeUntil = performance.now() + 2200;
  redraw();
}

function focusActingUnit() {
  const unit = activeUnit(app.battle);
  app.selectedId = unit?.id ?? null;
  if (unit) app.cursor = { x: unit.x, y: unit.y };
  app.hover = null;
  app.mode = 'attack';
  app.threatCache = null;
  redraw();
}

function clearTiming() {
  app.pending = null;
  app.enemyDue = null;
  app.busyUntil = 0;
  app.busy = false;
  app.notice = '';
  app.effects = createEffects();
}

function startBattle(retry = false) {
  const index = retry ? app.battle.mapIndex : app.campaign.index;
  const squad = retry ? app.battle.startingSquad : app.campaign.squad;
  app.battle = createBattle(index, squad, app.campaign.seed);
  app.screen = 'battle';
  clearTiming();
  focusActingUnit();
}

const SOUNDING = new Set([
  'move', 'attack', 'hit', 'miss', 'death',
  'heal', 'ward', 'blast', 'warning', 'victory', 'defeat'
]);

function drainEvents(now) {
  const events = app.battle.events.splice(0);
  for (const event of events) {
    const span = consumeEffectEvent(app.effects, event, now);
    if (event.type === 'move') app.busyUntil = Math.max(app.busyUntil, now + span);
    if (SOUNDING.has(event.type)) app.audio.play(event.type);
  }
  if (events.length) redraw();
}

// An action landed: let its feedback play, then advance the initiative.
function settle(now) {
  drainEvents(now);
  app.busyUntil = Math.max(app.busyUntil, now + 620);
  app.pending = { type: 'advance', at: app.busyUntil };
  app.busy = true;
  redraw();
}

function keeperTurnOpen() {
  return app.screen === 'battle' && !app.help && !app.busy && !app.pending
    && app.battle.status === 'battle'
    && activeUnit(app.battle)?.team === 'hero';
}

function clickTile(tile) {
  if (app.help || app.screen !== 'battle') return;
  app.cursor = { ...tile };
  app.hover = { ...tile };
  const occupant = unitAt(app.battle, tile.x, tile.y);
  if (!keeperTurnOpen()) {
    if (occupant) { app.selectedId = occupant.id; redraw(); }
    return;
  }
  const state = app.battle;
  const unit = activeUnit(state);
  app.selectedId = unit.id;
  const now = performance.now();
  if (app.mode === 'ability') {
    const info = abilityTargetInfo(state, unit, tile);
    if (!info.valid) notify(info.reason);
    else if (applyAbility(state, unit, tile)) settle(now);
    return;
  }
  if (occupant?.team === 'hero') {
    app.selectedId = occupant.id;
    app.audio.play('select');
    redraw();
    return;
  }
  if (occupant?.team === 'enemy' && app.mode !== 'move') {
    if (applyAttack(state, unit, occupant)) settle(now);
    else notify('No clear attack. Move into range or use an ability.');
    return;
  }
  if (!occupant) {
    if (moveUnit(state, unit, tile.x, tile.y)) {
      drainEvents(now);
      app.busy = app.busyUntil > now;
      redraw();
    } else {
      notify(state.activation.moved
        ? 'Move committed. Attack, use an ability, or undo.'
        : 'That tile is blocked or beyond your movement.');
    }
  }
}

function setMode(mode) {
  if (!keeperTurnOpen()) return;
  const unit = activeUnit(app.battle);
  if (mode === 'ability' && (!unit.ability || unit.cooldown > 0)) {
    notify(`Ability ready in ${unit.cooldown} activation${unit.cooldown === 1 ? '' : 's'}.`);
    return;
  }
  app.selectedId = unit.id;
  app.mode = mode;
  app.audio.play('select');
  redraw();
}

function toggleHelp() {
  app.help = !app.help;
  redraw();
}

function inspect(id) {
  const unit = unitById(app.battle, id);
  if (!unit || unit.hp <= 0) return;
  app.selectedId = id;
  app.cursor = { x: unit.x, y: unit.y };
  app.hover = { ...app.cursor };
  app.audio.play('select');
  redraw();
}

function confirmKey() {
  if (app.screen === 'title') handleAction('start');
  else if (app.screen === 'map') handleAction('launch');
  else if (app.screen === 'result') {
    handleAction(app.battle.status === 'defeat' ? 'retry'
      : app.battle.mapIndex === 2 ? 'title' : 'next');
  } else clickTile(app.cursor);
}

function handleAction(action, id) {
  if (action === 'mute') { app.audio.toggle(); redraw(); return; }
  if (action === 'help') { toggleHelp(); return; }
  if (action === 'cancel') {
    if (app.help) toggleHelp();
    else if (app.screen === 'battle' && app.mode !== 'attack') {
      app.mode = 'attack';
      app.selectedId = activeUnit(app.battle)?.id;
      redraw();
    } else toggleHelp();
    return;
  }
  if (app.help) return;
  if (action === 'confirm') { confirmKey(); return; }
  if (action === 'start' && app.screen === 'title') {
    app.campaign = createCampaign(seed);
    app.screen = 'map';
    clearTiming();
    redraw();
    return;
  }
  if (action === 'title' && app.screen === 'result') {
    app.screen = 'title';
    clearTiming();
    redraw();
    return;
  }
  if (action === 'launch' && app.screen === 'map') { startBattle(); return; }
  if (action === 'retry' && app.screen === 'result'
      && app.battle.status === 'defeat') {
    startBattle(true);
    return;
  }
  if (action === 'next' && app.screen === 'result'
      && app.battle.status === 'victory' && app.battle.mapIndex < 2) {
    app.campaign.squad = recoverSquad(app.battle);
    app.campaign.completed.push(app.battle.mapIndex);
    app.campaign.totalKills += app.battle.stats.kills;
    app.campaign.index = app.battle.mapIndex + 1;
    app.screen = 'map';
    clearTiming();
    redraw();
    return;
  }
  if (app.screen !== 'battle') return;
  if (action === 'inspect') { inspect(id); return; }
  if (action === 'cycle') {
    const heroes = livingUnits(app.battle, 'hero');
    const at = heroes.findIndex((unit) => unit.id === app.selectedId);
    const next = heroes[(at + 1) % heroes.length];
    if (next) inspect(next.id);
    return;
  }
  if (action === 'attack-mode') { setMode('attack'); return; }
  if (action === 'ability-mode') { setMode('ability'); return; }
  if (action === 'move-mode') { setMode('move'); return; }
  if (!keeperTurnOpen()) return;
  if (action === 'undo') {
    if (undoMove(app.battle)) {
      app.effects.motions.clear();
      focusActingUnit();
      app.audio.play('select');
    } else notify('Only an uncommitted move can be undone.');
  }
  if (action === 'wait' && waitActivation(app.battle)) settle(performance.now());
}

function hoverTile(tile) {
  if (app.screen !== 'battle' || app.help) return;
  const before = app.hover ? tileKey(app.hover.x, app.hover.y) : '';
  const after = tile ? tileKey(tile.x, tile.y) : '';
  if (before === after) return;
  app.hover = tile;
  if (tile) app.cursor = { ...tile };
  redraw();
}

function moveCursor(dx, dy) {
  if (app.screen !== 'battle' || app.help) return;
  app.cursor = {
    x: clamp(app.cursor.x + dx, 0, 11),
    y: clamp(app.cursor.y + dy, 0, 8)
  };
  app.hover = { ...app.cursor };
  redraw();
}

// Enemy activation, part one: walk the plan's move, pause, then strike.
function beginEnemyTurn(now) {
  const enemy = activeUnit(app.battle);
  if (!enemy || enemy.team !== 'enemy') return;
  const plan = chooseEnemyPlan(app.battle, enemy);
  app.selectedId = enemy.id;
  app.hover = null;
  if (plan.move) moveUnit(app.battle, enemy, plan.move.x, plan.move.y);
  drainEvents(now);
  app.busy = true;
  app.pending = {
    type: 'enemy-act', unitId: enemy.id, plan,
    at: Math.max(now + 250, app.busyUntil + 100)
  };
  redraw();
}

function finishEnemyTurn(pending, now) {
  const enemy = activeUnit(app.battle);
  if (!enemy || enemy.id !== pending.unitId || app.battle.status !== 'battle') return;
  let acted = false;
  if (pending.plan.type === 'ability') {
    acted = applyAbility(app.battle, enemy, pending.plan.target);
  }
  if (!acted) {
    const target = chooseEnemyTarget(app.battle, enemy);
    if (target) acted = applyAttack(app.battle, enemy, target);
  }
  if (!acted) waitActivation(app.battle);
  settle(now);
}

function advanceAfterAction(now) {
  if (app.battle.status !== 'battle') {
    app.screen = 'result';
    app.busy = false;
    app.enemyDue = null;
    redraw();
    return;
  }
  advanceTurn(app.battle);
  drainEvents(now);
  focusActingUnit();
  app.enemyDue = null;
  if (app.battle.status !== 'battle') {
    app.pending = { type: 'advance', at: now + 800 };
    app.busyUntil = now + 800;
  }
}

function tickBattle(now) {
  if (app.screen !== 'battle') return;
  drainEvents(now);
  if (app.notice && now >= app.noticeUntil) { app.notice = ''; redraw(); }
  if (app.pending && now >= app.pending.at) {
    const pending = app.pending;
    app.pending = null;
    if (pending.type === 'enemy-act') finishEnemyTurn(pending, now);
    else advanceAfterAction(now);
  }
  if (app.battle.status !== 'battle' && !app.pending && app.screen === 'battle') {
    app.pending = { type: 'advance', at: now + 600 };
    app.busyUntil = now + 600;
  }
  const busy = Boolean(app.pending) || now < app.busyUntil;
  if (app.busy !== busy) { app.busy = busy; redraw(); }
  const unit = activeUnit(app.battle);
  if (unit?.team === 'enemy' && !app.busy && app.battle.status === 'battle') {
    if (app.enemyDue === null) app.enemyDue = now + 500;
    if (now >= app.enemyDue) {
      app.enemyDue = null;
      beginEnemyTurn(now);
    }
  }
}

installInput(document.getElementById('stage'), canvas, {
  interact: () => app.audio.unlock(),
  tile: clickTile,
  hover: hoverTile,
  action: handleAction,
  cursor: moveCursor
});

let lastFrame = performance.now();
let pausedAt = null;
function frame(now) {
  const delta = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (app.help) {
    // Freeze rule timing while the manual is open; shift every deadline.
    if (pausedAt === null) pausedAt = now;
    if (app.pending) app.pending.at += delta;
    if (app.enemyDue !== null) app.enemyDue += delta;
    if (app.busyUntil > now - delta) app.busyUntil += delta;
    if (app.notice) app.noticeUntil += delta;
    for (const motion of app.effects.motions.values()) motion.start += delta;
  } else {
    pausedAt = null;
    tickBattle(now);
    updateEffects(app.effects, now);
  }
  renderBoard(ctx, app, pausedAt ?? now);
  if (app.dirty) {
    updateHud(app);
    app.dirty = false;
  }
  requestAnimationFrame(frame);
}
updateHud(app);
app.dirty = false;
requestAnimationFrame(frame);
