// store.js — your DATA and the GAME RULES. Nothing here draws on screen.
//
// Everything is saved in the browser's localStorage (only on this device).
// The island is not saved: it is re-calculated from your task history every
// time ("replay"), so undoing a task or editing things never breaks it.

const STORAGE_KEY = 'discipline-app';

// Tweak these numbers to make the game easier or harder.
// All of these are "per difficulty point": an Easy task counts 1x, Medium 2x, Hard 3x.
export const RULES = {
  GROWTH: 0.5,        // growth a region gets per completed required task
  HEAL: 5,            // health a region gains per completed required task
  DAMAGE: 8,          // health a region loses per missed required task (or missed session of a weekly task)
  LOSS: 1,            // growth lost per miss once a region's health is already 0
  MAX_CATEGORIES: 8,
};

export const DIFFICULTY = {
  easy:   { label: 'Easy',   weight: 1, coins: 5,  bonusCoins: 2 },
  medium: { label: 'Medium', weight: 2, coins: 10, bonusCoins: 3 },
  hard:   { label: 'Hard',   weight: 3, coins: 20, bonusCoins: 5 },
};
export const weightOf = task => (DIFFICULTY[task.difficulty] || DIFFICULTY.medium).weight;
export const defaultCoins = (kind, difficulty) => DIFFICULTY[difficulty][kind === 'required' ? 'coins' : 'bonusCoins'];

export const THEMES = {
  forest:   { label: 'Forest',        icon: '🌲' },
  mountain: { label: 'Mountains',     icon: '⛰️' },
  garden:   { label: 'Flower garden', icon: '🌸' },
  farm:     { label: 'Farm fields',   icon: '🌾' },
  lake:     { label: 'Lake',          icon: '🪷' },
  village:  { label: 'Farmyard',      icon: '🐔' },
};

// Each category grows in one of 8 directions (0 = east, going anticlockwise).
export const DIRECTIONS = ['East', 'North-East', 'North', 'North-West', 'West', 'South-West', 'South', 'South-East'];
export const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
const DIR_ORDER = [0, 4, 2, 6, 1, 5, 3, 7]; // which free direction a new category gets

// ---------- dates (as text like "2026-12-21") ----------

const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => dayKey();

export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids daylight-saving surprises
}
export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export function weekStart(key) { // the Monday of that week
  const d = parseDay(key);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}
export const isSunday = key => parseDay(key).getDay() === 0;

const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- state ----------

let state = null;
export const getState = () => state;

function exampleState() {
  const today = todayKey();
  const task = (title, categoryId, kind, freq, difficulty, target = 1) => ({
    id: uid(), title, categoryId, kind, freq, target, difficulty,
    coins: defaultCoins(kind, difficulty),
    createdDay: today, archivedDay: null,
  });
  return {
    version: 1,
    createdDay: today,
    lastSeenDay: today,
    coins: 0,
    categories: [
      { id: 'fit', name: 'Fitness', emoji: '💪', theme: 'forest', dir: 0 },
      { id: 'mind', name: 'Mind', emoji: '📚', theme: 'mountain', dir: 2 },
      { id: 'home', name: 'Home', emoji: '🏠', theme: 'village', dir: 4 },
      { id: 'health', name: 'Health', emoji: '❤️', theme: 'garden', dir: 6 },
    ],
    tasks: [
      task('50 push-ups', 'fit', 'required', 'daily', 'medium'),
      task('Gym session', 'fit', 'required', 'weekly', 'hard', 3),
      task('Read 10 pages', 'mind', 'required', 'daily', 'medium'),
      task('Tidy up for 10 min', 'home', 'required', 'daily', 'easy'),
      task('Drink 2L of water', 'health', 'required', 'daily', 'easy'),
      task('Extra set of reps', 'fit', 'bonus', 'daily', 'medium'),
      task('In bed before midnight', 'health', 'bonus', 'daily', 'medium'),
    ],
    items: [],          // things bought in the shop: { id, type, x, y }
    mascot: 'puppy',    // which character lives on the island
    log: {}, // { "2026-12-21": { taskId: timesDone } }
  };
}

