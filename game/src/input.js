// input.js — keyboard and mouse state for the game: held keys, one-shot key
// edges, left-button steering and right-click item fire.

export function createInput(canvas) {
  const keys = new Set();
  const edges = [];
  const clicks = [];
  const mouse = { x: canvas.width / 2, y: canvas.height / 2, down: false, right: false };
  let rightEdge = false;
  const prevent = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab']);

  window.addEventListener('keydown', (e) => {
    if (prevent.has(e.code)) e.preventDefault();
    if (!keys.has(e.code)) edges.push(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / (rect.width || 1);
    const sy = canvas.height / (rect.height || 1);
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  }

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    if (e.button === 2) {
      rightEdge = true;
      mouse.right = true;
    } else {
      mouse.down = true;
      clicks.push(p);
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) mouse.right = false;
    else mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    keys,
    mouse,
    down(...codes) {
      return codes.some((code) => keys.has(code));
    },
    takeEdges() {
      const copy = edges.slice();
      edges.length = 0;
      return copy;
    },
    takeClicks() {
      const copy = clicks.slice();
      clicks.length = 0;
      return copy;
    },
    takeRight() {
      const v = rightEdge;
      rightEdge = false;
      return v;
    }
  };
}
