// music.js — background music from an internet radio station, with a mute button.
//
// Station: "Japan City Pop" (smooth, groovy Japanese music), found in the free
// station list at radio-browser.info. To try another station, change SRC.
// The app only plays the station's public stream; no music is stored in the app,
// so music needs internet (the rest of the app works offline).
//
// Phones (and browsers) only allow sound after you tapped something,
// so the music starts with your first tap in the app.
// Muted or not is remembered on this device only (it isn't part of backups).

const SRC = 'https://play.streamafrica.net/japancitypop';
const KEY = 'discipline-music'; // 'off' = muted

let audio = null;
let unlocked = false; // true after the first tap
let retry = null;

export const musicOn = () => localStorage.getItem(KEY) !== 'off';

function play() {
  clearTimeout(retry);
  if (!audio) {
    audio = new Audio();
    audio.volume = 0.4; // (iPhones ignore this: there the volume buttons decide)
    // the stream broke (no internet, station hiccup)? try again in a bit
    const again = () => { clearTimeout(retry); retry = setTimeout(() => { if (musicOn() && !document.hidden) play(); }, 5000); };
    audio.addEventListener('error', again);
    audio.addEventListener('ended', again);
  }
  // load the stream fresh each time: radio is live, so we continue with what plays *now*
  audio.src = SRC;
  audio.play().catch(() => {}); // not allowed yet / offline? then the next tap or retry tries again
}

function stop() {
  clearTimeout(retry);
  if (!audio) return;
  audio.pause();
  audio.removeAttribute('src'); // stop downloading the stream while muted
  audio.load();
}

// Mute / unmute. Returns true if the music is on now.
export function toggleMusic() {
  const on = !musicOn();
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) play(); else stop();
  return on;
}

// the first tap anywhere starts the music (unless it was the mute button itself)
document.addEventListener('pointerdown', e => {
  if (unlocked) return;
  unlocked = true;
  if (musicOn() && !e.target.closest('[data-action=music]')) play();
});

// quiet while the app is in the background, back on when you return
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
  else if (unlocked && musicOn()) play();
});
