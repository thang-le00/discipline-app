// app.js — the screens (Today, Island, Shop, More) and what buttons do.

import * as S from './store.js';
import { buildICS, reminderTasks } from './reminders.js';
import { musicOn, toggleMusic } from './music.js';
import { attachGestures, resetCamera, isMoved, onCameraChange } from './camera.js';
import { buildScene, updateScene, drawScene, findSpot, drawRewardPreview, REWARD_SPOTS, react, sparkle } from './island.js';
import { ready as assetsReady, SPR, drawSprite } from './assets.js';
import { CHARACTERS, characterCanvas } from './characters.js';

const $ = (sel, el = document) => el.querySelector(sel);
const view = $('#view');
const sheet = $('#sheet');

// Makes user text safe to put into HTML.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let tab = ['today', 'island', 'shop', 'more'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
let world = null;      // latest computed island state
let scene = null;      // the prepared island picture (see island.js)
let shownDay = S.todayKey();
// Fixing yesterday: null = the Today page shows today; otherwise yesterday's date (see renderToday).
let editDay = null;
const viewDay = () => (editDay && editDay !== S.todayKey() && S.canEditDay(editDay) ? editDay : (editDay = null, S.todayKey()));

// ---------- small UI helpers ----------

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

const fmtShort = day => S.parseDay(day).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
const coinPill = () => `<div class="coins"><span>🪙</span><b>${S.getState().coins}</b></div>`;

function header(eyebrow, title) {
  const music = `<button class="music-btn" data-action="music" aria-label="${musicOn() ? 'Mute music' : 'Play music'}">${musicOn() ? '🎵' : '🔇'}</button>`;
  // only shows up after you moved or zoomed the island: back to the whole island
  const home = `<button class="music-btn" data-action="view-reset" aria-label="Show the whole island"${isMoved() ? '' : ' hidden'}>🏝️</button>`;
  return `<header class="top"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div><div class="top-right">${home}${music}${coinPill()}</div></header>`;
}

function statusPill(health) {
  const st = S.healthStatus(health);
  return `<span class="pill ${st.cls}">${st.label}</span>`;
}

// ---------- TODAY ----------

