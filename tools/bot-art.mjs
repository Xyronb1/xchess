// Bot karikatürleri: kalın konturlu, iki tonlu gölgeli özgün çizimler (120x120).
// Her bot mesleğine göre giyinir (bkz. data/bots.js biyografileri). Çıktı düz SVG metnidir, DOM'a dokunmaz.
// Katmanlar: back (zemin + gövde), head (kafa, ruh haline göre), arm (selam veren el).

const OUT = '#2a1a1c';
const LINE = `stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;

const SKIN = [
  ['#ffe0cc', '#f3b99c', '#f48f86'], ['#fbd3b0', '#e8ab82', '#ee8a74'], ['#f0bd92', '#d4925f', '#e0785a'], ['#dc9f6e', '#b97845', '#cf6a4a'],
  ['#b9794c', '#935830', '#b8573a'], ['#95593a', '#713e25', '#a34a35'], ['#754330', '#542c1e', '#8d3f32'],
];
const HAIR = {
  black: ['#33292e', '#1b1418'], dark: ['#53362a', '#35201a'], brown: ['#8a5431', '#643a20'], auburn: ['#b8512b', '#86351b'],
  blond: ['#f6cf6d', '#d79f3c'], light: ['#dba860', '#b27f3c'], grey: ['#cfccc9', '#9f9b99'], white: ['#f6f3ee', '#cbc5bf'],
};
const IRIS = { brown: '#7a4526', dark: '#3b2219', hazel: '#94702c', green: '#4c8f4b', blue: '#3f86c9', grey: '#75889a' };

// Görünümler. hair: [biçim, renk]; eyes: [renk, biçim]; brow: [kalınlık, eğim]; top: [biçim, renk, ikinci renk]
const LOOKS = {
  emre: { skin: 2, face: 'round', hair: ['messy', 'dark'], eyes: ['brown', 'big'], brow: [2.8, -1], nose: 'button', mouth: 'gap', top: ['hoodie', '#e2483f', '#ffe9d6'], extra: ['freckles', 'straps'], bg: '#58b7d8' },
  sofia: { f: 1, skin: 1, face: 'heart', hair: ['ponytail', 'dark'], eyes: ['brown', 'round'], brow: [2.4, 0], nose: 'button', mouth: 'grin', hat: ['bandana', '#e2443c'], top: ['chef', '#fbf6ee', '#e2443c'], extra: ['hoops'], bg: '#5fb56a' },
  liam: { skin: 0, face: 'wide', hair: ['tuft', 'grey'], eyes: ['blue', 'round'], brow: [4, -1], nose: 'ball', mouth: 'soft', beard: 'walrus', hat: ['flatcap', '#3d7a55'], top: ['vest', '#2f5f46', '#efe2c8'], extra: ['old'], bg: '#c9a45c' },
  ana: { f: 1, skin: 4, face: 'heart', hair: ['curly', 'dark'], eyes: ['hazel', 'round'], brow: [2.6, 0], nose: 'button', mouth: 'grin', hat: ['feathers', '#ffc93c'], top: ['samba', '#12a594', '#ffc93c'], extra: ['hoops'], bg: '#e8579a', fit: 0.92 },
  hans: { skin: 0, face: 'square', hair: ['tuft', 'blond'], eyes: ['blue', 'round'], brow: [3, 0], nose: 'long', mouth: 'soft', hat: ['hardhat', '#ffc52e'], glasses: ['rect', '#33363d'], top: ['shirt', '#7fa6c9', '#d8693a'], bg: '#7c8796' },
  priya: { f: 1, skin: 4, face: 'heart', hair: ['braid', 'black'], eyes: ['dark', 'big'], brow: [2.6, 0], nose: 'button', mouth: 'smile', glasses: ['round', '#d64b7f'], top: ['hoodie', '#7a4fc0', '#ffd45c'], extra: ['code'], bg: '#f59b3a' },
  kwame: { skin: 5, face: 'square', hair: ['buzz', 'black'], eyes: ['dark', 'round'], brow: [3.2, 1], nose: 'wide', mouth: 'grin', beard: 'goatee', hat: ['sweatband', '#ffd23f'], top: ['track', '#c5322d', '#ffd23f'], extra: ['whistle'], bg: '#49a35c' },
  chloe: { f: 1, skin: 0, face: 'round', hair: ['bob', 'brown'], eyes: ['green', 'round'], brow: [2.2, 0], nose: 'button', mouth: 'lips', hat: ['toque', '#ffffff'], top: ['chef', '#fdfaf4', '#4f86d6'], extra: ['flour'], bg: '#6f9be0', fit: 0.86 },
  mateo: { skin: 2, face: 'long', hair: ['tuft', 'black'], eyes: ['brown', 'sly'], brow: [3, 1], nose: 'long', mouth: 'smirk', beard: 'pencil', hat: ['fedora', '#38343f'], top: ['suit', '#38343f', '#d23b45'], extra: ['rose'], bg: '#5cc0e6', fit: 0.93 },
  aiko: { f: 1, skin: 0, face: 'round', hair: ['bangs', 'black'], eyes: ['dark', 'big'], brow: [2.2, 0], nose: 'button', mouth: 'soft', top: ['kimono', '#d6447a', '#ffe08a'], extra: ['flower'], bg: '#f3a7bb' },
  olusegun: { skin: 6, face: 'square', hair: ['afro', 'black'], eyes: ['dark', 'round'], brow: [3, 0], nose: 'wide', mouth: 'grin', beard: 'full', top: ['agbada', '#1f9d6b', '#ffd23f'], extra: ['headphones:#ff8a3c'], bg: '#8d63cf', fit: 0.92 },
  minh: { skin: 1, face: 'oval', hair: ['side', 'black'], eyes: ['dark', 'round'], brow: [2.8, 0], nose: 'button', mouth: 'smile', glasses: ['rect', '#2d2f36'], top: ['shirt', '#f4efe4', '#d8433c'], extra: ['pencil'], bg: '#ee6b57' },
  fatima: { f: 1, skin: 3, face: 'heart', hair: ['none', 'dark'], eyes: ['brown', 'round'], brow: [2.6, 0], nose: 'button', mouth: 'lips', hat: ['hijab', '#b03a56'], top: ['jacket', '#e8c9a0', '#8d2f46'], extra: ['ruler'], bg: '#4fb0a5' },
  ali: { skin: 3, face: 'oval', hair: ['slick', 'black'], eyes: ['brown', 'round'], brow: [4, 0], nose: 'hook', mouth: 'smile', beard: 'full', top: ['carpet', '#a8323a', '#f2c14e'], bg: '#33a392' },
  jakub: { skin: 0, face: 'square', hair: ['tuft', 'brown'], eyes: ['grey', 'sharp'], brow: [3.4, 1], nose: 'ball', mouth: 'smirk', beard: 'stubble', hat: ['miner', '#e6423d'], top: ['overall', '#3f5f8f', '#f28c28'], extra: ['soot'], bg: '#a58a72' },
  ingrid: { f: 1, skin: 0, face: 'round', hair: ['twin', 'blond'], eyes: ['blue', 'round'], brow: [2.4, 0], nose: 'button', mouth: 'smile', hat: ['souwester', '#ffd02e'], top: ['raincoat', '#ffd02e', '#2f6db5'], extra: ['freckles'], bg: '#4b93cf', fit: 0.93 },
  diego: { skin: 3, face: 'round', hair: ['tuft', 'black'], eyes: ['brown', 'round'], brow: [3.8, 1], nose: 'ball', mouth: 'grin', beard: 'handlebar', hat: ['sombrero', '#d99a3d'], top: ['mariachi', '#23262f', '#e0433e'], bg: '#4aa564', fit: 0.88 },
  elif: { f: 1, skin: 1, face: 'heart', hair: ['long', 'brown'], eyes: ['hazel', 'big'], brow: [2.4, 0], nose: 'button', mouth: 'smile', hat: ['headband', '#ffffff'], top: ['varsity', '#d2343a', '#fff4e4'], extra: ['studs'], bg: '#ffbe4d' },
  mikko: { skin: 0, face: 'square', hair: ['tuft', 'light'], eyes: ['blue', 'sleepy'], brow: [3.4, 0], nose: 'ball', mouth: 'soft', beard: 'full', hat: ['felt', '#cfc4b4'], top: ['towel', '#ffffff', '#3b78c4'], extra: ['flush', 'steam'], bg: '#b9774f', fit: 0.92 },
  seoyeon: { f: 1, skin: 0, face: 'heart', hair: ['long', 'black'], eyes: ['dark', 'big'], brow: [2.2, 0], nose: 'button', mouth: 'smirk', top: ['jersey', '#2b2540', '#ff5fa2'], extra: ['streak', 'headset:#ff5fa2'], bg: '#7de0d8' },
  pieter: { skin: 0, face: 'long', hair: ['tuft', 'blond'], eyes: ['blue', 'round'], brow: [2.8, -1], nose: 'long', mouth: 'grin', glasses: ['round', '#7a5a2a'], hat: ['cycling', '#ff7a1f'], top: ['jersey', '#ff7a1f', '#ffffff'], extra: ['soot'], bg: '#5a86c9' },
  oksana: { f: 1, skin: 0, face: 'round', hair: ['crown', 'blond'], eyes: ['blue', 'round'], brow: [2.2, 0], nose: 'button', mouth: 'lips', top: ['vyshyvanka', '#fbf7ef', '#d8383f'], extra: ['studs'], bg: '#4c8fe0', fit: 0.95 },
  carlos: { skin: 3, face: 'oval', hair: ['curly', 'black'], eyes: ['brown', 'round'], brow: [3.4, 0], nose: 'ball', mouth: 'smile', beard: 'stubble', hat: ['straw', '#f3dfae'], top: ['ruana', '#c9552f', '#f7d774'], bg: '#7fae4d', fit: 0.9 },
  lars: { skin: 0, face: 'long', hair: ['tuft', 'light'], eyes: ['blue', 'round'], brow: [2.8, 0], nose: 'long', mouth: 'soft', beard: 'full', glasses: ['rect', '#2b2d33'], hat: ['beanie', '#2c6f9b'], top: ['turtleneck', '#e9e2d6', '#cfc5b4'], extra: ['pencil'], bg: '#e3b04b' },
  wei: { skin: 1, face: 'oval', hair: ['slick', 'black'], eyes: ['dark', 'round'], brow: [2.8, 0], nose: 'button', mouth: 'soft', glasses: ['round', '#23242a'], top: ['tang', '#22314f', '#e2b64b'], bg: '#d9534a' },
  nikos: { skin: 2, face: 'oval', hair: ['ring', 'grey'], eyes: ['brown', 'round'], brow: [4.6, 0], nose: 'hook', mouth: 'soft', beard: 'big', hat: ['laurel', '#6fa64a'], top: ['toga', '#fbf5e8', '#3f79c6'], extra: ['old'], bg: '#5a9ad8' },
  tamar: { f: 1, skin: 1, face: 'heart', hair: ['wavy', 'black'], eyes: ['green', 'sharp'], brow: [3, 1], nose: 'long', mouth: 'red', top: ['blazer', '#a51f33', '#241a20'], extra: ['hoops'], bg: '#e08a5b' },
  zsofia: { f: 1, skin: 0, face: 'round', hair: ['bob', 'auburn'], eyes: ['green', 'big'], brow: [2.4, 0], nose: 'button', mouth: 'smile', glasses: ['round', '#3a7d52'], top: ['turtleneck', '#3f8f5e', '#2f7049'], extra: ['freckles', 'pi'], bg: '#c7b6ee' },
  ivan: { skin: 0, face: 'wide', hair: ['bald', 'white'], eyes: ['grey', 'sleepy'], brow: [5.4, 1], nose: 'ball', mouth: 'none', beard: 'walrus', top: ['suit', '#4a5660', '#9c3b3b'], extra: ['old', 'medal'], bg: '#8fb0b8' },
  armen: { skin: 1, face: 'square', hair: ['curly', 'dark'], eyes: ['brown', 'round'], brow: [4.6, 0], nose: 'hook', mouth: 'smile', beard: 'trim', glasses: ['round', '#7a3b22'], top: ['vest', '#8c4a2f', '#f6ead2'], extra: ['chalk'], bg: '#f2a03f' },
  sarah: { f: 1, skin: 0, face: 'heart', hair: ['ponytail', 'blond'], eyes: ['blue', 'sharp'], brow: [2.6, 1], nose: 'button', mouth: 'smirk', glasses: ['cat', '#2f3553'], top: ['blazer', '#34489b', '#ffffff'], extra: ['studs'], bg: '#ff8f7a' },
  oliver: { skin: 0, face: 'long', hair: ['side', 'brown'], eyes: ['hazel', 'sly'], brow: [3, 1], nose: 'long', mouth: 'smirk', beard: 'chops', top: ['tweed', '#8a6a48', '#2f7a5a'], extra: ['monocle'], bg: '#6878c0' },
  rustam: { skin: 2, face: 'oval', hair: ['short', 'black'], eyes: ['dark', 'sharp'], brow: [3.6, 1], nose: 'button', mouth: 'grin', hat: ['doppa', '#1d2a4d'], top: ['chapan', '#1597a8', '#ffcf4d'], bg: '#f0c04c', fit: 0.96 },
  kemal: { skin: 2, face: 'square', hair: ['slick', 'black'], eyes: ['brown', 'sharp'], brow: [4, 1], nose: 'hook', mouth: 'none', beard: 'stache', top: ['suit', '#2c3142', '#d8313a'], extra: ['pin'], bg: '#e4695a' },
  aleksandar: { skin: 1, face: 'chisel', hair: ['quiff', 'dark'], eyes: ['grey', 'sharp'], brow: [4, 2], nose: 'long', mouth: 'smirk', beard: 'stubble', top: ['coat', '#24262e', '#8f1f2b'], bg: '#9c3440' },
  hamza: { skin: 3, face: 'oval', hair: ['none', 'black'], eyes: ['brown', 'sharp'], brow: [3.6, 1], nose: 'long', mouth: 'smirk', beard: 'trim', hat: ['ghutra', '#ffffff'], glasses: ['smart', '#35e0c2'], top: ['kandura', '#fbfaf6', '#d3b15a'], bg: '#0f7f76' },
};

const FACES = {
  round: 'M33 54C33 34 44 24 60 24S87 34 87 54C87 77 75 89 60 89S33 77 33 54Z',
  oval: 'M35 52C35 33 45 24 60 24S85 33 85 52C85 75 73 91 60 91S35 75 35 52Z',
  square: 'M34 50C34 32 44 24 60 24S86 32 86 50C86 63 85 72 82 79C77 88 69 92 60 92S43 88 38 79C35 72 34 63 34 50Z',
  chisel: 'M35 50C35 32 45 24 60 24S85 32 85 50C85 62 85 70 83 77L71 91C67 94 53 94 49 91L37 77C35 70 35 62 35 50Z',
  heart: 'M34 51C34 32 45 24 60 24S86 32 86 51C86 67 77 82 66 89C62 91 58 91 54 89C43 82 34 67 34 51Z',
  long: 'M37 50C37 32 46 23 60 23S83 32 83 50C83 76 73 95 60 95S37 76 37 50Z',
  wide: 'M35 49C35 32 45 24 60 24S85 32 85 49C92 60 91 78 81 86C70 92 50 92 39 86C29 78 28 60 35 49Z',
};

let clip = 0;

/** #rrggbb rengini açar (+) veya koyulaştırır (-). */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v + amt))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const fill = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
const flat = (d, color, extra = '') => `<path d="${d}" fill="${color}" stroke="none" ${extra}/>`;
const line = (d, color = OUT, w = 2.4, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" ${extra}/>`;
const dot = (x, y, r, color, extra = 'stroke="none"') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`;
const oval = (x, y, rx, ry, color, extra = 'stroke="none"') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" ${extra}/>`;

