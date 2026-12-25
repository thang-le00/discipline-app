// assets.js — loads the pixel-art images and knows where each picture sits in them.
//
// A "sprite sheet" is one image with many small pictures on it. SPR below says,
// for every picture we use, which sheet it is on and where (x, y, width, height).
//
// "tier" = how healthy a region is: 0 = thriving, 1 = wilting, 2 = overgrown.
// For plants we make browner copies of the sheets for tiers 1 and 2.

const FILES = {
  grass:   'assets/sprout/grass.png',
  water:   'assets/sprout/water.png',
  nature:  'assets/sprout/nature.png',
  plants:  'assets/sprout/plants.png',
  fences:  'assets/sprout/fences.png',
  coop:    'assets/sprout/coop.png',
  chicken: 'assets/sprout/chicken.png',
  cow:     'assets/sprout/cow.png',
  chest:   'assets/sprout/chest.png',
  ninja:   'assets/ninja/nature.png',
  frog:    'assets/ninja/frog.png',
  parrot:  'assets/ninja/parrot.png',
  bridge:  'assets/sprout/bridge.png',
  wfTop:   'assets/ninja/waterfall-top.png',
  wfMid:   'assets/ninja/waterfall-middle.png',
  wfBot:   'assets/ninja/waterfall-bottom.png',
  raccoon: 'assets/ninja/raccoon.png',
  horse:   'assets/ninja/horse.png',
  fish:    'assets/ninja/fish.png',
  flag:    'assets/ninja/flag.png',
  mill:    'assets/ninja/watermill.png',
};

// Only these sheets wilt (animals, fences, water don't).
const TINTABLE = new Set(['grass', 'nature', 'plants', 'ninja']);

