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

/** Ahşap tık sesi: filtrelenmiş kısa gürültü */
function knock(time, { freq = 1800, q = 1.2, gain = 0.6, dur = 0.07 } = {}) {
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(time);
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

export function playSound(kind) {
  if (!getSettings().sound) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.005;
  switch (kind) {
    case 'move': knock(t, { freq: 1500, gain: 0.9 }); break;
    case 'capture': knock(t, { freq: 900, q: 0.8, gain: 1.2, dur: 0.1 }); knock(t + 0.03, { freq: 2200, gain: 0.5 }); break;
    case 'castle': knock(t, { freq: 1500, gain: 0.8 }); knock(t + 0.11, { freq: 1300, gain: 0.8 }); break;
    case 'check': knock(t, { freq: 1500, gain: 0.8 }); tone(t + 0.02, 880, 0.18, 'triangle', 0.12); break;
    case 'promote': knock(t, { freq: 1500, gain: 0.8 }); tone(t + 0.03, 660, 0.12, 'triangle', 0.1); tone(t + 0.12, 990, 0.18, 'triangle', 0.1); break;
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