/** İki tonlu şekil: kenarın içinde, verilen yönün tersinde gölge hilali bırakır. */
function cel(d, light, dark, dx = -5, dy = -4, inner = '') {
  const id = `c${++clip}`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath>${flat(d, light)}<g clip-path="url(#${id})">`
    + `<path d="M-60-60H180V180H-60Z${d}" fill="${dark}" fill-rule="evenodd" stroke="none" transform="translate(${dx} ${dy})"/>${inner}</g>${fill(d, 'none')}`;
}

/** Yuvarlaklardan oluşan tek konturlu küme (kıvırcık saç, aşçı şapkası). */
function puff(circles, light, dark) {
  const at = (grow, color) => circles.map(([x, y, r]) => dot(x, y, r + grow, color)).join('');
  return at(1.2, OUT) + at(-1.2, dark) + circles.map(([x, y, r]) => dot(x - r * 0.16, y - r * 0.18, r * 0.76, light)).join('');
}

// ---------- Saç ----------
const HAIR_BODY = { // gövdenin arkasında duran uzun saçlar
  long: 'M29 50C25 24 40 9 60 9S95 24 91 50C92 72 97 90 101 108C78 116 42 116 19 108C23 90 28 72 29 50Z',
  wavy: 'M28 48C22 24 38 8 60 8S98 24 92 48C100 58 94 68 100 78C108 90 100 104 104 114H16C20 104 12 90 20 78C26 68 20 58 28 48Z',
};

const HAIR_BACK = {
  bob: ([a, b]) => cel('M28 50C24 25 40 10 60 10S96 25 92 50C92 64 96 74 94 84C84 90 36 90 26 84C24 74 28 64 28 50Z', b, shade(b, -12)) + line('M34 70C33 76 33 80 34 85M86 70C87 76 87 80 86 85', a, 1.6),
  ponytail: ([a, b]) => cel('M80 24C99 16 112 32 106 50C103 62 109 72 101 84C92 78 89 66 89 52C89 41 85 33 80 24Z', a, b),
  twin: ([a, b]) => ['M30 66C20 72 17 88 22 104C31 104 37 90 36 72Z', 'M90 66C100 72 103 88 98 104C89 104 83 90 84 72Z'].map((d) => cel(d, a, b)).join('') + line('M22 82L34 86M21 92L32 95M98 82L86 86M99 92L88 95', b, 2),
  braid: ([a, b]) => cel('M29 48C25 24 40 10 60 10S95 24 91 48C92 60 92 66 90 74H30C28 66 28 60 29 48Z', b, shade(b, -10)) + puff([[92, 72, 8], [95, 84, 7.4], [97, 95, 6.8], [98, 105, 6]], a, b),
  afro: ([a, b]) => puff([[60, 28, 25], [36, 32, 15], [84, 32, 15], [28, 48, 13], [92, 48, 13], [45, 16, 13], [75, 16, 13], [32, 61, 9], [88, 61, 9]], a, b),
  bangs: ([a, b]) => cel('M27 50C23 24 39 10 60 10S97 24 93 50C94 66 97 82 95 96C85 100 35 100 25 96C23 82 26 66 27 50Z', a, b),
  curly: ([a, b]) => puff([[32, 44, 10], [88, 44, 10], [29, 58, 9], [91, 58, 9], [32, 70, 8], [88, 70, 8]], a, b),
  ring: ([a, b]) => puff([[33, 48, 8], [87, 48, 8], [32, 59, 7.5], [88, 59, 7.5]], a, b),
};

const FRONT = {
  short: 'M32 54C26 28 39 12 60 12S94 28 88 54C87 46 84 41 80 37C70 42 56 40 47 35C41 39 35 45 32 54Z',
  messy: 'M31 56C26 45 27 35 33 29L26 24L38 22L36 12L48 17L55 7L62 15L74 8L75 18L87 17L84 27L94 31C95 40 92 48 89 56C88 47 84 42 80 39L74 44L68 37L62 44L55 37L48 44L43 38C36 42 33 48 31 56Z',
  side: 'M32 54C25 30 38 11 61 11S95 27 88 54C88 45 85 39 80 36C66 38 52 34 45 25C43 36 36 43 32 54Z',
  slick: 'M34 52C28 29 40 13 61 13S91 30 86 52C85 42 82 34 75 30C64 25 51 26 44 31C38 36 36 43 34 52Z',
  quiff: 'M34 52C28 34 33 22 43 19C46 8 66 5 80 12C92 18 92 36 86 52C86 43 83 37 79 34C67 37 53 35 46 30C40 35 36 43 34 52Z',
  buzz: 'M34 50C31 29 42 19 60 19S89 29 86 50C84 40 77 34 60 34S36 40 34 50Z',
  long: 'M31 62C26 30 41 13 60 13S94 30 89 62C88 49 81 38 64 29C46 35 35 46 31 62Z',
  wavy: 'M31 60C24 30 42 11 63 12S96 30 89 60C88 50 84 43 78 39C62 42 50 36 45 28C42 40 34 48 31 60Z',
  bob: 'M31 62C25 30 41 13 61 13S95 30 89 62C89 50 85 42 79 38C62 42 50 37 44 29C42 42 34 50 31 62Z',
  braid: 'M31 58C26 30 42 14 60 14S94 30 89 58C87 45 78 35 60 28C42 35 33 45 31 58Z',
  bangs: 'M30 66C24 30 40 13 60 13S96 30 90 66L85 46C81 47 78 47 74 46L71 41L67 47C62 48 57 48 52 47L48 41L45 46C41 47 38 47 35 46Z',
  ponytail: 'M32 54C27 30 41 14 60 14S93 30 88 54C85 40 77 32 60 32S35 40 32 54Z',
  twin: 'M31 56C27 30 42 14 60 14S93 30 89 56C87 44 78 35 60 28C42 35 33 44 31 56Z',
  crown: 'M32 54C27 32 41 18 60 18S93 32 88 54C86 43 78 35 60 30C42 35 34 43 32 54Z',
  tuft: 'M33 60C30 50 31 41 34 34L41 36C39 42 37 50 36 60ZM87 60C90 50 89 41 86 34L79 36C81 42 83 50 84 60Z',
  bald: 'M33 62C28 56 28 47 33 42C36 47 37 55 36 63ZM87 62C92 56 92 47 87 42C84 47 83 55 84 63Z',
};

function hairFront(style, [a, b]) {
  if (style === 'curly') return puff([[36, 34, 9], [45, 25, 10], [57, 21, 11], [70, 23, 10], [81, 31, 9.5], [50, 34, 7], [64, 32, 7.5], [76, 38, 6]], a, b);
  if (style === 'ring') return '';
  if (style === 'afro') return flat('M33 48C35 34 45 28 60 28S85 34 87 48C80 38 72 36 60 36S40 38 33 48Z', b);
  const d = FRONT[style];
  if (!d) return '';
  let out = cel(d, a, b, -4, -5);
  if (style === 'crown') out += puff([[36, 27, 7], [45, 19, 7.4], [55, 15, 7.6], [66, 15, 7.6], [76, 19, 7.4], [84, 27, 7]], a, b) + line('M41 24L45 19M51 19L55 14M62 18L67 14M73 22L77 18', b, 1.8);
  if (!['tuft', 'bald', 'buzz'].includes(style)) out += line('M44 21C49 17.500 55 16.500 61 17', shade(a, 46), 2.6, 'opacity=".75"');
  return out;
}

// ---------- Yüz ----------
const EYE_X = [47.5, 72.5];

function eyes(L, mood) {
  const [iris, kind] = L.eyes;
  const color = IRIS[iris];
  const [skin, dark] = SKIN[L.skin];
  let out = '';
  EYE_X.forEach((x, i) => {
    const side = i ? 1 : -1; // dış köşe yönü
    if (mood === 'happy') { out += line(`M${x - 7} 58C${x - 4} 50 ${x + 4} 50 ${x + 7} 58`, OUT, 3.2); return; }
    if (mood === 'blink') {
      out += line(`M${x - 7} 56C${x - 4} 60 ${x + 4} 60 ${x + 7} 56`, OUT, 3);
      if (L.f) out += line(`M${x + side * 7} 56L${x + side * 10} 58`, OUT, 2.2);
      return;
    }
    const wow = mood === 'wow';
    const rx = (kind === 'big' ? 7.6 : 6.9) + (wow ? 0.8 : 0);
    const ry = (kind === 'big' ? 8.8 : 7.8) + (wow ? 1.4 : 0);
    const px = x - side * 0.8;
    const pr = wow ? 3.2 : kind === 'big' ? 5.6 : 4.9;
    out += oval(x, 56, rx, ry, '#fffdf8', 'stroke-width="2"');
    out += dot(px, 57, pr, color) + dot(px, 57, pr * 0.58, '#170d0c') + dot(px + 1.700, 54.600, pr * 0.34, '#fff') + dot(px - 1.600, 59.200, pr * 0.17, '#fff');
    // Üst göz kapağı: ruh haline ve karaktere göre
    const lid = wow ? '' : mood === 'sad' ? [2, -2.5] : { sharp: [-2.5, 2.5], sly: [1.5, 1.5], sleepy: [2.5, 2.5] }[kind];
    if (lid) {
      const [outer, inner] = lid;
      const l = 50.500 + (i ? inner : outer);
      const r = 50.500 + (i ? outer : inner);
      out += flat(`M${x - rx - 1.2} 45H${x + rx + 1.2}V${r}L${x - rx - 1.2} ${l}Z`, skin) + line(`M${x - rx - 0.4} ${l}L${x + rx + 0.4} ${r}`, OUT, 2.8);
    } else out += line(`M${x - rx} ${56 - ry * 0.35}C${x - rx * 0.6} ${55 - ry} ${x + rx * 0.6} ${55 - ry} ${x + rx} ${56 - ry * 0.35}`, OUT, 3);
    if (L.f) out += line(`M${x + side * (rx - 0.6)} 52L${x + side * (rx + 3.2)} 49.400M${x + side * (rx + 0.2)} 55L${x + side * (rx + 3.6)} 53.600`, OUT, 2);
    if (L.extra?.includes('old')) out += line(`M${x - 5} 66.500C${x - 2} 68 ${x + 2} 68 ${x + 5} 66.500`, dark, 1.6);
  });
  return out;
}

function brows(L, hair, mood) {
  const [w, tilt] = L.brow;
  const color = ['grey', 'white'].includes(L.hair[1]) ? hair[1] : ['blond', 'light'].includes(L.hair[1]) ? shade(hair[1], -40) : shade(hair[1], -6);
  const lift = { wow: -4.500, happy: -2, sad: -0.500 }[mood] || 0;
  const t = mood === 'sad' ? -3 : mood === 'wow' || mood === 'happy' ? 0 : tilt;
  const y = 43 + lift;
  return line(`M38.500 ${y + 1.500 - t}C42 ${y - 2.500 - t * 0.5} 49 ${y - 2.500 + t * 0.6} 54 ${y + 0.500 + t}M81.500 ${y + 1.500 - t}C78 ${y - 2.500 - t * 0.5} 71 ${y - 2.500 + t * 0.6} 66 ${y + 0.500 + t}`, color, w);
}

function nose(kind, [skin, dark]) {
  switch (kind) {
    case 'ball': return cel('M52.500 67C52.500 61.500 56 60 60 60S67.500 61.500 67.500 67C67.500 71.500 64 73 60 73S52.500 71.500 52.500 67Z', shade(skin, 4), dark, -2, -2) + oval(57.500, 64, 1.900, 1.300, '#fff', 'stroke="none" opacity=".55"');
    case 'wide': return line('M53 67.500C51.500 72 55.500 72.500 57.500 71C59 72.200 61 72.200 62.500 71C64.500 72.500 68.500 72 67 67.500', OUT, 2.200) + flat('M55 69C57 65.500 63 65.500 65 69C62 71 58 71 55 69Z', dark, 'opacity=".55"');
    case 'long': return flat('M60 54L66.500 69C64 72.500 60 72 58 70.500Z', dark, 'opacity=".6"') + line('M61.500 57C63.500 62 66 66 66.300 68.500C66 71.500 62.500 72 59 70.800', OUT, 2.200);
    case 'hook': return flat('M60 53C64 58 69 64 68.500 69C66 73.500 61 72.500 58 70.500Z', dark, 'opacity=".6"') + line('M60.500 54.500C62.500 57 68.500 63.500 68.300 68.500C67 72.500 63 72.800 58.500 70.500', OUT, 2.400);
    default: return line('M57 68.500C58.500 70.800 61.500 70.800 63 68.500', OUT, 2.200) + oval(60, 65.500, 1.800, 1.100, '#fff', 'stroke="none" opacity=".4"');
  }
}

function mouth(L, mood) {
  const beardy = ['walrus', 'stache', 'handlebar'].includes(L.beard);
  const y = beardy ? 4 : L.face === 'long' ? 2 : 0;
  const g = (s) => `<g transform="translate(0 ${y})">${s}</g>`;
  if (mood === 'wow') return g(oval(60, 80, 4.600, 5.600, '#6d1f2a', 'stroke-width="2.4"') + oval(60, 83, 2.800, 2, '#e2646a'));
  if (mood === 'sad') return g(line('M52 81C56 76.500 64 76.500 68 81', OUT, 2.800));
  const kind = mood === 'happy' ? (L.mouth === 'gap' ? 'gap' : 'grin') : L.mouth;
  const teeth = '#fffaf0';
  const open = (d, t, tongue) => cel(d, '#7a2431', '#7a2431', 0, 0, flat(t, teeth) + tongue);
  switch (kind) {
    case 'none': return '';
    case 'grin': return g(open('M45 73C51 75.500 69 75.500 75 73C74 83 68 87.500 60 87.500S46 83 45 73Z', 'M44 71H76V77C66 79.500 54 79.500 44 77Z', oval(60, 87, 7.500, 4, '#e8626c')));
    case 'gap': return g(open('M45 73C51 75.500 69 75.500 75 73C74 83 68 87.500 60 87.500S46 83 45 73Z', 'M44 71H57.500V79C52 78.500 48 78 44 77ZM63.500 71H76V77C72 78 68 78.500 63.500 79Z', oval(60, 87, 7.500, 4, '#e8626c')));
    case 'smile': return g(open('M48.500 74C53 76 67 76 71.500 74C70.500 82 66 85 60 85S49.500 82 48.500 74Z', 'M46 72H74V77.300C65 79 55 79 46 77.300Z', oval(60, 85, 5.500, 3, '#e8626c')));
    case 'smirk': return g(line('M51 78.500C57 81 66 79.500 70.500 74.500M69 72.500C70.500 73 72 74.500 72 76', OUT, 2.800) + line('M57 84C59.500 85 62 85 64 84', OUT, 1.400, 'opacity=".45"'));
    case 'lips':
    case 'red': {
      const c = kind === 'red' ? '#cf2338' : '#d9606c';
      return g(fill('M49.500 74.200C53.500 75 57 74.600 60 75.800C63 74.600 66.500 75 70.500 74.200C67 83.500 53 83.500 49.500 74.200Z', c, 'stroke-width="2"') + line('M47.800 73.400C52 78.800 68 78.800 72.200 73.400', OUT, 1.600));
    }
    default: return g(line('M50 76C54.500 81 65.500 81 70 76M48.600 74.600C49.200 75.600 50 76.200 51 76.400M71.400 74.600C70.800 75.600 70 76.200 69 76.400', OUT, 2.800));
  }
}

function beard(kind, [a, b]) {
  switch (kind) {
    case 'full': return cel('M33.500 56C36 64 41 68 47 67.500C52 65.500 56 68 60 68.500C64 68 68 65.500 73 67.500C79 68 84 64 86.500 56C89 78 79 98 60 99S31 78 33.500 56Z', a, b, -4, -5);
    case 'big': return cel('M33.500 56C36 64 41 68 47 67.500C52 65.500 56 68 60 68.500C64 68 68 65.500 73 67.500C79 68 84 64 86.500 56C92 68 92 78 87 84C90 92 84 100 77 100C74 109 64 112 60 107C56 112 46 109 43 100C36 100 30 92 33 84C28 78 28 68 33.500 56Z', a, b, -4, -5)
      + line('M44 88C46 92 46 96 44 99M60 92C62 97 61 102 60 105M76 88C74 92 74 96 76 99', b, 2.200);
    case 'trim': return flat('M34 56C35 67 38 74 43 75C48 68 54 69.500 60 70C66 69.500 72 68 77 75C82 74 85 67 86 56C88 78 76 93 60 93S32 78 34 56Z', b) + flat('M50 74.500C55 72 65 72 70 74.500C69 83 66 85 60 85S51 83 50 74.500Z', 'var(--skin)');
    case 'goatee': return cel('M51 83C54 87 66 87 69 83C70 91 66 98 60 98S50 91 51 83Z', a, b, -3, -3);
    case 'stubble': return flat('M34 58C36 68 40 72 46 70C52 67 68 67 74 70C80 72 84 68 86 58C88 78 77 92 60 92S32 78 34 58Z', b, 'opacity=".26"');
    case 'chops': return cel('M34 50C37 58 41 66 47 74C48 82 46 86 42 85C36 78 33 64 34 50Z', a, b, -2, -2) + cel('M86 50C83 58 79 66 73 74C72 82 74 86 78 85C84 78 87 64 86 50Z', a, b, -2, -2);
    default: return '';
  }
}

function moustache(L, [a, b]) {
  switch (L.beard) {
    case 'walrus': return cel('M60 70C52 65 40 70 35 83C44 88 55 85 60 80C65 85 76 88 85 83C80 70 68 65 60 70Z', a, b, -3, -3) + line('M46 76C45 79 45 81 46 83M53 74C52.500 77 52.500 79 53 81M67 74C67.500 77 67.500 79 67 81M74 76C75 79 75 81 74 83', b, 1.800);
    case 'stache': return cel('M60 71C54 67 46 69 42.500 77C49 80.500 56 79 60 76C64 79 71 80.500 77.500 77C74 69 66 67 60 71Z', a, b, -2, -2);
    case 'handlebar': return cel('M60 71C53 66 45 70 41 76C38 79 34 78 33 74C29 80 35 86 42 84C50 83 56 80 60 76C64 80 70 83 78 84C85 86 91 80 87 74C86 78 82 79 79 76C75 70 67 66 60 71Z', a, b, -2, -2);
    case 'pencil': return line('M50 72.500C54 70.500 57 71 60 72.300C63 71 66 70.500 70 72.500', a, 2.800);
    case 'full':
    case 'big':
    case 'trim': return fill('M60 71.500C55 68.500 49 70 46.500 75C51 76.500 57 76 60 74.500C63 76 69 76.500 73.500 75C71 70 65 68.500 60 71.500Z', a, 'stroke-width="1.8"');
    default: return '';
  }
}

function glasses([kind, color]) {
  const glass = 'fill="#dff3ff" fill-opacity=".22"';
  const s = `${glass} stroke="${color}" stroke-width="2.8"`;
  const arms = line('M37.500 55L31.500 52.500M82.500 55L88.500 52.500', color, 2.600);
  const shine = line('M42 53L46 48.500M67 53L71 48.500', '#fff', 1.800, 'opacity=".7"');
  switch (kind) {
    case 'rect': return `<g ${s}><rect x="37" y="47" width="20" height="17" rx="4"/><rect x="63" y="47" width="20" height="17" rx="4"/></g>${line('M57 54C59 52.500 61 52.500 63 54', color, 2.800)}${arms}${shine}`;
    case 'cat': return `<path d="M35 46C42 47 50 47 57 50C58 60 53 66 47 65.500C40 65.500 37 58 35 46ZM85 46C78 47 70 47 63 50C62 60 67 66 73 65.500C80 65.500 83 58 85 46Z" ${s}/>${line('M57 53C59 51.500 61 51.500 63 53', color, 2.800)}${shine}`;
    case 'smart': return `<path d="M36 48H84L82 61C74 65 66 64 62 59H58C54 64 46 65 38 61Z" fill="#0d2f33" fill-opacity=".28" stroke="#20313a" stroke-width="2.600"/>${line('M41 60.500C46 62 51 61 54.500 58', color, 2.200)}${line('M69 52H79M73 56H79', color, 1.500, 'opacity=".9"')}${line('M36 51L31.500 50M84 51L88.500 50', '#20313a', 2.600)}`;
    default: return `<g ${s}><circle cx="47.500" cy="56" r="10.600"/><circle cx="72.500" cy="56" r="10.600"/></g>${line('M58 54.500C59.500 53.300 60.500 53.300 62 54.500', color, 2.800)}${arms}${shine}`;
  }
}

// ---------- Başlık ----------
const HATS = {
  bandana: (c) => cel('M84 34C94 28 102 30 105 25C107 33 102 38 95 38C102 42 102 47 99 51C92 49 87 43 84 38Z', c, shade(c, -34)) + cel('M31 42C28 20 43 9 60 9S92 20 89 42C76 33 44 33 31 42Z', c, shade(c, -34), -4, -5, [[44, 24], [56, 17], [70, 19], [81, 29], [62, 28], [38, 34], [50, 31], [74, 31]].map(([x, y]) => dot(x, y, 1.900, '#fff3e6')).join('')),
  flatcap: (c) => cel('M29 37C25 17 42 6 64 7C86 8 97 21 92 37C78 31 44 30 29 37Z', c, shade(c, -26), -4, -5, line('M40 10L48 40M56 4L58 40M74 4L70 40M24 24H100', shade(c, -18), 1.600)) + cel('M23 40C33 29 62 27 84 35C76 44 44 47 23 40Z', shade(c, -14), shade(c, -40), -2, -3),
  feathers: (c) => [['#16b8a6', 24, 14, -46], ['#ff7a3c', 38, 3, -24], ['#ffc93c', 60, -3, 0], ['#ff7a3c', 82, 3, 24], ['#16b8a6', 96, 14, 46]].map(([col, x, y, r]) => `<g transform="translate(${x} ${y + 14}) rotate(${r})">${cel('M0 18C-11 8 -10 -12 0 -20C10 -12 11 8 0 18Z', col, shade(col, -34), -3, -2)}${line('M0 16V-8', shade(col, -50), 1.600)}</g>`).join('') + cel('M32 40C38 27 48 23 60 23S82 27 88 40C78 34 70 32 60 32S42 34 32 40Z', c, shade(c, -44), -3, -4) + dot(60, 27.500, 3.600, '#e8433f', 'stroke-width="1.8"') + dot(47, 29.500, 2.200, '#16b8a6') + dot(73, 29.500, 2.200, '#16b8a6'),
  hardhat: (c) => cel('M31 38C29 17 43 7 60 7S91 17 89 38Z', c, shade(c, -40), -5, -4) + cel('M53 7C53 4 67 4 67 7L68 34H52Z', shade(c, 24), shade(c, -20), -3, 0) + cel('M24 38C34 33 86 33 96 38C97 43 94 44 90 43C78 40 42 40 30 43C26 44 23 43 24 38Z', c, shade(c, -46), -2, -3),
  miner: (c) => HATS.hardhat(c) + `<rect x="50" y="17" width="20" height="16" rx="4" fill="#3a3d45"/>${dot(60, 25, 6.500, '#fff3a8', 'stroke-width="2"')}${dot(58, 23, 2.200, '#fff')}`,
  sweatband: (c) => cel('M32 43C36 31 46 27 60 27S84 31 88 43L87 49C80 39 72 36 60 36S40 39 33 49Z', c, shade(c, -44), -3, -3),
  headband: (c) => cel('M31 41C35 27 46 21 60 21S85 27 89 41L87 45C80 33 72 28.500 60 28.500S40 33 33 45Z', c, shade(c, -34), -3, -3),
  toque: (c) => puff([[42, 4, 13], [60, -4, 15], [78, 4, 13]], c, '#d5dbe8') + cel('M37 9H83L86 36C76 30 44 30 34 36Z', c, '#d5dbe8', -5, 0, line('M48 12L46 31M60 12V30M72 12L74 31', '#c3cbdc', 1.800)),
  fedora: (c) => cel('M38 32C38 14 42 3 52 5C57 8 63 8 68 5C78 3 82 14 82 32Z', c, shade(c, -18), -4, -3) + fill('M37.500 24C50 29 70 29 82.500 24L83 33H37Z', '#d23b45') + cel('M18 34C30 27 90 27 102 34C98 44 84 41 60 41S22 44 18 34Z', c, shade(c, -18), -2, -4),
  sombrero: (c) => cel('M40 30C40 8 48 -4 60 -4S80 8 80 30Z', c, shade(c, -40), -4, -2) + fill('M39.500 20C50 25 70 25 80.500 20L81 31H39Z', '#e0433e') + line('M42 26L46 22L50 28L54 23L58 29L62 23L66 28L70 23L74 27L78 23', '#ffe08a', 1.800) + cel('M-4 26C6 42 34 32 60 32S114 42 124 26C128 44 98 48 60 46S-8 44 -4 26Z', c, shade(c, -40), -2, -5, line('M-2 38C20 46 40 40 60 40S100 46 122 38', '#e0433e', 2.200)),
  souwester: (c) => cel('M34 34C32 14 44 6 60 6S88 14 86 34Z', c, shade(c, -44), -5, -3) + line('M60 7V32M46 11C43 18 42 25 42 32M74 11C77 18 78 25 78 32', shade(c, -50), 1.600) + cel('M20 46C26 32 42 30 60 30S94 32 100 46C88 40 74 39 60 39S32 40 20 46Z', c, shade(c, -44), -2, -4),
  felt: (c) => cel('M30 41C30 20 46 14 57 -2C60 -5 64 -4 65 0C68 14 90 20 90 41C78 36 42 36 30 41Z', c, shade(c, -34), -5, -4) + cel('M27 40C36 32 84 32 93 40L92 47C80 40 40 40 28 47Z', shade(c, 14), shade(c, -26), -2, -3),
  cycling: (c) => cel('M32 38C30 18 44 8 60 8S90 18 88 38C78 33 42 33 32 38Z', c, shade(c, -38), -5, -4, flat('M54 0H66L68 40H52Z', '#ffffff')) + cel('M36 37C44 25 76 25 84 37C74 33 46 33 36 37Z', shade(c, -26), shade(c, -60), -2, -3),
  straw: (c) => cel('M38 32C38 10 44 4 60 4S82 10 82 32Z', c, shade(c, -30), -4, -3, line('M36 12H84M36 18H84', '#3a2a24', 2.600)) + fill('M37.500 23H82.500L83 33H37Z', '#3a2a24') + cel('M8 36C22 24 98 24 112 36C106 46 88 42 60 42S14 46 8 36Z', c, shade(c, -30), -2, -5, line('M10 40C30 34 90 34 110 40', '#3a2a24', 1.800)),
  beanie: (c) => cel('M31 38C27 16 42 5 60 5S93 16 89 38Z', c, shade(c, -26), -5, -4, line('M44 8C41 18 40 28 41 38M60 5V38M76 8C79 18 80 28 79 38', shade(c, -22), 1.800)) + cel('M28 34C38 28 82 28 92 34L91 45C80 38 40 38 29 45Z', shade(c, 18), shade(c, -14), -2, -3, line('M38 28V46M47 26V44M56 26V42M65 26V42M74 26V44M83 28V46', shade(c, -10), 1.600)),
  doppa: (c) => cel('M35 36L40 12C52 6 68 6 80 12L85 36C70 29 50 29 35 36Z', c, shade(c, -16), -4, -4, line('M36 32C52 26 68 26 84 32', '#fff', 2.200) + ['M46 24C44 18 50 14 53 18C52 22 50 24 46 24Z', 'M74 24C76 18 70 14 67 18C68 22 70 24 74 24Z', 'M60 21C56 17 58 11 60 10C62 11 64 17 60 21Z'].map((d) => flat(d, '#fff')).join('')) + line('M52 9.500L60 7L68 9.500', '#fff', 1.400),
  laurel: (c) => line('M33 44C36 30 46 24 56 23M87 44C84 30 74 24 64 23', shade(c, -50), 2) + [[33, 40, -20], [36, 32, 10], [42, 26, 35], [50, 22, 60], [87, 40, 20], [84, 32, -10], [78, 26, -35], [70, 22, -60]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})">${fill('M0 5C-5 1 -4 -6 0 -9C4 -6 5 1 0 5Z', c, 'stroke-width="1.8"')}</g>`).join(''),
  hijab: (c) => cel('M60 8C82 8 95 25 94 50C94 74 84 96 60 100C36 96 26 74 26 50C25 25 38 8 60 8ZM60 27C44 27 36 38 36 53C36 74 48 90 60 90S84 74 84 53C84 38 76 27 60 27Z', c, shade(c, -30), -4, -4).replace(/fill="[^"]*" stroke="none"/, '$& fill-rule="evenodd"') + line('M40 24C50 16 70 16 80 24M32 74C38 86 46 94 56 98', shade(c, -40), 1.800),
  ghutra: (c) => cel('M60 7C84 7 95 24 93 46C92 60 98 78 104 98C96 104 88 100 85 92C87 78 88 62 85 48C82 34 74 29 60 29S38 34 35 48C32 62 33 78 35 92C32 100 24 104 16 98C22 78 28 60 27 46C25 24 36 7 60 7Z', c, '#d3dbe2', -4, -4) + fill('M29 31C36 20 48 16 60 16S84 20 91 31L90 36C82 26 72 22 60 22S38 26 30 36Z', '#23242b') + line('M31 38C38 28 49 24.500 60 24.500S82 28 89 38', '#23242b', 3.200),
};