export const SPR = {
  // Sprout Lands nature
  treeSmall:   { sheet: 'nature', x: 0,   y: 0,  w: 16, h: 32 },
  treeBig:     { sheet: 'nature', x: 16,  y: 0,  w: 32, h: 32 },
  treeApple:   { sheet: 'nature', x: 48,  y: 0,  w: 32, h: 32 },
  mushRed:     { sheet: 'nature', x: 80,  y: 0,  w: 16, h: 16 },
  mushBig:     { sheet: 'nature', x: 96,  y: 0,  w: 16, h: 16 },
  mushPurple:  { sheet: 'nature', x: 128, y: 0,  w: 16, h: 16 },
  sprout:      { sheet: 'nature', x: 80,  y: 16, w: 16, h: 16 },
  leaves:      { sheet: 'nature', x: 96,  y: 16, w: 16, h: 16 },
  pebble:      { sheet: 'nature', x: 112, y: 16, w: 16, h: 16 },
  rock:        { sheet: 'nature', x: 128, y: 16, w: 16, h: 16 },
  stumpSmall:  { sheet: 'nature', x: 48,  y: 32, w: 16, h: 16 },
  stump:       { sheet: 'nature', x: 64,  y: 32, w: 16, h: 16 },
  log:         { sheet: 'nature', x: 80,  y: 32, w: 16, h: 16 },
  flowerYellowSmall: { sheet: 'nature', x: 96, y: 32, w: 16, h: 16 },
  flowerYellow: { sheet: 'nature', x: 112, y: 32, w: 16, h: 16 },
  sunflower:   { sheet: 'nature', x: 128, y: 32, w: 16, h: 32 },
  berryBush:   { sheet: 'nature', x: 0,   y: 48, w: 16, h: 16 },
  bush:        { sheet: 'nature', x: 16,  y: 48, w: 16, h: 16 },
  flowerBlue:  { sheet: 'nature', x: 80,  y: 48, w: 16, h: 16 },
  flowerPinkSmall: { sheet: 'nature', x: 96, y: 48, w: 16, h: 16 },
  flowerPink:  { sheet: 'nature', x: 112, y: 48, w: 16, h: 16 },
  lily:        { sheet: 'nature', x: 112, y: 64, w: 16, h: 16 },
  lilyBig:     { sheet: 'nature', x: 128, y: 64, w: 16, h: 16 },
  // Sprout Lands crops
  crop1:  { sheet: 'plants', x: 16, y: 16, w: 16, h: 16 },
  crop2:  { sheet: 'plants', x: 16, y: 0,  w: 16, h: 16 },
  crop3:  { sheet: 'plants', x: 32, y: 0,  w: 16, h: 16 },
  crop4:  { sheet: 'plants', x: 64, y: 0,  w: 16, h: 16 },
  cropB2: { sheet: 'plants', x: 32, y: 16, w: 16, h: 16 },
  cropB3: { sheet: 'plants', x: 48, y: 16, w: 16, h: 16 },
  cropB4: { sheet: 'plants', x: 64, y: 16, w: 16, h: 16 },
  // farmyard
  fence:   { sheet: 'fences',  x: 32, y: 48, w: 16, h: 16 },
  coop:    { sheet: 'coop',    x: 0,  y: 0,  w: 48, h: 48 },
  chicken:     { sheet: 'chicken', x: 0, y: 0,  w: 16, h: 16, frames: 2 },
  chickenWalk: { sheet: 'chicken', x: 0, y: 16, w: 16, h: 16, frames: 4 },
  cow:         { sheet: 'cow',     x: 0, y: 0,  w: 32, h: 32, frames: 3 },
  cowWalk:     { sheet: 'cow',     x: 0, y: 32, w: 32, h: 32, frames: 2 },
  // sleeping animals use the "blink" picture (eyes closed)
  chickenSleep: { sheet: 'chicken', x: 16, y: 0, w: 16, h: 16 },
  cowSleep:     { sheet: 'cow',     x: 32, y: 0, w: 32, h: 32 },
  chest:   { sheet: 'chest',   x: 16, y: 16, w: 16, h: 16 },
  // streak rewards
  frog:     { sheet: 'frog',   x: 0,  y: 0, w: 16, h: 16 },
  frogJump: { sheet: 'frog',   x: 16, y: 0, w: 16, h: 16 },
  frogSleep: { sheet: 'frogSleep', x: 0, y: 0, w: 16, h: 16 },
  parrot:   { sheet: 'parrot', x: 0,  y: 0, w: 16, h: 16, frames: 2 },
  parrotSleep: { sheet: 'parrotSleep', x: 0, y: 0, w: 16, h: 16 },
  nest:     { sheet: 'nest',   x: 0,  y: 0, w: 16, h: 7 },
  bridgeTop:    { sheet: 'bridge', x: 0,  y: 0,  w: 16, h: 16 },  // bridge going down (north → south)
  bridgeMid:    { sheet: 'bridge', x: 0,  y: 16, w: 16, h: 16 },
  bridgeBottom: { sheet: 'bridge', x: 0,  y: 32, w: 16, h: 16 },
  dockLeft:     { sheet: 'bridge', x: 32, y: 0,  w: 16, h: 16 },  // bridge going sideways, used as the dock
  dockMid:      { sheet: 'bridge', x: 48, y: 0,  w: 16, h: 16 },
  dockRight:    { sheet: 'bridge', x: 64, y: 0,  w: 16, h: 16 },
  wfTop:  { sheet: 'wfTop', x: 0, y: 0, w: 16, h: 16, frames: 5 },  // waterfall, animated
  wfMid:  { sheet: 'wfMid', x: 0, y: 0, w: 16, h: 16, frames: 5 },
  wfBot:  { sheet: 'wfBot', x: 0, y: 0, w: 16, h: 16, frames: 3 },
  // region landmarks
  raccoon:      { sheet: 'raccoon', x: 0, y: 0, w: 16, h: 16, frames: 2 },
  raccoonSleep: { sheet: 'raccoonSleep', x: 0, y: 0, w: 16, h: 16 },
  horse:        { sheet: 'horse', x: 0, y: 0, w: 23, h: 16, frames: 2 },
  horseSleep:   { sheet: 'horseSleep', x: 0, y: 0, w: 23, h: 16 },
  fish:         { sheet: 'fish', x: 0, y: 0, w: 16, h: 16 },   // from the side, looking left
  flag:         { sheet: 'flag', x: 0, y: 0, w: 16, h: 16, frames: 4 },
  mill:         { sheet: 'mill', x: 0, y: 0, w: 34, h: 36, frames: 3 },
  hive:         { sheet: 'hive', x: 0, y: 0, w: 12, h: 14 },
  campfire:     { sheet: 'campfire', x: 0, y: 0, w: 16, h: 16, frames: 3 },
  tent:         { sheet: 'tent', x: 0, y: 0, w: 15, h: 15 },
  house:        { sheet: 'house', x: 0, y: 0, w: 28, h: 19 },
  boat:         { sheet: 'boat', x: 0, y: 0, w: 17, h: 21, frames: 2 }, // sails to the right; flip for left
  // Ninja Adventure
  cherry:    { sheet: 'ninja', x: 0,   y: 288, w: 48, h: 48 },
  roundTree: { sheet: 'ninja', x: 48,  y: 288, w: 48, h: 48 },
  snowTree:  { sheet: 'ninja', x: 96,  y: 288, w: 48, h: 48 },
  autumn:    { sheet: 'ninja', x: 144, y: 288, w: 48, h: 48 },
  boulder:   { sheet: 'ninja', x: 256, y: 128, w: 32, h: 32 },
  rockGrey:  { sheet: 'ninja', x: 288, y: 144, w: 16, h: 16 },
  rocksBig:  { sheet: 'ninja', x: 256, y: 80,  w: 64, h: 48 },
  tuft:      { sheet: 'ninja', x: 48,  y: 160, w: 16, h: 16 },
  tuft2:     { sheet: 'ninja', x: 80,  y: 160, w: 16, h: 16 },
  shrub:     { sheet: 'ninja', x: 16,  y: 160, w: 16, h: 16 },
  clover:    { sheet: 'ninja', x: 32,  y: 176, w: 16, h: 16 },
  flowerRed: { sheet: 'ninja', x: 48,  y: 176, w: 16, h: 16 },
  daisy:     { sheet: 'ninja', x: 96,  y: 176, w: 16, h: 16 },
  path1:     { sheet: 'ninja', x: 240, y: 288, w: 16, h: 16 }, // flat stepping stones for little paths
  path2:     { sheet: 'ninja', x: 256, y: 288, w: 16, h: 16 },
  path3:     { sheet: 'ninja', x: 272, y: 288, w: 16, h: 16 },
  path4:     { sheet: 'ninja', x: 288, y: 288, w: 16, h: 16 },
};

