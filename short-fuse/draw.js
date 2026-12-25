/* Short Fuse drawing: everything you see on the canvas. */
'use strict';
const COLORS = ['#ff5d5d', '#ff9f2e', '#ffd23a', '#3fd98a', '#36c2ff', '#8f6bff', '#ff6fb8'];
const D = {
  circle(g, x, y, r, c) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fillStyle = c; g.fill(); },
  oval(g, x, y, a, b, c, rot) { g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot || 0, 0, 7); g.fillStyle = c; g.fill(); },
  rect(g, x, y, w, h, r, c) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); },
  poly(g, p, c) { g.beginPath(); for (const q of p) g.lineTo(q[0], q[1]); g.closePath(); g.fillStyle = c; g.fill(); },
  ringOf(g, x, y, r, c, w) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke(); },
  star(g, x, y, r, c) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.5 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = c; g.fill(); },

  // The runner, seen from above and a bit from the front. (dx, dy) = where it looks.
  runner(g, s, x, y, dx, dy, bob, fuse, dizzy) {
    D.circle(g, x - dx * 11, y - dy * 11, 9, fuse.dash === 'rainbow' ? '#8f6bff' : fuse.dash); D.circle(g, x - dx * 11, y - dy * 11, 5, fuse.line);
    y += bob;
    if (s.hat === 'bunny') for (const k of [-1, 1]) { D.oval(g, x + k * 6, y - 20, 4.5, 11, s.c, k * 0.2); D.oval(g, x + k * 6, y - 19, 2, 7, '#ffb3c7', k * 0.2); }
    if (s.hat === 'cat') for (const k of [-1, 1]) D.poly(g, [[x + k * 14, y - 4], [x + k * 13, y - 22], [x + k * 2, y - 12]], s.c);
    if (s.hat === 'frog') for (const k of [-1, 1]) D.circle(g, x + k * 8, y - 12, 6, s.c);
    if (s.hat === 'robot') { D.rect(g, x - 1.5, y - 25, 3, 12, 1, '#1b1635'); D.circle(g, x, y - 25, 4, s.c); }
    D.circle(g, x, y, 15, s.body); s.hat === 'robot' ? D.rect(g, x - 12 + dx * 2, y - 11 + dy * 2, 24, 21, 6, s.face) : D.circle(g, x + dx * 2, y + dy * 2 - 1, 12.5, s.face);
    if (s.hat === 'helmet') { D.oval(g, x, y - 10, 14, 7, s.c); D.oval(g, x, y - 13, 9, 6, '#ffe88f'); }
    if (s.hat === 'wizard') { D.oval(g, x, y - 9, 18, 6, s.body); D.poly(g, [[x - 11, y - 10], [x + 5, y - 35], [x + 11, y - 10]], s.c); D.star(g, x + 1, y - 17, 4, '#ffd23a'); }
    if (s.hat === 'crown') D.poly(g, [[x - 11, y - 8], [x - 13, y - 23], [x - 5, y - 16], [x, y - 26], [x + 5, y - 16], [x + 13, y - 23], [x + 11, y - 8]], s.c);
    const ex = x + dx * 4, ey = y + dy * 4;
    if (s.hat === 'ninja') { g.save(); g.beginPath(); g.arc(x, y, 14.5, 0, 7); g.clip(); D.rect(g, x - 16, y - 16, 32, 11, 0, s.body); D.rect(g, x - 16, y + 5, 32, 12, 0, s.body); D.rect(g, x - 16, y - 9, 32, 4, 0, s.c); g.restore(); }
    for (const k of [-1, 1]) {
      if (dizzy) { g.strokeStyle = '#1b1635'; g.lineWidth = 2; g.beginPath(); g.moveTo(ex + k * 5 - 3, ey - 3); g.lineTo(ex + k * 5 + 3, ey + 3); g.moveTo(ex + k * 5 + 3, ey - 3); g.lineTo(ex + k * 5 - 3, ey + 3); g.stroke(); } else { D.circle(g, ex + k * 5, ey, 3.7, '#fff'); D.circle(g, ex + k * 5 + dx * 1.5, ey + dy * 1.5, 2.1, '#1b1635'); }
    }
  },
  rocket(g, x, y, c, s, tilt) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(tilt || 0);
    D.poly(g, [[-9, 4], [-16, 18], [16, 18], [9, 4]], '#fff4dc'); D.rect(g, -9, -14, 18, 30, 4, c); D.rect(g, -6, -12, 4, 26, 2, '#ffffff70'); D.rect(g, -9, 3, 18, 5, 0, '#1b163530'); D.poly(g, [[-12, -13], [0, -32], [12, -13]], '#fff4dc'); D.poly(g, [[3, -13], [0, -32], [12, -13]], '#e3d3b4'); g.restore();
  },
  // Sparks of one firework: offsets with speed, by pattern
  pattern(id) {
    const out = [], add = (a, v, o) => out.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, ...o }), T = Math.PI * 2;
    if (id === 'ring') { for (let i = 0; i < 26; i++) add(i / 26 * T, 1); for (let i = 0; i < 14; i++) add(i / 14 * T, 0.5, { white: 1 }); } else if (id === 'willow') for (let i = 0; i < 44; i++) add(Math.random() * T, 0.25 + Math.random() * 0.7, { fall: 2.4, slow: 1.5 }); else if (id === 'spiral') for (let i = 0; i < 48; i++) add(i / 48 * T * 2 + (i % 2) * Math.PI, 0.15 + i / 48 * 0.9, { white: i % 4 === 0 }); else if (id === 'star') for (let i = 0; i < 40; i++) { const u = i / 40 * 10, k = Math.floor(u), f = u - k, p = q => { const a = -Math.PI / 2 + q * Math.PI / 5, r = q % 2 ? 0.45 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }, a = p(k), b = p(k + 1); out.push({ vx: a[0] + (b[0] - a[0]) * f, vy: a[1] + (b[1] - a[1]) * f }); } else if (id === 'heart') for (let i = 0; i < 40; i++) { const t = i / 40 * T; out.push({ vx: Math.pow(Math.sin(t), 3), vy: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 }); } else for (let i = 0; i < 46; i++) add(Math.random() * T, 0.35 + Math.random() * 0.65, { white: i % 5 === 0 });
    return out;
  },

  // The whole field with everything on it. v = { x, y, z } camera, s = { runner, fuse } chosen skins
  world(g, W, H, run, v, s, fx) {
    const { L, me, pts } = run, P = DATA.worlds[L.theme], t = run.clock, n = pts.length - 1, f = Math.floor(run.flame);
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.scale(v.z, v.z); g.translate(-v.x + (Math.random() - 0.5) * fx.shake, -v.y + (Math.random() - 0.5) * fx.shake);
    const vw = W / v.z / 2 + 60, vh = H / v.z / 2 + 60, seen = o => Math.abs(o.x - v.x) < vw + (o.r || 0) && Math.abs(o.y - v.y) < vh + (o.r || 0);
    D.rect(g, -16, -16, L.w + 32, L.h + 46, 36, P.edge); D.rect(g, -16, -16, L.w + 32, L.h + 32, 36, P.frame); D.rect(g, 0, 0, L.w, L.h, 24, P.a);
    g.save(); g.beginPath(); g.roundRect(0, 0, L.w, L.h, 24); g.clip(); g.fillStyle = P.b;
    if (L.theme === 0) for (let y = 0; y < L.h; y += 120) g.fillRect(0, y, L.w, 60); else if (L.theme === 4) { for (let y = 0; y < L.h; y += 80) for (let x = y / 80 % 2 * 80; x < L.w; x += 160) g.fillRect(x, y, 80, 80); } else for (let y = -40; y < L.h; y += 130) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= L.w; x += 40) g.lineTo(x, y + Math.sin(x / 70 + y) * 16); for (let x = L.w; x >= -40; x -= 40) g.lineTo(x, y + 58 + Math.sin(x / 80 + y) * 16); g.fill(); }
    for (const o of L.mud) if (seen(o)) { D.oval(g, o.x, o.y, o.r + 4, o.r, '#5a4038'); D.oval(g, o.x - 5, o.y - 5, o.r * 0.7, o.r * 0.55, '#6d4f44'); }
    for (const o of L.ice) if (seen(o)) { D.oval(g, o.x, o.y + 3, o.r + 5, o.r + 2, '#ffffffa0'); D.oval(g, o.x, o.y, o.r, o.r * 0.95, '#8fd6f2'); g.strokeStyle = '#d8f5ff'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(o.x - o.r * 0.5, o.y); g.lineTo(o.x - o.r * 0.1, o.y - o.r * 0.4); g.moveTo(o.x + o.r * 0.05, o.y + o.r * 0.15); g.lineTo(o.x + o.r * 0.35, o.y - o.r * 0.15); g.stroke(); }
    g.restore();
    g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = P.deco;
    for (const o of L.deco) if (seen(o)) {
      const { x, y, s: q, k } = o;
      if (L.theme === 0) { g.beginPath(); g.moveTo(x - 6 * q, y - 7 * q); g.lineTo(x, y); g.lineTo(x + 5 * q, y - 8 * q); g.stroke(); if (k < 0.2) { for (let i = 0; i < 5; i++) D.circle(g, x + Math.cos(i * 1.257) * 4, y - 12 + Math.sin(i * 1.257) * 4, 3, k < 0.1 ? '#ffffff' : '#ffb3c7'); D.circle(g, x, y - 12, 2.5, '#ffd23a'); } } else if (L.theme === 1 && k < 0.14) D.star(g, x, y, 9 * q, '#ff9478'); else if (L.theme === 3 && k < 0.16) { D.rect(g, x - 4, y - 20 * q, 8, 24 * q, 4, '#4f9a68'); D.rect(g, x + 2, y - 11 * q, 11, 5, 3, '#4f9a68'); D.rect(g, x + 9, y - 17 * q, 5, 11, 3, '#4f9a68'); } else if (L.theme === 4 && k < 0.5) D.rect(g, x, y, 7 * q, 4 * q, 1, COLORS[Math.floor(k * 14)]); else D.circle(g, x, y, 2.4 * q, P.deco);
    }
    if (L.theme === 4) for (let i = 0; i < L.w; i += 46) for (const y of [-8, L.h + 8]) D.circle(g, i + 20, y, 5, (Math.floor(t * 3) + i / 46) % 2 ? '#ffe88f' : '#ffb52e');
    for (const o of run.rockets) if (o.cart && !o.wired) { g.strokeStyle = P.shade; g.lineWidth = 6; g.beginPath(); g.moveTo(o.x0 - o.dx - 8, o.y0 + 20); g.lineTo(o.x0 + o.dx + 8, o.y0 + 20); g.stroke(); }
    for (const o of run.pads) { const q = o.rest > 0.9 ? 1.2 : 1; D.oval(g, o.x + 4, o.y + 8, 25, 22, P.shade); D.circle(g, o.x, o.y, 24 * q, '#36c2ff'); D.circle(g, o.x, o.y, 18 * q, '#1b1635'); D.circle(g, o.x, o.y, 11 * q + Math.sin(t * 5) * 1.5, '#4a4a86'); }

    // The fuse: burnt part, then live part. Only pieces near the camera are drawn.
    const line = (a, b, c, w) => { g.beginPath(); let pen = false; for (let i = a; i <= b; i++) { if (!seen(pts[i])) { pen = false; continue; } pen ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y); pen = true; } g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    g.lineJoin = 'round'; line(0, f, P.burnt, 5); line(f, n, P.shade, 11); line(f, n, s.fuse.line, 6.5);
    if (s.fuse.dash === 'rainbow') { g.lineCap = 'butt'; for (let i = f + 1; i <= n; i++) if (seen(pts[i])) { g.strokeStyle = COLORS[Math.floor(i / 2) % 7]; g.lineWidth = 6.5; g.beginPath(); g.moveTo(pts[i - 1].x, pts[i - 1].y); g.lineTo(pts[i].x, pts[i].y); g.stroke(); } g.lineCap = 'round'; } else { g.setLineDash([3, 9]); line(f, n, s.fuse.dash, 6.5); g.setLineDash([]); }
    for (const [i, k] of run.jumps) if (i > f && pts[k]) { D.ringOf(g, pts[k].x, pts[k].y, 14 + Math.sin(t * 9) * 3, '#1b163560', 8); D.ringOf(g, pts[k].x, pts[k].y, 14 + Math.sin(t * 9) * 3, '#ff3d5e', 4); }

    for (const o of L.rocks) if (seen(o)) {
      D.oval(g, o.x + 6, o.y + 9, o.r, o.r * 0.9, P.shade);
      if (L.theme === 4) { D.circle(g, o.x, o.y, o.r, P.rock[0]); g.save(); g.beginPath(); g.arc(o.x, o.y, o.r, 0, 7); g.clip(); for (let i = 0; i < 8; i += 2) D.poly(g, [[o.x, o.y - 3], [o.x + Math.cos(i * 0.785) * 60, o.y + Math.sin(i * 0.785) * 60], [o.x + Math.cos((i + 1) * 0.785) * 60, o.y + Math.sin((i + 1) * 0.785) * 60]], '#fff4dc'); g.restore(); D.circle(g, o.x, o.y - 3, 5, '#ffd23a'); } else { D.circle(g, o.x, o.y, o.r, P.rock[0]); D.oval(g, o.x - o.r * 0.2, o.y - o.r * 0.27, o.r * 0.7, o.r * 0.55, P.rock[1]); }
    }
    for (const o of run.buckets) if (!o.used) { D.oval(g, o.x + 4, o.y + 13, 15, 7, P.shade); D.poly(g, [[o.x - 15, o.y - 10], [o.x + 15, o.y - 10], [o.x + 10, o.y + 14], [o.x - 10, o.y + 14]], '#4f8fe0'); D.poly(g, [[o.x + 3, o.y - 10], [o.x + 15, o.y - 10], [o.x + 10, o.y + 14], [o.x + 3, o.y + 14]], '#3a6db0'); D.oval(g, o.x, o.y - 10, 15, 6, '#bfeaff'); }
    for (const o of run.bootsAt) if (!o.used) { D.oval(g, o.x + 4, o.y + 13, 16, 6, P.shade); D.rect(g, o.x - 9, o.y - 15, 13, 24, 4, '#ff5d5d'); D.rect(g, o.x - 9, o.y + 1, 24, 11, 6, '#ff5d5d'); D.rect(g, o.x - 9, o.y + 9, 24, 5, 2, '#fff'); D.poly(g, [[o.x - 8, o.y - 9], [o.x - 20, o.y - 14], [o.x - 17, o.y - 2], [o.x - 8, o.y + 1]], '#fff'); }
    for (const o of run.sparks) if (!o.used) { const q = 12 + Math.sin(t * 5 + o.x) * 1.5; D.oval(g, o.x + 3, o.y + 12, 10, 4, P.shade); D.star(g, o.x, o.y, q + 3.5, '#b8650a'); D.star(g, o.x, o.y, q, '#ffd23a'); D.star(g, o.x - 1, o.y - 1, q * 0.45, '#fff6cf'); }
    for (const o of run.weeds) { D.oval(g, o.x + 5, o.y + 13, 17, 8, P.shade); D.circle(g, o.x, o.y, 18, '#7a4a22'); const a = Math.sin(t * o.sp + o.ph) * 6; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(o.x, o.y, 15, 6 + i, a + i * 0.63, 0, 7); g.strokeStyle = i % 2 ? '#e0a95e' : '#b97f3c'; g.lineWidth = 2.5; g.stroke(); } }

    const p = L.plunger, ready = !run.left, live = run.state === 'run' || run.state === 'ready', push = run.state === 'won' ? 14 : 0;
    D.oval(g, p.x + 6, p.y + 20, 32, 14, P.shade); D.rect(g, p.x - 26, p.y - 12, 52, 34, 7, ready ? '#d9423f' : '#8a6070'); D.rect(g, p.x - 26, p.y - 12, 52, 11, 7, ready ? '#ff8a78' : '#a37c8b'); D.rect(g, p.x - 3, p.y - 34 + push, 6, 24, 2, '#e8e2f2'); D.rect(g, p.x - 18, p.y - 41 + push, 36, 11, 5, ready ? '#ffd23a' : '#c9b9c4');
    if (ready && live) D.ringOf(g, p.x, p.y, 44 + Math.sin(t * 6) * 5, '#ffd23a', 5);
    for (const o of run.rockets) if (!o.gone && seen(o)) {
      D.oval(g, o.x + 5, o.y + 18, 17, 7, P.shade); if (o.cart) { D.rect(g, o.x - 18, o.y + 13, 36, 8, 3, '#8f5a2a'); D.circle(g, o.x - 11, o.y + 22, 5, '#1b1635'); D.circle(g, o.x + 11, o.y + 22, 5, '#1b1635'); }
      const pop = o.pop ? Math.max(0, 1 - (t - o.pop) * 3) : 0; D.rocket(g, o.x, o.y, COLORS[o.c], (o.wired ? 1 : 1 + Math.sin(t * 5 + o.x) * 0.06) + pop * 0.5);
      if (o.wired) { D.circle(g, o.x + 13, o.y - 16, 9.5, '#1f9c5f'); g.beginPath(); g.moveTo(o.x + 9, o.y - 16); g.lineTo(o.x + 12, o.y - 13); g.lineTo(o.x + 17, o.y - 20); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
    }
    if (run.state !== 'lost') {
      const up = run.air > 0 ? Math.sin((1 - run.air / Core.TUNE.airTime) * Math.PI) : 0, go = Math.hypot(me.vx, me.vy) > 20;
      D.oval(g, me.x + 4 + up * 16, me.y + 11 + up * 26, 16 - up * 4, 9 - up * 2, P.shade);
      if (run.boots > 0) for (let i = 1; i < 4; i++) D.circle(g, me.x - me.dx * i * 12, me.y - me.dy * i * 12 + 6, 7 - i * 1.6, '#ffffffa0');
      g.save(); g.translate(me.x, me.y - up * 34); g.scale(1 + up * 0.45, 1 + up * 0.45); if (up) g.rotate((1 - run.air / Core.TUNE.airTime) * Math.PI * 2);
      D.runner(g, s.runner, 0, 0, me.dx, me.dy, go && !up ? Math.sin(t * 26) * 1.6 : 0, s.fuse, run.stun > 0); g.restore();
      if (run.stun > 0) for (let i = 0; i < 3; i++) D.star(g, me.x + Math.cos(t * 8 + i * 2.1) * 17, me.y - 22 + Math.sin(t * 8 + i * 2.1) * 6, 5, '#ffd23a');
    }
    if (run.state === 'run' || run.state === 'ready' || (run.state === 'won' && f < n)) {
      const q = run.state === 'ready' ? { x: me.x, y: me.y + 30 } : pts[f], wet = run.douse > 0, k = run.wait > 0 ? 0.6 : 1; if (!wet) D.circle(g, q.x, q.y, 22 + Math.sin(t * 20) * 3, '#ffb52e40');
      for (let i = 0; i < 4; i++) D.circle(g, q.x + Math.sin(t * 23 + i * 2) * 3, q.y - i * 6 * k + Math.cos(t * 19 + i) * 2, ((wet ? 7 : 14) - i * 3) * k, wet ? '#c5d3e0' : ['#ff3d2e', '#ff7a2e', '#ffc23a', '#fff6cf'][i]);
    }
    for (const o of fx.up) { const y = o.y - 420 * o.t * o.t, k = Math.sin(o.t * 30) * 2; for (let i = 1; i < 5; i++) D.circle(g, o.x + k, y + 16 + i * 11, 10 - i * 2, i < 2 ? '#ffe88f' : i < 3 ? '#ff9f2e' : '#ffffff90'); D.rocket(g, o.x, y, COLORS[o.c], 1 + o.t * 0.5); }
    for (const b of fx.bits) { const q = 1 - b.t / b.life; D.circle(g, b.x, b.y, b.r * q, b.c); }
    for (const o of fx.words) { g.globalAlpha = Math.min(1, (o.life - o.t) * 3); g.font = '22px "Lilita One","Arial Rounded MT Bold",sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = '#1b1635'; g.lineWidth = 6; g.strokeText(o.s, o.x, o.y - o.t * 40); g.fillStyle = o.c; g.fillText(o.s, o.x, o.y - o.t * 40); g.globalAlpha = 1; }
    g.restore();
  },
  // Arrows on the screen edge to what you still need, and to the flame when it is off screen
  arrows(g, W, H, run, v, top, bottom) {
    if (run.state !== 'run') return;
    const list = (run.left ? run.rockets.filter(o => !o.wired).map(o => ({ o, c: COLORS[o.c] })) : [{ o: run.L.plunger, c: '#ffd23a', big: 1 }]);
    for (const { o, c, big } of list) {
      const x = (o.x - v.x) * v.z + W / 2, y = (o.y - v.y) * v.z + H / 2; if (x > -8 && y > top - 8 && x < W + 8 && y < H + 8) continue;
      const px = Core.clamp(x, 22, W - 22), py = Core.clamp(y, top + 18, H - bottom - 22); g.save(); g.translate(px, py); g.rotate(Math.atan2(y - py, x - px)); const q = big ? 1.5 : 1; g.scale(q, q); D.poly(g, [[15, 0], [-10, -13], [-10, 13]], '#1b1635'); D.poly(g, [[9.5, 0], [-6.5, -8.5], [-6.5, 8.5]], c); g.restore();
    }
  },
};
