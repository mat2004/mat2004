# Game prototypes

Four playable ideas for the next game after [Knock Off](../knock-off/README.md). All are one-thumb phone games
with endless numbered levels and ad slots. **Short Fuse was picked** and is being built in [`short-fuse/`](../short-fuse/README.md).

| Game | You | The catch | Rewarded ad |
| --- | --- | --- | --- |
| **Short Fuse** | run around wiring rockets while your own fuse burns behind you | cross your fuse and the flame jumps ahead | push the flame back |
| **Domino Doodle** | draw one domino line through every star to the bell | limited dominoes, no crossing | hint, or +10 dominoes |
| **Ice Shove** | slingshot a penguin into foxes to knock them off the ice | few shoves, each starts where the last ended | +2 shoves |
| **Snow Boulder** | steer a growing snowball over smaller things | anything bigger halves you, and the wall needs a minimum size | carry on |

## Endless levels

Levels are generated from the level number, so level 27 is the same for everyone and nothing is stored.
Difficulty rises quickly at first, then levels off (`U.hard`), so later levels stay winnable:

- Domino Doodle makes the answer first, then builds the level around it.
- Ice Shove solves each level by trying shots, and gives you that many shoves plus 1 to 3 spare.
- Snow Boulder rolls a perfect run while generating, and the wall asks for 50–80% of it.
- Short Fuse is always slower than you, so a route that doesn't cross itself wins.

`node tools/check.js 200` has bots play levels 1–200 of each game (needs Node and Playwright).
Last run: 200/200 for all but Short Fuse, 199/200 (its simple bot trapped itself on level 175).
The bots show that levels can be won, not how hard they feel to a person.

## Ads

Placeholders for now: a 3-second card. `Ads` in `shell.js` is where a real ad SDK plugs in.
Full-screen ads never show in levels 1–3, then after every 3rd win. All other ads are the player's choice.
Three fails in a row also offers "Skip this level" for an ad.

## Files

`shell.js` has the menu, touch, saving, sound and ads. Each game is one file in `games/`. No build step:
run `python3 -m http.server` here and open the page. Pause has shortcuts to levels 1, 10, 25 and 50.