const sheets = {}; // name -> [tier0, tier1, tier2]

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`Could not load ${src}`));
    im.src = src;
  });
}

// Makes a dry (tier 1) or dead (tier 2) copy of a sheet by shifting colours to brown.
function tint(image, tier) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const p = data.data;
  const m = tier === 1 ? 0.5 : 0.75;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
    const [r, g, b] = tier === 1 ? [l * 1.08 + 30, l + 14, l * 0.55] : [l * 0.85 + 38, l * 0.7 + 18, l * 0.5 + 6];
    p[i] = p[i] * (1 - m) + r * m;
    p[i + 1] = p[i + 1] * (1 - m) + g * m;
    p[i + 2] = p[i + 2] * (1 - m) + b * m;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// Some pictures are "item icons" with a white outline; remove it so they sit nicely in the world.
const NO_OUTLINE = { nature: ['lily', 'lilyBig'] };

function removeWhiteOutline(image, keys) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(image, 0, 0);
  for (const key of keys) {
    const s = SPR[key];
    const data = ctx.getImageData(s.x, s.y, s.w, s.h);
    const p = data.data;
    for (let i = 0; i < p.length; i += 4) if (p[i] > 225 && p[i + 1] > 225 && p[i + 2] > 215) p[i + 3] = 0;
    ctx.putImageData(data, s.x, s.y);
  }
  return c;
}

