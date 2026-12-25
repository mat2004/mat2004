/* Snow Boulder: roll downhill, flatten what is smaller than you, dodge what is bigger, burst through the wall. */
Shell.add({
  id: 'snow', name: 'Snow Boulder', bg: '#ff7f73', fg: '#1b1635',
  text: 'You are a snowball rolling down a mountain. Slide your thumb to steer. Roll over anything with a smaller number to grow, dodge anything bigger, and be heavy enough to burst through the wall at the end.',
  points: [
    ['The catch', 'Every row is a snap choice. The biggest thing you can still flatten gives you the most, and one wrong pick cuts you in half.'],
    ['Later levels', 'Longer slopes, faster rolling, closer numbers and obstacles that slide across your path.'],
    ['Ads', 'A short ad between levels. Watch one to carry on when you break or bounce off the wall.'],
  ],
  tips: { 1: 'Slide to steer. Roll over smaller numbers.', 2: 'Bigger numbers cut you in half', 8: 'Some things move now' },
  make(level, api) {
    const R = U.rng(level * 29 + 11), hard = U.hard(level, 12), ROW = 215, rows = Math.round(11 + 15 * hard), speed = 260 + 140 * hard, bits = new Bits();
    // The generator rolls a perfect run as it goes, so each row has something the perfect snowball can flatten.
    let ideal = 6; const items = [];
    for (let i = 0; i < rows; i++) {
      const lanes = R.shuffle([75, 200, 325]), good = Math.max(1, Math.round(ideal * R.f(0.16, 0.34))), y = (i + 2.4) * ROW;
      // Sliding rocks sweep the other two lanes and never enter the safe one (lanes[0]).
      const add = (v, x, bad) => items.push({ x, y, v, r: 24, bad, move: bad && level >= 8 && lanes[0] !== 200 && R() < 0.15 + 0.3 * hard ? R.f(0.8, 1.6) : 0, x0: lanes[0] === 75 ? 275 : 125, ph: R.f(0, 6), kind: R.i(0, 2) });
      add(good, lanes[0]); if (R() < 0.45 + 0.45 * hard) add(Math.round(ideal * R.f(1.25, 1.9 - 0.4 * hard)) + 1, lanes[1], true);
      if (R() < 0.6) { if (R() < 0.5) add(Math.max(1, Math.round(good * R.f(0.2, 0.7))), lanes[2]); else if (i > 1) add(Math.round(ideal * R.f(1.4, 2.4)) + 1, lanes[2], true); }
      ideal += good;
    }
    const wall = Math.round(ideal * (0.5 + 0.3 * hard)), end = (rows + 3.4) * ROW, trees = Array.from({ length: 60 }, (_, i) => [i % 2 ? R.f(-14, 14) : R.f(386, 414), i / 60 * (end + 600), R.f(0.8, 1.3)]);
    let x = 200, y = 0, size = 6, want = 200, show = 6, state = 'roll', t = 0, shake = 0, grab = null, kx = 0, spin = 0, pops = [], vis = 1;
    const rad = () => 15 + 27 * Math.sqrt(Math.min(1.2, show / wall));
    const pop = (s, c, px, py) => pops.push({ s, c, x: px, y: py, t: 0 });
    return {
      wall, get size() { return size; },
      down(px) { grab = { px, x }; }, move(px) { if (grab) want = U.clamp(grab.x + (px - grab.px) * 1.35, 30, 370); }, up() { grab = null; }, keys(dx) { kx = dx; },
      revive() { state = 'roll'; vis = 1; if (y > end - 120) { size = Math.max(size, wall); y = end - 160; } else { size = Math.max(size * 2, 8); y += 40; } want = x; grab = null; },
      hud: () => ({ text: `${size} of ${wall} for the wall`, fill: size / wall, color: size >= wall ? '#3fd98a' : '#ffd23a' }),
      bot() { const row = items.filter(o => o.y > y - 14).slice(0, 3), n = row.filter(o => o.y === row[0].y); if (n.some(o => o.hit)) return; const ok = n.filter(o => o.v <= size).sort((a, b) => b.v - a.v)[0]; if (ok) want = ok.x; else if (n.length) want = [75, 200, 325].sort((a, b) => Math.min(...n.map(o => Math.abs(o.x - b))) - Math.min(...n.map(o => Math.abs(o.x - a))))[0]; },
      step(dt) {
        t += dt; bits.step(dt); shake *= 0.88; show += (size - show) * 0.12; pops.forEach(p => { p.t += dt; }); pops = pops.filter(p => p.t < 0.8);
        for (const o of items) if (o.move) o.x = o.x0 + Math.sin(t * o.move + o.ph) * 80;
        if (state === 'through') { y += speed * 1.4 * dt; spin += dt * 8; return; }
        if (state !== 'roll') return;
        if (kx) want = U.clamp(x + kx * 60, 30, 370);
        x += U.clamp((want - x) * 14, -950, 950) * dt; y += speed * dt; spin += speed * dt / rad();
        for (const o of items) if (!o.hit && o.y > y - 12 && o.y < y + 70 && Math.hypot(o.x - x, o.y - y) < o.r + rad() * 0.75) {
          o.hit = true;
          if (o.v <= size) { size += o.v; pop('+' + o.v, '#1f9c5f', o.x, o.y); bits.burst(o.x, o.y, 14, 220, ['#fff', '#ffd23a', '#3fb58a']); api.sfx('get', Math.min(14, size / wall * 14)); } else {
            shake = 10; bits.burst(x, y, 24, 260, ['#fff', '#cfe6ff'], 7); api.sfx('boom'); size = Math.floor(size / 2); pop('Half!', '#c3394a', x, y);
            if (size < 3) { size = Math.max(1, size); state = 'dead'; vis = 0; api.fail('Snowball smashed', 'Roll on, twice the size'); return; }
          }
        }
        if (y > end - 20 - rad()) {
          shake = 14; api.sfx('boom'); bits.burst(x, end, 60, 420, ['#b5654a', '#d98a66', '#fff'], 9);
          if (size >= wall) { state = 'through'; api.win(); } else { state = 'dead'; vis = 0; bits.burst(x, y, 40, 300, ['#fff', '#cfe6ff'], 9); api.fail('Too light for the wall', 'Be heavy enough'); }
        }
      },
      draw(g, W, H, small) {
        const at = H * (small ? 0.76 : 0.72), sy = q => at - (q - y); // the ball stays here; higher on screen = further down the slope
        g.fillStyle = '#fff1ec'; g.fillRect(0, 0, W, H);
        g.save(); g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        for (let i = Math.floor((y - H) / 120); i < (y + H) / 120 + 1; i++) { g.beginPath(); g.moveTo(0, sy(i * 120)); g.quadraticCurveTo(200, sy(i * 120) - 34, 400, sy(i * 120)); g.lineTo(400, sy(i * 120) + 22); g.quadraticCurveTo(200, sy(i * 120) - 12, 0, sy(i * 120) + 22); g.fillStyle = '#ffe3db'; g.fill(); }
        if (vis || state === 'dead') { const w = rad() * 0.8; g.fillStyle = '#f8cfc6'; g.fillRect(x - w, at, w * 2, H - at); }
        const tree = (a, b, s) => { U.oval(g, a + 5 * s, b + 14 * s, 18 * s, 7 * s, '#f3c3b9'); U.rect(g, a - 4 * s, b + 4 * s, 8 * s, 12 * s, 2, '#8a5a44'); for (let i = 0; i < 3; i++) U.poly(g, [[a - (22 - i * 5) * s, b + (8 - i * 13) * s], [a, b - (18 + i * 12) * s], [a + (22 - i * 5) * s, b + (8 - i * 13) * s]], ['#237a6a', '#2f9680', '#48b197'][i]); U.poly(g, [[a - 7 * s, b - 32 * s], [a, b - 42 * s], [a + 7 * s, b - 32 * s]], '#fff'); };
        // the wall
        const wy = sy(end), open = state === 'through';
        if (wy > -80 && wy < H + 60) { for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) if (!open || Math.abs(i * 40 + 20 - x) > rad() + 16) U.rect(g, i * 40 + (j % 2 ? -20 : 0) + 1, wy - 60 + j * 20, 38, 18, 4, (i + j) % 3 ? '#c06a50' : '#d98a66'); if (!open) { U.rect(g, 140, wy - 58, 120, 52, 14, '#1b1635'); U.text(g, wall, 200, wy - 31, 34, size >= wall ? '#3fd98a' : '#fff'); } }
        for (const o of items) {
          const q = sy(o.y); if (o.hit || q < -60 || q > H + 60) continue;
          const s = 0.85 + Math.min(0.5, o.v / wall * 0.9), ok = o.v <= size;
          if (o.bad) { U.oval(g, o.x + 6, q + 12, 27 * s, 13 * s, '#f3c3b9'); U.poly(g, [[-26, 12], [-20, -14], [-4, -26], [16, -19], [27, 4], [18, 16]].map(p => [o.x + p[0] * s, q + p[1] * s]), '#6c6390'); U.poly(g, [[-20, -14], [-4, -26], [16, -19], [4, -6], [-12, -4]].map(p => [o.x + p[0] * s, q + p[1] * s]), '#9a90bd'); } else if (o.kind === 0) tree(o.x, q, s); else if (o.kind === 1) { U.oval(g, o.x + 5, q + 13, 20 * s, 8 * s, '#f3c3b9'); U.circle(g, o.x, q + 2, 17 * s, '#dbe9ff'); U.circle(g, o.x - 1, q, 15.5 * s, '#fff'); U.circle(g, o.x, q - 20 * s, 11 * s, '#fff'); U.rect(g, o.x - 11 * s, q - 13 * s, 22 * s, 6 * s, 3, '#36c2ff'); U.eyes(g, o.x, q - 22 * s, 4 * s, 2.6 * s, 0, 1); U.poly(g, [[o.x - 2, q - 19 * s], [o.x + 11 * s, q - 17 * s], [o.x - 2, q - 15 * s]], '#ff9f2e'); } else { U.oval(g, o.x + 6, q + 16, 24 * s, 8 * s, '#f3c3b9'); U.rect(g, o.x - 18 * s, q - 8 * s, 36 * s, 24 * s, 3, '#d4914f'); U.rect(g, o.x - 5 * s, q + 2 * s, 10 * s, 14 * s, 2, '#8f5a2a'); U.poly(g, [[o.x - 25 * s, q - 5 * s], [o.x, q - 28 * s], [o.x + 25 * s, q - 5 * s]], '#fff'); U.poly(g, [[o.x - 25 * s, q - 5 * s], [o.x - 20 * s, q - 5 * s], [o.x, q - 23 * s], [o.x + 20 * s, q - 5 * s], [o.x + 25 * s, q - 5 * s], [o.x, q - 28 * s]], '#cfe0f5'); }
          U.text(g, o.v, o.x, q + 24 * s + 4, 21, ok ? '#c9ffe0' : '#ffd6d6', ok ? '#14683f' : '#a3243a');
        }
        for (const [a, b, s] of trees) { const q = sy(b); if (q > -60 && q < H + 60) tree(a, q, s); }
        if (vis) {
          const r = rad(); U.oval(g, x + r * 0.25, at + r * 0.55, r, r * 0.6, '#eab4a8'); U.circle(g, x, at, r, '#bcd6f7'); U.circle(g, x - r * 0.07, at - r * 0.09, r * 0.91, '#fff');
          g.save(); g.beginPath(); g.arc(x, at, r, 0, 7); g.clip(); for (let i = 0; i < 6; i++) { const a = spin + i * 1.05, d = Math.cos(a); if (Math.sin(a) > 0) U.oval(g, x + Math.sin(i * 9) * r * 0.65, at + d * r, r * 0.16, r * 0.1, i % 2 ? '#cfe2fb' : '#48b197'); } g.restore();
          U.text(g, size, x, at, r * 0.85, '#1b1635', '#fff');
        }
        for (const p of pops) U.text(g, p.s, p.x, sy(p.y) - 30 - p.t * 50, 28, '#fff', p.c);
        g.translate(0, at + y); g.save(); g.scale(1, -1); bits.draw(g); g.restore(); g.restore();
        if (state === 'roll' && y < 60 && !small) U.text(g, 'Slide to steer', 200, at + 70, 22, '#1b1635');
      },
    };
  },
});
