# Short Fuse

A one-thumb phone game with endless levels. You run a fireworks show, and the fuse you unroll is already
burning behind you. Wire up every rocket, then reach the plunger before the flame reaches you.
Picked from the four [prototypes](../game-prototypes/README.md).

## How it plays

- **Plan, then run.** A level opens with the whole field in view. Nothing burns until you drag.
- **Don't cross your own fuse**: the flame jumps straight across to where you crossed.
- **Flame bar**: how much fuse is left between you and the flame. Close calls turn the screen edges red.
- **The finale**: push the plunger and the whole fuse burns, then every rocket you wired goes up. Tap to skip.
- **Stars**: finish, grab all 3 sparks, never cross your fuse. You can collect them over several tries.
- **Pickups**: buckets douse the flame for 2.5 s, boots make you 1.4x faster for 3 s.

| Levels | World | New here |
| --- | --- | --- |
| 1–10 | Meadow | buckets (4), mud (6), boots (8) |
| 11–20 | Beach | trampolines: fly over your own fuse without crossing it |
| 21–30 | Snowfield | ice: fast, but you slide |
| 31–40 | Desert | tumbleweeds that knock you still |
| 41–50 | Carnival | rockets on moving carts |
| 51+ | worlds repeat | everything mixed |

Every 5th level is hard, every 10th is a big show with extra rockets and coins.

**Coins** buy runners, fuses and firework shapes. They only change looks, so levels stay fair. Some need stars instead.

## How levels stay fair

Levels are made from their number, so level 27 is the same for everyone. For each one, a test bot finds the
fastest flame it can beat, and the level gets a set share of that (`TUNE.ease` in `core.js`). Then a clumsy bot,
slow and shaky, has to win at least 5 of 8 tries (4 on hard levels), or the flame slows down.
Slowing stops after 6 steps, so a few late levels are still harder than that.

`node tools/check.js 100 20` plays levels 1–100 with both bots (needs only Node). Bots are a guide;
how it feels to people still needs real players.

## Ads

Ads are **placeholders** (a 3-second card). When and how often is set in `DATA.ads` and `DATA.rewards`:

- Between levels: from level 6, after every 3 wins, at least 90 s apart.
- By choice: push the flame back (once per try), double coins, 60 coins in the shop, skip a level after 3 fails.

A store build sets `window.ShortFuseAds = { rewarded(), between() }`. Both return a promise, and `rewarded`
resolves to `true` when the player earned the reward.

## Still to do for the stores

1. Wrap it as an iPhone and Android app (for example with Capacitor) and connect a real ad SDK such as AdMob.
2. The consent questions ads need (tracking on iPhone, GDPR in Europe) and a privacy policy.
3. Apple and Google developer accounts, and an AdMob account. Only you can open these.
4. Bundle the fonts, which now load from Google Fonts.

## Files

| File | What it is |
| --- | --- |
| `data.js` | Worlds, tips, prices, rewards, ad timing |
| `core.js` | Rules, level maker, bots. No drawing |
| `draw.js` | Everything on the canvas |
| `game.js` | Screens, camera, effects, sound, saving, ads |
| `tools/check.js` | Bots play the levels |

No build step: run `python3 -m http.server` here and open http://localhost:8000. Arrow keys or WASD run, P pauses.
In the console, `shortFuse.play(25)` jumps to a level.