// The Ninja Adventure waterfall is bright blue; these swap its colours for Sprout Lands' teal water.
const WATERFALL_COLOURS = {
  '114,196,230': [155, 212, 195],  // main water
  '67,177,222':  [118, 188, 176],  // darker streaks
  '54,124,152':  [78, 146, 142],   // shadow
  '255,255,255': [236, 248, 238],  // foam
  '255,254,241': [236, 248, 238],
};
function recolour(image, map) {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const to = map[`${p[i]},${p[i + 1]},${p[i + 2]}`];
    if (to === null) p[i + 3] = 0;               // null = erase this colour
    else if (to) [p[i], p[i + 1], p[i + 2]] = to;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// The bird nest isn't in any pack, so it is drawn here, pixel by pixel.
const NEST = [
  '..oooooooooooo..',
  '.olllblllbllllo.',
  'obllbllblllbllbo',
  'obbbbbbbbbbbbbbo',
  '.obblbbbblbbbbo.',
  '..oobbbbbbbboo..',
  '....oooooooo....',
];
// The beehive (a straw basket hive) is drawn here too.
const HIVE = [
  '....oooo....',
  '..ooyyyyoo..',
  '.oyllyyyyyo.',
  '.oyyyyyyydo.',
  'oddddddddddo',
  'oylyyyyyyydo',
  'oyyyyyyyyydo',
  'oddddddddddo',
  'oylyyyyyyydo',
  'oyyyyhhyyydo',
  'oddddhhddddo',
  'oyyyyhhyyydo',
  '.oyyyyyyydo.',
  '..oooooooo..',
];
// The campfire too: a ring of stones, crossed logs and a flame (3 frames side by side).
const FIRE_BASE = [
  '.....rfyyfr.....',
  '..kS.obyyblo.Sk.',
  '.kSsolbllbllosSk',
  '.ksooblbblloosk.',
  '.kSSsSoooosSSsk.',
  '..kkkkkkkkkkkk..',
];
const FLAMES = [[
  '................',
  '........r.......',
  '.......rr.......',
  '.......rfr......',
  '......rffr..r...',
  '..r...rfyfr.r...',
  '..rr.rffyffrr...',
  '...rrffyyyffr...',
  '...rffyywyyfr...',
  '....rfywwwyfr...',
], [
  '................',
  '................',
  '.......r........',
  '......rr...r....',
  '......rfr..r....',
  '...r.rffr.rr....',
  '...rrffyfrfr....',
  '....rfyyyffr....',
  '...rffyywyfr....',
  '...rfyywwyfr....',
], [
  '.........r......',
  '........rr......',
  '........rfr.....',
  '.r.....rffr.....',
  '.rr....rfyfr....',
  '..rr..rffyfr....',
  '...rrrfyyyfrr...',
  '...rffyyyyyfr...',
  '...rfyywwyyfr...',
  '....rfywwwyfr...',
]];
const FIRE = FLAMES[0].map((_, y) => FLAMES.map(f => f[y]).join('')).concat(FIRE_BASE.map(row => row.repeat(3)));
// A little sailboat: two white sails on a mast, a wooden hull and a red flag that flutters
// (2 frames). It faces right; flipped it sails left.
const SAIL = [
  '........k........',
  '.......kmk.......',
  '......kwmwk......',
  '......kwmwk......',
  '.....kwwmwwk.....',
  '.....kwwmwwk.....',
  '....kwwwmwwwk....',
  '....kswwmwwwk....',
  '...kswwwmwwwwk...',
  '...kswwwmwwwwk...',
  '..ksswwwmwwwwwk..',
  '..ksswwwmwwwwsk..',
  '.kkkkkkkmkkkkkkk.',
  '.......kmk.......',
  'kkkkkkkkkkkkkkkkk',
  'klllllllllllllllk',
  '.kbbbbbbbbbbbbbk.',
  '..kbbbbbbbbbbbk..',
  '...kkkkkkkkkkk...',
];
const FLAG_A = ['.....rrrk........', '........k........'];
const FLAG_B = ['......rrk........', '.....rr.k........'];
const BOAT = [...FLAG_A.map((row, i) => row + FLAG_B[i]), ...SAIL.map(row => row + row)];

// A small cottage for the village: red shingle roof, chimney, two windows and a door.
const HOUSE = [
  '...................kkk......',
  '...................kCk......',
  '...................kCk......',
  '......kkkkkkkkkkkkkkkk......',
  '.....kRRRRRRRRRRRRRRRRk.....',
  '....kRRrRRRrRRRrRRRrRRRk....',
  '...kRRRRRRRRRRRRRRRRRRRRk...',
  '..kRRrRRRrRRRrRRRrRRRrRRRk..',
  '.kRRRRRRRRRRRRRRRRRRRRRRRRk.',
  'kkkkkkkkkkkkkkkkkkkkkkkkkkkk',
  '.kBBBBBBBBBBBBBBBBBBBBBBBBk.',
  '..kWWkkkkWWWkkkkWWWkkkkWWk..',
  '..kWWkGgkWWWkDDkWWWkGgkWWk..',
  '..kWWkGGkWWWkDDkWWWkGGkWWk..',
  '..kWWkkkkWWWkDDkWWWkkkkWWk..',
  '..kwwwwwwwwwkDdkwwwwwwwwwk..',
  '..kSSSSSSSSSkDDkSSSSSSSSSk..',
  '..kkkkkkkkkkkkkkkkkkkkkkkk..',
  '............................',
];

// A little tent to go with the campfire.
const TENT = [
  '.......b.......',
  '.......o.......',
  '......oLo......',
  '.....oLLRo.....',
  '.....oLLRo.....',
  '....oLLLRRo....',
  '....oLLkRRo....',
  '...oLLLkRRRo...',
  '...oLLkkkRRo...',
  '..oLLLkkkRRRo..',
  '..oLLkkkkkRRo..',
  '.oLLLkkkkkRRRo.',
  '.oLLkkkkkkkRRo.',
  'oLLLkkkkkkkRRRo',
  'ooooooooooooooo',
];
function pixelSheet(rows, colors) {
  const c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  const ctx = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!colors[ch]) return;
    ctx.fillStyle = colors[ch];
    ctx.fillRect(x, y, 1, 1);
  }));
  return c;
}

