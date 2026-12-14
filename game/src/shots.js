// LANTERNFALL screenshot staging: ?shot=cover|map|ability|victory puts the
// real engine into a representative mid-game state — same units, rules and
// rendering as play, just arranged so each frame shows the game complete:
// grid, move/attack ranges, initiative order, forecast, enemy force.
import {
  createBattle, activeUnit, unitById, setStatus, applyDamage, checkOutcome, addLog
} from './engine.js';

// Hand the activation to a chosen keeper, fresh move + action available.
function activate(app, id) {
  const state = app.battle;
  state.turnIndex = state.order.indexOf(id);
  state.activation = { moved: false, acted: false, origin: null };
  app.selectedId = id;
  const unit = activeUnit(state);
  app.cursor = { x: unit.x, y: unit.y };
}

// A round-3 skirmish on Mosswake Gate: keepers west, ash force east,
// water between them, statuses already in flight.
function stageSkirmish(app, abilityShot) {
  const state = app.battle;
  const spots = {
    h0: [5, 3], h1: [4, 4], h2: [3, 6], h3: [3, 3], h4: [5, 6],
    e0: [7, 4], e1: [9, 2], e2: [8, 5], e3: [10, 6], e4: [9, 0], e5: [9, 7]
  };
  for (const unit of state.units) {
    const [x, y] = spots[unit.id];
    unit.x = x;
    unit.y = y;
  }
  if (abilityShot) {
    // Sol the Firecaller steps up; Iris has marked the mauler for the blast.
    const ranger = unitById(state, 'h1');
    const pyro = unitById(state, 'h2');
    ranger.x = 3; ranger.y = 6;
    pyro.x = 4; pyro.y = 4;
    const extra = unitById(state, 'e5');
    extra.x = 8; extra.y = 3;
    setStatus(state, unitById(state, 'e0'), 'mark', 3);
    setStatus(state, unitById(state, 'e2'), 'burn', 2);
    setStatus(state, unitById(state, 'h0'), 'slow', 2);
    setStatus(state, unitById(state, 'h3'), 'shield', 3, 5);
    activate(app, 'h2');
    app.mode = 'ability';
    app.hover = { x: 7, y: 4 };
    app.cursor = { ...app.hover };
    addLog(state, 'Iris marked the mauler. Sol has a clear Sunburst.', 'good');
    addLog(state, 'Sunburst protects allies. Burn punishes clustered foes.', 'system');
  } else {
    // Cover: Iris mid-activation, forecast open on the wounded mauler.
    activate(app, 'h1');
    app.mode = 'attack';
    app.hover = { x: 7, y: 4 };
    app.cursor = { ...app.hover };
    setStatus(state, unitById(state, 'h0'), 'shield', 2, 5);
    unitById(state, 'h0').hp = 23;
    unitById(state, 'h1').hp = 19;
    unitById(state, 'e0').hp = 13;
    addLog(state, 'Mara raises a ward. Bram holds the broken gate.', 'good');
    addLog(state, 'Iris has a clear shot — choose the next opening.', 'system');
  }
  state.round = 3;
  state.stats.damage = 31;
  state.stats.healing = 7;
  state.revision++;
}

export function stageScreenshot(app, shot) {
  if (!['cover', 'map', 'ability', 'victory'].includes(shot)) return false;
  app.battle = createBattle(0, app.campaign.squad, app.campaign.seed);
  app.screen = shot === 'map' ? 'map' : 'battle';
  if (shot === 'map') {
    app.selectedId = activeUnit(app.battle)?.id;
    return true;
  }
  stageSkirmish(app, shot === 'ability');
  if (shot === 'victory') {
    // Resolve the win through real damage + outcome rules, not a mock.
    const state = app.battle;
    const source = unitById(state, 'h2');
    state.round = 6;
    state.stats.damage = 48;
    state.stats.healing = 17;
    unitById(state, 'h2').hp = 15;
    unitById(state, 'h3').hp = 21;
    for (const enemy of state.units.filter((unit) => unit.team === 'enemy')) {
      applyDamage(state, enemy, enemy.hp + 10, source, 'LAST LIGHT');
    }
    checkOutcome(state);
    app.screen = 'result';
    app.hover = null;
  }
  app.battle.events = [];
  return true;
}