// ---------- Kıyafet ----------
const TORSO = 'M8 126C9 108 24 100 44 96.500C49 104 71 104 76 96.500C96 100 111 108 112 126Z';

function torso(L) {
  const [kind, c, c2] = L.top;
  const d = shade(c, -34);
  const base = (inner = '') => cel(TORSO, c, d, -6, -3, inner);
  const collar = (col, col2 = shade(col, -26)) => cel('M44 94L60 106L50 115L38 100Z', col, col2, -2, -2) + cel('M76 94L60 106L70 115L82 100Z', col, col2, -2, -2);
  const lapels = (col) => cel('M43 95L59 122H40L31 107L37 105L33 101Z', col, shade(col, -22), -2, -2) + cel('M77 95L61 122H80L89 107L83 105L87 101Z', col, shade(col, -22), -2, -2);
  const vee = (col) => fill('M44 96L60 124L76 96C70 104 50 104 44 96Z', col);
  switch (kind) {
    case 'hoodie': return base() + cel('M38 100C42 92 78 92 82 100C80 110 70 114 60 114S40 110 38 100Z', shade(c, -14), shade(c, -46), -3, -3) + flat('M46 99C52 106 68 106 74 99C70 110 50 110 46 99Z', shade(c, -60)) + line('M52 111V121M68 111V121', c2, 2.600);
    case 'chef': return base(line('M60 106V126', shade(c, -40), 1.800)) + cel('M42 95C50 107 70 107 78 95L82 101C72 114 48 114 38 101Z', c2, shade(c2, -36), -2, -3) + fill('M56 108L52 119L60 114L68 119L64 108Z', c2, 'stroke-width="2"') + dot(47, 118, 1.900, shade(c, -70)) + dot(73, 118, 1.900, shade(c, -70));
    case 'vest': return cel(TORSO, c2, shade(c2, -30), -6, -3) + cel('M30 100L46 97L60 122L74 97L90 100L92 126H28Z', c, d, -3, -3) + collar(c2) + fill('M53 106H67L64 111L67 116H53L56 111Z', L.hair[1] === 'black' ? '#b8323a' : '#c9a13a', 'stroke-width="2"');
    case 'samba': return cel(TORSO, SKIN[L.skin][0], SKIN[L.skin][1], -6, -3) + cel('M26 112C40 104 80 104 94 112L98 126H22Z', c, d, -3, -4) + [[44, 104], [52, 107.500], [60, 108.500], [68, 107.500], [76, 104]].map(([x, y]) => dot(x, y, 3.400, c2, 'stroke-width="1.8"')).join('');
    case 'shirt': return base(line('M60 108V126', d, 1.600)) + collar(shade(c, 14)) + cel('M56 107H64L66 126H54Z', c2, shade(c2, -36), -2, 0);
    case 'track': return base(line('M22 126C24 112 34 104 42 100M98 126C96 112 86 104 78 100', c2, 4)) + collar(c2) + line('M60 107V126', OUT, 2);
    case 'suit': return base() + vee('#fdfaf3') + collar('#fdfaf3', '#d9d4ca') + cel('M56 106H64L65.500 111L64.500 126H55.500L54.500 111Z', c2, shade(c2, -36), -2, 0) + lapels(shade(c, 10));
    case 'tweed': return base(line('M10 112H110M10 120H110M24 98V126M38 98V126M82 98V126M96 98V126', shade(c, 26), 1.400)) + vee('#fbf5e6') + collar('#fbf5e6', '#d9d0bb') + lapels(shade(c, -12)) + cel('M60 108C54 102 48 102 47 108S54 115 60 110C66 115 72 114 73 108S66 102 60 108Z', c2, shade(c2, -34), -2, -2) + dot(60, 109, 2.800, shade(c2, 18), 'stroke-width="1.8"');
    case 'mariachi': return base(line('M26 110C30 107 34 105 38 104M94 110C90 107 86 105 82 104', '#f0d48a', 2.200)) + vee('#fdfaf3') + lapels(shade(c, 12)) + cel('M60 105C50 97 40 99 41 108S52 117 60 110C68 117 78 116 79 108S70 97 60 105Z', c2, shade(c2, -36), -2, -3) + dot(60, 107.500, 3.200, shade(c2, 20), 'stroke-width="1.8"') + dot(30, 118, 2, '#f0d48a') + dot(90, 118, 2, '#f0d48a');
    case 'kimono': return base([[22, 114], [32, 121], [90, 114], [99, 121], [84, 122]].map(([x, y]) => dot(x, y, 2.600, c2)).join('')) + fill('M44 95L68 126H56L36 101Z', '#fff7ec') + fill('M76 95L50 126H40L70 98Z', c2) + cel('M80 96L56 126H46L73 97Z', shade(c, -10), shade(c, -44), -2, -2);
    case 'agbada': return base() + cel('M42 96C48 108 72 108 78 96L83 103C74 117 46 117 37 103Z', c2, shade(c2, -44), -2, -3) + line('M60 114V126M52 116L56 124M68 116L64 124', c2, 2.400);
    case 'jacket': return base() + cel('M40 96C46 104 74 104 80 96L74 126H46Z', c2, shade(c2, -26), -3, 0) + lapels(shade(c, 10));
    case 'blazer': return base() + vee(c2) + lapels(shade(c, 14));
    case 'carpet': return base(line('M12 118L20 110L28 118L36 110M84 110L92 118L100 110L108 118', c2, 2.200)) + cel('M41 96C47 106 73 106 79 96L82 102C74 114 66 114 65 126H55C54 114 46 114 38 102Z', c2, shade(c2, -44), -2, -2) + line('M60 112L57 117L60 122L63 117Z', '#8b2430', 1.800);
    case 'overall': return cel(TORSO, c2, shade(c2, -36), -6, -3) + collar(shade(c2, 12)) + cel('M34 101L43 98L48 114H72L77 98L86 101L84 126H36Z', c, d, -3, -2) + dot(47, 115.500, 2.400, '#ffd45c', 'stroke-width="1.6"') + dot(73, 115.500, 2.400, '#ffd45c', 'stroke-width="1.6"');
    case 'raincoat': return base(line('M60 106V126', d, 2)) + cel('M42 95C50 106 70 106 78 95L83 102C74 115 46 115 37 102Z', c2, shade(c2, -26), -2, -3) + fill('M64 115H74V119H64Z', shade(c, -60), 'stroke-width="1.6"');
    case 'varsity': return cel(TORSO, c2, shade(c2, -28), -6, -3) + cel('M32 100L45 96.500C50 104 70 104 75 96.500L88 100L90 126H30Z', c, d, -3, -3, line('M60 104V126', shade(c, -50), 2)) + line('M43 97C50 107 70 107 77 97', c2, 4.200) + flat('M76 108L77.800 112L82 112.400L78.800 115.200L79.800 119.400L76 117.200L72.200 119.400L73.200 115.200L70 112.400L74.200 112Z', '#ffd23f');
    case 'towel': return cel(TORSO, SKIN[L.skin][0], SKIN[L.skin][1], -6, -3, line('M60 116V126', SKIN[L.skin][1], 2)) + cel('M30 99L46 95L50 126H26Z', c, '#d3dcea', -3, 0, flat('M20 116H56V121H20Z', c2)) + cel('M90 99L74 95L70 126H94Z', c, '#d3dcea', -3, 0, flat('M64 116H100V121H64Z', c2));
    case 'jersey': return base(flat('M6 108L40 96L46 126H34L30 112L10 120Z', c2) + flat('M114 108L80 96L74 126H86L90 112L110 120Z', c2)) + cel('M44 96C50 106 70 106 76 96L79 100C72 111 48 111 41 100Z', shade(c, -20), shade(c, -44), -2, -2);
    case 'vyshyvanka': return base() + cel('M50 100C54 104 66 104 70 100L68 126H52Z', '#fff', '#e6dfd2', -2, 0, line('M53 108L60 114L67 108M53 114L60 120L67 114M53 120L60 126L67 120', c2, 2)) + line('M22 110L28 116L34 110L40 116M80 116L86 110L92 116L98 110', c2, 2.200) + [[46, 103], [53, 107], [60, 108.500], [67, 107], [74, 103]].map(([x, y]) => dot(x, y, 2.700, c2, 'stroke-width="1.5"')).join('');
    case 'ruana': return base([c2, '#3f7f6a', c2].map((k, i) => line(`M${12 + i * 9} 126L${34 + i * 5} 98M${108 - i * 9} 126L${86 - i * 5} 98`, k, 3)).join('')) + fill('M46 97L60 118L74 97C68 104 52 104 46 97Z', '#fbf6ea');
    case 'turtleneck': return base(line('M24 104V126M36 100V126M84 100V126M96 104V126', c2, 1.600)) + cel('M44 90C50 95 70 95 76 90L78 103C70 110 50 110 42 103Z', shade(c, 8), c2, -3, -3, line('M50 92V108M57 94V110M63 94V110M70 92V108', c2, 1.600));
    case 'tang': return base(line('M60 106V126', c2, 1.800)) + cel('M46 94C52 100 68 100 74 94L76 101C70 109 50 109 44 101Z', shade(c, 14), shade(c, -16), -2, -2) + line('M46 99C52 105 68 105 74 99', c2, 1.600) + line('M53 112H67M53 120H67', c2, 2.800) + dot(60, 112, 1.900, c2) + dot(60, 120, 1.900, c2);
    case 'toga': return cel(TORSO, SKIN[L.skin][0], SKIN[L.skin][1], -6, -3) + cel('M8 126C9 108 24 100 44 96.500L86 126Z', c, '#ddd3bd', -4, -3, line('M20 126C26 112 34 106 44 102M36 126C40 118 44 112 52 108M52 126C54 122 56 119 60 116', '#d5c9ae', 2)) + line('M45 98.500L84 125.500', c2, 3.200);
    case 'coat': return base() + cel('M44 90C50 95 70 95 76 90L79 104C70 112 50 112 41 104Z', c2, shade(c2, -30), -3, -3) + cel('M40 93L54 126H30L22 104Z', shade(c, 14), shade(c, -10), -2, -2) + cel('M80 93L66 126H90L98 104Z', shade(c, 14), shade(c, -10), -2, -2);
    case 'chapan': return base([30, 42, 78, 90].map((x) => line(`M${x} 96V126`, '#ffffff', 2.200, 'opacity=".55"')).join('')) + vee('#fdf8ec') + line('M44 97L58 124M76 97L62 124', c2, 5) + line('M41.500 98L55 125M78.500 98L65 125', OUT, 1.600);
    case 'kandura': return base(line('M34 108V126M86 108V126', '#d8d6cc', 1.800)) + cel('M45 95C51 101 69 101 75 95L77 101C70 109 50 109 43 101Z', '#ffffff', '#dcdad0', -2, -2) + line('M60 106V117', c2, 2.200) + fill('M60 116L57 122L60 127L63 122Z', c2, 'stroke-width="1.4"');
    default: return base() + collar(c2);
  }
}

