// island.js — turns your progress into the island picture on a <canvas>.
//
// The world is a grid of 16x16 pixel tiles. Your character lives in the middle.
// Every category owns a slice of the island in its direction. The more "growth"
// a region has, the more land it gets and the bigger its plants/things become.
// Low health makes it wilt (fading smoothly into the healthy parts next to it).
// Bought items are placed on top, and animals walk around.
//
// buildScene() prepares everything once (after a task is ticked, etc.).
// drawScene() is called ~12 times per second and only draws what moves.

import { SPR, drawSprite, drawWater, drawLand } from './assets.js';
import { camera, MAX_ZOOM } from './camera.js';
import { drawCharacter } from './characters.js';
import { healthStatus, CATALOG, LANDMARKS, LANDMARK_GROWTH } from './store.js';

const N = 31;            // grid size (tiles)
const C = 15;            // centre tile
const T = 16;            // tile size in pixels
const STEP = 1.5;        // growth needed for each new tile of land
const PER = 2;           // growth needed for each bigger stage on a tile
const FREE = 4;          // land tiles every region gets for free
const BASE_R = 2.6;      // radius of the starting island
const FAST = 25;          // tiles that come at full speed; after that land grows more and more slowly
const CAMPFIRE_TILES = 20;  // forest tiles (on top of the free ones) before the campfire appears
const TENT_TILES = 23;      // …and the tent a few tiles (about 2–3 days) later
const CAVE_TILES = 20;      // Mind (rocky) tiles before the cave appears
const BOAT_LAND = 150;     // land tiles of the whole island before little sailboats start going by
const BLUR = 2;         // how far wilting fades into neighbours (in rounds of smoothing)

// What each region theme shows at stage 1..4 (a list = pick one at random).
const STAGES = {
  forest:   ['sprout', 'bush', 'treeSmall', 'treeBig'],
  garden:   ['leaves', ['flowerPinkSmall', 'flowerYellowSmall'], ['flowerPink', 'flowerYellow', 'flowerBlue'], ['sunflower', 'berryBush']],
  mountain: ['pebble', 'rock', 'rockGrey', ['boulder', 'rockGrey', 'rock']],
  village:  ['log', 'fence', ['fence', 'log', 'chicken'], ['fence', 'chicken', 'mushRed']],
  farm:     ['crop1', ['crop2', 'cropB2'], ['crop3', 'cropB3'], ['crop4', 'cropB4']],
  lake:     ['leaves', null, 'lily', 'lilyBig'],
};
const DENSITY = { forest: 0.75, garden: 0.7, mountain: 0.45, village: 0.45, farm: 1, lake: 0.55 };

// Animals can't walk through these.
const BLOCKING = new Set(['treeSmall', 'treeBig', 'treeApple', 'cherry', 'autumn', 'snowTree', 'roundTree',
  'boulder', 'rocksBig', 'rockGrey', 'rock', 'stump', 'log', 'fence', 'coop', 'chest', 'bush', 'berryBush', 'sunflower']);
const ANIMALS = {
  chicken: { walk: 'chickenWalk', sleep: 'chickenSleep', speed: 9, range: 2, zzz: [3, -14] },
  cow:     { walk: 'cowWalk',     sleep: 'cowSleep',     speed: 5, range: 2, zzz: [8, -20] },
  chick:   { walk: 'chickWalk',   sleep: 'chickSleep',   speed: 7, range: 1, zzz: [2, -10] },
};

