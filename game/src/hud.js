// LANTERNFALL HUD: every DOM panel the player reads while the canvas draws
// the battlefield. One job — turn app state into crisp, glanceable markup:
// initiative strip, selected-unit card, damage forecast, command buttons,
// field journal, and the title / campaign-map / result / help screens.
import { BATTLE_MAPS, CAMPAIGN_CHAIN } from './maps.js';
import { HERO_CLASSES, describeStatuses } from './units.js';
import {
  activeUnit, unitById, unitAt, livingUnits, attackForecast,
  abilityTargetInfo, effectiveRange, movementAllowance, terrainAt, blastTiles
} from './engine.js';

const byId = (id) => document.getElementById(id);
const pct = (value, max) => Math.max(0, Math.min(100, value / max * 100));

function healthBar(unit) {
  const max = unit.maxHp ?? HERO_CLASSES[unit.classId].hp;
  return `<div class="health-line">
    <div class="health-track"><i style="width:${pct(unit.hp, max)}%"></i></div>
    <b>${unit.hp} / ${max}</b></div>`;
}

function keeperCards(units) {
  const cards = units.map((unit) => {
    const def = HERO_CLASSES[unit.classId];
    return `<article class="roster-card${unit.hp <= 0 ? ' fallen' : ''}" style="--unit:${def.color}">
      <div class="roster-top"><div class="portrait">${unit.initial}</div>
      <div><h3>${unit.name}</h3><small>${def.symbol} ${def.label}</small></div></div>
      ${healthBar(unit)}</article>`;
  });
  return `<div class="roster-grid">${cards.join('')}</div>`;
}

// Initiative strip: the whole turn order, rotated so the acting unit leads.
function initiativeStrip(app) {
  const state = app.battle;
  const upcoming = [];
  for (let step = 0; step < state.order.length; step++) {
    const unit = unitById(state, state.order[(state.turnIndex + step) % state.order.length]);
    if (unit && unit.hp > 0) upcoming.push(unit);
  }
  const chips = upcoming.map((unit, index) => {
    const face = unit.team === 'hero' ? unit.initial : unit.symbol;
    const label = unit.team === 'hero' ? unit.name
      : unit.classId === 'boss' ? 'Regent' : unit.label.split(' ').at(-1);
    const classes = ['turn-chip', unit.team];
    if (index === 0) classes.push('current');
    if (unit.id === app.selectedId) classes.push('inspected');
    return `<button class="${classes.join(' ')}" data-action="inspect" data-id="${unit.id}"
      style="--unit:${unit.color}" title="${unit.name} · ${unit.label} · ${unit.hp} HP">
      <span class="mini-portrait">${face}</span>
      <span class="chip-text">${label}<small>${unit.hp} HP</small></span>
      <i class="chip-health" style="width:${pct(unit.hp, unit.maxHp)}%"></i></button>`;
  });
  byId('turn-order').innerHTML =
    `<div class="order-caption">INITIATIVE<b>R${state.round}</b></div>${chips.join('')}`;
}

function unitCard(app) {
  const state = app.battle;
  const acting = activeUnit(state);
  const unit = unitById(state, app.selectedId) ?? acting;
  if (!unit) return;
  const ground = terrainAt(state, unit.x, unit.y);
  const heading = unit.id === acting?.id
    ? (unit.team === 'hero' ? 'Your activation' : 'Enemy activation')
    : 'Inspecting · not active';
  const statuses = describeStatuses(unit);
  let statusLine;
  if (statuses.length) statusLine = statuses.map((s) => `<span>${s}</span>`).join('');
  else if (unit.enraged) statusLine = '<span>ENRAGED · +3 damage</span>';
  else if (unit.id === acting?.id && state.activation.moved) {
    statusLine = '<span style="color:#879eaa">Moved · act to commit</span>';
  } else statusLine = '<span style="color:#879eaa">No adverse effects</span>';
  const card = byId('unit-card');
  card.style.setProperty('--unit', unit.color);
  card.innerHTML = `
    <div class="eyebrow">${heading}
      <span style="float:right">${ground.icon} ${ground.name}</span></div>
    <div class="unit-heading"><div class="portrait">${unit.initial || unit.name[0]}</div>
      <div><h2>${unit.name}</h2><p>${unit.symbol} ${unit.label}</p></div></div>
    ${healthBar(unit)}
    <div class="unit-stats">
      <span>MOVE <b>${movementAllowance(unit)}</b></span>
      <span>RANGE <b>${unit.minRange}–${effectiveRange(state, unit)}</b></span>
      <span>POWER <b>${unit.damage + (unit.enraged ? 3 : 0)}</b></span>
      <span>ARMOR <b>${unit.defense}</b></span></div>
    <div class="status-row">${statusLine}</div>`;
}