// ---------- Aksesuar ----------
const HEAD_EXTRAS = {
  freckles: (L) => [[40, 66], [44, 68.500], [41.500, 70.500], [80, 66], [76, 68.500], [78.500, 70.500]].map(([x, y]) => dot(x, y, 1, SKIN[L.skin][1])).join(''),
  flush: () => oval(41, 68, 7, 4.500, '#ff6f61', 'stroke="none" opacity=".45"') + oval(79, 68, 7, 4.500, '#ff6f61', 'stroke="none" opacity=".45"') + flat('M80 38C83 42 83.500 45 80.500 46C77.500 45 78 42 80 38Z', '#bfe8ff'),
  hoops: () => `<g fill="none">${line('M32 66A5 5 0 1 0 32.100 66M88 66A5 5 0 1 0 88.100 66', OUT, 4.200)}${line('M32 66A5 5 0 1 0 32.100 66M88 66A5 5 0 1 0 88.100 66', '#ffcf4a', 2.200)}</g>`,
  studs: () => dot(32.500, 66, 2.700, '#ffe49a', 'stroke-width="1.6"') + dot(87.500, 66, 2.700, '#ffe49a', 'stroke-width="1.6"'),
  flour: () => oval(77, 70, 5, 3, '#fff', 'stroke="none" opacity=".85"') + dot(84, 66, 1.400, '#fff'),
  soot: () => flat('M74 70C78 67 83 69 82 72C79 75 74 74 74 70Z', '#3c3034', 'opacity=".5"') + line('M39 71L45 73', '#3c3034', 2.600, 'opacity=".4"'),
  flower: () => `<g transform="translate(86 30)">${[0, 72, 144, 216, 288].map((r) => `<g transform="rotate(${r})">${fill('M0 0C-6 -3 -5 -11 0 -11S6 -3 0 0Z', '#ff7fa8', 'stroke-width="1.800"')}</g>`).join('')}${dot(0, 0, 3, '#ffe08a', 'stroke-width="1.600"')}</g>`,
  streak: () => flat('M40 22C33 32 31 44 31.500 58C35 48 40 40 47 34C44 30 42 26 40 22Z', '#ff5fa2'),
  pencil: () => `<g transform="translate(88 48) rotate(24)"><rect x="-3" y="-15" width="6" height="22" fill="#ffbf3a" stroke-width="2"/><path d="M-3 7L0 14L3 7Z" fill="#f6dcb4" stroke-width="2"/><rect x="-3" y="-19" width="6" height="5" rx="1.500" fill="#f08a92" stroke-width="2"/></g>`,
  monocle: () => `<circle cx="72.500" cy="56" r="10.800" fill="#dff3ff" fill-opacity=".25" stroke="#d8a93a" stroke-width="2.800"/>${line('M82 62C86 72 85 82 80 92', '#d8a93a', 1.600)}${line('M67 53L71 48.500', '#fff', 1.800, 'opacity=".8"')}`,
  headphones: (L, c) => line('M27 54C22 18 44 -2 60 -2S98 18 93 54', OUT, 8) + line('M27 54C22 18 44 -2 60 -2S98 18 93 54', c, 4) + cel('M22 46C28 42 34 45 34 50V64C34 69 28 71 22 68Z', c, shade(c, -40), -2, -3) + cel('M98 46C92 42 86 45 86 50V64C86 69 92 71 98 68Z', c, shade(c, -40), -2, -3),
  headset: (L, c) => line('M28 54C22 20 42 6 60 6S98 20 92 54', OUT, 7.400) + line('M28 54C22 20 42 6 60 6S98 20 92 54', '#f4f1fa', 3.400) + cel('M23 46C29 42 35 45 35 50V64C35 69 29 71 23 68Z', c, shade(c, -44), -2, -3) + cel('M97 46C91 42 85 45 85 50V64C85 69 91 71 97 68Z', c, shade(c, -44), -2, -3) + line('M28 69C30 80 38 86 47 86', OUT, 3.200) + oval(49, 86, 4, 3, '#2b2540', 'stroke-width="1.800"'),
  chalk: () => flat('M36 72L41 69L42 71.500L37.500 74Z', '#fff', 'opacity=".8"'),
};