function taskRow(t, day, emoji) {
  const diff = S.DIFFICULTY[t.difficulty] || S.DIFFICULTY.medium;
  const took = t.minutes ? S.timesOn(t.id, day) : [];
  const time = !t.minutes ? '' : took.length ? ` · ⏱️ took ${took.join(' + ')} of ${t.minutes} min` : ` · ⏱️ ${t.minutes} min`;
  const often = t.freq === 'daily' ? 'Daily' : t.freq === 'biweekly' ? `${t.target}× in 2 weeks · by ${fmtShort(S.periodEnd(t, day))}` : `${t.target}× per week`;
  // deadline: "by 19:00"; ticked late: "late, 50%"; today and the time is over: shown in red
  const isToday = day === S.todayKey();
  const late = t.deadline && S.lateOn(t.id, day);
  const over = t.deadline && isToday && !S.doneOn(t.id, day) && S.isLate(t);
  const deadline = !t.deadline ? '' : late ? ` · <span class="late">⏰ late, ${S.LATE_FACTOR * 100}%</span>`
    : over ? ` · <span class="late">⏰ ${t.deadline} passed</span>` : ` · ⏰ by ${t.deadline}`;
  const meta = `${emoji ? `${emoji} ` : ''}<span class="diff ${t.difficulty}">${diff.label}</span>${often} · +${t.coins} 🪙${time}${deadline}`;
  if (t.freq === 'daily') {
    const done = !!S.doneOn(t.id, day), part = S.partialOn(t.id, day);
    // a partly done task: the circle fills up like water, with the number inside (hold the circle to choose)
    return `<li class="task ${t.kind} ${done ? 'done' : ''} ${part ? 'partial' : ''}">
      <button class="check" data-action="toggle" data-id="${t.id}" data-hold="partial" aria-label="Mark done (hold: partly done)"
        ${part ? `style="--lvl:${part * 100}%"` : ''}>${done ? CHECK : part ? `<span class="pct">${part * 100}</span>` : ''}</button>
      <div class="t-body" data-action="toggle" data-id="${t.id}">
        <div class="t-title">${esc(t.title)}</div><div class="t-meta">${meta}</div>
      </div>
      <button class="icon-btn" data-action="edit-task" data-id="${t.id}" aria-label="Edit">⋯</button>
    </li>`;
  }
  const n = S.periodCount(S.getState(), t, day);
  const full = n >= t.target;
  const dots = Array.from({ length: t.target }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  return `<li class="task ${t.kind} ${full ? 'done' : ''}">
    <button class="check weekly" data-action="plus" data-id="${t.id}" aria-label="Add one">${full ? CHECK : `${n}/${t.target}`}</button>
    <div class="t-body" data-action="plus" data-id="${t.id}">
      <div class="t-title">${esc(t.title)}</div>
      <div class="t-meta">${meta}<span class="dots">${dots}</span></div>
    </div>
    ${S.doneOn(t.id, day) ? `<button class="icon-btn" data-action="minus" data-id="${t.id}" aria-label="Undo one">↺</button>` : ''}
    <button class="icon-btn" data-action="edit-task" data-id="${t.id}" aria-label="Edit">⋯</button>
  </li>`;
}

// Small lines under the streak: sleeping or missing animals, sleeping rewards, or the next surprise.
function streakHint(streak) {
  const lines = [];
  const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
  const daysLeft = Math.max(1, 3 - streak.current);
  if (scene.asleep) {
    const done = Math.min(streak.animals.tasksToday, S.ANIMAL_RULES.WAKE_TASKS);
    lines.push(`💤 ${plural(scene.asleep, 'animal')} ${scene.asleep > 1 ? 'are' : 'is'} asleep. Every task you finish wakes some up (${done}/${S.ANIMAL_RULES.WAKE_TASKS}).`);
  }
  if (scene.gone) {
    lines.push(`🐾 ${plural(scene.gone, 'animal')} wandered off. ${plural(daysLeft, 'good day')} in a row bring${scene.gone > 1 ? '' : 's'} ${scene.gone > 1 ? 'them' : 'it'} back.`);
  }
  const naps = streak.rewards.filter(r => r.sleepy && r.nap); // bird / frog: wake up like the chickens
  if (naps.length) {
    lines.push(`💤 ${esc(naps.map(r => `${r.emoji} ${r.name}`).join(' & '))} ${naps.length > 1 ? 'are' : 'is'} asleep too. Finish tasks today to wake ${naps.length > 1 ? 'them' : 'it'} up.`);
  }
  const sleepy = streak.rewards.filter(r => r.sleepy && !r.nap);
  if (sleepy.length) {
    const names = sleepy.map(r => `${r.emoji} ${r.name}`).join(' & ');
    const still = sleepy.every(r => r.still); // a waterfall or chest doesn't sleep, it stops
    lines.push(`${still ? '⏸️' : '💤'} ${esc(names)} ${sleepy.length > 1 ? 'are' : 'is'} ${still ? 'stopped' : 'asleep'}. ${daysLeft} more good day${daysLeft > 1 ? 's' : ''} in a row bring${daysLeft > 1 ? '' : 's'} ${sleepy.length > 1 ? 'them' : 'it'} back.`);
  } else if (streak.next && !lines.length) {
    const left = streak.next.days - streak.current;
    lines.push(`🎁 Next surprise in ${plural(left, 'good day')}`);
  }
  return lines.length ? `<div class="streak-hint">${lines.map(l => `<p>${l}</p>`).join('')}</div>` : '';
}

function renderToday() {
  const s = S.getState(), day = viewDay(), date = S.parseDay(day), past = day !== S.todayKey();
  const when = past ? 'yesterday' : 'today';
  const yesterday = S.addDays(S.todayKey(), -1);
  const tasks = S.activeTasks().filter(t => S.activeOn(t, day));
  const required = tasks.filter(t => t.kind === 'required');
  const bonus = tasks.filter(t => t.kind === 'bonus');
  const units = S.dailyUnits(day);
  const done = units.filter(u => u.done).length;
  const streak = S.streakInfo(s, day);
  const pct = Math.round((streak.todayScore ?? 0) * 100);
  const scoreText = streak.todayScore === null ? 'No daily tasks'
    : streak.todayGood ? `Good day ✓ ${pct}%` : `${pct}% · good day at ${S.GOOD_DAY * 100}%`;

  // either/or groups: one block each, members shown with their category emoji
  const orBlocks = (s.groups || []).map(g => {
    const { members, sum } = S.groupProgress(s, g, day);
    if (!members.length) return '';
    const p = Math.round(sum * 100);
    const pill = p >= 100 ? '<span class="pill good">Done ✓</span>' : `<span class="pill">${p}%</span>`;
    return `<div class="cat-head group-head"><span>🔀 ${esc(g.name)} <small>together ≥ 100%${g.freq === 'weekly' ? ' this week' : g.freq === 'biweekly' ? ' in 2 weeks' : ''}</small></span>${pill}</div>
      <ul class="tasks group">${members.map(t => taskRow(t, day, S.category(t.categoryId)?.emoji)).join('')}</ul>`;
  }).join('');

  const groups = orBlocks + s.categories.map(c => {
    const list = required.filter(t => t.categoryId === c.id && !S.groupFor(s, t));
    if (!list.length) return '';
    const health = world.regions[c.id]?.health ?? 100;
    return `<div class="cat-head"><span>${c.emoji} ${esc(c.name)}</span>${statusPill(health)}</div>
      <ul class="tasks">${list.map(t => taskRow(t, day)).join('')}</ul>`;
  }).join('');

  view.innerHTML = `
    ${header(past ? 'Yesterday' : date.toLocaleDateString('en-US', { weekday: 'long' }), date.toLocaleDateString('en-US', { day: 'numeric', month: 'long' }))}
    ${past ? `<div class="card edit-day"><span>✏️ <b>Fixing yesterday.</b> Tick what you did but forgot to enter.</span>
      <button class="btn" data-action="edit-today">Back to today</button></div>` : ''}
    <div class="island-sentinel"></div>
    <button class="island-preview" data-double-go="island" aria-label="Double tap to open the island"><canvas class="island-canvas wide"></canvas></button>
    <div class="card progress">
      <div class="streak-row"><span class="streak ${streak.todayGood ? 'lit' : ''}"><span class="flame">🔥</span><b>${streak.current}</b> day streak</span><span class="best">Best ${streak.best}</span></div>
      <div class="bar goal ${streak.todayGood ? 'good' : ''}"><i style="width:${pct}%"></i><em style="left:${S.GOOD_DAY * 100}%"></em></div>
      <div class="progress-text sub"><span><b>${done}/${units.length}</b> required ${when}</span><span>${done === units.length && units.length ? 'All done 🎉' : scoreText}</span></div>
      ${past ? '' : streakHint(streak)}
    </div>
    <h2>Required <small>grow your island</small></h2>
    ${groups || '<p class="empty">No required tasks yet.</p>'}
    <h2>Bonus <small>a few extra coins</small></h2>
    ${bonus.length ? `<ul class="tasks">${bonus.map(t => taskRow(t, day)).join('')}</ul>` : '<p class="empty">No bonus tasks yet.</p>'}
    <button class="btn-add" data-action="new-task">+ New task</button>
    ${!past && S.canEditDay(yesterday) ? `<button class="link-btn hidden-link ${yesterdayShown ? 'shown' : ''}" data-action="edit-yesterday">✏️ Forgot to tick something yesterday?</button>` : ''}`;
}

// The "forgot something yesterday?" link is hidden at the very bottom (so it isn't tempting):
// it fades in once you stayed at the end of the page for 2 seconds.
let yesterdayShown = false, bottomTimer = null;
function revealAtBottom() {
  const link = document.querySelector('.hidden-link');
  if (!link || yesterdayShown) return;
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (!atBottom) { clearTimeout(bottomTimer); bottomTimer = null; return; }
  bottomTimer ??= setTimeout(() => { yesterdayShown = true; document.querySelector('.hidden-link')?.classList.add('shown'); }, 2000);
}
window.addEventListener('scroll', revealAtBottom, { passive: true });

// ---------- ISLAND ----------

function renderIsland() {
  const s = S.getState();
  const regions = s.categories.map(c => {
    const r = world.regions[c.id] || { growth: 0, health: 100 };
    const st = S.healthStatus(r.health);
    return `<li class="card region">
      <span class="r-emoji">${c.emoji}</span>
      <div class="r-main">
        <div class="r-head"><b>${esc(c.name)}</b>${statusPill(r.health)}</div>
        <div class="r-meta">${S.THEMES[c.theme].icon} ${S.THEMES[c.theme].label} · ${S.ARROWS[c.dir]} ${S.DIRECTIONS[c.dir]} · ${Math.round(r.growth)} growth</div>
        <div class="hbar"><i class="${st.cls}" style="width:${r.health}%"></i></div>
      </div>
    </li>`;
  }).join('');
  view.innerHTML = `
    ${header(`${s.categories.length} regions`, 'Your island')}
    <div class="island-big" data-island-tap><canvas class="island-canvas"></canvas><div class="bubble" hidden></div></div>
    ${journalCard()}
    <ul class="regions">${regions}</ul>
    <div class="card explain">
      <p>🎁 <b>Tap a reward or landmark</b> on the island (like the bird nest) to see what it is.</p>
      <p>✅ <b>Required tasks</b> make their region grow: more land, bigger trees, buildings…</p>
      <p>🦝 <b>Big regions</b> unlock a landmark. When all your daily tasks are done, or a weekly task reaches its goal, one of them visits for 12 hours, a different one each time.</p>
      <p>🥀 <b>Missing them</b> costs health. The region wilts, weeds take over and your island friend gets sad. At 0 health you lose land.</p>
      <p>💚 Doing your tasks again heals everything.</p>
    </div>`;
}

// ---------- SHOP ----------

function renderShop() {
  const s = S.getState();
  const items = S.CATALOG.map(def => {
    const owned = s.items.filter(i => i.type === def.type).length;
    const missing = def.price - s.coins;
    return `<li class="card shop-item">
      <canvas class="sprite-preview" data-sprite="${def.sprite}"></canvas>
      <b>${def.name}</b>
      <small class="muted">${[def.place === 'water' && 'Goes on water', owned && `You have ${owned}`].filter(Boolean).join(' · ') || '&nbsp;'}</small>
      ${def.once && owned ? '<button class="btn buy" disabled>On your island ✓</button>'
        : `<button class="btn buy" data-action="buy" data-id="${def.type}" ${missing > 0 ? 'disabled' : ''}>${missing > 0 ? `🪙 ${def.price}` : `Buy · ${def.price}`}</button>`}
    </li>`;
  }).join('');
  view.innerHTML = `
    ${header('Decorate your island', 'Shop')}
    <p class="muted intro">Things you buy are placed on your island automatically.</p>
    <ul class="shop-grid">${items}</ul>`;
  drawPreviews();
}

// Small pictures of shop items, drawn big and pixel-sharp.
function drawPreviews() {
  document.querySelectorAll('canvas[data-sprite]').forEach(c => {
    const spr = SPR[c.dataset.sprite];
    c.width = spr.w;
    c.height = spr.h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    drawSprite(ctx, c.dataset.sprite, 0, 0);
  });
  document.querySelectorAll('canvas[data-character]').forEach(c => {
    const img = characterCanvas(c.dataset.character);
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
  });
}

// ---------- MORE ----------

function renderMore() {
  const s = S.getState();
  const cats = s.categories.map(c => `<li class="card cat-row">
      <span class="r-emoji">${c.emoji}</span>
      <div class="r-main"><b>${esc(c.name)}</b><small>${S.THEMES[c.theme].icon} ${S.THEMES[c.theme].label} · ${S.ARROWS[c.dir]} ${S.DIRECTIONS[c.dir]}</small></div>
      <button class="icon-btn" data-action="edit-cat" data-id="${c.id}" aria-label="Edit">⋯</button>
    </li>`).join('');
  const friends = CHARACTERS.map(ch => `<button class="card friend ${ch.id === s.mascot ? 'active' : ''}" data-action="mascot" data-id="${ch.id}">
      <canvas data-character="${ch.id}"></canvas><b>${ch.name}</b><small>${ch.about}</small>
    </button>`).join('');
  view.innerHTML = `
    ${header('Settings', 'More')}
    <h2>Your island friend</h2>
    <div class="friends">${friends}</div>
    <h2>Categories <small>each one is a region</small></h2>
    <ul class="cats">${cats}</ul>
    ${s.categories.length < S.RULES.MAX_CATEGORIES ? '<button class="btn-add" data-action="new-cat">+ New category</button>' : ''}
    <h2>Presets <small>ready-made task lists</small></h2>
    ${S.PRESETS.map(p => `<div class="card preset">
      <b>${p.emoji} ${esc(p.name)}</b>
      <p class="muted">${esc(p.about)}</p>
      <button class="btn wide" data-action="preset" data-id="${p.id}">Use this preset</button>
    </div>`).join('')}
    <h2>Reminders <small>in your calendar</small></h2>
    <div class="card">
      ${(() => { const n = reminderTasks(s).length; return `<p class="muted">${n ? `${n} task${n > 1 ? 's have' : ' has'} 🔔 Remind me.` : 'No task has 🔔 Remind me yet (switch it on in a task).'}
        The button makes a calendar file: open it and tap <b>Add all</b>. Your calendar then reminds you, even if you already ticked the task.
        Tip: to use Google Calendar, set it as the default calendar on your phone. After changing reminders, add them again.</p>
      <button class="btn wide" data-action="calendar" ${n ? '' : 'disabled'}>📅 Add reminders to calendar</button>`; })()}
    </div>
    <h2>Backup</h2>
    <div class="card">
      <p class="muted">Your data is stored only on this device. Save a backup file (e.g. send it to yourself on Discord) and import it on another device to see your island there.</p>
      <div class="row">
        <button class="btn" data-action="export">⬆️ Save backup</button>
        <button class="btn" data-action="import">⬇️ Import backup</button>
      </div>
      <input type="file" id="import-file" accept=".json,application/json" hidden>
    </div>
    <h2>Danger zone</h2>
    <button class="btn danger wide" data-action="reset">🌱 Start a fresh island</button>
    <h2>Credits</h2>
    <div class="card muted credits">
      <p>Island art: <a href="https://cupnooble.itch.io/sprout-lands-asset-pack" target="_blank" rel="noopener">Sprout Lands</a> by Cup Nooble (non-commercial use).</p>
      <p>Extra trees, rocks, frog, parrot, waterfall, raccoon, horse, fish, flag &amp; water mill: <a href="https://pixel-boy.itch.io/ninja-adventure-asset-pack" target="_blank" rel="noopener">Ninja Adventure</a> by Pixel-boy &amp; AAA (CC0).</p>
      <p>Music: live from the radio station Japan City Pop (found via <a href="https://www.radio-browser.info" target="_blank" rel="noopener">radio-browser.info</a>). Needs internet.</p>
    </div>
    <p class="footer muted">Discipline · made with 💪</p>`;
  $('#import-file').addEventListener('change', onImportFile);
  drawPreviews();
}

// ---------- rendering ----------

const RENDER = { today: renderToday, island: renderIsland, shop: renderShop, more: renderMore };

let visitTimer = null;
function render() {
  world = S.computeWorld();
  world.streak = S.streakInfo();
  world.visits = S.currentVisits();
  // when a visitor's 12 hours are over, draw the island again without it
  clearTimeout(visitTimer);
  if (world.visits.length) visitTimer = setTimeout(render, Math.min(...world.visits.map(v => v.until)) - Date.now() + 500);
  makeRoomForRewards();
  scene = buildScene(S.getState(), world);
  RENDER[tab]();
  pinIsland();
  islandGestures();
  revealAtBottom(); // (a short page is already at the bottom)
  drawIslands();
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  showNewReward();
}

// Shop items bought before a reward existed may stand on its tile: move them somewhere else.
function makeRoomForRewards() {
  const s = S.getState();
  for (const r of world.streak.rewards) {
    const spot = REWARD_SPOTS[r.id];
    if (!spot) continue;
    for (const it of s.items) {
      const wide = SPR[S.CATALOG.find(c => c.type === it.type)?.sprite]?.w > 16;
      if (it.y === spot.y && it.x + (wide ? 1 : 0) >= spot.x && it.x - (wide ? 1 : 0) < spot.x + spot.w) S.moveItem(it.id, findSpot(s, world, it.type, it.x * 7 + it.y));
    }
  }
}

// ---------- journal ----------

// The journal opens with your first big reward (the frog pond, 7 good days in a row).
const journalOpen = () => world.streak.rewards.some(r => r.id === 'pond');

function journalCard() {
  const st = world.streak;
  if (!journalOpen()) {
    return `<div class="card journal-card locked"><span class="j-icon">📖</span>
      <div><b>Journal 🔒</b><small>Opens at your first 7-day streak · ${Math.min(st.best, 7)}/7</small></div></div>`;
  }
  return `<button class="card journal-card" data-action="journal"><span class="j-icon">📖</span>
    <div><b>Island journal</b><small>${st.rewards.length} of ${S.STREAK_REWARDS.length} rewards found · ${diary().length} diary entries</small></div>
    <span class="chev">›</span></button>`;
}

// Diary lines, newest first (animal lines only if you have animals).
function diary() {
  const hasAnimals = scene.animals.length + scene.gone > 0;
  const events = world.streak.events.filter(e => hasAnimals || e.emoji !== '🐾');
  // landmarks join in, sorted by day (sort keeps the order within one day)
  return [...events, ...(world.landmarkEvents || [])].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0).reverse();
}

