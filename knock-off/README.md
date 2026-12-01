# Knock Off

An endless phone game, seen from above. Every step you take drops a domino behind you, and your
line topples after you, faster and faster. If the falling chain reaches the end of your line,
you're knocked off.

**Prototype.** The game runs and is playable. All the numbers and prices are first guesses to tune from.

## How it plays

- **Drag anywhere** to walk (a thumb stick appears under your finger). Every 28 units you walk,
  you lay a domino. Your path *is* the domino line.
- A couple of seconds in, the first domino is flicked. The chain falls along your line, in the
  order you laid it. **Lead** (top of the screen) is how many standing dominoes are left between
  the chain and you. At 0 you're knocked off.
- **The chain keeps speeding up**, gently at first and then faster and faster (x2 at about 1:00,
  x4 at 2:00, x6 at 2:40, x10 at 3:45). From about 2:50 it outruns even a full pocket, and only
  boost pads, crate surges, power-ups and your lead keep you alive.
- **Your pocket** (bottom) holds the dominoes you can lay, **50 at most** (shown as "37/50"). Every step uses one.
  - The Deep Pockets perk (+25, up to 3 times) and the Big Pocket upgrade (+10 per level) let you carry more.
    When the pocket is full, making stops and a crate that doesn't fit says POCKET FULL.
  - New ones are made over time: 1.3 a second while walking, **2.4 a second while standing still**,
    and this **grows over the run** (x1.5 at 75 s, x2 at 2:30, up to x2.6 at 4 min). The pocket shows
    the live rate, e.g. "+3.1/S STANDING".
  - With an empty pocket you can't move more than one step from your line. You can only creep
    forward as fast as new dominoes are made.
  - **The more dominoes you carry, the faster you walk**: x0.8 with 1 domino, rising evenly to
    x1.45 at 50 or more (shown as SPEED in the pocket panel). Running burns them, so you slow down again.
- **Crates** come in three sizes: **+10**, **+25** and (rarely) **+50** dominoes. Grabbing one also gives
  you a little speed surge with a hop (x1.35, x1.55 or x1.8 at first, fading over about half a second). One or two in
  every 1000×1000 square of floor, and more the longer you last (+1 at 1:00, +2 from 2:00).
  Edge arrows point to the nearest crates and power-ups.
- **Supply drops**: from 1:15, big crates (+25 and +50, sometimes a boost pad) fall from the sky
  ahead of you, every 12 s at first and every 3 s from about 3:00, so the end is a scramble.
- **Boost pads** (pink, with arrows): run over one and you're launched the way you're heading, at up
  to 4.5× speed easing off over 1.1 s, and you can steer a little. **A launch costs dominoes**: the ones you
  lay mid-flight come out of your pocket (a full flight is about 20–25), and it always costs at least 10% of
  what you were carrying, even if you bonk early. If the pocket runs dry mid-flight you keep flying.
  The runner squashes, stretches like rubber, does a spin with happy ^ ^ eyes and leaves pink afterimages,
  then lands with a wobble. Fly head-first into a house, tree or rock and you **BONK** off it (the launch ends
  and stars circle your head for a moment).
- **Scenery**: little villages, groves of trees and rocks are solid, so you walk around them (you slide
  along their edges). Flowers, grass and pebbles are just for looks. Nothing spawns inside scenery.
- **Coins** lie around in lines. They pay for upgrades and skins.
- **Power-ups**:
  - ⚡ **Sprint**: 5 s of 1.5× speed, and the dominoes you lay are free.
  - 🕒 **Slow-mo**: the chain falls at half speed for 6 s.
  - 🛡 **Shield**: the next time the chain would catch you, it stops for 2.5 s instead.
  - 🏭 **Factory**: dominoes are made twice as fast for 8 s, walking or standing still.
- **Domino Rush**: the RUSH bar (above the pocket) fills as you grab coins, crates and power-ups,
  and slowly drains. When it's full you get 5 s of free golden dominoes, 25% more speed and a coin
  for every second domino.
- **Perks**: after 80 dominoes, and then every 100, 125, 150… more, the game pauses and you pick
  1 of 3 perks for the rest of the run (Magnet, Quick Hands, Light Feet, Thrifty, Golden Touch…
  13 in all, most can be taken more than once).
- **Don't cross your own line.** If you lay a domino where a still-standing older one will hit it,
  the chain jumps straight across to here. A red dashed link warns you when you do it.
- If you get far ahead (more than 25), the chain speeds up to catch up. It always stays on your
  heels, and the camera zooms out as it gets close.
- **Score** = dominoes you laid.

### How long a round lasts

`node tools/balance.js` plays whole rounds instantly with three bots (it needs Node and Playwright).
With the current numbers and no upgrades:

| Bot | Plays like | Median round |
| --- | --- | --- |
| human | sees only the screen, reacts every 0.6 s, skips some boost pads | about 3½ min (mostly 2:50–4:00) |
| casual | sees a bit further, reacts every 0.5 s | about 4½ min |
| skilled | knows where everything is, reacts instantly | about 4¾ min |