const BODY_EXTRAS = {
  straps: () => cel('M27 103L36 99.500L38 126H27Z', '#3b6fb0', '#2b5288', -2, 0) + cel('M93 103L84 99.500L82 126H93Z', '#3b6fb0', '#2b5288', -2, 0),
  code: () => line('M52 117L48 120L52 123M68 117L72 120L68 123', '#ffd45c', 0),
  whistle: () => line('M46 101L58 116M74 101L62 116', '#2b2b30', 2) + fill('M54 114H70V118H66C66 123 56 124 55 119Z', '#ffd23f', 'stroke-width="1.800"'),
  rose: () => line('M88 112L86 122', '#3f8b4a', 2.400) + dot(88, 109, 5, '#e2363f', 'stroke-width="2"') + line('M86 109C87 106.500 90 107 90 109.500C89.500 111.500 87.500 111 88 109.500', '#8f1622', 1.400),
  ruler: () => `<g transform="translate(94 112) rotate(14)"><rect x="-4" y="-14" width="8" height="30" rx="1" fill="#ffd66b" stroke-width="2"/>${line('M-4 -8H0M-4 -3H-1M-4 2H0M-4 7H-1', OUT, 1.400)}</g>`,
  pi: () => line('M53 118H67M57 118V125M64 118V125', '#f6e3a8', 2.400),
  medal: () => fill('M84 106H92L90 114H86Z', '#c43b3b', 'stroke-width="1.800"') + dot(88, 117.500, 4, '#ffd23f', 'stroke-width="1.800"'),
  pin: () => fill('M84 107H94V113H84Z', '#d8313a', 'stroke-width="1.600"') + dot(88, 110, 1.700, '#fff') + dot(88.700, 110, 1.300, '#d8313a'),
  steam: () => line('M14 60C8 52 20 46 14 38M106 66C100 58 112 52 106 44', '#fff', 3.600, 'opacity=".45"'),
};

