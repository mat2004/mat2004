/* Short Fuse: screens, camera, effects, sound, saving and ads. Rules are in core.js, drawing in draw.js, content in data.js. */
'use strict';
(() => {
  const $ = id => document.getElementById(id), { clamp, lerp, dist, STEP } = Core;
  const stage = $('stage'), g = stage.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- saving (on this phone)
  const KEY = 'shortfuse.v1';
  const fresh = { max: 1, stars: {}, coins: 0, own: { runners: ['pip'], fuses: ['classic'], fireworks: ['peony'] }, use: { runners: 'pip', fuses: 'classic', fireworks: 'peony' }, mute: false };
  let S = structuredClone(fresh);
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.max >= 1) S = { ...S, ...o, own: { ...S.own, ...o.own }, use: { ...S.use, ...o.use } }; } catch (e) { /* private mode */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  const bitsOf = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1); // stars are kept as 3 yes/no goals per level
  const starTotal = () => Object.values(S.stars).reduce((a, m) => a + bitsOf(m), 0);
  const skin = k => DATA[k].find(d => d.id === S.use[k]) || DATA[k][0];
  const skins = () => ({ runner: skin('runners'), fuse: skin('fuses') });

  // ---------------------------------------------------------------- sound, made in code
  let ac = null, noise = null;
  function unlock() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== 'running') ac.resume(); } catch (e) { /* no sound */ } }
  function tone(a, b, dur, vol, type, delay) { if (S.mute || !ac) return; const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), v = ac.createGain(); o.type = type || 'triangle'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + dur); }
  function hiss(freq, dur, vol, type) { if (S.mute || !ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq, t); if (f.type === 'lowpass') f.frequency.exponentialRampToValueAtTime(60, t + dur); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(v).connect(ac.destination); s.start(t, Math.random() * 0.4, dur); }
  const SFX = {
    wire: n => { tone(520 * Math.pow(1.0595, n * 2), 1040 * Math.pow(1.0595, n * 2), 0.16, 0.2); }, spark: () => { tone(1300, 1900, 0.12, 0.12, 'sine'); tone(1900, 2500, 0.14, 0.1, 'sine', 0.07); },
    boom: () => { hiss(1500, 0.55, 0.4); tone(130, 35, 0.35, 0.3, 'sine'); }, whoosh: () => { tone(500, 1900, 0.5, 0.04, 'sine'); hiss(3000, 0.3, 0.05, 'highpass'); }, bad: () => { hiss(900, 0.8, 0.5); tone(280, 50, 0.6, 0.25, 'square'); },
    cross: () => { tone(400, 200, 0.12, 0.2, 'square'); tone(400, 200, 0.12, 0.2, 'square', 0.15); }, douse: () => hiss(5000, 0.6, 0.25, 'highpass'), boots: () => tone(300, 900, 0.3, 0.2), bounce: () => tone(180, 720, 0.28, 0.3, 'sine'), bonk: () => tone(300, 80, 0.2, 0.4), push: () => tone(200, 90, 0.15, 0.4, 'square'),
    ready: () => [659, 784, 988].forEach((f, i) => tone(f, f, 0.16, 0.16, 'triangle', i * 0.08)), win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.3, 0.16, 'triangle', i * 0.09)), coin: () => { tone(980, 980, 0.07, 0.14, 'square'); tone(1320, 1320, 0.16, 0.12, 'square', 0.07); }, beat: k => tone(120, 60, 0.12, 0.12 + 0.3 * k, 'sine'), fizz: k => hiss(5500, 0.07, 0.015 + 0.06 * k, 'highpass'),
  };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* not on this phone */ } };

  // ---------------------------------------------------------------- ads
  // Placeholders. A store build sets window.ShortFuseAds = { rewarded(): Promise<boolean>, between(): Promise } and these use it.
  let adTimer = 0, wins = 0, lastAd = -1e9;
  const Ads = {
    async rewarded() { const sdk = window.ShortFuseAds; return sdk ? sdk.rewarded().catch(() => false) : placeholder('You get your reward when it ends'); },
    async between(n) {
      const A = DATA.ads, now = performance.now() / 1000; if (n < A.firstLevel || wins < A.everyWins || now - lastAd < A.minGap) return;
      wins = 0; const sdk = window.ShortFuseAds; await (sdk ? sdk.between().catch(() => {}) : placeholder('A short break between levels')); lastAd = performance.now() / 1000;
    },
  };
  function placeholder(why) { return new Promise(done => { let n = 3; sheet(`<div class="adbox"><b>Placeholder ad</b>${why}</div><p id="count"></p>`); const tick = () => { if (!n) { close(); return done(true); } $('count').textContent = `Closes in ${n--}`; adTimer = setTimeout(tick, 1000); }; tick(); }); }

  // ---------------------------------------------------------------- effects
  const fx = { bits: [], up: [], words: [], shake: 0 };
  let sky = null; // the fireworks show after a win
  function burst(x, y, n, v, colors, r) { for (let i = 0; i < n && fx.bits.length < 400; i++) { const a = Math.random() * 7, q = v * (0.3 + Math.random() * 0.7); fx.bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.4 + Math.random() * 0.6, c: colors[i % colors.length], r: (r || 4) * (0.6 + Math.random() * 0.8) }); } }
  const word = (s, o, c) => fx.words.push({ s, x: o.x, y: o.y - 30, c: c || '#fff', t: 0, life: 1 });
  function stepFx(dt) {
    fx.shake *= 0.88; if (still) fx.shake = 0;
    for (const b of fx.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.95; b.vy *= 0.95; } fx.bits = fx.bits.filter(b => b.t < b.life);
    for (const o of fx.up) { o.t += dt; if (o.t > 0.8) { burst(o.x, o.y - 270, 22, 260, [COLORS[o.c], '#fff'], 5); if (G.mode === 'play') SFX.boom(); } } fx.up = fx.up.filter(o => o.t <= 0.8);
    for (const o of fx.words) o.t += dt; fx.words = fx.words.filter(o => o.t < o.life);
  }
  // Every rocket of the level goes up over the darkened field.
  function startSky(run) {
    const n = run.rockets.length, gap = Math.min(0.24, 2.6 / n);
    sky = { t: 0, end: 0.9 + n * gap + 0.9, shells: run.rockets.map((o, i) => ({ at: i * gap, c: COLORS[o.c], x: 0.5 + (i % 2 ? 1 : -1) * (0.1 + ((i * 0.37) % 0.27)), y: 0.2 + (i * 0.29) % 0.3, big: 1 })).concat(run.L.kind === 'show' ? COLORS.map((c, i) => ({ at: n * gap + 0.1, c, x: 0.14 + i * 0.12, y: 0.24 + (i % 2) * 0.12, big: 1.2 })) : []) };
  }
  function drawSky(W, H, dt) {
    sky.t += dt; g.fillStyle = `rgba(20,13,48,${clamp(sky.t * 2, 0, 0.82)})`; g.fillRect(0, 0, W, H);
    for (const s of sky.shells) {
      const t = sky.t - s.at; if (t < 0) continue; const x = s.x * W, y = s.y * H, rise = 0.6;
      if (t < rise) { const k = 1 - Math.pow(1 - t / rise, 2), py = lerp(H + 20, y, k); if (!s.up) { s.up = 1; SFX.whoosh(); } for (let i = 0; i < 5; i++) D.circle(g, x + Math.sin(t * 30 + i) * 1.5, py + i * 9, 5 - i, i ? '#ffb52e' : '#fff6cf'); continue; }
      if (!s.p) { s.p = D.pattern(S.use.fireworks); SFX.boom(); buzz(15); }
      const u = t - rise, R = 135 * s.big, grow = 1 - Math.exp(-u * 4.5);
      const glow = (r, c, k) => { if (k <= 0 || r <= 0) return; const e = g.createRadialGradient(x, y, 0, x, y, r); e.addColorStop(0, c); e.addColorStop(1, c + '00'); g.globalAlpha = k; g.fillStyle = e; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
      glow(R * 1.5, s.c, 0.55 - u * 0.5); glow(80, '#ffffff', 1 - u / 0.18);
      for (const p of s.p) { const a = clamp(1.25 - u / (p.slow || 1), 0, 1); if (!a) continue; const fall = 30 * (p.fall || 1) * u * u; const q0 = 1 - Math.exp(-Math.max(0, u - 0.09) * 4.5), px = x + p.vx * R * grow, py = y + p.vy * R * grow + fall; g.globalAlpha = a * 0.6; g.beginPath(); g.moveTo(x + p.vx * R * q0, y + p.vy * R * q0 + fall * 0.8); g.lineTo(px, py); g.strokeStyle = s.c; g.lineWidth = 4; g.lineCap = 'round'; g.stroke(); g.globalAlpha = a; D.circle(g, px, py, 5.2 * (0.45 + a * 0.55), p.white ? '#fff' : s.c); D.circle(g, px, py, 2.2 * a, '#fff'); } g.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- playing
  const G = { mode: 'home', run: null, n: 1, fails: 0, revived: false, paused: false, over: 0, cam: { x: 0, y: 0, z: 0.5 }, zoom: 0, danger: 0, beat: 0, fizz: 0 };
  let W = 400, H = 800, stick = null, pid = null, token = 0;
  const events = {
    go() { if (G.mode === 'play') $('tip').classList.remove('on'); },
    wire(o) { o.pop = G.run.clock; burst(o.x, o.y, 14, 130, [COLORS[o.c], '#fff']); SFX.wire(G.run.rockets.length - G.run.left); buzz(12); },
    ready(o) { word('Hit the plunger!', G.run.me, '#ffd23a'); SFX.ready(); burst(o.x, o.y, 20, 160, ['#ffd23a', '#fff']); },
    spark(o) { word(`${G.run.got} of 3`, o, '#ffd23a'); SFX.spark(); burst(o.x, o.y, 10, 120, ['#ffd23a', '#fff6cf']); },
    cross(o) { word('Crossed!', o, '#ff8a9c'); SFX.cross(); buzz(30); }, jump(o) { burst(o.x, o.y, 18, 180, ['#ffd23a', '#ff7a2e']); SFX.douse(); },
    launch(o) { fx.up.push({ x: o.x, y: o.y, c: o.c, t: 0 }); SFX.whoosh(); }, douse(o) { burst(o.x, o.y, 24, 140, ['#7fd8ff', '#fff']); word('Doused!', G.run.me, '#7fd8ff'); SFX.douse(); },
    boots(o) { word('Zoom!', o); SFX.boots(); }, bounce(o) { word('Boing!', o, '#7fd8ff'); SFX.bounce(); buzz(20); }, land(o) { burst(o.x, o.y + 8, 10, 100, ['#ffffffb0']); }, bonk(o) { fx.shake = 8; word('Bonk!', o); SFX.bonk(); buzz(50); },
    won(o) { SFX.push(); buzz(40); fx.shake = 6; burst(o.x, o.y, 20, 200, ['#ffd23a', '#ff5d5d']); },
    finale() { $('hud').hidden = true; fx.shake = 12; startSky(G.run); SFX.win(); },
    lost(o) { fx.shake = 16; burst(o.x, o.y, 60, 320, ['#ff3d2e', '#ff9f2e', '#ffd23a', '#444'], 8); SFX.bad(); buzz(160); G.over = 0.9; },
  };
  const quiet = {}; for (const k in events) quiet[k] = () => {}; quiet.wire = o => { o.pop = G.run.clock; }; quiet.launch = o => fx.up.push({ x: o.x, y: o.y, c: o.c, t: 0 });
  function begin(n, demo) {
    const L = Core.level(n); fx.bits = []; fx.up = []; fx.words = []; sky = null; stick = null; pid = null;
    G.run = new Core.Run(L, L.flame, (k, d) => (demo ? quiet : events)[k](d));
    Object.assign(G, { n, revived: false, paused: false, over: 0, zoom: 0, danger: 0, cam: fit(L) });
  }
  function play(n) {
    token++; begin(n, false); G.mode = 'play'; close(); $('home').hidden = true; $('hud').hidden = false; $('lvl').textContent = { show: `Level ${n}: big show`, hard: `Level ${n}: hard` }[G.run.L.kind] || `Level ${n}`;
    $('hud').hidden = false; tip(DATA.tips[n] || (G.run.L.kind === 'show' ? 'Big show! Extra rockets, extra coins' : 'Plan your route, then drag to run'), true);
  }
  function home() { token++; clearTimeout(adTimer); close(); G.mode = 'home'; $('home').hidden = false; $('hud').hidden = true; begin(S.max, true); labels(); }
  function labels() { document.querySelectorAll('.coins').forEach(e => { e.innerHTML = `<i class="coin"></i>${S.coins}`; }); $('b-play').textContent = `Play level ${S.max}`; $('where').textContent = `${DATA.worlds[Math.floor((S.max - 1) / 10) % 5].name}, ${starTotal()} stars`; $('b-mute').innerHTML = `<svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${S.mute ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'}</svg>`; }
  function tip(s, stay) { $('tip').innerHTML = '<span></span>'; $('tip').firstChild.textContent = s; $('tip').classList.add('on'); clearTimeout(tip.t); if (!stay) tip.t = setTimeout(() => $('tip').classList.remove('on'), 2500); }
  const top = () => (G.mode === 'play' ? 92 : 0);
  function fit(L) { const z = Math.min((W - 8) / (L.w + 32), (H - top() - 70) / (L.h + 40)); return { x: L.w / 2, y: L.h / 2 - (top() + (G.mode === 'play' ? 36 : 0)) / 2 / z, z }; }
  function camera(dt) {
    const r = G.run, L = r.L, demo = G.mode === 'home', close = r.state === 'run' || r.state === 'lost', whole = fit(L);
    if (demo && still) { G.cam = whole; return; }
    G.zoom = clamp(G.zoom + (close ? dt * 1.8 : r.state === 'won' ? -dt * 1.6 : 0), 0, 1);
    const z = Math.max(whole.z, 0.92), hw = W / z / 2, hh = H / z / 2, t = top() / z, m = 34, mid = (v, a, b) => (a > b ? (a + b) / 2 : clamp(v, a, b));
    const near = { x: mid(r.me.x + r.me.dx * 30, hw - m, L.w - hw + m), y: mid(r.me.y + r.me.dy * 30, hh - m - t, L.h - hh + m + 20), z };
    if (!camera.near || dist(camera.near, near) > 400) camera.near = near; camera.near.x += (near.x - camera.near.x) * 0.12; camera.near.y += (near.y - camera.near.y) * 0.12;
    const k = G.zoom * G.zoom * (3 - 2 * G.zoom); G.cam = { x: lerp(whole.x, camera.near.x, k), y: lerp(whole.y, camera.near.y, k), z: lerp(whole.z, z, k) };
  }

  // ---------------------------------------------------------------- win and lose
  const STAR = '<svg viewBox="0 0 60 58"><path d="M30 3l8 17 19 2-14 13 4 19-17-10-17 10 4-19L3 22l19-2z" fill="FILL" stroke="EDGE" stroke-width="4" stroke-linejoin="round"/></svg>';
  const starSvg = on => STAR.replace('FILL', on ? '#ffd23a' : '#efe6d4').replace('EDGE', on ? '#e09a1a' : '#d3c8b0');
  const minis = m => `<svg viewBox="0 0 66 20">${[1, 2, 4].map((b, i) => `<path transform="translate(${i * 22 + 1} 0) scale(.34)" d="M30 3l8 17 19 2-14 13 4 19-17-10-17 10 4-19L3 22l19-2z" fill="${m & b ? '#ffb52e' : '#cdbfe0'}"/>`).join('')}</svg>`;
  function sheet(html, on, low) { $('sheet').className = low ? 'low' : ''; $('sheet').innerHTML = `<div>${html}</div>`; $('sheet').hidden = false; $('sheet').scrollTop = 0; for (const id in on || {}) if ($(id)) $(id).onclick = on[id]; }
  function close() { $('sheet').hidden = true; $('sheet').textContent = ''; }
  function won() {
    const r = G.run, n = G.n, R = DATA.rewards, m = 1 | (r.got === 3 ? 2 : 0) | (r.crossed ? 0 : 4), old = S.stars[n] || 0, extra = bitsOf(m | old) - bitsOf(old);
    const pay = (r.L.kind === 'show' ? R.show : r.L.kind ? R.hard : R.win) + r.got * R.spark + extra * R.star;
    S.stars[n] = m | old; S.max = Math.max(S.max, n + 1); S.coins += pay; store(); wins++; G.fails = 0; G.mode = 'done'; $('hud').hidden = true; SFX.coin();
    const me = token; setTimeout(() => { if (me === token) Core.level(n + 1); }, 350); // make the next level while you look at your stars
    const next = async () => { close(); await Ads.between(n); if (me === token) play(n + 1); };
    const show = got => sheet(`<h2>Level ${n} done</h2><div class="goals"><div>${starSvg(1)}Show finished</div><div>${starSvg(m & 2)}${r.got} of 3 sparks</div><div>${starSvg(m & 4)}${r.crossed ? 'Fuse crossed' : 'Never crossed'}</div></div><div class="earn"><i class="coin"></i>+${got}</div><button class="go" id="s-next">Level ${n + 1}</button>${got === pay ? '<button class="ad" id="s-x2">Double coins</button>' : ''}<div class="row" style="margin:0"><button id="s-again">Replay</button><button id="s-home">Home</button></div>`,
      { 's-next': next, 's-again': () => play(n), 's-home': home, 's-x2': async () => { if (await Ads.rewarded() && me === token) { S.coins += pay; store(); SFX.coin(); show(pay * 2); } else if (me === token) show(pay); } }, true);
    show(pay);
  }
  function lost() {
    const r = G.run, n = G.n, left = r.left, me = token; G.fails++;
    const offer = () => sheet(`<h2>${left ? `Caught! ${left} rocket${left > 1 ? 's' : ''} to go` : 'Caught, so close!'}</h2><button class="go" id="s-retry">Try again</button>${G.revived ? '' : '<button class="ad" id="s-rev">Push the flame back</button>'}${G.fails >= 3 && n === S.max ? '<button class="ad" id="s-skip">Skip this level</button>' : ''}<button id="s-home">Home</button>`, {
      's-retry': () => play(n), 's-home': home,
      's-rev': async () => { if (!(await Ads.rewarded())) return me === token && offer(); if (me !== token) return; G.revived = true; G.fails--; r.revive(); stick = null; tip('Go!'); },
      's-skip': async () => { if (!(await Ads.rewarded())) return me === token && offer(); if (me !== token) return; G.fails = 0; S.max = Math.max(S.max, n + 1); store(); play(n + 1); },
    });
    offer();
  }
  function pause() {
    if (G.mode !== 'play' || !$('sheet').hidden || !['run', 'ready'].includes(G.run.state)) return; G.paused = true; stick = null; pid = null; G.run.want = { x: 0, y: 0 };
    sheet(`<h2>Paused</h2><button class="go" id="s-go">Keep playing</button><button id="s-retry">Restart level</button><button id="s-mute">Sound: ${S.mute ? 'off' : 'on'}</button><button id="s-home">Home</button>`, { 's-go': () => { close(); G.paused = false; }, 's-retry': () => play(G.n), 's-home': home, 's-mute': () => { S.mute = !S.mute; store(); $('s-mute').textContent = `Sound: ${S.mute ? 'off' : 'on'}`; } });
  }

  // ---------------------------------------------------------------- levels and shop
  function levels(page) {
    const last = Math.floor((S.max - 1) / 10), w = DATA.worlds[page % 5], lap = Math.floor(page / 5) + 1; let h = '';
    for (let n = page * 10 + 1; n <= page * 10 + 10; n++) h += `<button data-n="${n}" ${n > S.max ? 'disabled' : ''} class="${n === S.max ? 'now' : ''}">${n}${minis(S.stars[n] || 0)}</button>`;
    sheet(`<div class="head"><button class="round" id="s-prev" aria-label="Previous world" ${page ? '' : 'disabled'}>‹</button><h2>${w.name}${lap > 1 ? ' ' + lap : ''}</h2><button class="round" id="s-fwd" aria-label="Next world" ${page < last + 1 ? '' : 'disabled'}>›</button></div><div class="grid">${h}</div><p>Stars: finish, all 3 sparks, never cross</p><button id="s-x">Close</button>`, { 's-prev': () => levels(page - 1), 's-fwd': () => levels(page + 1), 's-x': close });
    $('sheet').querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { G.fails = 0; play(+b.dataset.n); }; });
  }
  function shop(tab) {
    const items = DATA[tab], stars = starTotal(), cost = d => (d.stars ? `${Math.min(stars, d.stars)} of ${d.stars} stars` : `<i class="coin"></i>${d.price}`);
    sheet(`<div class="head"><h2>Shop</h2><span class="pill"><i class="coin"></i>${S.coins}</span></div><div class="tabs">${[['runners', 'Runners'], ['fuses', 'Fuses'], ['fireworks', 'Fireworks']].map(t => `<button data-t="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      <div class="items">${items.map((d, i) => { const own = S.own[tab].includes(d.id), on = S.use[tab] === d.id, can = own || (d.stars ? stars >= d.stars : S.coins >= d.price); return `<button data-i="${i}" class="${on ? 'on' : ''}" ${can ? '' : 'disabled'}><canvas width="156" height="140"></canvas>${d.name}<small>${on ? 'In use' : own ? 'Use' : d.stars && can ? 'Claim' : cost(d)}</small></button>`; }).join('')}</div>
      <button class="ad" id="s-ad">Get ${DATA.rewards.ad} coins</button><button id="s-x">Close</button>`, { 's-x': () => { close(); labels(); }, 's-ad': async () => { const me = token; if (await Ads.rewarded()) { S.coins += DATA.rewards.ad; store(); SFX.coin(); } if (me === token) { labels(); shop(tab); } } });
    $('sheet').querySelectorAll('[data-t]').forEach(b => { b.onclick = () => shop(b.dataset.t); });
    $('sheet').querySelectorAll('[data-i]').forEach(b => {
      const d = items[+b.dataset.i], q = b.querySelector('canvas').getContext('2d'); q.scale(2, 2);
      if (tab === 'runners') { q.translate(39, 41); q.scale(1.45, 1.45); D.runner(q, d, 0, 0, 0, 0.5, 0, skin('fuses')); } else if (tab === 'fuses') { for (const [c, w, dash] of [[d.line, 11], [d.dash, 11, [5, 12]]]) { q.beginPath(); q.moveTo(8, 50); q.bezierCurveTo(28, -10, 46, 90, 70, 20); q.lineWidth = w; q.setLineDash(dash || []); if (c === 'rainbow') { const G2 = q.createLinearGradient(8, 0, 70, 0); COLORS.forEach((k, i) => G2.addColorStop(i / 6, k)); q.strokeStyle = G2; q.setLineDash([]); } else q.strokeStyle = c; if (!dash) { q.save(); q.strokeStyle = '#1b1635'; q.lineWidth = 15; q.stroke(); q.restore(); } q.stroke(); } } else { D.rect(q, 4, 2, 70, 66, 12, '#1b1635'); for (const p of D.pattern(d.id)) D.circle(q, 39 + p.vx * 27, 34 + p.vy * 27 + (p.fall ? p.vx * p.vx * 14 : 0), 2, p.white ? '#fff' : COLORS[(+b.dataset.i * 2 + 1) % 7]); }
      b.onclick = () => { if (!S.own[tab].includes(d.id)) { if (!d.stars) S.coins -= d.price; S.own[tab].push(d.id); SFX.coin(); } S.use[tab] = d.id; store(); labels(); shop(tab); };
    });
  }

  // ---------------------------------------------------------------- frame loop
  function size() { const d = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight, k = Math.min(w, h * 0.62, 520) / 400; stage.width = w * d; stage.height = h * d; W = w / k; H = h / k; size.k = k; size.d = d * k; if (G.run) G.cam = fit(G.run.L); }
  let last = 0, acc = 0, demoT = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; const r = G.run, demo = G.mode === 'home';
    if (!G.paused && !(G.mode === 'play' && !$('sheet').hidden)) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        if (demo) { if (still) continue; if (r.state === 'run' || r.state === 'ready') Core.think(r); else if ((demoT += STEP) > 2.5) { demoT = 0; begin(S.max, true); break; } }
        r.step(); stepFx(STEP); camera(STEP);
      }
      if (G.mode === 'play') danger(dt);
      if (G.over > 0 && (G.over -= dt) <= 0) lost();
    }
    g.setTransform(size.d, 0, 0, size.d, 0, 0); D.world(g, W, H, G.run, G.cam, skins(), fx);
    if (G.mode === 'play') {
      const s = G.run; D.arrows(g, W, H, s, G.cam, top(), 0);
      if (G.danger > 0.02 && s.state === 'run') { const e = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62); e.addColorStop(0, '#ff3d2e00'); e.addColorStop(1, '#ff3d2e'); g.globalAlpha = G.danger * (0.55 + 0.25 * Math.sin(now / 90)); g.fillStyle = e; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      if (stick) { D.circle(g, stick.x, stick.y, 46, '#ffffff24'); D.ringOf(g, stick.x, stick.y, 46, '#ffffff50', 2); D.circle(g, stick.x + s.want.x * 32, stick.y + s.want.y * 32, 20, '#ffffff90'); }
      const n = s.left; $('stat').textContent = s.state === 'won' ? 'Here it goes!' : n ? `${n} rocket${n > 1 ? 's' : ''} to wire` : 'To the plunger!';
      const b = $('bar').firstElementChild; b.style.transform = `scaleX(${s.state === 'ready' ? 1 : clamp(s.lead / 45, 0, 1)})`; b.style.background = s.state === 'ready' || s.lead > 26 || s.wait > 0 ? '#3fd98a' : s.lead > 13 ? '#ffd23a' : '#ff5d5d';
    }
    if (sky) { drawSky(W, H, dt); if (G.mode === 'play' && sky.t > sky.end) won(); }
  }
  // How close the flame is: red edges, a heartbeat and a louder fizz
  function danger(dt) { const r = G.run, d = r.state === 'run' && r.wait <= 0 && r.douse <= 0 ? clamp(1 - r.lead / 20, 0, 1) : 0; G.danger += (d - G.danger) * 0.12; if (r.state !== 'run') return; if ((G.fizz -= dt) < 0) { G.fizz = 0.08; SFX.fizz(d); } if (d > 0 && (G.beat -= dt) < 0) { G.beat = lerp(0.6, 0.24, d); SFX.beat(d); } }

  // ---------------------------------------------------------------- touch, mouse, keys
  const at = e => ({ x: e.clientX / size.k, y: e.clientY / size.k });
  stage.addEventListener('pointerdown', e => { unlock(); if (G.mode !== 'play' || !$('sheet').hidden) return; if (sky) { sky.t = Math.max(sky.t, sky.end); return; } if (pid !== null) return; pid = e.pointerId; try { stage.setPointerCapture(pid); } catch (x) { /* gone */ } stick = at(e); });
  stage.addEventListener('pointermove', e => { if (e.pointerId !== pid || !stick) return; const p = at(e), dx = p.x - stick.x, dy = p.y - stick.y, d = Math.hypot(dx, dy); if (d > 7) G.run.want = { x: dx / d, y: dy / d }; if (d > 46) { stick.x = p.x - dx / d * 46; stick.y = p.y - dy / d * 46; } });
  const lift = e => { if (e.pointerId !== pid) return; pid = null; stick = null; if (G.mode === 'play') G.run.want = { x: 0, y: 0 }; };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
  const held = {}, KEYS = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };
  function keys() { if (G.mode !== 'play' || G.paused) return; let x = 0, y = 0; for (const k in held) { x += KEYS[k][0]; y += KEYS[k][1]; } const d = Math.hypot(x, y) || 1; G.run.want = { x: x / d, y: y / d }; }
  addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'p') return pause(); if (KEYS[e.key]) { if (e.key.startsWith('Arrow')) e.preventDefault(); if (!e.repeat) { unlock(); held[e.key] = 1; keys(); } } });
  addEventListener('keyup', e => { if (held[e.key]) { delete held[e.key]; keys(); } }); addEventListener('blur', () => { for (const k in held) delete held[k]; });
  addEventListener('click', unlock); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  $('b-play').onclick = () => { unlock(); G.fails = 0; play(S.max); }; $('b-levels').onclick = () => levels(Math.floor((S.max - 1) / 10)); $('b-shop').onclick = () => shop('runners');
  $('b-pause').onclick = pause; $('b-again').onclick = () => { if (['run', 'ready'].includes(G.run.state) && $('sheet').hidden) play(G.n); };
  $('b-mute').onclick = () => { S.mute = !S.mute; store(); labels(); };
  size(); home(); requestAnimationFrame(frame);
  window.shortFuse = { G, get S() { return S; }, store, play, home, labels }; // for the console: shortFuse.play(25), shortFuse.S.coins = 5000
})();
