/* Plays levels with bots, without a browser:  node tools/check.js [levels] [tries per level]
 * "steady" is the bot that sets the flame speed: it must win every level.
 * "human" reacts slowly, aims badly and sometimes misses that it is about to cross its fuse. */
'use strict';
const Core = require('../core.js'), max = +process.argv[2] || 100, tries = +process.argv[3] || 20;
const lost = [], rows = []; let slow = 0;
for (let n = 1; n <= max; n++) {
  const t0 = process.hrtime.bigint(), L = Core.level(n); slow = Math.max(slow, Number(process.hrtime.bigint() - t0) / 1e6);
  if (Core.trial(L, L.flame).state !== 'won') lost.push(n);
  let w = 0, secs = 0, close = 0;
  for (let i = 0; i < tries; i++) { const rand = Core.rng(n * 1000 + i), r = Core.trial(L, L.flame, { every: 16, noise: 0.45, blind: 0.25, rand }); if (r.state === 'won') { w++; secs += r.t; if (r.minLead < 20) close++; } }
  rows.push({ n, kind: L.kind, win: w / tries, secs: w ? secs / w : 0, close: w ? close / w : 0, flame: L.flame, rockets: L.rockets.length });
}
const avg = (a, k) => a.length ? a.reduce((s, r) => s + r[k], 0) / a.length : 0, pc = v => Math.round(v * 100) + '%';
console.log(`steady bot: ${max - lost.length}/${max}${lost.length ? ' LOST ' + lost.join(', ') : ''}   slowest level to make: ${slow.toFixed(0)} ms`);
for (let i = 0; i < max; i += 10) { const s = rows.slice(i, i + 10), e = s.filter(r => !r.kind), h = s.filter(r => r.kind); console.log(`levels ${i + 1}-${i + s.length}`.padEnd(16), `human wins ${pc(avg(e, 'win'))}, hard levels ${pc(avg(h, 'win'))}, ${avg(s, 'secs').toFixed(0)} s, close calls ${pc(avg(s, 'close'))}, flame ${avg(s, 'flame').toFixed(2)}, rockets ${avg(s, 'rockets').toFixed(0)}, hardest ${s.reduce((a, b) => (b.win < a.win ? b : a)).n} (${pc(Math.min(...s.map(r => r.win)))})`); }
process.exitCode = lost.length ? 1 : 0;
