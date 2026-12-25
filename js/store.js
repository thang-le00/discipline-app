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

// Weekly tasks count per week (Monday to Sunday). "Every 2 weeks" tasks count per 2 weeks,
// starting on the Monday of the week the task was made.
export const PERIOD_DAYS = { weekly: 7, biweekly: 14 };
export function periodStart(task, day) {
  const monday = weekStart(day);
  if (task.freq !== 'biweekly') return monday;
  const first = weekStart(task.createdDay || day);
  const weeks = Math.round((parseDay(monday) - parseDay(first)) / (7 * 864e5));
  return weeks % 2 === 0 ? monday : addDays(monday, -7); // (also right for days before the task existed)
}
export const periodEnd = (task, day) => addDays(periodStart(task, day), (PERIOD_DAYS[task.freq] || 7) - 1);
// how often a weekly / every-2-weeks task was done in the period of that day
export function periodCount(s, task, day) {
  const start = periodStart(task, day);
  let n = 0;
  for (let i = 0; i < (PERIOD_DAYS[task.freq] || 7); i++) n += s.log[addDays(start, i)]?.[task.id] || 0;
  return n;
}

const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- state ----------

let state = null;
export const getState = () => state;

function exampleState() {
  const today = todayKey();
  const task = (title, categoryId, kind, freq, difficulty, target = 1, groupId = null) => ({
    id: uid(), title, categoryId, kind, freq, target, difficulty, groupId,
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
      task('Gym session', 'fit', 'required', 'weekly', 'hard', 3, 'sport'),
      task('Volleyball', 'fit', 'required', 'weekly', 'hard', 3, 'sport'),
      task('Read 10 pages', 'mind', 'required', 'daily', 'medium'),
      { ...task('Clean the room', 'home', 'required', 'daily', 'easy'), minutes: 10 },
      task('Drink 2L of water', 'health', 'required', 'daily', 'easy'),
      task('Extra set of reps', 'fit', 'bonus', 'daily', 'medium'),
      task('In bed before midnight', 'health', 'bonus', 'daily', 'medium'),
    ],
    // either/or groups: their tasks' percentages only have to add up to 100%
    groups: [{ id: 'sport', name: 'Sport', freq: 'weekly' }],
    items: [],          // things bought in the shop: { id, type, x, y }
    mascot: 'puppy',    // which character lives on the island
    seenRewards: [],    // streak rewards whose popup was shown
    times: {},          // timed tasks: how long each session took, { day: { taskId: [{ min, coins }] } }
    visits: [],         // landmark visits: { day, at (time in ms), categoryId }
    partial: {},        // daily tasks done partly: { day: { taskId: { p, coins } } }
    log: {}, // { "2026-12-21": { taskId: timesDone } }
  };
}

function isValid(s) {
  return s && s.version === 1 && typeof s.createdDay === 'string' &&
    Array.isArray(s.tasks) && Array.isArray(s.categories) && s.log && typeof s.log === 'object';
}