// A fixed "random" number 0..1 for a text (like an animal's name), so choices stay the same.
function textHash(text, salt) {
  let h = 2166136261 ^ salt;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Streak rewards live right next to your character (these tiles are kept free for them).
export const REWARD_SPOTS = {
  nest: { x: C - 1, y: C - 1, w: 1 },
  pond: { x: C + 1, y: C + 1, w: 3 },     // 2 tiles of water; the 3rd tile becomes water with the waterfall
  waterfall: { x: C + 3, y: C, w: 1 },   // falls into the right end of the (then longer) pond
};
const FROG_EVERY = 4000, FROG_JUMP = 550; // the frog jumps every 4 s, a jump takes 0.55 s
const hasReward = (world, id) => (world.streak?.rewards || []).find(r => r.id === id);
const pondWidth = world => hasReward(world, 'waterfall') ? 3 : 2;

// A fixed "random" number 0..1 for a tile, so things don't jump around.
export function hash(x, y, salt = 0) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (v, r) => Array.isArray(v) ? v[Math.floor(r * v.length)] : v;

// Health → dryness without jumps: 80+ fresh (0), 50 dry (1), 20 or less dead (2).
const dryness = h => Math.max(0, Math.min(2, (80 - h) / 30));

function layout(categories, world) {
  const grid = [];
  const byCat = new Map(categories.map(c => [c.id, []]));
  const order = new Map(); // category id -> its tiles, in the order they become land

  for (let y = 0; y < N; y++) {
    grid.push([]);
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C;
      const dist = Math.hypot(dx, dy);
      const tile = { x, y, dist, rough: dist + (hash(x, y, 1) - 0.5) * 0.9, land: false, region: null, stage: 0, tier: 0, dry: 0 };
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
    const n = r.growth / STEP;
    const unlocked = Math.floor(n <= FAST ? n : FAST + 4 * Math.sqrt(n - FAST)) + FREE;
    const tier = healthStatus(r.health).tier;
    const tiles = byCat.get(c.id).sort((a, b) => a.rough - b.rough);
    order.set(c.id, tiles);
    tiles.forEach((t, k) => {
        if (k < unlocked) t.land = true;
        t.stage = Math.max(0, Math.min(4, Math.floor((r.growth - k * STEP) / PER)));
        t.tier = tier;
        t.dry = dryness(r.health);
        // a grown lake becomes water inside the island (newest tiles stay as shore)
        if (c.theme === 'lake' && t.stage >= 2 && t.land && t.dist > 2.2 && k < unlocked - 6) t.pondCandidate = true;
      });
  }
  // the frog pond (streak reward): one water tile with land all around it
  if (hasReward(world, 'pond')) {
    const p = REWARD_SPOTS.pond;
    const w = pondWidth(world);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= w; ox++) grid[p.y + oy][p.x + ox].land = true;
    for (let i = 0; i < w; i++) Object.assign(grid[p.y][p.x + i], { land: false, pond: true, rewardPond: true });
  }

  // only turn into pond water where it is surrounded by land, so lakes never leak into the sea
  const ponds = [];
  for (const row of grid) for (const t of row) {
    if (t.pondCandidate && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => grid[t.y + dy]?.[t.x + dx]?.land))) ponds.push(t);
  }
  for (const t of ponds) { t.land = false; t.pond = true; }

  // the waterfall gets some space around it (no trees in front of the rocks)
  if (hasReward(world, 'waterfall')) {
    const wf = REWARD_SPOTS.waterfall;
    for (let y = wf.y - 1; y <= wf.y + 2; y++) for (let x = wf.x - 1; x <= wf.x + 1; x++) { // incl. the row below the pond (tall trees there would hide it)
      if (grid[y][x].land) grid[y][x].rewardTile = true;
    }
  }

  // rewards in the sea, always just off the coast (they move outwards when the island grows)
  const sea = (x, y) => { const t = grid[y]?.[x]; return !!t && !t.land && !t.pond; };
  const allSea = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!sea(x, y)) return false;
    return true;
  };
  const extras = {};
  // 14 days: a bridge going south to a tiny 3x2 island
  if (hasReward(world, 'bridge')) {
    for (let y = C + 2; y + 4 < N; y++) {
      if (!grid[y - 1][C].land || !allSea(C - 2, y, C + 2, y + 4)) continue;
      extras.bridge = { x: C, y };
      for (let yy = y + 2; yy <= y + 3; yy++) for (let xx = C - 1; xx <= C + 1; xx++) {
        Object.assign(grid[yy][xx], { land: true, mini: true, region: null, stage: 0, tier: 0, dry: 0 });
      }
      grid[y][C].rewardWater = grid[y + 1][C].rewardWater = true;
      break;
    }
  }
  // 100 days: a 3-tile dock going out into the sea, in the character's row or column.
  // East first; if the island already reaches the edge there, west, then north.
  if (hasReward(world, 'dock')) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) {
      for (let k = 2; k < C; k++) {
        const x = C + dx * k, y = C + dy * k;
        if (!grid[y - dy]?.[x - dx]?.land) continue;
        const tiles = [0, 1, 2].map(i => ({ x: x + dx * i, y: y + dy * i }));
        const end = { x: x + dx * 3, y: y + dy * 3 };
        // sea along the dock (plus one tile past its end) and one tile on both sides of it
        const x0 = Math.min(x, end.x), x1 = Math.max(x, end.x), y0 = Math.min(y, end.y), y1 = Math.max(y, end.y);
        if (dx ? !allSea(x0, y - 1, x1, y + 1) : !allSea(x - 1, y0, x + 1, y1)) continue;
        extras.dock = { tiles, dx, dy };
        for (const t of tiles) grid[t.y][t.x].rewardWater = true;
        break;
      }
      if (extras.dock) break;
    }
  }

  // landmarks: only the ones visiting right now (see store.js), on the first fitting tile of their region
  const landmarks = [];
  const reserved = new Set();
  for (const p of Object.values(REWARD_SPOTS)) for (let oy = -1; oy <= 2; oy++) for (let i = -1; i <= p.w; i++) reserved.add(`${p.x + i},${p.y + oy}`);
  const free = t => t && !t.home && !t.rewardPond && !t.rewardTile && !t.rewardWater && !t.mini && !t.landmark && !reserved.has(`${t.x},${t.y}`);
  const inland = t => [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => grid[t.y + dy]?.[t.x + dx]?.land));
  const openSea = t => free(t) && !t.land && !t.pond && [-1, 0, 1].every(dx => { const n = grid[t.y][t.x + dx]; return n && !n.rewardWater; });
  for (const c of categories) {
    const r = world.regions[c.id];
    const visit = (world.visits || []).find(v => v.categoryId === c.id);
    if (!visit) continue;
    if (!LANDMARKS[c.theme] || !r || r.growth < LANDMARK_GROWTH - 1e-9) continue;
    const tiles = order.get(c.id).filter(t => t.land && t.dist >= 2.5);
    let spot = null;
    if (c.theme === 'lake') {
      // the fish swims in the lake's own water, or else in the sea right next to the region
      spot = order.get(c.id).find(t => t.pond && free(t));
      for (const t of tiles) {
        if (spot) break;
        spot = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => grid[t.y + dy]?.[t.x + dx]).find(n => n && free(n) && !n.land && !n.pond) || null;
      }
    } else if (c.theme === 'farm') {
      // the water mill stands at the shore: its wheel in the water, the land of the fields behind it
      for (const t of tiles) {
        const below = grid[t.y + 1]?.[t.x];
        if (free(t) && below && openSea(below)) { spot = below; break; }
      }
    } else {
      spot = tiles.find(t => free(t) && inland(t)) || tiles.find(t => free(t));
    }
    if (!spot) continue;
    spot.landmark = c.theme;
    const lm = { x: spot.x, y: spot.y, theme: c.theme, category: c, sleepy: healthStatus(r.health).tier > 0, day: r.landmarkDay, visit };
    if (c.theme === 'lake') {
      // the fish jumps back and forth between its tile and a water tile right next to it (sideways if possible)
      const water = n => n && free(n) && !n.land && (n.pond || !n.rewardWater);
      const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => grid[spot.y + dy]?.[spot.x + dx]).find(water);
      if (next) { next.landmark = c.theme; lm.to = { x: next.x, y: next.y }; }
    }
    landmarks.push(lm);
    // keep the tiles around it free (tall trees there would hide it); the raccoon and the horse get a whole clearing
    const around = c.theme === 'forest' || c.theme === 'village' ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[0, -1], [0, 1]];
    for (const [dx, dy] of around) {
      const n = grid[spot.y + dy]?.[spot.x + dx];
      if (n) n.landmarkSpace = true;
    }
  }
  extras.landmarks = landmarks;

  // cozy decorations that come with the island's size (not rewards, they stay):
  // a campfire in the forest, in a little clearing right next to its path, with two logs to sit on
  const forest = categories.find(c => c.theme === 'forest');
  const forestTiles = forest ? order.get(forest.id).filter(t => t.land).length : 0;
  if (forest && forestTiles >= FREE + CAMPFIRE_TILES) {
    const clear = t => t && t.land && free(t) && !t.landmarkSpace && !t.pond;
    const spot = order.get(forest.id).find(t => t.dist >= 4 && pathDistance(t) > 1.5 && pathDistance(t) < 2.6
      && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => clear(grid[t.y + dy]?.[t.x + dx]))));
    if (spot) {
      extras.campfire = { x: spot.x, y: spot.y, tent: forestTiles >= FREE + TENT_TILES };
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) grid[spot.y + dy][spot.x + dx].clearing = true;
    }
  }

  // smooth the dryness so wilting fades into neighbouring regions:
  // first spread it 1 tile outwards (so the core stays fully wilted), then soften the edge
  const around = (f, x, y, fn) => {
    const vals = [];
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const v = f[y + oy]?.[x + ox];
      if (v !== undefined) vals.push(v);
    }
    return fn(vals);
  };
  let field = grid.map(row => row.map(t => t.dry));
  field = field.map((row, y) => row.map((_, x) => around(field, x, y, v => Math.max(...v))));
  for (let pass = 0; pass < BLUR; pass++) {
    field = field.map((row, y) => row.map((_, x) => around(field, x, y, v => v.reduce((a, b) => a + b, 0) / v.length)));
  }
  for (const row of grid) for (const t of row) t.dryS = field[t.y][t.x];

  for (const row of grid) for (const t of row) {
    t.coast = t.land && [[0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => !grid[t.y + dy]?.[t.x + dx]?.land);
  }

  // a cave in the rocky Mind region once it is big enough (one, and it stays): the big rocks with a dark entrance,
  // a clearing around it and two stepping stones leading to the entrance
  const rocky = categories.find(c => c.theme === 'mountain');
  if (rocky && order.get(rocky.id).filter(t => t.land).length >= FREE + CAVE_TILES) {
    const clear = t => t && t.land && free(t) && !t.landmarkSpace && !t.pond && !t.clearing;
    const area = (t, fn) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!fn(grid[t.y + dy]?.[t.x + dx], dx, dy)) return false; return true; };
    const spot = order.get(rocky.id).find(t => t.dist >= 4 && area(t, (n, dx, dy) => dy === 2 ? true : clear(n)) && clear(grid[t.y + 2]?.[t.x]));
    if (spot) {
      extras.cave = { x: spot.x, y: spot.y };
      area(spot, (n, dx, dy) => { if (dy < 2 || dx === 0) n && (n.clearing = true); return true; });
    }
  }

  // visible area: everything around the land, plus a water margin, made square
  let minX = C, maxX = C, minY = C, maxY = C;
  for (const row of grid) for (const t of row) {
    if (!t.land && !t.pond && !t.rewardWater) continue;
    minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
  }
  const size = Math.min(N, Math.max(9, maxX - minX + 4, maxY - minY + 4));
  const clamp = v => Math.max(0, Math.min(N - size, v));
  const box = { x: clamp(Math.round((minX + maxX) / 2 - size / 2 + 0.5)), y: clamp(Math.round((minY + maxY) / 2 - size / 2 + 0.5)), size };
  // a big island gets sailboats going by in the sea above and below it (just decoration, see drawBoats)
  let landCount = 0;
  for (const row of grid) for (const t of row) if (t.land) landCount++;
  extras.landCount = landCount;
  if (landCount >= BOAT_LAND) extras.boats = { top: (minY - 1) * T + 12, bottom: (maxY + 1) * T + 14 }; // the water line of each lane
  return { grid, box, extras };
}

