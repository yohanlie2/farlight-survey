// FARLIGHT — input. One job: turn keyboard and mouse into the small
// input object the world steps on, and translate screen pixels into
// world coordinates through the camera.
export function createInput(canvas, getCamera) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: null };
  const codeOf = (e) => e.code;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(codeOf(e));
  }
  function onKeyUp(e) { keys.delete(codeOf(e)); }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = { x: mouse.x, y: mouse.y };
  }
  function onMouseUp() { mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  function toWorld(sx, sy) {
    const cam = getCamera();
    return { x: cam.x + (sx - cam.w / 2) / cam.scale, y: cam.y + (sy - cam.h / 2) / cam.scale };
  }

  return {
    keys,
    mouse,
    /** The per-step input the world consumes. */
    read() {
      return {
        left: keys.has('ArrowLeft') || keys.has('KeyA'),
        right: keys.has('ArrowRight') || keys.has('KeyD'),
        thrust: keys.has('ArrowUp') || keys.has('KeyW'),
        brake: keys.has('ArrowDown') || keys.has('KeyS'),
        scan: keys.has('KeyE'),
        mine: keys.has('Space'),
        autopilot: false,
      };
    },
    brakeKey() { return keys.has('KeyS') || keys.has('ArrowDown'); },
    pressed(code) { return keys.has(code); },
    consumeClick() {
      const c = mouse.clicked;
      mouse.clicked = null;
      return c ? toWorld(c.x, c.y) : null;
    },
    toWorld,
  };
}
