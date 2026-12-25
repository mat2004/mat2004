/* Can every level be won? Bots play many levels of each game instantly.
 * node tools/check.js [levels]      (needs Node and Playwright) */
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const max = +process.argv[2] || 60;
  await Promise.all(['fuse', 'doodle', 'ice', 'snow'].map(async id => {
    const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 780 } });
    p.on('pageerror', e => { console.log('PAGE ERROR', e.message); process.exitCode = 1; });
    await p.goto('file://' + path.join(__dirname, '../index.html'), { waitUntil: 'domcontentloaded' });
    const r = await p.evaluate(([id, max]) => {
      const def = Shell.games.find(d => d.id === id), lost = [], secs = [], build = [];
      for (let n = 1; n <= max; n++) {
        const t0 = performance.now(), c = Shell.make(def, n, true); build.push(performance.now() - t0);
        let s = 0; for (; !c.over && s < 60 * 180; s++) { c.game.bot(); c.game.step(1 / 60); }
        secs.push(s / 60); if (c.result !== 'win') lost.push(n + (c.over ? '' : ' (stuck)'));
      }
      const at = n => secs[Math.min(max, n) - 1].toFixed(0) + 's';
      return { won: max - lost.length + '/' + max, lost: lost.join(', '), slowestBuild: Math.max(...build).toFixed(0) + 'ms', time1: at(1), time10: at(10), time30: at(30), time60: at(60) };
    }, [id, max]);
    console.log(id, r); await b.close();
  }));
})();