// Smooth "random" hills 0..1 (cells of 4 tiles), so trees grow in little groves instead of everywhere.
function groveNoise(x, y) {
  const S = 4, gx = Math.floor(x / S), gy = Math.floor(y / S);
  const fx = x / S - gx, fy = y / S - gy;
  const sm = v => v * v * (3 - 2 * v);
  const c = (i, j) => hash(gx + i, gy + j, 11);
  const top = c(0, 0) + (c(1, 0) - c(0, 0)) * sm(fx), bot = c(0, 1) + (c(1, 1) - c(0, 1)) * sm(fx);
  return top + (bot - top) * sm(fy);
}
// A little stepping-stone path from the middle out towards the region's direction (with a gentle curve).
// (returns how far the tile is from the path's middle line, in tiles)
function pathDistance(t) {
  const a = t.region.dir * Math.PI / 4, dx = t.x - C, dy = t.y - C;
  const along = dx * Math.cos(a) - dy * Math.sin(a);
  const side = dx * Math.sin(a) + dy * Math.cos(a);
  return along > 1.5 ? Math.abs(side - Math.sin(along * 0.5) * 1.2) : Infinity;
}
// The forest is a park: groves of trees, open meadows with flowers and bushes, and a path.
const MEADOW = [['leaves', 'tuft'], ['tuft', 'clover', 'tuft2'], ['shrub', 'flowerRed', 'flowerYellowSmall', 'clover'], ['bush', 'flowerRed', 'flowerPinkSmall', 'shrub', 'berryBush']];
function parkSprite(t) {
  const path = pathDistance(t);
  if (path < 0.55) return 'path' + (1 + Math.floor(hash(t.x, t.y, 12) * 4));
  // a small grove, or now and then a single tree (never right next to the path)
  const grove = groveNoise(t.x, t.y) > 0.7 ? hash(t.x, t.y, 3) < 0.6 : hash(t.x, t.y, 13) < 0.03;
  if (grove && path > 1.5) {
    let name = STAGES.forest[t.stage - 1];
    if (name === 'treeBig' && hash(t.x, t.y, 14) < 0.15) name = 'treeApple';
    if (t.tier === 2 && t.stage >= 3 && hash(t.x, t.y, 8) < 0.5) name = 'stump'; // neglect kills trees
    return name;
  }
  if (t.coast || hash(t.x, t.y, 3) >= 0.3) return null; // open grass (and nothing right at the water, it would look like it floats)
  return pick(MEADOW[t.stage - 1], hash(t.x, t.y, 7));
}

// What a region draws on a tile (or null).
function regionSprite(t) {
  const theme = t.region?.theme;
  if (theme === 'forest' && t.stage && t.land) return parkSprite(t);
  if (!theme || !t.stage || hash(t.x, t.y, 3) >= DENSITY[theme]) return null;
  let name = pick(STAGES[theme][t.stage - 1], hash(t.x, t.y, 7));
  if (t.tier === 2 && theme === 'forest' && t.stage >= 3 && hash(t.x, t.y, 8) < 0.5) name = 'stump'; // neglect kills trees
  if (theme === 'village' && t.stage === 4 && hash(t.x, t.y, 9) < 0.12) name = 'coop';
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
  for (const p of Object.values(REWARD_SPOTS)) for (let i = 0; i < p.w; i++) taken.add(`${p.x + i},${p.y}`); // kept free for streak rewards
  const big = footprint(def).length > 1;
  let best = null, bestScore = Infinity;
  for (const row of grid) for (const t of row) {
    let ok;
    if (def.place === 'water') {
      const nextToLand = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[t.y + dy]?.[t.x + dx]?.land);
      ok = !t.land && !t.rewardWater && !t.rewardPond && !t.landmark && (t.pond || nextToLand) && !taken.has(`${t.x},${t.y}`);
    } else {
      ok = footprint(def).every(ox => grid[t.y][t.x + ox]?.land && !taken.has(`${t.x + ox},${t.y}`));
      if (ok && footprint(def).some(ox => { const n = grid[t.y][t.x + ox]; return n.landmark || n.landmarkSpace; })) ok = false; // landmarks keep their spot
      if (ok && (regionSprite(t) || t.mini || t.clearing)) ok = false; // don't stand on a tree or the tiny reward island
    }
    if (!ok) continue;
    // near the middle, a bit random; big things a bit further out
    const score = Math.abs(t.dist - (big ? 2.5 : 1.8)) + hash(t.x, t.y, seed) * 2.5;
    if (score < bestScore) { bestScore = score; best = { x: t.x, y: t.y }; }
  }
  return best;
}

// ---------- scene: prepared once, drawn many times ----------

const animalMemory = new Map(); // keeps animals where they are when the scene is rebuilt

