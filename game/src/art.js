// LANTERNFALL art: all Canvas 2D, no image files. Terrain tiles carry their
// tactical meaning in the drawing (pines = cover, plateau = height, block =
// wall, waves = impassable, diamond = shrine), and every unit class owns a
// silhouette a judge can tell apart at thumbnail size.
import { PALETTE } from './config.js';

export function roundedPath(ctx, x, y, width, height, radius = 6) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

// Tiny shape vocabulary the sprite painters below are written in.
function shape(ctx, points, fill, stroke, width = 1.5) {
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function stroke(ctx, points, color, width = 2) {
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function disc(ctx, x, y, radius, fill, strokeColor) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function pine(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  stroke(ctx, [[0, -4], [0, 14]], '#a0a776', 3);
  shape(ctx, [[0, -20], [-12, 1], [12, 1]], '#1b3b38', '#628674');
  shape(ctx, [[0, -11], [-14, 10], [14, 10]], '#24483e', '#608572');
  ctx.restore();
}

function waveRows(ctx, x, y, size, row, time, lava) {
  ctx.strokeStyle = lava ? '#ffad66' : '#70bbce';
  ctx.lineWidth = lava ? 2.5 : 1.5;
  ctx.globalAlpha = lava ? .65 : .32;
  for (let band = 0; band < 4; band++) {
    ctx.beginPath();
    for (let step = 0; step <= 8; step++) {
      const px = x + 7 + step * 7;
      const py = y + 13 + band * 13
        + Math.sin(step * .9 + time * .0015 + row) * 2.8;
      if (step) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawTerrainTile(ctx, terrain, x, y, size, column, row, time) {
  ctx.save();
  roundedPath(ctx, x + 1, y + 1, size - 2, size - 2, 5);
  ctx.fillStyle = '#101b21';
  ctx.fill();
  roundedPath(ctx, x + 2, y + 2, size - 4, size - 6, 4);
  ctx.fillStyle = terrain.color;
  ctx.fill();
  const wash = ctx.createLinearGradient(x, y, x + size, y + size);
  wash.addColorStop(0, '#ffffff0b');
  wash.addColorStop(1, '#00000016');
  ctx.fillStyle = wash;
  ctx.fill();
  stroke(ctx, [[x + 7, y + 3], [x + size - 7, y + 3]], '#ffffff17', 1);

  const scatter = (column * 31 + row * 17) % 9;
  if (terrain.id === 'plain' || terrain.id === 'shrine') {
    for (let tuft = 0; tuft < 4; tuft++) {
      const gx = x + 9 + (tuft * 17 + scatter * 3) % 49;
      const gy = y + 12 + (tuft * 23 + scatter * 5) % 44;
      stroke(ctx, [[gx - 2, gy], [gx, gy - 4], [gx + 1, gy]], '#90aa7338', 1);
    }
  }
  if (terrain.id === 'forest') {
    pine(ctx, x + 14, y + 24, 1);
    pine(ctx, x + 52, y + 18, .8);
    pine(ctx, x + 53, y + 54, .7);
  }
  if (terrain.id === 'height') {
    shape(ctx, [[x + 7, y + 52], [x + 19, y + 39], [x + 48, y + 39], [x + 60, y + 52]], '#4b554c');
    stroke(ctx, [[x + 8, y + 53], [x + 60, y + 53]], '#c2b68b', 2);
    stroke(ctx, [[x + 15, y + 47], [x + 53, y + 47]], '#b3a77f', 2);
    shape(ctx, [[x + 12, y + 18], [x + 19, y + 8], [x + 26, y + 18]], '#d1c293');
  }
  if (terrain.id === 'water' || terrain.id === 'lava') {
    waveRows(ctx, x, y, size, row, time, terrain.id === 'lava');
  }
  if (terrain.id === 'wall') {
    shape(ctx, [[x + 7, y + 15], [x + 51, y + 15], [x + 60, y + 24],
      [x + 60, y + 58], [x + 7, y + 58]], '#222f37');
    shape(ctx, [[x + 7, y + 15], [x + 16, y + 7], [x + 60, y + 7], [x + 51, y + 15]], '#758082');
    shape(ctx, [[x + 7, y + 15], [x + 51, y + 15], [x + 51, y + 51], [x + 7, y + 51]],
      '#525f61', '#84908a');
    stroke(ctx, [[x + 8, y + 32], [x + 50, y + 32]], '#2c3c42', 2);
    stroke(ctx, [[x + 28, y + 16], [x + 28, y + 31]], '#2c3c42', 2);
    stroke(ctx, [[x + 20, y + 33], [x + 20, y + 50]], '#2c3c42', 2);
  }
  if (terrain.id === 'shrine') {
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 13;
    disc(ctx, x + 34, y + 34, 21, '#d5c48210', '#d6c78766');
    shape(ctx, [[x + 34, y + 14], [x + 43, y + 34], [x + 34, y + 48], [x + 25, y + 34]],
      '#e9c67d55', '#ffd894');
    ctx.shadowBlur = 0;
    stroke(ctx, [[x + 22, y + 55], [x + 46, y + 55]], '#ead6a0', 3);
  }
  ctx.restore();
}

// One painter per class: shield wall, hooded bow, flame crown, halo staff,
// twin knives — then the ash-side shapes: horned brute, spider spitter,
// quadruped hound, iron block, crowned Regent.
const PAINTERS = {
  vanguard(ctx, c, dark) {
    shape(ctx, [[-17, -9], [-7, -16], [10, -16], [20, -5], [13, 17], [-12, 17]], c, '#d1e6e4');
    shape(ctx, [[-19, -3], [-5, 0], [-7, 19], [-17, 25], [-25, 14], [-25, 1]],
      '#385867', '#bddde1', 2);
    stroke(ctx, [[-20, 6], [-12, 8], [-14, 17]], '#d7bf86', 2.5);
    stroke(ctx, [[18, 13], [21, -24]], '#eef0d5', 4);
    stroke(ctx, [[13, -7], [25, -6]], '#ffd282', 3);
    shape(ctx, [[-8, -26], [7, -26], [11, -17], [6, -7], [-6, -7], [-11, -17]],
      '#b2cdd2', '#e5efdc');
    stroke(ctx, [[-7, -16], [7, -16]], '#142f40', 4);
    shape(ctx, [[-3, -28], [1, -36], [6, -27]], '#ffd282');
  },
  ranger(ctx, c, dark, light) {
    shape(ctx, [[-13, -11], [0, -20], [13, -10], [17, 23], [-17, 20]], '#466953', c);
    shape(ctx, [[-13, -15], [0, -32], [13, -15], [8, -5], [-8, -5]], c, '#dae8b6');
    shape(ctx, [[-6, -18], [6, -18], [4, -8], [-5, -8]], dark);
    stroke(ctx, [[-3, -11], [4, -11]], light, 2);
    ctx.beginPath();
    ctx.arc(10, 0, 22, -1.22, 1.22);
    ctx.strokeStyle = '#e6c78b';
    ctx.lineWidth = 3;
    ctx.stroke();
    stroke(ctx, [[17, -21], [17, 20]], '#ddd8b0', 1);
    stroke(ctx, [[-9, 6], [25, -1]], '#f4e4bd', 2);
    shape(ctx, [[25, -1], [18, -5], [19, 2]], '#f4e4bd');
  },
  pyro(ctx, c, dark, light) {
    shape(ctx, [[-10, -10], [10, -10], [19, 23], [-20, 23]], '#994f43', c);
    shape(ctx, [[0, -8], [7, 18], [0, 24], [-7, 18]], c);
    disc(ctx, 0, -17, 9, light);
    shape(ctx, [[-14, -20], [-6, -36], [0, -28], [7, -39], [13, -20]], c, '#ffe2ae');
    stroke(ctx, [[19, 22], [23, -26]], '#e1bc91', 3);
    ctx.shadowColor = '#ffb66a';
    ctx.shadowBlur = 16;
    shape(ctx, [[23, -37], [30, -26], [23, -18], [17, -26]], '#ffd68b');
    ctx.shadowBlur = 0;
    stroke(ctx, [[-10, 0], [-23, -9]], c, 6);
    disc(ctx, -24, -10, 4, '#ffda8b');
  },
  warden(ctx, c, dark, light) {
    shape(ctx, [[-12, -12], [12, -12], [20, 19], [0, 26], [-20, 19]], '#3e736e', c);
    shape(ctx, [[-4, -7], [4, -7], [8, 22], [-8, 22]], '#c8dfc1');
    disc(ctx, 0, -18, 10, light, c);
    ctx.beginPath();
    ctx.arc(0, -20, 14, Math.PI, Math.PI * 2);
    ctx.strokeStyle = c;
    ctx.lineWidth = 3;
    ctx.stroke();
    stroke(ctx, [[-20, 23], [-20, -24]], '#c1dbbd', 3);
    disc(ctx, -20, -25, 8, '#294e52', c);
    stroke(ctx, [[-24, -25], [-16, -25]], '#c9f3db', 2);
    stroke(ctx, [[-20, -29], [-20, -21]], '#c9f3db', 2);
    stroke(ctx, [[9, -4], [21, 4]], c, 6);
  },
  skirmisher(ctx, c, dark, light) {
    shape(ctx, [[-10, -7], [9, -13], [14, 10], [3, 17], [-13, 10]], '#685681', c);
    disc(ctx, 1, -19, 9, light);
    shape(ctx, [[-10, -21], [-4, -31], [9, -29], [13, -19], [3, -21]], dark, c);
    shape(ctx, [[-8, -14], [10, -14], [7, -7], [-10, -8]], c);
    shape(ctx, [[9, -12], [29, -21], [22, -7], [10, -5]], c);
    stroke(ctx, [[-11, -2], [-21, 8]], c, 5);
    stroke(ctx, [[12, -2], [22, 7]], c, 5);
    shape(ctx, [[-20, 4], [-29, -8], [-25, 11]], '#e5e9e0');
    shape(ctx, [[20, 4], [30, -8], [25, 12]], '#e5e9e0');
    stroke(ctx, [[-5, 11], [-17, 24]], dark, 7);
  },
  brute(ctx, c, dark) {
    shape(ctx, [[-19, -13], [-5, -20], [13, -16], [24, 1], [15, 18], [-17, 19], [-25, 1]],
      c, '#f0c1a0');
    shape(ctx, [[-14, -22], [-7, -31], [7, -31], [15, -20], [7, -8], [-7, -8]], dark, c);
    shape(ctx, [[-11, -25], [-24, -35], [-19, -17]], '#d1bba2');
    shape(ctx, [[10, -25], [21, -35], [19, -16]], '#d1bba2');
    stroke(ctx, [[-5, -20], [-1, -20]], '#ffd282', 2);
    stroke(ctx, [[4, -20], [8, -20]], '#ffd282', 2);
    stroke(ctx, [[22, 9], [27, -13]], '#d6ba9a', 7);
  },
  spitter(ctx, c) {
    for (const side of [-1, 1]) {
      stroke(ctx, [[side * 8, 0], [side * 24, -15], [side * 27, -3]], c, 3);
      stroke(ctx, [[side * 10, 8], [side * 27, 4], [side * 24, 20]], c, 3);
    }
    ctx.save();
    ctx.scale(.85, 1.2);
    disc(ctx, 0, 1, 15, '#635937', c);
    ctx.restore();
    shape(ctx, [[-11, -18], [0, -28], [12, -18], [8, -5], [-8, -5]], c, '#e5d39c');
    disc(ctx, -4, -17, 2, '#ffeb9a');
    disc(ctx, 5, -17, 2, '#ffeb9a');
    shape(ctx, [[-5, -10], [0, -1], [6, -10]], '#18272b');
    disc(ctx, 0, 3, 5, '#d9c45e');
  },
  stalker(ctx, c) {
    shape(ctx, [[-21, 4], [-12, -11], [13, -9], [23, 3], [13, 17], [-15, 16]], '#6b4564', c);
    shape(ctx, [[8, -13], [19, -22], [26, -8], [21, 2], [8, -1]], c, '#e9bfd4');
    shape(ctx, [[12, -18], [9, -31], [20, -23]], c);
    shape(ctx, [[22, -19], [28, -29], [27, -9]], c);
    stroke(ctx, [[17, -10], [23, -10]], '#ffe3a7', 2);
    stroke(ctx, [[-17, 1], [-29, -4], [-28, -20]], c, 5);
    stroke(ctx, [[-9, 12], [-20, 26]], c, 5);
    stroke(ctx, [[12, 12], [22, 25]], c, 5);
  },
  bulwark(ctx, c) {
    shape(ctx, [[-20, -15], [-10, -24], [15, -24], [24, -10], [21, 22], [-20, 22]],
      '#726a69', c, 2);
    shape(ctx, [[-23, -7], [2, -7], [4, 20], [-8, 27], [-24, 17]], '#454852', '#d6c6ad', 2);
    stroke(ctx, [[-18, 1], [-5, 1]], '#b3a78e', 3);
    stroke(ctx, [[-17, 9], [-5, 9]], '#b3a78e', 3);
    shape(ctx, [[1, -26], [13, -26], [16, -12], [0, -12]], '#b7a8a1', '#e2cead');
    stroke(ctx, [[3, -19], [11, -19]], '#f3c578', 3);
    stroke(ctx, [[23, 18], [24, -19]], '#ad9e89', 5);
    shape(ctx, [[18, -24], [31, -24], [31, -11], [19, -11]], '#afa59a', '#e2cead');
  },
  boss(ctx, c, dark, light, unit) {
    shape(ctx, [[-16, -14], [16, -14], [27, 24], [0, 16], [-27, 24]], '#7d4141', c);
    shape(ctx, [[-12, -12], [11, -12], [17, 17], [0, 25], [-15, 16]],
      '#38333e', '#d6aa7b', 2);
    shape(ctx, [[0, -8], [7, 3], [0, 14], [-7, 3]], '#ffcb7c');
    shape(ctx, [[-10, -27], [10, -27], [12, -15], [0, -6], [-12, -15]], '#d6b58a', c);
    shape(ctx, [[-14, -27], [-17, -40], [-7, -32], [0, -43], [7, -32], [18, -40], [14, -26]],
      c, '#ffe1a4');
    stroke(ctx, [[-6, -19], [-2, -19]], '#ff6d4b', 3);
    stroke(ctx, [[3, -19], [7, -19]], '#ff6d4b', 3);
    stroke(ctx, [[22, 19], [26, -31]], '#cfaa7c', 4);
    disc(ctx, 26, -32, 6, '#ffd282');
    if (unit.enraged) {
      ctx.shadowColor = '#ff8855';
      ctx.shadowBlur = 20;
      disc(ctx, 0, 3, 5, '#ffe2a6');
      ctx.shadowBlur = 0;
    }
  }
};

export function drawUnitSprite(ctx, unit, x, y, time, options = {}) {
  const dark = unit.team === 'hero' ? '#253849' : '#3f303a';
  const light = unit.team === 'hero' ? '#f5dfb7' : '#e8c9ad';
  const bob = options.still ? 0 : Math.sin(time * .0028 + unit.id.charCodeAt(1)) * 1.2;
  ctx.save();
  ctx.translate(x, y + bob);
  if (unit.classId === 'boss') ctx.scale(1.13, 1.13);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (options.flash) {
    ctx.shadowColor = '#fff4d4';
    ctx.shadowBlur = 22;
  }
  // Boots first: every silhouette stands on the same grounded foundation.
  shape(ctx, [[-10, 10], [-3, 10], [-4, 22], [-13, 22]], dark, '#101d28');
  shape(ctx, [[3, 10], [10, 10], [13, 22], [4, 22]], dark, '#101d28');
  PAINTERS[unit.classId]?.(ctx, unit.color, dark, light, unit);
  if (options.flash) {
    ctx.globalAlpha = .2;
    disc(ctx, 0, -3, 23, '#ffffff');
  }
  ctx.restore();
}
