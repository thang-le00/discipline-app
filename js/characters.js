// characters.js — the little friend who lives in the middle of your island.
//
// Each character is drawn as text: one letter = one pixel, "." = transparent.
// Only the LEFT half is written; the right half is mirrored automatically.
// Colours are in PAL. The mood bubble above them shows how your island is doing.

const PAL = {
  o: '#5e4250', // outline
  w: '#fffaf0', c: '#f3e3c3', // white, cream
  p: '#f5a8b8', P: '#e0708f', // pinks
  k: '#3a2e3f', // eyes
  b: '#9fd3ec', // light blue
  d: '#4a3d5c', D: '#352b45', v: '#b89ad9', // imp purples
  g: '#a5d16b', G: '#6fa34a', y: '#f2eaa0', // frog
  r: '#f4b26a', R: '#d9823f', // cat orange
  Y: '#ffd23f', // emoji yellow
};

export const CHARACTERS = [
  {
    id: 'puppy', name: 'Mochi', about: 'a fluffy puppy',
    happy: [[5, 4, 'w'], [4, 4, 'k'], [5, 3, 'k'], [6, 4, 'k'], [6, 7, 'k'], [7, 7, 'P']],
    sad: [[5, 5, 'b'], [7, 8, 'k']],
    half: [
      '....oooo',
      '...owwww',
      '.oowwwww',
      'occowwww',
      'occowkww',
      'occowwww',
      'occopwwk',
      'occowwww',
      '.occooww',
      '..oo.obb',
      '....owww',
      '...owwww',
      '...owwww',
      '....owwo',
      '.....oo.',
    ],
  },
  {
    id: 'imp', name: 'Nyx', about: 'a tiny devil',
    happy: [[4, 5, 'd'], [5, 5, 'k'], [4, 6, 'k'], [5, 6, 'd'], [6, 6, 'k'], [5, 8, 'o'], [6, 8, 'P'], [6, 9, 'o'], [7, 9, 'o']],
    sad: [[4, 7, 'b'], [6, 8, 'd'], [7, 8, 'P'], [6, 9, 'P']],
    half: [
      '...o....',
      '..ovo...',
      '..ovvooo',
      '...odddd',
      '..oddddd',
      '.oddwkdd',
      '.oddkkdd',
      '.odpdddd',
      '.oddddoP',
      '..oddddd',
      'ovvodddd',
      'oovodddd',
      '...odddd',
      '...oddoo',
      '....oo..',
    ],
  },
  {
    id: 'frog', name: 'Pip', about: 'a happy frog',
    happy: [[2, 2, 'w'], [3, 2, 'k'], [4, 2, 'w'], [2, 3, 'k'], [3, 3, 'w'], [4, 3, 'k'], [5, 6, 'o']],
    sad: [[2, 2, 'w'], [3, 2, 'w'], [4, 2, 'w'], [2, 3, 'w'], [2, 4, 'b'], [5, 8, 'o']],
    half: [
      '........',
      '..ooo...',
      '.owwko..',
      '.owkko..',
      '.oggoooo',
      'oggggggg',
      'ogpggggg',
      'ogggggoo',
      '.oyyyyyy',
      '.oyyyyyy',
      '.oggyyyy',
      'oGGgoyyy',
      'oGGGoooo',
      '.ooo....',
    ],
  },
  {
    id: 'cat', name: 'Tofu', about: 'a sleepy cat',
    happy: [[3, 6, 'r'], [4, 6, 'k'], [3, 7, 'k'], [4, 7, 'r'], [5, 7, 'k'], [6, 9, 'k'], [7, 10, 'k']],
    sad: [[3, 8, 'b'], [7, 10, 'k'], [6, 11, 'k']],
    half: [
      '.o......',
      '.oo.....',
      '.oRo....',
      '.orroooo',
      '.orrrrrr',
      'orrrrrrr',
      'orrwkrrr',
      'orrkkrrr',
      'orprrrrk',
      '.orrrrcc',
      '..ooorrr',
      '...orrrr',
      '...orcrr',
      '...orrrr',
      '....oooo',
    ],
  },
];