// past = true: a picture of an earlier day (island history), with its own animals
export function buildScene(state, world, past = false) {
  const { grid, box, extras } = layout(state.categories, world);
  const worst = Math.min(100, ...Object.values(world.regions).map(r => r.health));
  const at = (x, y) => grid[y]?.[x];
  const W = box.size * T;

  // quarter-tile dryness: mix this tile with its neighbours for a soft gradient
  const dryAt = (x, y) => (dx, dy) => {
    const v = (xx, yy) => at(xx, yy)?.dryS ?? at(x, y).dryS;
    return 0.5625 * v(x, y) + 0.1875 * v(x + dx, y) + 0.1875 * v(x, y + dy) + 0.0625 * v(x + dx, y + dy);
  };

  // the ground never moves, so draw it once onto its own canvas
  const ground = document.createElement('canvas');
  ground.width = ground.height = W;
  const g = ground.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.translate(-box.x * T, -box.y * T);
  for (let y = box.y; y < box.y + box.size; y++) for (let x = box.x; x < box.x + box.size; x++) {
    const t = at(x, y);
    if (!t.land) continue;
    const variant = hash(x, y, 11) < 0.3 ? Math.floor(hash(x, y, 12) * 9) : -1; // some grass with details
    drawLand(g, x * T, y * T, (dx, dy) => !!at(x + dx, y + dy)?.land, dryAt(x, y), variant > 5 ? variant + 3 : variant);
  }
  if (extras.bridge) {
    const { x, y } = extras.bridge;
    // a little longer than its 2 water tiles, so both ends rest on the grass (planks repeat every 4 px)
    drawSprite(g, 'bridgeTop', x * T, y * T - 8);
    drawSprite(g, 'bridgeMid', x * T, y * T + 4);
    drawSprite(g, 'bridgeMid', x * T, y * T + 8);
    drawSprite(g, 'bridgeBottom', x * T, (y + 1) * T + 8);
  }
  if (extras.dock) {
    // planks all the way, posts only at the end out in the sea; nudged onto the shore so it touches the land
    const { tiles, dx, dy } = extras.dock;
    const end = dx > 0 ? 'dockRight' : dx < 0 ? 'dockLeft' : 'bridgeTop';
    const mid = dx ? 'dockMid' : 'bridgeMid';
    tiles.forEach((t, i) => drawSprite(g, i === 2 ? end : mid, t.x * T - dx * 5, t.y * T - dy * 5));
  }

  // the 4 frames of the water animation, also prepared once
  const water = [0, 1, 2, 3].map(f => {
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const wc = c.getContext('2d');
    for (let y = 0; y < box.size; y++) for (let x = 0; x < box.size; x++) drawWater(wc, x * T, y * T, f);
    return c;
  });
  // a sleepy frog pond gets murky (drawn once in drawScene, not into the water that repeats)
  const p = REWARD_SPOTS.pond;
  const murk = hasReward(world, 'pond')?.sleepy ? { x: (p.x - box.x) * T, y: (p.y - box.y) * T, w: pondWidth(world) * T, h: T } : null;

  // which tiles have bought items on them
  const itemsAt = new Map();
  for (const it of state.items) {
    const d = itemDef(it.type);
    if (!d) continue;
    itemsAt.set(`${it.x},${it.y}`, it);
    for (const ox of footprint(d)) if (ox) itemsAt.set(`${it.x + ox},${it.y}`, 'covered');
  }

  const objects = [];   // things that stand still
  const animals = [];   // things that walk
  const blocked = new Set([`${C},${C}`]);
  const coops = [];
  const taken = new Set(); // tiles where something already stands
  const boughtCoop = state.items.find(i => i.type === 'coop');

  const addThing = (name, x, y, dry, key) => {
    if (ANIMALS[name]) {
      const mem = past ? null : animalMemory.get(key);
      const home = { x: x * T + 8, y: y * T + 15 };
      animals.push(mem ? Object.assign(mem, { home, dry }) : { key, name, home, px: home.x, py: home.y, target: null, wait: Math.random() * 3, flip: hash(x, y, 13) < 0.5, dry });
      return;
    }
    if (name === 'coop') {
      if (boughtCoop ? key !== boughtCoop.id : coops.length) name = 'chicken'; // only one coop on the island
      else coops.push({ x, y });
      if (name === 'chicken') return addThing(name, x, y, dry, key);
    }
    const s = SPR[name];
    if (!name.startsWith('path')) { taken.add(`${x},${y}`); if (s.w > T) { taken.add(`${x - 1},${y}`); taken.add(`${x + 1},${y}`); } }
    const jitter = s.w <= 16 ? Math.floor(hash(x, y, 5) * 5) - 2 : 0;
    objects.push({ name, dry, px: x * T + (T - s.w) / 2 + jitter, py: y * T + T - s.h - (s.h > 16 ? 1 : 0) - (name.startsWith('crop') ? 1 : 0), // crops sit 1 px higher (they have no soil mound)
      sort: y * T + (name.startsWith('path') ? 0 : 15), frameOffset: x });
    if (BLOCKING.has(name)) {
      blocked.add(`${x},${y}`);
      if (s.w > T) { blocked.add(`${x - 1},${y}`); blocked.add(`${x + 1},${y}`); }
    }
  };

  for (let y = box.y; y < box.y + box.size; y++) for (let x = box.x; x < box.x + box.size; x++) {
    const t = at(x, y);
    const item = itemsAt.get(`${x},${y}`);
    if (item === 'covered') continue;
    if (item) {
      const d = itemDef(item.type);
      if (d && (t.land || d.place === 'water')) addThing(d.sprite, x, y, t.home ? 0 : t.dryS, item.id);
      continue;
    }
    if (t.home && !(x === C && y === C)) continue;
    if (x === C && y === C) continue; // character, drawn separately
    if (t.rewardPond || t.rewardTile || t.mini || t.landmark || t.landmarkSpace || t.clearing) continue; // reward + landmark tiles draw their own things
    if (t.pond) {
      const name = regionSprite(t);
      if (name) addThing(name, x, y, t.dryS, `r${x},${y}`);
      continue;
    }
    if (!t.land) continue;
    let name = regionSprite(t);
    // neglected land gets weeds
    if (!name && t.tier > 0 && hash(x, y, 4) < (t.tier === 1 ? 0.3 : 0.55)) name = hash(x, y, 5) < 0.5 ? 'tuft' : 'tuft2';
    if (name) addThing(name, x, y, t.dryS, `r${x},${y}`);
  }

  const cave = extras.cave;
  if (cave) {
    const { x, y } = cave;
    addThing('rocksBig', x, y, at(x, y).dryS, 'cave');
    addThing('path2', x, y + 1, 0, 'cave-path1');
    addThing('path4', x, y + 2, 0, 'cave-path2');
    for (let dy = -2; dy <= 0; dy++) for (let dx = -2; dx <= 1; dx++) blocked.add(`${x + dx},${y + dy}`);
  }
  if (extras.boats) {
    const lanes = extras.boats, from = box.x * T, to = (box.x + box.size) * T;
    objects.push({ sort: lanes.top, draw: (ctx, time) => drawBoats(ctx, time, from, to, lanes.top, 0) });
    objects.push({ sort: lanes.bottom, draw: (ctx, time) => drawBoats(ctx, time, from, to, lanes.bottom, 1) });
  }
  const fire = extras.campfire;
  if (fire) {
    const { x, y } = fire;
    addThing('log', x - 1, y, 0, 'fire-log1');
    addThing('log', x + 1, y, 0, 'fire-log2');
    blocked.add(`${x},${y}`);
    objects.push({ sort: y * T + 15, draw: (ctx, time) => {
      drawSprite(ctx, 'campfire', x * T, y * T, 0, Math.floor(time / 180));
      drawSmoke(ctx, x * T + 8, y * T + 1, time);
    } });
    if (fire.tent) { // behind the fire, a bit to the right
      blocked.add(`${x + 1},${y - 1}`);
      objects.push({ sort: (y - 1) * T + 15, draw: ctx => drawSprite(ctx, 'tent', (x + 1) * T, (y - 1) * T + 1) });
    }
  }

  // streak rewards (hotspots = where you can tap them for a little info bubble)
  const hotspots = [];
  const nest = hasReward(world, 'nest');
  if (nest) {
    const { x, y } = REWARD_SPOTS.nest;
    blocked.add(`${x},${y}`);
    hotspots.push({ reward: nest, x: x * T, y: y * T - 12, w: T, h: T + 12 });
    objects.push({ sort: y * T + 15, draw: (ctx, time) => {
      const px = x * T, py = y * T;
      drawSprite(ctx, 'stump', px, py);
      // the bird sits in the nest; awake it looks around now and then
      if (nest.sleepy) drawSprite(ctx, 'parrotSleep', px, py - 11);
      else drawSprite(ctx, 'parrot', px, py - 11, 0, Math.floor(time / 900) % 5 === 0 ? 1 : 0, Math.floor(time / 4500) % 2 === 1);
      drawSprite(ctx, 'nest', px, py - 1);
      if (nest.sleepy) drawZzz(ctx, px + 12, py - 12, time);
    } });
  }
  const pond = hasReward(world, 'pond');
  if (pond) {
    const { x, y } = REWARD_SPOTS.pond;
    hotspots.push({ reward: pond, x: x * T, y: y * T - 8, w: pondWidth(world) * T, h: T + 8 });
    objects.push({ sort: y * T + 8, draw: (ctx, time) => {
      const px = x * T + 3, py = y * T;
      drawSprite(ctx, 'lily', px + 15, py + 2);
      drawSprite(ctx, 'lilyBig', px, py);
      // asleep: sits still on the big lily pad with closed eyes
      if (pond.sleepy) {
        drawSprite(ctx, 'frogSleep', px, py - 6);
        drawZzz(ctx, px + 12, py - 8, time);
        return;
      }
      // awake: every few seconds it jumps over to the other lily pad (always looking at the other one)
      const pads = [{ x: px, y: py - 6 }, { x: px + 15, y: py - 4 }];
      const cycle = Math.floor(time / FROG_EVERY), into = time % FROG_EVERY;
      const to = pads[cycle % 2], from = pads[(cycle + 1) % 2];
      if (into < FROG_JUMP) {
        const t = into / FROG_JUMP;
        const fx = from.x + (to.x - from.x) * t, fy = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 7;
        drawSprite(ctx, 'frogJump', fx, fy, 0, 0, to.x < from.x);
      } else {
        drawSprite(ctx, 'frog', to.x, to.y, 0, 0, to === pads[1]);
      }
    } });
  }

  const falls = hasReward(world, 'waterfall');
  if (falls) {
    const { x, y } = REWARD_SPOTS.waterfall;
    blocked.add(`${x},${y}`);
    hotspots.push({ reward: falls, x: x * T - 8, y: y * T - 22, w: 2 * T, h: 2 * T + 8 });
    objects.push({ sort: y * T + 15, draw: (ctx, time) => {
      const px = x * T, py = y * T;
      drawSprite(ctx, 'boulder', px - 8, py - 22);
      if (falls.sleepy) return; // stopped: no water falls (rocks don't sleep, so no zzz)
      const f = Math.floor(time / 110);
      drawSprite(ctx, 'wfTop', px, py - 6, 0, f);
      drawSprite(ctx, 'wfMid', px, py + 6, 0, f);
      drawSprite(ctx, 'wfBot', px, py + 18, 0, f);
    } });
  }
  if (extras.bridge) {
    const { x, y } = extras.bridge;
    const bridge = hasReward(world, 'bridge');
    hotspots.push({ reward: bridge, x: (x - 1) * T, y: y * T, w: 3 * T, h: 4 * T });
    for (let yy = y + 2; yy <= y + 3; yy++) for (let xx = x - 1; xx <= x + 1; xx++) blocked.add(`${xx},${yy}`);
    addThing('treeSmall', x - 1, y + 2, 0, 'mini-tree');
    addThing('flowerPinkSmall', x - 1, y + 3, 0, 'mini-f1');
    addThing('flowerYellowSmall', x + 1, y + 3, 0, 'mini-f2');
    objects.push({ sort: (y + 2) * T + 15, draw: (ctx, time) => {
      const px = (x + 1) * T, py = (y + 2) * T;
      drawSprite(ctx, 'chest', px, py);
      if (!bridge.sleepy && time % 1700 < 260) drawSparkle(ctx, px + 12, py + 3); // stopped: no more sparkle
    } });
  }
  if (extras.dock) {
    const { tiles } = extras.dock;
    const dock = hasReward(world, 'dock');
    const x0 = Math.min(...tiles.map(t => t.x)), y0 = Math.min(...tiles.map(t => t.y));
    const x1 = Math.max(...tiles.map(t => t.x)), y1 = Math.max(...tiles.map(t => t.y));
    hotspots.push({ reward: dock, x: x0 * T, y: y0 * T - 4, w: (x1 - x0 + 1) * T, h: (y1 - y0 + 1) * T + 4 });
  }

  for (const lm of extras.landmarks) addLandmark(lm, objects, hotspots, blocked);

  // a happy village: a straw nest with eggs next to the chicken coop, and two chicks running around in front of it
  const coop = coops[0], coopTile = coop && at(coop.x, coop.y);
  if (coopTile && coopTile.tier === 0 && coopTile.dryS < 0.3) {
    // the free tiles around the coop, nearest first
    const near = [];
    for (let dy = -1; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const t = at(coop.x + dx, coop.y + dy);
      if (Math.abs(dx) <= 1 && dy <= 0) continue; // the coop itself
      if (t && t.land && !t.home && !t.landmark && !t.clearing && !blocked.has(`${t.x},${t.y}`) && !taken.has(`${t.x},${t.y}`)) near.push(t);
    }
    near.sort((a, b) => Math.hypot(a.x - coop.x, a.y - coop.y) - Math.hypot(b.x - coop.x, b.y - coop.y));
    const side = near.shift();
    if (side) {
      const px = side.x * T, py = side.y * T + 8;
      blocked.add(`${side.x},${side.y}`);
      objects.push({ sort: side.y * T + 15, draw: ctx => {
        drawSprite(ctx, 'nest', px, py);
        for (const ex of [2, 6, 10]) drawEgg(ctx, px + ex, py - 3);
      } });
    }
    const yard = near.find(t => Math.abs(t.y - (side?.y ?? 0)) <= 1 && Math.abs(t.x - (side?.x ?? 0)) <= 2) || near[0];
    if (yard) for (const n of [1, 2]) addThing('chick', yard.x, yard.y, 0, `chick${n}`);
  }

  const walkable = (x, y) => {
    const t = at(x, y);
    return t && t.land && !blocked.has(`${x},${y}`);
  };

  // after a broken streak some animals wander off and the rest fall asleep (see store.js);
  // always the same ones, so nothing flickers
  const rule = world.streak?.animals || { awake: 1, gone: 0 };
  const byLuck = (salt) => [...animals].sort((a, b) => textHash(a.key, salt) - textHash(b.key, salt));
  const gone = new Set(byLuck(1).slice(0, Math.round(animals.length * rule.gone)).map(a => a.key));
  const staying = animals.filter(a => !gone.has(a.key));
  const awake = new Set(byLuck(2).filter(a => !gone.has(a.key)).slice(0, Math.ceil(staying.length * rule.awake - 1e-9)).map(a => a.key));
  for (const a of staying) {
    a.sleep = !awake.has(a.key);
    if (a.sleep) a.target = null;
  }
  animals.length = 0;
  animals.push(...staying);

  // where each region is (for the sparkle when you do one of its tasks): its land tile closest to its middle
  const regionSpots = {};
  for (const c of state.categories) {
    const tiles = [];
    for (const row of grid) for (const t of row) if (t.land && !t.home && t.region === c) tiles.push(t);
    if (!tiles.length) continue;
    const mx = tiles.reduce((a, t) => a + t.x, 0) / tiles.length, my = tiles.reduce((a, t) => a + t.y, 0) / tiles.length;
    const t = tiles.reduce((a, b) => Math.hypot(b.x - mx, b.y - my) < Math.hypot(a.x - mx, a.y - my) ? b : a);
    regionSpots[c.id] = { x: t.x * T + 8, y: t.y * T + 8 };
  }

  return { past, landCount: extras.landCount, box, ground, water, depth: waterDepth(grid, box), murk, objects, animals, walkable, mascot: state.mascot, mood: healthStatus(worst).tier,
    asleep: staying.filter(a => a.sleep).length, gone: gone.size, hotspots, regionSpots };
}

