/*
 * Knock Off — prototype
 * Seen from above. You walk on an endless floor and lay a domino behind you with every step.
 * Your line topples after you, faster and faster. If the falling chain reaches the end of
 * your line, it knocks you off. The more dominoes you carry, the faster you walk.
 * Crates refill your pocket, coins buy upgrades and skins, perks and power-ups help you run.
 * Content (perks, missions, upgrades, skins) lives in data.js.
 * Plain <canvas>, no libraries, no build step.
 */
(function () {
  'use strict';
  const DATA = window.KNOCKOFF_DATA;

  // ------------------------------------------------------------------ helpers
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (a, m) => ((a % m) + m) % m;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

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
    genMoving: 1.3,        // dominoes you make per second while walking
    genIdle: 2.4,          // ... and while standing still
    maxStock: 50,          // how many dominoes your pocket holds (Deep Pockets perk and Big Pocket upgrade add more)
    speedMin: 0.8,         // walking speed with 1 domino in your pocket (x PLAYER_SPEED) ...
    speedMax: 1.45,        // ... and with speedFull or more. In between it grows evenly.
    speedFull: 50,
    // dominoes the chain topples per second, t = seconds played. It curves upward, so after
    // about 3-4 minutes it outruns even a full pocket and only boosts and power-ups keep you ahead.
    chainRate: t => 1.5 + 0.015 * t + 0.0002 * t * t,
    genGrow: t => Math.min(2.6, 1 + t / 150), // domino making speeds up over the run (x2 at 2.5 min, at most x2.6)
    crateGrow: t => Math.min(2, t / 60),      // extra crates in each new square of floor (+1 at 1 min, +2 from 2 min)
    boostGrow: t => Math.min(0.7, t / 250),   // extra boost pads in each new square of floor
    dropStart: 75,                   // supply drops: from 1:15, crates fall from the sky ahead of you ...
    dropEvery: t => clamp(12 - (t - 75) / 12, 3, 12), // ... every 12 s at first, down to every 3 s (from about 3:00)
    leash: 25,             // when you're more than this many dominoes ahead ...
    leashPull: 0.2,        // ... the chain falls this much faster per extra domino, so it stays on your heels
    crates: {              // crate sizes: dominoes inside, half the drawn size, how often, Rush meter gain,
                           // and the little speed surge grabbing one gives you (seconds, top speed)
      s: { value: 10, half: 12, weight: 0.55, rush: 0.1, surgeTime: 0.45, surgeMult: 1.35 },
      m: { value: 25, half: 16, weight: 0.33, rush: 0.18, surgeTime: 0.55, surgeMult: 1.55 },
      l: { value: 50, half: 21, weight: 0.12, rush: 0.3, surgeTime: 0.7, surgeMult: 1.8 },
    },
    sprintTime: 5, sprintMult: 1.5,  // sprint: faster, and the dominoes you lay are free
    slowTime: 6, slowMult: 0.5,      // slow-mo: the chain falls slower
    shieldPause: 2.5,      // shield: the chain stops this long when it would have caught you
    factoryTime: 8, factoryMult: 2,  // factory: dominoes are made this much faster, walking or standing
    chunk: 1000,           // the endless floor is filled with pickups one square of this size at a time
    cratesPerChunk: [1, 2], // crates in each square at the start (TUNE.crateGrow adds more later)
    boostChance: 0.8,      // boost pads in each square at the start (0.8 = 80% chance of one; TUNE.boostGrow adds more)
    boostTime: 1.1, boostMult: 4.5, // a boost pad launches you: up to 4.5x speed, easing off over 1.1 s
    boostCost: 0.1,        // a launch lays dominoes from your pocket and costs at least this share of what you carry
    prune: 3,              // the floor more than this many squares from the camera is forgotten (and made anew if you come back)
    powerChance: 0.18,     // chance a square holds a power-up
    coinLines: [0, 1],     // lines of coins in each square
    coinsPerLine: [4, 7],
    rushTime: 5,           // Domino Rush: seconds of free golden dominoes ...
    rushSpeed: 1.25,       // ... walking this much faster, and a coin for every third domino
    rushDecay: 0.04,       // the Rush meter empties this much per second
    rushCoin: 0.03,        // meter gained per coin (crates: see `crates`)
    rushPower: 0.15,       // meter gained per power-up
    perkFirst: 80,         // first perk choice after this many dominoes ...
    perkGap: 100, perkGapGrow: 25, // ... then after 100, 125, 150 more
    adCoins: 50,           // coins for watching an ad in the shop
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
  const GOLD_DOM = { base: '#ffcf4a', dark: '#c48f22', light: '#fff4b8', pip: '#ffffff' };
  const C = {
    ground: '#1d2b70', ground2: '#21317a', dot: 'rgba(255,255,255,0.06)',
    danger: '#ff3d5e', dim: 'rgba(255,255,255,0.62)', panel: 'rgba(9,12,42,0.6)',
    ink: '#1b1635', gold: '#ffd54a', goldDark: '#c98f1c',
    ivory: '#fbf7ee', ivoryDark: '#d3c8b0',
    wood: '#d4914f', woodDark: '#8f5a2a', woodLight: '#eab37c',
  };
  const POWERS = {
    sprint: { color: DOMINO_COLORS[2], name: 'SPRINT', desc: 'Faster, and dominoes are free' },
    slow: { color: DOMINO_COLORS[4], name: 'SLOW-MO', desc: 'The chain falls at half speed' },
    shield: { color: DOMINO_COLORS[5], name: 'SHIELD', desc: 'Survives one catch' },
    factory: { color: DOMINO_COLORS[1], name: 'FACTORY', desc: 'Dominoes are made twice as fast' },
  };
  const BOOST = DOMINO_COLORS[6];
  const ROOFS = [
    { base: '#e2574c', dark: '#b13d36' }, { base: '#4f8fe0', dark: '#3a6db0' }, { base: '#f2a33a', dark: '#c27a1f' },
    { base: '#3fb58a', dark: '#2a8a66' }, { base: '#9b6ee0', dark: '#7450b3' },
  ];
  const FLOWERS = ['#ffffff', '#ffb3c7', '#ffe88f', '#bea9ff'];

  // ------------------------------------------------------------------ save (one player, on this device)
  const SAVE_KEY = 'knockoff.save.v1';
  const missionDef = id => DATA.missions.find(m => m.id === id);
  function missionTarget(m) {
    const d = missionDef(m.id), n = d.tiers.length;
    return m.tier < n ? d.tiers[m.tier] : Math.round(d.tiers[n - 1] * Math.pow(1.5, m.tier - n + 1));
  }
  function newMission(exclude, save) {
    const id = pick(DATA.missions.map(d => d.id).filter(i => !exclude.includes(i)));
    return { id, tier: save.missionTier[id] || 0, progress: 0, pending: false };
  }
  function loadSave() {
    const s = Object.assign({
      coins: 0, best: store.get('knockoff.best', 0), muted: store.get('knockoff.muted', false),
      runs: 0, totalLaid: 0, upgrades: {}, runner: 'pip', set: 'rainbow', missionTier: {}, missions: [],
    }, store.get(SAVE_KEY, null) || {});
    s.upgrades = s.upgrades || {};
    s.missionTier = s.missionTier || {};
    s.owned = { runner: (s.owned && s.owned.runner) || ['pip'], set: (s.owned && s.owned.set) || ['rainbow'] };
    if (!DATA.runners.some(r => r.id === s.runner)) s.runner = 'pip';
    if (!DATA.sets.some(r => r.id === s.set)) s.set = 'rainbow';
    s.missions = (Array.isArray(s.missions) ? s.missions : []).filter(m => m && missionDef(m.id)).slice(0, 3);
    while (s.missions.length < 3) s.missions.push(newMission(s.missions.map(m => m.id), s));
    return s;
  }
  let SAVE = loadSave();
  const persist = () => store.set(SAVE_KEY, SAVE);
  const runnerDef = () => DATA.runners.find(r => r.id === SAVE.runner) || DATA.runners[0];
  const setDef = () => DATA.sets.find(r => r.id === SAVE.set) || DATA.sets[0];
  const setColors = set => (set || setDef()).colors || DOMINO_COLORS;

  // ------------------------------------------------------------------ sound (synthesised, no files)
  const Sound = (function () {
    let ac = null, out = null, noise = null;
    const VOL = 0.55;
    function init() {
      try {
        if (!ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ac = new AC();
          out = ac.createGain();
          out.gain.value = SAVE.muted ? 0 : VOL;
          out.connect(ac.destination);
          const len = Math.floor(ac.sampleRate * 0.5);
          noise = ac.createBuffer(1, len, ac.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ac.state === 'suspended') ac.resume();
      } catch (e) { ac = null; }
    }
    const ok = () => ac && !SAVE.muted && ac.state === 'running';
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
    const arp = (notes, gap, dur, vol, type) => { const t = now(); notes.forEach((f, i) => tone(t + i * gap, dur, f, f, vol, type)); };
    return {
      init,
      toggle() { SAVE.muted = !SAVE.muted; persist(); if (out) out.gain.value = SAVE.muted ? 0 : VOL; },
      // the domino click; louder the closer the chain is to you
      clack(vol, pitch) { if (!ok() || vol < 0.02) return; pitch = pitch || rand(0.9, 1.15); const t = now(); burst(t, 0.03, 3100 * pitch, 5, 0.5 * vol); tone(t, 0.045, 1050 * pitch, 600 * pitch, 0.14 * vol, 'triangle'); },
      place() { if (ok()) tone(now(), 0.03, 700, 620, 0.025, 'sine'); },
      coin() { if (!ok()) return; const t = now(); tone(t, 0.05, 1568, 1760, 0.05, 'square'); tone(t + 0.04, 0.08, 2093, 2093, 0.04, 'square'); },
      crate() { if (!ok()) return; burst(now(), 0.08, 900, 1.5, 0.5); arp([523, 784, 1047], 0.05, 0.12, 0.12, 'triangle'); },
      power() { if (ok()) arp([659, 784, 988, 1319], 0.06, 0.16, 0.12, 'square'); },
      rush() { if (!ok()) return; burst(now(), 0.4, 1200, 0.8, 0.5); arp([523, 659, 784, 1047, 1319, 1568, 2093], 0.04, 0.14, 0.1, 'square'); },
      perk() { if (ok()) arp([1047, 1319, 1568], 0.08, 0.3, 0.1, 'sine'); },
      mission() { if (ok()) arp([659, 784, 988, 1319, 1568], 0.07, 0.22, 0.11, 'triangle'); },
      buy() { if (!ok()) return; burst(now(), 0.06, 2500, 2, 0.4); arp([784, 988, 1319], 0.06, 0.12, 0.12, 'triangle'); },
      thud() { if (!ok()) return; const t = now(); burst(t, 0.12, 700, 1, 0.7, 'lowpass'); tone(t, 0.16, 150, 55, 0.35, 'sine'); },
      boost() { if (!ok()) return; const t = now(); burst(t, 0.4, 1400, 0.7, 0.5); tone(t, 0.3, 180, 900, 0.1, 'sawtooth'); tone(t + 0.02, 0.35, 300, 1400, 0.08, 'triangle'); },
      boing() { if (!ok()) return; const t = now(); tone(t, 0.12, 260, 620, 0.12, 'sine'); tone(t + 0.1, 0.18, 620, 300, 0.09, 'sine'); },
      bonk() { if (!ok()) return; const t = now(); burst(t, 0.08, 600, 2, 0.6, 'lowpass'); tone(t, 0.2, 520, 180, 0.15, 'square'); tone(t + 0.15, 0.3, 1500, 1400, 0.04, 'sine'); tone(t + 0.3, 0.3, 1700, 1600, 0.04, 'sine'); },
      click() { if (ok()) tone(now(), 0.04, 900, 700, 0.06, 'triangle'); },
      deny() { if (ok()) tone(now(), 0.14, 220, 150, 0.1, 'square'); },
      warn() { if (!ok()) return; const t = now(); tone(t, 0.12, 330, 300, 0.12, 'square'); tone(t + 0.13, 0.16, 247, 220, 0.12, 'square'); },
      empty() { if (ok()) tone(now(), 0.08, 200, 150, 0.08, 'square'); },
      faster() { if (ok()) arp([523, 659, 784, 1047], 0.07, 0.15, 0.12, 'triangle'); },
      saved() { if (!ok()) return; tone(now(), 0.3, 300, 900, 0.15, 'sine'); burst(now(), 0.2, 2000, 1, 0.4); },
      die() { if (!ok()) return; burst(now(), 0.45, 500, 0.7, 1, 'lowpass'); tone(now(), 0.5, 260, 40, 0.3, 'sawtooth'); },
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
    state: 'title',         // 'title' | 'shop' | 'play' | 'dead'
    paused: false,
    clock: 0,               // real seconds since load, for idle animations
    t: 0,                   // seconds into the current run
    doms: [],               // every domino of your line, oldest first
    falling: [],            // indexes of dominoes falling right now
    front: -1,              // newest domino the chain has reached
    minStanding: 0,         // oldest domino that may still be standing
    chainOn: false, chainDelay: 0, chainPause: 0,
    player: null, cam: { x: 0, y: 0 }, camZoom: 1,
    stock: 0, genProg: 0, tethered: false,
    mods: null,             // this run's modifiers (upgrades + runner + perks), see data.js
    run: null,              // this run's numbers: laid (the score), coins, crates, ...
    items: [], coins: [], chunks: new Set(),
    solids: [], decor: [], decorChunks: new Set(), pruneT: 0, // houses, trees, rocks / flowers, grass, pebbles
    launch: null,           // a boost pad's launch while it lasts
    surge: null,            // the little speed surge from grabbing a crate
    rings: [],              // expanding shockwave rings (launches, landings)
    dropT: 0,               // seconds to the next supply drop
    sprint: 0, slow: 0, shield: false, factory: 0,
    rush: 0, rushT: 0,      // Domino Rush meter (0..1) and time left while it's on
    perkLevels: {}, nextPerkAt: 0, choosing: null,
    particles: [], texts: [], toasts: [],
    banner: null, hint: null, seen: {},
    shake: 0, flash: 0, flashColor: '255,60,90', timeScale: 1,
    nextFaster: 1.5, deadT: 0, final: null, newBest: false, adUsed: false,
    shopTab: 'upgrades', ad: null, resetArm: 0, deny: null,
  };

  const demo = () => G.state === 'title' || G.state === 'shop'; // the walker behind the menus
  const lastDom = () => G.doms[G.doms.length - 1];
  const lead = () => G.doms.length - 1 - G.front;
  const chainMult = () => TUNE.chainRate(G.t) / TUNE.chainRate(0);
  const speedForStock = n => lerp(TUNE.speedMin, TUNE.speedMax, clamp(n / TUNE.speedFull, 0, 1));
  const maxStock = () => TUNE.maxStock + G.mods.maxStock;
  // dominoes made per second right now: grows over the run, more while standing still
  const makeRate = moving => TUNE.genGrow(G.t) * (G.factory > 0 ? TUNE.factoryMult : 1) *
    (moving ? TUNE.genMoving * G.mods.genMoving : TUNE.genIdle * G.mods.genIdle);

  function baseMods() {
    const m = { speed: 1, genIdle: 1, genMoving: 1, maxStock: 0, startStock: 0, magnet: 0, pickup: 1, powerTime: 1, powerChance: 1, freeEvery: 0, coinMult: 1, chainSlow: 1, rushGain: 1, rushTime: 0, shield: false };
    for (const u of DATA.upgrades) { const lv = SAVE.upgrades[u.id] || 0; if (lv) u.apply(m, lv); }
    const p = runnerDef().perk || {};
    if (p.speed) m.speed *= p.speed;
    if (p.pickup) m.pickup *= p.pickup;
    if (p.genMoving) m.genMoving *= p.genMoving;
    if (p.startStock) m.startStock += p.startStock;
    if (p.shield) m.shield = true;
    return m;
  }

  function newDom(x, y, dx, dy, i) {
    return { x, y, dx, dy, state: 0, prog: 0, passed: false, color: i % 7, pips: [randi(0, 6), randi(0, 6)], links: null, hitBy: -1, born: G.clock, gold: false };
  }

  function resetWorld() {
    const mods = baseMods();
    Object.assign(G, {
      doms: [], falling: [], front: -1, minStanding: 0,
      chainOn: false, chainDelay: TUNE.chainDelay, chainPause: 0,
      player: { x: 0, y: 0, fx: 0, fy: -1, moving: false, walk: 0, dead: false, speedMult: 1, ghosts: [], ghostT: 0, hop: 9, land: 9, dizzy: 0 },
      cam: { x: 0, y: -40 }, camZoom: 1,
      mods, stock: Math.min(TUNE.startStock + mods.startStock, TUNE.maxStock + mods.maxStock), genProg: 0, tethered: false,
      run: { laid: 0, coins: 0, crates: 0, bigCrates: 0, powers: 0, rushes: 0, perks: 0, boosts: 0 },
      items: [], coins: [], chunks: new Set(), sprint: 0, slow: 0, shield: mods.shield, factory: 0,
      solids: [], decor: [], decorChunks: new Set(), pruneT: 0, launch: null, surge: null, rings: [], dropT: 0,
      rush: 0, rushT: 0, perkLevels: {}, nextPerkAt: TUNE.perkFirst, choosing: null,
      particles: [], texts: [], banner: null, hint: null,
      t: 0, nextFaster: 1.5, timeScale: 1, deadT: 0, final: null, newBest: false, adUsed: false,
    });
    for (let k = TUNE.startLine; k >= 1; k--) G.doms.push(newDom(0, k * SP - 10, 0, -1, G.doms.length));
  }

  function startGame() {
    resetWorld();
    G.state = 'play';
    G.paused = false;
    for (const m of SAVE.missions) m.pending = false;
    G.toasts = [];
    hint('Drag anywhere to walk. You lay a domino with every step.', null, 4);
    Sound.click();
  }

  function goTitle() {
    resetWorld();
    G.state = 'title';
    G.paused = false;
    G.chainDelay = 0.6;
  }

  function openShop(tab) { G.state = 'shop'; G.shopTab = tab; G.resetArm = 0; Sound.click(); }

  // Coins, best score and mission progress are kept when a run ends (knocked off or quit).
  function endRun() {
    for (const m of SAVE.missions) {
      const d = missionDef(m.id);
      if (!m.pending && d.scope === 'total') m.progress += runStat(d.stat);
    }
    G.newBest = G.run.laid > SAVE.best;
    if (G.newBest) SAVE.best = G.run.laid;
    SAVE.coins += G.run.coins;
    SAVE.runs++;
    SAVE.totalLaid += G.run.laid;
    persist();
  }

  // ------------------------------------------------------------------ effects
  function addShake(n) { G.shake = Math.max(G.shake, n); }
  function addParticle(o) { if (G.particles.length < 400) G.particles.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 3, rot: 0, spin: 0, round: false }, o, { max: o.life })); }
  function addText(text, x, y, color, size, wobble) { G.texts.push({ text, x, y, color: color || '#fff', size: size || 18, t: 0, life: 1.1, wobble }); }
  function addRing(x, y, color, r, life) { G.rings.push({ x, y, color, r, t: 0, life }); }
  function puff(x, y, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), sp = speed * rand(0.7, 1);
      addParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.5), size: rand(3.5, 6), color: 'rgba(240,242,255,0.85)', round: true, drag: 6 });
    }
  }
  function showBanner(text, sub, life) { G.banner = { text, sub, t: 0, life: life || 1.4 }; }
  function toast(title, text, coins) { G.toasts.push({ title, text, coins, t: 0, life: 2.8 }); if (G.toasts.length > 3) G.toasts.splice(1, 1); }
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

  // ------------------------------------------------------------------ missions
  function runStat(stat) {
    if (stat === 'time') return G.t;
    if (stat === 'mult') return chainMult();
    return G.run[stat] || 0;
  }

  function missionValue(m) {
    const d = missionDef(m.id);
    const live = G.state === 'play' && !m.pending ? runStat(d.stat) : 0;
    return d.scope === 'total' ? m.progress + live : live;
  }

  function checkMissions() {
    SAVE.missions.forEach((m, i) => { if (!m.pending && missionValue(m) >= missionTarget(m)) completeMission(i); });
  }

  // A finished mission pays out right away and is replaced by a new one that starts counting next run.
  function completeMission(i) {
    const m = SAVE.missions[i], d = missionDef(m.id), reward = DATA.missionReward(m.tier);
    SAVE.coins += reward;
    SAVE.missionTier[m.id] = m.tier + 1;
    toast('MISSION DONE', d.text(missionTarget(m)), reward);
    const next = newMission(SAVE.missions.map(x => x.id), SAVE);
    next.pending = G.state === 'play';
    SAVE.missions[i] = next;
    Sound.mission();
    persist();
  }

  // ------------------------------------------------------------------ perks (pick 1 of 3 during a run)
  function maybeOfferPerk() {
    if (G.choosing || G.run.laid < G.nextPerkAt) return;
    const pool = DATA.perks.filter(p => (G.perkLevels[p.id] || 0) < p.max && !(p.shield && G.shield));
    if (!pool.length) { G.nextPerkAt = Infinity; return; }
    G.choosing = { options: shuffle(pool).slice(0, 3), t: 0 };
    stick.active = false;
    Sound.perk();
  }

  function choosePerk(p) {
    const lv = (G.perkLevels[p.id] || 0) + 1;
    G.perkLevels[p.id] = lv;
    p.apply(G.mods, lv);
    if (p.shield) G.shield = true;
    G.run.perks++;
    G.nextPerkAt = G.run.laid + TUNE.perkGap + TUNE.perkGapGrow * G.run.perks;
    G.choosing = null;
    addText(p.name.toUpperCase() + '!', G.player.x, G.player.y - 26, C.gold, 17);
    Sound.click();
  }

  // ------------------------------------------------------------------ Domino Rush (fever)
  function addRush(v) {
    if (G.state !== 'play' || G.rushT > 0) return;
    G.rush += v * G.mods.rushGain;
    if (G.rush >= 1) startRush();
  }

  function startRush() {
    G.rush = 0;
    G.rushT = TUNE.rushTime + G.mods.rushTime;
    G.run.rushes++;
    showBanner('DOMINO RUSH!', 'Free golden dominoes that drop coins', 1.8);
    burstAt(G.player.x, G.player.y, C.gold, 30, 320);
    Sound.rush();
  }

  // ------------------------------------------------------------------ laying dominoes
  function place(x, y) {
    const prev = lastDom();
    if (prev.state === 0) { prev.dx = (x - prev.x) / SP; prev.dy = (y - prev.y) / SP; }
    const j = G.doms.length;
    const d = newDom(x, y, (x - prev.x) / SP, (y - prev.y) / SP, j);
    G.doms.push(d);
    if (G.state === 'play') {
      G.run.laid++;
      if (G.rushT > 0) {
        d.gold = true;
        if (G.run.laid % 3 === 0) { G.run.coins += G.mods.coinMult; addParticle({ x, y, vy: -60, life: 0.5, size: 3, color: C.gold, round: true }); }
      }
    }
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
      let free = G.sprint > 0 || G.rushT > 0 || demo();
      if (!free && G.mods.freeEvery && (G.run.laid + 1) % G.mods.freeEvery === 0) free = true; // Thrifty perk
      if (!free && G.stock < 1) {
        const k = (SP - 0.01) / d;
        p.x = last.x + dx * k; p.y = last.y + dy * k;
        G.tethered = true;
        return;
      }
      if (!free && G.launch && G.stock < 1) free = true; // pocket ran dry mid-flight: keep flying
      if (!free) { G.stock--; if (G.launch) G.launch.paid++; }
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
    if (demo()) rate = 5.1 * (lead() > 7 ? 1.25 : 0.8); // the demo keeps the chain close behind
    else rate = (TUNE.chainRate(G.t) * G.mods.chainSlow + Math.max(0, lead() - TUNE.leash) * TUNE.leashPull) * (G.slow > 0 ? TUNE.slowMult : 1);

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
    if (demo()) { const s = G.state; resetWorld(); G.state = s; G.chainDelay = 0.6; return; }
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
    G.choosing = null;
    addShake(16); G.flash = 0.55; G.flashColor = '255,60,90';
    Sound.die(); vibrate(120);
    burstAt(p.x, p.y, runnerDef().body, 22, 300);
    G.final = { score: G.run.laid, time: G.t, speed: chainMult(), coins: G.run.coins };
    endRun();
  }

  // ------------------------------------------------------------------ the endless floor
  // It's filled one square (TUNE.chunk) at a time around the camera: scenery first, then pickups.
  // `full` is false behind the menus, where only flowers, grass and pebbles are added.
  function ensureWorld(full) {
    const S = TUNE.chunk, cx = Math.floor(G.cam.x / S), cy = Math.floor(G.cam.y / S);
    for (let i = cx - 2; i <= cx + 2; i++) {
      for (let j = cy - 2; j <= cy + 2; j++) {
        const key = i + ',' + j;
        if (!G.decorChunks.has(key)) { G.decorChunks.add(key); addDecor(i, j); }
        if (!full || G.chunks.has(key)) continue;
        G.chunks.add(key);
        addScenery(i, j);
        const n = randi(TUNE.cratesPerChunk[0], TUNE.cratesPerChunk[1]) + roll(TUNE.crateGrow(G.t));
        for (let k = 0; k < n; k++) addItem('crate', i, j);
        for (let k = roll(TUNE.boostChance + TUNE.boostGrow(G.t)); k > 0; k--) addItem('boost', i, j);
        if (Math.random() < TUNE.powerChance * G.mods.powerChance) addItem(pick(['sprint', 'slow', 'shield', 'factory']), i, j);
        const lines = randi(TUNE.coinLines[0], TUNE.coinLines[1]);
        for (let k = 0; k < lines; k++) addCoinLine(i, j);
      }
    }
  }

  // 2.3 -> 2 or 3 (3 with a 30% chance)
  const roll = x => Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);

  // Late in a run, crates (and some boost pads) fall from the sky ahead of you.
  function supplyDrop() {
    const p = G.player;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.atan2(p.fy, p.fx) + rand(-0.8, 0.8), d = rand(240, 420);
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (hitsSolid(x, y, 30)) continue;
      const boost = Math.random() < 0.25;
      G.items.push({ type: boost ? 'boost' : 'crate', x, y, ci: Math.floor(x / TUNE.chunk), cj: Math.floor(y / TUNE.chunk),
        t: rand(0, 6), rot: rand(-0.3, 0.3), size: boost ? null : Math.random() < 0.55 ? 'm' : 'l', fall: 0.9 });
      if (!G.seen.drops) { G.seen.drops = true; showBanner('SUPPLY DROPS!', 'Crates are falling ahead of you', 2); }
      return;
    }
  }

  // Forget squares far from the camera; if you come back they're filled anew.
  function pruneWorld() {
    const S = TUNE.chunk, cx = Math.floor(G.cam.x / S), cy = Math.floor(G.cam.y / S), R = TUNE.prune;
    const near = (i, j) => Math.abs(i - cx) <= R && Math.abs(j - cy) <= R;
    for (const set of [G.chunks, G.decorChunks]) {
      for (const k of set) { const ij = k.split(','); if (!near(+ij[0], +ij[1])) set.delete(k); }
    }
    const keep = o => near(o.ci, o.cj);
    G.items = G.items.filter(keep); G.coins = G.coins.filter(keep);
    G.solids = G.solids.filter(keep); G.decor = G.decor.filter(keep);
  }

  // ---- scenery: houses, trees and rocks are solid; you walk around them
  function solidHit(o, x, y, pad) {
    if (o.kind === 'house') return Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(y - o.y) < o.h / 2 + pad;
    return Math.hypot(x - o.x, y - o.y) < o.r + pad;
  }
  const hitsSolid = (x, y, pad) => G.solids.some(o => solidHit(o, x, y, pad));

  function placeSolid(o, gap) {
    if (Math.hypot(o.x, o.y) < 230 + o.bound) return; // keep the start clear
    if (G.solids.some(q => Math.hypot(q.x - o.x, q.y - o.y) < q.bound + o.bound + gap)) return;
    if (G.items.some(it => Math.hypot(it.x - o.x, it.y - o.y) < o.bound + 30)) return;
    G.solids.push(o);
    G.coins = G.coins.filter(c => !solidHit(o, c.x, c.y, 10));
  }

  function addHouse(x, y, ci, cj) {
    const long = rand(54, 74), short = rand(40, 50), horiz = Math.random() < 0.5;
    const w = horiz ? long : short, h = horiz ? short : long;
    placeSolid({ kind: 'house', x, y, w, h, bound: Math.hypot(w, h) / 2, ci, cj, roof: pick(ROOFS), chimney: Math.random() < 0.75 ? rand(-0.3, 0.3) : null }, 40);
  }

  function addTree(x, y, ci, cj) {
    const r = rand(22, 36), blobs = [];
    for (let k = randi(3, 5); k > 0; k--) { const a = rand(0, Math.PI * 2), d = rand(0, r * 0.4); blobs.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: r * rand(0.55, 0.75) }); }
    placeSolid({ kind: 'tree', x, y, r: r * 0.7, size: r, bound: r * 0.7, ci, cj, blobs }, 40);
  }

  function addRock(x, y, ci, cj) {
    const r = rand(12, 30), pts = [], n = randi(7, 9);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + rand(-0.2, 0.2); pts.push([Math.cos(a) * r * rand(0.82, 1.08), Math.sin(a) * r * rand(0.72, 0.95)]); }
    placeSolid({ kind: 'rock', x, y, r: r * 0.85, bound: r * 0.85, ci, cj, pts }, 40);
  }

  function addScenery(i, j) {
    const S = TUNE.chunk, spot = () => [(i + rand(0.05, 0.95)) * S, (j + rand(0.05, 0.95)) * S];
    if (Math.random() < 0.65) { // a little village
      const [vx, vy] = spot();
      for (let k = randi(3, 6); k > 0; k--) { const a = rand(0, Math.PI * 2), d = rand(40, 180); addHouse(vx + Math.cos(a) * d, vy + Math.sin(a) * d, i, j); }
    }
    for (let k = randi(1, 2); k > 0; k--) { const [x, y] = spot(); addHouse(x, y, i, j); } // farmhouses
    for (let g = randi(3, 6); g > 0; g--) { // groves
      const [gx, gy] = spot();
      for (let k = randi(2, 5); k > 0; k--) addTree(gx + rand(-70, 70), gy + rand(-70, 70), i, j);
    }
    for (let k = randi(5, 9); k > 0; k--) { const [x, y] = spot(); addRock(x, y, i, j); }
  }

  // flowers, grass and pebbles: only for looks, you walk over them
  function addDecor(i, j) {
    const S = TUNE.chunk;
    for (let k = 0; k < 70; k++) {
      const r = Math.random();
      G.decor.push({
        kind: r < 0.5 ? 'tuft' : r < 0.8 ? 'flower' : 'pebbles',
        x: (i + Math.random()) * S, y: (j + Math.random()) * S, ci: i, cj: j,
        rot: rand(0, Math.PI * 2), color: pick(FLOWERS), size: rand(0.8, 1.3),
      });
    }
  }

  // Push the player out of anything solid, so they slide along walls and around rocks.
  function collideSolids(p) {
    for (const o of G.solids) {
      if (Math.abs(o.x - p.x) > o.bound + PLAYER_R || Math.abs(o.y - p.y) > o.bound + PLAYER_R) continue;
      if (o.kind === 'house') {
        const hw = o.w / 2, hh = o.h / 2;
        const qx = clamp(p.x, o.x - hw, o.x + hw), qy = clamp(p.y, o.y - hh, o.y + hh);
        const dx = p.x - qx, dy = p.y - qy, d = Math.hypot(dx, dy);
        if (d >= PLAYER_R) continue;
        if (d > 0.001) { p.x = qx + (dx / d) * PLAYER_R; p.y = qy + (dy / d) * PLAYER_R; continue; }
        const l = p.x - (o.x - hw), r = o.x + hw - p.x, t = p.y - (o.y - hh), b = o.y + hh - p.y, m = Math.min(l, r, t, b);
        if (m === l) p.x = o.x - hw - PLAYER_R; else if (m === r) p.x = o.x + hw + PLAYER_R;
        else if (m === t) p.y = o.y - hh - PLAYER_R; else p.y = o.y + hh + PLAYER_R;
      } else {
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy), min = o.r + PLAYER_R;
        if (d >= min) continue;
        if (d > 0.001) { p.x = o.x + (dx / d) * min; p.y = o.y + (dy / d) * min; } else p.x = o.x + min;
      }
    }
  }

  function crateSize() {
    let r = Math.random();
    for (const k of ['s', 'm', 'l']) { r -= TUNE.crates[k].weight; if (r <= 0) return k; }
    return 's';
  }

  function addItem(type, i, j) {
    const S = TUNE.chunk;
    for (let tries = 0; tries < 12; tries++) {
      const x = (i + rand(0.08, 0.92)) * S, y = (j + rand(0.08, 0.92)) * S;
      if (Math.hypot(x, y) < 150) continue;
      if (G.items.some(o => Math.hypot(o.x - x, o.y - y) < 90)) continue;
      if (hitsSolid(x, y, 30)) continue;
      G.items.push({ type, x, y, ci: i, cj: j, t: rand(0, 6), rot: rand(-0.3, 0.3), size: type === 'crate' ? crateSize() : null });
      return;
    }
  }

  function addCoinLine(i, j) {
    const S = TUNE.chunk;
    let x = (i + rand(0.1, 0.9)) * S, y = (j + rand(0.1, 0.9)) * S, a = rand(0, Math.PI * 2);
    const n = randi(TUNE.coinsPerLine[0], TUNE.coinsPerLine[1]), bend = rand(-0.2, 0.2);
    for (let k = 0; k < n; k++) {
      if (Math.hypot(x, y) > 110 && !hitsSolid(x, y, 10)) G.coins.push({ x, y, ci: i, cj: j, ph: k * 0.45, pulled: false });
      x += Math.cos(a) * 26; y += Math.sin(a) * 26; a += bend;
    }
  }

  function collect(it) {
    if (it.type === 'crate') {
      const c = TUNE.crates[it.size];
      const got = Math.max(0, Math.min(c.value, maxStock() - Math.floor(G.stock)));
      G.stock += got;
      G.run.crates++;
      if (it.size === 'l') G.run.bigCrates++;
      if (got < c.value) {
        addText(got > 0 ? '+' + got + '  POCKET FULL' : 'POCKET FULL', it.x, it.y - 18, '#ffb86b', 16);
        hint('Your pocket is full. The Deep Pockets perk and the Big Pocket upgrade let you carry more.', 'full', 4.5);
      } else addText('+' + c.value + ' DOMINOES', it.x, it.y - 18, C.gold, it.size === 'l' ? 20 : 16);
      burstAt(it.x, it.y, C.woodLight, 10 + c.value / 3, 240);
      Sound.crate();
      addRush(c.rush);
      G.surge = { t: 0, dur: c.surgeTime, mult: c.surgeMult }; // a little speed surge
      G.player.hop = 0;
      addRing(it.x, it.y, C.woodLight, 34 + c.half, 0.35);
      if (G.run.crates === 1) hint('The more dominoes you carry, the faster you run.', 'crate', 3.5);
    } else if (it.type === 'boost') {
      const p = G.player;
      // the flight lays dominoes from your pocket and costs at least 10% of what you carry
      G.launch = { t: 0, dur: TUNE.boostTime, dx: p.fx, dy: p.fy, spin: Math.random() < 0.5 ? -1 : 1, paid: 0, min: Math.ceil(G.stock * TUNE.boostCost) };
      G.run.boosts++;
      addText(pick(['WHEEE!', 'ZOOM!', 'YEET!', 'WOOSH!', 'BOING!']), it.x, it.y - 26, BOOST.light, 21, true);
      addRing(it.x, it.y, BOOST.light, 80, 0.45);
      addRing(it.x, it.y, '#ffffff', 50, 0.3);
      puff(it.x, it.y, 12, 220);
      burstAt(it.x, it.y, BOOST.base, 18, 300);
      addShake(5);
      Sound.boost();
      addRush(0.08);
    } else {
      const P = POWERS[it.type];
      if (it.type === 'sprint') G.sprint = TUNE.sprintTime * G.mods.powerTime;
      if (it.type === 'slow') G.slow = TUNE.slowTime * G.mods.powerTime;
      if (it.type === 'shield') G.shield = true;
      if (it.type === 'factory') G.factory = TUNE.factoryTime * G.mods.powerTime;
      G.run.powers++;
      showBanner(P.name + '!', P.desc, 1.6);
      burstAt(it.x, it.y, P.color.base, 22, 280);
      Sound.power();
      addRush(TUNE.rushPower);
    }
  }

  function updatePickups(dt) {
    const p = G.player;
    for (let i = G.items.length - 1; i >= 0; i--) {
      const it = G.items[i];
      const r = (PLAYER_R + (it.type === 'crate' ? TUNE.crates[it.size].half + 2 : it.type === 'boost' ? 14 : 17)) * G.mods.pickup;
      if (it.fall > 0) {
        it.fall -= dt;
        if (it.fall <= 0) { burstAt(it.x, it.y, 'rgba(225,230,255,0.8)', 12, 160); Sound.thud(); addShake(2); }
        continue;
      }
      if (Math.hypot(it.x - p.x, it.y - p.y) < r) { G.items.splice(i, 1); collect(it); }
    }
    const grab = (PLAYER_R + 10) * G.mods.pickup, mag = G.mods.magnet;
    for (let i = G.coins.length - 1; i >= 0; i--) {
      const c = G.coins[i];
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      if (d < grab) {
        G.coins.splice(i, 1);
        G.run.coins += G.mods.coinMult;
        addParticle({ x: c.x, y: c.y, vy: -50, life: 0.4, size: 3, color: C.gold, round: true });
        Sound.coin();
        addRush(TUNE.rushCoin);
        continue;
      }
      if (c.pulled || (mag > 0 && d < mag)) { // magnet
        c.pulled = true;
        const s = Math.min(d, 650 * dt);
        c.x += (dx / d) * s; c.y += (dy / d) * s;
      }
    }
  }

  // ------------------------------------------------------------------ rewarded ads
  // Placeholder: this prototype fakes a 3-second ad. Plug the real ad SDK (AdMob, AppLovin, ...) in here.
  const Ads = {
    showRewarded(rewardText, onReward) { G.ad = { t: 0, len: 3, rewardText, onReward, done: false }; stick.active = false; },
  };

  // ------------------------------------------------------------------ input
  const keys = new Set();
  const stick = { active: false, id: null, bx: 0, by: 0, x: 0, y: 0 };
  const STICK_R = 46;
  let buttons = [];         // tappable areas, collected while drawing each frame (labels help testing)

  function addButton(x, y, w, h, onTap, label) { buttons.push({ x, y, w, h, onTap, label }); }
  function hitButton(px, py) {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b;
    }
    return null;
  }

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

  // The demo walker behind the menus weaves but never doubles back.
  function botInput() {
    const a = -Math.PI / 2 + Math.sin(G.clock * 0.45) * 0.95 + Math.sin(G.clock * 1.25) * 0.3;
    return { x: Math.cos(a), y: Math.sin(a), m: 0.75 };
  }

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    Sound.init();
    const x = e.clientX, y = e.clientY;
    const b = hitButton(x, y);
    if (b) { b.onTap(); return; }
    if (G.ad || G.choosing || G.paused || G.state !== 'play') return;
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
    if (G.ad) return;
    if (G.choosing && G.choosing.t > 0.35 && /^Digit[123]$/.test(e.code)) {
      const p = G.choosing.options[+e.code.slice(5) - 1];
      if (p) choosePerk(p);
      return;
    }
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
    else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (G.state === 'play' && !G.choosing) G.paused = !G.paused;
      else if (G.state === 'shop' || (G.state === 'dead' && G.deadT > 0.9)) goTitle();
    }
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
    let dx = inp.x, dy = inp.y, m = inp.m, launch = 1;
    // a boost pad throws you the way you were going; you can steer a little
    const Lc = G.launch;
    if (Lc) {
      if (inp.m > 0) {
        const a0 = Math.atan2(Lc.dy, Lc.dx), da = mod(Math.atan2(inp.y, inp.x) - a0 + Math.PI, Math.PI * 2) - Math.PI;
        const a = a0 + clamp(da, -3 * dt, 3 * dt);
        Lc.dx = Math.cos(a); Lc.dy = Math.sin(a);
      }
      dx = Lc.dx; dy = Lc.dy; m = 1;
      launch = 1 + (TUNE.boostMult - 1) * Math.pow(1 - clamp(Lc.t / Lc.dur, 0, 1), 1.5);
      Lc.t += dt;
      if (Lc.t >= Lc.dur) { endLaunch(); landing(p); }
      if (Math.random() < dt * 50) addParticle({ x: p.x - dx * 14 + rand(-8, 8), y: p.y - dy * 14 + rand(-8, 8), vx: -dx * 120, vy: -dy * 120, life: 0.35, size: 2.6, color: BOOST.light, round: true });
    }
    // grabbing a crate gives a little surge of speed that fades out
    let surge = 1;
    if (G.surge) {
      const Sg = G.surge;
      surge = 1 + (Sg.mult - 1) * Math.pow(1 - clamp(Sg.t / Sg.dur, 0, 1), 1.2);
      Sg.t += dt;
      if (Sg.t >= Sg.dur) G.surge = null;
    }
    p.hop += dt; p.land += dt; p.dizzy = Math.max(0, p.dizzy - dt);
    // afterimages while launching or surging
    for (const g of p.ghosts) g.age += dt;
    while (p.ghosts.length && p.ghosts[0].age > 0.28) p.ghosts.shift();
    if (G.launch || G.surge) {
      p.ghostT -= dt;
      if (p.ghostT <= 0) { p.ghostT = G.launch ? 0.03 : 0.05; p.ghosts.push({ x: p.x, y: p.y, age: 0, big: !!G.launch, lift: playerLift() }); }
    }
    p.moving = m > 0;
    // the more dominoes you carry, the faster you walk (eased, so a crate feels like a surge)
    const target = G.state === 'play' ? speedForStock(G.stock) : 1;
    p.speedMult += (target - p.speedMult) * (1 - Math.exp(-dt * 4));
    if (p.moving) {
      p.fx = dx; p.fy = dy;
      const boost = (G.sprint > 0 ? TUNE.sprintMult : 1) * (G.rushT > 0 ? TUNE.rushSpeed : 1) * launch * surge;
      const sp = PLAYER_SPEED * p.speedMult * G.mods.speed * boost * m;
      // move in small steps so a fast launch can't tunnel through a rock
      const dist = sp * dt, steps = Math.max(1, Math.ceil(dist / 10));
      for (let k = 0; k < steps; k++) {
        const bx = p.x + (dx * dist) / steps, by = p.y + (dy * dist) / steps;
        p.x = bx; p.y = by;
        collideSolids(p);
        const px = p.x - bx, py = p.y - by, push = Math.hypot(px, py);
        if (G.launch && push > 1.5 && px * dx + py * dy < -0.6 * push) { bonk(p); break; } // flew into a wall
      }
      p.walk += dt * 14 * p.speedMult;
      if ((G.sprint > 0 || G.rushT > 0) && Math.random() < dt * 30) addParticle({ x: p.x + rand(-6, 6), y: p.y + rand(-6, 6), life: 0.3, size: 3, color: C.gold, round: true });
      else if (p.speedMult > 1.1 && Math.random() < dt * 60 * (p.speedMult - 1)) {
        addParticle({ x: p.x - p.fx * 12 + rand(-7, 7), y: p.y - p.fy * 12 + rand(-7, 7), vx: -p.fx * 60, vy: -p.fy * 60, life: 0.3, size: 2.2, color: 'rgba(255,255,255,0.75)', round: true });
      }
    }
    collideSolids(p);
    layDominoes();
    collideSolids(p);
    if (G.state !== 'play') return;

    // making new dominoes: a bit faster while you stand still
    if (G.stock < maxStock()) {
      G.genProg += dt * makeRate(p.moving);
      while (G.genProg >= 1) { G.genProg -= 1; G.stock++; }
    } else G.genProg = 0;
    if (G.tethered && G.stock < 1 && !G.seen.empty) {
      Sound.empty();
      hint('Out of dominoes! Stand still to make them faster.', 'empty', 4);
    }
    updatePickups(dt);
  }

  // how high the runner is in the air (a launch arcs up, a crate gives a little hop)
  function playerLift() {
    const p = G.player;
    let lift = 0;
    if (G.launch) lift += Math.sin(clamp(G.launch.t / G.launch.dur, 0, 1) * Math.PI) * 16;
    if (p.hop < 0.35) lift += Math.sin((p.hop / 0.35) * Math.PI) * 7;
    return lift;
  }

  function landing(p) {
    p.land = 0;
    puff(p.x, p.y, 10, 150);
    addRing(p.x, p.y, 'rgba(255,255,255,0.9)', 36, 0.3);
    Sound.boing();
  }

  // When a launch ends, charge whatever is left of its minimum cost and show what it cost.
  function endLaunch() {
    const Lc = G.launch, p = G.player;
    if (!Lc) return;
    G.launch = null;
    const owed = Math.min(Math.max(0, Lc.min - Lc.paid), Math.floor(G.stock));
    G.stock -= owed;
    const total = Lc.paid + owed;
    if (total > 0 && G.state === 'play') addText('-' + total + ' DOMINOES', p.x, p.y + 26, '#ff9fb0', 14);
  }

  function bonk(p) {
    endLaunch();
    p.land = 0; p.dizzy = 1.2;
    addText('BONK!', p.x, p.y - 26, C.gold, 20, true);
    puff(p.x, p.y, 8, 120);
    addShake(7);
    Sound.bonk();
  }

  function update(dtReal) {
    G.clock += dtReal;
    if (G.timeScale < 1) G.timeScale = Math.min(1, G.timeScale + dtReal * 1.1);
    const dt = dtReal * G.timeScale;
    if (G.banner) { G.banner.t += dtReal; if (G.banner.t > G.banner.life) G.banner = null; }
    if (G.hint) { G.hint.t += dtReal; if (G.hint.t > G.hint.life) G.hint = null; }
    if (G.toasts.length) { G.toasts[0].t += dtReal; if (G.toasts[0].t > G.toasts[0].life) G.toasts.shift(); }
    if (G.deny) { G.deny.t -= dtReal; if (G.deny.t <= 0) G.deny = null; }
    if (G.ad) { G.ad.t += dtReal; return; }
    if (G.choosing) { G.choosing.t += dtReal; return; }
    G.shake *= Math.exp(-dtReal * 11);
    G.flash = Math.max(0, G.flash - dtReal * 1.6);
    if (G.resetArm > 0) G.resetArm = Math.max(0, G.resetArm - dtReal);
    if (G.paused) return;

    if (G.state === 'play') {
      G.t += dt;
      if (G.sprint > 0) G.sprint = Math.max(0, G.sprint - dt);
      if (G.slow > 0) G.slow = Math.max(0, G.slow - dt);
      if (G.factory > 0) G.factory = Math.max(0, G.factory - dt);
      if (G.t >= TUNE.dropStart) { G.dropT -= dt; if (G.dropT <= 0) { G.dropT = TUNE.dropEvery(G.t); supplyDrop(); } }
      if (G.rushT > 0) G.rushT = Math.max(0, G.rushT - dt);
      else G.rush = Math.max(0, G.rush - TUNE.rushDecay * dt);
      updatePlayer(dt, G.autopilot ? G.autopilot() : inputVector()); // autopilot: test bots only
      updateChain(dt);
      ensureWorld(true);
      if (G.state === 'play') {
        if (G.chainOn && chainMult() >= G.nextFaster) {
          showBanner('FASTER!', 'Chain x' + G.nextFaster.toFixed(1) + '  ·  you make dominoes x' + TUNE.genGrow(G.t).toFixed(1));
          G.nextFaster += 0.5;
          Sound.faster();
        }
        if (G.chainOn && G.t > 8 && lead() <= 5) hint('The chain is close! Grab crates for more dominoes.', 'close', 4);
        checkMissions();
        maybeOfferPerk();
      }
    } else if (demo()) {
      updatePlayer(dt, botInput());
      updateChain(dt);
      ensureWorld(false);
    } else if (G.state === 'dead') {
      G.deadT += dtReal;
      settleChain(dt);
    }

    G.pruneT -= dtReal;
    if (G.pruneT <= 0) { G.pruneT = 2; pruneWorld(); }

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
    const k = 1 - Math.exp(-dtReal * (G.launch ? 10 : 5));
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
    for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dtReal; if (G.rings[i].t > G.rings[i].life) G.rings.splice(i, 1); }
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const t = G.texts[i];
      t.t += dtReal; t.y -= 30 * dtReal;
      if (t.t > t.life) G.texts.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ drawing: pieces shared by world and menus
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

  // A domino lying flat, long side along x, inside (x, y, w, h). Used by the menus.
  function drawTile(x, y, w, h, P, pips) {
    const r = h * 0.22, depth = Math.max(2, h * 0.12);
    ctx.fillStyle = P.dark; rr(ctx, x, y + depth, w, h - depth, r); ctx.fill();
    ctx.fillStyle = P.base; rr(ctx, x, y, w, h - depth, r); ctx.fill();
    ctx.strokeStyle = P.line || P.dark; ctx.lineWidth = Math.max(1.2, h * 0.06);
    ctx.beginPath(); ctx.moveTo(x + w / 2, y + h * 0.18); ctx.lineTo(x + w / 2, y + h * 0.7); ctx.stroke();
    const hs = Math.min(w / 2, h - depth);
    drawPips(x + w * 0.25, y + (h - depth) / 2, hs, pips[0], P.pip || '#fff');
    drawPips(x + w * 0.75, y + (h - depth) / 2, hs, pips[1], P.pip || '#fff');
  }

  function drawCoin(x, y, r, spin) {
    ctx.save();
    ctx.translate(x, y);
    if (spin != null) ctx.scale(Math.max(0.2, Math.abs(Math.cos(spin))), 1);
    ctx.fillStyle = C.goldDark; ctx.beginPath(); ctx.arc(0, r * 0.2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(160,110,10,0.55)'; ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff6c4'; ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.32, r * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // A character seen from above, facing (fx, fy). Ears and antennas sit behind the head.
  function drawRunner(def, x, y, R, fx, fy, blink, happy) {
    const nx = -fy, ny = fx, ang = Math.atan2(fy, fx);
    const at = (f, n) => [x + fx * f * R + nx * n * R, y + fy * f * R + ny * n * R];
    for (const s of [-1, 1]) {
      if (def.ears === 'long') {
        const [ex, ey] = at(-0.95, s * 0.42);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang - s * 0.25);
        ctx.fillStyle = def.shade; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R * 0.32, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.body; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.74, R * 0.26, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.inner; ctx.beginPath(); ctx.ellipse(-R * 0.05, 0, R * 0.52, R * 0.12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (def.ears === 'round') {
        const [ex, ey] = at(-0.5, s * 0.72);
        ctx.fillStyle = def.shade; ctx.beginPath(); ctx.arc(ex, ey, R * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = def.inner; ctx.beginPath(); ctx.arc(ex, ey, R * 0.2, 0, Math.PI * 2); ctx.fill();
      } else if (def.ears === 'pointy') {
        const a = at(-1.05, s * 0.78), b = at(-0.25, s * 1.0), c = at(-0.6, s * 0.2);
        ctx.fillStyle = def.shade;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill();
        const a2 = at(-0.85, s * 0.72), b2 = at(-0.4, s * 0.85), c2 = at(-0.58, s * 0.42);
        ctx.fillStyle = def.inner;
        ctx.beginPath(); ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.closePath(); ctx.fill();
      }
    }
    if (def.ears === 'antenna') {
      const [ax, ay] = at(-0.55, 0), [bx, by] = at(-1.35, 0);
      ctx.strokeStyle = def.shade; ctx.lineWidth = Math.max(1.5, R * 0.12);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(bx, by, R * 0.18, 0, Math.PI * 2); ctx.fill();
    }
    const grd = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R * 1.05);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.55, def.body); grd.addColorStop(1, def.shade);
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.09); ctx.strokeStyle = 'rgba(60,40,20,0.3)'; ctx.stroke();
    for (const s of [-1, 1]) {
      if (def.ears === 'frog') {
        const [ex, ey] = at(0.2, s * 0.55);
        ctx.fillStyle = def.shade; ctx.beginPath(); ctx.arc(ex, ey, R * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, R * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(ex + fx * R * 0.1, ey + fy * R * 0.1, blink ? R * 0.04 : R * 0.13, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      const [ex, ey] = at(0.3, s * 0.32);
      if (def.eyes === 'led') {
        ctx.fillStyle = '#39f5ff'; rr(ctx, ex - R * 0.11, ey - R * 0.11, R * 0.22, blink ? R * 0.06 : R * 0.22, R * 0.04); ctx.fill();
        continue;
      }
      if (happy) { // ^ ^
        ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1.3, R * 0.11); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(ex, ey + R * 0.07, R * 0.13, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        continue;
      }
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(ex, ey, blink ? R * 0.05 : R * 0.13, 0, Math.PI * 2); ctx.fill();
      if (!blink) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - R * 0.04, ey - R * 0.05, R * 0.045, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // Small icons for perks and upgrades, drawn around (0, 0) in a box of size s.
  function drawGlyph(name, s) {
    ctx.save();
    ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const lw = s * 0.12;
    ctx.lineWidth = lw;
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s))); if (fill) { ctx.closePath(); ctx.fill(); } else ctx.stroke(); };
    switch (name) {
      case 'magnet':
        ctx.lineWidth = s * 0.2;
        ctx.beginPath(); ctx.arc(0, 0, s * 0.26, 0, Math.PI); ctx.moveTo(-s * 0.26, 0); ctx.lineTo(-s * 0.26, -s * 0.3); ctx.moveTo(s * 0.26, 0); ctx.lineTo(s * 0.26, -s * 0.3); ctx.stroke();
        ctx.fillStyle = '#ff5d5d'; ctx.fillRect(-s * 0.37, -s * 0.44, s * 0.22, s * 0.16); ctx.fillRect(s * 0.15, -s * 0.44, s * 0.22, s * 0.16);
        break;
      case 'still':
        ctx.fillRect(-s * 0.26, -s * 0.3, s * 0.17, s * 0.6); ctx.fillRect(s * 0.09, -s * 0.3, s * 0.17, s * 0.6);
        break;
      case 'move':
        poly([[-0.32, -0.28], [-0.06, 0], [-0.32, 0.28]]); poly([[0.02, -0.28], [0.28, 0], [0.02, 0.28]]);
        break;
      case 'feet':
        ctx.beginPath(); ctx.arc(s * 0.16, 0, s * 0.2, 0, Math.PI * 2); ctx.fill();
        poly([[-0.42, -0.16], [-0.12, -0.16]]); poly([[-0.48, 0], [-0.1, 0]]); poly([[-0.42, 0.16], [-0.12, 0.16]]);
        break;
      case 'stack':
        for (let i = 0; i < 3; i++) { rr(ctx, -s * 0.34 + i * s * 0.05, -s * 0.34 + i * s * 0.22, s * 0.62, s * 0.18, s * 0.05); ctx.fill(); }
        break;
      case 'pocket':
        rr(ctx, -s * 0.34, -s * 0.22, s * 0.68, s * 0.6, s * 0.12); ctx.stroke();
        poly([[-0.34, -0.06], [0.34, -0.06]]);
        rr(ctx, -s * 0.08, -s * 0.46, s * 0.16, s * 0.34, s * 0.04); ctx.fill();
        break;
      case 'tag':
        poly([[-0.4, -0.1], [-0.1, -0.4], [0.38, -0.4], [0.38, 0.1], [0.08, 0.4]], true);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.22, s * 0.07, 0, Math.PI * 2); ctx.fill();
        break;
      case 'arms':
        ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) {
          ctx.save(); ctx.rotate(i * Math.PI / 2);
          poly([[0.22, 0], [0.44, 0]]); poly([[0.34, -0.1], [0.45, 0], [0.34, 0.1]]);
          ctx.restore();
        }
        break;
      case 'clover':
        for (const [cx, cy] of [[0, -0.18], [0.18, 0], [0, 0.18], [-0.18, 0]]) { ctx.beginPath(); ctx.arc(cx * s, cy * s, s * 0.16, 0, Math.PI * 2); ctx.fill(); }
        poly([[0.05, 0.12], [0.3, 0.44]]);
        break;
      case 'battery':
        rr(ctx, -s * 0.36, -s * 0.2, s * 0.64, s * 0.4, s * 0.06); ctx.stroke();
        ctx.fillRect(s * 0.3, -s * 0.09, s * 0.08, s * 0.18);
        ctx.fillRect(-s * 0.26, -s * 0.1, s * 0.14, s * 0.2); ctx.fillRect(-s * 0.08, -s * 0.1, s * 0.14, s * 0.2);
        break;
      case 'coin':
        ctx.beginPath(); ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2); ctx.stroke();
        ctx.font = Math.round(s * 0.42) + 'px ' + FONT_DISPLAY; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('2x', 0, s * 0.02);
        break;
      case 'weight':
        poly([[-0.34, 0.38], [-0.22, -0.06], [0.22, -0.06], [0.34, 0.38]], true);
        ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.14, Math.PI, 0); ctx.stroke();
        break;
      case 'flame':
        ctx.beginPath();
        ctx.moveTo(s * 0.06, -s * 0.5);
        ctx.bezierCurveTo(s * 0.12, -s * 0.25, s * 0.4, -s * 0.12, s * 0.32, s * 0.18);
        ctx.bezierCurveTo(s * 0.28, s * 0.4, s * 0.12, s * 0.46, 0, s * 0.46);
        ctx.bezierCurveTo(-s * 0.18, s * 0.46, -s * 0.34, s * 0.34, -s * 0.32, s * 0.12);
        ctx.bezierCurveTo(-s * 0.3, -s * 0.06, -s * 0.2, -s * 0.12, -s * 0.18, -s * 0.28);
        ctx.bezierCurveTo(-s * 0.06, -s * 0.14, -s * 0.02, -s * 0.2, s * 0.06, -s * 0.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.02);
        ctx.bezierCurveTo(s * 0.14, s * 0.1, s * 0.16, s * 0.34, 0, s * 0.34);
        ctx.bezierCurveTo(-s * 0.14, s * 0.34, -s * 0.14, s * 0.14, 0, -s * 0.02);
        ctx.fill();
        break;
      case 'gear':
        for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); ctx.fillRect(-s * 0.07, -s * 0.44, s * 0.14, s * 0.16); ctx.restore(); }
        ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, s * 0.11, 0, Math.PI * 2); ctx.fill();
        break;
      default: drawPowerIcon(name, s);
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
    } else if (type === 'factory') {
      ctx.beginPath();
      ctx.moveTo(-0.44 * s, 0.4 * s); ctx.lineTo(-0.44 * s, -0.05 * s); ctx.lineTo(-0.16 * s, -0.24 * s); ctx.lineTo(-0.16 * s, -0.05 * s);
      ctx.lineTo(0.12 * s, -0.24 * s); ctx.lineTo(0.12 * s, -0.05 * s); ctx.lineTo(0.22 * s, -0.05 * s); ctx.lineTo(0.22 * s, -0.46 * s);
      ctx.lineTo(0.42 * s, -0.46 * s); ctx.lineTo(0.42 * s, 0.4 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-0.32 * s, 0.08 * s, 0.14 * s, 0.14 * s); ctx.fillRect(-0.06 * s, 0.08 * s, 0.14 * s, 0.14 * s);
    } else if (type === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -0.48 * s); ctx.lineTo(0.38 * s, -0.32 * s); ctx.lineTo(0.34 * s, 0.1 * s);
      ctx.quadraticCurveTo(0.2 * s, 0.38 * s, 0, 0.5 * s); ctx.quadraticCurveTo(-0.2 * s, 0.38 * s, -0.34 * s, 0.1 * s);
      ctx.lineTo(-0.38 * s, -0.32 * s); ctx.closePath(); ctx.fill();
    }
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

  function wrap(text, maxW) {
    const words = String(text).split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  // ------------------------------------------------------------------ drawing: world
  function view() {
    const z = L.zoom * G.camZoom, hw = L.W / 2 / z + 60, hh = L.H / 2 / z + 60;
    return { x0: G.cam.x - hw, y0: G.cam.y - hh, x1: G.cam.x + hw, y1: G.cam.y + hh };
  }
  const inView = (v, x, y) => x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;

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
  function drawDom(d, cols) {
    const P = d.gold ? GOLD_DOM : cols[d.color % cols.length];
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
      ctx.strokeStyle = P.line || P.dark; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(face / 2, -A * 0.32); ctx.lineTo(face / 2, A * 0.32); ctx.stroke();
      const hs = Math.min(face / 2, A);
      drawPips(face * 0.25, 0, hs, d.pips[0], P.pip || '#fff');
      drawPips(face * 0.75, 0, hs, d.pips[1], P.pip || '#fff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawDominoes(v) {
    const cols = setColors();
    const start = Math.max(0, G.doms.length - 1600);
    for (let i = start; i < G.doms.length; i++) { const d = G.doms[i]; if (d.state === 2 && inView(v, d.x, d.y)) drawDom(d, cols); }
    for (let i = Math.max(start, G.minStanding); i < G.doms.length; i++) { const d = G.doms[i]; if (d.state !== 2 && inView(v, d.x, d.y)) drawDom(d, cols); }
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

  function drawCrate(size, rot, bob) {
    const c = TUNE.crates[size], s = c.half;
    ctx.rotate(rot);
    ctx.scale(bob, bob);
    ctx.fillStyle = 'rgba(4,6,28,0.35)'; rr(ctx, -s + 3, -s + 5, s * 2, s * 2, 4); ctx.fill();
    ctx.fillStyle = C.wood; rr(ctx, -s, -s, s * 2, s * 2, 4); ctx.fill();
    ctx.strokeStyle = C.woodDark; ctx.lineWidth = 2.5; rr(ctx, -s + 1.25, -s + 1.25, s * 2 - 2.5, s * 2 - 2.5, 3.5); ctx.stroke();
    ctx.lineWidth = 2; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.moveTo(-s + 4, -s + 4); ctx.lineTo(s - 4, s - 4); ctx.stroke();
    if (size === 'l') { ctx.beginPath(); ctx.moveTo(s - 4, -s + 4); ctx.lineTo(-s + 4, s - 4); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.rotate(-rot);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = size === 'l' ? 19 : size === 'm' ? 15 : 12;
    ctx.font = fs + 'px ' + FONT_DISPLAY; ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.28; ctx.strokeStyle = C.ink;
    ctx.strokeText('+' + c.value, 0, 1); ctx.fillStyle = '#fff'; ctx.fillText('+' + c.value, 0, 1);
  }

  // A boost pad. Its arrows point the way you're walking, which is where it will throw you.
  function drawBoostPad() {
    const pulse = 1 + Math.sin(G.clock * 6) * 0.04;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(4,6,28,0.3)'; ctx.beginPath(); ctx.arc(2, 4, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = BOOST.dark; ctx.beginPath(); ctx.arc(0, 2, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = BOOST.base; ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.atan2(G.player.fy, G.player.fx));
    const off = mod(G.clock * 1.5, 1) * 4;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const ox of [-6, 3]) {
      ctx.beginPath(); ctx.moveTo(ox + off - 3, -7); ctx.lineTo(ox + off + 4, 0); ctx.lineTo(ox + off - 3, 7); ctx.stroke();
    }
  }

  function drawDecor(v) {
    for (const d of G.decor) {
      if (!inView(v, d.x, d.y)) continue;
      const s = d.size;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = 'rgba(92,190,150,0.45)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4 * s, d.y - 6 * s);
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 8 * s);
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 4 * s, d.y - 6 * s);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.fillStyle = d.color;
        for (let k = 0; k < 5; k++) {
          const a = d.rot + (k / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * 2.8 * s, d.y + Math.sin(a) * 2.8 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.arc(d.x, d.y, 1.6 * s, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(150,160,200,0.5)';
        for (let k = 0; k < 3; k++) {
          const a = d.rot + k * 2.1;
          ctx.beginPath(); ctx.ellipse(d.x + Math.cos(a) * 5 * s, d.y + Math.sin(a) * 4 * s, (2 + k) * s * 0.8, (1.5 + k * 0.6) * s * 0.8, a, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  // Houses seen from above: the roof with its ridge, and a strip of front wall with a door below it.
  function drawHouse(o) {
    const { x, y, w, h } = o, R = o.roof, eave = 4, wall = 7;
    ctx.fillStyle = 'rgba(4,6,28,0.35)'; rr(ctx, x - w / 2 + 7, y - h / 2 + 10, w, h + wall, 4); ctx.fill();
    ctx.fillStyle = '#e9dcc2'; rr(ctx, x - w / 2, y - h / 2 + wall, w, h, 3); ctx.fill();
    ctx.fillStyle = '#d2c09e'; ctx.fillRect(x - w / 2, y + h / 2 + wall - 2, w, 2);
    ctx.fillStyle = '#6b4a35'; rr(ctx, x - 5, y + h / 2 + 1, 10, wall - 1, 1.5); ctx.fill();
    const rx = x - w / 2 - eave, ry = y - h / 2 - eave, rw = w + eave * 2, rh = h + eave + 1;
    ctx.save();
    rr(ctx, rx, ry, rw, rh, 3); ctx.clip();
    ctx.fillStyle = R.dark; ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = R.base;
    const horiz = w >= h;
    if (horiz) ctx.fillRect(rx, ry, rw, rh / 2); else ctx.fillRect(rx, ry, rw / 2, rh);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1.2;
    for (const f of [0.18, 0.34, 0.66, 0.82]) {
      ctx.beginPath();
      if (horiz) { ctx.moveTo(rx, ry + rh * f); ctx.lineTo(rx + rw, ry + rh * f); }
      else { ctx.moveTo(rx + rw * f, ry); ctx.lineTo(rx + rw * f, ry + rh); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (horiz) { ctx.moveTo(rx, ry + rh / 2); ctx.lineTo(rx + rw, ry + rh / 2); }
    else { ctx.moveTo(rx + rw / 2, ry); ctx.lineTo(rx + rw / 2, ry + rh); }
    ctx.stroke();
    ctx.restore();
    if (o.chimney != null) {
      const cx = horiz ? x + o.chimney * w : x - rw / 4, cy = horiz ? ry + rh / 4 : y + o.chimney * h;
      ctx.fillStyle = 'rgba(4,6,28,0.3)'; ctx.fillRect(cx - 3, cy - 1, 10, 9);
      ctx.fillStyle = '#8a5a44'; ctx.fillRect(cx - 5, cy - 5, 10, 9);
      ctx.fillStyle = '#5e3a2b'; ctx.fillRect(cx - 3, cy - 3, 6, 4);
    }
  }

  function drawTree(o) {
    const s = o.size;
    ctx.fillStyle = 'rgba(4,6,28,0.32)'; ctx.beginPath(); ctx.ellipse(o.x + 6, o.y + 8, s * 0.95, s * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1f7a4a';
    for (const b of o.blobs) { ctx.beginPath(); ctx.arc(o.x + b.dx + 1, o.y + b.dy + 3, b.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#33a865';
    for (const b of o.blobs) { ctx.beginPath(); ctx.arc(o.x + b.dx, o.y + b.dy, b.r * 0.94, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(140,235,170,0.55)';
    for (const b of o.blobs) { ctx.beginPath(); ctx.arc(o.x + b.dx - b.r * 0.28, o.y + b.dy - b.r * 0.32, b.r * 0.38, 0, Math.PI * 2); ctx.fill(); }
  }

  function drawRock(o) {
    const path = (ox, oy) => { ctx.beginPath(); o.pts.forEach((pt, k) => (k ? ctx.lineTo(o.x + pt[0] + ox, o.y + pt[1] + oy) : ctx.moveTo(o.x + pt[0] + ox, o.y + pt[1] + oy))); ctx.closePath(); };
    ctx.fillStyle = 'rgba(4,6,28,0.32)'; path(4, 6); ctx.fill();
    ctx.fillStyle = '#5f6789'; path(0, 3); ctx.fill();
    ctx.fillStyle = '#8f98b8'; path(0, 0); ctx.fill();
    ctx.fillStyle = 'rgba(210,216,240,0.7)';
    ctx.beginPath(); ctx.ellipse(o.x - o.bound * 0.3, o.y - o.bound * 0.32, o.bound * 0.32, o.bound * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
  }

  function drawSolids(v) {
    for (const o of G.solids) {
      if (o.x < v.x0 - o.bound || o.x > v.x1 + o.bound || o.y < v.y0 - o.bound || o.y > v.y1 + o.bound) continue;
      if (o.kind === 'house') drawHouse(o); else if (o.kind === 'tree') drawTree(o); else drawRock(o);
    }
  }

  function drawItems(v) {
    for (const it of G.items) {
      if (!inView(v, it.x, it.y)) continue;
      const bob = 1 + Math.sin(G.clock * 3 + it.t) * 0.05;
      ctx.save();
      ctx.translate(it.x, it.y);
      if (it.fall > 0) { // dropping from the sky: its shadow grows as it comes down
        const k = it.fall / 0.9, s = 1 - k * 0.6;
        ctx.fillStyle = 'rgba(4,6,28,' + 0.4 * (1 - k) + ')';
        ctx.beginPath(); ctx.ellipse(3, 6, 20 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.translate(0, -k * k * 220);
        ctx.scale(1 + k * 0.9, 1 + k * 0.9);
      }
      if (it.type === 'crate') drawCrate(it.size, it.rot, bob);
      else if (it.type === 'boost') drawBoostPad();
      else {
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
    for (const c of G.coins) if (inView(v, c.x, c.y)) drawCoin(c.x, c.y, 7, G.clock * 3 + c.ph);
  }

  function drawPlayer() {
    const p = G.player, R = PLAYER_R, def = runnerDef();
    if (p.dead) { // flattened under the last domino
      ctx.fillStyle = def.shade;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, R * 1.5, R * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.body;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, R * 1.35, R * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const Lc = G.launch, lift = playerLift();
    const step = p.moving && !Lc ? Math.abs(Math.sin(p.walk)) : 0;
    // the shadow stays on the floor and shrinks as you rise
    const sh = 1 / (1 + lift / 28);
    ctx.fillStyle = 'rgba(4,6,28,' + 0.35 * sh + ')';
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 5, R * 0.95 * sh, R * 0.75 * sh, 0, 0, Math.PI * 2); ctx.fill();
    // afterimages
    for (const g of p.ghosts) {
      const a = 1 - g.age / 0.28;
      ctx.globalAlpha = a * (g.big ? 0.45 : 0.28);
      ctx.fillStyle = g.big ? BOOST.base : def.body;
      ctx.beginPath(); ctx.arc(g.x, g.y - g.lift, R * (0.55 + 0.45 * a), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (G.mods.magnet > 0 && G.state === 'play') { // magnet reach
      ctx.strokeStyle = 'rgba(255,213,74,0.18)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, G.mods.magnet, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    if (G.shield) {
      ctx.strokeStyle = POWERS.shield.color.light; ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(G.clock * 5);
      ctx.beginPath(); ctx.arc(p.x, p.y, R + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(p.x, p.y - step * 3 - lift);
    const sq = 1 + step * 0.06;
    ctx.scale(1 / sq, sq);
    let grow = 1 + lift / 70, stretch = 1, spin = 0;
    if (Lc) { // squash to wind up, then stretch like rubber and do a full spin
      const k = clamp(Lc.t / Lc.dur, 0, 1);
      stretch = k < 0.08 ? 1 - (k / 0.08) * 0.28 : 1 + 0.45 * Math.pow(1 - k, 2);
      spin = easeOutCubic(clamp(k / 0.7, 0, 1)) * Math.PI * 2 * Lc.spin;
    }
    if (p.land < 0.5) grow *= 1 + 0.3 * Math.exp(-p.land * 8) * Math.cos(p.land * 28); // landing wobble
    const ang = Math.atan2(p.fy, p.fx);
    ctx.rotate(ang); ctx.scale(stretch * grow, grow / stretch); ctx.rotate(-ang);
    ctx.rotate(spin);
    drawRunner(def, 0, 0, R, p.fx, p.fy, mod(G.clock, 3.4) < 0.1, !!Lc);
    ctx.restore();
    if (p.dizzy > 0) { // stars circling after a BONK
      ctx.globalAlpha = Math.min(1, p.dizzy * 2);
      for (let i = 0; i < 3; i++) {
        const a = G.clock * 7 + (i * Math.PI * 2) / 3;
        drawStar(p.x + Math.cos(a) * R * 0.95, p.y - R - 3 + Math.sin(a) * R * 0.35, 3.6, C.gold);
      }
      ctx.globalAlpha = 1;
    }
    // pocket empty: a ring above you fills up while the next domino is being made
    if (G.state === 'play' && G.stock < 1) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(p.x, p.y - R - 12, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = C.gold;
      ctx.beginPath(); ctx.arc(p.x, p.y - R - 12, 6, -Math.PI / 2, -Math.PI / 2 + G.genProg * Math.PI * 2); ctx.stroke();
    }
  }

  function drawStar(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r;
      if (i) ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawRings() {
    for (const r of G.rings) {
      const k = r.t / r.life;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color; ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * easeOutCubic(k), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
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

  function drawTexts() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of G.texts) {
      const k = t.t / t.life;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const s = easeOutBack(clamp(t.t / 0.18, 0, 1));
      ctx.save(); ctx.translate(t.x, t.y); ctx.scale(s, s);
      if (t.wobble) ctx.rotate(Math.sin(t.t * 18) * 0.2 * (1 - k));
      outlined(t.text, 0, 0, t.size, t.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ drawing: UI building blocks
  function worldToScreen(x, y) { const z = L.zoom * G.camZoom; return { x: (x - G.cam.x) * z + L.W / 2, y: (y - G.cam.y) * z + L.H / 2 }; }
  function leadColor(n) { return n > 14 ? DOMINO_COLORS[3] : n > 6 ? DOMINO_COLORS[2] : DOMINO_COLORS[0]; }
  function speedColor(m) { return m < 1.5 ? DOMINO_COLORS[3] : m < 2 ? DOMINO_COLORS[2] : m < 2.5 ? DOMINO_COLORS[1] : m < 3 ? DOMINO_COLORS[0] : DOMINO_COLORS[6]; }

  // A chunky button. opts: fill, dark, color (text), size (font px), coin (draw a coin before the label), onTap, disabled
  function button(x, y, w, h, label, opts) {
    opts = opts || {};
    const fill = opts.fill || C.ivory, dark = opts.dark || C.ivoryDark;
    ctx.save();
    ctx.globalAlpha *= opts.disabled ? 0.55 : 1;
    ctx.fillStyle = dark; rr(ctx, x, y + 5, w, h, Math.min(20, h * 0.36)); ctx.fill();
    ctx.fillStyle = fill; rr(ctx, x, y, w, h, Math.min(20, h * 0.36)); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = (opts.size || 20) + 'px ' + FONT_DISPLAY;
    ctx.fillStyle = opts.color || C.ink;
    if (opts.coin != null) {
      const tw = ctx.measureText(label).width, r = (opts.size || 20) * 0.42, total = r * 2 + 6 + tw;
      drawCoin(x + w / 2 - total / 2 + r, y + h / 2, r);
      ctx.fillStyle = opts.color || C.ink;
      ctx.textAlign = 'left';
      ctx.fillText(label, x + w / 2 - total / 2 + r * 2 + 6, y + h / 2 + 1);
    } else ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    if (opts.onTap) addButton(x, y, w, h + 5, opts.onTap, opts.label || label);
  }

  function roundButton(x, y, r, drawIcon, onTap, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); drawIcon(); ctx.restore();
    addButton(x - r - 6, y - r - 6, r * 2 + 12, r * 2 + 12, onTap, label);
  }

  function speakerIcon() {
    ctx.translate(-2, 0);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(-3, -4); ctx.lineTo(3, -9); ctx.lineTo(3, 9); ctx.lineTo(-3, 4); ctx.lineTo(-7, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    if (SAVE.muted) { ctx.beginPath(); ctx.moveTo(7, -4); ctx.lineTo(13, 4); ctx.moveTo(13, -4); ctx.lineTo(7, 4); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(4, 0, 6, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(4, 0, 10, -0.9, 0.9); ctx.stroke(); }
  }
  function pauseIcon() { ctx.fillStyle = '#fff'; ctx.fillRect(-6, -8, 4.5, 16); ctx.fillRect(1.5, -8, 4.5, 16); }
  function backIcon() {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(-5, 0); ctx.lineTo(4, 9); ctx.stroke();
  }

  // Coin counter pill. align: 'left' puts its left edge at x, 'right' its right edge.
  function coinPill(x, y, amount, align) {
    ctx.font = '18px ' + FONT_DISPLAY;
    const text = String(amount), w = ctx.measureText(text).width + 44, h = 32;
    const px = align === 'right' ? x - w : x;
    ctx.fillStyle = 'rgba(9,12,42,0.55)'; rr(ctx, px, y, w, h, h / 2); ctx.fill();
    drawCoin(px + 17, y + h / 2, 9);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, px + 32, y + h / 2 + 1);
    return w;
  }

  // ------------------------------------------------------------------ drawing: in-run HUD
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
    const score = G.state === 'dead' && G.final ? G.final.score : G.run.laid;
    ctx.font = '46px ' + FONT_DISPLAY;
    ctx.fillStyle = 'rgba(4,6,28,0.35)'; ctx.fillText(String(score), W / 2, top + 46);
    ctx.fillStyle = '#fff'; ctx.fillText(String(score), W / 2, top + 42);
    ctx.font = '800 11px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText(SAVE.best > 0 ? 'DOMINOES  ·  BEST ' + SAVE.best : 'DOMINOES', W / 2, top + 74);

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

    // pause (left) and coins collected this run
    if (G.state === 'play') roundButton(36, top + 38, 20, pauseIcon, () => { G.paused = true; Sound.click(); }, 'pause');
    coinPill(64, top + 22, G.run.coins, 'left');

    if (G.state === 'play') {
      drawStock();
      drawRushMeter();
      drawPowerChips();
    }
    drawItemArrows();
    drawFrontArrow();

    if (G.hint && G.state === 'play') {
      const h = G.hint, k = h.t / h.life;
      ctx.globalAlpha = k < 0.08 ? k / 0.08 : k > 0.85 ? (1 - k) / 0.15 : 1;
      ctx.font = '800 14px ' + FONT_UI;
      const lines = wrap(h.text, Math.min(W - 48, 320));
      const y0 = L.H - L.bottom - 205 - (lines.length - 1) * 18;
      const wmax = Math.max(...lines.map(s => ctx.measureText(s).width));
      ctx.fillStyle = 'rgba(9,12,42,0.72)';
      rr(ctx, W / 2 - wmax / 2 - 14, y0 - 16, wmax + 28, lines.length * 18 + 14, 12); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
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
    const full = G.stock >= maxStock() && G.state === 'play';
    ctx.font = '30px ' + FONT_DISPLAY; ctx.fillStyle = empty ? '#fff' : full ? C.goldDark : C.ink;
    const num = String(Math.floor(G.stock)), nw = ctx.measureText(num).width;
    ctx.fillText(num, x + 62, cy - 4);
    ctx.font = '15px ' + FONT_DISPLAY; ctx.fillStyle = empty ? 'rgba(255,255,255,0.75)' : 'rgba(27,22,53,0.4)';
    ctx.fillText('/' + maxStock(), x + 64 + nw, cy + 1);
    ctx.font = '900 9px ' + FONT_UI; ctx.fillStyle = empty ? 'rgba(255,255,255,0.9)' : 'rgba(27,22,53,0.55)';
    const free = G.launch ? 'BOOSTING' : G.rushT > 0 ? 'RUSH: FREE' : G.sprint > 0 ? 'SPRINT: FREE' : null;
    const label = empty ? 'STAND STILL!' : free || (full ? 'POCKET FULL' : '+' + makeRate(G.player.moving).toFixed(1) + '/S ' + (G.player.moving ? 'WALKING' : 'STANDING'));
    ctx.fillText(label, x + 63, cy + 16);
    // walking speed, which grows with the pocket
    const spd = G.player.speedMult * G.mods.speed * (G.sprint > 0 ? TUNE.sprintMult : 1) * (G.rushT > 0 ? TUNE.rushSpeed : 1), sx = x + w - 30;
    ctx.textAlign = 'center';
    ctx.strokeStyle = empty ? 'rgba(255,255,255,0.35)' : 'rgba(27,22,53,0.12)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx - 28, y + 12); ctx.lineTo(sx - 28, y + h - 12); ctx.stroke();
    ctx.font = '20px ' + FONT_DISPLAY;
    ctx.fillStyle = empty ? '#fff' : spd > 1.15 ? DOMINO_COLORS[3].dark : C.ink;
    ctx.fillText('x' + spd.toFixed(1), sx, cy - 4);
    ctx.font = '900 9px ' + FONT_UI; ctx.fillStyle = empty ? 'rgba(255,255,255,0.9)' : 'rgba(27,22,53,0.55)';
    ctx.fillText('SPEED', sx, cy + 16);
  }

  // Domino Rush meter: fills as you grab things; when full, Rush starts and the bar shows its time left.
  function drawRushMeter() {
    const w = 222, h = 9, x = L.W / 2 - w / 2, y = L.H - L.bottom - 58 - 29 - 20;
    const on = G.rushT > 0, k = on ? G.rushT / (TUNE.rushTime + G.mods.rushTime) : G.rush;
    ctx.fillStyle = 'rgba(9,12,42,0.55)'; rr(ctx, x - 2, y - 2, w + 4, h + 4, (h + 4) / 2); ctx.fill();
    if (k > 0) {
      ctx.fillStyle = on && Math.sin(G.clock * 14) > 0 ? '#fff1a0' : C.gold;
      rr(ctx, x, y, Math.max(h, w * k), h, h / 2); ctx.fill();
    }
    ctx.font = '900 9px ' + FONT_UI; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(14,18,60,0.85)';
    const t = on ? 'DOMINO RUSH!' : 'RUSH';
    ctx.strokeText(t, x + 2, y - 9); ctx.fillStyle = on ? C.gold : C.dim; ctx.fillText(t, x + 2, y - 9);
    ctx.textAlign = 'center';
  }

  function drawPowerChips() {
    const chips = [];
    if (G.sprint > 0) chips.push(['sprint', G.sprint / (TUNE.sprintTime * G.mods.powerTime)]);
    if (G.slow > 0) chips.push(['slow', G.slow / (TUNE.slowTime * G.mods.powerTime)]);
    if (G.factory > 0) chips.push(['factory', G.factory / (TUNE.factoryTime * G.mods.powerTime)]);
    if (G.shield) chips.push(['shield', 1]);
    const y = L.H - L.bottom - 155;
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
    const m = 26, x0 = m, x1 = L.W - m, y0 = L.top + 140, y1 = L.H - L.bottom - 185;
    if (sx > x0 && sx < x1 && sy > y0 && sy < y1) return null;
    const cx = L.W / 2, cy = L.H / 2, dx = sx - cx, dy = sy - cy;
    const k = Math.min(Math.abs(((dx > 0 ? x1 : x0) - cx) / (dx || 1e-6)), Math.abs(((dy > 0 ? y1 : y0) - cy) / (dy || 1e-6)));
    return { x: cx + dx * k, y: cy + dy * k, ang: Math.atan2(dy, dx) };
  }

  // Small markers at the screen edge point to the nearest crates and power-ups.
  function drawItemArrows() {
    if (G.state !== 'play') return;
    const p = G.player;
    const near = G.items.filter(it => it.type !== 'boost').map(it => ({ it, d: Math.hypot(it.x - p.x, it.y - p.y) }))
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
        const s2 = it.size === 'l' ? 11 : it.size === 'm' ? 9 : 7;
        ctx.fillStyle = C.wood; rr(ctx, -s2, -s2, s2 * 2, s2 * 2, 3); ctx.fill();
        ctx.strokeStyle = C.woodDark; ctx.lineWidth = 2; rr(ctx, -s2 + 1, -s2 + 1, s2 * 2 - 2, s2 * 2 - 2, 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-s2 + 3, -s2 + 3); ctx.lineTo(s2 - 3, s2 - 3); ctx.stroke();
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
    ctx.save();
    ctx.translate(e.x, e.y); ctx.rotate(e.ang);
    ctx.fillStyle = C.danger;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = '900 10px ' + FONT_UI; ctx.fillStyle = '#ffb3c0'; ctx.textAlign = 'center';
    ctx.fillText('CHAIN', e.x - Math.cos(e.ang) * 24, e.y - Math.sin(e.ang) * 24);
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

  function drawToast() {
    const t = G.toasts[0];
    if (!t) return;
    const k = t.t / t.life;
    const slide = k < 0.1 ? easeOutCubic(k / 0.1) : k > 0.88 ? 1 - (k - 0.88) / 0.12 : 1;
    ctx.font = '800 12px ' + FONT_UI;
    const w = Math.min(330, L.W - 32), lines = wrap(t.text, w - (t.coins ? 110 : 32)).slice(0, 2);
    const h = 40 + lines.length * 16, x = L.W / 2 - w / 2, y = L.top + 8 - (1 - slide) * (h + 24);
    ctx.save();
    ctx.globalAlpha = clamp(slide, 0, 1);
    ctx.fillStyle = C.ivoryDark; rr(ctx, x, y + 5, w, h, 18); ctx.fill();
    ctx.fillStyle = C.ivory; rr(ctx, x, y, w, h, 18); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '15px ' + FONT_DISPLAY; ctx.fillStyle = DOMINO_COLORS[3].dark;
    ctx.fillText(t.title, x + 16, y + 18);
    ctx.font = '800 12px ' + FONT_UI; ctx.fillStyle = C.ink;
    lines.forEach((s2, k) => ctx.fillText(s2, x + 16, y + 38 + k * 16));
    if (t.coins) {
      ctx.font = '20px ' + FONT_DISPLAY;
      const s = '+' + t.coins, tw = ctx.measureText(s).width;
      drawCoin(x + w - 26 - tw, y + h / 2, 9);
      ctx.fillStyle = C.ink; ctx.fillText(s, x + w - 14 - tw, y + h / 2 + 1);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ drawing: screens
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

  function drawMissionRows(x, y, w) {
    ctx.fillStyle = C.panel; rr(ctx, x, y, w, 30 + 3 * 44, 18); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 11px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText('MISSIONS', x + 16, y + 18);
    SAVE.missions.forEach((m, i) => {
      const d = missionDef(m.id), target = missionTarget(m), ry = y + 34 + i * 44;
      ctx.font = '800 13px ' + FONT_UI; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
      ctx.fillText(d.text(target), x + 16, ry + 10);
      if (d.scope === 'total') { // progress bar for missions that add up across runs
        const v = clamp(missionValue(m) / target, 0, 1), bw = w - 110;
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, x + 16, ry + 24, bw, 6, 3); ctx.fill();
        ctx.fillStyle = DOMINO_COLORS[3].base; rr(ctx, x + 16, ry + 24, Math.max(6, bw * v), 6, 3); ctx.fill();
      }
      ctx.font = '17px ' + FONT_DISPLAY; ctx.textAlign = 'right';
      const r = String(DATA.missionReward(m.tier)), tw = ctx.measureText(r).width;
      ctx.fillStyle = C.gold; ctx.fillText(r, x + w - 14, ry + 14);
      drawCoin(x + w - 26 - tw, ry + 13, 8);
    });
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(9,12,42,0.55)';
    ctx.fillRect(0, 0, L.W, L.H);
    const top = L.top, W = L.W;
    roundButton(36, top + 38, 20, speakerIcon, () => Sound.toggle(), 'sound');
    coinPill(W - 16, top + 22, SAVE.coins, 'right');
    const size = Math.round(Math.min(W * 0.17, 84));
    const y1 = top + 70 + size * 0.85;
    drawTitleWord('KNOCK', W / 2, y1, size, 0);
    drawTitleWord('OFF', W / 2, y1 + size * 1.02, size, 5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.round(clamp(size * 0.22, 14, 18)) + 'px ' + FONT_UI;
    ctx.fillStyle = '#fff';
    ctx.fillText('Lay dominoes. Outrun the chain.', W / 2, y1 + size * 1.5);
    if (SAVE.best > 0) {
      ctx.font = '900 12px ' + FONT_UI; ctx.fillStyle = C.gold;
      ctx.fillText('BEST  ' + SAVE.best, W / 2, y1 + size * 1.5 + 22);
    }
    const mw = Math.min(360, W - 32);
    const playY = L.H - L.bottom - 170;
    const my = Math.min(y1 + size * 1.5 + 44, playY - 30 - (30 + 3 * 44));
    drawMissionRows(W / 2 - mw / 2, my, mw);
    const pulse = reduceMotion ? 0 : Math.sin(G.clock * 4) * 3;
    button(W / 2 - 100 - pulse, playY - pulse / 2, 200 + pulse * 2, 62 + pulse, 'PLAY', { size: 32, onTap: startGame });
    const bw = (Math.min(300, W - 32) - 12) / 2, by = playY + 84;
    button(W / 2 - bw - 6, by, bw, 46, 'UPGRADES', { size: 17, fill: DOMINO_COLORS[4].base, dark: DOMINO_COLORS[4].dark, color: '#fff', onTap: () => openShop('upgrades') });
    button(W / 2 + 6, by, bw, 46, 'SKINS', { size: 17, fill: DOMINO_COLORS[6].base, dark: DOMINO_COLORS[6].dark, color: '#fff', onTap: () => openShop('runners') });
  }

  // ---- shop: upgrades, runners and domino sets
  function buy(price, onBought, key) {
    if (SAVE.coins < price) { Sound.deny(); G.deny = { key, t: 0.5 }; return; }
    SAVE.coins -= price;
    onBought();
    persist();
    Sound.buy();
  }

  // the price you couldn't afford shakes for a moment
  const denyShake = key => (G.deny && G.deny.key === key ? Math.sin(G.deny.t * 60) * 7 * (G.deny.t / 0.5) : 0);

  function drawShop() {
    const W = L.W, top = L.top;
    ctx.fillStyle = 'rgba(9,12,42,0.88)';
    ctx.fillRect(0, 0, W, L.H);
    roundButton(36, top + 38, 20, backIcon, () => { G.state = 'title'; Sound.click(); }, 'back');
    coinPill(W - 16, top + 22, SAVE.coins, 'right');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    outlined('SHOP', W / 2, top + 40, 30, '#fff');

    const cw = Math.min(360, W - 32), cx = W / 2 - cw / 2;
    const tabs = [['upgrades', 'UPGRADES'], ['runners', 'RUNNERS'], ['dominoes', 'DOMINOES']];
    const ty = top + 74, tw = cw / 3;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, cx, ty, cw, 40, 20); ctx.fill();
    tabs.forEach(([id, label], i) => {
      const on = G.shopTab === id;
      if (on) { ctx.fillStyle = C.ivory; rr(ctx, cx + i * tw + 3, ty + 3, tw - 6, 34, 17); ctx.fill(); }
      ctx.font = '15px ' + FONT_DISPLAY; ctx.fillStyle = on ? C.ink : C.dim; ctx.textAlign = 'center';
      ctx.fillText(label, cx + i * tw + tw / 2, ty + 21);
      addButton(cx + i * tw, ty, tw, 40, () => { G.shopTab = id; G.resetArm = 0; Sound.click(); }, 'tab:' + id);
    });

    const y0 = top + 130;
    if (G.shopTab === 'upgrades') drawUpgrades(cx, y0, cw);
    else if (G.shopTab === 'runners') drawRunnerGrid(cx, y0, cw);
    else drawSetGrid(cx, y0, cw);

    // free coins for watching an ad
    const fy = L.H - L.bottom - 66;
    if (G.deny) { // not enough coins: point at the free coins
      ctx.strokeStyle = 'rgba(255,213,74,' + (0.5 + 0.5 * Math.sin(G.clock * 20)) + ')'; ctx.lineWidth = 3;
      rr(ctx, cx - 4, fy - 4, cw + 8, 61, 22); ctx.stroke();
    }
    button(cx, fy, cw, 48, 'WATCH AD  +' + TUNE.adCoins, {
      size: 18, coin: true, fill: DOMINO_COLORS[5].base, dark: DOMINO_COLORS[5].dark, color: '#fff',
      onTap: () => Ads.showRewarded('+' + TUNE.adCoins + ' coins', () => { SAVE.coins += TUNE.adCoins; persist(); Sound.buy(); }),
    });
  }

  function drawUpgrades(x, y, w) {
    const rowH = 64, gap = 8;
    DATA.upgrades.forEach((u, i) => {
      const lv = SAVE.upgrades[u.id] || 0, max = u.cost.length, ry = y + i * (rowH + gap);
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; rr(ctx, x, ry, w, rowH, 16); ctx.fill();
      const P = DOMINO_COLORS[(i + 3) % DOMINO_COLORS.length];
      ctx.fillStyle = P.base; ctx.beginPath(); ctx.arc(x + 30, ry + rowH / 2, 19, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(x + 30, ry + rowH / 2); drawGlyph(u.icon, 24); ctx.restore();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '16px ' + FONT_DISPLAY; ctx.fillStyle = '#fff';
      ctx.fillText(u.name, x + 58, ry + 17);
      for (let k = 0; k < max; k++) { // level pips
        ctx.fillStyle = k < lv ? C.gold : 'rgba(255,255,255,0.18)';
        rr(ctx, x + 58 + ctx.measureText(u.name).width + 8 + k * 11, ry + 13, 8, 8, 2); ctx.fill();
      }
      ctx.font = '800 11px ' + FONT_UI; ctx.fillStyle = C.dim;
      const text = lv < max ? 'Next: ' + u.desc(lv + 1) : u.desc(max);
      wrap(text, w - 160).slice(0, 2).forEach((s, k) => ctx.fillText(s, x + 58, ry + 36 + k * 13));
      const bx = x + w - 88, by = ry + 14;
      if (lv >= max) {
        ctx.font = '16px ' + FONT_DISPLAY; ctx.fillStyle = C.gold; ctx.textAlign = 'center';
        ctx.fillText('MAX', bx + 39, by + 18);
      } else {
        const price = u.cost[lv];
        button(bx + denyShake('upgrade:' + u.id), by, 78, 34, String(price), { size: 16, coin: true, disabled: SAVE.coins < price, label: 'upgrade:' + u.id,
          onTap: () => buy(price, () => { SAVE.upgrades[u.id] = lv + 1; }, 'upgrade:' + u.id) });
      }
    });
    // erase progress (two taps)
    const ry = y + DATA.upgrades.length * (rowH + gap) + 6;
    if (ry + 20 < L.H - L.bottom - 76) {
      ctx.font = '800 11px ' + FONT_UI; ctx.textAlign = 'center'; ctx.fillStyle = G.resetArm > 0 ? '#ff8a9d' : 'rgba(255,255,255,0.35)';
      const label = G.resetArm > 0 ? 'Tap again to erase all coins, upgrades and skins' : 'Reset progress';
      ctx.fillText(label, x + w / 2, ry + 8);
      addButton(x + w / 2 - 150, ry - 6, 300, 28, () => {
        if (G.resetArm > 0) {
          store.set(SAVE_KEY, null);
          SAVE = loadSave(); SAVE.best = 0; SAVE.coins = 0; persist();
          G.resetArm = 0; toast('PROGRESS ERASED', 'Starting fresh.', 0); goTitle(); openShop('upgrades');
        } else G.resetArm = 3;
      }, 'reset');
    }
  }

  function gridCard(i, x, y, w) {
    const cols = 2, gap = 10, cardW = (w - gap) / 2, cardH = 134;
    return { x: x + (i % cols) * (cardW + gap), y: y + Math.floor(i / cols) * (cardH + gap), w: cardW, h: cardH, shake: 0 };
  }

  // Shared footer of a runner/domino card: SELECTED, TAP TO USE, or the price.
  function cardStatus(c, owned, selected, price) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (selected) { ctx.font = '13px ' + FONT_DISPLAY; ctx.fillStyle = DOMINO_COLORS[3].base; ctx.fillText('SELECTED', c.x + c.w / 2, c.y + c.h - 16); }
    else if (owned) { ctx.font = '13px ' + FONT_DISPLAY; ctx.fillStyle = '#fff'; ctx.fillText('TAP TO USE', c.x + c.w / 2, c.y + c.h - 16); }
    else {
      ctx.font = '16px ' + FONT_DISPLAY;
      const s = String(price), tw = ctx.measureText(s).width, ox = c.x + c.w / 2 + c.shake;
      drawCoin(ox - tw / 2 - 6, c.y + c.h - 16, 8);
      ctx.fillStyle = SAVE.coins >= price ? C.gold : '#ff8a9d'; ctx.textAlign = 'left';
      ctx.fillText(s, ox - tw / 2 + 6, c.y + c.h - 15);
    }
  }

  function drawRunnerGrid(x, y, w) {
    DATA.runners.forEach((r, i) => {
      const c = gridCard(i, x, y, w), owned = SAVE.owned.runner.includes(r.id), selected = SAVE.runner === r.id;
      c.shake = denyShake('runner:' + r.id);
      ctx.fillStyle = selected ? 'rgba(63,217,138,0.16)' : 'rgba(255,255,255,0.07)'; rr(ctx, c.x, c.y, c.w, c.h, 16); ctx.fill();
      if (selected) { ctx.strokeStyle = DOMINO_COLORS[3].base; ctx.lineWidth = 2; rr(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, 15); ctx.stroke(); }
      ctx.fillStyle = 'rgba(4,6,28,0.35)'; ctx.beginPath(); ctx.ellipse(c.x + c.w / 2 + 2, c.y + 40, 20, 14, 0, 0, Math.PI * 2); ctx.fill();
      drawRunner(r, c.x + c.w / 2, c.y + 34, 19, 0, 1, mod(G.clock + i, 3.4) < 0.1);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '16px ' + FONT_DISPLAY; ctx.fillStyle = '#fff'; ctx.fillText(r.name, c.x + c.w / 2, c.y + 70);
      ctx.font = '800 10px ' + FONT_UI; ctx.fillStyle = C.dim;
      wrap(r.perkText, c.w - 16).slice(0, 2).forEach((s, k) => ctx.fillText(s, c.x + c.w / 2, c.y + 86 + k * 12));
      cardStatus(c, owned, selected, r.price);
      addButton(c.x, c.y, c.w, c.h, () => {
        if (owned) { SAVE.runner = r.id; persist(); Sound.click(); }
        else buy(r.price, () => { SAVE.owned.runner.push(r.id); SAVE.runner = r.id; }, 'runner:' + r.id);
      }, 'runner:' + r.id);
    });
  }

  function drawSetGrid(x, y, w) {
    DATA.sets.forEach((set, i) => {
      const c = gridCard(i, x, y, w), owned = SAVE.owned.set.includes(set.id), selected = SAVE.set === set.id;
      c.shake = denyShake('set:' + set.id);
      ctx.fillStyle = selected ? 'rgba(63,217,138,0.16)' : 'rgba(255,255,255,0.07)'; rr(ctx, c.x, c.y, c.w, c.h, 16); ctx.fill();
      if (selected) { ctx.strokeStyle = DOMINO_COLORS[3].base; ctx.lineWidth = 2; rr(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, 15); ctx.stroke(); }
      const cols = setColors(set), tw = Math.min(46, (c.w - 28) / 3), th = tw / 2;
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.translate(c.x + c.w / 2 + (k - 1) * (tw + 4), c.y + 34);
        ctx.rotate((k - 1) * 0.18);
        drawTile(-tw / 2, -th / 2, tw, th, cols[(k * 2) % cols.length], [k + 2, 6 - k]);
        ctx.restore();
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '16px ' + FONT_DISPLAY; ctx.fillStyle = '#fff'; ctx.fillText(set.name, c.x + c.w / 2, c.y + 70);
      ctx.font = '800 10px ' + FONT_UI; ctx.fillStyle = C.dim;
      ctx.fillText('Domino set', c.x + c.w / 2, c.y + 86);
      cardStatus(c, owned, selected, set.price);
      addButton(c.x, c.y, c.w, c.h, () => {
        if (owned) { SAVE.set = set.id; persist(); Sound.click(); }
        else buy(set.price, () => { SAVE.owned.set.push(set.id); SAVE.set = set.id; }, 'set:' + set.id);
      }, 'set:' + set.id);
    });
  }

  // ---- pick-a-perk cards
  function drawPerkChoice() {
    const ch = G.choosing, W = L.W;
    const a = clamp(ch.t / 0.25, 0, 1);
    ctx.fillStyle = 'rgba(8,10,35,' + 0.72 * a + ')';
    ctx.fillRect(0, 0, W, L.H);
    const cw = Math.min(340, W - 32), ch2 = 86, gap = 12;
    const total = 3 * ch2 + 2 * gap;
    const y0 = L.H / 2 - total / 2 + 20;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = a;
    outlined('PICK A PERK', W / 2, y0 - 46, 34, C.gold);
    ctx.font = '800 13px ' + FONT_UI; ctx.fillStyle = C.dim;
    ctx.fillText('The game is paused', W / 2, y0 - 16);
    ch.options.forEach((p, i) => {
      const s = easeOutBack(clamp((ch.t - 0.08 * i) / 0.3, 0, 1));
      const x = W / 2 - cw / 2, y = y0 + i * (ch2 + gap);
      ctx.save();
      ctx.translate(W / 2, y + ch2 / 2); ctx.scale(s, s); ctx.translate(-W / 2, -(y + ch2 / 2));
      ctx.fillStyle = C.ivoryDark; rr(ctx, x, y + 6, cw, ch2, 20); ctx.fill();
      ctx.fillStyle = C.ivory; rr(ctx, x, y, cw, ch2, 20); ctx.fill();
      const P = DOMINO_COLORS[(i * 2 + 1) % DOMINO_COLORS.length];
      ctx.fillStyle = P.base; ctx.beginPath(); ctx.arc(x + 42, y + ch2 / 2, 26, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(x + 42, y + ch2 / 2); drawGlyph(p.icon, 32); ctx.restore();
      const lv = G.perkLevels[p.id] || 0;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '19px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText(p.name, x + 82, y + 24);
      if (p.max > 1 && p.max < 9) {
        const nw = ctx.measureText(p.name).width;
        for (let k = 0; k < p.max; k++) { ctx.fillStyle = k < lv ? DOMINO_COLORS[3].base : k === lv ? C.gold : 'rgba(27,22,53,0.15)'; rr(ctx, x + 90 + nw + k * 12, y + 19, 9, 9, 2); ctx.fill(); }
      }
      ctx.font = '800 12.5px ' + FONT_UI; ctx.fillStyle = 'rgba(27,22,53,0.72)';
      wrap(p.desc(lv + 1), cw - 100).slice(0, 2).forEach((s2, k) => ctx.fillText(s2, x + 82, y + 50 + k * 16));
      ctx.restore();
      if (ch.t > 0.35) addButton(x, y, cw, ch2 + 6, () => choosePerk(p), 'perk:' + p.id);
    });
    ctx.globalAlpha = 1;
  }

  // ---- results after you're knocked off
  function drawGameOver() {
    const a = clamp((G.deadT - 0.45) / 0.35, 0, 1);
    if (a <= 0 || !G.final) return;
    ctx.fillStyle = 'rgba(8,10,35,' + 0.66 * a + ')';
    ctx.fillRect(0, 0, L.W, L.H);
    const cx = L.W / 2, pw = Math.min(320, L.W - 40), ph = 250;
    const canAd = G.final.coins > 0 && !G.adUsed;
    const total = ph + 20 + (canAd ? 62 : 0) + 72 + 56;
    const px = cx - pw / 2, py = Math.max(L.top + 64, (L.H - total) / 2) + (1 - easeOutCubic(a)) * 50;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = C.ivoryDark; rr(ctx, px, py + 9, pw, ph, 26); ctx.fill();
    ctx.fillStyle = C.ivory; rr(ctx, px, py, pw, ph, 26); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '30px ' + FONT_DISPLAY; ctx.fillStyle = '#e8394f';
    ctx.fillText('KNOCKED OFF!', cx, py + 38);
    ctx.font = '900 11px ' + FONT_UI; ctx.fillStyle = 'rgba(27,22,53,0.5)';
    ctx.fillText('DOMINOES LAID', cx, py + 68);
    ctx.font = '52px ' + FONT_DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText(String(G.final.score), cx, py + 103);
    const dy = py + 136;
    ctx.strokeStyle = 'rgba(27,22,53,0.18)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px + 26, dy); ctx.lineTo(px + pw - 26, dy); ctx.stroke();
    ctx.fillStyle = '#c9a24a'; ctx.beginPath(); ctx.arc(cx, dy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2d98a'; ctx.beginPath(); ctx.arc(cx - 1.5, dy - 1.5, 2.2, 0, Math.PI * 2); ctx.fill();
    if (G.newBest) {
      ctx.fillStyle = C.gold; rr(ctx, cx - 62, dy + 14, 124, 28, 14); ctx.fill();
      ctx.font = '17px ' + FONT_DISPLAY; ctx.fillStyle = C.ink; ctx.fillText('NEW BEST!', cx, dy + 29);
    } else {
      ctx.font = '20px ' + FONT_DISPLAY; ctx.fillStyle = C.ink; ctx.fillText('BEST  ' + SAVE.best, cx, dy + 28);
    }
    ctx.font = '22px ' + FONT_DISPLAY;
    const coinText = '+' + G.final.coins + (G.adUsed ? ' x2' : ''), ctw = ctx.measureText(coinText).width;
    drawCoin(cx - ctw / 2 - 8, dy + 63, 10);
    ctx.fillStyle = C.goldDark; ctx.textAlign = 'left'; ctx.fillText(coinText, cx - ctw / 2 + 6, dy + 64);
    ctx.textAlign = 'center';
    ctx.font = '800 12px ' + FONT_UI; ctx.fillStyle = 'rgba(27,22,53,0.62)';
    ctx.fillText(G.final.time.toFixed(1) + ' s  ·  chain x' + G.final.speed.toFixed(1) + '  ·  ' + G.run.crates + ' crates  ·  ' + G.run.perks + ' perks', cx, dy + 94);
    ctx.restore();
    if (G.deadT < 0.9) return;
    let by = py + ph + 22;
    if (canAd) {
      button(px, by, pw, 50, 'WATCH AD: DOUBLE COINS', { size: 17, fill: DOMINO_COLORS[5].base, dark: DOMINO_COLORS[5].dark, color: '#fff',
        onTap: () => Ads.showRewarded('+' + G.final.coins + ' more coins', () => { SAVE.coins += G.final.coins; G.adUsed = true; persist(); Sound.buy(); }) });
      by += 62;
    }
    button(px, by, pw, 60, 'PLAY AGAIN', { size: 28, onTap: startGame });
    button(px + pw / 2 - 70, by + 74, 140, 42, 'HOME', { size: 16, fill: 'rgba(255,255,255,0.14)', dark: 'rgba(0,0,0,0.25)', color: '#fff', onTap: goTitle });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,35,0.78)';
    ctx.fillRect(0, 0, L.W, L.H);
    const cx = L.W / 2, w = Math.min(280, L.W - 48), y = L.H / 2 - 110;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    outlined('PAUSED', cx, y, 46, '#fff');
    button(cx - w / 2, y + 50, w, 58, 'RESUME', { size: 26, onTap: () => { G.paused = false; Sound.click(); } });
    button(cx - w / 2, y + 124, w, 46, SAVE.muted ? 'SOUND: OFF' : 'SOUND: ON', { size: 17, fill: 'rgba(255,255,255,0.14)', dark: 'rgba(0,0,0,0.25)', color: '#fff', onTap: () => Sound.toggle() });
    button(cx - w / 2, y + 184, w, 46, 'QUIT TO HOME', { size: 17, fill: 'rgba(255,255,255,0.14)', dark: 'rgba(0,0,0,0.25)', color: '#ff9fb0',
      onTap: () => { const c = G.run.coins; endRun(); goTitle(); toast('RUN ENDED', 'You kept the ' + c + ' coins you collected.', 0); } });
  }

  // The rewarded-ad stand-in: a 3-second countdown, then the reward.
  function drawAd() {
    const a = G.ad, cx = L.W / 2, cy = L.H / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.94)';
    ctx.fillRect(0, 0, L.W, L.H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 12px ' + FONT_UI; ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('TEST AD', cx, cy - 110);
    ctx.font = '800 15px ' + FONT_UI; ctx.fillStyle = '#fff';
    ctx.fillText('A rewarded video ad will play here.', cx, cy - 84);
    const k = clamp(a.t / a.len, 0, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = C.gold;
    ctx.beginPath(); ctx.arc(cx, cy, 44, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
    if (k < 1) {
      ctx.font = '36px ' + FONT_DISPLAY; ctx.fillStyle = '#fff';
      ctx.fillText(String(Math.ceil(a.len - a.t)), cx, cy + 2);
    } else {
      drawCoin(cx, cy, 22);
      ctx.font = '22px ' + FONT_DISPLAY; ctx.fillStyle = C.gold;
      ctx.fillText(a.rewardText, cx, cy + 74);
      button(cx - 100, cy + 104, 200, 54, 'COLLECT', { size: 24, onTap: () => { const r = a.onReward; G.ad = null; r(); } });
    }
  }

  function render() {
    buttons = [];
    let sx = 0, sy = 0;
    if (G.shake > 0.2) { const m = reduceMotion ? 0.25 : 1; sx = rand(-1, 1) * G.shake * m; sy = rand(-1, 1) * G.shake * m; }
    const z = L.zoom * G.camZoom * L.dpr;
    ctx.setTransform(z, 0, 0, z, L.dpr * (L.W / 2 + sx) - G.cam.x * z, L.dpr * (L.H / 2 + sy) - G.cam.y * z);
    const v = view();
    drawGround(v);
    drawDecor(v);
    drawItems(v);
    if (G.player.dead) drawPlayer();
    drawDominoes(v);
    drawSolids(v);
    if (G.state === 'play') drawShortcuts();
    drawRings();
    if (!G.player.dead) drawPlayer();
    drawParticles();
    drawTexts();

    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    if (G.state === 'play' || G.state === 'dead') drawHUD();
    if (G.banner && G.state === 'play') drawBanner();
    if (G.state === 'title') drawTitle();
    if (G.state === 'shop') drawShop();
    if (G.state === 'dead') drawGameOver();
    if (G.choosing) drawPerkChoice();
    if (G.paused && G.state === 'play') drawPaused();
    if (G.flash > 0.01) { ctx.fillStyle = 'rgba(' + G.flashColor + ',' + G.flash * 0.6 + ')'; ctx.fillRect(0, 0, L.W, L.H); }
    drawToast();
    if (G.ad) { buttons = []; drawAd(); }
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

  // handy in the browser console while tuning, e.g. knockOff.SAVE.coins = 5000 or knockOff.G.t = 60
  // step and choosePerk let a test script play whole rounds instantly
  window.knockOff = { G, TUNE, get SAVE() { return SAVE; }, get buttons() { return buttons; }, start: startGame, step: update, choosePerk };
})();
