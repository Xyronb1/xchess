// Ayarlar: dil, tahta teması, taş takımı, ses, animasyon, analiz motoru, veri yedekleme.
import { h, toast, confirmModal, download, storage } from '../util.js';
import { getSettings, setSettings, resetAll } from '../store.js';
import { createBoard } from '../components.js';
import { refreshNav, route } from '../app.js';
import { playSound } from '../sound.js';
import { BOARD_THEMES, PIECE_SETS, pieceUrl, swatchStyle, squareStripStyle } from '../themes.js';
import { t, L, LANGS, getLang, setLang } from '../i18n.js';

export function render(main) {
  const s = getSettings();
  const preview = h('div', { style: { maxWidth: '320px' } });
  const row = (label, control, hint) => h('div', { class: 'form-row' }, h('div', {}, h('b', {}, label), hint ? h('div', { class: 'small muted' }, hint) : null), control);
  const check = (key) => h('label', { class: 'toggle', style: { width: 'fit-content' } }, h('input', {
    type: 'checkbox', checked: !!s[key],
    onchange: (e) => { setSettings({ [key]: e.target.checked }); if (key === 'sound' && e.target.checked) playSound('move'); rebuildPreview(); },
  }), t('common.on'));

  const themeGrid = h('div', { class: 'theme-swatches' }, BOARD_THEMES.map((th) => h('div', {},
    h('button', {
      class: `swatch ${s.boardTheme === th.id ? 'active' : ''}`, title: L(th.name),
      style: swatchStyle(th),
      onclick: (e) => {
        setSettings({ boardTheme: th.id });
        themeGrid.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', x === e.currentTarget));
        paintPieceStrips();
      },
    }, h('i', { style: { background: th.light } }), h('i', { style: { background: th.dark } }), h('i', { style: { background: th.dark } }), h('i', { style: { background: th.light } })),
    h('div', { class: 'swatch-label' }, L(th.name)))));

  const pieceGrid = h('div', { class: 'piece-sets' }, PIECE_SETS.map((ps) => h('button', {
    class: `piece-set ${s.pieceSet === ps.id ? 'active' : ''}`,
    onclick: (e) => {
      setSettings({ pieceSet: ps.id });
      pieceGrid.querySelectorAll('.piece-set').forEach((x) => x.classList.toggle('active', x === e.currentTarget));
      rebuildPreview();
    },
  }, h('div', { class: 'imgs' }, ['wK', 'bQ', 'wN', 'bP'].map((code) => h('img', { src: pieceUrl(code, ps.id), alt: '', loading: 'lazy', decoding: 'async' }))), L(ps.name))));

  /** Taş önizlemelerinin zemini seçili tahta teması olur (tahtada nasıl görüneceği). */
  function paintPieceStrips() {
    const th = BOARD_THEMES.find((x) => x.id === getSettings().boardTheme) || BOARD_THEMES[0];
    const st = squareStripStyle(th);
    pieceGrid.querySelectorAll('.imgs').forEach((el) => Object.assign(el.style, st));
  }
  paintPieceStrips();

  const langSel = h('div', { class: 'seg', style: { maxWidth: '420px' } }, LANGS.map((l) => h('button', {
    class: l.id === getLang() ? 'active' : '', onclick: () => { setLang(l.id); route(); },
  }, l.label)));

  const nameInput = h('input', { type: 'text', value: s.username, maxlength: 24, onchange: (e) => { const v = e.target.value.trim().slice(0, 24) || 'Player'; setSettings({ username: v }); refreshNav(); } });
  const select = (key, options, parse = (v) => v) => h('select', { onchange: (e) => setSettings({ [key]: parse(e.target.value) }) },
    options.map(([v, label]) => h('option', { value: v, selected: String(s[key]) === String(v) }, label)));
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: importData });

  const page = h('div', { class: 'page', style: { maxWidth: '940px' } },
    h('h1', {}, t('nav.settings')),
    h('div', { class: 'card' },
      row(t('settings.language'), langSel),
      row(t('settings.username'), nameInput),
      row(t('settings.boardTheme'), themeGrid),
      row(t('settings.pieceSet'), pieceGrid),
      row(t('settings.preview'), preview),
      row(t('settings.coords'), check('coords')),
      row(t('settings.showDests'), check('showDests')),
      row(t('settings.autoQueen'), check('autoQueen')),
      row(t('settings.premove'), check('premove'), t('settings.premoveHint')),
      row(t('settings.sound'), check('sound')),
      row(t('settings.confirmResign'), check('confirmResign')),
      row(t('settings.anim'), select('animMs', [[0, t('settings.animOff')], [120, t('settings.animFast')], [180, t('settings.animNormal')], [280, t('settings.animSlow')]], Number)),
      row(t('settings.engine'), select('analysisEngine', [['full', t('settings.engineFull')], ['lite', t('settings.engineLite')]]), t('settings.engineHint')),
      row(t('settings.depth'), select('reviewDepth', [[10, `10 · ${t('settings.dVeryFast')}`], [12, `12 · ${t('settings.dFast')}`], [14, `14 · ${t('settings.dBalanced')}`], [16, `16 · ${t('settings.dDeep')}`], [18, `18 · ${t('settings.dVeryDeep')}`]], Number))),
    h('h2', { style: { marginTop: '24px' } }, t('settings.data')),
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, t('settings.dataText')),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: exportData }, t('settings.export')),
        h('button', { class: 'btn', onclick: () => fileInput.click() }, t('settings.import')),
        h('button', { class: 'btn danger', onclick: reset }, t('settings.reset')), fileInput)));
  main.append(page);

  let board = null;
  function rebuildPreview() {
    board?.destroy();
    preview.innerHTML = '';
    const cur = getSettings();
    board = createBoard(preview, { movable: 'w', coords: cur.coords, showDests: cur.showDests, getDests: () => [] });
    board.setPosition('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', { lastMove: ['b8', 'c6'], animate: false });
  }
  rebuildPreview();

  function exportData() {
    const data = {};
    for (const k of ['settings', 'profile', 'games', 'mistakes', 'playSetup']) data[k] = storage.get(k, null);
    download(`xchess-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'xchess', version: 2, data }, null, 1));
  }

  function importData(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast(t('settings.readFail'));
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!['xchess', 'xyrox-chess'].includes(parsed.app) || !parsed.data) throw new Error(t('settings.notBackup'));
        if (!(await confirmModal(t('settings.importConfirm'), t('settings.import')))) return;
        for (const [k, v] of Object.entries(parsed.data)) if (v !== null && ['settings', 'profile', 'games', 'mistakes', 'playSetup'].includes(k)) storage.set(k, v);
        toast(t('settings.imported'));
        setTimeout(() => location.reload(), 800);
      } catch (err) {
        toast(`${t('settings.importFail')}: ${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  async function reset() {
    if (!(await confirmModal(t('settings.resetConfirm'), t('settings.resetYes')))) return;
    resetAll();
    storage.remove('current');
    storage.remove('playSetup');
    toast(t('settings.resetDone'));
    setTimeout(() => location.reload(), 600);
  }

  return () => board?.destroy();
}