// ---------- island history (in the journal) ----------
// The island of any earlier day, drawn again from your task history (no screenshots needed).
// Swipe or tap ◀ ▶ to go from day to day; ▶️ plays all days as a time-lapse.
const HISTORY_STEP_MS = 250; // time-lapse speed: 4 days per second

function islandHistory() {
  const s = S.getState(), today = S.todayKey();
  const days = [];
  for (let d = s.createdDay; d <= today; d = S.addDays(d, 1)) days.push(d);
  const frame = scene.box; // every day is shown in today's frame, so you see the island grow
  const cache = new Map();  // a few prepared days (each picture takes some memory)
  const dayOf = d => {
    if (cache.has(d)) return cache.get(d);
    const past = { ...s, items: s.items.filter(i => !i.day || i.day <= d) };
    const w = S.computeWorld(past, d);
    w.streak = S.streakInfo(past, d);
    // visitors that came that day
    w.visits = s.visits.filter(v => v.day === d).map(v => ({ ...v, until: v.at + S.VISIT_HOURS * 36e5,
      count: s.visits.filter(x => x.categoryId === v.categoryId && x.at <= v.at).length }));
    const events = [...w.streak.events, ...(w.landmarkEvents || [])].filter(e => e.day === d);
    const done = Object.values(s.log[d] || {}).reduce((a, n) => a + n, 0);
    const entry = { scene: buildScene(past, w, true), streak: w.streak.current, events, done };
    cache.set(d, entry);
    if (cache.size > 6) cache.delete(cache.keys().next().value);
    return entry;
  };

  const box = $('.j-history', sheet), canvas = $('.history-canvas', box);
  const play = $('[data-h=play]', box);
  let i = days.length - 1, timer = null;
  const fmt = d => S.parseDay(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const show = n => {
    i = Math.max(0, Math.min(days.length - 1, n));
    const d = days[i], e = dayOf(d);
    $('.h-date b', box).textContent = d === today ? `Today · ${fmt(d)}` : fmt(d);
    $('.h-date small', box).textContent = `Day ${i + 1} of ${days.length} · 🔥 ${e.streak}`;
    $('[data-h=prev]', box).disabled = i === 0;
    $('[data-h=next]', box).disabled = i === days.length - 1;
    $('.h-note', box).textContent = e.events.length ? e.events.map(x => `${x.emoji} ${x.text}`).join(' · ')
      : e.done ? `✅ ${e.done} task${e.done > 1 ? 's' : ''} done` : '😴 Nothing done';
  };
  const stop = () => { clearInterval(timer); timer = null; play.textContent = '▶️ Time-lapse'; };
  const go = n => { stop(); show(n); };
  $('[data-h=prev]', box).onclick = () => go(i - 1);
  $('[data-h=next]', box).onclick = () => go(i + 1);
  play.onclick = () => {
    if (timer) return stop();
    if (i === days.length - 1) show(0); // from the very first day
    play.textContent = '⏸ Pause';
    timer = setInterval(() => { if (i >= days.length - 1) stop(); else show(i + 1); }, HISTORY_STEP_MS);
  };
  // swipe: right = the day before, left = the day after
  let startX = null;
  canvas.addEventListener('pointerdown', e => { startX = e.clientX; });
  canvas.addEventListener('pointerup', e => {
    if (startX === null) return;
    const dx = e.clientX - startX; startX = null;
    if (Math.abs(dx) > 40) go(i + (dx > 0 ? -1 : 1));
  });
  show(i);
  return {
    draw(t, dt) { const e = dayOf(days[i]); updateScene(e.scene, Math.min(dt, 0.1)); drawScene(canvas, e.scene, t, frame); },
    stop,
  };
}

let journalTimer = null;
function openJournal() {
  const s = S.getState(), st = world.streak, today = S.todayKey();
  const found = new Map(st.rewards.map(r => [r.id, r]));
  const firstLocked = S.STREAK_REWARDS.find(r => !found.has(r.id));
  const fmt = day => S.parseDay(day).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const tasksDone = Object.values(s.log).reduce((a, d) => a + Object.values(d).reduce((x, n) => x + n, 0), 0);
  const daysOnIsland = Math.round((S.parseDay(today) - S.parseDay(s.createdDay)) / 864e5) + 1;
  const stat = (n, label) => `<div class="j-stat"><b>${n}</b><span>${label}</span></div>`;

  const rewards = S.STREAK_REWARDS.map(r => {
    const got = found.get(r.id);
    if (got) return `<li class="j-reward"><canvas data-reward="${r.id}"></canvas><div>
      <b>${r.emoji} ${esc(r.name)}</b>
      <small>${r.days} good days in a row · since ${fmt(got.day)}${got.sleepy ? (r.still ? ' · ⏸️ stopped' : ' · 💤 asleep') : ''}</small>
      <p>${esc(r.text)}</p></div></li>`;
    if (r === firstLocked) return `<li class="j-reward locked"><canvas data-reward="${r.id}" data-silhouette></canvas><div>
      <b>???</b><small>at ${r.days} good days in a row · ${r.days - st.current} to go</small>
      <p class="j-hint">“${esc(r.hint)}”</p></div></li>`;
    return `<li class="j-reward locked"><div class="j-mystery">?</div><div><b>???</b><small>at ${r.days} good days in a row</small></div></li>`;
  }).join('');

  const lines = diary();
  sheet.innerHTML = `<div class="sheet-form journal">
    <div class="j-head"><h2>📖 Island journal</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
    <div class="j-stats">${stat(st.best, 'best streak')}${stat(st.goodDays, 'good days')}${stat(tasksDone, 'tasks done')}${stat(daysOnIsland, daysOnIsland === 1 ? 'day here' : 'days here')}</div>
    <h3>Island history</h3>
    <div class="j-history">
      <canvas class="history-canvas"></canvas>
      <div class="h-controls">
        <button type="button" class="icon-btn" data-h="prev" aria-label="Day before">◀</button>
        <div class="h-date"><b></b><small></small></div>
        <button type="button" class="icon-btn" data-h="next" aria-label="Day after">▶</button>
        <button type="button" class="h-play" data-h="play">▶️ Time-lapse</button>
      </div>
      <p class="h-note"></p>
    </div>
    <h3>Rewards</h3>
    <ul class="j-rewards">${rewards}</ul>
    <h3>Diary</h3>
    ${lines.length ? `<ul class="j-diary">${lines.map(e => `<li><span class="j-day">${fmt(e.day)}</span><span>${e.emoji}</span><span>${esc(e.text)}</span></li>`).join('')}</ul>`
      : '<p class="empty">Nothing written yet.</p>'}
  </div>`;
  const canvases = [...sheet.querySelectorAll('canvas[data-reward]')];
  const history = islandHistory();
  let lastT = performance.now();
  const draw = () => {
    const t = performance.now();
    for (const c of canvases) drawRewardPreview(c, c.dataset.reward, t, 'silhouette' in c.dataset);
    history.draw(t, (t - lastT) / 1000);
    lastT = t;
    journalTimer = requestAnimationFrame(draw);
  };
  draw();
  $('[data-close]', sheet).onclick = () => sheet.close();
  sheet.addEventListener('close', () => { cancelAnimationFrame(journalTimer); history.stop(); }, { once: true });
  sheet.showModal();
}

// ---------- "new reward!" popup ----------

let previewTimer = null;
function showNewReward() {
  const s = S.getState();
  const r = world.streak.rewards.find(r => !s.seenRewards.includes(r.id));
  if (!r || sheet.open) return;
  const next = world.streak.next;
  sheet.innerHTML = `<div class="sheet-form reward-pop">
    <p class="eyebrow">New on your island</p>
    <canvas class="reward-art"></canvas>
    <h2>${r.emoji} ${esc(r.name)}</h2>
    <p>${esc(r.text)}</p>
    ${r.id === 'pond' ? '<p class="journal-found">📖 You also found your <b>island journal</b>! It is on the Island tab.</p>' : ''}
    ${next ? `<p class="hint">Something new is waiting at ${next.days} good days in a row…</p>` : ''}
    <div class="row">
      <button type="button" class="btn" data-close>Nice!</button>
      <button type="button" class="btn primary" data-see>Go see it</button>
    </div>
  </div>`;
  const art = $('.reward-art', sheet);
  const draw = () => { drawRewardPreview(art, r.id, performance.now()); previewTimer = requestAnimationFrame(draw); };
  draw();
  const done = () => { cancelAnimationFrame(previewTimer); S.markRewardSeen(r.id); sheet.close(); };
  $('[data-close]', sheet).onclick = () => { done(); showNewReward(); };
  $('[data-see]', sheet).onclick = () => { done(); setTab('island'); };
  sheet.addEventListener('close', () => cancelAnimationFrame(previewTimer), { once: true });
  sheet.showModal();
}

// fingers on the island pictures: drag to move, pinch to zoom (not on the small Today island while scrolled down)
function islandGestures() {
  for (const c of document.querySelectorAll('.island-canvas')) {
    const card = c.closest('.island-preview');
    attachGestures(c, () => !card || !card.classList.contains('pinned'));
  }
}
onCameraChange(moved => {
  for (const b of document.querySelectorAll('[data-action=view-reset]')) b.hidden = !moved;
  for (const b of document.querySelectorAll('.island-big .bubble')) b.hidden = true; // the info bubble would point at the wrong spot
  drawIslands();
});

function drawIslands(time = performance.now()) {
  document.querySelectorAll('.island-canvas').forEach(c => drawScene(c, scene, time));
}

function setTab(name) {
  tab = name;
  editDay = null; // leaving the page ends fixing yesterday
  yesterdayShown = false; clearTimeout(bottomTimer); bottomTimer = null; // and hides the link again
  history.replaceState(null, '', `#${name}`);
  render();
  window.scrollTo(0, 0);
}

// ---------- sheets (pop-up forms) ----------

function openSheet(html, { onSave, onDelete } = {}) {
  sheet.innerHTML = `<form class="sheet-form">${html}
    <div class="row">
      <button type="button" class="btn" data-close>Cancel</button>
      ${onSave ? '<button type="submit" class="btn primary">Save</button>' : ''}
    </div>
    ${onDelete ? '<button type="button" class="btn danger wide" data-delete>Delete</button>' : ''}
  </form>`;
  const form = $('form', sheet);
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (onSave(Object.fromEntries(new FormData(form))) !== false) { sheet.close(); render(); }
  });
  $('[data-close]', sheet).onclick = () => sheet.close();
  if (onDelete) $('[data-delete]', sheet).onclick = () => { if (onDelete() !== false) { sheet.close(); render(); } };
  sheet.showModal();
  return form;
}

