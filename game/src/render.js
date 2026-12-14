// LANTERNFALL board rendering: backdrop, terrain grid, then the tactical
// overlays a player plans with — cyan reachable tiles, gold attack-range
// corners, red enemy threat, purple blast, crossed eruption warning —
// then units with HP bars and status chips, cursor, and effects.
// Overlays are translucent by design: the board never disappears under them.
import { BOARD, VIEW, PALETTE, tileKey } from './config.js';
import {
  terrainAt, activeUnit, unitAt, legalMoves, attackTiles, threatTiles,
  abilityTargetInfo, blastTiles
} from './engine.js';
import { STATUS_DEFINITIONS } from './units.js';
import { drawTerrainTile, drawUnitSprite, roundedPath } from './art.js';
import { tileCenter, animatedUnitPosition, drawEffects } from './fx.js';

function tileRect(tile, inset = 4) {
  return [
    BOARD.x + tile.x * BOARD.tile + inset,
    BOARD.y + tile.y * BOARD.tile + inset,
    BOARD.tile - inset * 2,
    BOARD.tile - inset * 2
  ];
}

function washTile(ctx, tile, color, alpha, border = false) {
  ctx.save();
  ctx.globalAlpha = alpha;
  roundedPath(ctx, ...tileRect(tile), 4);
  ctx.fillStyle = color;
  ctx.fill();
  if (border) {
    ctx.globalAlpha = Math.min(1, alpha + .35);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

// Attack range reads as corner brackets, so terrain stays visible inside.
function rangeCorners(ctx, tile, color) {
  const [x, y, w, h] = tileRect(tile, 5);
  const arm = 9;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.globalAlpha = .95;
  ctx.beginPath();
  ctx.moveTo(x, y + arm); ctx.lineTo(x, y); ctx.lineTo(x + arm, y);
  ctx.moveTo(x + w - arm, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + arm);
  ctx.moveTo(x + w, y + h - arm); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - arm, y + h);
  ctx.moveTo(x + arm, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - arm);
  ctx.stroke();
  ctx.restore();
}

function backdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#21323d');
  sky.addColorStop(.35, '#15232f');
  sky.addColorStop(1, '#101a27');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const glow = ctx.createRadialGradient(350, 300, 20, 350, 300, 700);
  glow.addColorStop(0, '#6f8c5c12');
  glow.addColorStop(1, '#00000000');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Drifting ember motes: cheap atmosphere, deterministic per index.
  for (let mote = 0; mote < 26; mote++) {
    const mx = (mote * 167 + Math.sin(time * .00015 + mote) * 16) % VIEW.width;
    const my = (mote * 113 - time * .006 % 900 + 900) % 900;
    ctx.fillStyle = `rgba(255,210,130,${.06 + mote % 3 * .03})`;
    ctx.fillRect(mx, my, 2, 2);
  }
}

function controlledUnit(app) {
  const state = app.battle;
  const acting = activeUnit(state);
  const selected = state.units.find(
    (unit) => unit.id === app.selectedId && unit.hp > 0) ?? acting;
  const controlled = selected && acting?.id === selected.id
    && selected.team === 'hero' && state.status === 'battle';
  return { state, selected, controlled };
}

