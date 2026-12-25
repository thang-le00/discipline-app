// sw.js — the "service worker". It keeps a copy of the app so it also opens
// without internet. It always tries the internet first, so updates you push
// to GitHub show up right away; the saved copy is only the fallback.

const CACHE = 'discipline-v43';
const FILES = [
  './', 'index.html', 'css/style.css',
  'js/app.js', 'js/store.js', 'js/reminders.js', 'js/island.js', 'js/assets.js', 'js/characters.js',
  'assets/sprout/grass.png', 'assets/sprout/water.png', 'assets/sprout/nature.png', 'assets/sprout/plants.png',
  'assets/sprout/fences.png', 'assets/sprout/coop.png', 'assets/sprout/chicken.png',
  'assets/sprout/cow.png', 'assets/sprout/chest.png', 'assets/ninja/nature.png', 'assets/ninja/frog.png', 'assets/ninja/parrot.png', 'assets/sprout/bridge.png',
  'assets/ninja/waterfall-top.png', 'assets/ninja/waterfall-middle.png', 'assets/ninja/waterfall-bottom.png',
  'assets/ninja/raccoon.png', 'assets/ninja/horse.png', 'assets/ninja/fish.png', 'assets/ninja/flag.png', 'assets/ninja/watermill.png',
  'js/music.js', 'js/camera.js',
  'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })),
  );
});