// deadline choices: only whole and half hours
const DEADLINE_TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const seg = (name, options, value) => `<div class="seg">${options.map(([v, label]) =>
  `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>`;

function openTaskSheet(id) {
  const s = S.getState();
  if (!s.categories.length) return toast('Add a category first (More tab)');
  const t = s.tasks.find(t => t.id === id) || { kind: 'required', freq: 'daily', target: 3, difficulty: 'medium', coins: S.defaultCoins('required', 'medium'), categoryId: s.categories[0].id, title: '' };
  const form = openSheet(`
    <h2>${id ? 'Edit task' : 'New task'}</h2>
    <label>Name<input name="title" required maxlength="60" value="${esc(t.title)}" placeholder="e.g. 50 push-ups"></label>
    <label>Category<select name="categoryId">${s.categories.map(c => `<option value="${c.id}" ${c.id === t.categoryId ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('')}</select></label>
    <div class="field"><span>Type</span>${seg('kind', [['required', 'Required'], ['bonus', 'Bonus']], t.kind)}
      <small class="hint" data-hint></small></div>
    <div class="field"><span>Difficulty</span>${seg('difficulty', Object.entries(S.DIFFICULTY).map(([k, d]) => [k, d.label]), t.difficulty)}
      <small class="hint" data-diff-hint></small></div>
    <div class="field"><span>How often</span>${seg('freq', [['daily', 'Every day'], ['weekly', 'X per week'], ['biweekly', 'Every 2 weeks']], t.freq)}</div>
    <label data-weekly><span data-target-label>Times per week</span><input type="number" name="target" min="1" max="14" value="${t.target}"></label>
    <label class="switch-row"><span>⏱️ Does it have an expected time?</span><input type="checkbox" class="switch" name="timed" ${t.minutes ? 'checked' : ''}></label>
    <label data-minutes>Expected time in minutes<input type="number" name="minutes" min="1" max="600" inputmode="numeric" value="${t.minutes || ''}" placeholder="e.g. 10">
      <small class="hint">When you tick the task, you say how long it took. Longer than expected gives a bit less reward.</small></label>
    <label class="switch-row"><span>⏰ Does it have a deadline?</span><input type="checkbox" class="switch" name="hasDeadline" ${t.deadline ? 'checked' : ''}></label>
    <label data-deadline>Done by<select name="deadline">${DEADLINE_TIMES.map(v => `<option ${v === (t.deadline || '19:00') ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <small class="hint">Ticked after this time: only ${S.LATE_FACTOR * 100}% of the reward (it still counts as done).</small></label>
    <label class="switch-row"><span>🔔 Remind me (calendar)</span><input type="checkbox" class="switch" name="remind" ${t.remind ? 'checked' : ''}></label>
    <label data-remind-time>Remind me at<select name="remindAt">${DEADLINE_TIMES.map(v => `<option ${v === (t.remindAt || '18:00') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="field" data-remind-info><small class="hint" data-remind-hint></small></div>
    <div class="field" data-group-field><span>Either/or group</span><select name="groupId"></select>
      <input name="groupName" maxlength="24" placeholder="Group name, e.g. Sport" hidden>
      <small class="hint">Tasks in one group count together: their % add up, 100% is enough.</small></div>
    <label>Coins<input type="number" name="coins" min="0" max="10000" value="${t.coins}" inputmode="numeric"></label>`, {
    onSave: d => {
      let groupId = d.kind === 'required' ? (d.groupId || null) : null;
      if (groupId === '__new') groupId = S.createGroup(d.groupName.trim() || 'Group', d.freq);
      return S.saveTask({
        id, title: d.title.trim(), categoryId: d.categoryId, kind: d.kind, freq: d.freq, difficulty: d.difficulty,
        target: d.freq !== 'daily' ? Math.max(1, Number(d.target) || 1) : 1,
        deadline: d.hasDeadline ? d.deadline : null, // switch off = no deadline
        remind: !!d.remind, remindAt: d.remind && !d.hasDeadline ? d.remindAt : null, // calendar reminder (see reminders.js)
        coins: Math.max(0, Number(d.coins) || 0), groupId,
        minutes: d.timed ? Math.max(1, Math.round(Number(d.minutes) || 0)) : null, // switch off = no expected time
      });
    },
    onDelete: id && (() => confirm(`Delete "${t.title}"?`) && (S.deleteTask(id), true)),
  });
  // coins follow type + difficulty automatically, unless you typed your own number
  let coinsTouched = !!id && t.coins !== S.defaultCoins(t.kind, t.difficulty);
  form.coins.addEventListener('input', () => { coinsTouched = true; });
  // "how many times" starts at a fitting number (3 a week, 1 in 2 weeks), unless you typed your own
  let targetTouched = !!id;
  form.target.addEventListener('input', () => { targetTouched = true; });
  for (const r of form.querySelectorAll('input[name=freq]')) r.addEventListener('change', () => {
    if (!targetTouched) form.target.value = form.freq.value === 'biweekly' ? 1 : 3;
  });
  const update = () => {
    const kind = form.kind.value, diff = form.difficulty.value;
    $('[data-weekly]', form).hidden = form.freq.value === 'daily';
    $('[data-target-label]', form).textContent = form.freq.value === 'biweekly' ? 'Times in 2 weeks' : 'Times per week';
    $('[data-deadline]', form).hidden = !form.hasDeadline.checked;
    // reminder: with a deadline it alerts before it, otherwise at a time you choose
    $('[data-remind-time]', form).hidden = !form.remind.checked || form.hasDeadline.checked;
    $('[data-remind-info]', form).hidden = !form.remind.checked;
    const when = form.freq.value === 'daily' ? 'every day' : form.freq.value === 'weekly' ? 'on Sundays (the last day of the week)' : 'on the last Sunday of the 2 weeks';
    $('[data-remind-hint]', form).textContent = !form.remind.checked ? ''
      : (form.hasDeadline.checked ? `Alerts 2 h and 30 min before ${form.deadline.value}, ${when}.` : `An alert ${when} at the time above.`)
        + ' Then add the reminders to your calendar (More → Reminders).';
    // the minutes box only shows (and is needed) when the switch is on
    $('[data-minutes]', form).hidden = !form.timed.checked;
    form.minutes.required = form.timed.checked;
    $('[data-hint]', form).textContent = kind === 'required'
      ? 'Grows your island. Missing it makes the region wilt.'
      : 'Only coins, no growth, no punishment.';
    $('[data-diff-hint]', form).textContent = kind === 'required'
      ? `Counts ${S.DIFFICULTY[diff].weight}× for growth, and ${S.DIFFICULTY[diff].weight}× when missed.`
      : 'Harder bonus tasks give more coins.';
    if (!coinsTouched) form.coins.value = S.defaultCoins(kind, diff);
    // group choices: only groups with the same "how often"
    $('[data-group-field]', form).hidden = kind !== 'required';
    const sel = form.groupId, prev = sel.options.length ? sel.value : (t.groupId || '');
    const opts = [['', 'None'], ...(s.groups || []).filter(g => g.freq === form.freq.value).map(g => [g.id, `🔀 ${g.name}`]), ['__new', '+ New group…']];
    sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
    sel.value = opts.some(([v]) => v === prev) ? prev : '';
    form.groupName.hidden = sel.value !== '__new';
  };
  form.addEventListener('change', update);
  update();
}

function openCategorySheet(id) {
  const c = S.category(id) || { name: '', emoji: '⭐', theme: 'forest' };
  openSheet(`
    <h2>${id ? 'Edit category' : 'New category'}</h2>
    <div class="row">
      <label class="emoji-field">Emoji<input name="emoji" required maxlength="8" value="${esc(c.emoji)}"></label>
      <label class="grow">Name<input name="name" required maxlength="24" value="${esc(c.name)}" placeholder="e.g. Study"></label>
    </div>
    <label>Region look<select name="theme">${Object.entries(S.THEMES).map(([k, th]) => `<option value="${k}" ${k === c.theme ? 'selected' : ''}>${th.icon} ${th.label}</option>`).join('')}</select></label>`, {
    onSave: d => S.saveCategory({ id, name: d.name.trim(), emoji: d.emoji.trim(), theme: d.theme }),
    onDelete: id && (() => confirm(`Delete "${c.name}"? Its tasks are removed and its land disappears.`) && (S.deleteCategory(id), true)),
  });
}

// "While you were away" report after missed days.
function checkMissed() {
  const s = S.getState(), today = S.todayKey();
  if (s.lastSeenDay >= today) return;
  const since = s.lastSeenDay;
  const events = S.computeWorld().events.filter(e => e.day >= since && e.day < today);
  S.markSeen();
  if (!events.length) return;
  const byCat = {};
  for (const e of events) (byCat[e.categoryId] ??= { miss: 0, loss: 0 })[e.kind]++;
  const lines = Object.entries(byCat).map(([id, n]) => {
    const c = S.category(id);
    if (!c) return '';
    const parts = [n.miss && `${n.miss} missed 🥀`, n.loss && `lost land ${n.loss}×`].filter(Boolean);
    return `<li>${c.emoji} <b>${esc(c.name)}</b>: ${parts.join(' · ')}</li>`;
  }).join('');
  sheet.innerHTML = `<div class="sheet-form">
    <h2>While you were away…</h2>
    <p class="muted">Some required tasks were missed, so parts of your island are wilting.</p>
    <ul class="report">${lines}</ul>
    <button class="btn primary wide" data-close>Let's fix it 💪</button></div>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  sheet.showModal();
}

// ---------- backup ----------

async function doExport() {
  const name = `discipline-backup-${S.todayKey()}.json`;
  const file = new File([S.exportJSON()], name, { type: 'application/json' });
  // On a phone, open the share menu (→ Discord, Files, …)
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function onImportFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!confirm('Replace ALL data on this device with this backup?')) return;
  try {
    S.importJSON(await file.text());
    toast('Backup imported ✅');
    render();
  } catch (err) {
    alert(err.message || 'Could not read that file.');
  }
}

// ---------- button clicks ----------

const ACTIONS = {
  toggle(id) {
    const t = S.getState().tasks.find(t => t.id === id);
    if (S.doneOn(id, viewDay())) { S.undoTask(t, viewDay()); react('sad'); render(); return; } // your character gets sad
    finishTask(t);
  },
  plus(id) {
    const t = S.getState().tasks.find(t => t.id === id);
    if (S.periodCount(S.getState(), t, viewDay()) >= t.target) return toast(t.freq === 'biweekly' ? 'Goal for these 2 weeks already reached 💪' : 'Weekly goal already reached 💪');
    finishTask(t);
  },
  minus(id) { if (S.undoTask(S.getState().tasks.find(t => t.id === id), viewDay())) react('sad'); render(); },
  'edit-yesterday': () => { editDay = S.addDays(S.todayKey(), -1); render(); window.scrollTo(0, 0); },
  'edit-today': () => { editDay = null; render(); window.scrollTo(0, 0); },
  'new-task': () => openTaskSheet(null),
  journal: () => openJournal(),
  'view-reset': () => resetCamera(),
  music() {
    const on = toggleMusic();
    for (const b of document.querySelectorAll('[data-action=music]')) { b.textContent = on ? '🎵' : '🔇'; b.ariaLabel = on ? 'Mute music' : 'Play music'; }
  },
  'edit-task': openTaskSheet,
  'new-cat': () => openCategorySheet(null),
  'edit-cat': openCategorySheet,
  buy(type) {
    const def = S.CATALOG.find(i => i.type === type);
    if (!confirm(`Buy ${def.name} for ${def.price} coins?`)) return;
    const spot = findSpot(S.getState(), world, type, S.getState().items.length + 1);
    if (!spot) return toast(def.place === 'water' ? 'No free water spot 🌊' : 'No free space. Grow your island first 🌱');
    if (S.buyItem(type, spot)) { toast(`${def.name} placed on your island! 🎉`); render(); }
  },
  mascot(id) {
    S.setMascot(id);
    render();
    toast(`${CHARACTERS.find(c => c.id === id).name} moved to your island 🏝️`);
  },
  export: doExport,
  import: () => $('#import-file').click(),
  calendar() {
    const s = S.getState();
    const blob = new Blob([buildICS(s)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'discipline-reminders.ics';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    S.markReminded(reminderTasks(s).map(t => t.id));
    toast('📅 Calendar file made: open it and tap "Add all"');
  },
  preset(id) {
    const p = S.PRESETS.find(x => x.id === id);
    if (!confirm(`Switch to "${p.name}"? Your current tasks are replaced by the preset's tasks from today on. Your island, coins and history stay.`)) return;
    if (S.applyPreset(id)) { setTab('today'); toast(`${p.emoji} ${p.name} is ready`); }
  },
  reset() {
    if (confirm('Start a fresh island? Your island, coins, shop items and history are deleted and your tasks go back to the starting list. Your character stays. This cannot be undone.')) { S.resetAll(); render(); toast('Fresh start 🌱'); }
  },
};

// ---------- partly done ----------
// Hold a daily task's circle: choose 25 / 50 / 75 %. A little motivating message, a different one each time.
const CHEERS = [
  '(ง •̀_•́)ง Keep going!', '٩(◕‿◕)۶ Nice start!', '(๑•̀ㅂ•́)و✧ You got this!', 'ヾ(＾∇＾) Every bit counts!',
  '(｀・ω・´) Step by step!', '( •̀ ω •́ )✧ Almost there!', 'ᕦ(ò_óˇ)ᕤ Strong!', '(＾▽＾) Good progress!',
  'o(≧▽≦)o Don\'t stop now!', '(っ˘ω˘ς) Little by little!', '＼(＾▽＾)／ Look at you go!', '(ﾉ◕ヮ◕)ﾉ*:・ﾟ✧ Keep it up!',
];
let lastCheer = -1;
function cheer() {
  let i; do i = Math.floor(Math.random() * CHEERS.length); while (i === lastCheer && CHEERS.length > 1);
  lastCheer = i;
  toast(CHEERS[i]);
}
function openPartial(id) {
  const t = S.getState().tasks.find(t => t.id === id), day = viewDay();
  if (!t || t.freq !== 'daily') return;
  const now = S.partialOn(id, day);
  openSheet(`
    <h2>${esc(t.title)}</h2>
    <p class="muted">How much did you do?</p>
    <div class="part-choices">${S.PARTIAL_STEPS.map(p => `<button type="button" class="btn ${p === now ? 'on' : ''}" data-part="${p}">${p * 100}%</button>`).join('')}</div>
    ${now ? '<button type="button" class="btn wide" data-part="0">Not started</button>' : ''}`, {});
  for (const b of sheet.querySelectorAll('[data-part]')) b.onclick = () => {
    const p = Number(b.dataset.part);
    sheet.close();
    if (!S.setPartial(t, p, day)) return;
    if (p) { react('happy'); cheer(); } else react('sad');
    render();
  };
}
// holding a daily circle for half a second opens the choice (a normal tap still ticks it off)
let holdTimer = null, held = false;
view.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-hold=partial]');
  if (!b) return;
  held = false;
  holdTimer = setTimeout(() => { held = true; navigator.vibrate?.(15); openPartial(b.dataset.id); }, 450);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) view.addEventListener(ev, () => clearTimeout(holdTimer), true);
