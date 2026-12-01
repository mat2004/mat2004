# Knock Off

An endless phone game, seen from above. Every step you take drops a domino behind you, and your
line topples after you, faster and faster. If the falling chain reaches the end of your line,
you're knocked off.

**Prototype.** The game runs and is playable. All the numbers are first guesses to tune from.

## How it plays

- **Drag anywhere** to walk (a thumb stick appears under your finger). Every 28 units you walk,
  you lay a domino. Your path *is* the domino line.
- A couple of seconds in, the first domino is flicked. The chain falls along your line, in the
  order you laid it. **Lead** (top of the screen) is how many standing dominoes are left between
  the chain and you. At 0 you're knocked off.
- **The chain keeps speeding up** (x2 at 43 s, x3 at 86 s, and on).
- **Your pocket** (bottom) holds the dominoes you can lay. Every step uses one.
  - New ones are made over time: 2 a second while walking, **3.5 a second while standing still**.
  - With an empty pocket you can't move more than one step from your line. You can only creep
    forward as fast as new dominoes are made.
  - **The more dominoes you carry, the faster you walk**: x0.8 with 1 domino, rising evenly to
    x1.45 at 75 or more (shown as SPEED in the pocket panel). Running burns them, so you slow down again.
  - **Crates** give **+25 dominoes**, so every crate is a speed surge.
    Edge arrows point to the nearest crates and power-ups.
- **Power-ups**:
  - ⚡ **Sprint**: 5 s of 1.5× speed, and the dominoes you lay are free.
  - 🕒 **Slow-mo**: the chain falls at half speed for 6 s.
  - 🛡 **Shield**: the next time the chain would catch you, it stops for 2.5 s instead.
- **Don't cross your own line.** If you lay a domino where a still-standing older one will hit it,
  the chain jumps straight across to here. A red dashed link warns you when you do it.
- If you get far ahead (more than 25), the chain speeds up to catch up. It always stays on your
  heels, and the camera zooms out as it gets close.
- **Score** = dominoes you laid. Best score is saved on the phone.

Sound is made in code (no audio files). Every domino in the chain clicks, louder the closer it is
to you. The speaker button (top left) mutes it. On iPhone the ring/silent switch also mutes it.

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

Then open http://localhost:8000. Arrow keys or WASD walk, Space starts, P pauses, M mutes.

## Tuning

Every number sits together at the top of `game.js`:

- `SP`, `DOM_H`, `DOM_W`: domino spacing and size. `PLAYER_SPEED`: walking speed at x1.
- `TUNE.speedMin`, `TUNE.speedMax`, `TUNE.speedFull`: how walking speed grows with the dominoes you carry.
- `TUNE.chainRate`: how fast the chain falls over time (dominoes per second).
- `TUNE.leash`, `TUNE.leashPull`: how far ahead you can get before the chain speeds up to catch up.
- `TUNE.genMoving`, `TUNE.genIdle`, `TUNE.startStock`, `TUNE.crate`: the domino economy.
- `TUNE.chunk`, `TUNE.crateChance`, `TUNE.powerChance`: how often crates and power-ups appear.
- `TUNE.sprint*`, `TUNE.slow*`, `TUNE.shieldPause`: power-up strength.

With these numbers, a test bot that always knows where every crate is lasts 2¼ to 3½ minutes,
depending on how the crates fall.

While playing in a desktop browser, the console has `knockOff.G` (the game state) and
`knockOff.TUNE`. For example `knockOff.G.t = 60` jumps the chain to x2.4.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell: one full-screen canvas |
| `style.css` | Full-screen, no scrolling or zooming, safe areas for the notch |
| `game.js` | The whole game: rules, drawing, sound, touch and keyboard controls |
| `manifest.json`, `icons/` | Home screen name and icon |

There's no offline service worker yet, on purpose. While the game changes a lot, a cache would keep
serving old versions. Add one when it settles (copy `water-tracker/sw.js`).