// One landmark: what it looks like, and where you can tap it.
const FISH_EVERY = 5200, FISH_JUMP = 900;
function addLandmark(lm, objects, hotspots, blocked) {
  const { x, y, theme, sleepy } = lm;
  const px = x * T, py = y * T;
  const L = LANDMARKS[theme];
  const info = { ...L, day: lm.day, sleepy, category: lm.category.name, landmark: true, count: lm.visit.count, until: lm.visit.until };
  const tap = (dx, dy, w, h) => hotspots.push({ reward: info, x: px + dx, y: py + dy, w, h });
  const add = (sort, draw) => objects.push({ sort, draw });
  if (theme !== 'lake' && theme !== 'farm') blocked.add(`${x},${y}`);

  if (theme === 'forest') {
    tap(-22, -10, T + 44, T + 10); // it walks around next to its log
    add(py + 15, (ctx, time) => {
      drawSprite(ctx, 'log', px, py + 2);
      if (sleepy) { drawSprite(ctx, 'raccoonSleep', px, py - 4); drawZzz(ctx, px + 13, py - 6, time); return; }
      const r = raccoonPose(time + x * 977);
      drawSprite(ctx, 'raccoon', px + r.x, py + r.y, 0, r.frame, r.flip);
    });
  } else if (theme === 'garden') {
    tap(0, -8, T, T + 8);
    add(py + 15, (ctx, time) => {
      drawSprite(ctx, 'stumpSmall', px, py + 2);
      drawSprite(ctx, 'hive', px + 2, py - 6);
      if (sleepy) { drawZzz(ctx, px + 11, py - 9, time); return; }
      // three bees buzzing around the hive
      for (let i = 0; i < 3; i++) {
        const a = time / (700 + i * 170) + i * 2.1;
        const bx = Math.round(px + 8 + Math.cos(a) * (7 + i) + Math.sin(a * 2.3) * 1.5);
        const by = Math.round(py - 1 + Math.sin(a) * 5 + Math.cos(a * 3.1));
        ctx.fillStyle = '#141b1b'; ctx.fillRect(bx, by, 1, 1);
        ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx + 1, by, 1, 1);
        if (Math.floor(time / 90 + i) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by - 1, 1, 1); } // wings
      }
    });
  } else if (theme === 'farm') {
    // the wheel turns in the water at the shore (it stops while the fields wilt)
    tap(-9, -20, 2 * T + 2, 2 * T + 4);
    add(py + 12, (ctx, time) => {
      // the lower part of the wheel is under water: only draw what is above the water line
      const line = py + 9;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px - 9, py - 30, 34, line - (py - 30));
      ctx.clip();
      drawSprite(ctx, 'mill', px - 9, py - 20, 0, sleepy ? 0 : Math.floor(time / 200) % 3);
      ctx.restore();
      // foam where the wheel goes into the water (still while it stands still)
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 8; i++) {
        const fx = px - 5 + i * 3 + (sleepy ? 0 : Math.floor(time / 150 + i) % 2);
        ctx.fillRect(fx, line - (i % 2), 2, 1);
      }
    });
  } else if (theme === 'village') {
    tap(-22, -10, 3 * T + 12, T + 18);
    add(py + 15, (ctx, time) => {
      if (sleepy) { drawSprite(ctx, 'horseSleep', px - 4, py); drawZzz(ctx, px + 14, py - 4, time); return; }
      const h = horsePose(time + x * 977);
      const hx = px - 4 + h.x, hy = py + h.y;
      if (!h.sink) return drawSprite(ctx, 'horse', hx, hy, 0, h.frame, h.flip);
      // lying down: lowered into the grass, legs (the last 3 rows) hidden
      ctx.save();
      ctx.beginPath();
      ctx.rect(hx - 1, hy - 4, 25, 13 + h.sink + 4);
      ctx.clip();
      drawSprite(ctx, 'horse', hx, hy + h.sink, 0, 0, h.flip);
      ctx.restore();
    });
  } else if (theme === 'lake') {
    const spots = [{ x: px, y: py }, lm.to ? { x: lm.to.x * T, y: lm.to.y * T } : { x: px, y: py }];
    const x0 = Math.min(spots[0].x, spots[1].x), y0 = Math.min(spots[0].y, spots[1].y);
    tap(x0 - px, y0 - py - 12, Math.abs(spots[1].x - spots[0].x) + T, Math.abs(spots[1].y - spots[0].y) + T + 12);
    const ring = (ctx, p, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x + 5, p.y + 11, 6, 1);
      ctx.fillRect(p.x + 3, p.y + 10, 2, 1); ctx.fillRect(p.x + 11, p.y + 10, 2, 1);
      ctx.globalAlpha = 1;
    };
    add(Math.max(spots[0].y, spots[1].y) + 10, (ctx, time) => {
      if (sleepy) { drawZzz(ctx, px + 6, py + 2, time); return; }
      const shifted = time + x * 977;
      const round = Math.floor(shifted / FISH_EVERY), into = shifted % FISH_EVERY;
      const from = spots[round % 2], to = spots[(round + 1) % 2];
      if (into < FISH_JUMP) {
        const t = into / FISH_JUMP;
        const fx = from.x + (to.x - from.x) * t, fy = from.y + (to.y - from.y) * t - 2 - Math.sin(t * Math.PI) * 12;
        drawSprite(ctx, 'fish', fx, fy, 0, 0, to.x > from.x); // the picture looks left: flip it when leaping right
        ring(ctx, from, 1 - t);                     // splash where it jumped out
      } else {
        // rings where it landed, then now and then while it swims there
        ring(ctx, to, into < FISH_JUMP + 600 ? 1 : (time % 2400 < 1200 ? 0.5 : 0));
      }
    });
  } else if (theme === 'mountain') {
    tap(0, -12, T, T + 12);
    add(py + 15, (ctx, time) => {
      drawSprite(ctx, 'rockGrey', px, py + 1);
      drawSprite(ctx, 'flag', px + 1, py - 11, 0, sleepy ? 0 : Math.floor(time / 160)); // hangs still while wilting
    });
  }
}