function weaponForecast(panel, forecast, target, label = 'Damage forecast') {
  if (!forecast.valid) {
    panel.innerHTML = `<div class="forecast-title">${label.toUpperCase()} <b>${target.name}</b></div>
      <div class="empty-forecast">${forecast.reason}
      <small>Move into position or use a class ability.</small></div>`;
    return;
  }
  const why = forecast.reasons.length ? forecast.reasons.join(' · ') : 'Clear shot · no cover';
  const counter = forecast.counter
    ? `Counter: ${forecast.counter.damage} damage · ${forecast.counter.hit}% hit`
    : 'Counterattack: none';
  panel.innerHTML = `
    <div class="forecast-title">${label.toUpperCase()} <b>${target.name.toUpperCase()}</b></div>
    <div class="forecast-numbers">
      <div><strong>${forecast.hit}%</strong><small>HIT CHANCE</small></div>
      <div><strong>${forecast.minimum}–${forecast.maximum}</strong>
      <small>HP DAMAGE${forecast.kill ? ' · LETHAL' : ''}</small></div></div>
    <div class="forecast-detail">${why}${forecast.shield ? ` · ward ${forecast.shield}` : ''}<br>
    <em>${counter}</em>${forecast.kill ? ' · <b>FINISHER</b>' : ''}</div>`;
}

function abilityForecast(app, panel, attacker, tile, target) {
  const state = app.battle;
  const ability = attacker.ability;
  const info = abilityTargetInfo(state, attacker, tile);
  if (ability.id === 'sunburst') {
    const tiles = blastTiles(tile, ability.radius);
    const caught = livingUnits(state, 'enemy')
      .filter((foe) => tiles.some((t) => t.x === foe.x && t.y === foe.y)).length;
    panel.innerHTML = `
      <div class="forecast-title">AREA TARGETING
        <b>${info.valid ? 'READY TO CAST' : 'INVALID TARGET'}</b></div>
      <div class="forecast-numbers">
        <div><strong style="color:#dbadff">${tiles.length}</strong><small>BLAST TILES</small></div>
        <div><strong>${caught}</strong><small>ENEMIES</small></div>
        <div><strong>6</strong><small>BASE DAMAGE</small></div></div>
      <div class="forecast-detail">${info.valid
        ? 'Guaranteed impact · allies are protected<br><em>Burn: 3 damage × 3 activations.</em>'
        : info.reason}</div>`;
    return;
  }
  if (ability.id === 'kindle') {
    const mend = info.valid ? Math.min(10, info.target.maxHp - info.target.hp) : 0;
    panel.innerHTML = `
      <div class="forecast-title">KINDLE WARD
        <b>${info.valid ? 'ALLY IN REACH' : 'CHOOSE ALLY'}</b></div>
      <div class="forecast-numbers">
        <div><strong>+10</strong><small>RESTORE HP</small></div>
        <div><strong>5</strong><small>SHIELD</small></div></div>
      <div class="forecast-detail">${info.valid
        ? `${info.target.name} will recover ${mend} HP. Ward lasts 3 activations.`
        : info.reason}</div>`;
    return;
  }
  if (target && info.valid && target.team !== attacker.team) {
    const from = info.landing ? { ...attacker, x: info.landing.x, y: info.landing.y } : attacker;
    const options = ability.id === 'signal'
      ? { power: attacker.damage - 1, range: 7, ignoreMin: true, noCounter: true }
      : { power: attacker.damage + (ability.id === 'slipknife' ? 3 : 2), noCounter: true };
    weaponForecast(panel, attackForecast(state, from, target, options), target, ability.name);
    return;
  }
  panel.innerHTML = `
    <div class="forecast-title">CLASS ABILITY <b>${ability.name.toUpperCase()}</b></div>
    <div class="empty-forecast">${ability.target === 'enemy' ? 'Choose an enemy' : 'Choose a tile'}
    <small>${info.reason || ability.description}</small></div>`;
}

