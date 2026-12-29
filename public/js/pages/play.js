// Oyun kurulumu: bot seçimi, renk, süre ve yardım seçenekleri.
import { h, storage, toast } from '../util.js';
import { BOTS, STYLE_LABELS, botById, botBio } from '../data/bots.js';
import { avatarEl, liveAvatar } from '../avatar.js';
import { Chess, validateFen } from '../../vendor/chess.js';
import { getProfile } from '../store.js';
import { ICONS } from '../icons.js';
import { t, L, getLang, countryName } from '../i18n.js';

export const TIME_CONTROLS = [
  { id: 'none', key: 'tc.none', base: 0, inc: 0 },
  { id: '1+0', label: '1 | 0', base: 60, inc: 0 },
  { id: '3+2', label: '3 | 2', base: 180, inc: 2 },
  { id: '5+0', label: '5 | 0', base: 300, inc: 0 },
  { id: '10+0', label: '10 | 0', base: 600, inc: 0 },
  { id: '15+10', label: '15 | 10', base: 900, inc: 10 },
  { id: '30+0', label: '30 | 0', base: 1800, inc: 0 },
];
const tcLabel = (tc) => (tc.key ? t(tc.key) : tc.label);

const FILTERS = [
  { id: 'all', key: 'play.f.all', test: () => true },
  { id: 'beg', key: 'play.f.beg', test: (b) => b.elo < 800 },
  { id: 'mid', key: 'play.f.mid', test: (b) => b.elo >= 800 && b.elo < 1500 },
  { id: 'adv', key: 'play.f.adv', test: (b) => b.elo >= 1500 && b.elo < 2200 },
  { id: 'mst', key: 'play.f.mst', test: (b) => b.elo >= 2200 },
];

const OPTION_DEFS = [
  { key: 'coach', def: true },
  { key: 'hints', def: true },
  { key: 'takebacks', def: true },
  { key: 'evalBar', def: false },
  { key: 'threats', def: false },
  { key: 'blind', def: false },
];

