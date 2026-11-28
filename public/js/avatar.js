// Botlar için detaylı, illüstrasyon tarzında portreler (gradyan gölgeleme, gözler, saç, sakal, kıyafet).
import { h, svgEl } from './util.js';

const SKIN = [
  ['#fbe3d3', '#e9bfa6'], ['#f3d2b8', '#dcae8e'], ['#e6b994', '#c99470'], ['#d6a07a', '#b57c58'],
  ['#b9805a', '#93603e'], ['#8f5b3c', '#6c4129'], ['#6a3f27', '#4c2a18'],
];
const HAIR = {
  black: ['#2a2420', '#0f0c0a'], dark: ['#4a3324', '#24170f'], brown: ['#7a5233', '#4a3020'], auburn: ['#9c4a2a', '#5e2a15'],
  blond: ['#e8c77e', '#b88f45'], light: ['#cfa66c', '#98703c'], red: ['#c8622f', '#82381a'], grey: ['#c9c6c0', '#8f8b84'], white: ['#ecebe7', '#bdbab3'],
};
const EYES = { brown: '#5b3a22', dark: '#2e1d12', hazel: '#7d6232', green: '#4f7a45', blue: '#4d7fb5', grey: '#7c8a96' };

// Her botun görünümü
const LOOKS = {
  emre: { g: 'm', age: 'kid', skin: 2, hair: 'dark', style: 'short', eyes: 'brown', top: 'hoodie', cloth: '#d94a43' },
  sofia: { g: 'f', age: 'young', skin: 1, hair: 'dark', style: 'ponytail', eyes: 'brown', top: 'tshirt', cloth: '#3f9a59', acc: 'earrings' },
  liam: { g: 'm', age: 'old', skin: 0, hair: 'grey', style: 'short', beard: 'stubble', eyes: 'blue', top: 'sweater', cloth: '#2f6b46', acc: 'cap' },
  ana: { g: 'f', age: 'young', skin: 3, hair: 'brown', style: 'curly', eyes: 'brown', top: 'tshirt', cloth: '#e0a426', acc: 'earrings' },
  hans: { g: 'm', age: 'adult', skin: 0, hair: 'blond', style: 'side', eyes: 'blue', top: 'shirt', cloth: '#5d6670', glasses: 'rect' },
  priya: { g: 'f', age: 'young', skin: 4, hair: 'black', style: 'braid', eyes: 'dark', top: 'tshirt', cloth: '#e07b22', acc: 'earrings' },
  kwame: { g: 'm', age: 'adult', skin: 6, hair: 'black', style: 'buzz', beard: 'goatee', eyes: 'dark', top: 'tshirt', cloth: '#b73b33' },
  chloe: { g: 'f', age: 'adult', skin: 0, hair: 'brown', style: 'bob', eyes: 'green', top: 'sweater', cloth: '#2c5d9e' },
  mateo: { g: 'm', age: 'adult', skin: 2, hair: 'black', style: 'side', beard: 'mustache', eyes: 'brown', top: 'shirt', cloth: '#4aa3cc' },
  aiko: { g: 'f', age: 'young', skin: 1, hair: 'black', style: 'bangs', eyes: 'dark', top: 'sweater', cloth: '#c63b6e' },
  olusegun: { g: 'm', age: 'adult', skin: 6, hair: 'black', style: 'afro', beard: 'full', eyes: 'dark', top: 'shirt', cloth: '#3d8c47' },
  minh: { g: 'm', age: 'adult', skin: 2, hair: 'black', style: 'side', eyes: 'dark', top: 'shirt', cloth: '#cc3f3a', glasses: 'rect' },
  fatima: { g: 'f', age: 'adult', skin: 3, hair: 'dark', style: 'hijab', eyes: 'brown', top: 'tshirt', cloth: '#7b2c3a', hijab: '#a63b4b' },
  ali: { g: 'm', age: 'adult', skin: 3, hair: 'black', style: 'short', beard: 'full', eyes: 'brown', top: 'shirt', cloth: '#1f7a6f' },
  jakub: { g: 'm', age: 'young', skin: 0, hair: 'brown', style: 'short', beard: 'stubble', eyes: 'grey', top: 'hoodie', cloth: '#c8323f' },
  ingrid: { g: 'f', age: 'adult', skin: 0, hair: 'blond', style: 'long', eyes: 'blue', top: 'sweater', cloth: '#2a6fb5' },
  diego: { g: 'm', age: 'adult', skin: 3, hair: 'black', style: 'curly', beard: 'full', eyes: 'brown', top: 'tshirt', cloth: '#2d7a3a' },
  elif: { g: 'f', age: 'young', skin: 2, hair: 'brown', style: 'long', eyes: 'hazel', top: 'tshirt', cloth: '#c9363a', acc: 'earrings' },
  mikko: { g: 'm', age: 'adult', skin: 0, hair: 'light', style: 'buzz', beard: 'full', eyes: 'blue', top: 'sweater', cloth: '#16407d' },
  seoyeon: { g: 'f', age: 'young', skin: 1, hair: 'black', style: 'long', eyes: 'dark', top: 'hoodie', cloth: '#b5306a', acc: 'headphones' },
  pieter: { g: 'm', age: 'adult', skin: 0, hair: 'blond', style: 'side', eyes: 'blue', top: 'shirt', cloth: '#e06a1a', glasses: 'round' },
  oksana: { g: 'f', age: 'adult', skin: 0, hair: 'blond', style: 'bun', eyes: 'blue', top: 'sweater', cloth: '#2f6fbf', acc: 'earrings' },
  carlos: { g: 'm', age: 'adult', skin: 3, hair: 'black', style: 'curly', beard: 'stubble', eyes: 'brown', top: 'shirt', cloth: '#d9b228' },
  lars: { g: 'm', age: 'adult', skin: 0, hair: 'light', style: 'side', eyes: 'blue', top: 'sweater', cloth: '#1f74a8', glasses: 'rect' },
  wei: { g: 'm', age: 'adult', skin: 1, hair: 'black', style: 'short', eyes: 'dark', top: 'suit', cloth: '#2b2f36', glasses: 'round', tie: '#b3302c' },
  nikos: { g: 'm', age: 'old', skin: 2, hair: 'grey', style: 'side', beard: 'full', eyes: 'brown', top: 'sweater', cloth: '#25549a' },
  tamar: { g: 'f', age: 'adult', skin: 1, hair: 'black', style: 'long', eyes: 'dark', top: 'suit', cloth: '#2a2a2e', acc: 'earrings' },
  zsofia: { g: 'f', age: 'adult', skin: 0, hair: 'auburn', style: 'bob', eyes: 'green', top: 'sweater', cloth: '#357a43', glasses: 'round' },
  ivan: { g: 'm', age: 'old', skin: 0, hair: 'white', style: 'bald', beard: 'mustache', eyes: 'grey', top: 'suit', cloth: '#3b4249', tie: '#5a2a2a' },
  armen: { g: 'm', age: 'adult', skin: 2, hair: 'black', style: 'short', beard: 'full', eyes: 'brown', top: 'shirt', cloth: '#d27a1e' },
  sarah: { g: 'f', age: 'adult', skin: 0, hair: 'blond', style: 'ponytail', eyes: 'blue', top: 'shirt', cloth: '#3a4ea0', glasses: 'rect' },
  oliver: { g: 'm', age: 'adult', skin: 0, hair: 'brown', style: 'side', beard: 'stubble', eyes: 'hazel', top: 'suit', cloth: '#232c4a', tie: '#8f1f2a' },
  rustam: { g: 'm', age: 'young', skin: 2, hair: 'black', style: 'short', beard: 'stubble', eyes: 'dark', top: 'hoodie', cloth: '#1597a8' },
  kemal: { g: 'm', age: 'adult', skin: 2, hair: 'black', style: 'side', beard: 'mustache', eyes: 'brown', top: 'suit', cloth: '#2b2d33', tie: '#c62828' },
  aleksandar: { g: 'm', age: 'adult', skin: 1, hair: 'dark', style: 'short', eyes: 'grey', top: 'suit', cloth: '#1d1f24', tie: '#a01f1f' },
  hamza: { g: 'm', age: 'adult', skin: 3, hair: 'black', style: 'short', beard: 'trim', eyes: 'brown', top: 'suit', cloth: '#14524a', glasses: 'rect', tie: '#c9a13a' },
};