function forecastPanel(app) {
  const state = app.battle;
  const attacker = activeUnit(state);
  const tile = app.hover ?? app.cursor;
  const target = tile ? unitAt(state, tile.x, tile.y) : null;
  const panel = byId('forecast');
  if (app.mode === 'ability' && attacker?.team === 'hero' && attacker.ability) {
    abilityForecast(app, panel, attacker, tile, target);
  } else if (attacker?.team === 'hero' && target?.team === 'enemy') {
    weaponForecast(panel, attackForecast(state, attacker, target), target);
  } else {
    const enemyTurn = attacker?.team === 'enemy';
    panel.innerHTML = `
      <div class="forecast-title">TACTICAL FORECAST
        <b>${enemyTurn ? 'ENEMY TURN' : 'WEAPON READY'}</b></div>
      <div class="empty-forecast">${enemyTurn ? 'The ash advances' : 'Choose your opening'}
      <small>${target?.team === 'hero'
        ? 'Click an enemy to strike. Cyan tiles are reachable.'
        : 'Hover an enemy for damage, hit chance, and threat.'}</small></div>`;
  }
}

function commandBar(app) {
  const state = app.battle;
  const unit = activeUnit(state);
  const live = unit?.team === 'hero' && !app.busy && state.status === 'battle';
  const ability = unit?.ability;
  const hint = app.notice || (ability
    ? `${ability.name} · ${unit.cooldown ? `cooldown ${unit.cooldown}` : ability.description}`
    : 'Hold the line. Read the enemy intent.');
  const chosen = (mode) => (app.mode === mode ? ' class="chosen"' : '');
  byId('commands').innerHTML = `
    <div class="ability-hint">${hint}</div>
    <div class="command-row">
      <button data-action="attack-mode"${chosen('attack')} ${live ? '' : 'disabled'}>1 · Attack</button>
      <button data-action="ability-mode"${chosen('ability')}
        ${live && ability && !unit.cooldown ? '' : 'disabled'}>2 · Ability${unit?.cooldown ? ` (${unit.cooldown})` : ''}</button>
      <button data-action="wait" class="gold-button" ${live ? '' : 'disabled'}>Wait ␣</button>
    </div>
    <div class="command-row compact">
      <button data-action="move-mode"${chosen('move')}
        ${live && !state.activation.moved ? '' : 'disabled'}>3 · Move</button>
      <button data-action="undo"
        ${live && state.activation.origin && !state.activation.acted ? '' : 'disabled'}>Undo move ⌫</button>
      <button data-action="help">Help / pause</button>
    </div>`;
}

function battleHud(app) {
  const state = app.battle;
  const map = BATTLE_MAPS[state.mapIndex];
  const goal = state.mapIndex === 2 ? 'Defeat the Cinder Regent' : 'Defeat all enemies';
  byId('objective').innerHTML =
    `<strong>${map.title} <span style="color:#ffd282;font-size:16px"> / ${state.mapIndex + 1} of 3</span></strong>
     <span>${goal} · ${livingUnits(state, 'enemy').length} hostiles remain</span>`;
  initiativeStrip(app);
  unitCard(app);
  forecastPanel(app);
  commandBar(app);
  const journal = state.log.slice(-4).reverse()
    .map((entry) => `<div class="log-entry ${entry.type}">${entry.text}</div>`).join('');
  byId('combat-log').innerHTML =
    `<div class="log-title"><span class="eyebrow">Field journal</span>
     <span class="eyebrow">ROUND ${state.round}</span></div>${journal}`;
  byId('legend').innerHTML = `
    <span><b style="color:#7be4da">●</b> MOVE</span>
    <span><b style="color:#ffd282">⌜⌟</b> ATTACK</span>
    <span>♠ <b>FOREST</b> cover</span><span>▲ <b>HEIGHT</b> +range</span>
    <span>✧ <b>SHRINE</b> +3 HP</span><span>▤ <b>WALL</b> blocks sight</span>
    <span>≈ <b>WATER / LAVA</b> blocked</span>
    <span class="legend-help">ENTER confirm · M sound · H help</span>`;
}

