// Knock Off balance check: plays whole rounds instantly with three bots and reports how long they last.
//
//   node knock-off/tools/balance.js [rounds per bot]      (needs Node and Playwright with Chromium)
//
// Bots:  human    sees only what's on screen, decides every 0.6 s, turns at a limited rate,
//                 doesn't push the stick all the way and skips some boost pads
//        casual   sees about a screen away, decides every 0.5 s
//        skilled  knows where every pickup is and decides 10 times a second
// Each round starts from a fresh save (no upgrades) and picks perks at random.
// Set DETAIL=1 to print every round, BOTS=human,skilled to choose bots.
const { chromium } = require('playwright');
const path = require('path');
const RUNS = +(process.argv[2] || 8);
const BOT = () => {
  window.makeBot = function (kind) {
    const G = knockOff.G, skilled = kind === 'skilled', human = kind === 'human';
    let heading = null; const ignored = new Set();
    let wander = Math.random() * 6.28, target = null, retarget = 0, frames = 0, lx = 0, ly = 0, escape = 0, escapeA = 0;
    const solid = (x, y, pad) => G.solids.some(o => o.kind === 'house' ? Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(y - o.y) < o.h / 2 + pad : Math.hypot(x - o.x, y - o.y) < o.r + pad);
    const ownLine = (x, y) => { for (let k = G.minStanding; k < G.doms.length - 3; k++) { const d = G.doms[k]; if (d.state === 0 && Math.hypot(d.x - x, d.y - y) < 32) return true; } return false; };
    return () => {
      const p = G.player, lead = G.doms.length - 1 - G.front;
      if (G.stock < 1 && !G.launch && lead > (skilled ? 8 : 14)) return { x: 0, y: 0, m: 0 }; // stand still to restock
      // stuck against something? back out sideways for a moment, like a person would
      if (++frames % 30 === 0) {
        if (p.moving && Math.hypot(p.x - lx, p.y - ly) < 12 && !escape) { escape = 0.7; escapeA = Math.atan2(p.fy, p.fx) + Math.PI + (Math.random() < 0.5 ? -1.1 : 1.1); target = null; }
        lx = p.x; ly = p.y;
      }
      if (escape > 0) { escape = Math.max(0, escape - 1 / 60); wander = escapeA; return { x: Math.cos(escapeA), y: Math.sin(escapeA), m: 1 }; }
      retarget -= 1 / 60;
      if (retarget <= 0) {
        retarget = skilled ? 0.1 : human ? 0.6 : 0.5;
        const range = skilled ? 1500 : human ? 350 : 380;
        let best = null, bs = 1e9;
        for (const it of skilled ? G.items.concat(G.coins) : G.items) {
          if (human && it.type === 'boost' && !it.seenBy) { it.seenBy = 1; if (Math.random() < 0.4) ignored.add(it); }
          if (ignored.has(it)) continue;
          const dx = it.x - p.x, dy = it.y - p.y, d = Math.hypot(dx, dy);
          if (d > range) continue;
          const cos = (dx * p.fx + dy * p.fy) / (d || 1);
          const sc = d * (cos > -0.2 ? 1 : 3) * (it.type === 'crate' ? 0.7 : 1);
          if (sc < bs) { bs = sc; best = it; }
        }
        target = best;
      }
      let a;
      if (target && (G.items.includes(target) || G.coins.includes(target))) a = Math.atan2(target.y - p.y, target.x - p.x);
      else { target = null; wander += (Math.random() - 0.5) * 0.2; a = wander; }
      for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2]) { // steer around houses, rocks and your own line
        const b = a + off;
        let ok = true;
        for (const r of [18, 36, 58]) { const x = p.x + Math.cos(b) * r, y = p.y + Math.sin(b) * r; if (solid(x, y, 14) || ownLine(x, y)) { ok = false; break; } }
        if (ok) { a = b; break; }
      }
      wander = a;
      if (human) { // turns at a limited rate and doesn't push the stick all the way
        if (heading === null) heading = a;
        const da = ((a - heading + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        heading += Math.max(-5 / 60, Math.min(5 / 60, da));
        return { x: Math.cos(heading), y: Math.sin(heading), m: 0.9 };
      }
      return { x: Math.cos(a), y: Math.sin(a), m: 1 };
    };
  };
  window.playRound = function (kind, limit) {
    const K = knockOff, G = K.G;
    K.start();
    G.autopilot = makeBot(kind);
    let prevFront = -1, jumps = 0, jumpSize = 0, stuck = 0, n = 0, px = 0, py = 0, idle = 0;
    const leads = [];
    while (G.state === 'play' && G.t < limit) {
      if (G.choosing) K.choosePerk(G.choosing.options[Math.floor(Math.random() * G.choosing.options.length)]);
      K.step(1 / 60);
      if (G.front - prevFront > 3 && prevFront >= 0) { jumps++; jumpSize += G.front - prevFront; }
      prevFront = G.front;
      if (!G.player.moving) idle += 1 / 60;
      if (++n % 60 === 0) {
        if (G.player.moving && Math.hypot(G.player.x - px, G.player.y - py) < 25) stuck++;
        px = G.player.x; py = G.player.y;
        leads.push(G.doms.length - 1 - G.front);
      }
    }
    G.autopilot = null;
    return { t: Math.round(G.t), laid: G.run.laid, crates: G.run.crates, boosts: G.run.boosts, powers: G.run.powers, coins: G.run.coins, perks: G.run.perks,
      jumps, jumpSize, stuck, idle: Math.round(idle), stock: G.stock, lastLeads: leads.slice(-8).join(',') };
  };
};
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(BOT);
  for (const kind of (process.env.BOTS || 'human,casual,skilled').split(',')) {
    const res = [];
    for (let i = 0; i < RUNS; i++) res.push(await page.evaluate(([k]) => playRound(k, 900), [kind]));
    const ts = res.map(r => r.t).sort((a, b) => a - b);
    const med = ts[Math.floor(ts.length / 2)];
    const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    console.log(kind.padEnd(8), 'median', fmt(med), ' range', fmt(ts[0]), '-', fmt(ts[ts.length - 1]), ' laid≈', Math.round(res.reduce((a, r) => a + r.laid, 0) / res.length), ' crates≈', Math.round(res.reduce((a, r) => a + r.crates, 0) / res.length), ' coins≈', Math.round(res.reduce((a, r) => a + r.coins, 0) / res.length));
    console.log('         all:', ts.map(fmt).join(' '));
    if (process.env.DETAIL) res.sort((a, b) => a.t - b.t).forEach(r => console.log('   ', fmt(r.t), 'jumps', r.jumps, '(' + r.jumpSize + ')', 'stuck', r.stuck + 's', 'idle', r.idle + 's', 'stock', r.stock, 'crates', r.crates, 'boosts', r.boosts, 'leads', r.lastLeads));
  }
  if (errors.length) console.log('errors', errors);
  await browser.close();
})();