let uid = 0;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function robotSvg(size) {
  return `<svg class="face" viewBox="0 0 100 100" width="${size}" height="${size}"><defs><radialGradient id="rb${uid}" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#3a2f1e"/><stop offset="1" stop-color="#0d0b08"/></radialGradient><linearGradient id="rm${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d796"/><stop offset="1" stop-color="#a8762f"/></linearGradient></defs>
  <rect width="100" height="100" fill="url(#rb${uid})"/>
  <path d="M14 100c4-16 18-22 36-22s32 6 36 22z" fill="#2a241b"/>
  <rect x="24" y="24" width="52" height="48" rx="14" fill="url(#rm${uid})"/>
  <rect x="31" y="36" width="15" height="11" rx="4" fill="#120e08"/><rect x="54" y="36" width="15" height="11" rx="4" fill="#120e08"/>
  <circle cx="38.5" cy="41.5" r="3.4" fill="#ffd36b"/><circle cx="61.5" cy="41.5" r="3.4" fill="#ffd36b"/>
  <rect x="36" y="56" width="28" height="6" rx="3" fill="#120e08"/><path d="M40 56v6M46 56v6M52 56v6M58 56v6" stroke="#3a2f1e" stroke-width="1.2"/>
  <path d="M50 24v-9" stroke="#d8ab62" stroke-width="3"/><circle cx="50" cy="13" r="4" fill="#ffd36b"/>
  <rect x="18" y="40" width="6" height="14" rx="3" fill="#a8762f"/><rect x="76" y="40" width="6" height="14" rx="3" fill="#a8762f"/>
  </svg>`;
}

