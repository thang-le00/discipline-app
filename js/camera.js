// camera.js — moving and zooming the island with your fingers (or a mouse).
//
// One camera is shared by the Today island and the Island tab: zoom into the frog on one,
// and the other shows the frog too. The 🏝️ button at the top brings back the whole island.
//
// camera.cx / camera.cy: the point of the island in the middle of the picture (in island pixels),
// null = the middle of the island. camera.zoom: 1 = whole island, up to MAX_ZOOM.

export const MAX_ZOOM = 4;
export const camera = { zoom: 1, cx: null, cy: null, home: { cx: 0, cy: 0 } }; // home is set by drawScene

export const isMoved = () => camera.zoom !== 1 || camera.cx !== null;

let listeners = [];
export function onCameraChange(fn) { listeners.push(fn); }
const changed = () => listeners.forEach(fn => fn(isMoved()));

// back to the whole island, gliding there in a quarter of a second
let glide = null;
export function resetCamera() {
  if (!isMoved()) return;
  cancelAnimationFrame(glide);
  const from = { zoom: camera.zoom, cx: camera.cx ?? camera.home.cx, cy: camera.cy ?? camera.home.cy };
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / 250), e = 1 - (1 - t) ** 3; // ease out
    camera.zoom = from.zoom + (1 - from.zoom) * e;
    camera.cx = from.cx + (camera.home.cx - from.cx) * e;
    camera.cy = from.cy + (camera.home.cy - from.cy) * e;
    if (t < 1) glide = requestAnimationFrame(step);
    else { camera.zoom = 1; camera.cx = camera.cy = null; }
    changed(); // redraw at every step of the glide
  };
  glide = requestAnimationFrame(step);
}

// Lets you drag (one finger) and pinch (two fingers) on an island picture.
// enabled(): false = ignore fingers right now (the small Today island while scrolled down).
// A short tap without moving still counts as a normal tap (opens the island / shows info).
export function attachGestures(canvas, enabled = () => true) {
  const fingers = new Map(); // pointerId -> { x, y }
  let last = null, moved = 0, wasGesture = false;

  const centre = () => {
    const ps = [...fingers.values()];
    const x = ps.reduce((a, p) => a + p.x, 0) / ps.length, y = ps.reduce((a, p) => a + p.y, 0) / ps.length;
    const dist = ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0;
    return { x, y, dist, n: ps.length };
  };

  // move the camera: pan by (dx, dy) screen pixels and zoom by `factor` around screen point (sx, sy)
  const apply = (dx, dy, factor, sx, sy) => {
    const v = canvas._view; // what drawScene showed last: { k (screen px per island px), cx, cy }
    if (!v) return;
    cancelAnimationFrame(glide);
    const r = canvas.getBoundingClientRect();
    const zoom = Math.min(MAX_ZOOM, Math.max(1, camera.zoom * factor));
    const k2 = v.k * zoom / camera.zoom;
    // the island point under (sx, sy) stays under your fingers while zooming
    const ox = sx - r.left - r.width / 2, oy = sy - r.top - r.height / 2;
    const px = v.cx + ox / v.k, py = v.cy + oy / v.k;
    camera.zoom = zoom;
    camera.cx = px - ox / k2 - dx / k2;
    camera.cy = py - oy / k2 - dy / k2;
    canvas._view = { ...v, k: k2, cx: camera.cx, cy: camera.cy }; // until the next drawing
    changed();
  };

  canvas.addEventListener('pointerdown', e => {
    if (!enabled()) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    last = centre();
    if (fingers.size === 1) { moved = 0; wasGesture = false; }
    if (fingers.size > 1) wasGesture = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = centre();
    if (now.n !== last.n) { last = now; return; } // a finger was added or lifted: start fresh
    const dx = now.x - last.x, dy = now.y - last.y;
    moved += Math.hypot(dx, dy);
    if (moved > 8) wasGesture = true; // more than a tap
    if (wasGesture) apply(dx, dy, now.n > 1 && last.dist ? now.dist / last.dist : 1, now.x, now.y);
    last = now;
  });
  const lift = e => { fingers.delete(e.pointerId); last = fingers.size ? centre() : null; };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // after dragging, the finger lifting is not a tap (don't open the island / show a bubble)
  canvas.addEventListener('click', e => {
    if (wasGesture) { e.stopPropagation(); e.preventDefault(); wasGesture = false; }
  }, true);

  // mouse wheel / trackpad zoom on a computer
  canvas.addEventListener('wheel', e => {
    if (!enabled()) return;
    e.preventDefault();
    apply(0, 0, Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
}
