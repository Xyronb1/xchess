// Ses dosyası gerektirmeyen, Web Audio ile üretilen oyun sesleri.
import { getSettings } from './store.js';

let ctx = null;

function audio() {
  if (!ctx) {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(time, freq, dur = 0.15, type = 'sine', gain = 0.18) {
  const ac = audio();
  if (!ac) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(gain, time + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  o.connect(g).connect(ac.destination);
  o.start(time);
  o.stop(time + dur + 0.02);
}

// Nota frekansları (Hz)
const NOTE = { C4: 261.63, E4: 329.63, B4: 493.88, C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5 };

/**
 * Kısa, yumuşak müzik notası: sinüs ana ton + üçgen dalga (dolgunluk), isteğe bağlı bir oktav alt ton (kalınlık).
 * Çok hızlı atak, üstel sönüm; tiz çınlama olmasın diye alçak geçiren süzgeç.
 */
function note(time, freq, { dur = 0.12, gain = 0.22, warm = 0.3, sub = 0 } = {}) {
  const ac = audio();
  if (!ac) return;
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, time);
  out.gain.exponentialRampToValueAtTime(gain, time + 0.006);
  out.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(7000, freq * 5);
  out.connect(lp).connect(ac.destination);
  const voices = [['sine', freq, 1], ['triangle', freq, warm]];
  if (sub > 0) voices.push(['sine', freq / 2, sub]);
  for (const [type, f, level] of voices) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ac.createGain();
    g.gain.value = level;
    o.connect(g).connect(out);
    o.start(time);
    o.stop(time + dur + 0.03);
  }
}

let noiseBuffer = null;
let master = null;

/** Dövüş seslerinin ortak çıkışı: üst üste binen darbeler cızırdamasın diye sıkıştırıcıdan geçer. */
function arena() {
  const ac = audio();
  if (!ac) return null;
  if (!master) {
    master = ac.createDynamicsCompressor();
    master.threshold.value = -16;
    master.ratio.value = 6;
    master.connect(ac.destination);
    // Kısa salon yankısı: darbeler kuru ve yapay durmasın
    const tail = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.55), ac.sampleRate);
    const data = tail.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
    const room = ac.createConvolver();
    room.buffer = tail;
    const wet = ac.createGain();
    wet.gain.value = 0.2;
    master.connect(room).connect(wet).connect(ac.destination);
  }
  return master;
}

function noise(ac) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.2), ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** Alçalan davul: yere çakılma gövdesi. */
function thud(t, { from = 150, to = 42, dur = 0.24, gain = 0.5 } = {}) {
  const ac = audio(); const out = arena();
  const o = ac.createOscillator(); const g = ac.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.02);
}

/** Süpürülen gürültü: rüzgar, kılıç, moloz. from -> to: süzgeç frekansı. */
function sweep(t, { from, to, dur, gain, q = 1.2, type = 'bandpass', attack = 0.01 }) {
  const ac = audio(); const out = arena();
  const src = ac.createBufferSource(); const f = ac.createBiquadFilter(); const g = ac.createGain();
  src.buffer = noise(ac);
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.02);
}

/** Kısa çıtırtılar: tahtanın çatlaması. */
function crackle(t, n, spread, gain) {
  for (let i = 0; i < n; i++) sweep(t + (i / n) ** 1.6 * spread, { from: 1400 + Math.random() * 2600, to: 700, dur: 0.03 + Math.random() * 0.03, gain: gain * (1 - i / (n * 1.4)), q: 2.5, attack: 0.002 });
}

const ting = (t, freq, dur, gain) => { tone(t, freq, dur, 'sine', gain); tone(t, freq * 2.76, dur * 0.6, 'sine', gain * 0.45); };

/** Anime sahnelerinin sesleri; taş seslerinin üstüne darbe anında çalınır. */
const BATTLE = {
  slam: (t) => { thud(t, { gain: 0.46 }); sweep(t, { from: 900, to: 220, dur: 0.16, gain: 0.3, q: 0.7 }); sweep(t + 0.02, { from: 500, to: 2600, dur: 0.34, gain: 0.07 }); crackle(t + 0.03, 4, 0.12, 0.12); },
  slash: (t) => { sweep(t, { from: 5200, to: 900, dur: 0.17, gain: 0.2, q: 1.6 }); ting(t + 0.02, 2350, 0.22, 0.02); thud(t + 0.02, { from: 120, dur: 0.14, gain: 0.2 }); },
  slashBig: (t) => { sweep(t, { from: 6200, to: 700, dur: 0.22, gain: 0.26, q: 1.4 }); sweep(t + 0.09, { from: 1200, to: 6400, dur: 0.2, gain: 0.17, q: 1.4 }); ting(t + 0.04, 1980, 0.5, 0.035); thud(t + 0.02, { gain: 0.42, dur: 0.3 }); crackle(t + 0.05, 5, 0.16, 0.12); },
  guard: (t) => { thud(t, { from: 190, to: 95, dur: 0.14, gain: 0.2 }); ting(t, 1320, 0.26, 0.022); },
  rise: (t) => { sweep(t, { from: 400, to: 5200, dur: 0.6, gain: 0.08, attack: 0.2 }); [523, 784, 1047, 1568].forEach((f, i) => tone(t + i * 0.07, f, 0.32, 'sine', 0.05)); },
  mate: (t) => {
    thud(t, { from: 170, to: 30, dur: 0.75, gain: 0.7 });
    sweep(t, { from: 1600, to: 120, dur: 0.5, gain: 0.36, q: 0.6 });
    crackle(t + 0.07, 15, 0.62, 0.22);
    ting(t + 0.02, 311, 1.2, 0.05);
    thud(t + 0.64, { from: 110, to: 38, dur: 0.32, gain: 0.4 }); // şah devrildi
  },
};