function normalize(s) {
  s.times ??= {};   // timed tasks: how long each session took, { day: { taskId: [{ min, coins }] } }
  s.items ??= [];
  s.groups ??= [];
  s.mascot ??= 'puppy';
  s.seenRewards ??= [];
  s.visits ??= [];
  s.partial ??= {}; // daily tasks done partly: { day: { taskId: { p: 0.25 | 0.5 | 0.75, coins } } }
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

// ---------- either/or groups ----------

// The group a task belongs to (only required tasks with the same rhythm as the group count).
export function groupFor(s, t) {
  if (!t.groupId || t.kind !== 'required') return null;
  return (s.groups || []).find(g => g.id === t.groupId && g.freq === t.freq) || null;
}

// ---------- partly done (daily tasks) ----------
// Hold the circle to say "25 / 50 / 75 % done". It counts fully toward a good day, but the reward
// (coins and growth) is smaller on purpose and not shown: 75% → 50%, 50% → 25%, 25% → nothing.
export const PARTIAL_STEPS = [0.25, 0.5, 0.75];
const PARTIAL_REWARD = { 0.25: 0, 0.5: 0.25, 0.75: 0.5 };
export const partialOn = (taskId, day, s = state) => (s.log[day]?.[taskId] ? 0 : s.partial?.[day]?.[taskId]?.p || 0);
function clearPartial(taskId, day) {
  const e = state.partial[day]?.[taskId];
  if (!e) return;
  state.coins -= e.coins; // give back what the partial step gave
  delete state.partial[day][taskId];
  if (!Object.keys(state.partial[day]).length) delete state.partial[day];
}
// p = 0 removes it. Returns true if it changed.
export function setPartial(task, p, day = todayKey()) {
  if (task.freq !== 'daily' || !canEditDay(day) || !activeOn(task, day) || (p && !PARTIAL_STEPS.includes(p))) return false;
  if (doneOn(task.id, day)) undoTask(task, day); // it was fully done: now only partly
  clearPartial(task.id, day);
  if (p) {
    const coins = Math.round(task.coins * PARTIAL_REWARD[p]);
    (state.partial[day] ??= {})[task.id] = { p, coins };
    state.coins += coins;
  }
  save();
  return true;
}

// How much of a task is done (0..1): today for daily tasks, this week for weekly ones.
export function progressOf(s, t, day) {
  if (t.freq === 'daily') return (s.log[day]?.[t.id] || 0) > 0 ? 1 : partialOn(t.id, day, s);
  return Math.min(1, periodCount(s, t, day) / t.target);
}

// Active required tasks in a group, and their summed progress (1 = 100% = fulfilled).
export function groupProgress(s, g, day) {
  const members = s.tasks.filter(t => activeOn(t, day) && groupFor(s, t) === g);
  return { members, sum: members.reduce((a, t) => a + progressOf(s, t, day), 0) };
}

export function createGroup(name, freq) {
  const g = { id: uid(), name, freq };
  state.groups.push(g);
  return g.id;
}

// A day's daily "units": every ungrouped daily required task, and every daily group, counts once.
// weight = difficulty (a group weighs like its hardest task), progress = 0..1.
export function dailyUnits(day, s = state) {
  const units = [];
  for (const t of s.tasks) {
    if (t.kind !== 'required' || t.freq !== 'daily' || !activeOn(t, day) || groupFor(s, t)) continue;
    const p = (s.log[day]?.[t.id] || 0) > 0 ? 1 : partialOn(t.id, day, s);
    units.push({ done: p === 1, progress: p, weight: weightOf(t) });
  }
  for (const g of (s.groups || []).filter(g => g.freq === 'daily')) {
    const { members, sum } = groupProgress(s, g, day);
    if (members.length) units.push({ done: sum >= 1, progress: Math.min(1, sum), weight: Math.max(...members.map(weightOf)) });
  }
  return units;
}

// ---------- day score & streak ----------

export const GOOD_DAY = 0.7; // a day scoring 70% or more is a "good day"

// Difficulty-weighted share of the day's required daily tasks (0..1), or null if there were none.
export function dayScore(day, s = state) {
  const units = dailyUnits(day, s);
  const total = units.reduce((a, u) => a + u.weight, 0);
  return total ? units.reduce((a, u) => a + u.weight * u.progress, 0) / total : null;
}

// Rewards for good days in a row. They are never taken away, but they can get "sleepy".
export const STREAK_REWARDS = [
// "hint" is shown in the journal before you have it; "diary" is its line in the journal's diary.
  { id: 'nest',      days: 3,   emoji: '🪺', name: 'Bird nest',   text: 'A little bird moved in after 3 good days in a row.',
    who: 'the little bird', hint: 'A little bird is looking for a quiet place to live.', diary: 'A little bird moved into a nest' },
  { id: 'pond',      days: 7,   emoji: '🐸', name: 'Frog pond',   text: 'A frog found a home after a whole week of good days.',
    who: 'the frog', hint: 'Something green loves to jump around in the water.', diary: 'A frog found a home in the new pond' },
  { id: 'bridge',    days: 14,  emoji: '🌉', name: 'Bridge & tiny island', text: 'Two weeks in a row! A bridge leads to a tiny island with a treasure chest.',
    who: 'the treasure chest', still: 'stopped sparkling', hint: 'There is land just off the coast… if only you could get there.', diary: 'A bridge now leads to a tiny island with a treasure chest' },
  { id: 'waterfall', days: 30,  emoji: '💧', name: 'Waterfall',   text: 'A whole month of good days. Water now falls from the rocks.',
    who: 'the waterfall', still: 'stopped falling', hint: 'The rocks hold more water than they show.', diary: 'Water started falling from the rocks' },
  { id: 'dock',      days: 100, emoji: '⚓', name: 'Little dock', text: '100 good days in a row. You built a dock out into the sea.',
    who: 'the dock', still: 'went quiet', hint: 'One day, the sea will call you.', diary: 'You built a little dock out into the sea' },
];

// Good days in a row. Days without daily tasks are skipped (they neither break nor grow it).
// Today only counts once it is good, so an unfinished today never breaks the streak.
//
// Rewards: reaching N good days in a row unlocks a reward for good.
// The bird and the frog live like the chickens: after a day that wasn't good they start
// today asleep, and wake up once you finished a few tasks today (ANIMAL_REWARDS: how many).
// The other rewards (bridge, waterfall, dock) follow the streak:
// when a streak breaks, the newest awake one stops (only if none is asleep yet).
// Every 7 bad days without a good day, the next older one falls asleep too.
// 3 good days in a row wake everything up again.
//
// Animals (chickens, cows): if the last finished day was not good, they all start today asleep.
// Every task done today wakes some up; after 5 tasks (or a good day) all are awake.
// After 2 bad days in a row half of them wander off, after 7 bad days two thirds.
// They come back after 3 good days in a row.
export const ANIMAL_RULES = { WAKE_TASKS: 5, HALF_GONE: 2, MOST_GONE: 7 };
export const ANIMAL_REWARDS = { nest: 2, pond: 4 }; // tasks today that wake the bird / the frog

export function streakInfo(s = state, today = todayKey()) {
  let best = 0, run = 0, bad = 0, slump = 0; // slump = longest bad stretch since animals last came back
  let goodDays = 0;
  const events = [];   // the island's diary: { day, emoji, text }
  const note = (day, emoji, text) => events.push({ day, emoji, text });
  const nameOf = id => STREAK_REWARDS.find(r => r.id === id);
  const unlocked = []; // in order of unlocking: { id, day }
  const sleepy = new Set();
  const newestAwake = () => [...unlocked].reverse().find(u => !sleepy.has(u.id) && !(u.id in ANIMAL_REWARDS));

  const goodDay = day => {
    run++; bad = 0; goodDays++;
    best = Math.max(best, run);
    if (run >= 3) {
      if (sleepy.size) note(day, '☀️', `3 good days in a row: ${[...sleepy].map(id => nameOf(id).who).join(' and ')} ${[...sleepy].every(id => nameOf(id).still) ? 'came back' : 'woke up again'}`);
      if (slump >= ANIMAL_RULES.HALF_GONE) note(day, '🐾', 'The animals that wandered off came back home');
      sleepy.clear(); slump = 0;
    }
    for (const r of STREAK_REWARDS) {
      if (run < r.days || unlocked.some(u => u.id === r.id)) continue;
      unlocked.push({ id: r.id, day });
      note(day, r.emoji, `${r.diary} (${r.days} good days in a row)`);
      if (r.id === 'pond') note(day, '📖', 'You found this journal');
    }
  };
  const fallAsleep = (day, why) => {
    const r = nameOf(newestAwake().id);
    sleepy.add(r.id);
    note(day, r.still ? '⏸️' : '💤', `${why}: ${r.who} ${r.still || 'fell asleep'}`); // things don't sleep, they stop
  };
  const badDay = day => {
    if (run > 0 && !sleepy.size && newestAwake()) fallAsleep(day, `The ${run}-day streak ended`);
    run = 0; bad++;
    if (bad === ANIMAL_RULES.HALF_GONE && slump < bad) note(day, '🐾', 'Half of the animals wandered off');
    if (bad === ANIMAL_RULES.MOST_GONE && slump < bad) note(day, '🐾', 'More animals wandered off');
    slump = Math.max(slump, bad);
    if (bad % 7 === 0 && newestAwake()) fallAsleep(day, 'A whole week without a good day');
  };

  for (let d = s.createdDay; d < today; d = addDays(d, 1)) {
    const sc = dayScore(d, s);
    if (sc === null) continue;
    if (sc >= GOOD_DAY) goodDay(d); else badDay(d);
  }
  const brokenBefore = bad > 0; // the last finished day was not a good day
  const todayScore = dayScore(today, s);
  const todayGood = todayScore !== null && todayScore >= GOOD_DAY;
  if (todayGood) goodDay(today);

  const tasksToday = Object.values(s.log[today] || {}).reduce((a, n) => a + n, 0);
  const napping = id => brokenBefore && !todayGood && tasksToday < ANIMAL_REWARDS[id]; // bird / frog still asleep today
  const rewards = unlocked.map(u => {
    const nap = u.id in ANIMAL_REWARDS;
    return { ...STREAK_REWARDS.find(r => r.id === u.id), day: u.day, nap, sleepy: nap ? napping(u.id) : sleepy.has(u.id) };
  });
  const next = STREAK_REWARDS.find(r => !unlocked.some(u => u.id === r.id)) || null;

  const animals = {
    awake: !brokenBefore || todayGood ? 1 : Math.min(1, tasksToday / ANIMAL_RULES.WAKE_TASKS), // share awake
    gone: slump >= ANIMAL_RULES.MOST_GONE ? 2 / 3 : slump >= ANIMAL_RULES.HALF_GONE ? 1 / 2 : 0,  // share wandered off
    tasksToday,
  };
  return { current: run, best, todayScore, todayGood, rewards, next, animals, events, goodDays };
}

// Rewards whose "new!" popup was already shown.
export function markRewardSeen(id) {
  if (!state.seenRewards.includes(id)) state.seenRewards.push(id);
  save();
}

// ---------- timed tasks ----------
// A task can have an expected time (task.minutes, e.g. "Clean the room · 10 min").
// When you tick it you say how long it took. Within the time: full reward.
// Longer (a messier room…) gives less: expected / taken, but never below half.
// It still counts as done for the day score and streak.
// Deadlines ("by 19:00"): ticked later = LATE_FACTOR of the reward (coins and growth); it still counts
// as done. A hidden DEADLINE_GRACE minutes after the deadline still count as in time.
export const LATE_FACTOR = 0.5;
const DEADLINE_GRACE = 15;
const minutesOf = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export function isLate(task, when = new Date()) {
  if (!task.deadline) return false;
  return when.getHours() * 60 + when.getMinutes() > minutesOf(task.deadline) + DEADLINE_GRACE;
}

export const TIME_FLOOR = 0.5;
export function timeFactor(task, min) {
  if (!task.minutes || !min) return 1;
  return Math.max(TIME_FLOOR, Math.min(1, task.minutes / min));
}
const sessionsOf = (s, taskId, day) => s.times?.[day]?.[taskId] || [];
// What n sessions of a task on a day are worth (n for normal tasks, less if timed ones took too long).
function sessionWorth(s, t, day, n) {
  const times = sessionsOf(s, t.id, day);
  let worth = 0;
  for (let i = 0; i < n; i++) worth += timeFactor(t, times[i]?.min) * (times[i]?.late ? LATE_FACTOR : 1);
  return worth;
}
// How long the sessions of a task took on a day (minutes), e.g. for "took 15 min".
export const timesOn = (taskId, day, s = state) => sessionsOf(s, taskId, day).map(x => x.min).filter(Boolean);
export const lateOn = (taskId, day, s = state) => sessionsOf(s, taskId, day).some(x => x.late);

// Returns what you got ({ coins, factor, min }), or false if it didn't count (already done / weekly goal full).
// min = how many minutes it took (only for timed tasks).
// day: today, or yesterday (to add something you forgot to tick); no other days.
export const canEditDay = day => day === todayKey() || (day === addDays(todayKey(), -1) && day >= state.createdDay);
// late: only for yesterday (you say if you made the deadline); today it is decided by the clock.
export function completeTask(task, min = null, day = todayKey(), lateYesterday = false) {
  if (!canEditDay(day) || !activeOn(task, day)) return false;
  if (task.freq === 'daily' ? doneOn(task.id, day) : periodCount(state, task, day) >= task.target) return false;
  if (task.freq === 'daily') clearPartial(task.id, day); // finished it after all: the full reward instead
  setDone(task.id, day, doneOn(task.id, day) + 1);
  const late = !!task.deadline && (day === todayKey() ? isLate(task) : lateYesterday);
  const factor = timeFactor(task, min) * (late ? LATE_FACTOR : 1);
  const coins = Math.round(task.coins * factor);
  state.coins += coins;
  if ((task.minutes && min) || task.deadline) ((state.times[day] ??= {})[task.id] ??= []).push({ min: task.minutes ? min : null, coins, late });
  if (task.kind === 'required' && day === todayKey()) checkVisits(task, day); // visitors only come for today
  save();
  return { coins, factor, min, late };
}

// ---------- landmark visits ----------
// An unlocked landmark comes to visit for 12 hours when
//  - all of today's required daily tasks are done (once a day), or
//  - a weekly task (or weekly either/or group) reaches its goal for the week (once a week each).
// So several can visit at the same time. Each time it is the one that has been away the
// longest (and isn't already here), so they take turns.
export const VISIT_HOURS = 12;
const VISIT_MS = VISIT_HOURS * 36e5;

export function unlockedLandmarks(s = state, world = computeWorld(s)) {
  return s.categories.filter(c => LANDMARKS[c.theme] && world.regions[c.id]?.landmarkDay);
}

function checkVisits(task, day) {
  if (task.freq === 'daily') {
    const units = dailyUnits(day);
    if (units.length && units.every(u => u.done)) startVisit(day, `day:${day}`);
    return;
  }
  const g = groupFor(state, task);
  if (g) { if (groupProgress(state, g, day).sum >= 1) startVisit(day, `week:${g.id}:${periodStart(task, day)}`); }
  else if (periodCount(state, task, day) >= task.target) startVisit(day, `week:${task.id}:${periodStart(task, day)}`);
}

function startVisit(day, source) {
  const now = Date.now();
  // one visit per reason (older saves have no source: those were daily visits)
  if (state.visits.some(v => (v.source || `day:${v.day}`) === source)) return;
  const here = new Set(currentVisits(now).map(v => v.categoryId));
  const pool = unlockedLandmarks().filter(c => !here.has(c.id));
  if (!pool.length) return;
  const lastSeen = c => Math.max(-1, ...state.visits.filter(v => v.categoryId === c.id).map(v => v.at));
  const next = pool.reduce((a, b) => lastSeen(b) < lastSeen(a) ? b : a);
  state.visits.push({ day, at: now, categoryId: next.id, source });
}

// The landmarks visiting right now: [{ categoryId, at, until, count, source }].
export function currentVisits(now = Date.now(), s = state) {
  return s.visits
    .filter(v => now - v.at < VISIT_MS && now >= v.at && s.categories.some(c => c.id === v.categoryId))
    .map(v => ({ ...v, until: v.at + VISIT_MS, count: s.visits.filter(x => x.categoryId === v.categoryId && x.at <= v.at).length }));
}

// Undo one completion from today.
export function undoTask(task, day = todayKey()) {
  if (!canEditDay(day)) return false;
  const n = doneOn(task.id, day);
  if (!n) return false;
  setDone(task.id, day, n - 1);
  const timed = state.times[day]?.[task.id];
  state.coins -= timed?.length ? timed.pop().coins : task.coins; // take back exactly what it gave
  if (timed && !timed.length) delete state.times[day][task.id];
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

// Remembers which tasks were in a calendar file, so a later file can cancel their events.
export function markReminded(ids) {
  for (const t of state.tasks) if (ids.includes(t.id)) t.remindedBefore = true;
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
  { type: 'coop',      name: 'Chicken coop',        price: 400, sprite: 'coop',        place: 'land', once: true },
];

// Buys an item and puts it at spot {x, y} (found by island.js).
export function buyItem(type, spot) {
  const def = CATALOG.find(i => i.type === type);
  if (!def || !spot || state.coins < def.price) return false;
  if (def.once && state.items.some(i => i.type === type)) return false; // e.g. only one chicken coop
  state.coins -= def.price;
  state.items.push({ id: uid(), type, x: spot.x, y: spot.y, day: todayKey() }); // day: for the island history
  save();
  return true;
}

export function moveItem(id, spot) {
  const it = state.items.find(i => i.id === id);
  if (it && spot) { it.x = spot.x; it.y = spot.y; save(); }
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

// ---------- presets: ready-made task lists ----------
// Using one retires your current tasks (their history stays, so the island keeps everything)
// and adds the preset's tasks from today on. Categories and either/or groups it needs are added.
const presetTask = (title, categoryId, kind, freq, difficulty, target = 1, groupId = null) =>
  ({ title, categoryId, kind, freq, target, difficulty, groupId });
const task = presetTask;
export const PRESETS = [{
  id: 'discipline',
  name: 'Discipline plan',
  emoji: '🔥',
  about: 'Strength every day, training 5× and sport 3× a week, Tagesschau, Japanese, Mom by 19:00, home chores by 20:00.',
  categories: [
    { id: 'fit', name: 'Fitness', emoji: '💪', theme: 'forest', dir: 0 },
    { id: 'mind', name: 'Mind', emoji: '📚', theme: 'mountain', dir: 2 },
    { id: 'home', name: 'Home', emoji: '🏠', theme: 'village', dir: 4 },
    { id: 'health', name: 'Health', emoji: '❤️', theme: 'garden', dir: 6 },
  ],
  groups: [
    { id: 'sport', name: 'Sport', freq: 'weekly' },
    { id: 'train', name: 'Training', freq: 'weekly' },
    { id: 'strength', name: 'Strength', freq: 'daily' },
  ],
  tasks: [
    task('50 push-ups', 'fit', 'required', 'daily', 'medium', 1, 'strength'),
    task('30 squats + 30 sit-ups', 'fit', 'required', 'daily', 'medium', 1, 'strength'),
    task('Gym session', 'fit', 'required', 'weekly', 'medium', 3, 'sport'),
    task('Volleyball', 'fit', 'required', 'weekly', 'medium', 3, 'sport'),
    task('Volleyball 100×', 'fit', 'required', 'weekly', 'medium', 5, 'train'),
    task('15 min workout', 'fit', 'required', 'weekly', 'medium', 5, 'train'),
    task('Watch Tagesschau', 'mind', 'required', 'daily', 'easy'),
    task('Japanese 30 min', 'mind', 'required', 'weekly', 'easy', 3),
    task('Drink 2L of water', 'health', 'required', 'daily', 'easy'),
    task('Stretching 10 min', 'health', 'required', 'daily', 'easy'),
    { ...task('Call or text Mom', 'home', 'required', 'daily', 'easy'), deadline: '19:00', remind: true },
    { ...task('Laundry', 'home', 'required', 'weekly', 'easy', 1), deadline: '20:00', remind: true },
    { ...task('Vacuum my room', 'home', 'required', 'biweekly', 'medium', 1), deadline: '20:00', remind: true },
    { ...task('Clean the bathroom', 'home', 'required', 'biweekly', 'medium', 1), deadline: '20:00', remind: true },
    task('Sleep 7 hours', 'health', 'bonus', 'daily', 'medium'),
    task('10,000 steps', 'health', 'bonus', 'daily', 'medium'),
    task('Up right away, no snooze', 'health', 'bonus', 'daily', 'medium'),
    task('Make my bed', 'home', 'bonus', 'daily', 'easy'),
  ],
}];

export function applyPreset(id) {
  const p = PRESETS.find(x => x.id === id);
  if (!p) return false;
  const today = todayKey();
  for (const t of state.tasks) if (!t.archivedDay) t.archivedDay = today;
  for (const c of p.categories) {
    if (state.categories.some(x => x.id === c.id)) continue;
    if (state.categories.length >= RULES.MAX_CATEGORIES) continue;
    state.categories.push({ ...c, dir: freeDir(c.dir) });
  }
  for (const g of p.groups) if (!state.groups.some(x => x.id === g.id)) state.groups.push({ ...g });
  for (const t of p.tasks) {
    if (!state.categories.some(c => c.id === t.categoryId)) continue;
    state.tasks.push({ ...t, id: uid(), coins: defaultCoins(t.kind, t.difficulty), createdDay: today, archivedDay: null });
  }
  save();
  return true;
}
// a free direction on the island for a new category (the wanted one if it is still free)
function freeDir(want) {
  const used = new Set(state.categories.map(c => c.dir));
  for (let k = 0; k < 8; k++) { const d = (want + k) % 8; if (!used.has(d)) return d; }
  return want;
}

export function resetAll() {
  const mascot = state?.mascot;   // a fresh island, but you keep your character
  state = exampleState();
  if (mascot) state.mascot = mascot;
  save();
}

// ---------- the game: replay history to get each region's growth + health ----------

export function healthStatus(h) {
  if (h >= 60) return { tier: 0, label: 'Thriving', cls: 'good' };
  if (h >= 30) return { tier: 1, label: 'Wilting', cls: 'warn' };
  return { tier: 2, label: 'Overgrown', cls: 'bad' };
}

// Landmarks: when a region grows big, its landmark is unlocked (one per theme).
// It stays unlocked while the region keeps its size. Only one visits the island at a time
// (see startVisit), and it rests while its region wilts.
export const LANDMARK_GROWTH = 15; // about 2 weeks of one medium daily task
export const LANDMARKS = {
  forest:   { emoji: '🦝', name: 'Raccoon', visit: 'The raccoon came to visit',     arrive: 'You met a raccoon in the forest',      leave: 'The raccoon left the forest' },
  garden:   { emoji: '🐝', name: 'Beehive', visit: 'The bees are buzzing in the garden',     arrive: 'You found bees in the flower garden',    leave: 'The bees left the flower garden' },
  farm:     { emoji: '⚙️', name: 'Water mill', still: true, visit: 'The water mill is turning',  arrive: 'A water mill was built by the fields', leave: 'The water mill fell apart' },
  village:  { emoji: '🐴', name: 'Horse', visit: 'The horse came to visit',       arrive: 'You met a horse in the farmyard',          leave: 'The horse left the farmyard' },
  lake:     { emoji: '🐟', name: 'Fish', visit: 'The fish is jumping in the lake',        arrive: 'You spotted a fish in the lake',         leave: 'The fish swam away' },
  mountain: { emoji: '🚩', name: 'Summit flag', still: true, visit: 'The flag is waving on the mountains', arrive: 'You planted a flag on the mountains',    leave: 'The flag on the mountains fell down' },
};

export function computeWorld(s = state, today = todayKey()) {
  const regions = {};
  for (const c of s.categories) regions[c.id] = { growth: 0, health: 100, landmarkDay: null };
  const landmarkEvents = []; // for the journal's diary
  const events = []; // misses, for the "while you were away" report
  const required = s.tasks.filter(t => t.kind === 'required');

  // `sessions` = how many sessions were missed, can be a fraction
  // (weekly 2/3 → 1 missing → only a third of the full penalty). Harder tasks hurt more.
  // Health goes down first; once it is 0, the rest of the penalty takes away growth (land).
  const miss = (task, day, sessions) => {
    const r = regions[task.categoryId];
    if (!r || sessions <= 0) return;
    const w = weightOf(task);
    let damage = RULES.DAMAGE * w * sessions;
    const fromHealth = Math.min(r.health, damage);
    r.health -= fromHealth;
    damage -= fromHealth;
    if (fromHealth > 0) events.push({ day, categoryId: task.categoryId, title: task.title, kind: 'miss' });
    if (damage > 0.001) {
      r.growth = Math.max(0, r.growth - RULES.LOSS * w * damage / (RULES.DAMAGE * w));
      events.push({ day, categoryId: task.categoryId, title: task.title, kind: 'loss' });
    }
  };

  // An either/or group is fine when its members' progress adds up to 100%.
  // If not, only the missing part is punished, shared by the members
  // (in proportion to how much each one is missing).
  const judgeGroup = (members, day) => {
    const p = members.map(t => progressOf(s, t, day));
    const sum = p.reduce((a, b) => a + b, 0);
    if (sum >= 1) return;
    const shortfall = 1 - sum;
    const missingTotal = p.reduce((a, b) => a + (1 - b), 0);
    members.forEach((t, i) => miss(t, day, t.target * (1 - p[i]) * shortfall / missingTotal));
  };

  for (let day = s.createdDay, i = 0; day <= today && i < 5000; day = addDays(day, 1), i++) {
    const log = s.log[day] || {};
    // 1) what you did that day makes regions grow and heal
    for (const t of required) {
      const r = regions[t.categoryId], n = log[t.id] || 0;
      if (n && r && activeOn(t, day)) {
        const worth = sessionWorth(s, t, day, n); // timed tasks that took too long count a bit less
        r.growth += RULES.GROWTH * weightOf(t) * worth;
        r.health = Math.min(100, r.health + RULES.HEAL * weightOf(t) * worth);
      } else if (r && t.freq === 'daily' && activeOn(t, day)) {
        const worth = PARTIAL_REWARD[partialOn(t.id, day, s)] || 0; // partly done: a little growth
        r.growth += RULES.GROWTH * weightOf(t) * worth;
        r.health = Math.min(100, r.health + RULES.HEAL * weightOf(t) * worth);
      }
    }
    // 2) once a day is over, missed required tasks hurt
    if (day < today) {
      // daily tasks are judged every day; weekly / every-2-weeks ones on the last day of their period
      // (only full periods: a task made mid-week starts counting next week)
      const counts = t => activeOn(t, day) && (t.freq === 'daily' || (day === periodEnd(t, day) && t.createdDay <= periodStart(t, day)));
      for (const t of required) {
        if (!counts(t) || groupFor(s, t)) continue;
        if (t.freq === 'daily' && !log[t.id]) miss(t, day, 1 - partialOn(t.id, day, s)); // partly done: partly missed
        else if (t.freq !== 'daily') miss(t, day, t.target - periodCount(s, t, day));
      }
      for (const g of s.groups || []) {
        const members = required.filter(t => counts(t) && groupFor(s, t) === g);
        if (members.length) judgeGroup(members, day);
      }
    }
    // 3) landmarks arrive (or leave) when a region gets big enough (or shrinks again)
    for (const c of s.categories) {
      const r = regions[c.id], L = LANDMARKS[c.theme];
      if (!L) continue;
      const big = r.growth >= LANDMARK_GROWTH - 1e-9;
      if (big && !r.landmarkDay) {
        r.landmarkDay = day;
        landmarkEvents.push({ day, emoji: L.emoji, text: `${L.arrive} · ${c.name}` });
      } else if (!big && r.landmarkDay) {
        r.landmarkDay = null;
        landmarkEvents.push({ day, emoji: '🍂', text: `${L.leave} · ${c.name}` });
      }
    }
  }
  return { regions, events, landmarkEvents };
}
