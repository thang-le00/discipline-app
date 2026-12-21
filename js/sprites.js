// sprites.js — all the pixel art.
//
// Small pictures ("sprites") are written as text: every character is one pixel,
// "." means transparent, and every other letter is a colour from PAL below.
// Bigger things (grass, water, fields, the house) are drawn with code instead.
//
// "tier" = how healthy a region is: 0 = thriving, 1 = wilting, 2 = overgrown.

export const PAL = {
  g: '#1e5a3c', G: '#2f8a46', l: '#79c94a',          // plant greens (dark, mid, light)
  t: '#9a6a3c', T: '#5e3b22',                         // wood / trunk
  s: '#9aa9b8', S: '#5e6b7d', q: '#d3dde6',           // stone (mid, dark, highlight)
  w: '#f4f4f4', W: '#c7cdd8',                         // white / shaded white
  r: '#c8434f', R: '#82283a',                         // roof red
  e: '#ecd3a5', E: '#c39a6b',                         // wall beige
  b: '#5fb3f2', k: '#1a1c2c',                         // window blue, near-black
  y: '#ffd66b', o: '#ef7d57', p: '#f59ac4', v: '#a77ee0', // flowers
};

// When a region wilts, plant colours are swapped for these.
const DRY  = { g: '#4d5626', G: '#7f8a34', l: '#c0b55a', p: '#c99aa8', v: '#9b8aa8', y: '#d6be6a', o: '#c99a6a' };
const DEAD = { g: '#45341f', G: '#6e5232', l: '#9c7a4c', p: '#8f6e66', v: '#7a6660', y: '#a58a58', o: '#94704c' };

const VINE = '#3d8b3d', VINE_LIGHT = '#6cbf4a', CRACK = '#2a2030';

const ART = {
  sprout: [
    'l...l',
    'Gl.lG',
    '.GlG.',
    '..g..',
  ],
  bush: [
    '...gGGg...',
    '..gGlGGg..',
    '.gGGGlGGg.',
    'gGlGGGGlGg',
    'gGGGGGGGGg',
    '.gGGGGGGg.',
    '..gggggg..',
  ],
  tree: [
    '....gggg....',
    '..ggGGGGgg..',
    '.gGGlGGGGGg.',
    '.gGllGGGGGg.',
    'gGGlGGGGGGGg',
    'gGGGGGGGlGGg',
    'gGGGGGGGGGGg',
    '.gGGGGGGGGg.',
    '..ggGGGGgg..',
    '....gggg....',
    '.....tT.....',
    '.....tT.....',
    '....ttTT....',
  ],
  pine: [
    '......gg......',
    '.....gGGg.....',
    '....gGlGGg....',
    '.....gGGg.....',
    '....gGlGGg....',
    '...gGlGGGGg...',
    '..gGGGGGGGGg..',
    '....gGlGGg....',
    '...gGlGGGGg...',
    '..gGlGGGGGGg..',
    '.gGGGGGGGGGGg.',
    'gggggggggggggg',
    '......tT......',
    '......tT......',
    '.....ttTT.....',
  ],
  pebbles: [
    '.qs......',
    'qssS..qs.',
    'sSSS.sSSS',
  ],
  rock: [
    '...qqss...',
    '..qssssS..',
    '.qsssssSS.',
    'qssssssSSS',
    'sssssSSSSS',
    '.SSSSSSSS.',
  ],
  hill: [
    '.....qs.....',
    '....qssS....',
    '...qsssSS...',
    '...sssSSS...',
    '..qsssSSSS..',
    '.qssssSSSSS.',
    '.sssssSSSSS.',
    'qsssssSSSSSS',
    'SSSSSSSSSSSS',
  ],
  mountain: [
    '.......ww.......',
    '......wwws......',
    '.....wwwssS.....',
    '....wqwssSSS....',
    '....qssssSSS....',
    '...qsssssSSSS...',
    '...sssssSSSSS...',
    '..qssssssSSSSS..',
    '..sssssssSSSSS..',
    '.qsssssssSSSSSS.',
    '.ssssssssSSSSSS.',
    'qssssssssSSSSSSS',
    'SSSSSSSSSSSSSSSS',
  ],
  flower: [
    '.ppp.',
    'ppypp',
    '.ppp.',
    '..G..',
    'lGG..',
    '..Gl.',
    '..G..',
  ],
  flowers: [
    '.p......y..',
    'pyp....yoy.',
    '.p..v...y..',
    '.G.vyv..G..',
    'lG..v..lGp.',
    '.Gl.G...Gyp',
    '..GGG..GG..',
  ],
  flowerbush: [
    '...gGGGg....',
    '..gGpGGpGg..',
    '.gGpypGGGGg.',
    'gGGGpGGpGGGg',
    'gGpGGGpypGGg',
    'gpypGGGpGGpg',
    'gGpGGpGGGpyp',
    '.gGGpypGGGg.',
    '..gggpggggg.',
  ],
  fence: [
    't..t..t..t..',
    'tTTtTTtTTtTT',
    't..t..t..t..',
    'tTTtTTtTTtTT',
    't..t..t..t..',
  ],
  tent: [
    '.....r......',
    '....rRr.....',
    '...rRRrr....',
    '..rRRkrrr...',
    '.rRRkkkrrr..',
    'rRRRkkkrrrr.',
  ],
  hut: [
    '.....TT.....',
    '....TttT....',
    '...TttttT...',
    '..TttttttT..',
    '.TttttttttT.',
    'TTTTTTTTTTTT',
    '.eeeeeeeeee.',
    '.eebbeeTTee.',
    '.eebbeeTTee.',
    '.eeeeeeTTee.',
    '.EEEEEETTEE.',
  ],
  cottage: [
    '..........SS..',
    '....RRRRRRSS..',
    '...RrrrrrrrR..',
    '..RrrrrrrrrrR.',
    '.RrrrrrrrrrrrR',
    'RRRRRRRRRRRRRR',
    '.wwwwwwwwwwww.',
    '.wbbwwwwwwbbw.',
    '.wbbwwTTwwbbw.',
    '.wwwwwTTwwwww.',
    '.wwwwwTTwwwww.',
    '.WWWWWTTWWWWW.',
  ],
  weed: [
    'l....l',
    '.l.l.G',
    'lG.lG.',
    '.GgGg.',
  ],
  reeds: [
    '.T...T.',
    '.T.T.T.',
    '.G.T.G.',
    'lG.G.Gl',
    '.GlGlG.',
    '..GGG..',
  ],
};

