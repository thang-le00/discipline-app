# Discipline

A habit app for iPhone (works as a website you add to your Home Screen).
Do your tasks → your pixel island grows → earn coins → buy real-life rewards.

## How it works

- **Required tasks** (daily or X times a week) make their category's region of the island grow and give coins.
- **Bonus tasks** only give a few coins. A small shortcut to rewards.
- **Missing required tasks** costs the region health: it wilts, weeds and vines take over, and the house in the middle gets overgrown and cracked. At 0 health you start losing land. Doing tasks heals it again.
- **Shop:** you create your own real-life rewards and buy them with coins.
- **Backup:** More → Save backup creates a file (e.g. send it via Discord). Import it on another device.

## Files

| File | What it does |
|---|---|
| `index.html` | The page skeleton and the tab bar |
| `css/style.css` | All the colours and layout |
| `js/app.js` | The screens and what each button does |
| `js/store.js` | Your data (saved in the browser) and the game rules (`RULES` at the top) |
| `js/island.js` | Places land, plants and buildings on the island |
| `js/sprites.js` | The pixel art. Each letter in the text drawings is one pixel |
| `sw.js` | Lets the app open without internet |
| `manifest.json` + icons | Name and icon when added to the Home Screen |

## Put it on your iPhone

1. Push to GitHub. In the repo: Settings → Pages → deploy from branch `main`.
2. Open `https://thang-le00.github.io/discipline-app/` in **Safari**.
3. Share button → **Add to Home Screen**.

Data is saved per device (and the Home Screen app has its own storage, separate from the Safari tab), so use the Home Screen app.
