/*
 * Knock Off — game content: perks, missions, shop upgrades, runners and domino sets.
 * Edit names, prices and numbers here; game.js reads window.KNOCKOFF_DATA.
 *
 * Perks, upgrades and runner perks change the run's modifiers `m`. Every run starts from:
 *   speed 1        walking speed multiplier
 *   genIdle 1      domino making speed while standing still (multiplier)
 *   genMoving 1    domino making speed while walking (multiplier)
 *   maxStock 0     extra pocket space
 *   startStock 0   extra dominoes at the start
 *   magnet 0       distance coins fly to you from (0 = no magnet)
 *   pickup 1       grab distance for crates, coins and power-ups (multiplier)
 *   powerTime 1    power-up duration (multiplier)
 *   powerChance 1  how often power-ups appear (multiplier)
 *   freeEvery 0    every Nth domino is free (0 = never)
 *   coinMult 1     each coin is worth this many
 *   chainSlow 1    chain speed (multiplier)
 *   rushGain 1     how fast the Domino Rush meter fills (multiplier)
 *   rushTime 0     extra seconds of Domino Rush
 *   shield false   start with a shield
 */
window.KNOCKOFF_DATA = {
  // In a run, every so often the game pauses and offers 3 of these. `apply` runs once per level taken.
  perks: [
    { id: 'magnet', name: 'Magnet', icon: 'magnet', max: 3,
      desc: lv => 'Coins fly to you from ' + ['nearby', 'farther away', 'far away'][lv - 1],
      apply: m => { m.magnet += 90; } },
    { id: 'still', name: 'Quick Hands', icon: 'still', max: 3,
      desc: () => 'Make dominoes 40% faster while standing still',
      apply: m => { m.genIdle *= 1.4; } },
    { id: 'move', name: 'On the Go', icon: 'move', max: 3,
      desc: () => 'Make dominoes 30% faster while walking',
      apply: m => { m.genMoving *= 1.3; } },
    { id: 'feet', name: 'Light Feet', icon: 'feet', max: 3,
      desc: () => 'Walk 8% faster',
      apply: m => { m.speed *= 1.08; } },
    { id: 'pocket', name: 'Deep Pockets', icon: 'stack', max: 2,
      desc: () => 'Carry 30 more dominoes',
      apply: m => { m.maxStock += 30; } },
    { id: 'thrifty', name: 'Thrifty', icon: 'tag', max: 3,
      desc: lv => 'Every ' + [8, 6, 4][lv - 1] + 'th domino is free',
      apply: (m, lv) => { m.freeEvery = [8, 6, 4][lv - 1]; } },
    { id: 'arms', name: 'Long Arms', icon: 'arms', max: 2,
      desc: () => 'Grab crates and coins from farther away',
      apply: m => { m.pickup *= 1.5; } },
    { id: 'lucky', name: 'Lucky', icon: 'clover', max: 2,
      desc: () => 'More power-ups appear',
      apply: m => { m.powerChance *= 1.6; } },
    { id: 'battery', name: 'Battery', icon: 'battery', max: 2,
      desc: () => 'Power-ups last 40% longer',
      apply: m => { m.powerTime *= 1.4; } },
    { id: 'golden', name: 'Golden Touch', icon: 'coin', max: 2,
      desc: lv => 'Coins are worth ' + (lv + 1) + 'x',
      apply: m => { m.coinMult += 1; } },
    { id: 'heavy', name: 'Heavy Dominoes', icon: 'weight', max: 3,
      desc: () => 'The chain falls 6% slower',
      apply: m => { m.chainSlow *= 0.94; } },
    { id: 'rushfan', name: 'Rush Lover', icon: 'flame', max: 2,
      desc: () => 'Domino Rush fills 30% faster',
      apply: m => { m.rushGain *= 1.3; } },
    { id: 'wind', name: 'Second Wind', icon: 'shield', max: 9, shield: true, // only offered while you have no shield
      desc: () => 'Get a shield right now',
      apply: () => {} },
  ],

  // Three are active at a time. 'run' missions count one run; 'total' missions add up across runs.
  // After the last tier, targets keep growing by half each time.
  missions: [
    { id: 'lay', stat: 'laid', scope: 'run', tiers: [250, 600, 1000, 1500, 2200],
      text: n => 'Lay ' + n + ' dominoes in one run' },
    { id: 'coins', stat: 'coins', scope: 'run', tiers: [30, 80, 150, 250, 400],
      text: n => 'Collect ' + n + ' coins in one run' },
    { id: 'crates', stat: 'crates', scope: 'run', tiers: [5, 12, 25, 40, 60],
      text: n => 'Grab ' + n + ' crates in one run' },
    { id: 'survive', stat: 'time', scope: 'run', tiers: [60, 120, 180, 240, 300],
      text: n => 'Survive ' + n + ' seconds' },
    { id: 'speed', stat: 'mult', scope: 'run', tiers: [2, 3, 4, 6, 8],
      text: n => 'Last until the chain is x' + n },
    { id: 'boost', stat: 'boosts', scope: 'run', tiers: [3, 8, 15, 25, 40],
      text: n => 'Hit ' + n + ' boost pads in one run' },
    { id: 'perks', stat: 'perks', scope: 'run', tiers: [2, 4, 6, 8, 10],
      text: n => 'Choose ' + n + ' perks in one run' },
    { id: 'big', stat: 'bigCrates', scope: 'total', tiers: [1, 3, 6, 10, 20],
      text: n => 'Grab ' + n + ' big crate' + (n === 1 ? '' : 's') },
    { id: 'rush', stat: 'rushes', scope: 'total', tiers: [1, 3, 6, 10, 20],
      text: n => 'Start Domino Rush ' + n + (n === 1 ? ' time' : ' times') },
    { id: 'powers', stat: 'powers', scope: 'total', tiers: [2, 5, 10, 20, 35],
      text: n => 'Pick up ' + n + ' power-ups' },
    { id: 'total', stat: 'laid', scope: 'total', tiers: [2000, 6000, 15000, 40000, 100000],
      text: n => 'Lay ' + n + ' dominoes in total' },
  ],
  missionReward: tier => 30 + 25 * tier, // coins

  // Permanent upgrades bought with coins. The number of prices is the number of levels.
  upgrades: [
    { id: 'start', name: 'Head Start', icon: 'stack', cost: [40, 90, 160, 260, 400],
      desc: lv => 'Start with ' + (20 + 10 * lv) + ' dominoes',
      apply: (m, lv) => { m.startStock += 10 * lv; } },
    { id: 'maker', name: 'Domino Maker', icon: 'gear', cost: [60, 120, 200, 320, 500],
      desc: lv => 'Make dominoes ' + 10 * lv + '% faster',
      apply: (m, lv) => { m.genIdle *= 1 + 0.1 * lv; m.genMoving *= 1 + 0.1 * lv; } },
    { id: 'pocket', name: 'Big Pocket', icon: 'pocket', cost: [50, 110, 190, 300],
      desc: lv => 'Carry up to ' + (99 + 15 * lv) + ' dominoes',
      apply: (m, lv) => { m.maxStock += 15 * lv; } },
    { id: 'battery', name: 'Battery', icon: 'battery', cost: [60, 120, 200, 320, 500],
      desc: lv => 'Power-ups last ' + 15 * lv + '% longer',
      apply: (m, lv) => { m.powerTime *= 1 + 0.15 * lv; } },
    { id: 'rush', name: 'Long Rush', icon: 'flame', cost: [80, 160, 280, 450],
      desc: lv => 'Domino Rush lasts ' + (5 + lv) + ' s',
      apply: (m, lv) => { m.rushTime += lv; } },
    { id: 'magnet', name: 'Coin Magnet', icon: 'magnet', cost: [100, 220, 400],
      desc: lv => 'Start every run with a magnet (reach ' + 60 * lv + ')',
      apply: (m, lv) => { m.magnet += 60 * lv; } },
  ],

  // Characters. `perk` keys: speed, pickup, genMoving (multipliers), startStock (added), shield (true).
  runners: [
    { id: 'pip', name: 'Pip', price: 0, body: '#fff3d6', shade: '#efc47e',
      perkText: 'No perk. Just happy to be here.', perk: {} },
    { id: 'bunny', name: 'Bunny', price: 300, body: '#ffffff', shade: '#cfc8e0', ears: 'long', inner: '#ffb3c7',
      perkText: 'Walks 5% faster', perk: { speed: 1.05 } },
    { id: 'bear', name: 'Bear', price: 450, body: '#c98a52', shade: '#8f5a2a', ears: 'round', inner: '#eab37c',
      perkText: 'Starts with 10 more dominoes', perk: { startStock: 10 } },
    { id: 'frog', name: 'Frog', price: 600, body: '#79d96a', shade: '#2f9c4a', ears: 'frog',
      perkText: 'Grabs things from farther away', perk: { pickup: 1.25 } },
    { id: 'robot', name: 'Robot', price: 800, body: '#cdd6e8', shade: '#7d8aa8', ears: 'antenna', eyes: 'led',
      perkText: 'Makes dominoes 10% faster on the move', perk: { genMoving: 1.1 } },
    { id: 'cat', name: 'Cat', price: 1200, body: '#ffa552', shade: '#d4702a', ears: 'pointy', inner: '#ffd1a8',
      perkText: 'Starts every run with a shield', perk: { shield: true } },
  ],

  // Looks of your dominoes. colors: null means the default rainbow.
  // Each color: base (face), dark (side), light (top edge), optional pip and line colors.
  sets: [
    { id: 'rainbow', name: 'Rainbow', price: 0, colors: null },
    { id: 'classic', name: 'Classic', price: 150,
      colors: [{ base: '#fbf7ee', dark: '#c9bda3', light: '#ffffff', pip: '#1b1635' }] },
    { id: 'candy', name: 'Candy', price: 250, colors: [
      { base: '#ffb3c7', dark: '#e07c98', light: '#ffd6e1' },
      { base: '#b8e6ff', dark: '#6fb6dd', light: '#dcf3ff' },
      { base: '#fff0a6', dark: '#d9c25a', light: '#fff8d1' },
      { base: '#c8f2c2', dark: '#7fc477', light: '#e4fae0' },
      { base: '#dcc8ff', dark: '#9f84d9', light: '#ede3ff' },
    ] },
    { id: 'wood', name: 'Wood', price: 350, colors: [
      { base: '#d39a5c', dark: '#8f5a2a', light: '#efc08a', pip: '#4a2a12' },
      { base: '#b87a44', dark: '#7a4a20', light: '#d9a070', pip: '#3a1e08' },
    ] },
    { id: 'neon', name: 'Neon', price: 500,
      colors: ['#39f5ff', '#ff4fd8', '#b6ff3b', '#ffb02e'].map(c => ({ base: '#1a1f4a', dark: '#0c0f2c', light: c, pip: c, line: c })) },
    { id: 'gold', name: 'Gold', price: 1000,
      colors: [{ base: '#ffcf4a', dark: '#c48f22', light: '#fff0a8' }] },
  ],
};