function isValid(s) {
  return s && s.version === 1 && typeof s.createdDay === 'string' &&
    Array.isArray(s.tasks) && Array.isArray(s.categories) && s.log && typeof s.log === 'object';
}

function normalize(s) {
  s.items ??= [];
  s.mascot ??= 'puppy';
  for (const t of s.tasks) if (!DIFFICULTY[t.difficulty]) t.difficulty = 'medium'; // older tasks
  s.coins = Number(s.coins) || 0;
  s.lastSeenDay ??= todayKey();
  return s;
}

export function load() {
  try { state = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { state = null; }
  state = isValid(state) ? normalize(state) : exampleState();
  save();
  return state;
}

export function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ---------- reading tasks ----------

export const activeOn = (task, day) => task.createdDay <= day && (!task.archivedDay || day < task.archivedDay);
export const activeTasks = () => state.tasks.filter(t => !t.archivedDay);
export const doneOn = (taskId, day) => state.log[day]?.[taskId] || 0;
export const category = id => state.categories.find(c => c.id === id);

export function weekCount(s, taskId, day) {
  const start = weekStart(day);
  let n = 0;
  for (let i = 0; i < 7; i++) n += s.log[addDays(start, i)]?.[taskId] || 0;
  return n;
}

// ---------- doing tasks ----------

function setDone(taskId, day, n) {
  state.log[day] ??= {};
  if (n > 0) state.log[day][taskId] = n;
  else {
    delete state.log[day][taskId];
    if (!Object.keys(state.log[day]).length) delete state.log[day];
  }
}

// Returns true if it counted (false if already done / weekly goal full).
export function completeTask(task) {
  const day = todayKey();
  if (task.freq === 'daily' ? doneOn(task.id, day) : weekCount(state, task.id, day) >= task.target) return false;
  setDone(task.id, day, doneOn(task.id, day) + 1);
  state.coins += task.coins;
  save();
  return true;
}

// Undo one completion from today.
export function undoTask(task) {
  const day = todayKey();
  const n = doneOn(task.id, day);
  if (!n) return false;
  setDone(task.id, day, n - 1);
  state.coins -= task.coins;
  save();
  return true;
}

// ---------- editing ----------

export function saveTask(data) {
  const existing = state.tasks.find(t => t.id === data.id);
  if (existing) Object.assign(existing, data);
  else state.tasks.push({ ...data, id: uid(), createdDay: todayKey(), archivedDay: null });
  save();
}

// Tasks are never fully erased, only "archived", so your history stays correct.
export function deleteTask(id) {
  const t = state.tasks.find(t => t.id === id);
  if (t) t.archivedDay = todayKey();
  save();
}

export function saveCategory(data) {
  const existing = category(data.id);
  if (existing) Object.assign(existing, data);
  else {
    const used = new Set(state.categories.map(c => c.dir));
    const dir = DIR_ORDER.find(d => !used.has(d)) ?? 0;
    state.categories.push({ ...data, id: uid(), dir });
  }
  save();
}

export function deleteCategory(id) {
  state.categories = state.categories.filter(c => c.id !== id);
  for (const t of state.tasks) if (t.categoryId === id && !t.archivedDay) t.archivedDay = todayKey();
  save();
}

// ---------- island shop ----------

// Everything you can buy. `sprite` is a picture name from assets.js,
// `place` says where it goes: on land or on water.
export const CATALOG = [
  { type: 'flowers',   name: 'Flowers',             price: 20,  sprite: 'flowerPink',  place: 'land' },
  { type: 'rock',      name: 'Mossy rock',          price: 25,  sprite: 'rock',        place: 'land' },
  { type: 'mushrooms', name: 'Mushrooms',           price: 30,  sprite: 'mushRed',     place: 'land' },
  { type: 'lily',      name: 'Lily pad',            price: 30,  sprite: 'lilyBig',     place: 'water' },
  { type: 'sunflower', name: 'Sunflower',           price: 40,  sprite: 'sunflower',   place: 'land' },
  { type: 'berries',   name: 'Berry bush',          price: 60,  sprite: 'berryBush',   place: 'land' },
  { type: 'boulder',   name: 'Big boulder',         price: 80,  sprite: 'boulder',     place: 'land' },
  { type: 'oak',       name: 'Oak tree',            price: 100, sprite: 'treeBig',     place: 'land' },
  { type: 'chicken',   name: 'Chicken',             price: 120, sprite: 'chicken',     place: 'land' },
  { type: 'apple',     name: 'Apple tree',          price: 150, sprite: 'treeApple',   place: 'land' },
  { type: 'chest',     name: 'Treasure chest',      price: 200, sprite: 'chest',       place: 'land' },
  { type: 'cherry',    name: 'Cherry blossom tree', price: 250, sprite: 'cherry',      place: 'land' },
  { type: 'autumn',    name: 'Autumn tree',         price: 250, sprite: 'autumn',      place: 'land' },
  { type: 'snowtree',  name: 'Snowy tree',          price: 250, sprite: 'snowTree',    place: 'land' },
  { type: 'cow',       name: 'Cow',                 price: 300, sprite: 'cow',         place: 'land' },
  { type: 'coop',      name: 'Chicken coop',        price: 400, sprite: 'coop',        place: 'land' },
];

// Buys an item and puts it at spot {x, y} (found by island.js).
export function buyItem(type, spot) {
  const def = CATALOG.find(i => i.type === type);
  if (!def || !spot || state.coins < def.price) return false;
  state.coins -= def.price;
  state.items.push({ id: uid(), type, x: spot.x, y: spot.y });
  save();
  return true;
}

export function setMascot(id) {
  state.mascot = id;
  save();
}

export function markSeen() {
  state.lastSeenDay = todayKey();
  save();
}

// ---------- backup ----------

export function exportJSON() {
  return JSON.stringify({ app: 'discipline-app', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function importJSON(text) {
  const obj = JSON.parse(text);
  const data = obj?.data ?? obj;
  if (!isValid(data)) throw new Error('This file is not a Discipline backup.');
  state = normalize(data);
  save();
}

export function resetAll() {
  state = exampleState();
  save();
}

// ---------- the game: replay history to get each region's growth + health ----------

export function healthStatus(h) {
  if (h >= 60) return { tier: 0, label: 'Thriving', cls: 'good' };
  if (h >= 30) return { tier: 1, label: 'Wilting', cls: 'warn' };
  return { tier: 2, label: 'Overgrown', cls: 'bad' };
}

export function computeWorld(s = state, today = todayKey()) {
  const regions = {};
  for (const c of s.categories) regions[c.id] = { growth: 0, health: 100 };
  const events = []; // misses, for the "while you were away" report
  const required = s.tasks.filter(t => t.kind === 'required');

  // `times` = how many sessions were missed (weekly 2/3 → 1 missing → only a third of the full penalty).
  // Harder tasks hurt more when missed.
  const miss = (task, day, times) => {
    const r = regions[task.categoryId];
    if (!r) return;
    const w = weightOf(task);
    for (let i = 0; i < times; i++) {
      if (r.health > 0) {
        r.health = Math.max(0, r.health - RULES.DAMAGE * w);
        events.push({ day, categoryId: task.categoryId, title: task.title, kind: 'miss' });
      } else {
        r.growth = Math.max(0, r.growth - RULES.LOSS * w);
        events.push({ day, categoryId: task.categoryId, title: task.title, kind: 'loss' });
      }
    }
  };

  for (let day = s.createdDay, i = 0; day <= today && i < 5000; day = addDays(day, 1), i++) {
    const log = s.log[day] || {};
    // 1) what you did that day makes regions grow and heal
    for (const t of required) {
      const r = regions[t.categoryId], n = log[t.id] || 0;
      if (n && r && activeOn(t, day)) {
        r.growth += RULES.GROWTH * weightOf(t) * n;
        r.health = Math.min(100, r.health + RULES.HEAL * weightOf(t) * n);
      }
    }
    // 2) once a day is over, missed required tasks hurt
    if (day < today) {
      for (const t of required) {
        if (!activeOn(t, day)) continue;
        if (t.freq === 'daily' && !log[t.id]) miss(t, day, 1);
        if (t.freq === 'weekly' && isSunday(day) && t.createdDay <= weekStart(day)) {
          const missing = t.target - weekCount(s, t.id, day);
          if (missing > 0) miss(t, day, missing);
        }
      }
    }
  }
  return { regions, events };
}