// Which sprite each theme shows at growth stage 1..4.
// "farm" and "lake" are drawn as whole tiles instead (see drawFarm / drawLake).
export const STAGES = {
  forest:   ['sprout', 'bush', 'tree', 'pine'],
  mountain: ['pebbles', 'rock', 'hill', 'mountain'],
  garden:   ['sprout', 'flower', 'flowers', 'flowerbush'],
  village:  ['fence', 'tent', 'hut', 'cottage'],
};

const BUILDINGS = new Set(['tent', 'hut', 'cottage', 'fence']);
const STONES = new Set(['pebbles', 'rock', 'hill', 'mountain']);

// ---------- helpers ----------

// A tiny random number generator that always gives the same numbers for the
// same seed, so the island looks the same every time you open the app.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function strSeed(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function fromRows(rows) {
  const h = rows.length;
  const w = Math.max(...rows.map(r => r.length));
  const px = new Array(w * h).fill(null);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') px[y * w + x] = ch; }));
  return { w, h, px };
}

function colour(ch, tier) {
  if (ch.startsWith('#')) return ch;
  return (tier === 1 ? DRY[ch] : tier === 2 ? DEAD[ch] : undefined) ?? PAL[ch];
}

function toCanvas(sprite, tier) {
  const c = document.createElement('canvas');
  c.width = sprite.w;
  c.height = sprite.h;
  const ctx = c.getContext('2d');
  sprite.px.forEach((ch, i) => {
    if (!ch) return;
    ctx.fillStyle = colour(ch, tier);
    ctx.fillRect(i % sprite.w, Math.floor(i / sprite.w), 1, 1);
  });
  return c;
}