function titleScreen() {
  return `<div class="title-content">
    <div class="kicker">A TACTICAL TALE IN THREE BATTLES</div>
    <h1>LANTERN<br><span>FALL</span></h1>
    <p class="subhead">Five keepers. One last flame.<br>
    Bring the dawn back, one turn at a time.</p>
    <div class="title-actions">
      <button class="primary" data-action="start">Begin expedition →</button>
      <button data-action="help">How to play</button></div>
    <div class="title-footer">POSITION · COMBINE · ENDURE</div></div>
    <div class="title-sigil"></div>
    <div class="title-note">The Cinder Regent has swallowed the sunrise.<br>
    Your lanterns are small. Together, they are enough.</div>`;
}

function campaignScreen(app) {
  const campaign = app.campaign;
  const nodes = CAMPAIGN_CHAIN.map((node, index) => {
    const state = index < campaign.index ? 'done'
      : index === campaign.index ? 'current' : 'locked';
    const status = state === 'done' ? 'LANTERN RESTORED'
      : state === 'current' ? 'YOUR NEXT BATTLE ↓'
      : index === 2 ? 'THE CINDER REGENT AWAITS' : 'FOLLOW THE LANTERN ROAD';
    return `<article class="map-node ${state === 'current' ? 'current' : ''}
        ${state === 'locked' ? 'locked' : ''} ${index === 2 ? 'boss' : ''}">
      <div class="node-number">BATTLE 0${index + 1}${index === 2 ? ' · FINAL BOSS' : ''}</div>
      <div class="node-sigil">${state === 'done' ? '✓' : node.emblem}</div>
      <h2>${node.title}</h2><p>${node.subtitle}</p>
      <div class="node-status">${status}</div></article>`;
  }).join('');
  const recovery = campaign.completed.length
    ? 'RECOVERY APPLIED · +9 HP / FALLEN RETURN AT 6' : 'EVERY LANTERN IS LIT';
  return `<div class="screen-top">
    <div><div class="kicker">THE LANTERN ROAD</div><h1>A path back to dawn.</h1>
    <p class="subhead">Three lanterns to kindle. One crown to break.</p></div>
    <div class="screen-counter">EXPEDITION<b>${campaign.index + 1} / 3</b>
    <span>${campaign.completed.length} lanterns restored</span></div></div>
    <div class="campaign-route">${nodes}</div>
    <div class="roster-label"><span class="eyebrow">THE FIVE KEEPERS · SQUAD HEALTH</span>
    <span class="eyebrow">${recovery}</span></div>
    ${keeperCards(campaign.squad)}
    <div class="screen-bottom">
      <p>HP carries between battles. Forests shelter. Heights command. Fire spreads.</p>
      <button class="primary" data-action="launch">
        Enter ${CAMPAIGN_CHAIN[campaign.index].title} →</button></div>`;
}

