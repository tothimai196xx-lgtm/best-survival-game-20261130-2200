// Input: keyboard state plus mouse position and clicks, translated into
// world coordinates through the camera. Actions are edge-triggered so a
// single keypress crafts once instead of twelve times.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT = 4;
export const ACTION_BUILD = 8;
export const ACTION_EAT = 16;
export const ACTION_INTERACT = 32;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    left: false, right: false, up: false, down: false, sprint: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    clicked: null, // {x, y} in screen pixels, consumed by main
    actions: 0,
  };

  function keyName(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') return 'space';
    return k;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
    input.mouseDown = true;
    input.clicked = { x: input.mouseX, y: input.mouseY };
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  input.direction = function () {
    return {
      left: keys.has('a') || keys.has('arrowleft'),
      right: keys.has('d') || keys.has('arrowright'),
      up: keys.has('w') || keys.has('arrowup'),
      down: keys.has('s') || keys.has('arrowdown'),
      sprint: keys.has('shift'),
      gather: keys.has('e'),
      attack: keys.has('space'),
    };
  };

  /** Edge-triggered actions, consumed once per frame by the loop. */
  input.takeActions = function () {
    let a = 0;
    if (pressed.has('enter') || pressed.has(' ') || pressed.has('space')) a |= ACTION_CONFIRM;
    if (pressed.has('escape') || pressed.has('p')) a |= ACTION_PAUSE;
    if (pressed.has('c')) a |= ACTION_CRAFT;
    if (pressed.has('b')) a |= ACTION_BUILD;
    if (pressed.has('q')) a |= ACTION_EAT;
    if (pressed.has('f')) a |= ACTION_INTERACT;
    pressed.clear();
    const out = a;
    input.actions = 0;
    return out;
  };

  /** Number keys 1..9,0,-,= map to the twelve craft recipes. */
  input.craftKey = function () {
    const order = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
    for (let i = 0; i < order.length; i++) {
      if (pressed.has(order[i])) return i;
    }
    return -1;
  };

  input.consumeCraftKey = function () {
    const order = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
    for (const k of order) pressed.delete(k);
  };

  input.clearPressed = function () { pressed.clear(); };
  return input;
}
