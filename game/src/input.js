// LANTERNFALL input: mouse hover/click on board tiles, HUD button actions,
// and the full keyboard map. Also fits the fixed stage into the window.
import { BOARD, VIEW, inBounds } from './config.js';

const KEY_ACTIONS = {
  ' ': 'wait',
  '1': 'attack-mode',
  '2': 'ability-mode',
  '3': 'move-mode',
  enter: 'confirm',
  escape: 'cancel',
  tab: 'cycle',
  backspace: 'undo',
  m: 'mute',
  h: 'help',
  p: 'help'
};

const KEY_DIRECTIONS = {
  arrowleft: [-1, 0], a: [-1, 0],
  arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1],
  arrowdown: [0, 1], s: [0, 1]
};

export function installInput(stage, canvas, callbacks) {
  // Pointer position -> board tile, accounting for the stage scale.
  function tileAtPointer(event) {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * VIEW.width / rect.width;
    const py = (event.clientY - rect.top) * VIEW.height / rect.height;
    const col = Math.floor((px - BOARD.x) / BOARD.tile);
    const row = Math.floor((py - BOARD.y) / BOARD.tile);
    return inBounds(col, row) ? { x: col, y: row } : null;
  }

  canvas.addEventListener('pointermove', (event) => {
    callbacks.hover(tileAtPointer(event));
  });
  canvas.addEventListener('pointerleave', () => callbacks.hover(null));
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    callbacks.interact();
    const tile = tileAtPointer(event);
    if (tile) callbacks.tile(tile);
  });

  // Every HUD button carries data-action; one delegated listener serves all.
  stage.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    callbacks.interact();
    callbacks.action(button.dataset.action, button.dataset.id);
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const action = KEY_ACTIONS[key];
    const direction = KEY_DIRECTIONS[key];
    if (!action && !direction) return;
    event.preventDefault();
    if (event.repeat && !direction) return;
    callbacks.interact();
    if (direction) callbacks.cursor(direction[0], direction[1]);
    else callbacks.action(action);
  });

  function fitStage() {
    const scale = Math.min(
      window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    stage.style.setProperty('--scale', String(scale));
  }
  window.addEventListener('resize', fitStage);
  fitStage();
}