Upgrades and good perks push rounds longer.

## Between runs

- **Missions**: three at a time on the home screen ("Lay 300 dominoes in one run",
  "Start Domino Rush 3 times"…). Each pays coins the moment it's done and is replaced by a harder
  one that starts counting on your next run.
- **Shop → Upgrades** (permanent): Head Start, Domino Maker, Big Pocket, Battery, Long Rush, Coin Magnet.
- **Shop → Runners**: Pip, Bunny, Bear, Frog, Robot and Cat. All but Pip have a small perk.
- **Shop → Dominoes**: Rainbow, Classic, Candy, Wood, Neon and Gold sets (looks only).
- **Watch ad**: in the shop (+50 coins) and after a run (double the coins from that run).
  These are a stand-in for now: a 3-second countdown, then the reward. The real ad SDK
  (AdMob, AppLovin…) plugs in at `Ads.showRewarded` in `game.js`.
- Everything (coins, upgrades, skins, missions, best score, sound on/off) is saved on the phone,
  for one player. Shop → Upgrades → **Reset progress** (tap twice) wipes it.

Sound is made in code (no audio files). Every domino in the chain clicks, louder the closer it is
to you.

## Roadmap

- **Next, planned:** more obstacles and worlds. Houses, trees and rocks are in; still to come are ice
  where you can't lay dominoes, bridges, and a floor that changes theme as you go (kitchen table, garden, city).
- **Maybe, in an online mode:** rival runners whose chains can knock your line (and yours theirs).
- **Decided against:** closing loops to capture an area, a danger score multiplier, daily runs and
  leaderboards.

## Put it on your iPhone

Same as the water tracker:

1. Host the repo with GitHub Pages: repo **Settings → Pages → Deploy from a branch**, pick the branch and `/ (root)`.
   The game will be at `https://<user>.github.io/<repo>/knock-off/`.
2. Open that link in **Safari** on the iPhone.
3. Tap **Share → Add to Home Screen → Add**. It opens full-screen like a normal app.

## Try it on a computer

```bash
cd knock-off
python3 -m http.server 8000
```

Then open http://localhost:8000. Arrow keys or WASD walk, Space starts, P pauses, M mutes,
1–3 pick a perk.

## Tuning

- **`data.js`** holds the content: perks, missions and their rewards, upgrade prices and effects,
  runners and domino sets with their prices. Edit names, numbers and prices there.
- **`game.js`**, top of the file, holds the game rules:
  - `SP`, `DOM_H`, `DOM_W`: domino spacing and size. `PLAYER_SPEED`: walking speed at x1.
  - `TUNE.speedMin`, `TUNE.speedMax`, `TUNE.speedFull`: how walking speed grows with the dominoes you carry.
  - `TUNE.chainRate`: how fast the chain falls over time (dominoes per second). This sets the round length most.
  - `TUNE.genGrow`, `TUNE.crateGrow`, `TUNE.boostGrow`: how domino making, crates and boost pads grow over a run.
  - `TUNE.dropStart`, `TUNE.dropEvery`: when supply drops begin and how often they come.
  - `TUNE.leash`, `TUNE.leashPull`: how far ahead you can get before the chain speeds up to catch up.
  - `TUNE.genMoving`, `TUNE.genIdle`, `TUNE.startStock`, `TUNE.maxStock`: the domino economy.
  - `TUNE.crates`, `TUNE.chunk`, `TUNE.cratesPerChunk`, `TUNE.boostChance`, `TUNE.powerChance`, `TUNE.coinLines`: what appears on the floor.
  - `TUNE.boostTime`, `TUNE.boostMult`: how far a boost pad throws you. `TUNE.boostCost`: the least share of your pocket a launch costs.
  - `TUNE.maxStock`, `TUNE.speedFull`: the pocket limit and how many dominoes you need for top speed.
  - `addScenery()` in `game.js`: how many houses, trees and rocks each square gets.
  - `TUNE.sprint*`, `TUNE.slow*`, `TUNE.shieldPause`, `TUNE.factory*`: power-up strength.
  - `TUNE.rush*`: Domino Rush. `TUNE.perk*`: when perks are offered. `TUNE.adCoins`: coins per shop ad.

While playing in a desktop browser, the console has `knockOff.G` (the game state), `knockOff.SAVE`
(the saved progress) and `knockOff.TUNE`. For example `knockOff.SAVE.coins = 5000` to try the shop,
or `knockOff.G.t = 60` to jump the chain to x2.4.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell: one full-screen canvas |
| `style.css` | Full-screen, no scrolling or zooming, safe areas for the notch |
| `data.js` | Content: perks, missions, upgrades, runners, domino sets |
| `game.js` | The game: rules, drawing, menus, saving, sound, touch and keyboard controls |
| `manifest.json`, `icons/` | Home screen name and icon |
| `tools/balance.js` | Balance check: bots play rounds instantly and report how long they last |

There's no offline service worker yet, on purpose. While the game changes a lot, a cache would keep
serving old versions. Add one when it settles (copy `water-tracker/sw.js`).
