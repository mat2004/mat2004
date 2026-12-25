/* Shared by all four prototypes: menu, screen scaling, touch, level progress, ads, sound.
 * A game is Shell.add({ id, name, bg, fg, text, points, tip, make(level, api) }).
 * make() returns: step(dt), draw(ctx, W, H), bot(), and optionally down/move/up(x, y),
 * hud() -> {text, fill}, actions() -> [{label, ad, run}], revive().
 * Screens are always 400 units wide; the height depends on the phone. */
'use strict';
const U = {
  TAU: Math.PI * 2,
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  // The same level number always gives the same random numbers, so it is the same level for everyone.
  rng(seed) {
    let s = (seed * 2654435761) >>> 0;
    const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.f = (a, b) => a + r() * (b - a);
    r.i = (a, b) => Math.floor(r.f(a, b + 1));
    r.pick = a => a[Math.floor(r() * a.length)];
    r.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = r.i(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return r;
  },
  // Difficulty curve: 0 at level 1, creeping towards 1. `half` = the level where it reaches 0.5.
  hard: (level, half) => 1 - Math.pow(0.5, (level - 1) / half),
  circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fillStyle = fill; g.fill(); },
  oval(g, x, y, a, b, fill, rot) { g.beginPath(); g.ellipse(x, y, a, b, rot || 0, 0, 7); g.fillStyle = fill; g.fill(); },
  rect(g, x, y, w, h, r, fill) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); },
  poly(g, pts, fill) { g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); },
  text(g, s, x, y, size, fill, edge) {
    g.font = size + 'px "Lilita One","Arial Rounded MT Bold",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.28; g.lineJoin = 'round'; g.strokeText(s, x, y); }
    g.fillStyle = fill; g.fillText(s, x, y);
  },
  star(g, x, y, r, fill) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); },
  // Two dot eyes looking along (dx, dy)
  eyes(g, x, y, gap, r, dx, dy) { for (const s of [-1, 1]) { U.circle(g, x + s * gap, y, r, '#fff'); U.circle(g, x + s * gap + dx * r * 0.4, y + dy * r * 0.4, r * 0.55, '#1b1635'); } },
  COLORS: ['#ff5d5d', '#ff9f2e', '#ffd23a', '#3fd98a', '#36c2ff', '#8f6bff', '#ff6fb8'],
};
// Little flying bits, shared by every game
class Bits {
  constructor() { this.a = []; }
  burst(x, y, n, speed, colors, size) {
    for (let i = 0; i < n && this.a.length < 500; i++) { const a = Math.random() * 7, v = speed * (0.3 + Math.random() * 0.7); this.a.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.5 + Math.random() * 0.6, c: colors[i % colors.length], r: (size || 4) * (0.6 + Math.random() * 0.8) }); }
  }
  step(dt) { for (const p of this.a) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; } this.a = this.a.filter(p => p.t < p.life); }
  draw(g) { for (const p of this.a) U.circle(g, p.x, p.y, p.r * (1 - p.t / p.life), p.c); }
}

