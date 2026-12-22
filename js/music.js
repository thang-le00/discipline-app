// music.js — calm lofi background music, with a mute button.
//
// Phones (and browsers) only allow sound after you tapped something,
// so the music starts with your first tap in the app.
// Muted or not is remembered on this device only (it isn't part of backups).

const SRC = 'assets/music/chill-lofi.mp3';
const KEY = 'discipline-music'; // 'off' = muted

let audio = null;
let unlocked = false; // true after the first tap

export const musicOn = () => localStorage.getItem(KEY) !== 'off';

function play() {
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.volume = 0.4; // (iPhones ignore this: there the volume buttons decide)
  }
  audio.play().catch(() => {}); // not allowed yet? then the next tap tries again
}

// Mute / unmute. Returns true if the music is on now.
export function toggleMusic() {
  const on = !musicOn();
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) play(); else audio?.pause();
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
  if (document.hidden) audio?.pause();
  else if (unlocked && musicOn()) play();
});
