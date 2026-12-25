/* Domino Doodle: draw one line of dominoes through every star to the bell, without running out. Then watch it fall. */
Shell.add({
  id: 'doodle', name: 'Domino Doodle', bg: '#ffc933', fg: '#1b1635',
  text: 'Draw a line of dominoes with your finger, through every star and up to the bell. Reach the bell and the whole line topples along the path you drew.',
  points: [
    ['The catch', 'You only get so many dominoes and the line can never cross itself. Drag back along it to undo.'],
    ['Later levels', 'Longer routes, fewer spare dominoes, more blocks in the way, and stars you must visit in order.'],
    ['Ads', 'A short ad between levels. Watch one for a hint or for 10 extra dominoes.'],
  ],
  tips: { 1: 'Drag from the first domino, through the stars, to the bell', 2: 'Drag back along the line to undo', 8: 'Visit the stars in number order' },
  make(level, api) {
    const R = U.rng(level * 17 + 3), hard = U.hard(level, 12), CELL = 60, GAP = 15, COLS = 6, ROWS = 8, bits = new Bits();
    const pos = c => ({ x: 50 + (c % COLS) * CELL, y: 40 + Math.floor(c / COLS) * CELL });
    // 1. Make the answer first: a random walk that never touches itself. That is why every level can be solved.
    const wanted = Math.round(9 + 21 * hard);
    let route = [];
    for (let go = 0; go < 60 && route.length < wanted; go++) {
      const walk = [R.i(0, COLS * ROWS - 1)], used = new Set(walk);
      while (walk.length < wanted) {
        const c = walk[walk.length - 1], x = c % COLS, y = Math.floor(c / COLS);
        const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < COLS && b < ROWS).map(([a, b]) => b * COLS + a).filter(q => !used.has(q));
        if (!next.length) break;
        const q = R.pick(next); walk.push(q); used.add(q);
      }
      if (walk.length > route.length) route = walk;
    }
    // 2. Round the corners the way a finger would, and count the dominoes it needs.
    const way = route.map(pos), answer = [way[0]];
    for (let i = 1; i < way.length - 1; i++) { const p = way[i], a = way[i - 1], b = way[i + 1]; answer.push({ x: U.lerp(p.x, a.x, 0.25), y: U.lerp(p.y, a.y, 0.25) }, { x: U.lerp(p.x, b.x, 0.25), y: U.lerp(p.y, b.y, 0.25) }); }
    answer.push(way[way.length - 1]);
    const need = answer.reduce((s, p, i) => (i ? s + U.dist(p, answer[i - 1]) : 0), 0) / GAP;
    let budget = Math.ceil(need * (1.32 - 0.24 * hard)) + 2;
    // 3. Stars on the route, blocks everywhere else.
    const n = Math.min(7, 2 + Math.floor(level / 4)), ordered = level >= 8 && level % 4 === 0;
    const stars = Array.from({ length: n }, (_, i) => ({ ...way[Math.round((i + 1) * (way.length - 1) / (n + 1))] }));
    const start = way[0], bell = way[way.length - 1];
    const blocks = R.shuffle([...Array(COLS * ROWS).keys()].filter(c => !route.includes(c))).slice(0, Math.round(3 + 13 * hard)).map(c => ({ ...pos(c), c: R.pick(['#ff5d5d', '#36c2ff', '#3fd98a', '#8f6bff']), l: R.pick('ABCDEFG'.split('')) }));

    const pts = [{ ...start }];
    let state = 'draw', drag = false, fall = 0, hint = 0, told = 0, t = 0, z = 1, ox = 0, oy = 0, got = 0, ring = 0, botI = 1;
    const end = () => pts[pts.length - 1];
    function count() {
      let k = 0; stars.forEach(s => { s.on = false; });
      if (ordered) { for (const p of pts) if (k < n && U.dist(p, stars[k]) < 24) stars[k++].on = true; } else for (const s of stars) if (pts.some(p => U.dist(p, s) < 24)) { s.on = true; k++; }
      if (k > got) { api.sfx('get', k); bits.burst(end().x, end().y, 12, 120, ['#fff', '#ffd23a']); } got = k;
    }
    // What stops a domino here? A block, the edge, or your own line.
    function blocked(p) {
      if (p.x < 12 || p.y < 6 || p.x > 388 || p.y > 494) return 'edge';
      if (blocks.some(b => Math.abs(b.x - p.x) < 27 && Math.abs(b.y - p.y) < 27)) return 'block';
      for (let i = 0; i < pts.length - 3; i++) if (U.dist(pts[i], p) < 14) return 'line';
      return pts.length > 1 && U.dist(pts[pts.length - 2], p) < GAP * 0.8 ? 'line' : '';
    }
    function pull(to) {
      for (let i = 0; i < 80 && state === 'draw'; i++) {
        const e = end(), d = U.dist(e, to);
        if (pts.length > 1 && U.dist(pts[pts.length - 2], to) < d - 2) { pts.pop(); continue; } // dragging back = undo
        if (d < GAP) break;
        if (pts.length >= budget) { if (t - told > 3) { told = t; api.tip('Out of dominoes. Drag back along the line to undo.'); } break; }
        const a = Math.atan2(to.y - e.y, to.x - e.x);
        let next = null;
        for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const p = { x: e.x + Math.cos(a + turn) * GAP, y: e.y + Math.sin(a + turn) * GAP }; if (!blocked(p) && U.dist(p, to) < d) { next = p; break; } }
        if (!next) break;
        pts.push(next); api.sfx('tick', pts.length); count();
        if (U.dist(next, bell) < 22) { if (got === n) { state = 'fall'; drag = false; } else if (t - told > 2) { told = t; api.tip(ordered ? 'Get every star in order first' : 'Get every star first'); } }
      }
      count();
    }
    const field = (x, y) => ({ x: (x - ox) / z, y: (y - oy) / z });
    return {
      answer, pull, get state() { return state; }, get left() { return budget - pts.length; },
      down(x, y) {
        const p = field(x, y); let best = -1, bd = 34;
        pts.forEach((q, i) => { const d = U.dist(q, p) - (i === pts.length - 1 ? 14 : 0); if (d < bd) { bd = d; best = i; } });
        if (best < 0) { api.tip('Drag from the end of your line'); return; }
        pts.length = best + 1; drag = true; count();
      },
      move(x, y) { if (drag) pull(field(x, y)); }, up() { drag = false; },
      actions: () => (state !== 'draw' ? [] : [{ label: 'Clear', run() { pts.length = 1; got = 0; count(); } }, ...(hint ? [] : [{ label: 'Hint', ad: true, run() { hint = 1; } }]), { label: '+10 dominoes', ad: true, run() { budget += 10; } }]),
      hud: () => ({ text: `${budget - pts.length} dominoes left`, fill: 1 - pts.length / budget, color: budget - pts.length < 8 ? '#ff5d5d' : '#3fd98a' }),
      revive() {},
      step(dt) {
        t += dt; bits.step(dt); if (ring > 0) ring += dt;
        if (state === 'fall') { const a = Math.floor(fall); fall += dt * Math.max(38, pts.length / 2.2); if (Math.floor(fall) > a && a % 2 === 0) api.sfx('tick', a); if (fall > pts.length + 2) { state = 'won'; ring = 0.01; bits.burst(bell.x, bell.y, 50, 300, U.COLORS, 6); api.win(); } }
      },
      bot() { // draws the answer
        if (state !== 'draw') return; const g = answer[botI]; if (!g) return;
        const e = end(), d = U.dist(e, g), s = Math.min(d, 17); pull({ x: e.x + (g.x - e.x) / d * s, y: e.y + (g.y - e.y) / d * s }); if (U.dist(end(), g) < GAP) botI++;
      },
      draw(g, W, H, small) {
        const top = small ? 14 : 96, bot = small ? 14 : 80; z = Math.min(W / 400, (H - top - bot) / 500); ox = (W - 400 * z) / 2; oy = top + (H - top - bot - 500 * z) / 2;
        g.fillStyle = '#c9793f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#c27239' : '#cf8147'; g.fillRect(0, i * H / 9, W, H / 9); g.fillStyle = '#a85d2b'; g.fillRect(0, i * H / 9, W, 2); }
        g.save(); g.translate(ox, oy); g.scale(z, z);
        U.rect(g, 6, 8, 392, 494, 22, '#8f4d22'); U.rect(g, 4, -2, 392, 494, 22, '#fff6df');
        for (let c = 0; c < COLS * ROWS; c++) { const p = pos(c); U.circle(g, p.x, p.y, 2.5, '#ecdcb6'); }
        if (hint) { g.beginPath(); answer.forEach(p => g.lineTo(p.x, p.y)); g.strokeStyle = '#ffb52e80'; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
        for (const b of blocks) { U.rect(g, b.x - 19, b.y - 15, 44, 42, 7, '#e3d0a5'); U.rect(g, b.x - 21, b.y - 21, 42, 42, 7, '#1b163530'); U.rect(g, b.x - 21, b.y - 21, 42, 42, 7, b.c); U.rect(g, b.x - 21, b.y + 14, 42, 7, 4, '#1b163540'); U.rect(g, b.x - 15, b.y - 16, 30, 29, 4, '#fff6df'); U.text(g, b.l, b.x, b.y, 22, b.c); }
        stars.forEach((s, i) => { const r = 19 + Math.sin(t * 4 + i) * 1.5; U.star(g, s.x + 2, s.y + 4, r, '#e3d0a5'); U.star(g, s.x, s.y, r + 3, '#d9861a'); U.star(g, s.x, s.y, r, s.on ? '#3fd98a' : '#ffd23a'); if (ordered) U.text(g, i + 1, s.x, s.y + 1, 15, '#1b1635'); });
        // bell
        const sw = ring && ring < 1.2 ? Math.sin(ring * 30) * (1.2 - ring) * 0.4 : 0, rdy = got === n && state === 'draw';
        if (rdy) { g.beginPath(); g.arc(bell.x, bell.y, 30 + Math.sin(t * 7) * 3, 0, 7); g.strokeStyle = '#ff5d5d'; g.lineWidth = 4; g.stroke(); }
        g.save(); g.translate(bell.x, bell.y); g.rotate(sw); U.oval(g, 3, 21, 22, 7, '#e3d0a5'); U.circle(g, 0, 18, 6, '#b3372f'); g.beginPath(); g.moveTo(-22, 15); g.quadraticCurveTo(-15, 8, -14, -4); g.arc(0, -4, 14, Math.PI, 0); g.quadraticCurveTo(15, 8, 22, 15); g.closePath(); g.fillStyle = '#ff5d5d'; g.fill(); U.oval(g, -6, -5, 3, 8, '#ffb0a6', 0.2); U.rect(g, -23, 12, 46, 6, 3, '#d9423f'); g.restore();
        // dominoes: standing = thin and tall, fallen = flat tile lying forward
        pts.forEach((p, i) => {
          const q = pts[i + 1] || p, o = pts[i - 1] || p, a = Math.atan2(q.y - o.y, q.x - o.x), f = U.clamp((fall - i) / 3, 0, 1), c = U.COLORS[Math.floor(i / 2) % 7];
          g.save(); g.translate(p.x, p.y); g.rotate(a); const w = 6 + 14 * f; U.rect(g, -1, -9, w + 3 - 2 * f, 22, 3, '#1b163528'); U.rect(g, -3, -11, w, 22, 3, c); g.fillStyle = '#ffffff70'; g.fillRect(-2, -9, 2, 18); if (f > 0.5) { U.circle(g, 6, -5, 2, '#fff'); U.circle(g, 6, 5, 2, '#fff'); } g.restore();
        });
        if (state === 'draw') { const e = end(); g.beginPath(); g.arc(e.x, e.y, 17 + Math.sin(t * 6) * 3, 0, 7); g.strokeStyle = '#1b1635'; g.lineWidth = 3; g.stroke(); }
        bits.draw(g); g.restore();
      },
    };
  },
});
