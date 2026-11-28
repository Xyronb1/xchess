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
const NOTE = { C4: 261.63, E4: 329.63, C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5 };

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

export function playSound(kind) {
  if (!getSettings().sound) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.005;
  switch (kind) {
    // Taş koyma: kısa bir "mi" (E5)
    case 'move': note(t, NOTE.E5, { dur: 0.12, gain: 0.22 }); break;
    // Taş alma: aynı mi, bir oktav alt (E4) ve biraz daha dolgun
    case 'capture': note(t, NOTE.E4, { dur: 0.13, gain: 0.26, warm: 0.45 }); break;
    // Rok: iki kısa mi
    case 'castle': note(t, NOTE.E5, { dur: 0.09, gain: 0.2 }); note(t + 0.1, NOTE.E5, { dur: 0.1, gain: 0.2 }); break;
    // Şah: hafif kalın ama kısa bir "do" (C4 + alt oktav)
    case 'check': note(t, NOTE.C4, { dur: 0.16, gain: 0.3, warm: 0.55, sub: 0.35 }); break;
    // Terfi: mi -> sol -> do (yükselen)
    case 'promote': note(t, NOTE.E5, { dur: 0.09, gain: 0.2 }); note(t + 0.08, NOTE.G5, { dur: 0.09, gain: 0.2 }); note(t + 0.16, NOTE.C6, { dur: 0.16, gain: 0.2 }); break;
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