function moveAndAttackOverlays(ctx, app) {
  const { state, selected, controlled } = controlledUnit(app);
  if (!controlled) return;
  if (!state.activation.moved && !state.activation.acted) {
    for (const tile of legalMoves(state, selected).values()) {
      washTile(ctx, tile, PALETTE.cyan, .30, true);
      const center = tileCenter(tile);
      ctx.fillStyle = '#b9fff6a0';
      ctx.beginPath();
      ctx.arc(center.x, center.y + 24, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const tile of attackTiles(state, selected)) {
    // Enemies inside weapon range get a red wash under the gold corners.
    if (unitAt(state, tile.x, tile.y)?.team === 'enemy') {
      washTile(ctx, tile, PALETTE.red, .34, true);
    }
    rangeCorners(ctx, tile, PALETTE.gold);
  }
  if (app.mode === 'ability' && selected.ability) {
    abilityOverlay(ctx, app, state, selected);
  }
  // Dashed path preview to the hovered reachable tile.
  if (app.hover && !state.activation.moved && app.mode !== 'ability') {
    const node = legalMoves(state, selected).get(tileKey(app.hover.x, app.hover.y));
    if (node?.path.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#b9fff0';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      node.path.forEach((tile, index) => {
        const point = tileCenter(tile);
        if (index) ctx.lineTo(point.x, point.y);
        else ctx.moveTo(point.x, point.y);
      });
      ctx.stroke();
      ctx.restore();
    }
  }
}

