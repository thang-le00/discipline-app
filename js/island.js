// island.js — turns your progress into the island picture on a <canvas>.
//
// The world is a grid of 16x16 pixel tiles. Your character lives in the middle.
// Every category owns a slice of the island in its direction. The more "growth"
// a region has, the more land it gets and the bigger its plants/things become.
// Low health makes it wilt and get overgrown. Bought items are placed on top.

import { SPR, drawSprite, drawWater, drawLand, drawDirt } from './assets.js';
import { drawCharacter } from './characters.js';
import { healthStatus, CATALOG } from './store.js';

const N = 31;            // grid size (tiles)
const C = 15;            // centre tile
const T = 16;            // tile size in pixels
const STEP = 1.5;        // growth needed for each new tile of land
const PER = 2;           // growth needed for each bigger stage on a tile
const FREE = 4;          // land tiles every region gets for free
const BASE_R = 2.6;      // radius of the starting island

// What each region theme shows at stage 1..4 (a list = pick one at random).
const STAGES = {
  forest:   ['sprout', 'bush', 'treeSmall', 'treeBig'],
  garden:   ['leaves', ['flowerPinkSmall', 'flowerYellowSmall'], ['flowerPink', 'flowerYellow', 'flowerBlue'], ['sunflower', 'berryBush']],
  mountain: ['pebble', 'rock', 'rockGrey', ['boulder', 'rockGrey', 'rock']],
  village:  ['log', 'fence', 'chicken', 'chicken'],
  farm:     ['crop1', ['crop2', 'cropB2'], ['crop3', 'cropB3'], ['crop4', 'cropB4']],
  lake:     ['leaves', null, 'lily', 'lilyBig'],
};
const DENSITY = { forest: 0.75, garden: 0.7, mountain: 0.45, village: 0.45, farm: 1, lake: 0.55 };

// A fixed "random" number 0..1 for a tile, so things don't jump around.
export function hash(x, y, salt = 0) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (v, r) => Array.isArray(v) ? v[Math.floor(r * v.length)] : v;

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
        // a grown lake becomes water inside the island (newest tiles stay as shore)
        if (c.theme === 'lake' && t.stage >= 2 && t.land && t.dist > 2.2 && k < unlocked - 6) t.pondCandidate = true;
        if (c.theme === 'farm' && t.stage >= 1 && t.land) t.field = true;
      });
  }
  // only turn into pond water where it is surrounded by land, so lakes never leak into the sea
  const ponds = [];
  for (const row of grid) for (const t of row) {
    if (t.pondCandidate && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => grid[t.y + dy]?.[t.x + dx]?.land))) ponds.push(t);
  }
  for (const t of ponds) { t.land = false; t.pond = true; }

  // visible area: everything around the land, plus a water margin, made square
  let minX = C, maxX = C, minY = C, maxY = C;
  for (const row of grid) for (const t of row) {
    if (!t.land && !t.pond) continue;
    minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
  }
  const size = Math.min(N, Math.max(9, maxX - minX + 4, maxY - minY + 4));
  const clamp = v => Math.max(0, Math.min(N - size, v));
  const box = { x: clamp(Math.round((minX + maxX) / 2 - size / 2 + 0.5)), y: clamp(Math.round((minY + maxY) / 2 - size / 2 + 0.5)), size };
  return { grid, box };
}

// What a region draws on a tile (or null).
function regionSprite(t) {
  const theme = t.region?.theme;
  if (!theme || !t.stage || hash(t.x, t.y, 3) >= DENSITY[theme]) return null;
  let name = pick(STAGES[theme][t.stage - 1], hash(t.x, t.y, 7));
  if (t.tier === 2 && theme === 'forest' && t.stage >= 3 && hash(t.x, t.y, 8) < 0.5) name = 'stump'; // neglect kills trees
  if (theme === 'village' && t.stage === 4 && hash(t.x, t.y, 9) < 0.3) name = 'coop';
  if (theme === 'mountain' && t.stage === 4 && hash(t.x, t.y, 9) < 0.15) name = 'rocksBig';
  return name;
}

const itemDef = type => CATALOG.find(i => i.type === type);
const footprint = def => Math.ceil(SPR[def.sprite].w / T) > 1 ? [-1, 0, 1] : [0];

