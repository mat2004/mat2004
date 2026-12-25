/* Short Fuse rules: makes the levels and runs one try. No drawing here, so tools/check.js can play it without a browser.
 * Sizes are in units (a phone screen is 400 wide). Time runs in fixed steps of 1/60 s. */
'use strict';
const Core = (() => {
  const GAP = 10, SPEED = 200, STEP = 1 / 60, TAU = Math.PI * 2;
  const TUNE = {
    wait: 1.6,             // seconds between your first move and the flame starting
    ease: [0.7, 0.95],    // flame speed, as a share of the fastest flame the test bot can beat: level 1 -> far levels
    hardBonus: 0.035,      // ... plus this on every 5th level, twice this on every 10th
    douse: 2.5, boots: 3, bootSpeed: 1.4, mud: 0.55, iceSpeed: 1.2, airTime: 0.62, airSpeed: 2.1, stun: 0.55,
    revive: 45,            // fuse points the flame is pushed back when you continue
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0;
    const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.f = (a, b) => a + r() * (b - a); r.i = (a, b) => Math.floor(r.f(a, b + 1)); return r;
  }
  const curve = n => 1 - Math.pow(0.5, (n - 1) / 14); // 0 at level 1, creeping towards 1
  const kind = n => (n % 10 === 0 ? 'show' : n % 5 === 0 ? 'hard' : '');

  // ---------------------------------------------------------------- one level's layout
  function layout(n, go) {
    const R = rng(n * 97 + go * 31337 + 7), k = kind(n), h = clamp(curve(n) + (k ? 0.12 : 0) - (n > 5 && n % 5 === 1 ? 0.12 : 0), 0, 1);
    const w = 460 + 400 * h, H = 640 + 560 * h, world = Math.floor((n - 1) / 10), mix = n > 50;
    const L = { n, kind: k, theme: world % 5, w, h: H, start: { x: w / 2, y: H - 60 }, plunger: { x: R.f(80, w - 80), y: 74, r: 26 } };
    const taken = [{ ...L.start, r: 66 }, L.plunger];
    const free = (o, gap) => taken.every(t => dist(t, o) > t.r + o.r + gap);
    const spot = (r, gap) => { for (let i = 0; i < 250; i++) { const o = { x: R.f(r + 38, w - r - 38), y: R.f(r + 38, H - r - 38), r }; if (free(o, gap)) { taken.push(o); return o; } } return null; };
    const some = (c, r, gap) => { const a = []; for (let i = 0; i < c; i++) { const o = spot(typeof r === 'function' ? r() : r, gap); if (o) a.push(o); } return a; };
    // Things that move sweep along a line that is kept clear
    const mover = (r, half, up) => {
      for (let i = 0; i < 200; i++) {
        const a = up && R() < 0.5 ? Math.PI / 2 : 0, dx = Math.cos(a) * half, dy = Math.sin(a) * half, o = { x: R.f(r + 38 + dx, w - r - 38 - dx), y: R.f(r + 38 + dy, H - r - 38 - dy), r };
        const line = [-1, -0.5, 0, 0.5, 1].map(s => ({ x: o.x + dx * s, y: o.y + dy * s, r }));
        if (line.every(q => free(q, 24))) { taken.push(...line); return { x: o.x, y: o.y, x0: o.x, y0: o.y, dx, dy, r, sp: R.f(0.9, 1.4), ph: R.f(0, 6) }; }
      } return null;
    };
    const has = (w0, p) => (mix ? (w0 === world % 5 || R() < 0.45) : world === w0 || (world > w0 && R() < p));
    const total = Math.min(15, 3 + Math.floor(n / 3)) + (k === 'show' ? 2 : 0), carts = has(4, 0) ? Math.min(3, R.i(1, 1 + Math.round(2 * h))) : 0;
    L.rockets = []; for (let i = 0; i < carts; i++) { const m = mover(14, 46, false); if (m) L.rockets.push({ ...m, cart: true }); }
    L.rockets.push(...some(total - L.rockets.length, 14, 60));
    L.rockets.forEach((o, i) => { o.c = i % 7; });
    L.weeds = []; if (has(3, 0.4)) for (let i = R.i(1, 1 + Math.round(2 * h)); i > 0; i--) { const m = mover(17, R.f(70, 110), true); if (m) L.weeds.push(m); }
    L.pads = has(1, 0.5) ? some(R.i(1, 1 + Math.round(2 * h)), 22, 44) : [];
    L.rocks = some(Math.min(11, 1 + Math.floor(n / 3)), () => R.f(20, 36), 42);
    L.ice = has(2, 0.4) ? some(R.i(1, 1 + Math.round(3 * h)), () => R.f(48, 74), 12) : [];
    L.mud = n >= 6 && L.theme !== 2 ? some(R.i(1, 1 + Math.round(2.5 * h)), () => R.f(32, 48), 20) : [];
    L.buckets = n >= 4 ? some(R.i(n === 4 ? 1 : 0, 1 + Math.round(1.4 * h)), 13, 36) : [];
    L.boots = n >= 8 ? some(n === 8 || R() < 0.4 ? 1 : 0, 13, 36) : [];
    L.sparks = some(3, 11, 26);
    L.deco = Array.from({ length: Math.round(w * H / 11000) }, () => ({ x: R.f(12, w - 12), y: R.f(12, H - 12), s: R.f(0.6, 1.2), k: R() }));
    L.ok = L.rockets.length >= total - 2 && L.sparks.length === 3;
    return L;
  }

  // ---------------------------------------------------------------- one try at a level
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  class Run {
    // ev(name, data) tells the game what happened, for sounds and effects
    constructor(L, flame, ev) {
      const copy = a => a.map(o => ({ ...o }));
      Object.assign(this, { L, ev: ev || (() => {}), rate: flame * SPEED / GAP, state: 'ready', t: 0, clock: 0, flame: 0, wait: TUNE.wait, douse: 0, boots: 0, air: 0, stun: 0, safe: 0, crossed: 0, got: 0, minLead: 999,
        rockets: copy(L.rockets), buckets: copy(L.buckets), bootsAt: copy(L.boots), sparks: copy(L.sparks), weeds: copy(L.weeds), pads: copy(L.pads),
        me: { x: L.start.x, y: L.start.y, dx: 0, dy: -1, vx: 0, vy: 0 }, want: { x: 0, y: 0 }, pts: [{ ...L.start }], jumps: new Map() });
      this.sweep();
    }
    get left() { let n = 0; for (const o of this.rockets) if (!o.wired) n++; return n; }
    get lead() { return this.pts.length - 1 - this.flame; }
    sweep() { for (const o of this.rockets) if (o.cart && !o.wired) { const s = Math.sin(this.clock * o.sp + o.ph); o.x = o.x0 + o.dx * s; o.y = o.y0 + o.dy * s; } for (const o of this.weeds) { const s = Math.sin(this.clock * o.sp + o.ph); o.x = o.x0 + o.dx * s; o.y = o.y0 + o.dy * s; } }
    lay() {
      const { pts, me } = this; let end = pts[pts.length - 1], d;
      while ((d = dist(end, me)) >= GAP) {
        const p = { x: end.x + (me.x - end.x) * GAP / d, y: end.y + (me.y - end.y) * GAP / d, air: this.air > 0 };
        if (!p.air) for (let i = Math.max(1, Math.floor(this.flame)); i < pts.length - 3; i++) {
          if (Math.abs(pts[i].x - p.x) > 22 || Math.abs(pts[i].y - p.y) > 22 || !cross(end, p, pts[i - 1], pts[i])) continue;
          this.jumps.set(i, pts.length); this.crossed++; this.ev('cross', p); break;
        }
        pts.push(p); end = p;
      }
    }
    burn(n) {
      const from = Math.floor(this.flame); this.flame = Math.min(this.pts.length - 1, this.flame + n);
      for (let i = from + 1; i <= this.flame; i++) if (this.jumps.has(i)) { const k = this.jumps.get(i); this.jumps.delete(i); if (k > this.flame) { this.flame = Math.min(k, this.pts.length - 1); this.ev('jump', this.pts[Math.floor(this.flame)]); } }
      for (const o of this.rockets) if (o.wired && !o.gone && o.at <= this.flame) { o.gone = true; this.ev('launch', o); }
    }
    revive() { this.state = 'run'; this.flame = Math.max(0, this.flame - TUNE.revive); this.jumps.clear(); this.wait = 1.2; this.want = { x: 0, y: 0 }; }
    step() {
      const { L, me, want } = this, dt = STEP;
      this.clock += dt; this.sweep();
      if (this.state === 'ready') { if (!want.x && !want.y) return; this.state = 'run'; this.ev('go'); }
      if (this.state === 'won') { const all = this.pts.length - 1; if (this.flame < all) { this.burn(Math.max(50, all / 1.5) * dt); if (this.flame >= all) this.ev('finale'); } return; }
      if (this.state !== 'run') return;
      this.t += dt;
      for (const k of ['boots', 'stun', 'safe']) if (this[k] > 0) this[k] -= dt;
      const flying = this.air > 0, on = a => a.some(o => dist(o, me) < o.r), ice = !flying && on(L.ice);
      let sp = SPEED * (this.boots > 0 ? TUNE.bootSpeed : 1);
      if (flying) { this.air -= dt; me.vx = me.dx * SPEED * TUNE.airSpeed; me.vy = me.dy * SPEED * TUNE.airSpeed; if (this.air <= 0) this.ev('land', me); } else {
        if (this.stun > 0) sp = 0; else if (ice) sp *= TUNE.iceSpeed; else if (on(L.mud)) sp *= TUNE.mud;
        const grip = ice ? 0.045 : 1; me.vx += (want.x * sp - me.vx) * grip; me.vy += (want.y * sp - me.vy) * grip;
        if (want.x || want.y) { me.dx = want.x; me.dy = want.y; }
      }
      if (me.vx || me.vy) {
        me.x = clamp(me.x + me.vx * dt, 16, L.w - 16); me.y = clamp(me.y + me.vy * dt, 16, L.h - 16);
        if (this.air <= 0) for (const o of L.rocks) { const d = dist(o, me) || 1, m = o.r + 13; if (d < m) { me.x = o.x + (me.x - o.x) / d * m; me.y = o.y + (me.y - o.y) / d * m; } }
        this.lay();
      }
      for (const o of this.rockets) if (!o.wired && dist(o, me) < 32) { o.wired = true; o.at = this.pts.length - 1; this.ev('wire', o); if (!this.left) this.ev('ready', L.plunger); }
      for (const o of this.sparks) if (!o.used && dist(o, me) < 30) { o.used = true; this.got++; this.ev('spark', o); }
      if (this.air <= 0) {
        for (const o of this.buckets) if (!o.used && dist(o, me) < 30) { o.used = true; this.douse = TUNE.douse; this.ev('douse', this.pts[Math.floor(this.flame)]); }
        for (const o of this.bootsAt) if (!o.used && dist(o, me) < 30) { o.used = true; this.boots = TUNE.boots; this.ev('boots', o); }
        for (const o of this.pads) { if (o.rest > 0) o.rest -= dt; else if (dist(o, me) < 24 && (want.x || want.y)) { o.rest = 1.2; this.air = TUNE.airTime; this.ev('bounce', o); break; } }
        if (this.safe <= 0) for (const o of this.weeds) if (dist(o, me) < o.r + 13) { this.stun = TUNE.stun; this.safe = 1.8; me.vx = me.vy = 0; this.ev('bonk', me); break; }
        if (!this.left && dist(L.plunger, me) < 40) { this.state = 'won'; this.ev('won', L.plunger); return; }
      }
      if (this.wait > 0) this.wait -= dt; else if (this.douse > 0) this.douse -= dt; else { this.burn(this.rate * dt); this.minLead = Math.min(this.minLead, this.lead); if (this.lead < 1.2) { this.state = 'lost'; this.ev('lost', me); } }
    }
  }

  // ---------------------------------------------------------------- bots
  // o.every: steps between decisions, o.noise: how shaky the aim is, o.blind: chance of not noticing a crossing, o.rand
  function think(run, o) {
    o = o || {}; run.tick = (run.tick || 0) + 1; if (run.tick % (o.every || 4) !== 1) return;
    const { L, me, pts } = run, goal = run.left ? run.rockets.reduce((b, q) => (!q.wired && (!b || dist(q, me) < dist(b, me)) ? q : b), null) : L.plunger, gd = dist(goal, me), far = Math.min(70, gd), near = [];
    if (!(o.blind && o.rand() < o.blind)) for (let j = Math.max(1, Math.floor(run.flame)); j < pts.length - 4; j++) if (Math.abs(pts[j].x - me.x) < far + 11 && Math.abs(pts[j].y - me.y) < far + 11) near.push(j);
    let best = -1e9, pick = run.want;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU, dx = Math.cos(a), dy = Math.sin(a), e = { x: me.x + dx * far, y: me.y + dy * far };
      let s = -dist(e, goal) + (dx * me.dx + dy * me.dy) * 14;
      if (e.x < 20 || e.y < 20 || e.x > L.w - 20 || e.y > L.h - 20) s -= 90;
      for (const list of [L.rocks, run.weeds]) for (const q of list) { const v = clamp((q.x - me.x) * dx + (q.y - me.y) * dy, 0, far); if (Math.hypot(me.x + dx * v - q.x, me.y + dy * v - q.y) < q.r + 15) s -= 150; }
      for (const q of L.mud) if (dist(q, e) < q.r) s -= 20;
      for (const q of L.pads) if (goal !== q) { const v = clamp((q.x - me.x) * dx + (q.y - me.y) * dy, 0, far); if (Math.hypot(me.x + dx * v - q.x, me.y + dy * v - q.y) < 26) s -= 50; }
      for (const j of near) if (cross(me, e, pts[j - 1], pts[j])) { s -= Math.min(160, (pts.length - j) * 2.2); break; }
      if (s > best) { best = s; pick = { x: dx, y: dy }; }
    }
    if (o.noise) { const a = Math.atan2(pick.y, pick.x) + (o.rand() - 0.5) * 2 * o.noise; pick = { x: Math.cos(a), y: Math.sin(a) }; }
    run.want = pick;
  }
  function trial(L, flame, bot) { const r = new Run(L, flame); while (r.state !== 'won' && r.state !== 'lost' && r.t < 90) { think(r, bot); r.step(); } return r; }

  // Makes level n. The test bot finds the fastest flame it can beat, and the level gets a bit less than that.
  // So every level can be won, and every level is about as tense as it should be, whatever its layout.
  const cache = new Map();
  function level(n) {
    if (cache.has(n)) return cache.get(n);
    for (let go = 0; ; go++) {
      const L = layout(n, go), wins = f => trial(L, f).state === 'won'; if ((!L.ok && go < 20) || !wins(0.5)) continue;
      let lo = 0.5, hi = 1.2; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (wins(m)) lo = m; else hi = m; }
      let f = Math.min(1.1, lo * (lerp(TUNE.ease[0], TUNE.ease[1], curve(n)) + (L.kind === 'show' ? 2 : L.kind ? 1 : 0) * TUNE.hardBonus)), i = 0;
      while (!wins(f) && i++ < 5) f *= 0.96;
      if (i > 5) continue;
      // No nasty spikes: a clumsy, slow-reacting bot must win at least 5 of 8 tries (4 on hard levels).
      const clumsy = () => { let w = 0; for (let q = 0; q < 8; q++) if (trial(L, f, { every: 16, noise: 0.45, blind: 0.25, rand: rng(n * 50 + q) }).state === 'won') w++; return w; };
      for (let q = 0; q < 6 && clumsy() < (L.kind ? 4 : 5); q++) f *= 0.96;
      if (!wins(f)) continue;
      L.flame = f; L.limit = lo; L.tries = go; if (cache.size > 30) cache.clear(); cache.set(n, L); return L;
    }
  }
  return { TUNE, GAP, SPEED, STEP, TAU, clamp, lerp, dist, rng, kind, level, Run, think, trial };
})();
if (typeof module !== 'undefined') module.exports = Core;