const extras = (L, table) => (L.extra || []).map((e) => { const [k, c] = e.split(':'); return table[k] ? table[k](L, c) : ''; }).join('');

// ---------- Zemin ----------
// Desen botun oyun tarzını anlatır: saldırgan = ışın, sağlam/savunmacı = halka, pozisyonel = dama, taktikçi = zikzak...
function backdrop(c, style) {
  const l = shade(c, 24);
  const base = `<rect width="120" height="120" fill="${c}" stroke="none"/>`;
  const glow = dot(60, 60, 50, shade(c, 30), 'stroke="none" opacity=".55"');
  switch (style) {
    case 'aggressive': return base + Array.from({ length: 12 }, (_, i) => `<path d="M60 64L52 -60H68Z" fill="${l}" stroke="none" transform="rotate(${i * 30} 60 64)"/>`).join('');
    case 'positional': return base + Array.from({ length: 18 }, (_, i) => { const row = Math.floor(i / 3); return `<rect x="${(i % 3) * 40 + (row % 2) * 20}" y="${row * 20}" width="20" height="20" fill="${l}" stroke="none" opacity=".55"/>`; }).join('');
    case 'tactical': return base + [6, 34, 62, 90].map((y) => line(`M-6 ${y + 14}L14 ${y}L34 ${y + 14}L54 ${y}L74 ${y + 14}L94 ${y}L114 ${y + 14}L134 ${y}`, l, 7, 'opacity=".6"')).join('');
    case 'gambit': return base + [-60, -30, 0, 30, 60, 90].map((x) => flat(`M${x} 120L${x + 60} 0H${x + 74}L${x + 14} 120Z`, l, 'opacity=".6"')).join('');
    case 'random': return base + [[14, 18, 8], [104, 14, 11], [100, 62, 6], [16, 66, 12], [30, 100, 6], [60, 8, 5], [108, 98, 9]].map(([x, y, r]) => dot(x, y, r, l)).join('');
    case 'endgame': return base + flat('M0 86C24 70 40 92 64 78S104 66 120 80V120H0Z', shade(c, -18)) + dot(96, 24, 13, l);
    default: return base + glow + dot(60, 60, 34, shade(c, 40), 'stroke="none" opacity=".5"');
  }
}