/** Kısa çarpma gürültüsü: süzgeçten geçen beyaz gürültü (taşın tahtaya değdiği an). */
function knock(time, { freq, q = 1, dur = 0.03, gain = 0.3 }) {
  const ac = audio();
  if (!ac) return;
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(bp).connect(g).connect(ac.destination);
  src.start(time, Math.random() * 0.1);
  src.stop(time + dur + 0.02);
}

/** Katı cisim sesi: çarpma gürültüsü + cismin kendi titreşim frekansları (tiz olan daha çabuk söner). */
function strike(time, { modes, dur, gain, noise, noiseGain = gain, pitch = 1 }) {
  knock(time, { freq: noise * pitch, dur: Math.min(0.035, dur), gain: noiseGain });
  modes.forEach(([f, level], i) => tone(time, f * pitch, dur / (1 + i * 0.6), 'sine', gain * level));
}

const wood = (t, pitch, gain, dur = 0.09) => strike(t, { modes: [[310, 1], [720, 0.5], [1480, 0.2]], dur, gain, noise: 1500, noiseGain: gain * 1.6, pitch });
const marble = (t, pitch, gain, dur = 0.11) => strike(t, { modes: [[1250, 0.7], [2650, 0.45], [4300, 0.2]], dur, gain, noise: 3800, noiseGain: gain * 1.3, pitch });
const velvet = (t, pitch, gain, dur = 0.13) => strike(t, { modes: [[132, 1], [250, 0.35]], dur, gain, noise: 420, noiseGain: gain * 1.2, pitch });
const blip = (t, freq, dur = 0.06, gain = 0.06) => tone(t, freq, dur, 'square', gain);

/**
 * Ses paketleri: yalnızca taş sesleri değişir; pakette olmayan sesler ortaktır.
 * pick: taşı tutma, premove: ön hamle sıraya girdi, illegal: olmayan hamle.
 */