window.addEventListener('scroll', () => clearTimeout(holdTimer), { passive: true });
view.addEventListener('click', e => { if (held && e.target.closest('[data-hold=partial]')) { e.stopPropagation(); e.preventDefault(); held = false; } }, true);
view.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold=partial]')) e.preventDefault(); });

// Ticks a task off. Timed tasks first ask how long it took.
function finishTask(t) {
  const day = viewDay(), past = day !== S.todayKey();
  const done = (min, late = false) => {
    if (past) return finishYesterday(t, min, day, late);
    const wasGood = S.streakInfo().todayGood, visits = S.getState().visits.length;
    const got = S.completeTask(t, min);
    if (!got) return;
    react('happy'); // your character is happy about it
    if (t.kind === 'required') sparkle(t.categoryId); // and its region shows that it grew
    celebrate(t, wasGood, visits, got);
  };
  const askTime = !!t.minutes, askDeadline = past && !!t.deadline; // yesterday: did you make the deadline?
  if (!askTime && !askDeadline) return done(null);
  const form = openSheet(`
    <h2>${askTime ? '⏱️' : '⏰'} ${esc(t.title)}</h2>
    ${askTime ? `<label>How many minutes did it take?<input type="number" name="min" min="1" max="600" required inputmode="numeric" placeholder="${t.minutes}"></label>
    <small class="hint">Expected: ${t.minutes} min. Within that time you get the full reward; longer gives a bit less.</small>` : ''}
    ${askDeadline ? `<label class="switch-row"><span>Done by ${t.deadline}?</span><input type="checkbox" class="switch" name="inTime"></label>
    <small class="hint">Later than ${t.deadline} gives ${S.LATE_FACTOR * 100}% of the reward.</small>` : ''}`, {
    onSave: d => {
      sheet.close();
      done(askTime ? Math.max(1, Math.round(Number(d.min) || t.minutes)) : null, askDeadline && !d.inTime);
      return false; // finishTask draws everything itself
    },
  });
  if (askTime) form.min.focus();
}

