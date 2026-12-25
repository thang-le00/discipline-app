# Discipline

A habit app for iPhone (works as a website you add to your Home Screen).
Do your tasks → your pixel island grows → earn coins → decorate your island.

## How it works

- **Required tasks** (daily or X times a week) make their category's region of the island grow and give coins.
- **Difficulty** (Easy / Medium / Hard) counts 1× / 2× / 3× for coins, growth and the penalty when missed. Weekly tasks get partial credit: 2 of 3 gym sessions only costs a third of the penalty.
- **Either/or groups** join required tasks that count together: their percentages add up, and 100% is enough (e.g. Gym 2/3 + Volleyball 2/3 = 133% ✓).
- **Music**: the internet radio station *Japan City Pop* plays in the background (starts with your first tap, needs internet). The 🎵 button at the top mutes it.
- **Move & zoom the island**: drag with one finger, pinch with two (on Today and on the Island tab). The 🏝️ button at the top brings back the whole island. Scrolled down, the small Today island keeps your view.
- **Island history** (in the journal): the island of every earlier day, drawn again from your task history. Swipe or tap ◀ ▶ to go from day to day, or press ▶️ Time-lapse to watch it grow (4 days per second).
- **Forgot to tick something?** At the very bottom of Today (it fades in after 2 seconds at the end of the page), "✏️ Forgot to tick something yesterday?" lets you tick (or untick) yesterday's tasks. Only yesterday, so a bad day can't be fixed later. Days end at midnight.
- **Timed tasks** (optional): give a task an expected time, e.g. "Clean the room · 10 min". When you tick it, you type how long it took. Within the time you get the full reward; longer gives less (15 min instead of 10 = 67%, never below 50%). It still counts as done for your streak.
- **Deadlines** (optional): "done by 19:00" (whole or half hours). Ticked later = 50% of the reward (coins and growth); it still counts as done. When fixing yesterday you say if you made it in time.
- **Every 2 weeks**: tasks like "Clean the bathroom" with X times per 2 weeks; missing it only counts at the end of the 2 weeks.
- **Partly done**: hold the circle of a daily task to choose 25 / 50 / 75 %. It counts toward a good day; the circle fills up like water with the number inside, and a little kaomoji message cheers you on.
- **Presets** (More tab): ready-made task lists. "Use this preset" swaps your tasks for the preset's; your island, coins and history stay.
- **Reminders** (calendar): switch on 🔔 Remind me in a task (with a deadline: alerts 2 h and 30 min before; without: at a time you pick). More → Reminders makes a calendar file; open it and tap "Add all".
- **Streak 🔥:** your day score is the share of today's daily required tasks you did, weighted by difficulty. 70% or more is a *good day*; good days in a row build your streak. Days without daily tasks don't break it.
- **Streak rewards:** 3 good days in a row → bird nest, 7 → frog pond, 14 → bridge to a tiny island with a treasure chest, 30 → waterfall, 100 → a little dock. Tap a reward on the Island tab to see what it's for. Rewards are never taken away: when a streak breaks, the newest one falls asleep, and 3 good days in a row wake it up again.
- **Island journal** (opens at your first 7-day streak): all rewards with hints for the next one, a diary of everything that happened on your island, and your stats.
- **Landmarks**: when a region grows big, it unlocks a landmark: a raccoon in the forest, bees in the flower garden, a water mill by the fields, a horse in the farmyard, a jumping fish in the lake, a flag on the mountains. When all your daily tasks are done, one of them visits your island for 12 hours, a different one each time. Every weekly task (or weekly either/or group) that reaches its goal brings one more visitor, so several can be there at once. Tap it to see when you unlocked it and how often it came. It rests while its region wilts, and is lost again if the region shrinks.
- **Sleepy animals:** if yesterday wasn't a good day, your chickens and cows start the day asleep; every task you finish wakes some up (all after 5 tasks). After 2 bad days in a row half of them wander off, after 7 days two thirds. They come back after 3 good days in a row.
- **Bonus tasks** only give a few coins.
- **Missing required tasks** costs the region health: it turns brown, weeds take over and trees die to stumps. Your island friend gets sad. At 0 health you start losing land. Doing tasks heals it again.
- **Shop:** spend coins on trees, flowers, animals and more. They are placed on your island automatically.
- **Island friend:** pick your character in More.
- **Backup:** More → Save backup creates a file (e.g. send it via Discord). Import it on another device.

## Files

| File | What it does |
|---|---|
| `index.html` | The page skeleton and the tab bar |
| `css/style.css` | All the colours and layout |
| `js/app.js` | The screens and what each button does |
| `js/store.js` | Your data, the game rules (`RULES`) and the shop items (`CATALOG`) |
| `js/island.js` | Places land, plants, items and your friend on the island |
| `js/assets.js` | Loads the pixel-art images and knows where each picture is on them (`SPR`) |
| `js/characters.js` | The island friends, drawn as text (one letter = one pixel) |
| `assets/` | The pixel-art images (see `assets/CREDITS.md`) |
| `sw.js` | Lets the app open without internet |
| `manifest.json` + icons | Name and icon when added to the Home Screen |

## Put it on your iPhone

1. Push to GitHub. In the repo: Settings → Pages → deploy from branch `main`.
2. Open `https://thang-le00.github.io/discipline-app/` in **Safari**.
3. Share button → **Add to Home Screen**.

Data is saved per device (and the Home Screen app has its own storage, separate from the Safari tab), so use the Home Screen app.

## Credits

Island art: [Sprout Lands](https://cupnooble.itch.io/sprout-lands-asset-pack) by Cup Nooble (non-commercial use, credit required).
Extra trees, rocks, frog, parrot, waterfall, raccoon, horse, fish, flag and water mill: [Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack) by Pixel-boy & AAA (CC0).
Music: streamed live from the radio station *Japan City Pop* (found via [radio-browser.info](https://www.radio-browser.info)); no music files are part of this app.
Details in [assets/CREDITS.md](assets/CREDITS.md).