export const ready = Promise.all(Object.entries(FILES).map(async ([name, src]) => {
  let im = await loadImage(src);
  if (NO_OUTLINE[name]) im = removeWhiteOutline(im, NO_OUTLINE[name]);
  if (name.startsWith('wf')) im = recolour(im, WATERFALL_COLOURS);
  if (name === 'plants') im = recolour(im, { '220,185,138': null }); // crops grow straight on the grass: no soil mound
  sheets[name] = TINTABLE.has(name) ? [im, tint(im, 1), tint(im, 2)] : [im, im, im];
})).then(() => {
  const nest = pixelSheet(NEST, { o: '#3b2418', b: '#7a4a2a', l: '#b07a45' });
  sheets.nest = [nest, nest, nest];
  const frog = closeEyes(sheets.frog[0], ctx => {
    ctx.fillStyle = '#141b1b';      // its 1-pixel eyes become 2x1 lines
    ctx.fillRect(5, 5, 2, 1);
    ctx.fillRect(8, 5, 2, 1);
  });
  sheets.frogSleep = [frog, frog, frog];
  const bird = closeEyes(sheets.parrot[0], ctx => {
    ctx.fillStyle = '#79b8ce';      // the upper eye pixel moves one down: a flat closed eye
    ctx.fillRect(8, 6, 1, 1);
    ctx.fillStyle = '#141b1b';
    ctx.fillRect(8, 7, 1, 1);
  });
  sheets.parrotSleep = [bird, bird, bird];
  const raccoon = closeEyes(sheets.raccoon[0], ctx => {
    ctx.fillStyle = '#141b1b';      // the white sparkle in its eyes goes away…
    ctx.fillRect(10, 6, 1, 1);
    ctx.fillRect(13, 6, 1, 1);
    ctx.fillStyle = '#8f3e56';      // …and a closed eyelid line shows under the mask
    ctx.fillRect(10, 7, 2, 1);
    ctx.fillRect(13, 7, 2, 1);
  });
  sheets.raccoonSleep = [raccoon, raccoon, raccoon];
  const horse = closeEyes(sheets.horse[0], ctx => {
    ctx.fillStyle = '#d14b34';      // the upper eye pixels go away: flat, closed eyes
    ctx.fillRect(17, 6, 1, 1);
    ctx.fillRect(19, 6, 1, 1);
  }, 23, 16);
  sheets.horseSleep = [horse, horse, horse];
  const hive = pixelSheet(HIVE, { o: '#3b2418', y: '#e8b04a', l: '#f6d98a', d: '#b07a2a', h: '#141b1b' });
  sheets.hive = [hive, hive, hive];
  const fire = pixelSheet(FIRE, { r: '#d9482b', f: '#f59a2f', y: '#ffd84a', w: '#fff6c4', o: '#3b2418', b: '#7a4a2a', l: '#b07a45', k: '#4a4e57', s: '#8a8f98', S: '#c3c8cf' });
  sheets.campfire = [fire, fire, fire];
  const tent = pixelSheet(TENT, { L: '#f2c36b', R: '#d48a3a', k: '#4a2a18', o: '#5a3418', b: '#7a4a2a' });
  sheets.tent = [tent, tent, tent];
  const house = pixelSheet(HOUSE, { k: '#3b2418', C: '#8a8f98', R: '#c8553d', r: '#9e3b2b', B: '#8a5a32', W: '#f1dfb8', w: '#d8c193', G: '#9fd3e6', g: '#ffffff', D: '#7a4a2a', d: '#f2c94c', S: '#a7a29a' });
  sheets.house = [house, house, house];
  const boat = pixelSheet(BOAT, { k: '#3b2418', m: '#6b4423', w: '#f6f2e4', s: '#d6cfbb', l: '#c98a4b', b: '#8a5a32', r: '#e2574c' });
  sheets.boat = [boat, boat, boat];
});