// a forgotten task from yesterday: counts for yesterday (streak, growth, coins), no visitors
function finishYesterday(t, min, day, late) {
  const wasGood = S.streakInfo(S.getState(), day).todayGood;
  const got = S.completeTask(t, min, day, late);
  if (!got) return;
  react('happy');
  if (t.kind === 'required') sparkle(t.categoryId);
  render();
  const nowGood = S.streakInfo(S.getState(), day).todayGood;
  toast(nowGood && !wasGood ? `Yesterday is a good day now 🔥 +${got.coins} 🪙` : `Added to yesterday · +${got.coins} 🪙`);
  if (nowGood && !wasGood) $('.streak')?.classList.add('pop');
}

function celebrate(t, wasGood, visitsBefore, got) {
  const day = S.todayKey();
  render();
  const cat = S.category(t.categoryId);
  if (t.kind === 'bonus') return toast(`+${got?.coins ?? t.coins} 🪙 bonus!`);
  const visit = S.getState().visits[visitsBefore]; // a new visitor came
  if (visit) {
    const c = S.category(visit.categoryId), L = S.LANDMARKS[c.theme];
    if (S.streakInfo().todayGood && !wasGood) $('.streak')?.classList.add('pop');
    const why = visit.source.startsWith('day:') ? 'All daily tasks done!' : `Weekly goal reached: ${S.groupFor(S.getState(), t)?.name || t.title}!`;
    return toast(`${why} ${L.emoji} ${L.visit} (12 hours)`);
  }
  const st = S.streakInfo();
  if (st.todayGood && !wasGood) {
    toast(st.current > 1 ? `Good day! 🔥 ${st.current} days in a row` : 'Good day! 🔥 Your streak has started');
    $('.streak')?.classList.add('pop');
    return;
  }
  if (got?.late) toast(`⏰ After ${t.deadline}: ${S.LATE_FACTOR * 100}% reward · +${got.coins} 🪙`);
  else if (t.freq === 'daily' && S.dailyUnits(day).every(u => u.done)) toast('All required tasks done! Your island thrives 🌳');
  else if (got?.min && t.minutes) toast(got.factor >= 1
    ? `⏱️ ${got.min} min, in time! +${got.coins} 🪙`
    : `⏱️ ${got.min} of ${t.minutes} min: ${Math.round(got.factor * 100)}% reward · +${got.coins} 🪙`);
  else toast(`+${t.coins} 🪙 · ${cat ? `${cat.emoji} ${cat.name} grows` : 'done'}`);
}