/** Bir bot için detaylı portre SVG metni. */
export function faceSvg(bot, size = 48) {
  uid++;
  if (bot.id === 'xyrox') return robotSvg(size);
  const L = LOOKS[bot.id] || { g: 'm', age: 'adult', skin: 2, hair: 'dark', style: 'short', eyes: 'brown', top: 'tshirt', cloth: bot.color || '#666' };
  const id = (s) => `${s}${uid}`;
  const [skinL, skinD] = SKIN[L.skin];
  const [hairL, hairD] = HAIR[L.hair];
  const female = L.g === 'f';
  const kid = L.age === 'kid';
  const old = L.age === 'old';
  const bg = bot.color || '#555';
  const cloth = L.cloth;
  const eye = EYES[L.eyes] || EYES.brown;

  // Yüz şekli
  const face = kid
    ? 'M31 46c0-15 9-24 19-24s19 9 19 24v5c0 13-9 21-19 21s-19-8-19-21z'
    : female
      ? 'M32 45c0-15 8-24 18-24s18 9 18 24v6c0 13-8 22-18 23-10-1-18-10-18-23z'
      : 'M31 44c0-15 9-24 19-24s19 9 19 24v7c0 13-8 23-19 24-11-1-19-11-19-24z';

  const defs = `<defs>
    <radialGradient id="${id('bg')}" cx=".5" cy=".3" r=".85"><stop offset="0" stop-color="${shade(bg, 40)}"/><stop offset="1" stop-color="${shade(bg, -60)}"/></radialGradient>
    <radialGradient id="${id('sk')}" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="${shade(skinL, 10)}"/><stop offset=".6" stop-color="${skinL}"/><stop offset="1" stop-color="${skinD}"/></radialGradient>
    <linearGradient id="${id('hr')}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${hairL}"/><stop offset="1" stop-color="${hairD}"/></linearGradient>
    <linearGradient id="${id('cl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(cloth, 25)}"/><stop offset="1" stop-color="${shade(cloth, -45)}"/></linearGradient>
    <radialGradient id="${id('ir')}" cx=".4" cy=".4" r=".7"><stop offset="0" stop-color="${shade(eye, 45)}"/><stop offset="1" stop-color="${shade(eye, -25)}"/></radialGradient>
    <radialGradient id="${id('bl')}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff7a7a" stop-opacity="${female ? 0.35 : 0.18}"/><stop offset="1" stop-color="#ff7a7a" stop-opacity="0"/></radialGradient>
  </defs>`;

  const parts = [];
  parts.push(`<rect width="100" height="100" fill="url(#${id('bg')})"/>`);
  parts.push('<circle cx="80" cy="18" r="30" fill="#fff" opacity=".05"/>');

  // Arka saç katmanı (uzun saçlar)
  if (['long', 'braid'].includes(L.style)) parts.push(`<path d="M28 44c-2-18 9-28 22-28s24 10 22 28c2 14 3 30 8 42H20c5-12 6-28 8-42z" fill="url(#${id('hr')})"/>`);
  if (L.style === 'bob') parts.push(`<path d="M27 46c-1-19 9-29 23-29s24 10 23 29c0 10 1 18 3 24H24c2-6 3-14 3-24z" fill="url(#${id('hr')})"/>`);
  if (L.style === 'afro') parts.push(`<circle cx="50" cy="36" r="27" fill="url(#${id('hr')})"/><circle cx="31" cy="44" r="10" fill="${hairD}"/><circle cx="69" cy="44" r="10" fill="${hairD}"/>`);
  if (L.style === 'ponytail') parts.push(`<path d="M66 34c10 4 12 16 8 30-2 6-6 8-8 6 3-10 2-22-4-28z" fill="url(#${id('hr')})"/>`);
  if (L.style === 'hijab') parts.push(`<path d="M24 50c0-22 12-34 26-34s26 12 26 34v20c0 10-6 16-12 20H36c-6-4-12-10-12-20z" fill="${shade(L.hijab, -20)}"/>`);

  // Gövde ve kıyafet
  parts.push(`<path d="M12 100c2-14 13-22 28-24l10 6 10-6c15 2 26 10 28 24z" fill="url(#${id('cl')})"/>`);
  // Boyun
  parts.push(`<path d="M42 64h16v14c-3 4-13 4-16 0z" fill="${skinD}"/><path d="M42 68c5 4 11 4 16 0v3c-5 4-11 4-16 0z" fill="#000" opacity=".12"/>`);
  if (L.top === 'suit') {
    parts.push(`<path d="M40 77l10 23 10-23 4 1-14 22-14-22z" fill="#f4f1ea"/><path d="M47 80h6l-1 4 2 16h-8l2-16z" fill="${L.tie || '#a02020'}"/><path d="M28 81l12-5 10 24zM72 81l-12-5-10 24z" fill="${shade(cloth, -15)}"/>`);
  } else if (L.top === 'shirt') {
    parts.push(`<path d="M40 76l10 9 10-9 3 3-7 9-6-5-6 5-7-9z" fill="${shade(cloth, 35)}"/><path d="M50 85v15" stroke="${shade(cloth, -30)}" stroke-width="1"/><circle cx="50" cy="90" r=".9" fill="${shade(cloth, -40)}"/><circle cx="50" cy="96" r=".9" fill="${shade(cloth, -40)}"/>`);
  } else if (L.top === 'hoodie') {
    parts.push(`<path d="M34 78c4 8 10 11 16 11s12-3 16-11" fill="none" stroke="${shade(cloth, -35)}" stroke-width="4"/><path d="M45 88v8M55 88v8" stroke="#f4f1ea" stroke-width="1.4" stroke-linecap="round"/>`);
  } else if (L.top === 'sweater') {
    parts.push(`<path d="M40 77c3 5 7 7 10 7s7-2 10-7" fill="none" stroke="${shade(cloth, -30)}" stroke-width="3.5"/><path d="M22 92h56" stroke="${shade(cloth, -20)}" stroke-width="1" opacity=".5"/>`);
  } else {
    parts.push(`<path d="M41 77c2 4 5 6 9 6s7-2 9-6" fill="none" stroke="${shade(cloth, -30)}" stroke-width="2.5"/>`);
  }

  // Kulaklar
  const ears = L.style === 'hijab' ? '' : `<ellipse cx="30.5" cy="50" rx="3.6" ry="5.6" fill="${skinD}"/><ellipse cx="69.5" cy="50" rx="3.6" ry="5.6" fill="${skinD}"/><path d="M30 47c-1 2-1 4 0 6M70 47c1 2 1 4 0 6" stroke="#000" stroke-opacity=".18" stroke-width="1" fill="none"/>`;
  parts.push(ears);
  if (L.acc === 'earrings' && L.style !== 'hijab') parts.push('<circle cx="30" cy="57" r="1.6" fill="#f2c96b"/><circle cx="70" cy="57" r="1.6" fill="#f2c96b"/>');

  // Yüz
  parts.push(`<path d="${face}" fill="url(#${id('sk')})"/>`);
  parts.push(`<path d="${face}" fill="none" stroke="#000" stroke-opacity=".08" stroke-width="1"/>`);
  parts.push(`<ellipse cx="38" cy="60" rx="6" ry="4" fill="url(#${id('bl')})"/><ellipse cx="62" cy="60" rx="6" ry="4" fill="url(#${id('bl')})"/>`);

  // Sakal (yüzün üzerine, ağzın altına)
  const beardColor = L.beard ? `url(#${id('hr')})` : '';
  if (L.beard === 'full') parts.push(`<path d="M32 52c1 12 7 22 18 23 11-1 17-11 18-23-3 6-6 8-9 8-3-3-6-4-9-4s-6 1-9 4c-3 0-6-2-9-8z" fill="${beardColor}"/>`);
  if (L.beard === 'trim') parts.push(`<path d="M34 56c2 10 7 17 16 18 9-1 14-8 16-18-3 5-5 6-8 6-2-2-5-3-8-3s-6 1-8 3c-3 0-5-1-8-6z" fill="${beardColor}" opacity=".85"/>`);
  if (L.beard === 'goatee') parts.push(`<path d="M44 66c1 6 3 8 6 8s5-2 6-8c-2 1-4 2-6 2s-4-1-6-2z" fill="${beardColor}"/>`);
  if (L.beard === 'stubble') parts.push(`<path d="M33 54c1 11 7 20 17 21 10-1 16-10 17-21-3 5-6 7-9 7-3-2-5-3-8-3s-5 1-8 3c-3 0-6-2-9-7z" fill="${hairD}" opacity=".28"/>`);

  // Gözler
  const eyeY = kid ? 50 : 49;
  for (const ex of [41, 59]) {
    parts.push(`<ellipse cx="${ex}" cy="${eyeY}" rx="4.4" ry="${female || kid ? 2.9 : 2.5}" fill="#fbfaf7"/>`);
    parts.push(`<circle cx="${ex + 0.3}" cy="${eyeY + 0.1}" r="${kid ? 2.3 : 2}" fill="url(#${id('ir')})"/>`);
    parts.push(`<circle cx="${ex + 0.3}" cy="${eyeY + 0.1}" r="1" fill="#120b07"/>`);
    parts.push(`<circle cx="${ex + 1.1}" cy="${eyeY - 0.8}" r=".7" fill="#fff"/>`);
    parts.push(`<path d="M${ex - 4.6} ${eyeY - 0.4}c2-2.8 7.2-2.8 9.2 0" fill="none" stroke="#2a1a10" stroke-width="${female ? 1.3 : 0.9}" stroke-linecap="round"/>`);
    if (female) parts.push(`<path d="M${ex + 4} ${eyeY - 1.4}l1.6-1.1M${ex - 4} ${eyeY - 1.4}l-1.6-1.1" stroke="#2a1a10" stroke-width=".8" stroke-linecap="round"/>`);
    if (old) parts.push(`<path d="M${ex - 4} ${eyeY + 2.6}c2 1.2 6 1.2 8 0" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".8"/>`);
  }
  // Kaşlar
  const browY = eyeY - 6;
  const browW = female ? 1.4 : 2.2;
  const browC = L.hair === 'grey' || L.hair === 'white' ? shade(hairD, -20) : hairD;
  parts.push(`<path d="M35.5 ${browY + 1}c2.5-2 7-2.2 9.5-0.6" fill="none" stroke="${browC}" stroke-width="${browW}" stroke-linecap="round"/>`);
  parts.push(`<path d="M55 ${browY + 0.4}c2.5-1.6 7-1.4 9.5 0.6" fill="none" stroke="${browC}" stroke-width="${browW}" stroke-linecap="round"/>`);

  // Burun
  parts.push(`<path d="M50.5 51c-.6 3.5-2.4 6.2-3.4 7.6.9 1.2 3.2 1.4 5 .6" fill="none" stroke="${skinD}" stroke-width="1.4" stroke-linecap="round"/>`);
  parts.push(`<ellipse cx="50" cy="58.4" rx="3.6" ry="1.4" fill="#000" opacity=".08"/>`);

  // Bıyık
  if (L.beard === 'mustache' || L.beard === 'full' || L.beard === 'trim') parts.push(`<path d="M42.5 63c2.5-2.6 5-2.8 7.5-1.4 2.5-1.4 5-1.2 7.5 1.4-2.6.6-5 .4-7.5-.6-2.5 1-4.9 1.2-7.5.6z" fill="url(#${id('hr')})"/>`);

  // Ağız
  const lip = female ? '#c4546a' : shade(skinD, -18);
  parts.push(`<path d="M44.5 64.6c3.6 2.4 7.4 2.4 11 0-3.2 3.6-7.8 3.6-11 0z" fill="${shade(lip, -25)}"/>`);
  parts.push(`<path d="M44.5 64.6c1.8-1.2 3.6-1.6 5.5-0.8 1.9-0.8 3.7-0.4 5.5 0.8-3.6 0.8-7.4 0.8-11 0z" fill="${lip}"/>`);
  parts.push(`<path d="M46 66.2c2.6 1.4 5.4 1.4 8 0-1.2 1.8-6.8 1.8-8 0z" fill="${shade(lip, 20)}" opacity="${female ? 0.9 : 0.5}"/>`);
  if (old) parts.push('<path d="M40 60c-1 3 0 6 2 8M60 60c1 3 0 6-2 8M41 38c5-1.5 13-1.5 18 0" fill="none" stroke="#000" stroke-opacity=".14" stroke-width=".9"/>');

  // Ön saç
  const hr = `url(#${id('hr')})`;
  switch (L.style) {
    case 'short': parts.push(`<path d="M30 44c-2-17 8-26 20-26 13 0 22 9 20 26-2-8-7-13-12-14-6 3-15 3-22 0-4 2-6 8-6 14z" fill="${hr}"/>`); break;
    case 'side': parts.push(`<path d="M30 45c-3-17 8-27 21-27 13 0 21 9 19 26-3-7-6-11-11-12-9 1-17-1-22-6-3 4-6 11-7 19z" fill="${hr}"/><path d="M38 23c6 4 14 6 22 6" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.4"/>`); break;
    case 'buzz': parts.push(`<path d="M31 42c-1-14 8-21 19-21s20 7 19 21c-4-6-10-9-19-9s-15 3-19 9z" fill="${hr}" opacity=".78"/>`); break;
    case 'curly': for (const [cx, cy, r] of [[34, 34, 6], [41, 27, 6.5], [50, 24, 7], [59, 27, 6.5], [66, 34, 6], [31, 42, 4.5], [69, 42, 4.5], [45, 31, 4], [55, 31, 4]]) parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${hr}"/>`); break;
    case 'afro': parts.push(`<path d="M32 40c2-10 9-14 18-14s16 4 18 14c-5-4-11-5-18-5s-13 1-18 5z" fill="${hairD}"/>`); break;
    case 'long': parts.push(`<path d="M30 48c-1-19 8-29 20-29 13 0 21 10 20 29-3-10-8-16-14-18-4 5-14 8-22 7-2 3-3 7-4 11z" fill="${hr}"/>`); break;
    case 'braid': parts.push(`<path d="M30 47c-1-18 8-28 20-28s21 10 20 28c-4-9-9-14-20-14s-16 5-20 14z" fill="${hr}"/>${[70, 76, 82, 88].map((y) => `<ellipse cx="72" cy="${y}" rx="3.6" ry="3.4" fill="${hairD}"/>`).join('')}`); break;
    case 'bob': parts.push(`<path d="M29 48c-1-18 8-28 21-28s22 10 21 28c-3-8-6-12-10-14-8 2-16 2-24-1-4 3-6 9-8 15z" fill="${hr}"/>`); break;
    case 'bangs': parts.push(`<path d="M28 60c-3-25 6-40 22-40s25 15 22 40l-3-14c-1-5-2-8-4-10-6 2-24 2-30 0-2 2-3 5-4 10z" fill="${hr}"/><path d="M33 37h34" stroke="#000" stroke-opacity=".15"/>`); break;
    case 'bun': parts.push(`<circle cx="50" cy="17" r="8" fill="${hr}"/><path d="M30 45c-2-17 8-25 20-25s22 8 20 25c-3-8-9-13-20-13s-17 5-20 13z" fill="${hr}"/>`); break;
    case 'ponytail': parts.push(`<path d="M30 45c-2-17 8-25 20-25s22 8 20 25c-3-9-10-14-20-14s-17 5-20 14z" fill="${hr}"/><path d="M38 26c7-3 17-3 24 1" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="1.2"/>`); break;
    case 'bald': parts.push(`<path d="M30 48c-1-6 0-10 2-13 1 5 1 9 0 13zM70 48c1-6 0-10-2-13-1 5-1 9 0 13z" fill="${hr}"/><path d="M38 26c4-3 8-4 12-4" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>`); break;
    case 'hijab': parts.push(`<path d="M27 52c-1-22 10-33 23-33s24 11 23 33c-2-10-6-16-11-19-7 3-17 3-24 0-5 3-9 9-11 19z" fill="${L.hijab}"/><path d="M26 54c2 10 6 18 12 24M74 54c-2 10-6 18-12 24" fill="none" stroke="${shade(L.hijab, -30)}" stroke-width="1.2" opacity=".6"/>`); break;
    default: break;
  }
  // Saç parlaması
  if (!['bald', 'hijab', 'buzz'].includes(L.style)) parts.push('<path d="M40 24c4-2 9-2.6 13-2" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.6" stroke-linecap="round"/>');

  // Aksesuarlar
  if (L.glasses === 'rect') parts.push(`<g fill="#ffffff" fill-opacity=".1" stroke="#1d1d1d" stroke-width="1.5"><rect x="35" y="45.4" width="12" height="8" rx="2.4"/><rect x="53" y="45.4" width="12" height="8" rx="2.4"/></g><path d="M47 48.4c2-1 4-1 6 0M35 48l-4-1M65 48l4-1" stroke="#1d1d1d" stroke-width="1.3" fill="none"/>`);
  if (L.glasses === 'round') parts.push(`<g fill="#ffffff" fill-opacity=".1" stroke="#8a6a2a" stroke-width="1.4"><circle cx="41" cy="49" r="5.4"/><circle cx="59" cy="49" r="5.4"/></g><path d="M46.4 48.4c2.4-1.2 4.8-1.2 7.2 0M35.6 48l-4.6-1M64.4 48l4.6-1" stroke="#8a6a2a" stroke-width="1.2" fill="none"/>`);
  if (L.acc === 'cap') parts.push(`<path d="M28 38c1-14 10-20 22-20s21 6 22 20c-6-3-14-4-22-4s-16 1-22 4z" fill="#5b4a3a"/><path d="M27 38c8-4 16-5 26-5s16 2 22 6c-2 2-6 2-10 1-6-1-12-1-18 0-8 1-14 1-20-2z" fill="#4a3b2e"/>`);
  if (L.acc === 'headphones') parts.push('<path d="M27 50c-1-20 10-31 23-31s24 11 23 31" fill="none" stroke="#222" stroke-width="3.4"/><rect x="23" y="45" width="8" height="13" rx="3.6" fill="#ec6f9e"/><rect x="69" y="45" width="8" height="13" rx="3.6" fill="#ec6f9e"/>');

  return `<svg class="face" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${bot.name.replace(/[<>&"]/g, '')}">${defs}${parts.join('')}</svg>`;
}

