// island.js — turns region growth/health into a pixel-art island on a <canvas>.
//
// The world is a grid of 16x16 pixel tiles. The house sits in the middle.
// Every category owns a slice of the island in its direction. The more
// "growth" a region has, the more land it gets and the bigger its plants /
// buildings become. Low health makes it wilt and get overgrown.

import { STAGES, getSprite, getHouse, drawGrass, drawWater, drawSand, drawFarm, drawLake } from './sprites.js';
import { healthStatus } from './store.js';

const N = 31;            // grid size (tiles)
const C = 15;            // centre tile
const T = 16;            // tile size in pixels
const STEP = 1.5;        // growth needed for each new tile of land
const PER = 2;           // growth needed for each bigger stage on a tile
const FREE = 4;          // land tiles every region gets for free
const BASE_R = 2.6;      // radius of the starting island

// How many tiles of a region get a sprite (the rest stay grass).
const DENSITY = { forest: 0.8, garden: 0.75, mountain: 0.55, village: 0.5, lake: 0.5 };

// A fixed "random" number 0..1 for a tile, so things don't jump around.
function hash(x, y, salt = 0) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const seedOf = (x, y) => (x * 7919 + y * 104729) >>> 0;

function layout(categories, world) {
  const grid = [];
  const byCat = new Map(categories.map(c => [c.id, []]));

  for (let y = 0; y < N; y++) {
    grid.push([]);
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C;
      const dist = Math.hypot(dx, dy);
      const tile = { x, y, dist, rough: dist + (hash(x, y, 1) - 0.5) * 0.9, land: false, region: null, stage: 0, tier: 0 };
      grid[y].push(tile);
      if (dist < 1.6) { tile.home = true; tile.land = true; continue; }
      if (tile.rough < BASE_R) tile.land = true;
      if (!categories.length) continue;
      // which category's direction is this tile closest to?
      const angle = Math.atan2(-dy, dx) * 180 / Math.PI + (hash(x, y, 2) - 0.5) * 24;
      let best = null, bestDiff = Infinity;
      for (const c of categories) {
        const diff = Math.abs((((angle - c.dir * 45) % 360) + 540) % 360 - 180);
        if (diff < bestDiff) { bestDiff = diff; best = c; }
      }
      tile.region = best;
      byCat.get(best.id).push(tile);
    }
  }

  for (const c of categories) {
    const r = world.regions[c.id] || { growth: 0, health: 100 };
    const unlocked = Math.floor(r.growth / STEP) + FREE;
    const tier = healthStatus(r.health).tier;
    byCat.get(c.id)
      .sort((a, b) => a.rough - b.rough)
      .forEach((t, k) => {
        if (k < unlocked) t.land = true;
        t.stage = Math.max(0, Math.min(4, Math.floor((r.growth - k * STEP) / PER)));
        t.tier = tier;
      });
  }

  // beach around the land, and the visible area (bounding box)
  let minX = C, maxX = C, minY = C, maxY = C;
  for (const row of grid) for (const t of row) {
    if (!t.land) {
      t.beach = [-1, 0, 1].some(oy => [-1, 0, 1].some(ox => grid[t.y + oy]?.[t.x + ox]?.land));
      if (!t.beach) continue;
    }
    minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
  }
  // add a water margin and make it square
  let size = Math.max(9, maxX - minX + 3, maxY - minY + 3);
  size = Math.min(size, N);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const clamp = v => Math.max(0, Math.min(N - size, v));
  const box = { x: clamp(Math.round(cx - size / 2 + 0.5)), y: clamp(Math.round(cy - size / 2 + 0.5)), size };
  return { grid, box };
}

// Draws the island onto a canvas. `frame` animates the water.
export function drawIsland(canvas, categories, world, frame = 0) {
  const { grid, box } = layout(categories, world);
  // The house shows your WORST region: neglect anything and it gets overgrown.
  const worst = Math.min(100, ...Object.values(world.regions).map(r => r.health));
  const homeTier = healthStatus(worst).tier;

  const px = box.size * T;
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(-box.x * T, -box.y * T);

  const rows = [];
  for (let y = box.y; y < box.y + box.size; y++) rows.push(y);
  const cols = [];
  for (let x = box.x; x < box.x + box.size; x++) cols.push(x);

  // 1) ground
  for (const y of rows) for (const x of cols) {
    const t = grid[y][x], X = x * T, Y = y * T, seed = seedOf(x, y);
    if (!t.land) { t.beach ? drawSand(ctx, X, Y, seed) : drawWater(ctx, X, Y, frame, seed); continue; }
    const tier = t.home ? homeTier : t.tier;
    const theme = t.region?.theme;
    if (!t.home && theme === 'farm' && t.stage > 0) drawFarm(ctx, X, Y, t.stage, tier);
    else if (!t.home && theme === 'lake' && t.stage >= 2) drawLake(ctx, X, Y, t.stage, tier, frame, seed);
    else drawGrass(ctx, X, Y, tier, seed);
  }

  // 2) things standing on the ground, top row first so lower ones overlap
  for (const y of rows) for (const x of cols) {
    const t = grid[y][x];
    if (!t.land) continue;
    let name = null, tier = t.tier;
    if (t.home) {
      tier = homeTier;
      if (x === C && y === C + 1) {
        const house = getHouse(homeTier);
        ctx.drawImage(house, C * T + 8 - house.width / 2, (C + 1) * T + 14 - house.height);
        continue;
      }
    } else {
      const theme = t.region?.theme;
      if (STAGES[theme] && t.stage > 0 && hash(x, y, 3) < DENSITY[theme]) name = STAGES[theme][t.stage - 1];
      if (theme === 'lake' && t.stage === 1 && hash(x, y, 3) < DENSITY.lake) name = 'reeds';
    }
    // neglected land gets weeds
    if (!name && tier > 0 && hash(x, y, 4) < (tier === 1 ? 0.3 : 0.6) && !(t.region?.theme === 'lake' && t.stage >= 2) && !(t.region?.theme === 'farm' && t.stage > 0)) name = 'weed';
    if (!name) continue;
    const img = getSprite(name, tier);
    const jitter = img.width <= 12 ? Math.floor(hash(x, y, 5) * 5) - 2 : 0;
    ctx.drawImage(img, x * T + Math.floor((T - img.width) / 2) + jitter, y * T + T - img.height - Math.floor(hash(x, y, 6) * 2));
  }
  ctx.restore();
}