const PACKS = {
  notes: {
    // Tutma "si" (B4), koyma "mi" (E5): iki ses birlikte çözülen bir dörtlü aralık
    pick: (t) => note(t, NOTE.B4, { dur: 0.07, gain: 0.085, warm: 0.2 }),
    premove: (t) => note(t, NOTE.B4, { dur: 0.09, gain: 0.13, warm: 0.5 }),
    illegal: (t) => note(t, NOTE.C4 / 2, { dur: 0.12, gain: 0.2, warm: 0.4 }),
    // Taş koyma: kısa bir "mi" (E5)
    move: (t) => note(t, NOTE.E5, { dur: 0.12, gain: 0.22 }),
    // Taş alma: aynı mi, bir oktav alt (E4) ve biraz daha dolgun
    capture: (t) => note(t, NOTE.E4, { dur: 0.13, gain: 0.26, warm: 0.45 }),
    // Rok: iki kısa mi
    castle: (t) => { note(t, NOTE.E5, { dur: 0.09, gain: 0.2 }); note(t + 0.1, NOTE.E5, { dur: 0.1, gain: 0.2 }); },
    // Şah: hafif kalın ama kısa bir "do" (C4 + alt oktav)
    check: (t) => note(t, NOTE.C4, { dur: 0.16, gain: 0.3, warm: 0.55, sub: 0.35 }),
    // Terfi: mi -> sol -> do (yükselen)
    promote: (t) => { note(t, NOTE.E5, { dur: 0.09, gain: 0.2 }); note(t + 0.08, NOTE.G5, { dur: 0.09, gain: 0.2 }); note(t + 0.16, NOTE.C6, { dur: 0.16, gain: 0.2 }); },
  },
  wood: {
    pick: (t) => wood(t, 1.5, 0.07, 0.04),
    premove: (t) => wood(t, 1.25, 0.1, 0.05),
    illegal: (t) => wood(t, 0.55, 0.16, 0.08),
    move: (t) => wood(t, 1, 0.26),
    capture: (t) => { wood(t, 1.2, 0.24, 0.05); wood(t + 0.045, 0.82, 0.3, 0.1); },
    castle: (t) => { wood(t, 1, 0.24); wood(t + 0.11, 0.9, 0.24); },
    check: (t) => { wood(t, 1, 0.28); wood(t + 0.075, 1.5, 0.22, 0.07); },
    promote: (t) => { wood(t, 1, 0.24); wood(t + 0.08, 1.33, 0.22); wood(t + 0.16, 2, 0.22, 0.13); },
  },
  marble: {
    pick: (t) => marble(t, 1.3, 0.035, 0.05),
    premove: (t) => marble(t, 1.12, 0.05, 0.06),
    illegal: (t) => marble(t, 0.4, 0.1, 0.07),
    move: (t) => marble(t, 1, 0.12),
    capture: (t) => { marble(t, 1.25, 0.12, 0.06); marble(t + 0.05, 0.78, 0.15, 0.14); },
    castle: (t) => { marble(t, 1, 0.11); marble(t + 0.11, 0.92, 0.11); },
    check: (t) => { marble(t, 0.8, 0.14); marble(t + 0.07, 1.6, 0.1, 0.18); },
    promote: (t) => { marble(t, 1, 0.1); marble(t + 0.08, 1.33, 0.1); marble(t + 0.16, 2, 0.1, 0.26); },
  },
  velvet: {
    pick: (t) => velvet(t, 1.7, 0.09, 0.05),
    premove: (t) => velvet(t, 1.4, 0.13, 0.06),
    illegal: (t) => velvet(t, 0.7, 0.2, 0.09),
    move: (t) => velvet(t, 1, 0.34),
    capture: (t) => { velvet(t, 1.3, 0.28, 0.06); velvet(t + 0.05, 0.85, 0.38, 0.15); },
    castle: (t) => { velvet(t, 1, 0.3); velvet(t + 0.12, 0.92, 0.3); },
    check: (t) => { velvet(t, 1.1, 0.34); velvet(t + 0.09, 1.9, 0.26, 0.12); },
    promote: (t) => { velvet(t, 1, 0.28); velvet(t + 0.09, 1.5, 0.26); velvet(t + 0.18, 2.2, 0.26, 0.18); },
  },
  retro: {
    pick: (t) => blip(t, 587, 0.03, 0.03),
    premove: (t) => blip(t, 494, 0.05, 0.04),
    illegal: (t) => blip(t, 123, 0.1, 0.06),
    move: (t) => blip(t, 784),
    capture: (t) => { blip(t, 659, 0.04); blip(t + 0.04, 392, 0.08, 0.07); },
    castle: (t) => { blip(t, 784, 0.05); blip(t + 0.08, 988, 0.06); },
    check: (t) => { blip(t, 988, 0.05); blip(t + 0.06, 1319, 0.09); },
    promote: (t) => [523, 659, 784, 1047].forEach((f, i) => blip(t + i * 0.055, f, 0.06)),
  },
};
export const SOUND_PACKS = Object.keys(PACKS);

export function playSound(kind) {
  const s = getSettings();
  if (!s.sound || (kind === 'pick' && !s.pickSound)) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.005;
  if (BATTLE[kind]) { if (s.battleSound) BATTLE[kind](t); return; }
  const pack = PACKS[s.soundPack] || PACKS.notes;
  if (pack[kind]) { pack[kind](t); return; }
  switch (kind) {
    case 'start': tone(t, 523, 0.18); tone(t + 0.12, 784, 0.25); break;
    case 'end': tone(t, 784, 0.2); tone(t + 0.15, 659, 0.2); tone(t + 0.3, 523, 0.35); break;
    case 'win': tone(t, 523, 0.15); tone(t + 0.12, 659, 0.15); tone(t + 0.24, 784, 0.15); tone(t + 0.36, 1046, 0.4); break;
    case 'correct': tone(t, 880, 0.12, 'sine', 0.2); tone(t + 0.1, 1318, 0.25, 'sine', 0.2); break;
    case 'wrong': tone(t, 220, 0.25, 'square', 0.08); tone(t + 0.12, 180, 0.3, 'square', 0.08); break;
    case 'tick': tone(t, 1200, 0.05, 'square', 0.05); break;
    case 'notify': tone(t, 988, 0.1); break;
    default: break;
  }
}

/** chess.js hamle nesnesine göre doğru sesi seçer. */
export function soundForMove(move, inCheck) {
  if (!move) return;
  if (inCheck) playSound('check');
  else if (move.promotion) playSound('promote');
  else if (move.flags.includes('k') || move.flags.includes('q')) playSound('castle');
  else if (move.captured) playSound('capture');
  else playSound('move');
}