// Ivy grows up from the bottom of a sprite.
function addVines(s, amount, rand) {
  const { w, h, px } = s;
  const strands = Math.max(1, Math.round(w * amount * 0.6));
  for (let i = 0; i < strands; i++) {
    let x = Math.floor(rand() * w);
    let y = h - 1;
    while (y >= 0 && !px[y * w + x]) y--;
    if (y < 0) continue;
    const len = Math.floor(h * amount * (0.6 + rand()));
    for (let j = 0; j < len && y >= 0; j++) {
      if (px[y * w + x]) px[y * w + x] = rand() < 0.35 ? VINE_LIGHT : VINE;
      if (rand() < 0.35) {
        const lx = x + (rand() < 0.5 ? -1 : 1);
        if (lx >= 0 && lx < w && px[y * w + lx]) px[y * w + lx] = VINE_LIGHT;
      }
      y--;
      if (rand() < 0.3) x = Math.min(w - 1, Math.max(0, x + (rand() < 0.5 ? -1 : 1)));
    }
  }
}

// Dark crack lines on walls / stones.
function addCracks(s, count, rand) {
  const { w, h, px } = s;
  for (let i = 0; i < count; i++) {
    let x, y, tries = 0;
    do { x = Math.floor(rand() * w); y = Math.floor(rand() * h * 0.7); } while (!px[y * w + x] && ++tries < 30);
    if (!px[y * w + x]) continue;
    const len = 3 + Math.floor(rand() * 4);
    for (let j = 0; j < len; j++) {
      if (x < 0 || x >= w || y >= h || !px[y * w + x]) break;
      px[y * w + x] = CRACK;
      y++;
      if (rand() < 0.5) x += rand() < 0.5 ? -1 : 1;
    }
  }
}

const cache = new Map();

// Returns a ready-to-draw canvas for a named sprite at a health tier.
export function getSprite(name, tier = 0) {
  const key = `${name}:${tier}`;
  if (cache.has(key)) return cache.get(key);
  const base = fromRows(ART[name]);
  const s = { ...base, px: [...base.px] };
  const rand = rng(strSeed(key));
  if (BUILDINGS.has(name) && tier > 0) {
    addVines(s, tier === 1 ? 0.25 : 0.5, rand);
    if (tier === 2) addCracks(s, 2, rand);
  }
  if (STONES.has(name) && tier === 2) addCracks(s, 2, rand);
  const c = toCanvas(s, tier);
  cache.set(key, c);
  return c;
}

// ---------- the house in the middle ----------

export function getHouse(tier = 0) {
  const key = `house:${tier}`;
  if (cache.has(key)) return cache.get(key);
  const W = 28, H = 26;
  const s = { w: W, h: H, px: new Array(W * H).fill(null) };
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) s.px[y * W + x] = c; };
  const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, c); };

  rect(18, 2, 3, 8, '#7d6a6a');           // chimney
  rect(18, 2, 3, 1, '#5a4a4a');
  rect(5, 13, 19, 12, 'e');               // walls
  rect(5, 13, 19, 1, 'E');
  rect(5, 24, 19, 1, 'E');
  for (let i = 0; i <= 10; i++) {         // roof, a triangle growing downwards
    const y = 3 + i, hw = 1 + i;
    for (let x = 14 - hw; x <= 14 + hw; x++) {
      const edge = x === 14 - hw || x === 14 + hw || i === 10;
      set(x, y, edge || (i % 3 === 2 && x % 2 === 0) ? 'R' : 'r');
    }
  }
  rect(12, 18, 5, 7, 'T');                // door
  rect(13, 19, 3, 5, 't');
  set(15, 21, 'y');
  for (const wx of [7, 19]) {             // windows
    rect(wx - 1, 15, 5, 5, 'W');
    rect(wx, 16, 3, 3, 'b');
    set(wx, 16, 'w');
  }
  rect(4, 25, 21, 1, 'S');                // foundation

  const rand = rng(strSeed(key));
  if (tier >= 1) addVines(s, tier === 1 ? 0.3 : 0.6, rand);
  if (tier === 2) {
    addCracks(s, 4, rand);
    for (const wx of [7, 19]) { rect(wx, 16, 3, 3, 'k'); set(wx + 2, 18, 'b'); set(wx, 17, 'b'); } // broken windows
    for (let i = 0; i < 5; i++) set(9 + Math.floor(rand() * 10), 6 + Math.floor(rand() * 6), 'k'); // holes in roof
  }
  const c = toCanvas(s, 0);
  cache.set(key, c);
  return c;
}

// ---------- whole-tile ground drawing (16x16 each) ----------

