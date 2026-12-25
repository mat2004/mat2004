/* Ice Shove: pull back, let go, and slide your penguin into the foxes to knock them all off the ice. */
(() => {
  const DT = 1 / 120, DRAG = 270, VMAX = 640, HOME = { x: 200, y: 0 };
  // The ice is a wobbly oval; `f` below 1 means "on the ice".
  const reach = (L, a) => 1 + L.a1 * Math.sin(2 * a + L.p1) + L.a2 * Math.sin(3 * a + L.p2);
  const onIce = (L, x, y) => { const u = (x - 200) / L.rx, v = (y - 270) / L.ry; return Math.hypot(u, v) < reach(L, Math.atan2(v, u)) && !L.holes.some(h => Math.hypot(h.x - x, h.y - y) < h.r - 4); };
  // One physics step. The game and the level checker use the same one, so a level that was solved once can be solved again.
  function tick(L, B, hit) {
    let moving = false;
    for (const b of B) {
      if (b.off) continue;
      const v = Math.hypot(b.vx, b.vy); if (v > 0) { const n = Math.max(0, v - DRAG * DT); b.vx *= n / v; b.vy *= n / v; b.x += b.vx * DT; b.y += b.vy * DT; if (n > 0) moving = true; }
      for (const p of L.posts) { const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, m = b.r + p.r; if (d < m) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = p.x + nx * m; b.y = p.y + ny * m; if (vn < 0) { b.vx -= 1.95 * vn * nx; b.vy -= 1.95 * vn * ny; hit && hit(b, -vn, p); } } }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.off || b.off) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, m = a.r + b.r; if (d >= m) continue;
      const nx = dx / d, ny = dy / d, s = (m - d) / (a.m + b.m), vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      a.x -= nx * s * b.m; a.y -= ny * s * b.m; b.x += nx * s * a.m; b.y += ny * s * a.m;
      if (vn > 0) { const k = 1.92 * vn / (a.m + b.m); a.vx -= k * b.m * nx; a.vy -= k * b.m * ny; b.vx += k * a.m * nx; b.vy += k * a.m * ny; hit && hit(b, vn); }
    }
    for (const b of B) if (!b.off && !onIce(L, b.x, b.y)) { b.off = true; hit && hit(b, 0); }
    return moving;
  }
  // Puts a fallen penguin back on a free bit of ice near the start.
  function home(L, B) { const p = B[0]; p.off = false; p.vx = p.vy = 0; for (let r = 0; r < 300; r += 12) for (let i = 0; i < 12; i++) { const x = 200 + Math.cos(i * 0.5236) * r, y = L.hy + Math.sin(i * 0.5236) * r; if (onIce(L, x, y + 14) && onIce(L, x, y - 14) && [...B.slice(1).filter(b => !b.off), ...L.posts].every(b => Math.hypot(b.x - x, b.y - y) > b.r + p.r + 4)) { p.x = x; p.y = y; return; } } }
  const push = (b, a, pow) => { b.vx = Math.cos(a) * VMAX * pow; b.vy = Math.sin(a) * VMAX * pow; };
  const left = B => B.filter(b => b.fox && !b.off).length;
  function settle(L, B) { for (let i = 0; i < 700 && tick(L, B); i++); if (B[0].off) home(L, B); }
  // Tries many shots and keeps the best, until every fox is off. Returns the list of shots.
  function solve(L, B0) {
    let B = B0.map(b => ({ ...b })); const shots = [];
    while (left(B) && shots.length < 9) {
      const tries = []; for (let i = 0; i < 24; i++) tries.push(i / 24 * U.TAU);
      for (const f of B) if (f.fox && !f.off) { const a = Math.atan2(f.y - B[0].y, f.x - B[0].x); tries.push(a, a + 0.05, a - 0.05); }
      let best = null;
      for (const a of tries) for (const pow of [1, 0.65]) {
        const C = B.map(b => ({ ...b })); push(C[0], a, pow); settle(L, C);
        let s = -left(C) * 1000; for (const f of C) if (f.fox && !f.off) s += Math.hypot((f.x - 200) / L.rx, (f.y - 270) / L.ry) * 100;
        if (!best || s > best.s) best = { s, a, pow, C };
      }
      shots.push([best.a, best.pow]); B = best.C;
    }
    return left(B) ? null : shots;
  }
  function build(level) {
    for (let go = 0; ; go++) {
      const R = U.rng(level * 101 + go * 7 + 1), hard = U.hard(level, 14);
      const L = { a1: R.f(0, 0.1), p1: R.f(0, 7), a2: R.f(0, 0.08), p2: R.f(0, 7), rx: 165, ry: 225, holes: [], posts: [], hy: 420 }, all = [{ x: 200, y: L.hy, r: 40 }];
      const spot = (r, gap) => { for (let i = 0; i < 200; i++) { const x = R.f(60, 340), y = R.f(70, 440); if ([[0, 1], [0, -1], [1, 0], [-1, 0]].every(d => onIce(L, x + d[0] * (r + 14), y + d[1] * (r + 14))) && all.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + gap)) { const o = { x, y, r }; all.push(o); return o; } } return null; };
      const some = (n, r, gap) => Array.from({ length: n }, () => spot(r, gap)).filter(Boolean);
      if (level >= 5) L.posts = some(R.i(1, 1 + Math.round(3 * hard)), 17, 14);
      if (level >= 9) L.holes = some(R.i(1, 1 + Math.round(1.5 * hard)), 27, 16);
      const big = level < 7 ? 0 : R.i(0, 1 + Math.round(2 * hard)), small = Math.min(7, 2 + Math.floor(level / 4)) - Math.min(2, big);
      const B = [{ x: 200, y: L.hy, r: 18, m: 1.15, vx: 0, vy: 0 }, ...some(big, 25, 8).map(o => ({ ...o, m: 2.2, vx: 0, vy: 0, fox: 1, big: 1 })), ...some(small, 17, 8).map(o => ({ ...o, m: 1, vx: 0, vy: 0, fox: 1 }))];
      const shots = solve(L, B); if (shots) return { L, B, shots };
    }
  }
  Shell.add({
    id: 'ice', name: 'Ice Shove', bg: '#0e8fa8', fg: '#fff',
    text: 'Foxes have taken over your iceberg. Pull back like a slingshot, let go, and send your penguin sliding into them until every fox is in the sea.',
    points: [
      ['The catch', 'You have a few shoves per level, and the next one starts from wherever your penguin stops. Good shots set up the next shot.'],
      ['Later levels', 'More foxes, heavy walruses that barely move, bouncy snow posts and holes in the ice.'],
      ['Ads', 'A short ad between levels. Watch one for 2 extra shoves when you run out.'],
    ],
    tips: { 1: 'Pull back and let go to shove', 5: 'Snow posts are bouncy', 7: 'Walruses are heavy. Hit them hard.', 9: 'Holes work just as well as the edge' },
    make(level, api) {
      const { L, B, shots } = build(level), bits = new Bits(), pen = B[0], total = shots.length + (level < 6 ? 3 : level < 20 ? 2 : 1), fish = Array.from({ length: 7 }, (_, i) => [i * 67 % 400, i * 131 % 560, 0.6 + i % 3 * 0.3]);
      let shotsLeft = total, moving = false, aim = null, from = null, t = 0, z = 1, ox = 0, oy = 0, next = 0, idle = 0, shake = 0, dead = false;
      B.forEach(b => { b.look = Math.PI / 2; b.sq = 0; });
      const outline = (g, grow, dy) => { g.beginPath(); for (let i = 0; i < 72; i++) { const a = i / 72 * U.TAU, r = reach(L, a); g.lineTo(200 + Math.cos(a) * (r * L.rx + grow), 270 + Math.sin(a) * (r * L.ry + grow) + dy); } g.closePath(); };
      const onHit = (b, v, p) => {
        if (b.off) { b.gone = 0; bits.burst(b.x, b.y, 26, 190, ['#fff', '#bff3ff', '#5fd3e6'], 6); api.sfx('splash'); return; }
        if (v > 40) { b.sq = Math.min(1, v / 400); if (p) p.sq = 1; api.sfx('hit'); shake = Math.min(7, v / 70); bits.burst(b.x, b.y, 6, v / 3, ['#fff']); }
      };
      function shoot(a, pow) { push(pen, a, pow); shotsLeft--; moving = true; api.sfx('whoosh'); }
      return {
        shots, get left() { return left(B); },
        down(x, y) { if (!moving) { from = { x, y }; aim = null; } },
        move(x, y) { if (!from || moving) return; const dx = from.x - x, dy = from.y - y, d = Math.hypot(dx, dy); aim = d < 14 ? null : { a: Math.atan2(dy, dx), p: U.clamp(d / 130, 0.15, 1) }; },
        up(cancel) { if (aim && !moving && !cancel && shotsLeft > 0) shoot(aim.a, aim.p); from = aim = null; },
        revive() { shotsLeft += 2; dead = false; moving = false; from = aim = null; },
        hud: () => ({ text: `${shotsLeft} shove${shotsLeft === 1 ? '' : 's'}, ${left(B)} to go`, fill: shotsLeft / total, color: shotsLeft < 2 ? '#ff5d5d' : '#3fd98a' }),
        bot() { if (moving || next >= shots.length) return; idle += 1 / 60; aim = { a: shots[next][0], p: shots[next][1] * Math.min(1, idle * 1.6) }; if (idle > 0.9) { shoot(...shots[next++]); aim = null; idle = 0; } },
        step(dt) {
          t += dt; bits.step(dt); shake *= 0.88;
          for (const b of B) { b.sq *= 0.9; if (b.off) b.gone = (b.gone || 0) + dt; else if (Math.hypot(b.vx, b.vy) > 30) b.look = Math.atan2(b.vy, b.vx); }
          for (const p of L.posts) p.sq = (p.sq || 0) * 0.9;
          if (!moving) return;
          let m = false; for (let i = 0; i < 2 && (i === 0 || m); i++) m = tick(L, B, onHit);
          if (!left(B)) { if (!m) moving = false; if (!dead) { dead = true; api.win(); } return; }
          if (!m) { moving = false; if (pen.off) { home(L, B); pen.gone = 0; } if (!shotsLeft && !dead) { dead = true; api.fail('Out of shoves', '2 more shoves'); } }
        },
        draw(g, W, H, small) {
          const top = small ? 0 : 84; z = Math.min(W / 400, (H - top) / 540); ox = (W - 400 * z) / 2; oy = top + (H - top - 540 * z) / 2;
          g.fillStyle = '#14a5bd'; g.fillRect(0, 0, W, H); g.strokeStyle = '#3fbfd2'; g.lineWidth = 5; g.lineCap = 'round';
          for (let i = 0; i < 16; i++) { const x = (i * 97 + t * 9) % (W + 60) - 30, y = i * 61 % H; g.beginPath(); g.arc(x, y, 14, 0.4, 2.7); g.stroke(); }
          for (const [x, y, s] of fish) { const fx = (x + t * 26 * s) % (W + 40) - 20, fy = y / 560 * H; U.oval(g, fx, fy, 10 * s, 5 * s, '#0d8ba3'); U.poly(g, [[fx - 8 * s, fy], [fx - 17 * s, fy - 6 * s], [fx - 17 * s, fy + 6 * s]], '#0d8ba3'); }
          g.save(); g.translate(ox + (Math.random() - 0.5) * shake, oy + (Math.random() - 0.5) * shake); g.scale(z, z);
          outline(g, 14 + Math.sin(t * 2) * 3, 20); g.fillStyle = '#7fe0ec'; g.fill(); outline(g, 0, 20); g.fillStyle = '#5aa9d6'; g.fill(); outline(g, 0, 10); g.fillStyle = '#8fcdec'; g.fill(); outline(g, 0, 0); g.fillStyle = '#eefaff'; g.fill(); outline(g, -16, 0); g.fillStyle = '#dcf3fd'; g.fill();
          g.strokeStyle = '#ffffff'; g.lineWidth = 6; for (const [x, y] of [[120, 200], [250, 330], [160, 380], [270, 160]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 34, y - 26); g.moveTo(x + 22, y + 4); g.lineTo(x + 40, y - 10); g.stroke(); }
          for (const h of L.holes) { U.circle(g, h.x, h.y, h.r + 3, '#fff'); U.circle(g, h.x, h.y, h.r, '#5aa9d6'); U.oval(g, h.x, h.y + 4, h.r - 1, h.r - 5, '#14a5bd'); U.oval(g, h.x - 6, h.y + 6, 8, 3, '#7fe0ec'); }
          for (const p of L.posts) { const s = 1 + (p.sq || 0) * 0.25; U.oval(g, p.x + 5, p.y + 9, p.r + 2, p.r - 2, '#a9d6ea'); U.circle(g, p.x, p.y, p.r * s, '#ff6fb8'); U.circle(g, p.x, p.y - 4, p.r * s * 0.86, '#fff'); U.circle(g, p.x, p.y - 5, p.r * s * 0.5, '#ffd0e6'); }
          if (aim) {
            let x = pen.x, y = pen.y; const dx = Math.cos(aim.a), dy = Math.sin(aim.a), far = Math.min(230, aim.p * 230);
            for (let d = 28; d < far; d += 15) { x = pen.x + dx * d; y = pen.y + dy * d; U.circle(g, x, y, 5.5 - d / 70, aim.p > 0.8 ? '#ff5d5d' : '#1b1635'); if (B.some(b => b.fox && !b.off && Math.hypot(b.x - x, b.y - y) < b.r + 16)) { g.beginPath(); g.arc(x, y, 18, 0, 7); g.strokeStyle = '#1b163570'; g.lineWidth = 3; g.stroke(); break; } }
          }
          for (const b of [...B].sort((p, q) => p.y - q.y)) {
            const k = b.off ? Math.max(0, 1 - b.gone * 2.2) : 1; if (!k) continue;
            const lx = Math.cos(b.look), ly = Math.sin(b.look), r = b.r;
            g.save(); g.translate(b.x, b.y); g.scale(k * (1 + b.sq * 0.2), k * (1 - b.sq * 0.2)); if (b.off) g.rotate(b.gone * 6);
            U.oval(g, 4, r * 0.65, r, r * 0.6, '#a9d6ea');
            if (b.big) { U.circle(g, 0, 0, r, '#8a5a44'); U.circle(g, 0, -4, r * 0.86, '#a87358'); U.oval(g, -7, 7, 9, 7, '#d6a88c'); U.oval(g, 7, 7, 9, 7, '#d6a88c'); U.rect(g, -8, 11, 5, 13, 2, '#fff'); U.rect(g, 3, 11, 5, 13, 2, '#fff'); U.oval(g, 0, 2, 5, 3.5, '#1b1635'); U.eyes(g, 0, -7, 8, 4.5, lx, ly); } else if (b.fox) { for (const s of [-1, 1]) { U.poly(g, [[s * 15, -5], [s * 14, -24], [s * 3, -13]], '#d95f1e'); U.poly(g, [[s * 12, -9], [s * 12, -19], [s * 6, -12]], '#3b2233'); } U.circle(g, 0, 0, r, '#d95f1e'); U.circle(g, 0, -2, r * 0.9, '#ff8536'); U.oval(g, -6, 7, 8, 6, '#fff3e2'); U.oval(g, 6, 7, 8, 6, '#fff3e2'); U.oval(g, 0, 5, 3.5, 2.6, '#1b1635'); U.eyes(g, 0, -4, 6, 4, lx, ly); } else { U.oval(g, -r, 4, 5, 10, '#161c3d', 0.4); U.oval(g, r, 4, 5, 10, '#161c3d', -0.4); U.circle(g, 0, 0, r, '#26305e'); U.oval(g, 0, 4, r * 0.72, r * 0.76, '#fff'); U.poly(g, [[-5, 2], [5, 2], [0, 10]], '#ffb52e'); U.eyes(g, 0, -4, 6, 4.5, lx, ly); U.rect(g, -r * 0.86, -r - 1, r * 1.72, 8, 4, '#ff5d5d'); U.circle(g, 0, -r - 3, 5, '#fff'); }
            g.restore();
          }
          if (!moving && !aim && !dead) { g.beginPath(); g.arc(pen.x, pen.y, 27 + Math.sin(t * 5) * 3, 0, 7); g.strokeStyle = '#ff5d5d'; g.lineWidth = 4; g.stroke(); }
          bits.draw(g); g.restore();
        },
      };
    },
  });
})();