// The raccoon sits on its log, jumps down (left or right, taking turns), walks around
// for a few seconds and jumps back up. Returns its offset from the log tile, frame and facing.
const RACCOON = { CYCLE: 15000, DOWN: 7000, JUMP: 450, WALK: 5000 };
function raccoonPose(time) {
  const { CYCLE, DOWN, JUMP, WALK } = RACCOON;
  const t = time % CYCLE, dir = Math.floor(time / CYCLE) % 2 ? 1 : -1;
  const seat = { x: 0, y: -4 };
  const ground = u => ({ x: dir * (16 + 4 * Math.sin(u * Math.PI * 2 - Math.PI / 2)), y: 3 + Math.round(Math.sin(u * Math.PI * 4)) });
  const jump = (from, to, u) => ({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * 6 });
  const walkEnd = DOWN + JUMP + WALK;
  if (t < DOWN || t >= walkEnd + JUMP) {                       // sitting; looks around now and then
    return { ...seat, frame: 0, flip: Math.floor(time / 2500) % 3 === 2 };
  }
  if (t < DOWN + JUMP) {                                        // jump down
    return { ...jump(seat, ground(0), (t - DOWN) / JUMP), frame: 0, flip: dir < 0 };
  }
  if (t < walkEnd) {                                            // walk away and back again
    const u = (t - DOWN - JUMP) / WALK;
    const p = ground(u);
    const goingOut = Math.cos(u * Math.PI * 2 - Math.PI / 2) > 0;
    return { x: p.x, y: p.y, frame: Math.floor(time / 160) % 2, flip: goingOut ? dir < 0 : dir > 0 };
  }
  return { ...jump(ground(1), seat, (t - walkEnd) / JUMP), frame: 0, flip: dir > 0 }; // jump back up
}

// The horse trots along its fence and back (swaying a bit up and down), lies down for a while,
// gets up and grazes. Every round it starts in the other direction.
const HORSE = { CYCLE: 16000, TROT: 8000, LIE: 5500, DOWN: 400 };
function horsePose(time) {
  const { CYCLE, TROT, LIE, DOWN } = HORSE;
  const t = time % CYCLE, dir = Math.floor(time / CYCLE) % 2 ? 1 : -1;
  if (t < TROT) {
    const u = t / TROT, frame = Math.floor(time / 150) % 2;
    return {
      x: Math.round(dir * 16 * Math.sin(u * Math.PI * 2)),
      y: Math.round(3 - 3 * Math.cos(u * Math.PI * 4)) - frame, // sways down and up, and bobs while trotting
      frame, flip: dir * Math.cos(u * Math.PI * 2) < 0, sink: 0,
    };
  }
  const flip = dir < 0;
  const l = t - TROT;
  if (l < LIE) {                                   // lying down (sinks in, stays, gets up again)
    const sink = Math.round(3 * Math.min(1, l / DOWN, (LIE - l) / DOWN));
    return { x: 0, y: 0, frame: 0, flip, sink: Math.max(sink, 0.001) };
  }
  return { x: 0, y: 0, frame: Math.floor(time / 900) % 2, flip, sink: 0 }; // grazing
}