// ---------- Robot (Xchess Engine) ----------
const ROBOT = {
  back: () => `${`<rect width="120" height="120" fill="#17130d" stroke="none"/>`}${dot(60, 56, 52, '#2b2216')}${dot(60, 56, 38, '#43341d')}`
    + line('M6 22H22L30 30M114 22H98L90 30M6 74H16L24 82M114 74H104L96 82', '#d8a94e', 1.800, 'opacity=".6"') + dot(6, 22, 2.400, '#ffd36b') + dot(114, 22, 2.400, '#ffd36b') + dot(6, 74, 2.400, '#ffd36b') + dot(114, 74, 2.400, '#ffd36b')
    + `<rect x="50" y="84" width="20" height="18" fill="#6a5a45"/>${line('M50 90H70M50 96H70', OUT, 1.800)}`
    + cel('M10 126C12 108 26 100 44 98H76C94 100 108 108 110 126Z', '#2f2b2c', '#1c191b', -5, -3) + cel('M38 104L60 112L82 104L78 126H42Z', '#e0b257', '#a8762f', -4, -3) + dot(60, 119, 4, '#fff0b8', 'stroke-width="2"'),
  head: (mood) => {
    const lit = '#ffe08a';
    const eye = { happy: 'M38 56C41 47 50 47 53 56M67 56C70 47 79 47 82 56', blink: 'M38 53H53M67 53H82', sad: 'M39 56L52 50M81 56L68 50' }[mood];
    const eyesSvg = eye ? line(eye, lit, 4.600) : mood === 'wow' ? dot(46, 53, 6.500, 'none', `stroke="${lit}" stroke-width="4"`) + dot(74, 53, 6.500, 'none', `stroke="${lit}" stroke-width="4"`) : `<rect x="39" y="45" width="13" height="15" rx="5" fill="${lit}" stroke="none"/><rect x="68" y="45" width="13" height="15" rx="5" fill="${lit}" stroke="none"/>`;
    const lips = { happy: 'M47 67C52 74 68 74 73 67', sad: 'M50 71C55 66 65 66 70 71', wow: 'M56 69H64' }[mood] || 'M50 68C55 71.500 65 71.500 70 68';
    return cel('M34 20L38 4L48 14L60 -1L72 14L82 4L86 20Z', '#ffd36b', '#c8923a', -3, -2) + dot(60, 13, 2.800, '#e8433f', 'stroke-width="1.800"')
      + cel('M22 44H32V66H22C18 62 18 48 22 44Z', '#a8762f', '#7c5420', -2, -2) + cel('M98 44H88V66H98C102 62 102 48 98 44Z', '#a8762f', '#7c5420', -2, -2)
      + cel('M44 18H76C87 18 92 25 92 36V68C92 80 86 87 76 87H44C34 87 28 80 28 68V36C28 25 33 18 44 18Z', '#f0c874', '#b98535', -5, -5)
      + `<rect x="34" y="35" width="52" height="42" rx="13" fill="#17120e"/>` + flat('M44 38H62L48 56H38V46C38 41 40 38 44 38Z', '#fff', 'opacity=".07"') + eyesSvg + line(lips, lit, 3.200)
      + line('M44 25H58', '#fff3cf', 3, 'opacity=".8"') + dot(80, 27, 2.200, '#7c5420') + dot(40, 82, 1.800, '#7c5420') + dot(80, 82, 1.800, '#7c5420');
  },
};