// Tapping the big island: if you hit a reward, show a little bubble about it.
let bubbleTimer = null;
function islandTap(e, wrap) {
  const canvas = $('canvas', wrap), bubble = $('.bubble', wrap);
  // which island pixel did you tap? (the picture may be moved or zoomed, see camera.js)
  const rect = canvas.getBoundingClientRect(), v = canvas._view;
  if (!v) return;
  const px = v.cx + (e.clientX - rect.left - rect.width / 2) / v.k;
  const py = v.cy + (e.clientY - rect.top - rect.height / 2) / v.k;
  const hits = scene.hotspots.filter(h => px >= h.x && px < h.x + h.w && py >= h.y && py < h.y + h.h);
  hits.sort((a, b) => a.w * a.h - b.w * b.h); // the smallest one is the most precise hit
  clearTimeout(bubbleTimer);
  if (!hits.length) { bubble.hidden = true; return; }
  const r = hits[0].reward;
  const since = S.parseDay(r.day).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  bubble.innerHTML = r.landmark
    ? `<b>${r.emoji} ${esc(r.name)}</b>
      <span>From ${esc(r.category)} · unlocked ${since}</span>
      <span>Visit no. ${r.count} · here until ${new Date(r.until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
      ${r.sleepy ? `<span>${r.still ? '⏸️ Stopped' : '💤 Asleep'} while ${esc(r.category)} wilts. Do its tasks to bring it back.</span>` : ''}`
    : `<b>${r.emoji} ${esc(r.name)}</b>
      <span>For ${r.days} good days in a row · since ${since}</span>
      ${r.sleepy && r.nap ? '<span>💤 Asleep: yesterday wasn\'t a good day. Finish tasks today to wake it up.</span>' : r.sleepy ? (r.still ? '<span>⏸️ Stopped for now. 3 good days in a row bring it back.</span>' : '<span>💤 Asleep. 3 good days in a row wake it up.</span>') : ''}`;
  bubble.hidden = false;
  // place it above the tap, but keep it inside the picture
  const wr = wrap.getBoundingClientRect();
  const x = Math.min(Math.max(e.clientX - wr.left, 90), wr.width - 90);
  bubble.style.left = `${x}px`;
  bubble.style.top = `${e.clientY - wr.top}px`;
  bubble.classList.toggle('below', e.clientY - wr.top < 90);
  bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 5000);
}