// A sleeping copy of the first picture of a sheet, with the eyes painted closed.
function closeEyes(image, paint, w = 16, h = 16) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(image, 0, 0, w, h, 0, 0, w, h);
  paint(ctx);
  return c;
}

// Copies a piece of a sheet. `dry` can be in-between (e.g. 0.4): then the
// drier version is laid on top, partly see-through, for a smooth fade.
function blit(ctx, name, sx, sy, w, h, dx, dy, dry = 0) {
  const d = Math.max(0, Math.min(2, dry));
  const lo = Math.floor(d), f = d - lo;
  ctx.drawImage(sheets[name][lo], sx, sy, w, h, dx, dy, w, h);
  if (f > 0.03 && lo < 2) {
    ctx.globalAlpha = f;
    ctx.drawImage(sheets[name][lo + 1], sx, sy, w, h, dx, dy, w, h);
    ctx.globalAlpha = 1;
  }
}

// Draws a sprite with its top-left corner at (x, y). `flip` mirrors it (facing left).
export function drawSprite(ctx, key, x, y, dry = 0, frame = 0, flip = false) {
  const s = SPR[key];
  const f = s.frames ? frame % s.frames : 0;
  x = Math.round(x);
  y = Math.round(y);
  if (!flip) return blit(ctx, s.sheet, s.x + f * s.w, s.y, s.w, s.h, x, y, dry);
  ctx.save();
  ctx.translate(x + s.w, y);
  ctx.scale(-1, 1);
  blit(ctx, s.sheet, s.x + f * s.w, s.y, s.w, s.h, 0, 0, dry);
  ctx.restore();
}

// ---------- ground tiles (16x16) ----------

export function drawWater(ctx, x, y, frame) {
  ctx.drawImage(sheets.water[0], (frame % 4) * 16, 0, 16, 16, x, y, 16, 16);
}

const QUARTERS = [[0, 0, -1, -1], [8, 0, 1, -1], [0, 8, -1, 1], [8, 8, 1, 1]];

// Grass with soft edges. Each tile is built from four 8x8 quarters, and each
// quarter looks at its neighbours to pick: corner, edge, middle or inner corner.
// land(dx, dy) says whether the neighbouring tile is land.
// dry(dx, dy) says how wilted that quarter is (0 fresh .. 2 dead), so colours fade smoothly.
export function drawLand(ctx, x, y, land, dry, variant) {
  const allLand = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].every(([dx, dy]) => land(dx, dy));
  for (const [ox, oy, dx, dy] of QUARTERS) {
    let sx, sy;
    if (allLand && variant >= 0) {             // fully inside: grass with some details
      sx = (variant % 6) * 16 + ox;
      sy = (5 + Math.floor(variant / 6)) * 16 + oy;
    } else {
      const h = land(dx, 0), v = land(0, dy), d = land(dx, dy);
      if (h && v && !d) {                      // inner corner: the little ring around point (96, 32)
        sx = dx < 0 ? 96 : 88;
        sy = dy < 0 ? 32 : 24;
      } else {
        sx = (h ? 1 : (dx < 0 ? 0 : 2)) * 16 + ox;
        sy = (v ? 1 : (dy < 0 ? 0 : 2)) * 16 + oy;
      }
    }
    blit(ctx, 'grass', sx, sy, 8, 8, x + ox, y + oy, dry(dx, dy));
  }
}