const GRASS = [
  ['#5bb04d', '#4a9a41', '#7cc95f'],
  ['#a3a650', '#8d9043', '#c2c16a'],
  ['#9a8150', '#82693f', '#b39a66'],
];
export const WATER = ['#24559e', '#3a72c4', '#7fb2ec'];

export function drawGrass(ctx, x, y, tier, seed) {
  const [base, dark, light] = GRASS[tier];
  const rand = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(x, y, 16, 16);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = rand() < 0.5 ? dark : light;
    const px = x + Math.floor(rand() * 15), py = y + Math.floor(rand() * 15);
    ctx.fillRect(px, py, 1, 1);
    if (rand() < 0.5) ctx.fillRect(px + 1, py - 1, 1, 1); // little tuft
  }
}

export function drawWater(ctx, x, y, frame, seed) {
  ctx.fillStyle = WATER[0];
  ctx.fillRect(x, y, 16, 16);
  const rand = rng(seed);
  for (let i = 0; i < 2; i++) {
    const wx = Math.floor(rand() * 12), wy = Math.floor(rand() * 14);
    const shift = (frame + Math.floor(rand() * 4)) % 4;
    ctx.fillStyle = shift === 0 ? WATER[2] : WATER[1];
    ctx.fillRect(x + ((wx + shift) % 13), y + wy, 3, 1);
  }
}

export function drawSand(ctx, x, y, seed) {
  const rand = rng(seed);
  ctx.fillStyle = '#ecd39a';
  ctx.fillRect(x, y, 16, 16);
  ctx.fillStyle = '#d6b97c';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + Math.floor(rand() * 16), y + Math.floor(rand() * 16), 1, 1);
}

export function drawFarm(ctx, x, y, stage, tier) {
  ctx.fillStyle = '#7a4f2e';
  ctx.fillRect(x, y, 16, 16);
  const sprout = colour('l', tier), stalk = colour('G', tier);
  const wheat = tier === 2 ? '#8a7048' : tier === 1 ? '#c9a95a' : '#e2b84a';
  const wheatDark = tier === 2 ? '#6e5838' : '#c9962e';
  for (let row = 0; row < 4; row++) {
    const fy = y + row * 4;
    ctx.fillStyle = '#5e3b22';
    ctx.fillRect(x, fy + 3, 16, 1);               // furrow
    for (let col = 1; col < 16; col += 3) {
      if (stage === 2) { ctx.fillStyle = sprout; ctx.fillRect(x + col, fy + 2, 1, 1); }
      if (stage === 3) { ctx.fillStyle = stalk; ctx.fillRect(x + col, fy + 1, 1, 2); ctx.fillStyle = sprout; ctx.fillRect(x + col, fy, 1, 1); }
      if (stage === 4) { ctx.fillStyle = wheatDark; ctx.fillRect(x + col, fy + 1, 1, 2); ctx.fillStyle = wheat; ctx.fillRect(x + col - 1, fy, 2, 2); }
    }
  }
}

const LAKE = [['#3a86d4', '#7fc0f5'], ['#4f8a7a', '#79a898'], ['#6b6a48', '#8a8660']];

export function drawLake(ctx, x, y, stage, tier, frame, seed) {
  const [base, shine] = LAKE[tier];
  ctx.fillStyle = base;
  ctx.fillRect(x, y, 16, 16);
  const rand = rng(seed);
  ctx.fillStyle = shine;
  ctx.fillRect(x + ((Math.floor(rand() * 10) + frame) % 12), y + 2 + Math.floor(rand() * 12), 2, 1);
  if (stage >= 3) {                                // lily pad
    const lx = x + 3 + Math.floor(rand() * 7), ly = y + 3 + Math.floor(rand() * 7);
    ctx.fillStyle = colour('G', tier);
    ctx.fillRect(lx, ly, 4, 2);
    ctx.fillRect(lx + 1, ly - 1, 2, 1);
    ctx.fillStyle = base;
    ctx.fillRect(lx + 2, ly, 1, 1);
    if (stage >= 4) {                              // lily flower
      ctx.fillStyle = colour('p', tier);
      ctx.fillRect(lx, ly - 1, 1, 1);
      ctx.fillRect(lx - 1, ly, 1, 1);
      ctx.fillStyle = colour('y', tier);
      ctx.fillRect(lx, ly, 1, 1);
    }
  }
}