export function avatarEl(bot, size = 48) {
  const wrap = h('span', { class: 'avatar' });
  wrap.append(svgEl(faceSvg(bot, size)));
  if (bot.country) wrap.append(h('img', { class: 'flag', src: `vendor/flags/${bot.country}.svg`, alt: '' }));
  return wrap;
}

/** Kullanıcı avatarı: en fazla iki harf (kısa adlarda adın kendisi, uzunlarda baş harfler) */
export function initials(name) {
  const clean = (name || 'XC').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const raw = clean.length <= 2 ? clean : words.length > 1 ? words[0][0] + words[1][0] : clean[0];
  return raw.toLocaleUpperCase().replace(/[<>&"']/g, '');
}

export function userAvatarEl(name, size = 40) {
  const text = initials(name);
  const fontSize = text.length > 1 ? 26 : 32;
  uid++;
  return h('span', { class: 'avatar' }, svgEl(`<svg class="face" viewBox="0 0 64 64" width="${size}" height="${size}"><defs><linearGradient id="ua${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0cd8a"/><stop offset="1" stop-color="#a8762f"/></linearGradient></defs><rect width="64" height="64" fill="url(#ua${uid})"/><text x="32" y="${text.length > 1 ? 41 : 44}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="${fontSize}" font-weight="800" fill="#1d1406">${text}</text></svg>`));
}
