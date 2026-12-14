// LANTERNFALL effects: translates engine events into motion and feedback —
// units tween along their path, melee lunges, ranged shots arc, damage
// numbers float with their reason, blasts bloom, big hits shake the board.
import { BOARD } from './config.js';

export function createEffects() {
  return {
    floats: [],
    particles: [],
    attacks: [],
    blasts: [],
    motions: new Map(),
    flashes: new Map(),
    shakeUntil: 0,
    shakePower: 0
  };
}

export function tileCenter(tile) {
  return {
    x: BOARD.x + tile.x * BOARD.tile + BOARD.tile / 2,
    y: BOARD.y + tile.y * BOARD.tile + BOARD.tile / 2
  };
}

function burst(effects, point, color, time, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996; // golden-angle spread, no RNG needed
    const speed = 23 + (i * 19) % 68;
    effects.particles.push({
      x: point.x,
      y: point.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 25,
      color,
      start: time,
      duration: 450 + i % 4 * 80,
      size: 2 + i % 3
    });
  }
}

const TEXT_EVENTS = new Set(['miss', 'heal', 'ward', 'stun', 'warning', 'enrage']);

export function consumeEffectEvent(effects, event, time) {
  const point = tileCenter(event);
  switch (event.type) {
    case 'move': {
      const duration = Math.max(90, (event.path.length - 1) * 85);
      effects.motions.set(event.unitId, { path: event.path, start: time, duration });
      return duration;
    }
    case 'attack':
      effects.attacks.push({ ...event, start: time, duration: 320 });
      break;
    case 'hit': {
      effects.flashes.set(event.unitId, time + 260);
      effects.floats.push({
        ...point,
        text: `${event.label ? `${event.label} ` : ''}−${event.amount}`,
        color: event.amount ? '#fff0cb' : '#a9e2e7',
        start: time + 100,
        duration: 1050,
        size: event.big ? 30 : 24
      });
      burst(effects, point, '#ffd282', time, event.big ? 17 : 8);
      if (event.big) {
        effects.shakeUntil = time + 260;
        effects.shakePower = 4;
      }
      break;
    }
    case 'death':
      burst(effects, point, '#d8ba91', time, 19);
      break;
    case 'blast': {
      effects.blasts.push({ ...event, start: time, duration: 650 });
      for (const tile of event.tiles) burst(effects, tileCenter(tile), '#ffb46c', time, 4);
      effects.shakeUntil = time + 330;
      effects.shakePower = 5;
      break;
    }
    default:
      if (TEXT_EVENTS.has(event.type)) {
        const warm = event.type === 'heal' || event.type === 'ward';
        effects.floats.push({
          ...point,
          text: event.type === 'heal' ? `+${event.amount} HP` : event.text,
          color: warm ? '#99ffdd' : event.type === 'miss' ? '#f0e6d1' : '#ffb77f',
          start: time,
          duration: event.type === 'warning' ? 1700 : 1250,
          size: event.type === 'heal' ? 25 : 13
        });
      }
  }
  return 0;
}

export function updateEffects(effects, time) {
  const alive = (fx) => time < fx.start + fx.duration;
  effects.floats = effects.floats.filter(alive);
  effects.particles = effects.particles.filter(alive);
  effects.attacks = effects.attacks.filter(alive);
  effects.blasts = effects.blasts.filter(alive);
  for (const [id, motion] of effects.motions) {
    if (time >= motion.start + motion.duration) effects.motions.delete(id);
  }
  for (const [id, until] of effects.flashes) {
    if (time > until) effects.flashes.delete(id);
  }
}

export function animatedUnitPosition(effects, unit, time) {
  let pos = tileCenter(unit);
  const motion = effects.motions.get(unit.id);
  if (motion && motion.path.length > 1) {
    const progress = Math.max(0, Math.min(1, (time - motion.start) / motion.duration));
    const scaled = progress * (motion.path.length - 1);
    const leg = Math.min(motion.path.length - 2, Math.floor(scaled));
    const fraction = scaled - leg;
    const from = tileCenter(motion.path[leg]);
    const to = tileCenter(motion.path[leg + 1]);
    pos = {
      x: from.x + (to.x - from.x) * fraction,
      y: from.y + (to.y - from.y) * fraction
    };
  }
  const lunge = effects.attacks.find(
    (attack) => attack.unitId === unit.id && !attack.ranged);
  if (lunge) {
    const reach = Math.sin(
      Math.min(1, (time - lunge.start) / lunge.duration) * Math.PI) * 13;
    const dx = lunge.to.x - lunge.from.x;
    const dy = lunge.to.y - lunge.from.y;
    const length = Math.hypot(dx, dy) || 1;
    pos = { x: pos.x + dx / length * reach, y: pos.y + dy / length * reach };
  }
  return pos;
}

export function drawEffects(ctx, effects, time) {
  ctx.save();
  for (const blast of effects.blasts) {
    const p = (time - blast.start) / blast.duration;
    ctx.globalAlpha = (1 - p) * .6;
    ctx.fillStyle = '#ffc482';
    for (const tile of blast.tiles) {
      const center = tileCenter(tile);
      ctx.beginPath();
      ctx.arc(center.x, center.y, 8 + p * 25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const attack of effects.attacks) {
    if (!attack.ranged) continue;
    const p = Math.min(1, (time - attack.start) / attack.duration);
    const from = tileCenter(attack.from);
    const to = tileCenter(attack.to);
    const x = from.x + (to.x - from.x) * p;
    const y = from.y + (to.y - from.y) * p - Math.sin(p * Math.PI) * 13;
    ctx.shadowColor = attack.color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = attack.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - (to.x - from.x) * .08, y - (to.y - from.y) * .08);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = '#fff2cd';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (const particle of effects.particles) {
    const seconds = (time - particle.start) / 1000;
    ctx.globalAlpha = Math.max(0, 1 - (time - particle.start) / particle.duration);
    ctx.fillStyle = particle.color;
    ctx.fillRect(
      particle.x + particle.vx * seconds,
      particle.y + particle.vy * seconds + seconds * seconds * 80,
      particle.size, particle.size);
  }
  ctx.textAlign = 'center';
  for (const floating of effects.floats) {
    if (time < floating.start) continue;
    const p = (time - floating.start) / floating.duration;
    ctx.globalAlpha = Math.min(1, (1 - p) * 3);
    ctx.font = `900 ${floating.size}px "Segoe UI", sans-serif`;
    const x = Math.max(120, Math.min(760, floating.x));
    const y = floating.y - 24 - p * 38;
    ctx.strokeStyle = '#101924';
    ctx.lineWidth = 4;
    ctx.strokeText(floating.text, x, y);
    ctx.fillStyle = floating.color;
    ctx.fillText(floating.text, x, y);
  }
  ctx.restore();
}