export function render(main, { route, query }) {
  const local = route === 'local';
  const saved = storage.get('playSetup', {});
  const state = {
    botId: botById(saved.botId) ? saved.botId : 'emre',
    color: saved.color || 'w',
    tc: TIME_CONTROLS.some((x) => x.id === saved.tc) ? saved.tc : 'none',
    filter: 'all',
    options: { ...Object.fromEntries(OPTION_DEFS.map((o) => [o.key, o.def])), ...(saved.options || {}) },
    fen: query.get('fen') || '',
  };
  const beaten = getProfile().beatenBots;

  const page = h('div', { class: 'page' });
  main.append(page);
  const left = h('div');
  const heroSlot = h('div');
  const right = h('div', { class: 'card' });
  page.append(h('h1', {}, local ? t('play.localTitle') : t('play.title')), h('div', { class: 'play-layout' }, left, right));

  function renderLeft() {
    left.innerHTML = '';
    if (local) {
      left.append(h('div', { class: 'card' }, h('h3', {}, t('play.localHead')), h('p', { class: 'muted' }, t('play.localText')),
        h('a', { class: 'btn', href: '#/lan', html: `${ICONS.wifi}<span>${t('lan.title')}</span>` })));
      return;
    }
    left.append(
      heroSlot,
      h('div', { class: 'bot-filters' }, FILTERS.map((f) => h('button', { class: `chip ${state.filter === f.id ? 'active' : ''}`, onclick: () => { state.filter = f.id; renderLeft(); } }, t(f.key)))),
      h('div', { class: 'bot-grid' }, BOTS.filter(FILTERS.find((f) => f.id === state.filter).test).map((b) => h('button', {
        class: `bot-cell ${b.id === state.botId ? 'active' : ''}`, title: `${b.name} (${b.elo})`,
        onclick: (e) => pickBot(b, e.currentTarget),
      }, avatarEl(b, 56), h('div', { class: 'nm' }, b.name.split(' ')[0]), h('div', { class: 'el' }, b.elo, beaten[b.id] ? ' ✓' : '')))),
    );
  }

  /** Bot seçilince liste yeniden kurulmaz; yalnızca üstteki kart ve seçim çerçevesi değişir. */
  function pickBot(b, cell) {
    if (b.id === state.botId) { hero?.greet(); return; }
    state.botId = b.id;
    left.querySelector('.bot-cell.active')?.classList.remove('active');
    cell.classList.add('active');
    renderHero();
  }

  let hero = null;
  function renderHero() {
    const bot = botById(state.botId);
    hero = liveAvatar(bot, 96);
    heroSlot.replaceChildren(
      h('div', { class: 'bot-hero' }, hero.el,
        h('div', { style: { flex: 1, minWidth: 0 } },
          h('div', { class: 'say' }, bot.hello),
          h('div', { style: { marginTop: '10px' } },
            h('h2', { style: { margin: '0' } }, bot.name, ' ', h('span', { class: 'muted', style: { fontSize: '17px' } }, bot.elo)),
            h('div', { class: 'row wrap', style: { marginTop: '6px', gap: '6px' } },
              h('span', { class: 'tag' }, countryName(bot.country)), h('span', { class: 'tag gold' }, L(STYLE_LABELS[bot.style])),
              beaten[bot.id] ? h('span', { class: 'tag gold' }, `✓ ${t('play.beaten')}`) : null),
            h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, botBio(bot, getLang()))))),
    );
    hero.greet();
  }

  function seg(items, value, onPick) {
    return h('div', { class: 'seg' }, items.map((it) => h('button', { class: value === it.id ? 'active' : '', onclick: () => onPick(it.id) }, it.text)));
  }

  function renderRight() {
    right.innerHTML = '';
    const fenInput = h('input', { type: 'text', placeholder: t('play.fenPlaceholder'), value: state.fen, oninput: (e) => { state.fen = e.target.value.trim(); } });
    right.append(
      local ? null : h('div', { class: 'opt-group' }, h('label', {}, t('play.color')),
        seg([{ id: 'w', text: `♔ ${t('common.white')}` }, { id: 'r', text: `🎲 ${t('play.random')}` }, { id: 'b', text: `♚ ${t('common.black')}` }], state.color, (v) => { state.color = v; renderRight(); })),
      h('div', { class: 'opt-group' }, h('label', {}, t('play.time')), seg(TIME_CONTROLS.map((x) => ({ id: x.id, text: tcLabel(x) })), state.tc, (v) => { state.tc = v; renderRight(); })),
      h('div', { class: 'opt-group' }, h('label', {}, t('play.helpers')),
        h('div', { class: 'toggles' }, OPTION_DEFS.filter((o) => !local || ['evalBar', 'threats', 'coach'].includes(o.key)).map((o) => h('label', { class: 'toggle' },
          h('input', { type: 'checkbox', checked: state.options[o.key], onchange: (e) => { state.options[o.key] = e.target.checked; } }), t(`opt.${o.key}`))))),
      h('div', { class: 'opt-group' }, h('label', {}, t('play.fromPosition')), fenInput),
      h('button', { class: 'btn primary big', onclick: start, html: `${ICONS.play}<span>${local ? t('play.startLocal') : t('play.start')}</span>` }),
      local ? null : h('div', { style: { marginTop: '10px' } }, h('a', { class: 'btn ghost', href: '#/local', html: `${ICONS.friends}<span>${t('play.withFriend')}</span>` }),
        h('a', { class: 'btn ghost', href: '#/lan', html: `${ICONS.wifi}<span>${t('lan.title')}</span>` })),
    );
  }

  function start() {
    let startFen = new Chess().fen();
    if (state.fen) {
      const v = validateFen(state.fen);
      if (!v.ok) { toast(`${t('err.badFen')}: ${v.error}`); return; }
      const test = new Chess(state.fen);
      if (test.isGameOver()) { toast(t('err.gameOverFen')); return; }
      startFen = test.fen();
    }
    const color = state.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : state.color;
    storage.set('playSetup', { botId: state.botId, color: state.color, tc: state.tc, options: state.options });
    const tc = TIME_CONTROLS.find((x) => x.id === state.tc);
    const game = {
      id: `g${Date.now()}`,
      mode: local ? 'local' : 'bot',
      botId: local ? null : state.botId,
      userColor: local ? 'w' : color,
      startFen,
      moves: [],
      tc: tc.base ? { base: tc.base * 1000, inc: tc.inc * 1000, label: tc.label } : null,
      clocks: tc.base ? { w: tc.base * 1000, b: tc.base * 1000 } : null,
      options: { ...state.options, ...(local ? { hints: false, takebacks: true, blind: false } : {}) },
      result: null,
      startedAt: Date.now(),
    };
    storage.set('current', game);
    if (location.hash === '#/game') window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = '#/game';
  }

  renderLeft();
  if (!local) renderHero();
  renderRight();
}
