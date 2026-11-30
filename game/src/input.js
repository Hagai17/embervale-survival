// Keyboard and mouse: one place that turns browser events into game input.
// The game reads `keys` (held) and `pressed` (edge-triggered, cleared each
// frame), plus the mouse position in world coordinates.
export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseClicked: false,
    // World-space aim, filled in by main.js from the camera each frame.
    aimX: 0,
    aimY: 0,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  function onKeyDown(event) {
    if (event.repeat) return;
    input.keys.add(event.code);
    input.pressed.add(event.code);
    const mapped = KEYMAP[event.code];
    if (mapped) input.pressed.add(mapped);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    input.keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    input.mouseDown = true;
    input.mouseClicked = true;
  }

  function onMouseUp() {
    input.mouseDown = false;
  }

  function onBlur() {
    input.keys.clear();
    input.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Held movement as a unit-ish vector {x, y}. */
  input.moveVector = function moveVector() {
    let x = 0;
    let y = 0;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
    return { x, y };
  };

  /** True once for the frame the key went down. */
  input.wasPressed = function wasPressed(code) {
    return input.pressed.has(code);
  };

  /** Clear the edge-triggered sets at the end of a frame. */
  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.mouseClicked = false;
  };

  return input;
}