const cache = new Map();

function build(rows) {
  const full = rows.map(r => r.padEnd(8, '.')).map(r => r + [...r].reverse().join(''));
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = full.length;
  const ctx = c.getContext('2d');
  full.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    ctx.fillStyle = PAL[ch];
    ctx.fillRect(x, y, 1, 1);
  }));
  return c;
}

// face: null = normal, 'happy' = smiling (just ticked a task), 'sad' = sad (just undid one)
export function characterCanvas(id, face = null) {
  const ch = CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
  const key = face ? `${ch.id}:${face}` : ch.id;
  if (!cache.has(key)) {
    const rows = ch.half.map(r => [...r.padEnd(8, '.')]);
    for (const [x, y, colour] of (face && ch[face]) || []) rows[y][x] = colour;
    cache.set(key, build(rows.map(r => r.join(''))));
  }
  return cache.get(key);
}

// Little speech bubbles: happy (heart), meh (...), sad (rain drop).
const BUBBLES = [
  ['.ooooooo.', 'owwwwwwwo', 'owPPwPPwo', 'owPPPPPwo', 'owwPPPwwo', 'owwwPwwwo', '.oooooo..', '...oo....'],
  ['.ooooooo.', 'owwwwwwwo', 'owwwwwwwo', 'owkwkwkwo', 'owwwwwwwo', 'owwwwwwwo', '.oooooo..', '...oo....'],
  ['.ooooooo.', 'owwwbwwwo', 'owwbbbwwo', 'owbbbbbwo', 'owbbbbbwo', 'owwbbbwwo', '.oooooo..', '...oo....'],
];
// Quick reactions after you tick (happy: a smiling face) or undo a task (sad: a face with a tear).
const REACTIONS = {
  happy: [
    '.ooooooooo.',
    'owwwYYYwwwo',
    'owwYYYYYwwo',
    'owYYkYkYYwo',
    'owYYYYYYYwo',
    'owYkYYYkYwo',
    'owwYkkkYwwo',
    'owwwYYYwwwo',
    '.oooooooo..',
    '...oo......',
  ],
  sad: [
    '.ooooooooo.',
    'owwwYYYwwwo',
    'owwYYYYYwwo',
    'owYYkYkYYwo',
    'owYYbYYYYwo',
    'owYYkkkYYwo',
    'owwkYYYkwwo',
    'owwwYYYwwwo',
    '.oooooooo..',
    '...oo......',
  ],
};

function bubbleCanvas(tier) { // tier 0..2, or 'happy' / 'sad'
  const key = `bubble${tier}`;
  if (!cache.has(key)) {
    const rows = REACTIONS[tier] || BUBBLES[tier];
    const c = document.createElement('canvas');
    c.width = rows[0].length;
    c.height = rows.length;
    const ctx = c.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = PAL[ch];
      ctx.fillRect(x, y, 1, 1);
    }));
    cache.set(key, c);
  }
  return cache.get(key);
}

// Draws the character standing with its feet at (cx, bottom). `mood` is a tier 0..2.
// `reaction` (optional): { kind: 'happy' | 'sad', hop } right after you ticked or undid a task.
export function drawCharacter(ctx, id, cx, bottom, mood, frame, reaction = null) {
  const img = characterCanvas(id, reaction?.kind); // the face smiles or looks sad too
  const bob = reaction ? (reaction.kind === 'happy' ? reaction.hop : 0) : frame % 2; // happy hops, sad stands still
  ctx.fillStyle = 'rgba(60, 40, 50, 0.25)';      // shadow
  ctx.fillRect(cx - 5, bottom - 1, 10, 2);
  ctx.drawImage(img, cx - 8, bottom - img.height - bob);
  const b = bubbleCanvas(reaction ? reaction.kind : mood);
  if (reaction || mood > 0 || frame % 4 < 2) ctx.drawImage(b, cx + 3, bottom - img.height - b.height - 1 - (reaction ? bob : 0));
}