// a double tap on the Today island opens the Island tab, a double tap on the big island takes you back to Today
let lastIslandTap = { time: 0, x: 0, y: 0 };
const isDoubleTap = e => {
  const now = performance.now(), prev = lastIslandTap;
  lastIslandTap = { time: now, x: e.clientX, y: e.clientY };
  if (now - prev.time < 350 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30) { lastIslandTap.time = 0; return true; }
  return false;
};
view.addEventListener('click', e => {
  const preview = e.target.closest('[data-double-go]');
  if (preview) { if (isDoubleTap(e)) setTab(preview.dataset.doubleGo); return; }
  const wrap = e.target.closest('[data-island-tap]');
  if (wrap) return isDoubleTap(e) ? setTab('today') : islandTap(e, wrap);
  const el = e.target.closest('[data-action],[data-go]');
  if (!el) return;
  if (el.dataset.go) return setTab(el.dataset.go);
  ACTIONS[el.dataset.action]?.(el.dataset.id, el);
});

document.querySelector('.tabbar').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (b) setTab(b.dataset.tab);
});

// close a sheet by tapping the dark background
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

// ---------- start ----------

S.load();
await assetsReady; // wait until the pictures are loaded
render();
checkMissed();

// notice when a new day starts
setInterval(() => {
  if (S.todayKey() !== shownDay) { shownDay = S.todayKey(); render(); checkMissed(); }
}, 30000);

// The Today island stays pinned at the top while you scroll, and shrinks a little,
// so you still see your character and the sprouts while ticking tasks further down.
// It shrinks step by step with your finger: after ISLAND_SHRINK px of scrolling it is small.
function pinIsland() {
  const ISLAND_BIG = 200, ISLAND_SMALL = 110, ISLAND_SHRINK = 120;
  const mark = document.querySelector('.island-sentinel'), card = document.querySelector('.island-preview');
  if (!mark || !card) return;
  const top = parseFloat(getComputedStyle(card).top) || 0;
  const scrolled = top - mark.getBoundingClientRect().top; // how far past its normal place
  const p = Math.min(1, Math.max(0, scrolled / ISLAND_SHRINK)); // 0 = big, 1 = small
  const lost = (ISLAND_BIG - ISLAND_SMALL) * p;
  card.style.height = (ISLAND_BIG - lost) + 'px';
  card.style.marginBottom = lost + 'px'; // the space below grows as much: the tasks don't jump
  card.classList.toggle('pinned', scrolled > 0);
}
window.addEventListener('scroll', pinIsland, { passive: true });

// animation loop: about 12 pictures per second (enough for pixel art, easy on the battery)
let lastTick = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  if (now - lastTick < 80 || document.hidden || !scene) return;
  const dt = Math.min(0.5, (now - lastTick) / 1000);
  lastTick = now;
  updateScene(scene, dt);
  drawIslands(performance.now()); // the same clock everywhere (iPhones can give animation frames a different one)
}
requestAnimationFrame(tick);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S.todayKey() !== shownDay) { shownDay = S.todayKey(); render(); checkMissed(); }
  else if (!document.hidden && world?.visits?.some(v => Date.now() >= v.until)) render(); // a visitor has left
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