// Moves the animals a little. dt = seconds since last time.
// Water depth: light turquoise right at the beach, deeper blue further out. One pixel per tile,
// drawn stretched and smoothed (see drawScene), so it becomes a soft gradient.
const DEPTH_PAD = 20;                       // tiles around the island box (the wide Today card shows more sea)
const SHALLOW = [200, 250, 238, 0.35], DEEP = [20, 120, 205, 0.38];
function waterDepth(grid, box) {
  const n = box.size + 2 * DEPTH_PAD, ox = box.x - DEPTH_PAD, oy = box.y - DEPTH_PAD;
  const isLand = (x, y) => { const t = grid[y]?.[x]; return !!t && (t.land || t.pond); };
  // distance to the nearest land tile (two passes, diagonal steps count 1.4)
  const d = new Float32Array(n * n).fill(1e9);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (isLand(x + ox, y + oy)) d[y * n + x] = 0;
  const pass = (ys, xs, nb) => {
    for (const y of ys) for (const x of xs) {
      let v = d[y * n + x];
      for (const [dx, dy, w] of nb) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < n && Y < n) v = Math.min(v, d[Y * n + X] + w); }
      d[y * n + x] = v;
    }
  };
  const fwd = [...Array(n).keys()], back = [...fwd].reverse();
  pass(fwd, fwd, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]]);
  pass(back, back, [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]]);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d'), img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const t = Math.max(0, Math.min(1, (d[i] - 1) / 5));
    for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.round(SHALLOW[k] + (DEEP[k] - SHALLOW[k]) * t);
    img.data[i * 4 + 3] = Math.round(255 * (SHALLOW[3] + (DEEP[3] - SHALLOW[3]) * t));
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c, x: ox * T, y: oy * T, size: n * T };
}

export function updateScene(scene, dt) {
  for (const a of scene.animals) {
    if (!scene.past) animalMemory.set(a.key, a);
    const spec = ANIMALS[a.name];
    if (a.sleep) continue; // sleeping animals don't move
    if (a.wait > 0) { a.wait -= dt; continue; }
    if (!a.target) {
      // pick a free tile near home to walk to
      const hx = Math.floor(a.home.x / T), hy = Math.floor(a.home.y / T);
      const options = [];
      for (let oy = -spec.range; oy <= spec.range; oy++) for (let ox = -spec.range; ox <= spec.range; ox++) {
        if (scene.walkable(hx + ox, hy + oy)) options.push({ x: (hx + ox) * T + 4 + Math.random() * 8, y: (hy + oy) * T + 12 + Math.random() * 3 });
      }
      if (!options.length) { a.wait = 3; continue; }
      a.target = options[Math.floor(Math.random() * options.length)];
    }
    const dx = a.target.x - a.px, dy = a.target.y - a.py;
    const dist = Math.hypot(dx, dy);
    const step = spec.speed * dt;
    if (Math.abs(dx) > 0.5) a.flip = dx < 0;
    if (dist <= step) {
      a.px = a.target.x; a.py = a.target.y;
      a.target = null;
      a.wait = 1.5 + Math.random() * 4;
    } else {
      a.px += dx / dist * step;
      a.py += dy / dist * step;
    }
  }
}

// A small picture of one reward (2x2 tiles, drawn on water + grass), for the popup and the journal.
// silhouette: only a dark shape, for rewards you haven't found yet.
export function drawRewardPreview(canvas, id, time, silhouette = false) {
  if (canvas.width !== 2 * T) canvas.width = canvas.height = 2 * T;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 2 * T, 2 * T);
  const bg = !silhouette;
  if (bg) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) drawWater(ctx, x * T, y * T, Math.floor(time / 500) % 4);
  if (id === 'nest') {
    if (bg) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) drawLand(ctx, x * T, y * T, () => true, () => 0, -1);
    drawSprite(ctx, 'stump', 8, 14);
    drawSprite(ctx, 'parrot', 8, 3, 0, Math.floor(time / 900) % 5 === 0 ? 1 : 0);
    drawSprite(ctx, 'nest', 8, 13);
  } else if (id === 'pond') {
    drawSprite(ctx, 'lilyBig', 8, 12);
    const hop = time % 3000 < 350;
    drawSprite(ctx, hop ? 'frogJump' : 'frog', 8, 6 - (hop ? 3 : 0));
  } else if (id === 'bridge') {
    if (bg) for (let x = 0; x < 2; x++) drawLand(ctx, x * T, T, (dx, dy) => dy >= 0, () => 0, -1);
    drawSprite(ctx, 'bridgeBottom', 0, 0);
    drawSprite(ctx, 'chest', 16, 12);
    if (time % 1700 < 260) drawSparkle(ctx, 28, 15);
  } else if (id === 'waterfall') {
    drawSprite(ctx, 'boulder', 0, -14);
    const f = Math.floor(time / 110);
    drawSprite(ctx, 'wfTop', 8, 2, 0, f);
    drawSprite(ctx, 'wfMid', 8, 14, 0, f);
    drawSprite(ctx, 'wfBot', 8, 22, 0, f);
  } else if (id === 'dock') {
    drawSprite(ctx, 'dockMid', 0, 8);
    drawSprite(ctx, 'dockRight', 16, 8);
  }
  if (silhouette) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#3a3a52';
    ctx.fillRect(0, 0, 2 * T, 2 * T);
    ctx.globalCompositeOperation = 'source-over';
  }
}

// A tiny twinkle (a white plus sign), e.g. on the treasure chest.
// Boats: every round, one sailboat goes along the top, or one along the bottom, or both at once going
// opposite ways. Then a short pause. They start and end far out, so they come in from outside the picture.
const BOAT_SPEED = 16, BOAT_PAUSE = 8000;
function drawBoats(ctx, time, from, to, y, lane) {
  const out = (to - from) * 0.5 + 30;                    // the wide Today card shows extra sea at the sides
  const trip = (to - from + 2 * out) / BOAT_SPEED * 1000;
  const round = Math.floor(time / (trip + BOAT_PAUSE)), t = time % (trip + BOAT_PAUSE);
  if (t > trip) return;
  const r = hash(round, 0, 21);
  const which = r < 0.35 ? 0 : r < 0.7 ? 1 : 2;           // 0 = top only, 1 = bottom only, 2 = both
  if (which !== 2 && which !== lane) return;
  let dir = hash(round, 1, 22) < 0.5 ? 1 : -1;
  if (which === 2 && lane === 1) dir = -dir;              // two boats always row in different directions
  const k = t / trip;
  const x = dir > 0 ? from - out + k * (to - from + 2 * out) : to + out - k * (to - from + 2 * out);
  const bob = Math.round(Math.sin(time / 600 + lane) * 0.8);
  drawSprite(ctx, 'boat', x - 8, y - 19 + bob, 0, Math.floor(time / 450), dir < 0);
}

// A small egg (4x5 pixels) with a shaded bottom.
const EGG = ['.ww.', 'wwww', 'wwww', 'wwws', '.ss.'];
function drawEgg(ctx, x, y) {
  EGG.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '.') return;
    ctx.fillStyle = ch === 'w' ? '#fbf6ea' : '#d9ccb0';
    ctx.fillRect(x + rx, y + ry, 1, 1);
  }));
}

// Little grey puffs that rise from the campfire, drift a bit and fade away.
const SMOKE_MS = 2400;
function drawSmoke(ctx, x, y, time) {
  for (let i = 0; i < 3; i++) {
    const k = ((time / SMOKE_MS) + i / 3) % 1;   // 0 = just left the fire, 1 = gone
    const px = Math.round(x + Math.sin(k * 5 + i) * 2 + k * 3), py = Math.round(y - k * 16);
    const size = k < 0.3 ? 2 : k < 0.7 ? 3 : 4;
    ctx.globalAlpha = 0.8 * (1 - k);
    ctx.fillStyle = '#8f98a3';
    ctx.fillRect(px - 1, py - 1, size, size);
    ctx.globalAlpha = 1;
  }
}