function abilityOverlay(ctx, app, state, selected) {
  for (const tile of attackTiles(state, selected, selected, selected.ability.range)) {
    washTile(ctx, tile, PALETTE.purple, .09);
  }
  const center = app.hover ?? app.cursor;
  const info = abilityTargetInfo(state, selected, center);
  const tiles = selected.ability.radius
    ? blastTiles(center, selected.ability.radius) : [center];
  for (const tile of tiles) {
    washTile(ctx, tile, info.valid ? PALETTE.purple : PALETTE.red, .29, true);
  }
  if (info.landing) washTile(ctx, info.landing, PALETTE.cyan, .45, true);
  if (selected.ability.radius) {
    const point = tileCenter(center);
    const reach = 2.45 * BOARD.tile;
    ctx.save();
    ctx.strokeStyle = info.valid ? '#eccbff' : PALETTE.red;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - reach);
    ctx.lineTo(point.x + reach, point.y);
    ctx.lineTo(point.x, point.y + reach);
    ctx.lineTo(point.x - reach, point.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

// Hovering an enemy paints everywhere it could move and strike next.
function threatOverlay(ctx, app) {
  const state = app.battle;
  const hovered = app.hover ? unitAt(state, app.hover.x, app.hover.y) : null;
  if (hovered?.team !== 'enemy' || app.mode === 'ability') return;
  const cacheKey = `${state.revision}:${hovered.id}`;
  if (app.threatCache?.key !== cacheKey) {
    app.threatCache = { key: cacheKey, tiles: threatTiles(state, hovered) };
  }
  for (const tile of app.threatCache.tiles) {
    washTile(ctx, tile, PALETTE.red, .14);
    const [x, y, w] = tileRect(tile, 8);
    ctx.strokeStyle = '#fa887c44';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x + 6, y);
    ctx.stroke();
    ctx.fillStyle = '#fa887c66';
    ctx.fillRect(x + w - 3, y + w - 3, 3, 3);
  }
}

// The Regent's telegraphed eruption: pulsing crossed tiles to vacate.
function dangerOverlay(ctx, app, time) {
  const danger = app.battle.danger;
  if (!danger) return;
  const pulse = .2 + Math.sin(time * .005) * .07;
  for (const tile of danger.tiles) {
    washTile(ctx, tile, '#ff6c5b', pulse, true);
    const center = tileCenter(tile);
    ctx.strokeStyle = '#ffd1a8a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(center.x - 9, center.y - 9);
    ctx.lineTo(center.x + 9, center.y + 9);
    ctx.moveTo(center.x + 9, center.y - 9);
    ctx.lineTo(center.x - 9, center.y + 9);
    ctx.stroke();
  }
}

function unitOnBoard(ctx, unit, app, time) {
  const pos = animatedUnitPosition(app.effects, unit, time);
  const acting = activeUnit(app.battle)?.id === unit.id;
  const selected = app.selectedId === unit.id;
  ctx.save();
  ctx.fillStyle = '#07131b77';
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 14, 25, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  if (selected || acting) {
    ctx.shadowColor = selected ? PALETTE.cyan : PALETTE.gold;
    ctx.shadowBlur = selected ? 17 : 9;
    ctx.strokeStyle = selected ? PALETTE.cyan : PALETTE.gold;
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 12, 27, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  drawUnitSprite(ctx, unit, pos.x, pos.y - 5, time, {
    flash: (app.effects.flashes.get(unit.id) ?? 0) > time
  });
  if (acting) {
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(pos.x - 4, pos.y - 42);
    ctx.lineTo(pos.x + 4, pos.y - 42);
    ctx.lineTo(pos.x, pos.y - 36);
    ctx.closePath();
    ctx.fill();
  }
  // HP bar plus numeric HP: both, because tactics decisions need the number.
  roundedPath(ctx, pos.x - 24, pos.y + 20, 48, 7, 3);
  ctx.fillStyle = '#0b1420';
  ctx.fill();
  roundedPath(ctx, pos.x - 23, pos.y + 21, 46 * unit.hp / unit.maxHp, 5, 2);
  ctx.fillStyle = unit.team === 'hero' ? '#93e5ce' : '#f19783';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#16232c';
  ctx.strokeText(`${unit.hp}/${unit.maxHp}`, pos.x, pos.y + 35);
  ctx.fillStyle = '#fff3d8';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, pos.x, pos.y + 35);
  // Status chips stack leftwards from the sprite's shoulder.
  Object.entries(unit.statuses).forEach(([id, status], index) => {
    const def = STATUS_DEFINITIONS[id];
    const chipX = pos.x + 16 - index * 19;
    const chipY = pos.y - 32;
    roundedPath(ctx, chipX - 3, chipY - 9, 19, 13, 3);
    ctx.fillStyle = '#14212bea';
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.font = '800 9px "Segoe UI", sans-serif';
    ctx.fillText(`${def.icon}${status.turns}`, chipX + 6, chipY + 1);
  });
  ctx.restore();
}

export function renderBoard(ctx, app, time) {
  backdrop(ctx, time);
  if (!app.battle) return;
  ctx.save();
  if (app.effects.shakeUntil > time) {
    const fade = (app.effects.shakeUntil - time) / 330;
    ctx.translate(
      Math.sin(time * .13) * app.effects.shakePower * fade,
      Math.cos(time * .17) * app.effects.shakePower * fade);
  }
  ctx.shadowColor = '#00000077';
  ctx.shadowBlur = 28;
  roundedPath(ctx, BOARD.x - 5, BOARD.y - 5,
    BOARD.cols * BOARD.tile + 10, BOARD.rows * BOARD.tile + 10, 11);
  ctx.fillStyle = '#0b1620';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.save();
  roundedPath(ctx, BOARD.x, BOARD.y, BOARD.cols * BOARD.tile, BOARD.rows * BOARD.tile, 6);
  ctx.clip();
  for (let row = 0; row < BOARD.rows; row++) {
    for (let col = 0; col < BOARD.cols; col++) {
      drawTerrainTile(ctx, terrainAt(app.battle, col, row),
        BOARD.x + col * BOARD.tile, BOARD.y + row * BOARD.tile,
        BOARD.tile, col, row, time);
    }
  }
  if (app.screen === 'battle') {
    moveAndAttackOverlays(ctx, app);
    threatOverlay(ctx, app);
    dangerOverlay(ctx, app, time);
  }
  ctx.restore();
  const paintOrder = app.battle.units
    .filter((unit) => unit.hp > 0)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  for (const unit of paintOrder) unitOnBoard(ctx, unit, app, time);
  const cursor = app.hover ?? app.cursor;
  if (app.screen === 'battle' && cursor) {
    ctx.strokeStyle = '#fff2cfbb';
    ctx.lineWidth = 2;
    roundedPath(ctx, ...tileRect(cursor, 2), 4);
    ctx.stroke();
  }
  drawEffects(ctx, app.effects, time);
  ctx.restore();
}