// Finds a good free spot for a newly bought item. Returns {x, y} or null.
export function findSpot(state, world, type, seed) {
  const def = itemDef(type);
  const { grid } = layout(state.categories, world);
  const taken = new Set();
  for (const it of state.items) {
    const d = itemDef(it.type);
    if (d) for (const ox of footprint(d)) taken.add(`${it.x + ox},${it.y}`);
  }
  taken.add(`${C},${C}`); // the character's spot
  const big = footprint(def).length > 1;
  let best = null, bestScore = Infinity;
  for (const row of grid) for (const t of row) {
    let ok;
    if (def.place === 'water') {
      const nextToLand = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[t.y + dy]?.[t.x + dx]?.land);
      ok = !t.land && (t.pond || nextToLand) && !taken.has(`${t.x},${t.y}`);
    } else {
      ok = footprint(def).every(ox => grid[t.y][t.x + ox]?.land && !taken.has(`${t.x + ox},${t.y}`));
      if (ok && regionSprite(t)) ok = false; // don't stand on a tree
    }
    if (!ok) continue;
    // near the middle, a bit random; big things a bit further out
    const score = Math.abs(t.dist - (big ? 2.5 : 1.8)) + hash(t.x, t.y, seed) * 2.5;
    if (score < bestScore) { bestScore = score; best = { x: t.x, y: t.y }; }
  }
  return best;
}

// Draws the island onto a canvas. `frame` animates water, animals and the character.
export function drawIsland(canvas, state, world, frame = 0) {
  const { grid, box } = layout(state.categories, world);
  const worst = Math.min(100, ...Object.values(world.regions).map(r => r.health));
  const mood = healthStatus(worst).tier;

  const px = box.size * T;
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(-box.x * T, -box.y * T);

  const at = (x, y) => grid[y]?.[x];
  const isLand = (x, y) => !!at(x, y)?.land;
  const isField = (x, y) => !!at(x, y)?.field;
  const ys = [], xs = [];
  for (let i = 0; i < box.size; i++) { ys.push(box.y + i); xs.push(box.x + i); }

  // which tiles have bought items on them
  const itemsAt = new Map();
  for (const it of state.items) {
    const d = itemDef(it.type);
    if (!d) continue;
    itemsAt.set(`${it.x},${it.y}`, it);
    for (const ox of footprint(d)) if (ox) itemsAt.set(`${it.x + ox},${it.y}`, 'covered');
  }

  // 1) water everywhere, then land on top
  for (const y of ys) for (const x of xs) drawWater(ctx, x * T, y * T, frame);
  for (const y of ys) for (const x of xs) {
    const t = at(x, y);
    if (!t.land) continue;
    const tier = t.home ? 0 : t.tier;
    const variant = hash(x, y, 11) < 0.3 ? Math.floor(hash(x, y, 12) * 9) : -1; // some grass with details
    drawLand(ctx, x * T, y * T, (dx, dy) => isLand(x + dx, y + dy), tier, variant > 5 ? variant + 3 : variant);
    if (t.field) drawDirt(ctx, x * T, y * T, (dx, dy) => isField(x + dx, y + dy), tier);
  }

  // 2) things standing on the ground, top row first so lower ones overlap
  for (const y of ys) for (const x of xs) {
    const t = at(x, y);
    const key = `${x},${y}`;
    const item = itemsAt.get(key);
    if (item && item !== 'covered') {
      const d = itemDef(item.type);
      if (d && (t.land || d.place === 'water')) placeSprite(ctx, d.sprite, x, y, t.home ? 0 : t.tier, frame + x);
      continue;
    }
    if (item === 'covered') continue;
    if (x === C && y === C) {
      drawCharacter(ctx, state.mascot, C * T + 8, C * T + 14, mood, frame);
      continue;
    }
    if (t.pond) {
      const name = regionSprite(t);
      if (name) placeSprite(ctx, name, x, y, t.tier, frame);
      continue;
    }
    if (!t.land || t.home) continue;
    let name = regionSprite(t);
    // neglected land gets weeds
    if (!name && t.tier > 0 && !t.field && hash(x, y, 4) < (t.tier === 1 ? 0.3 : 0.55)) name = hash(x, y, 5) < 0.5 ? 'tuft' : 'tuft2';
    if (name) placeSprite(ctx, name, x, y, t.tier, frame + x);
  }
  ctx.restore();
}

// Draws a sprite standing on tile (x, y): centred, feet at the bottom of the tile.
function placeSprite(ctx, key, x, y, tier, frame) {
  const s = SPR[key];
  const jitter = s.w <= 16 ? Math.floor(hash(x, y, 5) * 5) - 2 : 0;
  drawSprite(ctx, key, x * T + (T - s.w) / 2 + jitter, y * T + T - s.h - (s.h > 16 ? 1 : 0), tier, Math.floor(frame / 2));
}
