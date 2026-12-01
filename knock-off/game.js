/*
 * Knock Off — prototype
 * Seen from above. You walk on an endless floor and lay a domino behind you with every step.
 * Your line topples after you, faster and faster. If the falling chain reaches the end of
 * your line, it knocks you off. The more dominoes you carry, the faster you walk, so crates
 * (+25 dominoes) and power-ups are how you stay ahead.
 * Plain <canvas>, no libraries, no build step.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ helpers
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mod = (a, m) => ((a % m) + m) % m;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  // distance from point (px, py) to the segment (ax, ay)-(bx, by)
  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    const t = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  // ------------------------------------------------------------------ tuning
  // Sizes are in world units. On a phone, 1 unit is about 1 screen point.
  const SP = 28;            // gap between two dominoes in your line
  const DOM_H = 34;         // domino length; longer than SP so each one reaches the next
  const DOM_W = 18;         // domino width
  const DOM_T = 7;          // domino thickness (all you see of it from above while it stands)
  const REACH = 12;         // a falling domino also knocks any of yours this close to it (shortcuts)
  const PLAYER_SPEED = 190; // walking speed at x1. Your pocket scales it (TUNE.speedMin .. speedMax)
  const PLAYER_R = 13;

  const TUNE = {
    startStock: 20,        // dominoes in your pocket at the start
    startLine: 5,          // dominoes already standing behind you
    chainDelay: 2.2,       // seconds before the first domino is flicked
    genMoving: 2.0,        // dominoes you make per second while walking
    genIdle: 3.5,          // ... and while standing still
    maxStock: 99,
    speedMin: 0.8,         // walking speed with 1 domino in your pocket (x PLAYER_SPEED) ...
    speedMax: 1.45,        // ... and with speedFull or more. In between it grows evenly.
    speedFull: 75,
    chainRate: t => 1.5 + 0.035 * t, // dominoes the chain topples per second, t = seconds played
    leash: 25,             // when you're more than this many dominoes ahead ...
    leashPull: 0.2,        // ... the chain falls this much faster per extra domino, so it stays on your heels
    crate: 25,             // dominoes in a crate
    sprintTime: 5, sprintMult: 1.5,  // sprint: faster, and the dominoes you lay are free
    slowTime: 6, slowMult: 0.5,      // slow-mo: the chain falls slower
    shieldPause: 2.5,      // shield: the chain stops this long when it would have caught you
    chunk: 1000,           // the endless floor is filled with pickups one square of this size at a time
    crateChance: 0.35,     // chance a square holds a crate
    powerChance: 0.18,     // chance a square holds a power-up
  };

  // ------------------------------------------------------------------ look
  const FONT_DISPLAY = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';
  const FONT_UI = '"Nunito", system-ui, -apple-system, "Segoe UI", sans-serif';
  const DOMINO_COLORS = [
    { base: '#ff5d5d', dark: '#c3394a', light: '#ffa093' }, // coral
    { base: '#ff9f2e', dark: '#c96b12', light: '#ffc874' }, // tangerine
    { base: '#ffd23a', dark: '#c59612', light: '#ffe88f' }, // lemon
    { base: '#3fd98a', dark: '#1f9c5f', light: '#8ef1bd' }, // mint
    { base: '#36c2ff', dark: '#1a82c4', light: '#93ddff' }, // sky
    { base: '#8f6bff', dark: '#5c3fcc', light: '#bea9ff' }, // violet
    { base: '#ff6fb8', dark: '#c64289', light: '#ffa9d5' }, // pink
  ];
  const C = {
    ground: '#1d2b70', ground2: '#21317a', dot: 'rgba(255,255,255,0.06)',
    danger: '#ff3d5e', dim: 'rgba(255,255,255,0.62)',
    player: '#fff3d6', playerShade: '#efc47e', ink: '#1b1635',
    gold: '#ffd54a', ivory: '#fbf7ee', ivoryDark: '#d3c8b0',
    wood: '#d4914f', woodDark: '#8f5a2a', woodLight: '#eab37c',
  };
  const POWERS = {
    sprint: { color: DOMINO_COLORS[2], name: 'SPRINT', desc: 'Faster, and dominoes are free' },
    slow: { color: DOMINO_COLORS[4], name: 'SLOW-MO', desc: 'The chain falls at half speed' },
    shield: { color: DOMINO_COLORS[5], name: 'SHIELD', desc: 'Survives one catch' },
  };

  // ------------------------------------------------------------------ sound (synthesised, no files)
  const Sound = (function () {
    let ac = null, out = null, noise = null;
    let muted = store.get('knockoff.muted', false);
    const VOL = 0.55;
    function init() {
      try {
        if (!ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ac = new AC();
          out = ac.createGain();
          out.gain.value = muted ? 0 : VOL;
          out.connect(ac.destination);
          const len = Math.floor(ac.sampleRate * 0.5);
          noise = ac.createBuffer(1, len, ac.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ac.state === 'suspended') ac.resume();
      } catch (e) { ac = null; }
    }
    const ok = () => ac && !muted && ac.state === 'running';
    function burst(t, dur, freq, q, vol, type) {
      const src = ac.createBufferSource(); src.buffer = noise;
      const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(out);
      src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
    }
    function tone(t, dur, f0, f1, vol, type) {
      const o = ac.createOscillator(); o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + dur + 0.02);
    }
    const now = () => ac.currentTime;
    return {
      init,
      get muted() { return muted; },
      toggle() { muted = !muted; store.set('knockoff.muted', muted); if (out) out.gain.value = muted ? 0 : VOL; },
      // the domino click; louder the closer the chain is to you
      clack(vol, pitch) { if (!ok() || vol < 0.02) return; pitch = pitch || rand(0.9, 1.15); const t = now(); burst(t, 0.03, 3100 * pitch, 5, 0.5 * vol); tone(t, 0.045, 1050 * pitch, 600 * pitch, 0.14 * vol, 'triangle'); },
      place() { if (!ok()) return; tone(now(), 0.03, 700, 620, 0.025, 'sine'); },
      crate() { if (!ok()) return; const t = now(); burst(t, 0.08, 900, 1.5, 0.5); [523, 784, 1047].forEach((f, i) => tone(t + i * 0.05, 0.12, f, f * 1.01, 0.12, 'triangle')); },
      power() { if (!ok()) return; const t = now(); [659, 784, 988, 1319].forEach((f, i) => tone(t + i * 0.06, 0.16, f, f, 0.12, 'square')); },
      warn() { if (!ok()) return; const t = now(); tone(t, 0.12, 330, 300, 0.12, 'square'); tone(t + 0.13, 0.16, 247, 220, 0.12, 'square'); },
      empty() { if (!ok()) return; tone(now(), 0.08, 200, 150, 0.08, 'square'); },
      faster() { if (!ok()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.07, 0.15, f, f, 0.12, 'triangle')); },
      saved() { if (!ok()) return; const t = now(); tone(t, 0.3, 300, 900, 0.15, 'sine'); burst(t, 0.2, 2000, 1, 0.4); },
      die() { if (!ok()) return; const t = now(); burst(t, 0.45, 500, 0.7, 1, 'lowpass'); tone(t, 0.5, 260, 40, 0.3, 'sawtooth'); },
    };
  })();

  function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } }

  // ------------------------------------------------------------------ canvas + layout
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const safeProbe = document.getElementById('safe');
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const L = { W: 0, H: 0, dpr: 1, zoom: 1, top: 0, bottom: 0 };

  function layout() {
    L.dpr = Math.min(window.devicePixelRatio || 1, 3);
    L.W = window.innerWidth; L.H = window.innerHeight;
    canvas.width = Math.round(L.W * L.dpr);
    canvas.height = Math.round(L.H * L.dpr);
    if (safeProbe) {
      const cs = getComputedStyle(safeProbe);
      L.top = parseFloat(cs.paddingTop) || 0;
      L.bottom = parseFloat(cs.paddingBottom) || 0;
    }
    L.zoom = clamp(Math.min(L.W, L.H * 0.62) / 400, 0.8, 1.6);
  }

  function rr(g, x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // ------------------------------------------------------------------ game state
  const G = {
    state: 'title',         // 'title' | 'play' | 'dead'
    paused: false,
    clock: 0,               // real seconds since load, for idle animations
    t: 0,                   // seconds into the current run
    best: store.get('knockoff.best', 0),
    doms: [],               // every domino of your line, oldest first
    falling: [],            // indexes of dominoes falling right now
    front: -1,              // newest domino the chain has reached
    minStanding: 0,         // oldest domino that may still be standing
    chainOn: false, chainDelay: 0, chainPause: 0,
    player: null, cam: { x: 0, y: 0 }, camZoom: 1,
    stock: 0, genProg: 0, tethered: false,
    laid: 0,                // score: dominoes you laid this run
    items: [], chunks: new Set(),
    sprint: 0, slow: 0, shield: false,
    particles: [], texts: [],
    banner: null, hint: null, seen: {},
    shake: 0, flash: 0, flashColor: '255,60,90', timeScale: 1,
    nextFaster: 1.5, deadT: 0, final: null, newBest: false,
    stats: { crates: 0, powers: 0, shortcuts: 0 },
  };

  const lastDom = () => G.doms[G.doms.length - 1];
  const lead = () => G.doms.length - 1 - G.front;
  const chainMult = () => TUNE.chainRate(G.t) / TUNE.chainRate(0);
  const speedForStock = n => lerp(TUNE.speedMin, TUNE.speedMax, clamp(n / TUNE.speedFull, 0, 1));

  function newDom(x, y, dx, dy, i) {
    return { x, y, dx, dy, state: 0, prog: 0, passed: false, color: i % DOMINO_COLORS.length, pips: [randi(0, 6), randi(0, 6)], links: null, hitBy: -1, born: G.clock };
  }

  function resetWorld() {
    Object.assign(G, {
      doms: [], falling: [], front: -1, minStanding: 0,
      chainOn: false, chainDelay: TUNE.chainDelay, chainPause: 0,
      player: { x: 0, y: 0, fx: 0, fy: -1, moving: false, walk: 0, dead: false, speedMult: 1 },
      cam: { x: 0, y: -40 }, camZoom: 1,
      stock: TUNE.startStock, genProg: 0, tethered: false, laid: 0,
      items: [], chunks: new Set(), sprint: 0, slow: 0, shield: false,
      particles: [], texts: [], banner: null, hint: null,
      t: 0, nextFaster: 1.5, timeScale: 1, deadT: 0, final: null, newBest: false,
      stats: { crates: 0, powers: 0, shortcuts: 0 },
    });
    for (let k = TUNE.startLine; k >= 1; k--) G.doms.push(newDom(0, k * SP - 10, 0, -1, G.doms.length));
  }

  function startGame() {
    resetWorld();
    G.state = 'play';
    G.paused = false;
    hint('Drag anywhere to walk. You lay a domino with every step.', null, 4);
  }

  function goTitle() {
    resetWorld();
    G.state = 'title';
    G.chainDelay = 0.6;
  }

  // ------------------------------------------------------------------ effects
  function addShake(n) { G.shake = Math.max(G.shake, n); }
  function addParticle(o) { if (G.particles.length < 400) G.particles.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 3, rot: 0, spin: 0, round: false }, o, { max: o.life })); }
  function addText(text, x, y, color, size) { G.texts.push({ text, x, y, color: color || '#fff', size: size || 18, t: 0, life: 1.1 }); }
  function showBanner(text, sub, life) { G.banner = { text, sub, t: 0, life: life || 1.4 }; }
  function hint(text, key, life) {
    if (key) { if (G.seen[key]) return; G.seen[key] = true; }
    G.hint = { text, t: 0, life: life || 3.5 };
  }

  function burstAt(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(0.4, 1) * (speed || 200);
      addParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.35, 0.7), size: rand(2.5, 5), color, rot: rand(0, 6), spin: rand(-10, 10), drag: 4 });
    }
  }

  // ------------------------------------------------------------------ laying dominoes
  function place(x, y) {
    const prev = lastDom();
    if (prev.state === 0) { prev.dx = (x - prev.x) / SP; prev.dy = (y - prev.y) / SP; }
    const j = G.doms.length;
    const d = newDom(x, y, (x - prev.x) / SP, (y - prev.y) / SP, j);
    G.doms.push(d);
    if (G.state === 'play') G.laid++;
    // Crossing your own standing line: when that older domino falls it also knocks this one,
    // and the chain jumps ahead to here.
    for (let k = G.minStanding; k <= j - 4; k++) {
      const o = G.doms[k];
      if (o.state !== 0) continue;
      if (segDist(x, y, o.x, o.y, o.x + o.dx * DOM_H, o.y + o.dy * DOM_H) < REACH) {
        (o.links || (o.links = [])).push(j);
        if (d.hitBy < 0) {
          d.hitBy = k;
          if (G.state === 'play') {
            Sound.warn();
            addText('SHORTCUT!', x, y - 22, '#ff8a9d', 16);
            hint('Careful! Crossing your own line lets the chain jump ahead.', 'cross', 4);
          }
        }
      }
    }
    Sound.place();
  }

  // Lay a domino for every full step the player has walked away from the last one.
  // With an empty pocket the player can't go further than one step from the line.
  function layDominoes() {
    const p = G.player;
    G.tethered = false;
    for (let guard = 0; guard < 8; guard++) {
      const last = lastDom();
      const dx = p.x - last.x, dy = p.y - last.y, d = Math.hypot(dx, dy);
      if (d < SP) return;
      const free = G.sprint > 0 || G.state === 'title';
      if (!free && G.stock < 1) {
        const k = (SP - 0.01) / d;
        p.x = last.x + dx * k; p.y = last.y + dy * k;
        G.tethered = true;
        return;
      }
      if (!free) G.stock--;
      place(last.x + (dx / d) * SP, last.y + (dy / d) * SP);
    }
  }

  // ------------------------------------------------------------------ the chain
  function trigger(i, extra, viaShortcut) {
    const d = G.doms[i];
    if (!d || d.state !== 0) return;
    d.state = 1; d.prog = extra || 0;
    G.falling.push(i);
    if (i > G.front) {
      const jump = i - G.front;
      G.front = i;
      if (viaShortcut && G.state === 'play' && jump > 2) {
        G.stats.shortcuts++;
        addText('CHAIN JUMPED ' + jump + '!', d.x, d.y - 20, '#ff8a9d', 17);
        addShake(6);
      }
    }
    while (G.minStanding < G.doms.length && G.doms[G.minStanding].state !== 0) G.minStanding++;
    const p = G.player;
    Sound.clack(clamp(1 - Math.hypot(d.x - p.x, d.y - p.y) / 520, 0.06, 1) * 0.9);
  }

  function updateChain(dt) {
    if (!G.chainOn) {
      G.chainDelay -= dt;
      if (G.chainDelay <= 0) {
        G.chainOn = true;
        trigger(0);
        if (G.state === 'play') showBanner('RUN!', 'The chain is falling after you');
      }
      return;
    }
    if (G.chainPause > 0) { G.chainPause -= dt; return; }
    let rate;
    if (G.state === 'title') rate = 5.1 * (lead() > 7 ? 1.25 : 0.8); // the demo keeps the chain close behind
    else rate = (TUNE.chainRate(G.t) + Math.max(0, lead() - TUNE.leash) * TUNE.leashPull) * (G.slow > 0 ? TUNE.slowMult : 1);

    for (let n = G.falling.length - 1; n >= 0; n--) {
      const i = G.falling[n], d = G.doms[i];
      d.prog += dt * rate;
      if (!d.passed && d.prog >= 1) {
        if (d.links) for (const j of d.links) trigger(j, 0, true);
        if (i + 1 < G.doms.length) {
          d.passed = true;
          trigger(i + 1, d.prog - 1);
        } else {
          caught(); // the chain reached the end of your line
          return;
        }
      }
      if (d.passed && d.prog >= 1.6) {
        d.state = 2;
        G.falling.splice(n, 1);
      }
    }
  }

  // After you're knocked off, the dominoes still in the air finish falling.
  function settleChain(dt) {
    for (const i of G.falling) { const d = G.doms[i]; d.prog = Math.min(1.6, d.prog + dt * 4); }
  }

  function caught() {
    if (G.state === 'title') { goTitle(); return; }
    if (G.shield) {
      G.shield = false;
      G.chainPause = TUNE.shieldPause;
      G.flash = 0.5; G.flashColor = '143,107,255';
      showBanner('SHIELD!', 'The chain stopped. Run!');
      Sound.saved();
      burstAt(G.player.x, G.player.y, POWERS.shield.color.light, 24, 260);
      return;
    }
    kill();
  }

  function kill() {
    const p = G.player;
    if (p.dead) return;
    p.dead = true;
    G.state = 'dead'; G.deadT = 0; G.timeScale = 0.3;
    stick.active = false;
    addShake(16); G.flash = 0.55; G.flashColor = '255,60,90';
    Sound.die(); vibrate(120);
    burstAt(p.x, p.y, C.player, 22, 300);
    G.final = { score: G.laid, time: G.t, speed: chainMult() };
    G.newBest = G.laid > G.best;
    if (G.newBest) { G.best = G.laid; store.set('knockoff.best', G.best); }
  }

  // ------------------------------------------------------------------ pickups on the endless floor
  function ensureItems() {
    const S = TUNE.chunk, cx = Math.floor(G.cam.x / S), cy = Math.floor(G.cam.y / S);
    for (let i = cx - 2; i <= cx + 2; i++) {
      for (let j = cy - 2; j <= cy + 2; j++) {
        const key = i + ',' + j;
        if (G.chunks.has(key)) continue;
        G.chunks.add(key);
        if (Math.random() < TUNE.crateChance) addItem('crate', i, j);
        if (Math.random() < TUNE.powerChance) addItem(pick(['sprint', 'slow', 'shield']), i, j);
      }
    }
  }

  function addItem(type, i, j) {
    const S = TUNE.chunk;
    for (let tries = 0; tries < 12; tries++) {
      const x = (i + rand(0.08, 0.92)) * S, y = (j + rand(0.08, 0.92)) * S;
      if (Math.hypot(x, y) < 150) continue;
      if (G.items.some(o => Math.hypot(o.x - x, o.y - y) < 90)) continue;
      G.items.push({ type, x, y, t: rand(0, 6), rot: rand(-0.3, 0.3) });
      return;
    }
  }

  function collect(it) {
    if (it.type === 'crate') {
      G.stock = Math.min(TUNE.maxStock, G.stock + TUNE.crate);
      G.stats.crates++;
      addText('+' + TUNE.crate + ' DOMINOES', it.x, it.y - 18, C.gold, 17);
      burstAt(it.x, it.y, C.woodLight, 16, 240);
      Sound.crate();
      if (G.stats.crates === 1) hint('The more dominoes you carry, the faster you run.', 'crate', 3.5);
    } else {
      const P = POWERS[it.type];
      if (it.type === 'sprint') G.sprint = TUNE.sprintTime;
      if (it.type === 'slow') G.slow = TUNE.slowTime;
      if (it.type === 'shield') G.shield = true;
      G.stats.powers++;
      showBanner(P.name + '!', P.desc, 1.6);
      burstAt(it.x, it.y, P.color.base, 22, 280);
      Sound.power();
    }
  }

  // ------------------------------------------------------------------ input
  const keys = new Set();
  const stick = { active: false, id: null, bx: 0, by: 0, x: 0, y: 0 };
  const STICK_R = 46;

  function inputVector() {
    let x = 0, y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    if (x || y) { const m = Math.hypot(x, y); return { x: x / m, y: y / m, m: 1 }; }
    if (stick.active) {
      const dx = stick.x - stick.bx, dy = stick.y - stick.by, d = Math.hypot(dx, dy);
      if (d > 6) return { x: dx / d, y: dy / d, m: Math.min(1, (d - 6) / 22) };
    }
    return { x: 0, y: 0, m: 0 };
  }

  // The demo walker behind the title screen weaves but never doubles back.
  function botInput() {
    const a = -Math.PI / 2 + Math.sin(G.clock * 0.45) * 0.95 + Math.sin(G.clock * 1.25) * 0.3;
    return { x: Math.cos(a), y: Math.sin(a), m: 0.75 };
  }

  const muteBtn = () => ({ x: 36, y: L.top + 38, r: 20 });

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    Sound.init();
    const x = e.clientX, y = e.clientY, m = muteBtn();
    if (Math.hypot(x - m.x, y - m.y) < m.r + 8) { Sound.toggle(); return; }
    if (G.paused) { G.paused = false; return; }
    if (G.state === 'title') startGame();
    else if (G.state === 'dead') { if (G.deadT > 0.9) startGame(); else return; }
    Object.assign(stick, { active: true, id: e.pointerId, bx: x, by: y, x, y });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!stick.active || e.pointerId !== stick.id) return;
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.bx, dy = stick.y - stick.by, d = Math.hypot(dx, dy);
    if (d > STICK_R) { stick.bx += (dx / d) * (d - STICK_R); stick.by += (dy / d) * (d - STICK_R); } // the stick follows your thumb
  });
  const release = e => { if (stick.active && e.pointerId === stick.id) stick.active = false; Sound.init(); };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  ['touchstart', 'touchmove', 'touchend'].forEach(t => canvas.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('gesturestart', e => e.preventDefault());

  const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  window.addEventListener('keydown', e => {
    Sound.init();
    if (MOVE_KEYS.includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (G.paused) G.paused = false;
      if (G.state === 'title') startGame();
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (G.paused) G.paused = false;
      else if (G.state === 'title' || (G.state === 'dead' && G.deadT > 0.9)) startGame();
    } else if (e.code === 'KeyM') Sound.toggle();
    else if (e.code === 'KeyP' || e.code === 'Escape') { if (G.state === 'play') G.paused = !G.paused; }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); stick.active = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') G.paused = true; });
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 150));

  // ------------------------------------------------------------------ update
  function updatePlayer(dt, inp) {
    const p = G.player;
    if (p.dead) return;
    p.moving = inp.m > 0;
    // the more dominoes you carry, the faster you walk (eased, so a crate feels like a surge)
    const target = G.state === 'play' ? speedForStock(G.stock) : 1;
    p.speedMult += (target - p.speedMult) * (1 - Math.exp(-dt * 4));
    if (p.moving) {
      p.fx = inp.x; p.fy = inp.y;
      const sp = PLAYER_SPEED * p.speedMult * (G.sprint > 0 ? TUNE.sprintMult : 1) * inp.m;
      p.x += inp.x * sp * dt; p.y += inp.y * sp * dt;
      p.walk += dt * 14 * p.speedMult;
      if (G.sprint > 0 && Math.random() < dt * 30) addParticle({ x: p.x + rand(-6, 6), y: p.y + rand(-6, 6), life: 0.3, size: 3, color: C.gold, round: true });
      else if (p.speedMult > 1.1 && Math.random() < dt * 60 * (p.speedMult - 1)) {
        addParticle({ x: p.x - p.fx * 12 + rand(-7, 7), y: p.y - p.fy * 12 + rand(-7, 7), vx: -p.fx * 60, vy: -p.fy * 60, life: 0.3, size: 2.2, color: 'rgba(255,255,255,0.75)', round: true });
      }
    }
    layDominoes();
    if (G.state !== 'play') return;

    // making new dominoes: a bit faster while you stand still
    if (G.stock < TUNE.maxStock) {
      G.genProg += dt * (p.moving ? TUNE.genMoving : TUNE.genIdle);
      while (G.genProg >= 1) { G.genProg -= 1; G.stock++; }
    } else G.genProg = 0;
    if (G.tethered && G.stock < 1 && !G.seen.empty) {
      Sound.empty();
      hint('Out of dominoes! Stand still to make them faster.', 'empty', 4);
    }
    for (let i = G.items.length - 1; i >= 0; i--) {
      const it = G.items[i];
      if (Math.hypot(it.x - p.x, it.y - p.y) < PLAYER_R + 17) { G.items.splice(i, 1); collect(it); }
    }
  }

  function update(dtReal) {
    G.clock += dtReal;
    if (G.timeScale < 1) G.timeScale = Math.min(1, G.timeScale + dtReal * 1.1);
    const dt = dtReal * G.timeScale;
    if (G.banner) { G.banner.t += dtReal; if (G.banner.t > G.banner.life) G.banner = null; }
    if (G.hint) { G.hint.t += dtReal; if (G.hint.t > G.hint.life) G.hint = null; }
    G.shake *= Math.exp(-dtReal * 11);
    G.flash = Math.max(0, G.flash - dtReal * 1.6);
    if (G.paused) return;

    if (G.state === 'play') {
      G.t += dt;
      if (G.sprint > 0) G.sprint = Math.max(0, G.sprint - dt);
      if (G.slow > 0) G.slow = Math.max(0, G.slow - dt);
      updatePlayer(dt, inputVector());
      updateChain(dt);
      ensureItems();
      if (G.chainOn && chainMult() >= G.nextFaster) {
        showBanner('FASTER!', 'The chain now falls x' + G.nextFaster.toFixed(1) + ' as fast');
        G.nextFaster += 0.5;
        Sound.faster();
      }
      if (G.state === 'play' && G.chainOn && G.t > 8 && lead() <= 5) hint('The chain is close! Grab crates for +25 dominoes.', 'close', 4);
    } else if (G.state === 'title') {
      updatePlayer(dt, botInput());
      updateChain(dt);
    } else if (G.state === 'dead') {
      G.deadT += dtReal;
      settleChain(dt);
    }

    // camera follows, looking a little ahead of where you walk. When the falling chain gets
    // close it zooms out and leans toward it, so you can watch it coming.
    const p = G.player;
    const look = p.moving && !p.dead ? 55 : 0;
    let tx = p.x + p.fx * look, ty = p.y + p.fy * look, tz = 1;
    if (G.chainOn && G.front >= 0 && G.state !== 'dead') {
      const f = G.doms[G.front], d = Math.hypot(f.x - p.x, f.y - p.y);
      const near = clamp((700 - d) / 300, 0, 1);
      const half = Math.min(L.W, L.H - L.top - L.bottom - 260) / 2;
      tz = lerp(1, clamp(half / (d * 0.7 + 50) / L.zoom, 0.6, 1), near);
      tx = lerp(tx, lerp(p.x, f.x, 0.3), near);
      ty = lerp(ty, lerp(p.y, f.y, 0.3), near);
    }
    const k = 1 - Math.exp(-dtReal * 5);
    G.cam.x += (tx - G.cam.x) * k;
    G.cam.y += (ty - G.cam.y) * k;
    G.camZoom += (tz - G.camZoom) * (1 - Math.exp(-dtReal * 2.5));

    for (let i = G.particles.length - 1; i >= 0; i--) {
      const q = G.particles[i];
      q.life -= dt;
      if (q.life <= 0) { G.particles.splice(i, 1); continue; }
      const f = Math.exp(-q.drag * dt);
      q.vx *= f; q.vy = q.vy * f + q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.spin * dt;
    }
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const t = G.texts[i];
      t.t += dtReal; t.y -= 30 * dtReal;
      if (t.t > t.life) G.texts.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ drawing: world
  const PIP_SPOTS = { C: [0, 0], TL: [-1, -1], TR: [1, -1], ML: [-1, 0], MR: [1, 0], BL: [-1, 1], BR: [1, 1] };
  const PIP_LAYOUT = [[], ['C'], ['TL', 'BR'], ['TL', 'C', 'BR'], ['TL', 'TR', 'BL', 'BR'], ['TL', 'TR', 'C', 'BL', 'BR'], ['TL', 'TR', 'ML', 'MR', 'BL', 'BR']];

  function drawPips(cx, cy, size, n, color) {
    const o = size * 0.26, r = Math.max(0.8, size * 0.095);
    ctx.fillStyle = color;
    for (const key of PIP_LAYOUT[n]) {
      const s = PIP_SPOTS[key];
      ctx.beginPath(); ctx.arc(cx + s[0] * o, cy + s[1] * o, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function view() {
    const z = L.zoom * G.camZoom, hw = L.W / 2 / z + 60, hh = L.H / 2 / z + 60;
    return { x0: G.cam.x - hw, y0: G.cam.y - hh, x1: G.cam.x + hw, y1: G.cam.y + hh };
  }

  function drawGround(v) {
    ctx.fillStyle = C.ground;
    ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    const T = 160;
    ctx.fillStyle = C.ground2;
    for (let i = Math.floor(v.x0 / T); i <= Math.floor(v.x1 / T); i++) {
      for (let j = Math.floor(v.y0 / T); j <= Math.floor(v.y1 / T); j++) if ((i + j) & 1) ctx.fillRect(i * T, j * T, T, T);
    }
    ctx.fillStyle = C.dot;
    const S = 40;
    for (let x = Math.floor(v.x0 / S) * S; x <= v.x1; x += S) {
      for (let y = Math.floor(v.y0 / S) * S; y <= v.y1; y += S) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }

  // One domino of your line, seen from above: a thin bar while it stands, a full tile once it has fallen.
  function drawDom(d) {
    const P = DOMINO_COLORS[d.color];
    const th = d.state === 0 ? 0 : clamp(d.prog / 1.6, 0, 1);
    const a = th * th * Math.PI / 2, sn = Math.sin(a), cn = Math.cos(a);
    const face = DOM_H * sn, len = face + DOM_T * cn, rad = DOM_T * 0.45, A = DOM_W;
    const pop = d.state === 0 ? easeOutBack(clamp((G.clock - d.born) / 0.18, 0, 1)) : 1;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(Math.atan2(d.dy, d.dx));
    if (pop < 1) ctx.scale(pop, pop);
    if (d.state !== 2) { ctx.fillStyle = 'rgba(4,6,28,0.32)'; rr(ctx, 2, -A / 2 + 3, len + DOM_H * 0.3 * cn, A, rad); ctx.fill(); }
    ctx.fillStyle = P.dark; rr(ctx, 0, -A / 2, len, A, rad); ctx.fill();
    if (face > 1) {
      ctx.globalAlpha = 0.35 + 0.65 * sn;
      ctx.fillStyle = P.base; rr(ctx, 0, -A / 2, face, A, rad); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (DOM_T * cn > 0.6) { ctx.fillStyle = P.light; rr(ctx, face, -A / 2, DOM_T * cn, A, rad); ctx.fill(); }
    if (sn > 0.75) {
      ctx.globalAlpha = (sn - 0.75) / 0.25;
      ctx.strokeStyle = P.dark; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(face / 2, -A * 0.32); ctx.lineTo(face / 2, A * 0.32); ctx.stroke();
      const hs = Math.min(face / 2, A);
      drawPips(face * 0.25, 0, hs, d.pips[0], '#fff');
      drawPips(face * 0.75, 0, hs, d.pips[1], '#fff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawDominoes(v) {
    const start = Math.max(0, G.doms.length - 1600);
    const inView = d => d.x > v.x0 && d.x < v.x1 && d.y > v.y0 && d.y < v.y1;
    for (let i = start; i < G.doms.length; i++) { const d = G.doms[i]; if (d.state === 2 && inView(d)) drawDom(d); }
    for (let i = Math.max(start, G.minStanding); i < G.doms.length; i++) { const d = G.doms[i]; if (d.state !== 2 && inView(d)) drawDom(d); }
  }

  // Red dashed links show where the chain will jump across your line.
  function drawShortcuts() {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -G.clock * 20;
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.danger;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(G.clock * 8);
    for (let j = G.minStanding; j < G.doms.length; j++) {
      const d = G.doms[j];
      if (d.hitBy < 0 || d.state !== 0) continue;
      const o = G.doms[d.hitBy];
      if (o.state !== 0) continue;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(d.x, d.y, 11, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawPowerIcon(type, s) {
    ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink;
    if (type === 'sprint') {
      ctx.beginPath();
      ctx.moveTo(0.12 * s, -0.5 * s); ctx.lineTo(-0.28 * s, 0.08 * s); ctx.lineTo(-0.02 * s, 0.08 * s);
      ctx.lineTo(-0.12 * s, 0.5 * s); ctx.lineTo(0.28 * s, -0.1 * s); ctx.lineTo(0.02 * s, -0.1 * s); ctx.closePath(); ctx.fill();
    } else if (type === 'slow') {
      ctx.lineWidth = 0.12 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 0.4 * s, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -0.24 * s); ctx.moveTo(0, 0); ctx.lineTo(0.18 * s, 0.06 * s); ctx.stroke();
    } else if (type === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -0.48 * s); ctx.lineTo(0.38 * s, -0.32 * s); ctx.lineTo(0.34 * s, 0.1 * s);
      ctx.quadraticCurveTo(0.2 * s, 0.38 * s, 0, 0.5 * s); ctx.quadraticCurveTo(-0.2 * s, 0.38 * s, -0.34 * s, 0.1 * s);
      ctx.lineTo(-0.38 * s, -0.32 * s); ctx.closePath(); ctx.fill();
    }
  }

  function drawItems(v) {
    for (const it of G.items) {
      if (it.x < v.x0 || it.x > v.x1 || it.y < v.y0 || it.y > v.y1) continue;
      const bob = 1 + Math.sin(G.clock * 3 + it.t) * 0.05;
      ctx.save();
      ctx.translate(it.x, it.y);
      if (it.type === 'crate') {
        ctx.rotate(it.rot);
        ctx.scale(bob, bob);
        const s = 16;
        ctx.fillStyle = 'rgba(4,6,28,0.35)'; rr(ctx, -s + 3, -s + 5, s * 2, s * 2, 4); ctx.fill();
        ctx.fillStyle = C.wood; rr(ctx, -s, -s, s * 2, s * 2, 4); ctx.fill();
        ctx.strokeStyle = C.woodDark; ctx.lineWidth = 2.5; rr(ctx, -s + 1.25, -s + 1.25, s * 2 - 2.5, s * 2 - 2.5, 3.5); ctx.stroke();
        ctx.lineWidth = 2; ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.moveTo(-s + 4, -s + 4); ctx.lineTo(s - 4, s - 4); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.rotate(-it.rot);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '15px ' + FONT_DISPLAY; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = C.ink;
        ctx.strokeText('+' + TUNE.crate, 0, 1); ctx.fillStyle = '#fff'; ctx.fillText('+' + TUNE.crate, 0, 1);
      } else {
        const P = POWERS[it.type].color;
        const ring = mod(G.clock + it.t, 1.2) / 1.2;
        ctx.strokeStyle = P.base; ctx.globalAlpha = (1 - ring) * 0.8; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 17 + ring * 14, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.scale(bob, bob);
        ctx.fillStyle = 'rgba(4,6,28,0.35)'; ctx.beginPath(); ctx.arc(2, 4, 17, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = P.dark; ctx.beginPath(); ctx.arc(0, 2, 17, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = P.base; ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
        drawPowerIcon(it.type, 20);
      }
      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = G.player, R = PLAYER_R;
    if (p.dead) { // flattened under the last domino
      ctx.fillStyle = C.playerShade;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, R * 1.5, R * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.player;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, R * 1.35, R * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const step = p.moving ? Math.abs(Math.sin(p.walk)) : 0;
    ctx.fillStyle = 'rgba(4,6,28,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 5, R * 0.95, R * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    if (G.shield) {
      ctx.strokeStyle = POWERS.shield.color.light; ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(G.clock * 5);
      ctx.beginPath(); ctx.arc(p.x, p.y, R + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(p.x, p.y - step * 3);
    const sq = 1 + step * 0.06;
    ctx.scale(1 / sq, sq);
    const grd = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.55, C.player); grd.addColorStop(1, C.playerShade);
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(110,70,20,0.4)'; ctx.stroke();
    const lx = p.fx * R * 0.3, ly = p.fy * R * 0.3;
    const blink = mod(G.clock, 3.4) < 0.1;
    for (const s of [-1, 1]) {
      // eyes sit side by side across the way you're facing
      const ex = lx - p.fy * s * R * 0.32, ey = ly + p.fx * s * R * 0.32;
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(ex, ey, blink ? R * 0.05 : R * 0.13, 0, Math.PI * 2); ctx.fill();
      if (!blink) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - R * 0.04, ey - R * 0.05, R * 0.045, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
    // pocket empty: a ring above you fills up while the next domino is being made
    if (G.state === 'play' && G.stock < 1) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(p.x, p.y - R - 12, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = C.gold;
      ctx.beginPath(); ctx.arc(p.x, p.y - R - 12, 6, -Math.PI / 2, -Math.PI / 2 + G.genProg * Math.PI * 2); ctx.stroke();
    }
  }

  function drawParticles() {
    for (const q of G.particles) {
      ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
      ctx.fillStyle = q.color;
      if (q.round) { ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
  }

  function outlined(text, x, y, size, fill, lw) {
    ctx.font = size + 'px ' + FONT_DISPLAY;
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw || size * 0.22;
    ctx.strokeStyle = C.ink;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  function drawTexts() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of G.texts) {
      const k = t.t / t.life;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const s = easeOutBack(clamp(t.t / 0.18, 0, 1));
      ctx.save(); ctx.translate(t.x, t.y); ctx.scale(s, s);
      outlined(t.text, 0, 0, t.size, t.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ drawing: HUD + screens
  function worldToScreen(x, y) { const z = L.zoom * G.camZoom; return { x: (x - G.cam.x) * z + L.W / 2, y: (y - G.cam.y) * z + L.H / 2 }; }
  function leadColor(n) { return n > 14 ? DOMINO_COLORS[3] : n > 6 ? DOMINO_COLORS[2] : DOMINO_COLORS[0]; }
  function speedColor(m) { return m < 1.5 ? DOMINO_COLORS[3] : m < 2 ? DOMINO_COLORS[2] : m < 2.5 ? DOMINO_COLORS[1] : m < 3 ? DOMINO_COLORS[0] : DOMINO_COLORS[6]; }

  function drawMute() {
    const m = muteBtn();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(m.x - 2, m.y);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(-3, -4); ctx.lineTo(3, -9); ctx.lineTo(3, 9); ctx.lineTo(-3, 4); ctx.lineTo(-7, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    if (Sound.muted) { ctx.beginPath(); ctx.moveTo(7, -4); ctx.lineTo(13, 4); ctx.moveTo(13, -4); ctx.lineTo(7, 4); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(4, 0, 6, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(4, 0, 10, -0.9, 0.9); ctx.stroke(); }
    ctx.restore();
  }

  function drawHUD() {
    const W = L.W, top = L.top;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const n = lead();

    // danger: red edges when the chain is right behind you
    if (G.state === 'play' && G.chainOn && n <= 6) {
      const a = (1 - n / 7) * (0.55 + 0.45 * Math.sin(G.clock * 10));
      const g = ctx.createRadialGradient(W / 2, L.H / 2, Math.min(W, L.H) * 0.3, W / 2, L.H / 2, Math.max(W, L.H) * 0.75);
      g.addColorStop(0, 'rgba(255,40,70,0)'); g.addColorStop(1, 'rgba(255,40,70,' + 0.5 * a + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, L.H);
    }

    // score: dominoes laid
    const score = G.state === 'dead' && G.final ? G.final.score : G.laid;
    ctx.font = '46px ' + FONT_DISPLAY;
    ctx.fillStyle = 'rgba(4,6,28,0.35)'; ctx.fillText(String(score), W / 2, top + 46);
    ctx.fillStyle = '#fff'; ctx.fillText(String(score), W / 2, top + 42);
    ctx.font = '800 11px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText(G.best > 0 ? 'DOMINOES  ·  BEST ' + G.best : 'DOMINOES', W / 2, top + 74);

    // lead: how many standing dominoes are left between the chain and you
    const bw = Math.min(170, W * 0.42), bx = W / 2 - bw / 2, by = top + 90;
    const col = leadColor(n);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, bx, by, bw, 10, 5); ctx.fill();
    ctx.fillStyle = col.base; rr(ctx, bx, by, Math.max(10, bw * clamp(n / TUNE.leash, 0, 1)), 10, 5); ctx.fill();
    ctx.font = '900 11px ' + FONT_UI;
    const leadText = G.chainOn ? 'LEAD ' + Math.max(0, n) : 'CHAIN STARTS IN ' + Math.max(0, G.chainDelay).toFixed(1);
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(14,18,60,0.85)'; ctx.strokeText(leadText, W / 2, by + 24);
    ctx.fillStyle = col.light; ctx.fillText(leadText, W / 2, by + 24);

    // chain speed (right)
    const m = chainMult(), label = 'x' + m.toFixed(1);
    ctx.font = '21px ' + FONT_DISPLAY;
    const pw = ctx.measureText(label).width + 26, ph = 36, px = W - 16 - pw, py = top + 20;
    const sc = speedColor(m);
    ctx.fillStyle = sc.dark; rr(ctx, px, py + 4, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = sc.base; rr(ctx, px, py, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, px + pw / 2, py + ph / 2 + 1);
    ctx.font = '900 9px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText('CHAIN', px + pw / 2, py + ph + 14);

    drawStock();
    drawPowerChips();
    drawItemArrows();
    drawFrontArrow();

    if (G.hint && G.state === 'play') {
      const h = G.hint, k = h.t / h.life;
      ctx.globalAlpha = k < 0.08 ? k / 0.08 : k > 0.85 ? (1 - k) / 0.15 : 1;
      ctx.font = '800 14px ' + FONT_UI;
      const lines = wrap(h.text, Math.min(W - 48, 320));
      const y0 = L.H - L.bottom - 160 - (lines.length - 1) * 18;
      const wmax = Math.max(...lines.map(s => ctx.measureText(s).width));
      ctx.fillStyle = 'rgba(9,12,42,0.72)';
      rr(ctx, W / 2 - wmax / 2 - 14, y0 - 16, wmax + 28, lines.length * 18 + 14, 12); ctx.fill();
      ctx.fillStyle = '#fff';
      lines.forEach((s, i) => ctx.fillText(s, W / 2, y0 + i * 18));
      ctx.globalAlpha = 1;
    }

    if (stick.active && G.state === 'play') {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.arc(stick.bx, stick.by, STICK_R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath(); ctx.arc(stick.x, stick.y, 20, 0, Math.PI * 2); ctx.fill();
    }
  }

  function wrap(text, maxW) {
    const words = text.split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  // Your pocket: how many dominoes you can lay before you have to wait for new ones.
  function drawStock() {
    const W = L.W, cy = L.H - L.bottom - 58;
    const empty = G.stock < 1 && G.state === 'play';
    const w = 222, h = 58, x = W / 2 - w / 2, y = cy - h / 2;
    ctx.fillStyle = empty ? '#b8283f' : C.ivoryDark; rr(ctx, x, y + 6, w, h, 20); ctx.fill();
    ctx.fillStyle = empty ? (Math.sin(G.clock * 8) > 0 ? '#ff5d72' : '#f0435c') : C.ivory; rr(ctx, x, y, w, h, 20); ctx.fill();
    // a little domino with a ring around it that fills while the next one is being made
    const ix = x + 32, iy = cy;
    ctx.lineWidth = 4;
    ctx.strokeStyle = empty ? 'rgba(255,255,255,0.35)' : 'rgba(27,22,53,0.12)';
    ctx.beginPath(); ctx.arc(ix, iy, 19, 0, Math.PI * 2); ctx.stroke();
    if (G.genProg > 0) {
      ctx.strokeStyle = empty ? '#fff' : DOMINO_COLORS[3].base;
      ctx.beginPath(); ctx.arc(ix, iy, 19, -Math.PI / 2, -Math.PI / 2 + G.genProg * Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = C.ink; rr(ctx, ix - 7, iy - 13, 14, 26, 3.5); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ix - 4, iy); ctx.lineTo(ix + 4, iy); ctx.stroke();
    drawPips(ix, iy - 6.5, 12, 2, '#fff'); drawPips(ix, iy + 6.5, 12, 1, '#fff');
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '30px ' + FONT_DISPLAY; ctx.fillStyle = empty ? '#fff' : C.ink;
    ctx.fillText(String(Math.floor(G.stock)), x + 62, cy - 4);
    ctx.font = '900 9px ' + FONT_UI; ctx.fillStyle = empty ? 'rgba(255,255,255,0.9)' : 'rgba(27,22,53,0.55)';
    const label = empty ? 'STAND STILL!' : G.sprint > 0 ? 'SPRINT: FREE' : G.player.moving ? 'IN YOUR POCKET' : 'MAKING FASTER';
    ctx.fillText(label, x + 63, cy + 16);
    // walking speed, which grows with the pocket
    const spd = G.player.speedMult * (G.sprint > 0 ? TUNE.sprintMult : 1), sx = x + w - 30;
    ctx.textAlign = 'center';
    ctx.strokeStyle = empty ? 'rgba(255,255,255,0.35)' : 'rgba(27,22,53,0.12)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx - 28, y + 12); ctx.lineTo(sx - 28, y + h - 12); ctx.stroke();
    ctx.font = '20px ' + FONT_DISPLAY;
    ctx.fillStyle = empty ? '#fff' : spd > 1.15 ? DOMINO_COLORS[3].dark : C.ink;
    ctx.fillText('x' + spd.toFixed(1), sx, cy - 4);
    ctx.font = '900 9px ' + FONT_UI; ctx.fillStyle = empty ? 'rgba(255,255,255,0.9)' : 'rgba(27,22,53,0.55)';
    ctx.fillText('SPEED', sx, cy + 16);
  }

  function drawPowerChips() {
    const chips = [];
    if (G.sprint > 0) chips.push(['sprint', G.sprint / TUNE.sprintTime]);
    if (G.slow > 0) chips.push(['slow', G.slow / TUNE.slowTime]);
    if (G.shield) chips.push(['shield', 1]);
    const y = L.H - L.bottom - 58 - 58;
    chips.forEach((c, i) => {
      const x = L.W / 2 + (i - (chips.length - 1) / 2) * 46;
      const P = POWERS[c[0]].color;
      ctx.fillStyle = 'rgba(9,12,42,0.6)'; ctx.beginPath(); ctx.arc(x, y, 19, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.base; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = P.light; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + c[1] * Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(x, y); drawPowerIcon(c[0], 17); ctx.restore();
    });
  }

  // Where an off-screen point meets the edge of the play area (inside the HUD), or null if it's on screen.
  function edgePoint(sx, sy) {
    const m = 26, x0 = m, x1 = L.W - m, y0 = L.top + 140, y1 = L.H - L.bottom - 150;
    if (sx > x0 && sx < x1 && sy > y0 && sy < y1) return null;
    const cx = L.W / 2, cy = L.H / 2, dx = sx - cx, dy = sy - cy;
    const k = Math.min(Math.abs(((dx > 0 ? x1 : x0) - cx) / (dx || 1e-6)), Math.abs(((dy > 0 ? y1 : y0) - cy) / (dy || 1e-6)));
    return { x: cx + dx * k, y: cy + dy * k, ang: Math.atan2(dy, dx) };
  }

  // Small markers at the screen edge point to the nearest crates and power-ups.
  function drawItemArrows() {
    if (G.state !== 'play') return;
    const p = G.player;
    const near = G.items.map(it => ({ it, d: Math.hypot(it.x - p.x, it.y - p.y) }))
      .filter(o => o.d < 1500).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const { it, d } of near) {
      const s = worldToScreen(it.x, it.y), e = edgePoint(s.x, s.y);
      if (!e) continue;
      ctx.globalAlpha = clamp(1.3 - d / 1500, 0.45, 1);
      ctx.save();
      ctx.translate(e.x, e.y);
      const col = it.type === 'crate' ? C.wood : POWERS[it.type].color.base;
      ctx.save(); ctx.rotate(e.ang); ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(12, -6); ctx.lineTo(12, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (it.type === 'crate') {
        ctx.fillStyle = C.wood; rr(ctx, -9, -9, 18, 18, 3); ctx.fill();
        ctx.strokeStyle = C.woodDark; ctx.lineWidth = 2; rr(ctx, -8, -8, 16, 16, 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(5, 5); ctx.stroke();
      } else {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        drawPowerIcon(it.type, 12);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // When the falling chain is off screen, an arrow at the edge points to it.
  function drawFrontArrow() {
    if (!G.chainOn || G.state !== 'play' || G.front < 0) return;
    const d = G.doms[G.front];
    const s = worldToScreen(d.x, d.y), e = edgePoint(s.x, s.y);
    if (!e) return;
    const ax = e.x, ay = e.y, ang = e.ang;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = C.danger;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = '900 10px ' + FONT_UI; ctx.fillStyle = '#ffb3c0';
    ctx.fillText('CHAIN', ax - Math.cos(ang) * 24, ay - Math.sin(ang) * 24);
  }

  function drawBanner() {
    const b = G.banner, k = b.t / b.life;
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
    ctx.translate(L.W / 2, L.H * 0.3);
    const s = easeOutBack(clamp(b.t / 0.25, 0, 1));
    ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const size = Math.min(54, L.W * 0.13);
    outlined(b.text, 0, 0, size, C.gold);
    if (b.sub) {
      ctx.font = '900 15px ' + FONT_UI;
      ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.strokeText(b.sub, 0, size * 0.75);
      ctx.fillStyle = '#fff'; ctx.fillText(b.sub, 0, size * 0.75);
    }
    ctx.restore();
  }

  // Title letters tip over one after another, like a chain of dominoes.
  function drawTitleWord(word, cx, baseY, size, offset) {
    ctx.font = size + 'px ' + FONT_DISPLAY;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const chars = word.split('');
    const widths = chars.map(ch => ctx.measureText(ch).width);
    const gap = size * 0.03;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    let x = cx - total / 2;
    const depth = size * 0.07;
    chars.forEach((ch, i) => {
      const k = i + offset;
      const ph = mod(G.clock - 0.8 - k * 0.075, 3.2);
      const tilt = reduceMotion ? 0 : ph < 0.42 ? Math.sin((ph / 0.42) * Math.PI) * 0.32 : 0;
      const P = DOMINO_COLORS[k % DOMINO_COLORS.length];
      ctx.save();
      ctx.translate(x + widths[i], baseY);
      ctx.rotate(tilt);
      const lx = -widths[i] / 2;
      ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = C.ink;
      ctx.strokeText(ch, lx, depth);
      ctx.strokeText(ch, lx, 0);
      ctx.fillStyle = P.dark; ctx.fillText(ch, lx, depth);
      ctx.fillStyle = P.base; ctx.fillText(ch, lx, 0);
      ctx.restore();
      x += widths[i] + gap;
    });
  }

  function playButton(cx, cy, label) {
    const pulse = reduceMotion ? 1 : 1 + Math.sin(G.clock * 4) * 0.035;
    const w = 196, h = 60;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(pulse, pulse);
    ctx.fillStyle = C.ivoryDark; rr(ctx, -w / 2, -h / 2 + 6, w, h, 20); ctx.fill();
    ctx.fillStyle = C.ivory; rr(ctx, -w / 2, -h / 2, w, h, 20); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '30px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(9,12,42,0.55)';
    ctx.fillRect(0, 0, L.W, L.H);
    const size = Math.round(Math.min(L.W * 0.2, 92));
    const y1 = L.top + Math.max(120, L.H * 0.22);
    drawTitleWord('KNOCK', L.W / 2, y1, size, 0);
    drawTitleWord('OFF', L.W / 2, y1 + size * 1.02, size, 5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.round(clamp(size * 0.21, 15, 19)) + 'px ' + FONT_UI;
    ctx.fillStyle = '#fff';
    ctx.fillText('Lay dominoes. Outrun the chain.', L.W / 2, y1 + size * 1.55);
    const lines = [
      'Every step drops a domino behind you.',
      'Your line topples after you, faster and faster.',
      'The more dominoes you carry, the faster you run.',
      'Crates give +25.',
    ];
    ctx.font = '800 13px ' + FONT_UI; ctx.fillStyle = C.dim;
    lines.forEach((s, i) => ctx.fillText(s, L.W / 2, y1 + size * 1.55 + 30 + i * 20));
    const by = L.H - L.bottom - 120;
    playButton(L.W / 2, by, 'PLAY');
    ctx.font = '800 12px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText('Drag anywhere to walk  ·  arrow keys on a computer', L.W / 2, by + 62);
    if (G.best > 0) {
      ctx.font = '900 13px ' + FONT_UI; ctx.fillStyle = C.gold;
      ctx.fillText('BEST  ' + G.best, L.W / 2, L.top + 40);
    }
  }

  // The results card is a big ivory domino: score on one half, the rest on the other.
  function drawGameOver() {
    const a = clamp((G.deadT - 0.45) / 0.35, 0, 1);
    if (a <= 0 || !G.final) return;
    ctx.fillStyle = 'rgba(8,10,35,' + 0.62 * a + ')';
    ctx.fillRect(0, 0, L.W, L.H);
    const pw = Math.min(320, L.W - 40), ph = 276;
    const px = (L.W - pw) / 2, py = L.H / 2 - ph / 2 - 20 + (1 - easeOutCubic(a)) * 50;
    const cx = L.W / 2;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = C.ivoryDark; rr(ctx, px, py + 9, pw, ph, 26); ctx.fill();
    ctx.fillStyle = C.ivory; rr(ctx, px, py, pw, ph, 26); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '32px ' + FONT_DISPLAY; ctx.fillStyle = '#e8394f';
    ctx.fillText('KNOCKED OFF!', cx, py + 42);
    ctx.font = '900 11px ' + FONT_UI; ctx.fillStyle = 'rgba(27,22,53,0.5)';
    ctx.fillText('DOMINOES LAID', cx, py + 76);
    ctx.font = '56px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText(String(G.final.score), cx, py + 114);
    const dy = py + 150;
    ctx.strokeStyle = 'rgba(27,22,53,0.18)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px + 26, dy); ctx.lineTo(px + pw - 26, dy); ctx.stroke();
    ctx.fillStyle = '#c9a24a'; ctx.beginPath(); ctx.arc(cx, dy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2d98a'; ctx.beginPath(); ctx.arc(cx - 1.5, dy - 1.5, 2.2, 0, Math.PI * 2); ctx.fill();
    if (G.newBest) {
      ctx.fillStyle = C.gold; rr(ctx, cx - 62, dy + 18, 124, 30, 15); ctx.fill();
      ctx.font = '18px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText('NEW BEST!', cx, dy + 34);
    } else {
      ctx.font = '22px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText('BEST  ' + G.best, cx, dy + 33);
    }
    ctx.font = '800 13px ' + FONT_UI; ctx.fillStyle = 'rgba(27,22,53,0.62)';
    ctx.fillText(G.final.time.toFixed(1) + ' s  ·  chain reached x' + G.final.speed.toFixed(1), cx, dy + 70);
    ctx.fillText(G.stats.crates + ' crates  ·  ' + G.stats.powers + ' power-ups', cx, dy + 92);
    ctx.restore();
    if (G.deadT > 0.9) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(G.clock * 5);
      ctx.font = '900 15px ' + FONT_UI; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText('TAP TO PLAY AGAIN', cx, py + ph + 44);
      ctx.globalAlpha = 1;
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,35,0.7)';
    ctx.fillRect(0, 0, L.W, L.H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    outlined('PAUSED', L.W / 2, L.H / 2 - 20, 48, '#fff');
    ctx.font = '800 15px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText('Tap to keep going', L.W / 2, L.H / 2 + 26);
  }

  function render() {
    let sx = 0, sy = 0;
    if (G.shake > 0.2) { const m = reduceMotion ? 0.25 : 1; sx = rand(-1, 1) * G.shake * m; sy = rand(-1, 1) * G.shake * m; }
    const z = L.zoom * G.camZoom * L.dpr;
    ctx.setTransform(z, 0, 0, z, L.dpr * (L.W / 2 + sx) - G.cam.x * z, L.dpr * (L.H / 2 + sy) - G.cam.y * z);
    const v = view();
    drawGround(v);
    drawItems(v);
    if (G.player.dead) drawPlayer();
    drawDominoes(v);
    if (G.state === 'play') drawShortcuts();
    if (!G.player.dead) drawPlayer();
    drawParticles();
    drawTexts();

    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    if (G.state !== 'title') drawHUD();
    drawMute();
    if (G.banner && G.state !== 'title') drawBanner();
    if (G.state === 'title') drawTitle();
    if (G.state === 'dead') drawGameOver();
    if (G.paused) drawPaused();
    if (G.flash > 0.01) { ctx.fillStyle = 'rgba(' + G.flashColor + ',' + G.flash * 0.6 + ')'; ctx.fillRect(0, 0, L.W, L.H); }
  }

  // ------------------------------------------------------------------ boot
  if (document.fonts && document.fonts.load) {
    document.fonts.load('40px "Lilita One"').catch(() => {});
    document.fonts.load('800 16px "Nunito"').catch(() => {});
  }
  layout();
  goTitle();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // handy in the browser console while tuning, e.g. knockOff.G.t = 60 jumps the chain to x2.4
  window.knockOff = { G, TUNE, start: startGame };
})();