function drawSparkle(ctx, x, y) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y - 1, 1, 3);
  ctx.fillRect(x - 1, y, 3, 1);
}

// A sleeping "z z" floating up next to a sleepy reward.
const ZED = ['oooo', '..o.', '.o..', 'oooo'];
function drawZzz(ctx, x, y, time) {
  for (let i = 0; i < 2; i++) {
    const t = ((time / 1800) + i / 2) % 1;         // 0..1, each z rises and fades
    const zx = Math.round(x + i * 3 + Math.sin(t * 6) * 1.5), zy = Math.round(y - t * 8);
    ctx.globalAlpha = 1 - t * 0.8;
    ZED.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch !== 'o') return;
      ctx.fillStyle = '#2b2b3a'; ctx.fillRect(zx + rx + 1, zy + ry + 1, 1, 1); // shadow
      ctx.fillStyle = '#ffffff'; ctx.fillRect(zx + rx, zy + ry, 1, 1);
    }));
  }
  ctx.globalAlpha = 1;
}

// Your character reacts for a moment: react('happy') after ticking a task, react('sad') after undoing one.
const REACT_MS = 2500;
let reaction = null;
export function react(kind) { reaction = { kind, start: performance.now() }; }
function reactionAt(time) {
  if (!reaction) return null;
  const t = time - reaction.start;
  if (t < 0 || t > REACT_MS) return null;
  const hop = t < 900 ? Math.round(Math.abs(Math.sin(t / 900 * Math.PI * 2)) * 4) : 0; // two little jumps
  return { kind: reaction.kind, hop };
}

// A little sprout pops up over a region (with sparkles) when you did one of its tasks.
const SPARKLE_MS = 1800;
const SPROUT = [ // a bright little sprout with a dark outline, so it shows on grass too
  '.oo...oo.',
  'oLLo.oLLo',
  'oLGGoGGLo',
  '.oGGGGGo.',
  '..ooGoo..',
  '...oGo...',
  '...oGo...',
  '...ooo...',
];
const SPROUT_COLOURS = { o: '#24361f', L: '#c8f58a', G: '#6cc63f' };
function drawSprout(ctx, x, y) {
  SPROUT.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '.') return;
    ctx.fillStyle = SPROUT_COLOURS[ch];
    ctx.fillRect(x + rx, y + ry, 1, 1);
  }));
}
let sparkles = [];
export function sparkle(categoryId) { sparkles.push({ categoryId, start: performance.now() }); }
function drawRegionSparkles(ctx, scene, time) {
  sparkles = sparkles.filter(s => time - s.start < SPARKLE_MS);
  for (const s of sparkles) {
    const p = scene.regionSpots?.[s.categoryId];
    const t = (time - s.start) / SPARKLE_MS;
    if (!p || t < 0) continue;
    // the sprout rises a bit and fades out
    ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    drawSprout(ctx, p.x - 4, p.y - 10 - Math.round(Math.min(1, t * 2.5) * 8));
    ctx.globalAlpha = 1;
    // white sparkles twinkling around it, one after the other
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.4, r = 9 + (i % 2) * 4;
      const on = Math.floor(t * 14 + i * 2) % 3 === 0 && t < 0.85;
      if (on) drawSparkle(ctx, Math.round(p.x + Math.cos(a) * r), Math.round(p.y - 8 + Math.sin(a) * r * 0.8));
    }
  }
}

// Draws one picture of the island. `time` is in milliseconds.
const FULL_HEIGHT = 200; // the Today island card's height before it shrinks (css/style.css)

// frame: optional { x, y, size } in tiles = the area to show (the island history keeps
// today's frame for every day, so you see the island grow); it then ignores your zoom.
export function drawScene(canvas, scene, time, frame = null) {
  const { box } = scene;
  const W = box.size * T, bx = box.x * T, by = box.y * T;
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (!cw || !ch) return; // not on screen
  const fb = frame || box, FW = fb.size * T;
  const cam = frame ? { zoom: 1, cx: null, cy: null, home: null } : camera;
  // How big the island is drawn (k = screen pixels per island pixel):
  // zoom 1 = the whole island fits; the Today card measures by its full height (FULL_HEIGHT),
  // so when it shrinks while scrolling, the picture just gets cut at the top and bottom.
  const fit = canvas.classList.contains('wide') ? FULL_HEIGHT / FW : Math.min(cw, ch) / FW;
  cam.home = { cx: fb.x * T + FW / 2, cy: fb.y * T + FW / 2 };
  cam.zoom = Math.min(MAX_ZOOM, Math.max(1, cam.zoom));
  const k = fit * cam.zoom;
  // keep the middle of the picture on the island (you can't drag it away)
  if (cam.cx !== null) {
    cam.cx = Math.min(bx + W, Math.max(bx, cam.cx));
    cam.cy = Math.min(by + W, Math.max(by, cam.cy));
  }
  const cx = cam.cx ?? cam.home.cx, cy = cam.cy ?? cam.home.cy;
  canvas._view = { k, cx, cy }; // for taps and fingers (see camera.js)
  // drawn at the phone's real resolution, so zoomed pixel art stays sharp
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const s = k * dpr, x0 = cx - cw / 2 / k, y0 = cy - ch / 2 / k; // top-left corner, in island pixels
  ctx.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);

  // water (animated, repeated as far as you can see), then the prepared ground
  const water = scene.water[Math.floor(time / 500) % 4];
  const x1 = x0 + cw / k, y1 = y0 + ch / k;
  for (let y = by + Math.floor((y0 - by) / W) * W; y < y1; y += W)
    for (let x = bx + Math.floor((x0 - bx) / W) * W; x < x1; x += W) ctx.drawImage(water, x, y);
  if (scene.depth) {
    const dp = scene.depth;
    ctx.imageSmoothingEnabled = true;  // a soft gradient, not blocks
    ctx.drawImage(dp.canvas, dp.x - T / 2, dp.y - T / 2, dp.size, dp.size);
    ctx.imageSmoothingEnabled = false;
  }
  if (scene.murk) { ctx.fillStyle = 'rgba(58, 52, 18, 0.55)'; ctx.fillRect(bx + scene.murk.x, by + scene.murk.y, scene.murk.w, scene.murk.h); }
  ctx.drawImage(scene.ground, bx, by);

  // everything standing up, sorted by how far down it is (lower = in front)
  ctx.save();
  const things = [
    ...scene.objects.map(o => ({ sort: o.sort, draw: o.draw ? () => o.draw(ctx, time) : () => drawSprite(ctx, o.name, o.px, o.py, o.dry, Math.floor(time / 450) + o.frameOffset) })),
    ...scene.animals.map(a => ({ sort: a.py, draw: () => {
      if (a.sleep) {
        const spec = ANIMALS[a.name], s = SPR[spec.sleep];
        drawSprite(ctx, spec.sleep, a.px - s.w / 2, a.py - s.h + 1, 0, 0, a.flip);
        drawZzz(ctx, a.px + (a.flip ? -spec.zzz[0] - 4 : spec.zzz[0]), a.py + spec.zzz[1], time + a.px * 37);
        return;
      }
      const moving = !!a.target && a.wait <= 0;
      const key = moving ? ANIMALS[a.name].walk : a.name;
      const s = SPR[key];
      drawSprite(ctx, key, a.px - s.w / 2, a.py - s.h + 1, 0, Math.floor(time / (moving ? 160 : 450)), a.flip);
    } })),
    { sort: C * T + 14, draw: () => drawCharacter(ctx, scene.mascot, C * T + 8, C * T + 14, scene.mood, Math.floor(time / 500), scene.past ? null : reactionAt(time)) },
  ];
  things.sort((a, b) => a.sort - b.sort);
  for (const t of things) t.draw();
  if (!scene.past) drawRegionSparkles(ctx, scene, time); // on top of everything (not in the island history)
  ctx.restore();
}