const Shell = (() => {
  const $ = id => document.getElementById(id);
  const games = [], KEY = 'protos.v1', STEP = 1 / 60;
  let save = { levels: {}, mute: false }, cur = null, demos = [], last = 0, acc = 0, paused = false, wins = 0, fails = 0, tipTimer = 0, adTimer = 0;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.levels) save = s; } catch (e) { /* private mode */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- sound, made in code
  let ac = null;
  function tone(f0, f1, dur, vol, type) {
    if (save.mute || !ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  const SFX = {
    tick: n => tone(700 + (n || 0) % 24 * 35, 400, 0.05, 0.12, 'square'),
    get: n => { tone(620 + (n || 0) * 45, 1100 + (n || 0) * 45, 0.14, 0.2); },
    hit: () => tone(260, 90, 0.13, 0.3), boom: () => tone(150, 30, 0.45, 0.4, 'sawtooth'), whoosh: () => tone(300, 1400, 0.4, 0.08, 'sine'),
    splash: () => tone(900, 120, 0.3, 0.2, 'sine'), bad: () => tone(240, 60, 0.5, 0.3, 'square'),
    win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.25, 0.2), i * 90)),
  };
  function unlock() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { /* no sound */ } }

  // ---------------------------------------------------------------- ads
  // Stand-ins. In the store version these two functions call the real ad SDK (AdMob, AppLovin...).
  const Ads = {
    rewarded: done => showAd('You get your reward when it ends', done),
    // Full-screen ad between levels: never in the first 3 levels, then after every 3rd win.
    between(level, done) { if (level > 3 && wins >= 3) { wins = 0; showAd('A short break between levels', done); } else done(); },
  };
  function showAd(why, done) {
    paused = true; let n = 3;
    sheet(`<div class="adbox"><b>Placeholder ad</b>${why}</div><p id="count"></p>`);
    const tick = () => { if (!n) { $('sheet').hidden = true; paused = false; return done(); } $('count').textContent = `Closes in ${n--}`; adTimer = setTimeout(tick, 1000); };
    tick();
  }

  // ---------------------------------------------------------------- sheets (pause, win, fail)
  function sheet(html, handlers) {
    $('sheet').innerHTML = `<div>${html}</div>`; $('sheet').hidden = false;
    for (const id in handlers || {}) $(id).onclick = () => { $('sheet').hidden = true; handlers[id](); };
  }
  function pause() {
    if (!cur || cur.over || !$('sheet').hidden) return;
    paused = true;
    sheet(`<h2>Paused</h2><button class="go" id="s-go">Keep playing</button>
      <p>Try a later level</p><div class="jump">${[1, 10, 25, 50].map(n => `<button id="s-${n}">${n}</button>`).join('')}</div>
      <button id="s-mute">Sound: ${save.mute ? 'off' : 'on'}</button><button id="s-menu">All games</button>`,
    Object.assign({ 's-go': () => { paused = false; }, 's-menu': menu, 's-mute': () => { save.mute = !save.mute; store(); pause(); } },
      Object.fromEntries([1, 10, 25, 50].map(n => ['s-' + n, () => { fails = 0; load(cur.def, n); }]))));
  }
  function won(c) {
    if (c !== cur) return;
    const next = c.level + 1; save.levels[c.def.id] = next; store(); wins++; fails = 0;
    sheet(`<h2>${['Nice!', 'Lovely!', 'Boom!', 'Smooth!'][c.level % 4]}</h2><p>Level ${c.level} done</p><button class="go" id="s-next">Level ${next}</button><button id="s-menu">All games</button>`,
      { 's-next': () => Ads.between(c.level, () => load(c.def, next)), 's-menu': menu });
  }
  function failed(c, why, offer) {
    if (c !== cur) return;
    fails++;
    const h = { 's-retry': () => load(c.def, c.level), 's-menu': menu };
    let extra = '';
    if (offer && !c.revived) { extra += `<button class="ad" id="s-rev">${offer}</button>`; h['s-rev'] = () => Ads.rewarded(() => { c.revived = true; c.over = false; c.game.revive(); }); }
    if (fails >= 3) { extra += '<button class="ad" id="s-skip">Skip this level</button>'; h['s-skip'] = () => Ads.rewarded(() => { fails = 0; save.levels[c.def.id] = c.level + 1; store(); load(c.def, c.level + 1); }); }
    sheet(`<h2>${why}</h2><button class="go" id="s-retry">Try again</button>${extra}<button id="s-menu">All games</button>`, h);
  }

  // ---------------------------------------------------------------- running a level
  function make(def, level, demo) {
    const c = { def, level, over: false, result: null, demo };
    const end = (res, delay, fn) => { if (c.over) return; c.over = true; c.result = res; if (!demo) setTimeout(fn, delay); };
    const api = {
      demo,
      win: () => { if (!demo) SFX.win(); end('win', 900, () => won(c)); },
      fail: (why, offer) => { if (!demo) { SFX.bad(); if (navigator.vibrate) navigator.vibrate(80); } end('fail', 700, () => failed(c, why, offer)); },
      sfx: (n, a) => { if (!demo) SFX[n](a); },
      tip: s => { if (!demo) tip(s); },
    };
    c.game = def.make(level, api);
    return c;
  }
  function tip(s) { $('tip').innerHTML = '<span></span>'; $('tip').firstChild.textContent = s; $('tip').classList.add('on'); clearTimeout(tipTimer); tipTimer = setTimeout(() => $('tip').classList.remove('on'), 3800); }
  function load(def, level) {
    $('menu').hidden = true; $('play').hidden = false; $('sheet').hidden = true; paused = false; acc = 0; pid = null;
    save.levels[def.id] = level; store();
    cur = make(def, level, false); $('lvl').textContent = `Level ${level}`; $('acts').textContent = ''; actKey = '';
    $('tip').classList.remove('on');
    if (def.tips[level]) tip(def.tips[level]);
    size();
  }
  function menu() { clearTimeout(adTimer); cur = null; paused = false; $('play').hidden = true; $('sheet').hidden = true; $('menu').hidden = false; labels(); }
  const labels = () => games.forEach(d => { $('go-' + d.id).textContent = save.levels[d.id] > 1 ? `Play level ${save.levels[d.id]}` : 'Play'; });

  const stage = $('stage'), sg = stage.getContext('2d');
  let W = 400, H = 800, k = 1, actKey = '';
  function size() {
    const h = innerHeight, w = Math.min(innerWidth, Math.max(320, h * 0.6)), d = Math.min(2, devicePixelRatio || 1);
    stage.style.width = w + 'px'; stage.width = w * d; stage.height = h * d; k = w / 400; H = h / k;
  }
  const scaleOf = cv => cv.width / 400;
  function hud() {
    const h = cur.game.hud(); $('stat').textContent = h.text; $('bar').firstElementChild.style.width = U.clamp(h.fill, 0, 1) * 100 + '%';
    $('bar').firstElementChild.style.background = h.color || '#3fd98a';
    const a = cur.game.actions && !cur.over ? cur.game.actions() : [], key = a.map(x => x.label).join('|');
    if (key !== actKey) {
      actKey = key; $('acts').textContent = '';
      a.forEach(x => { const b = document.createElement('button'); b.textContent = x.label; if (x.ad) b.className = 'ad'; b.onclick = () => (x.ad ? Ads.rewarded(x.run) : x.run()); $('acts').append(b); });
    }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (cur) {
      if (!paused) { acc += dt; while (acc >= STEP) { acc -= STEP; cur.game.step(STEP); } }
      sg.setTransform(scaleOf(stage), 0, 0, scaleOf(stage), 0, 0); cur.game.draw(sg, W, H); hud();
    } else for (const d of demos) {
      if (!d.seen || (still && d.drawn)) continue;
      const cv = d.cv, w = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!w) continue;
      if (cv.width !== w) { cv.width = w; cv.height = w * 1.2; }
      if (!d.c || (d.c.over && (d.wait += dt) > 1.6)) { d.wait = 0; d.level = d.c && d.level < 9 ? d.level + 1 : 3; d.c = make(d.def, d.level, true); if (still) for (let i = 0; i < 240; i++) { d.c.game.bot(); d.c.game.step(STEP); } }
      d.acc = Math.min(0.1, (d.acc || 0) + dt); while (d.acc >= STEP) { d.acc -= STEP; if (!d.c.over) d.c.game.bot(); d.c.game.step(STEP); }
      const g = cv.getContext('2d'); g.setTransform(scaleOf(cv), 0, 0, scaleOf(cv), 0, 0); d.c.game.draw(g, 400, 480, true); d.drawn = true;
    }
  }

  // ---------------------------------------------------------------- touch, mouse, arrow keys
  let pid = null;
  const keys = {};
  const at = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  const live = () => cur && !paused && !cur.over;
  stage.addEventListener('pointerdown', e => { unlock(); if (!live() || pid !== null) return; pid = e.pointerId; try { stage.setPointerCapture(pid); } catch (x) { /* gone */ } cur.game.down && cur.game.down(...at(e)); });
  stage.addEventListener('pointermove', e => { if (e.pointerId === pid && live() && cur.game.move) for (const q of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) cur.game.move(...at(q)); });
  const lift = e => { if (e.pointerId !== pid) return; pid = null; if (cur && cur.game.up) cur.game.up(e.type === 'pointercancel'); };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
  addEventListener('keydown', e => {
    if (!cur) return;
    if (e.key === 'Escape' || e.key === 'p') return pause();
    if (e.key.startsWith('Arrow')) { keys[e.key] = 1; e.preventDefault(); arrows(); }
  });
  addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) { delete keys[e.key]; if (cur) arrows(); } });
  function arrows() { if (cur.game.keys) cur.game.keys((keys.ArrowRight || 0) - (keys.ArrowLeft || 0), (keys.ArrowDown || 0) - (keys.ArrowUp || 0)); }

  function start() {
    $('bands').innerHTML = games.map(d => `<section class="band" style="--bg:${d.bg};--fg:${d.fg}"><div><canvas id="cv-${d.id}" aria-label="${d.name} being played by a bot"></canvas>
      <div><h2>${d.name}</h2><p>${d.text}</p><dl>${d.points.map(p => `<div><dt>${p[0]}</dt><dd>${p[1]}</dd></div>`).join('')}</dl><button class="big" id="go-${d.id}">Play</button></div></div></section>`).join('');
    const io = new IntersectionObserver(es => es.forEach(e => { demos.find(d => d.cv === e.target).seen = e.isIntersecting; }));
    for (const def of games) {
      const cv = $('cv-' + def.id), go = () => { unlock(); fails = 0; load(def, save.levels[def.id] || 1); };
      demos.push({ def, cv, wait: 0 }); io.observe(cv); cv.onclick = go; $('go-' + def.id).onclick = go;
    }
    labels();
    $('pause').onclick = pause;
    $('again').onclick = () => { if (cur && !cur.over && !paused) load(cur.def, cur.level); };
    addEventListener('resize', () => { if (cur) size(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    requestAnimationFrame(frame);
  }
  return { add: d => games.push(d), start, make, games, get cur() { return cur; }, load: (id, n) => load(games.find(d => d.id === id), n) };
})();