function resultScreen(app) {
  const state = app.battle;
  const won = state.status === 'victory';
  const finale = won && state.mapIndex === 2;
  const keepers = state.units.filter((unit) => unit.team === 'hero');
  const stats = [
    [state.round, 'Rounds held'], [state.stats.damage, 'Damage dealt'],
    [state.stats.kills, 'Foes defeated'], [state.stats.healing, 'Health restored']
  ].map(([value, label]) =>
    `<div class="result-stat"><b>${value}</b><span>${label}</span></div>`).join('');
  const banner = !won
    ? 'Read the threat ranges. Break sight lines. Save Sunburst for clustered foes.'
    : finale
      ? '✦ Reward: a sunrise, and a country free of the Regent.'
      : '✦ Roadside sanctuary · living keepers recover 9 HP · fallen return with 6 HP.';
  const footnote = !won ? 'The seed and starting health are preserved on retry.'
    : finale ? 'Five small flames changed the shape of the dark.'
    : `Next: ${CAMPAIGN_CHAIN[state.mapIndex + 1].title}. Your squad's health carries forward.`;
  const action = !won ? 'retry' : finale ? 'title' : 'next';
  const button = !won ? 'Relight · retry battle →'
    : finale ? 'Return to title →' : 'Next battle →';
  return `<div class="screen-top">
    <div class="result-header">
      <div class="kicker">${won ? (finale ? 'EXPEDITION COMPLETE' : 'LANTERN RESTORED') : 'THE LIGHT GOES QUIET'}</div>
      <h1 style="color:${won ? '#ffd282' : '#fa9b87'}">${won
        ? (finale ? 'Dawn is yours.' : 'The light endures.') : 'Even embers can rise.'}</h1>
      <p class="subhead">${won ? BATTLE_MAPS[state.mapIndex].reward
        : 'The keepers fell. Retry with the squad that entered this battlefield.'}</p></div>
    <div class="screen-counter">${won ? 'BATTLE WON' : 'BATTLE LOST'}
      <b>${state.mapIndex + 1} / 3</b>${BATTLE_MAPS[state.mapIndex].title}</div></div>
    <div class="result-stats">${stats}</div>
    <div class="roster-label">
      <span class="eyebrow">THE KEEPERS · ${livingUnits(state, 'hero').length} SURVIVED</span>
      <span class="eyebrow">HEALTH AT BATTLE'S END</span></div>
    ${keeperCards(keepers)}
    <div class="reward-banner">${banner}</div>
    <div class="screen-bottom"><p>${footnote}</p>
      <button class="primary" data-action="${action}">${button}</button></div>`;
}

function helpScreen() {
  return `<div class="help-panel">
    <div class="eyebrow">PAUSED · FIELD MANUAL</div>
    <h1>Keep the flame moving.</h1>
    <p>Initiative mixes both sides. Move once, then attack, use an ability, or wait.</p>
    <div class="help-columns">
      <div><h3>Read the battlefield</h3>
        <p>Cyan tiles are reachable. Gold corners mark weapon range. Hover enemies
        for red movement-and-attack threats and a damage forecast.</p>
        <p>Forest: −18% hit taken, +1 armor. Height: ranged attacks gain +1 range,
        +2 damage, +10% hit. Walls block sight. Water and lava block movement.
        Shrines heal 3 HP at activation start.</p>
        <h3>Make the keepers combine</h3>
        <p>Iris marks for +2 incoming damage. Sol burns clusters. Bram stuns and
        pushes. Mara heals and wards. Nyx dashes into rear attacks. Red crossed
        tiles erupt on the Regent's next activation.</p></div>
      <div><h3>Mouse &amp; keyboard</h3>
        <p>Click cyan ground to move; click an enemy to attack. Select Class
        ability, then click its target. Undo a move before acting.</p>
        <p><b>WASD / arrows</b> cursor · <b>Enter</b> confirm<br>
        <b>1</b> attack · <b>2</b> ability · <b>3</b> move<br>
        <b>Space</b> wait · <b>Backspace</b> undo<br>
        <b>Tab</b> inspect keepers · <b>Esc</b> cancel / help<br>
        <b>M</b> mute · <b>H / P</b> pause</p>
        <h3>Carry the light home</h3>
        <p>Defeat every foe in the first two battles; kill the Regent in the last.
        Health carries forward, with a small sanctuary recovery. If all keepers
        fall, retry the battle.</p></div>
    </div>
    <div class="command-row">
      <button class="gold-button" data-action="help">Return to the road · Esc</button>
      <button data-action="mute">Toggle sound · M</button></div></div>`;
}

export function updateHud(app) {
  byId('battle-ui').classList.toggle('hidden', app.screen !== 'battle');
  byId('screen').classList.toggle('hidden', app.screen === 'battle');
  if (app.screen === 'battle') battleHud(app);
  else {
    byId('screen').innerHTML = app.screen === 'title' ? titleScreen()
      : app.screen === 'map' ? campaignScreen(app) : resultScreen(app);
  }
  byId('help-overlay').classList.toggle('hidden', !app.help);
  if (app.help) byId('help-overlay').innerHTML = helpScreen();
  byId('mute-button').textContent = app.audio.muted ? 'SOUND OFF' : 'SOUND ON';
}
