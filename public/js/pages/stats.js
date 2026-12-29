// İstatistikler: Elo grafikleri, galibiyet oranı, oyun arşivi ve başarımlar.
import { h, svgEl } from '../util.js';
import { getProfile, getGames, themeRates, ACHIEVEMENTS } from '../store.js';
import { SKILL_THEMES } from './puzzles.js';
import { themeLabel } from '../data/puzzle-data.js';
import { botById, BOTS } from '../data/bots.js';
import { avatarEl, userAvatarEl } from '../avatar.js';
import { t, L, locale } from '../i18n.js';

function lineChart(points, color = '#d8ab62') {
  if (points.length < 2) return h('div', { class: 'muted small', style: { padding: '30px 0', textAlign: 'center' } }, t('stats.needTwo'));
  const w = 600; const hh = 200; const pad = 30;
  const vals = points.map((p) => p.r);
  const min = Math.min(...vals) - 20; const max = Math.max(...vals) + 20;
  const x = (i) => pad + (i / (points.length - 1)) * (w - pad - 8);
  const y = (v) => hh - pad + 8 - ((v - min) / (max - min || 1)) * (hh - pad - 8);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1).toFixed(1)},${hh - pad + 8} L${pad},${hh - pad + 8} Z`;
  const ticks = [min + 20, Math.round((min + max) / 2), max - 20].map((v) => `<text x="2" y="${y(v) + 4}" fill="#8d8578" font-size="11">${Math.round(v)}</text><line x1="${pad}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2826"/>`).join('');
  return svgEl(`<svg class="chart" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none">${ticks}<path d="${area}" fill="${color}22"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/></svg>`);
}

/** Taktik karnesi: en zayıf ve en güçlü temalar; satıra dokununca o tema çalışılır. */
function skillCard() {
  const rates = themeRates(SKILL_THEMES);
  const row = (r) => h('a', { class: 'skill', href: `#/puzzle/theme/${r.theme}` }, h('span', {}, themeLabel(r.theme)), h('i', {}, h('u', { style: { transform: `scaleX(${r.rate.toFixed(3)})` } })), h('b', {}, `%${Math.round(r.rate * 100)}`));
  const col = (title, list) => h('div', {}, h('h3', {}, title), list.map(row));
  const half = Math.min(5, Math.ceil(rates.length / 2));
  return h('section', { class: 'card', style: { marginTop: '16px' } }, h('h3', {}, t('stats.skills')),
    rates.length < 2 ? h('p', { class: 'muted small' }, t('stats.skillsEmpty'))
      : h('div', { class: 'skill-cols' }, col(t('stats.weakest'), rates.slice(0, half)), col(t('stats.strongest'), rates.slice(-Math.min(5, rates.length - half)).reverse())));
}

export function render(main) {
  const p = getProfile();
  const games = getGames();
  const total = p.stats.wins + p.stats.losses + p.stats.draws;
  const winRate = total ? Math.round((p.stats.wins / total) * 100) : 0;
  const unlocked = Object.keys(p.achievements).length;
  const stat = (v, l) => h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));

  const page = h('div', { class: 'page' },
    h('h1', {}, t('nav.stats')),
    h('div', { class: 'stat-row' },
      stat(p.rating, t('home.statElo')), stat(p.puzzleRating, t('home.statPuzzle')),
      stat(`${p.stats.wins}/${p.stats.draws}/${p.stats.losses}`, t('stats.wdl')), stat(`%${winRate}`, t('stats.winRate')),
      stat(p.stats.bestAccuracy ? `%${p.stats.bestAccuracy}` : '-', t('stats.bestAcc')), stat(`💎 ${p.stats.brilliants}`, t('stats.brilliants')),
      stat(`⚡ ${Math.max(p.rush.m3, p.rush.m5, p.rush.survival)}`, t('stats.rushBest')), stat(`${Object.keys(p.beatenBots).length}/${BOTS.length}`, t('stats.botsBeaten'))),
    h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' } },
      h('div', { class: 'card' }, h('h3', {}, t('stats.eloHistory')), lineChart(p.ratingHistory)),
      h('div', { class: 'card' }, h('h3', {}, t('stats.puzzleHistory')), lineChart(p.puzzleHistory, '#f2a541'))),
    skillCard(),
    h('h2', { style: { marginTop: '24px' } }, `${t('stats.achievements')} (${unlocked}/${ACHIEVEMENTS.length})`),
    h('div', { class: 'ach-grid' }, ACHIEVEMENTS.map((a) => h('div', { class: `ach ${p.achievements[a.id] ? 'on' : ''}` },
      h('span', { class: 'e' }, a.icon), h('div', {}, h('b', {}, L(a.name)), h('span', {}, L(a.desc)))))),
    h('h2', { style: { marginTop: '24px' } }, t('stats.archive')),
    games.length ? h('div', { class: 'history-list' }, games.map((g) => {
      const bot = g.botId ? botById(g.botId) : null;
      const res = g.result?.winner === null ? 'd' : (g.mode === 'local' ? (g.result?.winner === 'w' ? 'w' : 'l') : (g.result?.winner === g.userColor ? 'w' : 'l'));
      const acc = g.review ? g.review.accuracy[g.mode === 'local' ? 'w' : g.userColor] : null;
      return h('a', { class: 'history-item', href: `#/review/${encodeURIComponent(g.id)}`, style: { textDecoration: 'none' } },
        bot ? avatarEl(bot, 36) : userAvatarEl(g.oppName || '2', 36),
        h('div', {}, h('b', {}, bot ? `${bot.name} (${bot.elo})` : g.oppName || t('game.vsFriend')),
          h('div', { class: 'small muted' }, `${new Date(g.date).toLocaleString(locale())} · ${t('stats.moves', { n: Math.ceil(g.moves.length / 2) })} · ${t(`reasonShort.${g.result?.reason || 'resign'}`)}${g.tc ? ` · ${g.tc}` : ''}`)),
        h('span', { class: 'small muted' }, acc !== null && acc !== undefined ? `%${acc}` : t('stats.review')),
        h('span', { class: `res ${res}` }, res === 'w' ? '+' : res === 'l' ? '−' : '='));
    })) : h('div', { class: 'card muted' }, t('stats.noGames')));
  main.append(page);
  return null;
}