// ---------- Birleştirme ----------
const lookOf = (bot) => LOOKS[bot.id] || { skin: 2, face: 'oval', hair: ['short', 'dark'], eyes: ['brown', 'round'], brow: [3, 0], nose: 'button', mouth: 'smile', top: ['shirt', bot.color || '#777777', '#ffffff'], bg: shade(bot.color || '#777777', 30) };

function backLayer(bot) {
  if (bot.id === 'xyrox') return ROBOT.back();
  const L = lookOf(bot);
  const [skin, dark] = SKIN[L.skin];
  const hair = HAIR[L.hair[1]];
  const behind = HAIR_BODY[L.hair[0]];
  const w = L.f ? 9 : 11;
  const neck = `M${60 - w} 80V97C${60 - w} 106 ${60 + w} 106 ${60 + w} 97V80Z`;
  return backdrop(L.bg, bot.style) + (behind ? cel(behind, hair[1], shade(hair[1], -12), -4, 0) : '') + torsoBehindNeck(L, neck, skin, dark) + extras(L, BODY_EXTRAS);
}

// Boyun kıyafetin içinden çıkar: önce boyun, üstüne kıyafet
function torsoBehindNeck(L, neck, skin, dark) {
  return cel(neck, dark, shade(dark, -14), -3, 0) + torso(L);
}

function headLayer(bot, mood) {
  if (bot.id === 'xyrox') return ROBOT.head(mood);
  const L = lookOf(bot);
  const tone = SKIN[L.skin];
  const [skin, dark, blush] = tone;
  const hair = HAIR[L.hair[1]];
  const hat = L.hat?.[0];
  const covered = hat === 'hijab' || hat === 'ghutra';
  const ears = covered ? '' : ['M35 51C28 47 25 53 27 59C29 65 33 66 36 63Z', 'M85 51C92 47 95 53 93 59C91 65 87 66 84 63Z'].map((d) => cel(d, skin, dark, -2, -2)).join('') + line('M31 55C30 57 31 59 32.500 60M89 55C90 57 89 59 87.500 60', dark, 1.800);
  const cheeks = oval(40.500, 68, 5.500, 3.400, blush, `stroke="none" opacity="${L.f || L.mouth === 'gap' ? 0.5 : 0.28}"`) + oval(79.500, 68, 5.500, 3.400, blush, `stroke="none" opacity="${L.f || L.mouth === 'gap' ? 0.5 : 0.28}"`);
  const wrinkles = L.extra?.includes('old') ? line('M50 34C56 32 64 32 70 34M52 38.500C57 37 63 37 68 38.500', dark, 1.700) : '';
  const beardSvg = beard(L.beard, hair).replace('var(--skin)', skin);
  const head = (HAIR_BACK[L.hair[0]]?.(hair) || '') + ears + cel(FACES[L.face], skin, dark, -5, -4)
    + cheeks + wrinkles + beardSvg + eyes(L, mood) + brows(L, hair, mood) + mouth(L, mood) + moustache(L, hair) + nose(L.nose, tone)
    + (covered ? '' : hairFront(L.hair[0], hair));
  // Taç/kulaklık gibi parçalar şapkanın, gözlük ise saçın üstünde durur
  const over = (L.glasses ? glasses(L.glasses) : '') + (hat ? HATS[hat](L.hat[1]) : '') + extras(L, HEAD_EXTRAS);
  const s = L.fit || 1;
  return s === 1 ? head + over : `<g transform="translate(${(60 * (1 - s)).toFixed(2)} ${(94 * (1 - s)).toFixed(2)}) scale(${s})">${head}${over}</g>`;
}

/** Selam veren el (sol altta). Dinlenirken kadrajın altında durur. */
function armLayer(bot) {
  const robot = bot.id === 'xyrox';
  const L = robot ? null : lookOf(bot);
  const [skin, dark] = robot ? ['#f0c874', '#b98535'] : SKIN[L.skin];
  const bare = !robot && ['samba', 'towel', 'toga'].includes(L.top[0]);
  const sleeve = robot ? '#2f2b2c' : bare ? skin : ['vest', 'overall', 'varsity'].includes(L.top[0]) ? L.top[2] : L.top[1];
  const fingers = 'M14 82L9.500 71M19.500 80L18 67M25 80.500L26.500 68M30 84L34 74.500M12.500 91L5 86';
  return cel('M13 126L14 104H30L33 126Z', sleeve, bare ? dark : shade(sleeve, -34), -3, 0)
    + line(fingers, OUT, 10) + dot(21, 91, 12, OUT) + line(fingers, skin, 5.600) + dot(21, 91, 9.700, skin)
    + flat('M30.500 88C31 97 24 101.500 17 100C24 99 28 95 30.500 88Z', dark) + line('M15 92C18 95.500 23 95.500 26 91.500', dark, 1.800)
    + (bare ? '' : cel('M11 101C17 98.500 26 98.500 32 101L32.500 108C26 105.500 17 105.500 11 108Z', robot ? '#e0b257' : shade(sleeve, 16), robot ? '#a8762f' : shade(sleeve, -20), -2, -2));
}

const round = (svg) => svg.replace(/(\.\d*?[1-9])0+(?=\D)/g, '$1');

function wrap(content) {
  return round(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240"><g ${LINE}>${content}</g></svg>`);
}

export const MOODS = ['idle', 'blink', 'happy', 'sad', 'wow'];
export const hasLook = (id) => id === 'xyrox' || id in LOOKS;

/** Tek parça, hareketsiz portre. */
export function botPortrait(bot, mood = 'idle') {
  clip = 0;
  return wrap(backLayer(bot) + headLayer(bot, mood));
}

/** Canlı portrenin katmanı: 'back' | 'arm' | ruh hali adı (kafa). */
export function botLayer(bot, layer) {
  clip = 0;
  return wrap(layer === 'back' ? backLayer(bot) : layer === 'arm' ? armLayer(bot) : headLayer(bot, layer));
}
