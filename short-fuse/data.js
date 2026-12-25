/* Short Fuse content: worlds, tips, shop items, prices and rewards. Change names, colours and numbers here. */
'use strict';
const DATA = {
  // Ten levels each, then they repeat (with everything mixed in from level 51).
  worlds: [
    { name: 'Meadow', bg: '#25304f', edge: '#1a2340', frame: '#6b4a7a', a: '#2f6b62', b: '#34766b', deco: '#4b9a82', shade: '#1e4f49', burnt: '#1c3f3c', rock: ['#7d86a8', '#a3abc8'] },
    { name: 'Beach', bg: '#1789a6', edge: '#0f6f8a', frame: '#fff0c9', a: '#eec27c', b: '#f3cc8c', deco: '#d9a45c', shade: '#cf9c56', burnt: '#a87d48', rock: ['#b0705a', '#d0917a'] },
    { name: 'Snowfield', bg: '#5a79b8', edge: '#46639e', frame: '#ffffff', a: '#dbe9f8', b: '#e6f1fc', deco: '#bcd3ec', shade: '#b4cbe6', burnt: '#93aac8', rock: ['#7f8fb8', '#ffffff'] },
    { name: 'Desert', bg: '#8c3b45', edge: '#702c38', frame: '#f0a35e', a: '#d9743f', b: '#e07e48', deco: '#b95a30', shade: '#b0552e', burnt: '#8a4126', rock: ['#8f4a3d', '#b56a55'] },
    { name: 'Carnival', bg: '#1d1440', edge: '#140d30', frame: '#ff6fb8', a: '#43307a', b: '#4c3788', deco: '#6a50b0', shade: '#2f2160', burnt: '#251a4c', rock: ['#d9486f', '#ff8fae'] },
  ],
  tips: {
    1: 'Drag to run. Touch every rocket, then the plunger.',
    2: "Don't cross your own fuse, or the flame jumps there",
    3: 'Grab all 3 sparks for an extra star',
    4: 'A water bucket stops the flame for a moment',
    6: 'Mud slows you down',
    8: 'Boots make you faster for a while',
    11: 'Bounce on a trampoline to fly over your own fuse',
    21: 'Ice is quick, but you slide',
    31: 'Watch out for tumbleweeds',
    41: 'Some rockets are on carts. Catch them!',
    51: 'Everything at once from here on',
  },
  rewards: { win: 10, hard: 20, show: 40, spark: 3, star: 5, ad: 60 }, // coins; `star` is for each star you didn't have yet
  ads: { firstLevel: 6, everyWins: 3, minGap: 90 },  // full-screen ads: from this level, after this many wins, at least this many seconds apart
  // price = coins, stars = total stars needed instead
  runners: [
    { id: 'pip', name: 'Pip', price: 0, body: '#ff9f2e', face: '#ffe0b8', hat: 'helmet', c: '#ffd23a' },
    { id: 'bunny', name: 'Bunny', price: 120, body: '#ff8fb8', face: '#ffffff', hat: 'bunny', c: '#ffffff' },
    { id: 'frog', name: 'Frog', price: 200, body: '#2f9e5e', face: '#7fdc8c', hat: 'frog', c: '#7fdc8c' },
    { id: 'cat', name: 'Cat', price: 300, body: '#4a4a72', face: '#8d8db8', hat: 'cat', c: '#8d8db8' },
    { id: 'robot', name: 'Robot', price: 450, body: '#4f8fe0', face: '#d7e6f5', hat: 'robot', c: '#ff5d5d' },
    { id: 'ninja', name: 'Ninja', price: 600, body: '#1b1635', face: '#ffe0b8', hat: 'ninja', c: '#ff5d5d' },
    { id: 'wizard', name: 'Wizard', stars: 45, body: '#6b46c8', face: '#ffe0b8', hat: 'wizard', c: '#8f6bff' },
    { id: 'king', name: 'King', stars: 120, body: '#c3394a', face: '#ffe0b8', hat: 'crown', c: '#ffd23a' },
  ],
  fuses: [
    { id: 'classic', name: 'Classic', price: 0, line: '#f4d9a4', dash: '#d8574b' },
    { id: 'candy', name: 'Candy cane', price: 80, line: '#ffffff', dash: '#ff4d6d' },
    { id: 'mint', name: 'Mint', price: 80, line: '#d9fff0', dash: '#22b28a' },
    { id: 'liquorice', name: 'Liquorice', price: 150, line: '#2a2140', dash: '#ff6fb8' },
    { id: 'gold', name: 'Gold', price: 400, line: '#ffe88f', dash: '#e09a1a' },
    { id: 'rainbow', name: 'Rainbow', stars: 75, line: '#ffffff', dash: 'rainbow' },
  ],
  fireworks: [
    { id: 'peony', name: 'Classic', price: 0 },
    { id: 'ring', name: 'Rings', price: 150 },
    { id: 'willow', name: 'Willow', price: 250 },
    { id: 'star', name: 'Stars', price: 350 },
    { id: 'heart', name: 'Hearts', price: 350 },
    { id: 'spiral', name: 'Spirals', stars: 100 },
  ],
};
if (typeof module !== 'undefined') module.exports = DATA;
