/* Short Fuse: you unroll a fuse behind you, and it is already burning. Wire up every rocket, then hit the plunger. */
Shell.add({
  id: 'fuse', name: 'Short Fuse', bg: '#4a2163', fg: '#fff',
  text: 'You run the fireworks show, and the fuse you are unrolling is already burning behind you. Touch every rocket to wire it up, then reach the plunger before the flame reaches you.',
  points: [
    ['The catch', 'Cross your own fuse and the flame jumps the gap, so you have to plan a route while running.'],
    ['Later levels', 'More rockets, bigger fields, a faster flame, mud that slows you and buckets that douse the flame.'],
    ['Ads', 'A short ad between levels. Watch one to push the flame back when it catches you.'],
  ],
  tips: { 1: 'Drag to run. Touch every rocket, then the plunger.', 2: "Don't cross your own fuse. The flame will jump.", 4: 'Water buckets stop the flame for a moment', 6: 'Mud slows you down' },
  make(level, api) {
    const R = U.rng(level * 13 + 5), hard = U.hard(level, 10), GAP = 10, SPEED = 200, bits = new Bits();
    const AW = 460 + 460 * hard, AH = 620 + 620 * hard;
    const flameSpeed = SPEED * (0.6 + 0.35 * hard) / GAP; // fuse points burnt per second
    const me = { x: AW / 2, y: AH - 60, dx: 0, dy: -1 }, plunger = { x: R.f(80, AW - 80), y: 70, r: 26 };
    const taken = [{ x: me.x, y: me.y, r: 60 }, plunger];
    // Finds a free spot, keeping a gap you can run through around everything
    const spot = (r, gap) => { for (let i = 0; i < 300; i++) { const o = { x: R.f(r + 40, AW - r - 40), y: R.f(r + 40, AH - r - 40), r }; if (taken.every(t => U.dist(t, o) > t.r + r + gap)) { taken.push(o); return o; } } return null; };
    const many = (n, r, gap) => Array.from({ length: n }, () => spot(typeof r === 'function' ? r() : r, gap)).filter(Boolean);
    const rockets = many(Math.min(14, 3 + Math.floor(level / 2)), 14, 62);
    rockets.forEach((o, i) => { o.c = U.COLORS[i % 7]; });
    const rocks = many(Math.min(12, 1 + Math.floor(level / 2)), () => R.f(20, 36), 44);
    const buckets = level < 4 ? [] : many(1 + Math.floor(hard * 2.5), 13, 40);
    const mud = level < 6 ? [] : many(1 + Math.floor(hard * 4), () => R.f(34, 50), 20);
    const tufts = Array.from({ length: 40 }, () => [R.f(0, AW), R.f(0, AH), R.f(0.6, 1.2)]);

    const pts = [{ x: me.x, y: me.y }], jumps = new Map(), shows = [];
    let flame = 0, wait = 2, douse = 0, t = 0, stick = null, want = { x: 0, y: 0 }, state = 'run', shake = 0, warned = false, walk = 0;
    const left = () => rockets.filter(o => !o.wired).length;
    const lead = () => pts.length - 1 - flame;
    // Do segments ab and cd cross?
    const cross = (a, b, c, d) => { const s = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
    function lay() {
      let end = pts[pts.length - 1];
      while (U.dist(end, me) >= GAP) {
        const d = U.dist(end, me), p = { x: end.x + (me.x - end.x) * GAP / d, y: end.y + (me.y - end.y) * GAP / d };
        for (let i = Math.max(1, Math.floor(flame)); i < pts.length - 3; i++) if (cross(end, p, pts[i - 1], pts[i])) {
          jumps.set(i, pts.length); if (!warned) { warned = true; api.tip('You crossed your fuse! The flame will jump there.'); } break;
        }
        pts.push(p); end = p;
      }
    }
    function launch(o) { o.gone = true; shows.push({ x: o.x, y: o.y, c: o.c, t: 0 }); api.sfx('whoosh'); }
    function burn(n) {
      const before = Math.floor(flame); flame = Math.min(pts.length - 1, flame + n);
      for (let i = before + 1; i <= flame; i++) if (jumps.has(i)) { const k = jumps.get(i); jumps.delete(i); if (k > flame) { flame = k; const q = pts[k]; if (q) bits.burst(q.x, q.y, 14, 150, ['#ffd23a', '#ff9f2e']); } }
      for (const o of rockets) if (o.wired && !o.gone && o.at <= flame) launch(o);
    }
    return {
      rockets, plunger, me, get state() { return state; },
      down(x, y) { stick = { x, y }; }, keys(x, y) { const d = Math.hypot(x, y) || 1; want = { x: x / d, y: y / d }; },
      move(x, y) { if (!stick) return; const dx = x - stick.x, dy = y - stick.y, d = Math.hypot(dx, dy); if (d > 6) want = { x: dx / d, y: dy / d }; if (d > 46) { stick.x = x - dx / d * 46; stick.y = y - dy / d * 46; } },
      up() { stick = null; want = { x: 0, y: 0 }; },
      revive() { state = 'run'; flame = Math.max(0, flame - 45); jumps.clear(); wait = 1.5; stick = null; want = { x: 0, y: 0 }; },
      step(dt) {
        t += dt; bits.step(dt); shake *= 0.9;
        for (const s of shows) { s.t += dt; if (!s.done && s.t > 0.75) { s.done = true; bits.burst(s.x, s.y - 190, 34, 260, [s.c, '#fff', '#ffe88f'], 5); api.sfx('boom'); shake = 5; } }
        if (state === 'won') { burn(Math.max(60, pts.length / 1.6) * dt); if (flame >= pts.length - 1 && !shows.finale) { shows.finale = 1; bits.burst(plunger.x, plunger.y, 60, 420, U.COLORS, 7); shake = 10; api.win(); } return; }
        if (state !== 'run') return;
        const slow = mud.some(m => U.dist(m, me) < m.r) ? 0.55 : 1;
        if (want.x || want.y) {
          me.dx = want.x; me.dy = want.y; walk += dt * 14;
          me.x = U.clamp(me.x + want.x * SPEED * slow * dt, 16, AW - 16); me.y = U.clamp(me.y + want.y * SPEED * slow * dt, 16, AH - 16);
          for (const o of rocks) { const d = U.dist(o, me), m = o.r + 13; if (d < m) { me.x = o.x + (me.x - o.x) / d * m; me.y = o.y + (me.y - o.y) / d * m; } }
          lay();
        }
        for (const o of rockets) if (!o.wired && U.dist(o, me) < 32) { o.wired = true; o.at = pts.length - 1; bits.burst(o.x, o.y, 14, 130, [o.c, '#fff']); api.sfx('get', rockets.length - left()); if (!left()) api.tip('All wired! Get to the plunger.'); }
        for (const o of buckets) if (!o.used && U.dist(o, me) < 30) { o.used = true; douse = 2.5; const q = pts[Math.floor(flame)]; bits.burst(q.x, q.y, 20, 120, ['#7fd8ff', '#fff']); api.sfx('splash'); }
        if (!left() && U.dist(plunger, me) < 40) { state = 'won'; api.sfx('hit'); return; }
        if (wait > 0) wait -= dt; else if (douse > 0) douse -= dt; else burn(flameSpeed * dt);
        if (wait <= 0 && lead() < 1.2) { state = 'lost'; bits.burst(me.x, me.y, 40, 260, ['#ff5d5d', '#ff9f2e', '#ffd23a', '#444'], 7); shake = 12; api.sfx('boom'); api.fail('Caught by the flame', 'Push the flame back'); }
      },
      hud() { const n = left(), l = lead(); return { text: n ? `${n} rocket${n > 1 ? 's' : ''} to wire` : 'To the plunger!', fill: l / 50, color: l < 14 ? '#ff5d5d' : l < 28 ? '#ffd23a' : '#3fd98a' }; },
      bot() {
        if (state !== 'run') return;
        const goal = left() ? rockets.filter(o => !o.wired).sort((a, b) => U.dist(a, me) - U.dist(b, me))[0] : plunger;
        let best = -1e9;
        for (let i = 0; i < 24; i++) {
          const a = i / 24 * U.TAU, d = { x: Math.cos(a), y: Math.sin(a) }, gd = U.dist(goal, me), far = Math.min(70, gd), e = { x: me.x + d.x * far, y: me.y + d.y * far };
          let s = -U.dist(e, goal) + (d.x * me.dx + d.y * me.dy) * 14;
          if (e.x < 20 || e.y < 20 || e.x > AW - 20 || e.y > AH - 20) s -= 90;
          for (const o of rocks) { const v = U.clamp((o.x - me.x) * d.x + (o.y - me.y) * d.y, 0, far); if (Math.hypot(me.x + d.x * v - o.x, me.y + d.y * v - o.y) < o.r + 15) s -= 150; }
          for (const o of mud) if (U.dist(o, e) < o.r) s -= 20;
          for (let j = Math.max(1, Math.floor(flame)); j < pts.length - 4; j++) if (cross(me, e, pts[j - 1], pts[j])) { s -= Math.min(160, (pts.length - j) * 2.2); break; }
          if (s > best) { best = s; want = d; }
        }
      },
      draw(g, W, H, small) {
        const z = small ? 0.8 : 0.95, vw = W / z, vh = H / z, top = small ? 0 : 70;
        const cx = AW <= vw ? AW / 2 : U.clamp(me.x, vw / 2 - 30, AW - vw / 2 + 30), cy = AH + top <= vh ? AH / 2 - top / 2 : U.clamp(me.y - 20, vh / 2 - 30 - top, AH - vh / 2 + 40);
        g.fillStyle = '#25304f'; g.fillRect(0, 0, W, H); g.save(); g.scale(z, z);
        g.translate(vw / 2 - cx + (Math.random() - 0.5) * shake, vh / 2 - cy + (Math.random() - 0.5) * shake);
        U.rect(g, -14, -14, AW + 28, AH + 40, 34, '#1a2340'); U.rect(g, -14, -14, AW + 28, AH + 28, 34, '#6b4a7a'); U.rect(g, 0, 0, AW, AH, 24, '#2f6b62');
        g.save(); g.beginPath(); g.roundRect(0, 0, AW, AH, 24); g.clip(); g.fillStyle = '#34766b'; for (let y = 0; y < AH; y += 120) g.fillRect(0, y, AW, 60); g.restore();
        g.strokeStyle = '#4b9a82'; g.lineWidth = 3; g.lineCap = 'round'; for (const [x, y, s] of tufts) { g.beginPath(); g.moveTo(x - 6 * s, y - 7 * s); g.lineTo(x, y); g.lineTo(x + 5 * s, y - 8 * s); g.stroke(); }
        for (const o of mud) { U.oval(g, o.x, o.y, o.r + 4, o.r, '#5a4038'); U.oval(g, o.x - 5, o.y - 5, o.r * 0.7, o.r * 0.55, '#6d4f44'); }
        // the fuse: burnt part, then live part
        const line = (a, b, c, w) => { if (b <= a) return; g.beginPath(); for (let i = a; i <= b; i++) g.lineTo(pts[i].x, pts[i].y); g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); };
        const f = Math.floor(flame), n = pts.length - 1; line(0, f, '#1c3f3c', 5); line(f, n, '#1d4a45', 10); line(f, n, '#f4d9a4', 6);
        g.setLineDash([3, 8]); line(f, n, '#d8574b', 6); g.setLineDash([]);
        for (const [i, k] of jumps) if (i > f && pts[k]) { const s = 13 + Math.sin(t * 9) * 3; g.beginPath(); g.arc(pts[k].x, pts[k].y, s, 0, 7); g.strokeStyle = '#ff5d5d'; g.lineWidth = 4; g.stroke(); }
        for (const o of rocks) { U.oval(g, o.x + 6, o.y + 9, o.r, o.r * 0.9, '#1e4f49'); U.circle(g, o.x, o.y, o.r, '#7d86a8'); U.oval(g, o.x - o.r * 0.2, o.y - o.r * 0.25, o.r * 0.66, o.r * 0.55, '#a3abc8'); }
        for (const o of buckets) if (!o.used) { U.oval(g, o.x + 4, o.y + 13, 15, 7, '#1e4f49'); U.poly(g, [[o.x - 15, o.y - 10], [o.x + 15, o.y - 10], [o.x + 10, o.y + 14], [o.x - 10, o.y + 14]], '#4f8fe0'); U.oval(g, o.x, o.y - 10, 15, 6, '#bfeaff'); }
        const ready = !left();
        U.oval(g, plunger.x + 6, plunger.y + 20, 32, 14, '#1e4f49'); U.rect(g, plunger.x - 26, plunger.y - 12, 52, 34, 7, ready ? '#e2574c' : '#8a6070'); U.rect(g, plunger.x - 26, plunger.y - 12, 52, 11, 7, ready ? '#ff8a78' : '#a37c8b');
        const push = state === 'won' ? 14 : 0; U.rect(g, plunger.x - 3, plunger.y - 34 + push, 6, 24, 2, '#e8e2f2'); U.rect(g, plunger.x - 17, plunger.y - 40 + push, 34, 10, 5, ready ? '#ffd23a' : '#c9b9c4');
        if (ready && state === 'run') { g.beginPath(); g.arc(plunger.x, plunger.y, 42 + Math.sin(t * 6) * 5, 0, 7); g.strokeStyle = '#ffd23a'; g.lineWidth = 4; g.stroke(); }
        const rocket = (x, y, c, s) => { U.poly(g, [[x - 9 * s, y + 4 * s], [x - 16 * s, y + 18 * s], [x + 16 * s, y + 18 * s], [x + 9 * s, y + 4 * s]], '#fff4dc'); U.rect(g, x - 9 * s, y - 14 * s, 18 * s, 30 * s, 4 * s, c); g.fillStyle = '#ffffff70'; g.fillRect(x - 6 * s, y - 12 * s, 4 * s, 26 * s); U.poly(g, [[x - 12 * s, y - 13 * s], [x, y - 32 * s], [x + 12 * s, y - 13 * s]], '#fff4dc'); };
        for (const o of rockets) if (!o.gone) { U.oval(g, o.x + 5, o.y + 18, 17, 7, '#1e4f49'); rocket(o.x, o.y, o.c, o.wired ? 1 : 1 + Math.sin(t * 5 + o.x) * 0.07); if (o.wired) { U.circle(g, o.x + 13, o.y - 16, 9, '#3fd98a'); g.beginPath(); g.moveTo(o.x + 9, o.y - 16); g.lineTo(o.x + 12, o.y - 13); g.lineTo(o.x + 17, o.y - 20); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); } }
        if (state !== 'lost') { // the runner, with a fuse reel on the back
          const b = want.x || want.y ? Math.sin(walk) * 2.5 : 0, x = me.x, y = me.y + b * 0.4;
          U.oval(g, x + 4, me.y + 11, 16, 9, '#1e4f49'); U.circle(g, x - me.dx * 11, y - me.dy * 11, 9, '#d8574b'); U.circle(g, x - me.dx * 11, y - me.dy * 11, 5, '#f4d9a4');
          U.circle(g, x, y, 15, '#ff9f2e'); U.circle(g, x + me.dx * 2, y + me.dy * 2 - 1, 12, '#ffe0b8'); U.oval(g, x, y - 10, 14, 7, '#ffd23a'); U.oval(g, x, y - 13, 9, 6, '#ffe88f');
          U.eyes(g, x + me.dx * 4, y + me.dy * 4, 5, 3.6, me.dx, me.dy);
        }
        if (state !== 'lost' && (state === 'run' || flame < n)) { const p = pts[f]; for (let i = 0; i < 3; i++) U.circle(g, p.x + Math.sin(t * 23 + i * 2) * 3, p.y - i * 5 + Math.cos(t * 19 + i) * 2, (douse > 0 ? 5 : 12) - i * 3, douse > 0 ? '#9fb3c8' : ['#ff5d5d', '#ff9f2e', '#ffe88f'][i]); }
        for (const s of shows) if (s.t < 0.75) { const y = s.y - 250 * s.t * s.t * 1.35; for (let i = 1; i < 4; i++) U.circle(g, s.x, y + 18 + i * 10, 8 - i * 2, i < 2 ? '#ffe88f' : '#ff9f2e'); rocket(s.x, y, s.c, 1); }
        bits.draw(g); g.restore();
        // arrows on the screen edge to rockets you can't see
        if (state === 'run') for (const o of left() ? rockets.filter(q => !q.wired) : [plunger]) {
          const x = (o.x - cx) * z + W / 2, y = (o.y - cy) * z + H / 2, y0 = small ? 0 : 84;
          if (x > 0 && y > y0 && x < W && y < H) continue;
          const px = U.clamp(x, 20, W - 20), py = U.clamp(y, y0 + 20, H - 20), a = Math.atan2(y - py, x - px); g.save(); g.translate(px, py); g.rotate(a); U.poly(g, [[14, 0], [-9, -12], [-9, 12]], '#1b1635'); U.poly(g, [[9, 0], [-6, -8], [-6, 8]], o.c || '#ffd23a'); g.restore();
        }
        if (stick) { U.circle(g, stick.x, stick.y, 46, '#ffffff1c'); U.circle(g, stick.x + want.x * 30, stick.y + want.y * 30, 20, '#ffffff60'); }
      },
    };
  },
});
