'use strict';

const send = (type, data = {}) => {
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nd;
  if (!h) return false;
  if (type === 'cancel') stopTrMotion();
  h.postMessage({ type, ...data });
  return true;
};
const $ = (s) => document.querySelector(s);

// 动效统一从这里取参数；系统开启「减弱动态效果」时只留透明度变化
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
const EASE_SPRING = 'cubic-bezier(.34,1.56,.64,1)';
// 对勾图标（Phosphor check·bold，不用 innerHTML，避免把字符串当标记解析）
function tickSvg() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  const attrs = { viewBox: '0 0 256 256', width: '11', height: '11', fill: 'currentColor', 'aria-hidden': 'true' };
  Object.keys(attrs).forEach((k) => svg.setAttribute(k, attrs[k]));
  const p = document.createElementNS(NS, 'path');
  const d = { d: 'M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z' };
  Object.keys(d).forEach((k) => p.setAttribute(k, d[k]));
  svg.append(p);
  return svg;
}

// 复制到剪贴板；带按钮时只做按钮就地反馈，不再弹 toast
function copyText(text, ttl = 0, btn = null, note = '已复制') {
  if (!text) return;
  send('copy', { text, ttl });
  if (btn) { copyFeedback(btn, note); return; }
  flash(ttl ? `已复制（${ttl}s 后清空）` : '已复制');
}

// 无按钮的复制（历史值等）：不弹 toast，反馈由调用处给
function copySilent(text) {
  if (text) send('copy', { text, ttl: 0 });
}

// 复制按钮原地变对勾描线，1.5s 后还原
function copyFeedback(btn, note = '已复制') {
  if (!btn || btn.dataset.busy) return;
  btn.dataset.busy = '1';
  const old = [...btn.childNodes];
  btn.textContent = '';
  // note 为空时只留对勾（卡片右上角的小按钮没有多余宽度）
  if (note) {
    const label = document.createElement('span');
    label.textContent = note;
    btn.append(tickSvg(), label);
  } else {
    btn.append(tickSvg());
  }
  if (!REDUCED) {
    const p = btn.querySelector('path');
    // 填充路径没有描边可以生长，改成淡入（弹跳由下面的 btn 动画负责）
    if (p) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE_OUT });
    btn.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 280, easing: EASE_SPRING });
  }
  setTimeout(() => {
    btn.textContent = '';
    btn.append(...old);
    delete btn.dataset.busy;
  }, 1500);
}

let flashTimer = null;
function flash(msg, warn = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('warn', warn);
  el.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('show'), 1400);
}

// 颜色唯一来源是 CSS 令牌：动画用色也从变量读，跟随系统强调色与深浅外观
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const tabs = [...document.querySelectorAll('.tab')];
const panes = [...document.querySelectorAll('.pane')];
let current = 'translate';

// 新页子元素每 35ms 错峰入场
function stagger(els, base = 100, step = 35) {
  [...els].forEach((el, i) => {
    if (REDUCED) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay: i * 20, fill: 'backwards' });
    } else {
      el.animate(
        [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: 200, delay: base + i * step, easing: EASE_OUT, fill: 'backwards' },
      );
    }
  });
}

// tab 指示器：独立胶囊，位置靠 CSS transition 带过冲滑过去
function moveInd(animate = true) {
  const t = $('.tab.active');
  const ind = $('#ind');
  if (!ind) return;
  // 设置也在 tab 栏里，胶囊直接滑过去
  ind.style.opacity = t ? '1' : '0';
  if (!t) return;
  const apply = () => {
    ind.style.transform = `translate(${t.offsetLeft}px,${t.offsetTop}px)`;
    ind.style.width = t.offsetWidth + 'px';
    ind.style.height = t.offsetHeight + 'px';
  };
  if (!animate || REDUCED) {
    ind.style.transition = 'none';
    apply();
    requestAnimationFrame(() => { ind.style.transition = ''; });
    return;
  }
  apply();
  const svg = t.querySelector('svg');
  if (svg) svg.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: .45 }, { transform: 'scale(1)' }], { duration: 320, easing: EASE_SPRING });
}

function selectPane(name) {
  const next = $('#pane-' + name);
  const prev = document.querySelector('.pane.active');
  const changed = current !== name;
  if (changed && current === 'translate') stopTrMotion();
  if (changed && current === 'diff') stopDiffMotion();
  if (changed && current === 'json') stopJsonMotion();
  if (changed && current === 'calc') stopCalcMotion();
  current = name;
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.pane === name));
  // 侧边栏折叠后只剩内容区，把当前页名挂到顶栏（只取 label，不带 kbd 快捷键）
  const curPage = $('#cur-page');
  if (curPage) {
    const tab = tabs.find((t) => t.dataset.pane === name);
    const label = tab && tab.querySelector('span');
    curPage.textContent = label ? label.textContent : '';
  }
  if (prev && prev !== next) {
    prev.classList.remove('active');
    prev.classList.add('leaving');
    if (REDUCED) {
      prev.classList.remove('leaving');
    } else {
      prev.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)' })
        .finished.then(() => prev.classList.remove('leaving'), () => prev.classList.remove('leaving'));
    }
  }
  panes.forEach((p) => p.classList.toggle('active', p.id === 'pane-' + name));
  if (changed) stagger(next.children);
  moveInd(changed);
  focusCurrent();
  // 切到文字识别页时，隐藏期间量不到尺寸，补一次铺图
  if (name === 'ocr') ocrRefit();
  if (changed && (name === 'ocr' || prev === ocrPane)) syncOcrScan();
  if (name === 'settings') {
    send('keyStatus');
    send('autostartStatus');
    if (!fontFams.ui.length) send('fonts');
  }
}

function focusCurrent() {
  const map = {
    translate: '#tr-in',
    json: '#js-in',
    password: null,
    calc: '#calc-in',
    ocr: '#ocr-out',
    diff: $('#df-inputs').hidden ? null : '#df-a',
    settings: '#tr-base',
  };
  const sel = map[current];
  if (sel) setTimeout(() => $(sel) && $(sel).focus(), 30);
}

tabs.forEach((t) => t.addEventListener('click', () => selectPane(t.dataset.pane)));

// 侧边栏折叠：⌘\ 或页脚按钮，状态存本地
const shellEl = $('.shell');
const sideBtn = $('#side-toggle');
function setNav(hidden, save = true) {
  shellEl.classList.toggle('nav-hidden', hidden);
  sideBtn.title = (hidden ? '显示菜单' : '折叠菜单') + '（⌘\\）';
  if (save) localStorage.setItem('nav.hidden', hidden ? '1' : '');
  if (!hidden) requestAnimationFrame(() => moveInd(false));
}
sideBtn.addEventListener('click', () => setNav(!shellEl.classList.contains('nav-hidden')));
document.addEventListener('keydown', (e) => {
  if (e.metaKey && e.key === '\\') {
    e.preventDefault();
    setNav(!shellEl.classList.contains('nav-hidden'));
  }
});
setNav(localStorage.getItem('nav.hidden') === '1', false);

// 外观：system / light / dark。颜色由 prefers-color-scheme 负责，这里只切窗口 appearance
const themeSeg = $('#theme-seg');
const THEME_KEY = 'ui.theme';
function applyTheme(mode, save = true) {
  const m = ['system', 'light', 'dark'].includes(mode) ? mode : 'system';
  if (save) localStorage.setItem(THEME_KEY, m);
  for (const b of themeSeg.querySelectorAll('.seg-btn')) {
    const on = b.dataset.theme === m;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  send('setTheme', { mode: m });
}
themeSeg.addEventListener('click', (e) => {
  const b = e.target.closest('.seg-btn');
  if (b) applyTheme(b.dataset.theme);
  syncResets();
});
applyTheme(localStorage.getItem(THEME_KEY), false);

// 主题色：五个预设覆盖 accent 五件套，空值交回原生注入的系统强调色
const accentSeg = $('#accent-seg');
const accentName = $('#accent-name');
const ACCENT_KEY = 'ui.accent';
const ACCENT_NAMES = { system: '跟随系统', indigo: '靛蓝', teal: '青碧', amber: '琥珀', rose: '玫红', moss: '松绿' };
function applyAccent(id, save = true) {
  const v = ACCENT_NAMES[id] ? id : 'system';
  if (save) localStorage.setItem(ACCENT_KEY, v === 'system' ? '' : v);
  if (v === 'system') delete document.documentElement.dataset.accent;
  else document.documentElement.dataset.accent = v;
  accentName.textContent = ACCENT_NAMES[v];
  for (const b of accentSeg.querySelectorAll('.acc')) {
    const on = b.dataset.acc === v;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
}
accentSeg.addEventListener('click', (e) => {
  const b = e.target.closest('.acc');
  if (b) applyAccent(b.dataset.acc);
  syncResets();
});
applyAccent(localStorage.getItem(ACCENT_KEY), false);

// 字号：六档令牌按正文 px 等比缩放；档位或滑块即改即生效，存本地
const fsSeg = $('#fs-seg');
const fsRange = $('#fs-px');
const fsVal = $('#fs-pxv');
const FS_KEY = 'ui.fs';
const FS_MIN = 11;
const FS_MAX = 18;
const FS_DEF = 13; // 正文档，其余五档和侧栏宽都按它等比换算
const FS_TOKENS = ['hint', 'ui', 'body', 'read', 'pw', 'result'];
// 基准值只在启动时从 CSS 读一次，避免 JS 里再抄一份字号表
const fsBase = {};
for (const t of FS_TOKENS) {
  fsBase[t] = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs-' + t)) || 0;
}
function applyFs(px, save = true) {
  const n = Math.min(FS_MAX, Math.max(FS_MIN, parseInt(px, 10) || FS_DEF));
  if (save) localStorage.setItem(FS_KEY, String(n));
  const root = document.documentElement.style;
  // 标准档交还给 CSS，其余档换成整数 px，避开小数像素的模糊字
  root.setProperty('--fs-scale', n / FS_DEF);
  for (const t of FS_TOKENS) {
    if (n === FS_DEF) root.removeProperty('--fs-' + t);
    else root.setProperty('--fs-' + t, Math.round(fsBase[t] * n / FS_DEF) + 'px');
  }
  fsRange.value = n;
  fsVal.textContent = n + 'px';
  for (const b of fsSeg.querySelectorAll('.seg-btn')) {
    const on = +b.dataset.fs === n;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  // 侧栏变宽，tab 位置和尺寸都变了，指示器立即重算，不滑动
  moveInd(false);
}
fsSeg.addEventListener('click', (e) => {
  const b = e.target.closest('.seg-btn');
  if (b) applyFs(b.dataset.fs);
  syncResets();
});
fsRange.addEventListener('input', () => {
  applyFs(fsRange.value);
  syncResets();
});
applyFs(localStorage.getItem(FS_KEY), false);

// 字体：界面与等宽各选一个，系统字体族由原生推过来；即改即生效，存本地
const FONT_KEY = 'ui.font';
const FONT_STEP = 80; // 列表先渲染 80 行，滚到底再追加，避免一次实例化几百个字体卡住主线程
const fontState = { ui: '', mono: '' };
const fontFams = { ui: [], mono: [] };
const fontMore = { ui: [], mono: [] };
const FONT_FALLBACK = {
  ui: '-apple-system, "SF Pro Text", system-ui, sans-serif',
  mono: 'ui-monospace, "SF Mono", "Menlo", monospace',
};

function loadFont() {
  try {
    const saved = JSON.parse(localStorage.getItem(FONT_KEY) || '{}');
    fontState.ui = typeof saved.ui === 'string' ? saved.ui : '';
    fontState.mono = typeof saved.mono === 'string' ? saved.mono : '';
  } catch {
    // 存坏了就回默认
  }
}

// 覆盖 :root 里的 --ui / --mono 令牌；空值即回到系统默认
function applyFont() {
  const root = document.documentElement.style;
  for (const k of ['ui', 'mono']) {
    const fam = fontState[k];
    if (fam) root.setProperty('--' + k, `${JSON.stringify(fam)}, ${FONT_FALLBACK[k]}`);
    else root.removeProperty('--' + k);
    const q = $(`#font-${k}-q`);
    if (document.activeElement !== q) q.value = fam;
    const cur = $(`#font-${k}-cur`);
    if (cur) cur.textContent = fam || '默认（系统）';
    for (const b of $(`#font-${k}-list`).children) {
      const on = b.dataset.font === fam;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }
}

function fontRow(kind, fam, local) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'font-row';
  b.setAttribute('role', 'option');
  b.dataset.font = fam;
  // 每行用该字体本身预览，看得见效果再选
  if (fam) b.style.fontFamily = `${JSON.stringify(fam)}, ${FONT_FALLBACK[kind]}`;
  const name = document.createElement('span');
  name.textContent = fam || '默认（系统）';
  b.append(name);
  if (local && local !== fam) {
    const l = document.createElement('span');
    l.className = 'font-local';
    l.textContent = local;
    b.append(l);
  }
  return b;
}

function renderFonts(kind) {
  const list = $(`#font-${kind}-list`);
  const qEl = $(`#font-${kind}-q`);
  // 聚焦后还没输入时按全量渲染：输入框里挂着已选字体名，不能把它当过滤词
  const q = qEl.dataset.fresh === '1' ? '' : qEl.value.trim().toLowerCase();
  const hit = fontFams[kind].filter(([fam, local]) =>
    !q || fam.toLowerCase().includes(q) || (local || '').toLowerCase().includes(q));
  fontMore[kind] = hit.slice(FONT_STEP);
  list.textContent = '';
  list.append(fontRow(kind, '', ''));
  for (const [fam, local] of hit.slice(0, FONT_STEP)) list.append(fontRow(kind, fam, local));
  applyFont();
  // 选中项在首屏内就把它放到中间；靠后的要滚到或搜出来
  const on = list.querySelector('.on');
  if (on && !q) list.scrollTop = Math.max(0, on.offsetTop - list.clientHeight / 2);
}

for (const k of ['ui', 'mono']) {
  const q = $(`#font-${k}-q`);
  const list = $(`#font-${k}-list`);
  const group = q.closest('.group');
  // 选中一行：写状态、存本地、应用；字体名回填并选中，下次输入直接把它换掉
  const pick = (fam) => {
    fontState[k] = fam;
    applyFont();
    localStorage.setItem(FONT_KEY, JSON.stringify(fontState));
    syncResets();
    q.value = fam;
    q.select();
    q.dataset.fresh = '1';
  };
  // 聚焦才展开列表：两个常驻列表会把设置页撑到要滚动
  q.addEventListener('focus', () => {
    // 保留已选字体名可见，列表仍按全量渲染，第一次输入整体替换它
    q.dataset.fresh = '1';
    q.select();
    group.classList.add('open');
    renderFonts(k);
  });
  // 焦点还在组内（Tab 进列表行）时不要收起，否则焦点会掉到 body
  const unwrap = (e) => {
    if (e.relatedTarget && group.contains(e.relatedTarget)) return;
    group.classList.remove('open');
    applyFont();
  };
  q.addEventListener('blur', unwrap);
  group.addEventListener('focusout', unwrap);
  q.addEventListener('input', () => {
    q.dataset.fresh = '';
    renderFonts(k);
  });
  // 键盘选择：方向键移动高亮行（on），Enter 选中，Esc 收起并留在输入框
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      group.classList.remove('open');
      return;
    }
    const arrows = e.key === 'ArrowDown' || e.key === 'ArrowUp';
    if (!arrows && e.key !== 'Enter') return;
    if (!group.classList.contains('open')) {
      if (e.key === 'Enter') return; // 收起时回车不抢活
      q.dataset.fresh = '1';
      group.classList.add('open');
      renderFonts(k);
    }
    const rows = [...list.children];
    if (!rows.length) return;
    e.preventDefault();
    if (e.key === 'Enter') {
      const on = list.querySelector('.on');
      if (on) pick(on.dataset.font);
      return;
    }
    const step = e.key === 'ArrowDown' ? 1 : -1;
    let at = rows.findIndex((r) => r.classList.contains('on'));
    if (at < 0) at = step > 0 ? -1 : rows.length;
    const next = rows[Math.min(rows.length - 1, Math.max(0, at + step))];
    for (const r of rows) r.classList.toggle('on', r === next);
    next.scrollIntoView({ block: 'nearest' });
  });
  // 点行不抢焦点，列表保持展开，方便连着试几个字体
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.font-row');
    if (!b) return;
    pick(b.dataset.font);
  });
  list.addEventListener('scroll', () => {
    if (list.scrollTop + list.clientHeight < list.scrollHeight - 40) return;
    for (const [fam, local] of fontMore[k].splice(0, FONT_STEP)) list.append(fontRow(k, fam, local));
  });
  renderFonts(k);
}
loadFont();
applyFont();

// 开机自启：登录项状态由原生回推，这里只按回推结果勾选；用户点了才发 setAutostart
const autostartEl = $('#autostart');
const autostartHint = $('#autostart-hint');
function applyAutostart(on, err) {
  autostartEl.checked = !!on;
  autostartHint.textContent = err ? err : '以上几项都是即改即生效，不需要保存';
  autostartHint.classList.toggle('warn', !!err);
  syncResets();
}
autostartEl.addEventListener('change', () => {
  autostartHint.textContent = '正在设置…';
  autostartHint.classList.remove('warn');
  if (!send('setAutostart', { on: autostartEl.checked })) applyAutostart(!autostartEl.checked, '设置失败，请在系统设置里开启');
});

const trIn = $('#tr-in');
const trOut = $('#tr-out');
const trBase = $('#tr-base');
const trModel = $('#tr-model');
const trKey = $('#tr-key');
const trState = $('#tr-keystate');

// 错误块独立于译文区：出错时清空译文、错误常驻，直到重试或清空输入
const trErr = $('#tr-err');
const trErrT = $('#tr-err-t');
const trErrGo = $('#tr-err-go');
function showTrErr(msg) {
  if (!trErr || !trErrT) return flash(msg, true); // 元素缺失时退化成 toast
  trErrT.textContent = msg;
  trErr.hidden = false;
}
function hideTrErr() {
  if (trErr) trErr.hidden = true;
}
if (trErrGo) trErrGo.addEventListener('click', () => selectPane('settings'));

const TR_DEFAULTS = { baseURL: 'https://api.deepseek.com/v1', model: 'deepseek-chat' };
const trDir = $('#tr-dir');
const trArrival = $('#tr-arrival');
const trReduced = matchMedia('(prefers-reduced-motion: reduce)');
const trText = document.createTextNode('');
let trBusy = false;
let trTo;
let trManual = false;
let trDeliver = false;
let trTurn, trFlight, trScroll;

function stopTrMotion() {
  trDeliver = false;
  trTurn?.cancel();
  trFlight?.cancel();
  cancelAnimationFrame(trScroll);
  trScroll = 0;
}

document.addEventListener('visibilitychange', stopTrMotion);
trReduced.addEventListener('change', stopTrMotion);

function loadTrSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('tr.settings') || '{}');
    trBase.value = saved.baseURL || TR_DEFAULTS.baseURL;
    trModel.value = saved.model || TR_DEFAULTS.model;
  } catch {
    trBase.value = TR_DEFAULTS.baseURL;
    trModel.value = TR_DEFAULTS.model;
  }
}

function persistTr() {
  localStorage.setItem('tr.settings', JSON.stringify({
    baseURL: trBase.value.trim() || TR_DEFAULTS.baseURL,
    model: trModel.value.trim() || TR_DEFAULTS.model,
  }));
}

function saveTrSettings() {
  persistTr();
  if (trKey.value.trim()) {
    send('saveKey', { key: trKey.value.trim() });
    trKey.value = '';
  }
  flash('设置已保存');
}

// 空态按钮不该亮着可点：输入、粘贴、渲染、清空、识别完成都回到这里统一刷新
function syncEmptyBtns() {
  const go = $('#tr-go');
  if (go) go.disabled = trBusy || !trIn.value.trim();
  // 非法 JSON 时「复制」仍要能复制输入框原文，只有输入框也为空才禁用
  const jsCopy = $('#js-copy');
  if (jsCopy) jsCopy.disabled = doc === null && !jsIn.value.trim();
  const jsSort = $('#js-sort');
  if (jsSort) jsSort.disabled = doc === null;
  const ocrCopy = $('#ocr-copy');
  if (ocrCopy) ocrCopy.disabled = !ocrOut.value.trim();
  const pwCopy = $('#pw-copy');
  if (pwCopy) pwCopy.disabled = !pwValue;
}

function setTrBusy(on) {
  trBusy = on;
  trOut.classList.toggle('busy', on);
  syncEmptyBtns();
}

function translate() {
  const text = trIn.value.trim();
  if (!text) return flash('先输入原文', true);
  if (trBusy) return;
  hideTrErr();
  trFlight?.cancel();
  trDeliver = current === 'translate' && !document.hidden;
  trArrival.textContent = trTo === 'en' ? 'A' : '文';
  trText.data = '';
  trOut.replaceChildren(trText);
  $('#tr-copy').hidden = true;
  setTrBusy(true);
  send('translate', {
    text,
    to: trTo,
    baseURL: trBase.value.trim() || TR_DEFAULTS.baseURL,
    model: trModel.value.trim() || TR_DEFAULTS.model,
  });
}

function appendTranslation(piece) {
  if (!trBusy || !piece) return;
  if (!trText.length) $('#tr-copy').hidden = false;
  trText.appendData(piece);
  // 同一帧内的多个片段只触发一次滚动测量。
  if (!trScroll && current === 'translate' && !document.hidden) {
    trScroll = requestAnimationFrame(scrollTranslation);
  }
}

function scrollTranslation() {
  trScroll = 0;
  trOut.scrollTop = trOut.scrollHeight;
}

function finishTranslation() {
  if (!trBusy) return;
  setTrBusy(false);
  if (trScroll) {
    cancelAnimationFrame(trScroll);
    scrollTranslation();
  }
  if (!trDeliver || !trText.data.trim() || trReduced.matches) return;
  trDeliver = false;
  trFlight = trArrival.animate([
    { opacity: 0, transform: 'translateY(-4px)' },
    { opacity: 1, transform: 'translateY(1px)', offset: .45 },
    { opacity: 0, transform: 'translateY(6px)' },
  ], { duration: 200, easing: 'ease-in-out' });
}

// 有汉字就译成英文，否则译成中文
const hasCJK = (t) => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(t);
const detectTo = (t) => (hasCJK(t) ? 'en' : 'zh');

function updateDir(to) {
  if (to === trTo) return;
  const animate = trTo && !trReduced.matches;
  stopTrMotion();
  trTo = to;
  const from = to === 'en' ? '中' : '英';
  const target = to === 'en' ? '英' : '中';
  trDir.firstElementChild.textContent = from;
  trDir.lastElementChild.textContent = target;
  trDir.setAttribute('aria-label', from + '译' + target + '，切换翻译方向');
  if (animate) {
    trTurn = trDir.querySelector('svg').animate(
      [{ transform: 'rotate(-180deg)' }, { transform: 'rotate(0deg)' }],
      { duration: 200, easing: EASE_OUT });
  }
}

trDir.addEventListener('click', () => {
  updateDir(trTo === 'zh' ? 'en' : 'zh');
  trManual = trTo !== detectTo(trIn.value);
});
$('#tr-go').addEventListener('click', translate);
trIn.addEventListener('input', () => {
  trDeliver = false;
  trFlight?.cancel();
  if (!trIn.value.trim()) { trManual = false; hideTrErr(); }
  if (!trManual) updateDir(detectTo(trIn.value));
  syncEmptyBtns();
});

// 输入框随内容长高（上限见 CSS max-height）
function growTr() {
  trIn.style.height = 'auto';
  trIn.style.height = Math.min(trIn.scrollHeight, 150) + 'px';
}
trIn.addEventListener('input', growTr);

// 设置面板锚在齿轮下方，缩放展开、字段错峰
// 菜单栏「设置…」进来：整页设置
window.openSettings = () => selectPane('settings');

$('#tr-eye').addEventListener('click', () => {
  const show = trKey.type === 'password';
  trKey.type = show ? 'text' : 'password';
  $('#tr-eye').classList.toggle('on', show);
});

$('#tr-save').addEventListener('click', saveTrSettings);
// 手输偏离默认时及时亮出「恢复默认」，改回默认后自动收起
for (const el of [trBase, trModel]) el.addEventListener('input', syncResets);

trIn.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    translate();
  }
});

// 不做整块点击复制：拖选文字与复制按钮互不干扰
$('#tr-copy').addEventListener('click', (e) => {
  e.stopPropagation();
  copyText(trText.data, 0, e.currentTarget, '');
});

const jsIn = $('#js-in');
const jsOut = $('#js-out');
const jsErr = $('#js-err');
const jsPane = $('#pane-json');

let doc = null;

// 括号反馈只在解析成功/失败时播放一次：成功合拢根括号并展开子级，
// 失败让根括号错位。只动根节点三处元素，大 JSON 不逐节点建动画。
const jsReduced = matchMedia('(prefers-reduced-motion: reduce)');
const jsMotion = new Set();
let jsRootOpen = null;
let jsRootClose = null;
let jsRootKids = null;

function stopJsonMotion() {
  for (const animation of jsMotion) animation.cancel();
  jsMotion.clear();
}

function playJson(el, frames, options) {
  if (!el) return null;
  const animation = el.animate(frames, options);
  jsMotion.add(animation);
  animation.onfinish = () => jsMotion.delete(animation);
  return animation;
}

document.addEventListener('visibilitychange', stopJsonMotion);
jsReduced.addEventListener('change', stopJsonMotion);

function playJsonOpen() {
  if (jsReduced.matches || current !== 'json' || document.hidden) return;
  stopJsonMotion();
  if (jsRootOpen && jsRootClose) {
    playJson(jsRootOpen, [{ transform: 'translateX(-8px)' }, { transform: 'none' }], { duration: 280, easing: EASE_OUT });
    playJson(jsRootClose, [{ transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 280, easing: EASE_OUT });
    if (jsRootKids) {
      playJson(jsRootKids, [{ opacity: .5, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
        { duration: 200, delay: 80, easing: EASE_OUT, fill: 'backwards' });
    }
  } else if (jsRootOpen) {
    // 空容器 {} / [] 只有一个合并括号跨度，横向收拢代替左右合拢
    playJson(jsRootOpen, [{ transform: 'scaleX(.72)' }, { transform: 'none' }], { duration: 240, easing: EASE_OUT });
  } else {
    playJson(jsOut, [{ opacity: .55 }, { opacity: 1 }], { duration: 200, easing: EASE_OUT });
  }
}

function playJsonError() {
  if (jsReduced.matches || current !== 'json' || document.hidden) return;
  stopJsonMotion();
  const frames = (x) => [
    { transform: 'translateX(0px)' },
    { transform: `translateX(${x}px)`, offset: .4 },
    { transform: 'translateX(0px)' },
  ];
  if (jsRootOpen && jsRootClose && jsRootOpen.isConnected) {
    playJson(jsRootOpen, frames(3), { duration: 160, easing: 'ease-out' });
    playJson(jsRootClose, frames(-3), { duration: 160, easing: 'ease-out' });
  } else if (jsRootOpen && jsRootOpen.isConnected) {
    playJson(jsRootOpen, frames(3), { duration: 160, easing: 'ease-out' });
  } else if (!jsIn.hidden) {
    playJson(jsIn, frames(3), { duration: 160, easing: 'ease-out' });
  }
}

const span = (cls, text) => {
  const el = document.createElement('span');
  el.className = cls;
  el.textContent = text;
  return el;
};

function leafSpan(v) {
  if (v === null) return span('jz', 'null');
  if (typeof v === 'string') return span('js', JSON.stringify(v));
  if (typeof v === 'number') return span('jn2', String(v));
  if (typeof v === 'boolean') return span('jb', String(v));
  return span('jz', String(v));
}

// 浏览器原文（"Unexpected token x in JSON at position 5" 之类）读者看不懂：
// 抽出位置说人话，原始信息整条留在 title 里备查
function jsonErrText(raw) {
  const pos = raw.match(/at position (\d+)/);
  if (pos) return `JSON 有语法错误：第 ${Number(pos[1]) + 1} 个字符处`;
  const line = raw.match(/at line (\d+) column (\d+)/);
  if (line) return `JSON 有语法错误：第 ${line[1]} 行第 ${line[2]} 列`;
  return 'JSON 有语法错误';
}

function setErr(msg) {
  jsErr.textContent = msg ? jsonErrText(msg) : '';
  jsErr.title = msg || '';
  jsErr.classList.toggle('warn', !!msg);
  syncEmptyBtns();
}

function render() {
  stopJsonMotion();
  jsRootOpen = null;
  jsRootClose = null;
  jsRootKids = null;
  jsOut.innerHTML = '';
  jsPane.classList.toggle('is-empty', doc === null && !jsIn.value.trim());
  syncEmptyBtns();
  if (doc === null) {
    jsIn.hidden = false;
    jsOut.hidden = true;
    return;
  }
  jsIn.hidden = true;
  jsOut.hidden = false;
  jsOut.append(renderNode(doc, null, (nv) => { doc = nv; }, null, true));
}

function setDoc(v) {
  doc = v;
  setErr('');
  render();
  playJsonOpen();
}

// 行内编辑：回车或失焦提交，Esc 取消。onCommit 返回 false 表示拒绝，输入框留在原地标红。
function inlineEdit(el, initial, onCommit) {
  const input = document.createElement('input');
  input.className = 'jed';
  input.value = initial;
  input.spellcheck = false;
  input.style.width = Math.max(initial.length + 2, 6) + 'ch';
  el.replaceWith(input);
  input.focus();
  input.select();

  let finished = false;
  const commit = (submit) => {
    if (finished) return;
    if (!submit) { finished = true; render(); return; }
    if (onCommit(input.value)) { finished = true; render(); return; }
    input.classList.add('bad');
    input.focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
  });
  input.addEventListener('blur', () => commit(true));
}

function editLeaf(el, value, write) {
  // 字符串直接编辑正文，其他类型编辑 JSON 字面量；解析不了就当字符串
  const initial = typeof value === 'string' ? value : JSON.stringify(value);
  inlineEdit(el, initial, (text) => {
    let next;
    try { next = JSON.parse(text); }
    catch { next = text; }
    write(next);
    flash('已修改');
    return true;
  });
}

function editKey(el, key, rename) {
  inlineEdit(el, key, (text) => {
    const next = text.trim();
    if (!next) { flash('键名不能为空', true); return false; }
    if (!rename(next)) { flash('键名重复', true); return false; }
    flash('已重命名');
    return true;
  });
}

function renderNode(v, key, write, rename, root = false) {
  const box = document.createElement('div');
  box.className = 'jv';
  const line = document.createElement('div');
  line.className = 'jl';
  const isObj = v !== null && typeof v === 'object';

  const keySpan = () => {
    const el = span('jk', key);
    el.title = '双击改键名';
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if (rename) editKey(el, key, rename);
    });
    return el;
  };

  if (isObj) {
    const isArr = Array.isArray(v);
    const entries = isArr ? v.map((x, i) => [i, x]) : Object.entries(v);
    const open = isArr ? '[' : '{';
    const close = isArr ? ']' : '}';

    const caret = document.createElement('button');
    caret.className = 'jcaret';
    caret.type = 'button';
    caret.textContent = '\u25be';
    caret.setAttribute('aria-label', '折叠 / 展开');
    caret.hidden = entries.length === 0;
    line.append(caret);
    const keyEl = key !== null ? keySpan() : null;
    if (keyEl) line.append(keyEl, span('jp', ': '));
    const openSpan = span('jp', entries.length === 0 ? open + close : open);
    if (root) { openSpan.classList.add('jroot-open'); jsRootOpen = openSpan; }
    line.append(openSpan);
    box.append(line);
    if (entries.length === 0) return box;

    const kids = document.createElement('div');
    kids.className = 'jkids';
    if (root) { kids.classList.add('jroot-kids'); jsRootKids = kids; }
    entries.forEach(([k, x]) => {
      const childWrite = (nv) => { v[k] = nv; };
      let childRename = null;
      if (!isArr) {
        childRename = (nk) => {
          if (nk !== k && Object.prototype.hasOwnProperty.call(v, nk)) return false;
          const next = {};
          Object.keys(v).forEach((kk) => { next[kk === k ? nk : kk] = v[kk]; });
          Object.keys(v).forEach((kk) => delete v[kk]);
          Object.assign(v, next);
          return true;
        };
      }
      kids.append(renderNode(x, isArr ? null : k, childWrite, childRename));
    });
    box.append(kids);

    const tail = document.createElement('div');
    tail.className = 'jl jclose';
    const closeSpan = span('jp', close);
    if (root) { closeSpan.classList.add('jroot-close'); jsRootClose = closeSpan; }
    tail.append(closeSpan);
    box.append(tail);

    // 折叠：高度过渡 + 箭头弹簧旋转；整行都能点
    let clickTimer = 0;
    let lastClickAt = 0;
    let lastToggleAt = 0;
    let collapsedBefore = false;   // 上一次折叠前的状态，撤销时要还原
    let kidsAnim = null;
    const toggle = () => {
      clearTimeout(clickTimer);
      stopJsonMotion();
      if (kidsAnim) { kidsAnim.cancel(); kidsAnim = null; }
      collapsedBefore = box.classList.contains('collapsed');
      lastToggleAt = performance.now();
      if (REDUCED) { box.classList.toggle('collapsed'); return; }
      const expand = collapsedBefore;
      if (expand) box.classList.remove('collapsed');
      const h = kids.scrollHeight;
      const anim = kids.animate(
        expand ? [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }]
          : [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
        { duration: expand ? 200 : 180, easing: expand ? EASE_OUT : 'cubic-bezier(.4,0,1,1)' });
      kidsAnim = anim;
      // 折叠要等动画放完才落 class；被 cancel（撤销双击）时不能再补 collapsed
      const settle = () => {
        if (kidsAnim !== anim) return;
        kidsAnim = null;
        kids.style.height = '';
        if (!expand) box.classList.add('collapsed');
      };
      anim.finished.then(settle, settle);
    };
    // 撤掉刚发生的那次折叠：双击窗口内才撤销，动画就地取消，不等它放完
    const undoToggle = () => {
      clearTimeout(clickTimer);
      if (!lastToggleAt || performance.now() - lastToggleAt > 600) return;
      lastToggleAt = 0;
      if (kidsAnim) { kidsAnim.cancel(); kidsAnim = null; }
      box.classList.toggle('collapsed', collapsedBefore);
      kids.style.height = '';
    };
    caret.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail > 1) return;
      toggle();
    });
    // 单击等一个双击窗口再折：{ [ : 上的双击是改键名。系统双击阈值比 180ms 大，
    // 所以第二击即使离第一击 600ms 内、折叠已经发生，也要撤回来
    line.addEventListener('click', (e) => {
      if (e.target.closest('.jk, .jed')) return;   // 键名区 / 编辑框
      const now = performance.now();
      const isDouble = e.detail > 1 || now - lastClickAt < 600;
      lastClickAt = now;
      clearTimeout(clickTimer);
      if (e.target.closest('.jp')) {
        if (!isDouble) { clickTimer = setTimeout(toggle, 180); return; }
        undoToggle();
        if (keyEl && rename) editKey(keyEl, key, rename);
        return;
      }
      if (isDouble) toggle();                      // 行内空白：双击照旧折一次
      else clickTimer = setTimeout(toggle, 180);
    });
  } else {
    if (key !== null) line.append(keySpan(), span('jp', ': '));
    const leaf = leafSpan(v);
    leaf.title = '双击修改';
    leaf.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      editLeaf(leaf, v, write);
    });
    line.append(leaf);
    box.append(line);
  }
  return box;
}

// 空状态：文本框只作为粘贴入口；有内容后全靠树本身编辑
function commitEntry() {
  const raw = jsIn.value.trim();
  if (!raw) return;
  try {
    setDoc(JSON.parse(raw));
    jsIn.value = '';
  } catch (e) {
    setErr(e.message);
    playJsonError();
  }
}

jsIn.addEventListener('input', () => {
  stopJsonMotion();
  jsPane.classList.toggle('is-empty', doc === null && !jsIn.value.trim());
  syncEmptyBtns();
});
jsIn.addEventListener('paste', () => setTimeout(commitEntry, 0));
jsIn.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); commitEntry(); }
});

// 整段粘贴覆盖整棵树
jsPane.addEventListener('paste', (e) => {
  if (e.target === jsIn || e.target.closest('.jed')) return;
  const text = e.clipboardData ? e.clipboardData.getData('text').trim() : '';
  if (!text) return;
  e.preventDefault();
  try { setDoc(JSON.parse(text)); flash('已替换'); }
  catch { flash('剪贴板不是合法 JSON', true); playJsonError(); }
});

const sortKeys = (v) => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const out = {};
    Object.keys(v).sort().forEach((k) => (out[k] = sortKeys(v[k])));
    return out;
  }
  return v;
};

$('#js-sort').addEventListener('click', () => {
  if (doc === null) return;
  doc = sortKeys(doc);
  render();
  flash('已按键排序');
});

$('#js-copy').addEventListener('click', (e) => {
  const text = doc === null ? jsIn.value : JSON.stringify(doc, null, 2);
  if (text.trim()) copyText(text, 0, e.currentTarget);
});

$('#js-clear').addEventListener('click', () => {
  doc = null;
  jsIn.value = '';
  setErr('');
  render();
  jsIn.focus();
});

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
};
const AMBIGUOUS = /[Il1O0o]/g;

function rnd(n) {
  const limit = Math.floor(4294967296 / n) * n;
  const buf = new Uint32Array(1);
  let v;
  do { window.crypto.getRandomValues(buf); v = buf[0]; } while (v >= limit);
  return v % n;
}

function pwOptions() {
  return {
    length: +$('#pw-len').value,
    lower: $('#pw-lower').checked,
    upper: $('#pw-upper').checked,
    digits: $('#pw-digits').checked,
    symbols: $('#pw-symbols').checked,
    noAmbiguous: $('#pw-noamb').checked,
  };
}

function makePassword(o) {
  const pool = [];
  const must = [];
  ['lower', 'upper', 'digits', 'symbols'].forEach((k) => {
    if (!o[k]) return;
    let set = SETS[k];
    if (o.noAmbiguous) set = set.replace(AMBIGUOUS, '');
    if (!set) return;
    pool.push(set);
    must.push(set[rnd(set.length)]);
  });
  const flat = pool.join('');
  if (!flat) return '';
  const target = Math.max(o.length, must.length);
  const chars = must.slice();
  while (chars.length < target) {
    chars.push(flat[rnd(flat.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const pwOut = $('#pw-out');
let pwValue = ''; // 最新完整密码：复制只读这个，不等逐位解码
let scrambleSeq = 0; // 只有最新一轮解码能写 DOM

/* 逐字显现：每帧只写最终密码的真实前缀，显现字数单调增加；
   新一轮开始后旧循环立即退出，避免多个 rAF 并发写同一个元素 */
/* 写密码文本：textContent 写字，必要时在末尾拼一个光标节点（不用 innerHTML，密码内容不进 HTML 解析） */
function setPwText(el, text, withCursor) {
  el.textContent = text;
  if (withCursor) {
    const cur = document.createElement('span');
    cur.className = 'pw-cursor';
    cur.setAttribute('aria-hidden', 'true');
    el.appendChild(cur);
  }
}
function scrambleText(el, target, dur = 380) {
  if (REDUCED) { el.textContent = target; return; }
  const seq = ++scrambleSeq;
  // 先按最终文本占住高度，否则内容驱动的卡片会随字数增长忽高忽低；
  // 量完立刻清空，第一帧之前 DOM 就是合法的空前缀，不会闪一下旧密码
  setPwText(el, target, true);
  el.style.minHeight = el.offsetHeight + 'px';
  setPwText(el, '', true);
  const t0 = performance.now();
  const n = target.length;
  let count = 0;
  (function frame(now) {
    if (seq !== scrambleSeq) return;
    const p = Math.min(1, (now - t0) / dur);
    const next = p >= 1 ? n : Math.round(n * p);
    if (next > count) { count = next; setPwText(el, target.slice(0, count), true); }
    if (p >= 1) {
      el.style.minHeight = '';
      setPwText(el, target, true);
      setTimeout(() => { if (seq === scrambleSeq) el.textContent = target; }, 1200);
      return;
    }
    requestAnimationFrame(frame);
  })(t0);
}

// 新密码自动进剪贴板；拖滑块 / 连点选项会连发多次生成，去抖后只写最后一版
let pwCopyTimer = null;
function autoCopyPassword() {
  clearTimeout(pwCopyTimer);
  pwCopyTimer = setTimeout(() => {
    if (!pwValue) return; // 一个字符集都没勾时不复制空串
    copySilent(pwValue);
    flash('密码已复制');
  }, 200);
}

// 只负责算密码和动画；要自动复制的地方自己跟在后面调 autoCopyPassword()
function regenPassword(animate = true, short = false) {
  const o = pwOptions();
  $('#pw-lenv').textContent = o.length;
  const pw = makePassword(o);
  pwValue = pw;
  // 字符集一个都不勾时生成空串：别留一张空卡片还亮着「复制」
  const pwEmpty = $('#pw-empty');
  if (pwEmpty) pwEmpty.hidden = !!pw;
  syncEmptyBtns();
  if (animate) {
    // 完整版时长跟着长度走：6 位 800ms、20 位 800ms、64 位 1400ms，不一闪而过
    const dur = Math.min(1400, Math.max(800, pw.length * 40));
    scrambleText(pwOut, pw, short ? 160 : dur);
    requestGuy(short, short ? 160 : dur);
  } else {
    scrambleSeq++; // 丢弃可能还在跑的解码循环
    pwOut.style.minHeight = '';
    pwOut.textContent = pw;
  }
  if (animate && !REDUCED) {
    pwOut.animate([{ borderColor: cssVar('--accent-line') }, { borderColor: cssVar('--fg') }], { duration: 520, easing: 'ease-out' });
  }
}

// ── 密码页打字员 ──
// 密码先生成，人物动画只是表现层。手落点、键帽下压、身体前倾共用一条时间轴：
// 一次敲击是一个事件，不是几个各自循环的动画，所以手和键帽不会错拍。
const pwGuy = $('#pw-guy');
let guyAnims = [];
let guyAt = -Infinity; // 首次点击不算连点
let guyPlaying = false; // 当前是否有一轮在播
let guyTimer = 0; // 本轮结束定时器
let pendingGuy = null; // 播放中排队的下一轮（只留最新一轮）

function requestGuy(short, dur) {
  pendingGuy = { short, dur };
  if (guyPlaying) return; // 不中途打断：等本轮播完再播
  startGuy();
}
function startGuy() {
  if (!pendingGuy) { guyPlaying = false; return; }
  const { short, dur } = pendingGuy;
  pendingGuy = null;
  guyPlaying = true;
  playGuy(short, dur);
  clearTimeout(guyTimer);
  guyTimer = setTimeout(() => {
    guyAnims = [];
    guyPlaying = false;
    if (pendingGuy) startGuy();
  }, dur + 30);
}

// 把 { t, tr, o, fl, e } 列表折算成关键帧；offset 单调递增，挤在一起的关键帧自动丢掉
function guyFrames(dur, list) {
  const out = [];
  for (const k of list) {
    const offset = Math.min(1, Math.max(0, k.t / dur));
    if (out.length && offset <= out[out.length - 1].offset) continue;
    const f = { offset, easing: k.e || 'linear' };
    if (k.tr !== undefined) f.transform = k.tr;
    if (k.o !== undefined) f.opacity = k.o;
    if (k.fl !== undefined) f.filter = k.fl;
    out.push(f);
  }
  return out;
}

function playGuy(short = false, dur = 500) {
  guyAnims.forEach((a) => a.cancel());
  guyAnims = [];
  if (!pwGuy || REDUCED) return;
  const now = performance.now();
  const rapid = now - guyAt < 700; // 短时间连点：多两滴汗，不加时长
  guyAt = now;
  const one = (sel) => pwGuy.querySelector(sel);
  const KEY_O = .7; // 与 CSS 里 .guy-keys rect 的底色一致，动画从这档推到 1
  const run = (el, list) => {
    if (el) guyAnims.push(el.animate(guyFrames(dur, list), { duration: dur, easing: 'linear' }));
  };

  const intro = short ? 25 : 70;
  const tail = short ? 40 : 110;
  const span = Math.max(30, dur - intro - tail);
  const count = short ? 2 : Math.max(3, Math.round(span / 85));
  const gap = span / count;

  // 9 个键位每轮洗牌，按序抽着敲：左右手按键位所在半区走（中线键按敲击序左右交替）
  const keyEls = [...pwGuy.querySelectorAll('.guy-keys rect')];
  const keyCX = keyEls.map((el) => +el.getAttribute('x') + (+el.getAttribute('width')) / 2);
  const order = keyEls.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const taps = [];
  for (let i = 0; i < count; i++) {
    const ki = order[i % order.length];
    const side = keyCX[ki] < 16 ? 0 : keyCX[ki] > 16 ? 1 : i % 2;
    taps.push({ t: intro + i * gap + (i ? (Math.random() - .5) * gap * .3 : 0), side, key: ki });
  }
  const bySide = (side) => taps.filter((tp) => tp.side === side);

  // 手臂：只有圆括号一种形；每只手只在自己的敲击点上向键面压一下再落回
  const armTrack = (side) => {
    const list = [{ t: 0, tr: 'none' }];
    bySide(side).forEach((tp) => {
      list.push({ t: tp.t - 22, tr: 'none', e: 'ease-out' });
      list.push({ t: tp.t, tr: 'translateY(-1.8px)', e: 'ease-in-out' });
      list.push({ t: tp.t + 28, tr: 'none' });
    });
    list.push({ t: dur, tr: 'none' });
    return list;
  };
  run(one('.guy-arm-l'), armTrack(0));
  run(one('.guy-arm-r'), armTrack(1));

  // 键帽：落到自己的键才下沉 0.45 单位，其余键不动
  keyEls.forEach((el, ki) => {
    const list = [{ t: 0, tr: 'none', o: KEY_O }];
    taps.filter((tp) => tp.key === ki).forEach((tp) => {
      list.push({ t: tp.t - 4, tr: 'none', o: KEY_O, e: 'ease-in' });
      list.push({ t: tp.t + 2, tr: 'translateY(.7px)', o: 1, e: 'linear' });
      list.push({ t: tp.t + 24, tr: 'none', o: .85, e: 'ease-out' });
      list.push({ t: tp.t + 60, tr: 'none', o: KEY_O });
    });
    list.push({ t: dur, tr: 'none', o: KEY_O });
    run(el, list);
  });

  // 头逐下点头（晚一拍、左右交替微倾），敲完挺回来
  const headList = [{ t: 0, tr: 'none', e: 'ease-in-out' }];
  taps.forEach((tp) => {
    headList.push({ t: tp.t + 9, tr: 'translateY(1.1px) ' + (tp.side ? 'rotate(.7deg)' : 'rotate(-.8deg)'), e: 'ease-out' });
    headList.push({ t: tp.t + 30, tr: 'none' });
  });
  headList.push({ t: dur, tr: 'none' });
  run(one('.guy-head'), headList);

  // 连点才出汗：两滴先后落下
  if (rapid) {
    run(one('.guy-sweat'), [
      { t: 0, tr: 'translateY(-2px)', o: 0 },
      { t: Math.round(dur * .22), tr: 'none', o: .9, e: 'ease-out' },
      { t: Math.round(dur * .78), tr: 'translateY(4px)', o: 0, e: 'ease-in' },
    ]);
  }
}

// 滑块轨道填充到当前值
const pwLen = $('#pw-len');
const pwDef = $('#pw-def');
const PW_LEN_KEY = 'pw.len';
const DEFAULT_PW_LEN = 20;

function fillRange(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty('--p', p + '%');
}

// 设置页的默认长度：立即生效并记住，不走「保存」
function applyDefaultLen(n) {
  const v = Math.min(+pwLen.max, Math.max(+pwLen.min, +n || DEFAULT_PW_LEN));
  pwLen.value = v;
  pwDef.value = v;
  $('#pw-defv').textContent = v;
  fillRange(pwLen);
  fillRange(pwDef);
}

pwDef.addEventListener('input', () => {
  applyDefaultLen(pwDef.value);
  localStorage.setItem(PW_LEN_KEY, pwLen.value);
  regenPassword(false);
  syncResets();
});

pwLen.addEventListener('input', () => {
  fillRange(pwLen);
  regenPassword(true, true);
  autoCopyPassword();
  if (!REDUCED) {
    $('#pw-lenv').animate([{ transform: 'translateY(-4px)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: EASE_OUT });
  }
});

['#pw-lower', '#pw-upper', '#pw-digits', '#pw-symbols', '#pw-noamb']
  .forEach((sel) => $(sel).addEventListener('input', () => { regenPassword(true, true); autoCopyPassword(); }));

$('#pw-gen').addEventListener('click', () => { regenPassword(); autoCopyPassword(); });
$('#pw-copy').addEventListener('click', (e) => copyText(pwValue, 30, e.currentTarget, '30s 后清空'));

const FN = {
  sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  ln: Math.log, log: (x) => Math.log10(x), round: Math.round,
  floor: Math.floor, ceil: Math.ceil,
};

function calc(raw) {
  const s = String(raw).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  if (!s) return null;
  let i = 0;
  const eat = (c) => { if (s[i] === c) { i++; return true; } return false; };

  function expr() {
    let v = term();
    for (;;) {
      if (eat('+')) v += term();
      else if (eat('-')) v -= term();
      else break;
    }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (eat('*')) v *= unary();
      else if (eat('/')) v /= unary();
      else if (eat('%')) v %= unary();
      else break;
    }
    return v;
  }
  function unary() {
    if (eat('-')) return -unary();
    if (eat('+')) return unary();
    return power();
  }
  function power() {
    const base = atom();
    if (eat('^')) return Math.pow(base, unary());
    return base;
  }
  function atom() {
    if (eat('(')) {
      const v = expr();
      if (!eat(')')) throw new Error('缺少右括号');
      return v;
    }
    const rest = s.slice(i);
    const fn = /^(sqrt|abs|sin|cos|tan|ln|log|round|floor|ceil)/.exec(rest);
    if (fn) {
      i += fn[0].length;
      if (!eat('(')) throw new Error(fn[0] + ' 后面要跟括号');
      const v = expr();
      if (!eat(')')) throw new Error('缺少右括号');
      return FN[fn[0]](v);
    }
    if (rest.startsWith('pi')) { i += 2; return Math.PI; }
    if (rest.startsWith('e') && !/[a-z]/i.test(rest[1] || '')) { i += 1; return Math.E; }
    const num = /^(\d+(\.\d*)?|\.\d+)/.exec(rest);
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    throw new Error('看不懂：' + (rest.slice(0, 8) || '（末尾）'));
  }

  const v = expr();
  if (i !== s.length) throw new Error('多余的字符：' + s.slice(i, i + 8));
  if (!isFinite(v)) throw new Error('结果不是有限数');
  return v;
}

function fmtNumber(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const rounded = Math.round(n * 1e10) / 1e10;
  return String(rounded);
}

const calcIn = $('#calc-in');
const calcOut = $('#calc-out');
const calcEq = $('#calc-eq');
const calcEqLines = [...calcEq.querySelectorAll('i')];
const calcVal = $('#calc-val');
const calcHist = $('#calc-hist');
const calcClear = $('#calc-clear');
const history = [];

let lastResult = null;

// 回车收尾链：等号两道横线依次画出（130ms）→ 结果弹起 → 新历史行展开。
// 全部登记在 calcMotion，输入/切页/隐藏即取消，不叠加。
const calcReduced = matchMedia('(prefers-reduced-motion: reduce)');
const calcMotion = new Set();

function trackCalc(animation) {
  calcMotion.add(animation);
  animation.onfinish = () => calcMotion.delete(animation);
  return animation;
}

function stopCalcMotion() {
  for (const animation of calcMotion) animation.cancel();
  calcMotion.clear();
}

function playCalc(el, frames, options) {
  return trackCalc(el.animate(frames, options));
}

document.addEventListener('visibilitychange', stopCalcMotion);
calcReduced.addEventListener('change', stopCalcMotion);

function playCalcEq() {
  if (calcReduced.matches || current !== 'calc' || document.hidden) return;
  calcEqLines.forEach((line, idx) => {
    playCalc(line, [{ transform: 'scaleX(0)', opacity: .3 }, { transform: 'scaleX(1)', opacity: 1 }],
      { duration: 70, delay: idx * 60, easing: EASE_OUT, fill: 'backwards' });
  });
}

function showResult(text, cls) {
  calcOut.className = cls;
  calcVal.textContent = text;
}

function updateCalc() {
  stopCalcMotion();
  const raw = calcIn.value;
  if (!raw.trim()) {
    lastResult = '';
    showResult('输入算式，回车复制结果', 'calc-out idle');
    return;
  }
  try {
    const v = calc(raw);
    const shown = fmtNumber(v);
    if (shown === lastResult) return;
    lastResult = shown;
    showResult(shown, 'calc-out' + (shown.length > 12 ? ' long' : ''));
    if (!calcReduced.matches) {
      playCalc(calcOut,
        [{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
        { duration: 220, easing: EASE_OUT },
      );
    }
  } catch (e) {
    lastResult = null;
    showResult(e.message, 'calc-out error');
  }
}

calcOut.addEventListener('click', () => {
  // 提示态与错误态的文本都不是结果，点了也不能复制
  if (calcOut.classList.contains('idle') || calcOut.classList.contains('error')) return;
  stopCalcMotion();
  copyText(calcOut.textContent);
});

function commitCalc() {
  try {
    const v = calc(calcIn.value);
    if (v === null) return;
    const shown = fmtNumber(v);
    const expr = calcIn.value.trim();
    copyText(shown);
    stopCalcMotion();
    // 连续回车算同一条：只复制与重播等号，不重复记历史
    if (!(history[0] && history[0].expr === expr && history[0].val === shown)) {
      history.unshift({ expr, val: shown });
      if (history.length > 30) history.pop();
      renderHistory(true);
    }
    playCalcEq();
    if (!calcReduced.matches) {
      playCalc(calcOut, [{ transform: 'scale(1.07)' }, { transform: 'scale(1)' }],
        { duration: 300, delay: 110, easing: EASE_SPRING });
    }
  } catch {
    stopCalcMotion(); /* 出错时回车不做事，也不补播等号 */
  }
}

function renderHistory(animate = false) {
  calcHist.innerHTML = '';
  calcClear.hidden = !history.length;
  const rows = [];
  history.forEach((h) => {
    const row = document.createElement('div');
    row.className = 'row';
    const a = document.createElement('span');
    a.className = 'expr';
    a.textContent = h.expr;
    const b = document.createElement('span');
    b.className = 'val';
    b.textContent = h.val;
    a.title = '点击把这条算式填回输入框';
    b.title = '点击复制结果';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      stopCalcMotion();
      copySilent(h.val);
      // 行内自己给反馈：轻弹一下，不弹 toast；先停掉等号收尾链，不与之并发
      if (!calcReduced.matches) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 220, easing: EASE_SPRING });
    });
    row.append(a, b);
    row.addEventListener('click', () => {
      calcIn.value = h.expr;
      updateCalc();
      calcIn.focus();
    });
    calcHist.append(row);
    rows.push(row);
  });
  // 新行从顶部撑开；等号画完后才落位（延迟 170ms，接在结果弹起之后）
  if (animate && rows[0] && !calcReduced.matches) {
    const row = rows[0];
    const h = row.scrollHeight;
    row.style.overflow = 'hidden';
    trackCalc(row.animate([{ height: '0px', opacity: 0, transform: 'translateY(-10px)' }, { height: h + 'px', opacity: 1, transform: 'none' }],
      { duration: 260, delay: 170, easing: EASE_OUT, fill: 'backwards' }))
      .finished.then(() => { row.style.height = ''; row.style.overflow = ''; }, () => { row.style.height = ''; row.style.overflow = ''; });
  }
}

calcClear.addEventListener('click', () => {
  stopCalcMotion();
  history.length = 0;
  renderHistory();
  flash('已清除历史');
  calcIn.focus();
});

calcIn.addEventListener('input', updateCalc);
calcIn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); commitCalc(); }
});

const ocrOut = $('#ocr-out');
const ocrPane = $('#pane-ocr');
const ocrImg = $('#ocr-img');
const ocrStage = $('#ocr-img-wrap');
const ocrScan = $('#ocr-scan');
const ocrMotion = matchMedia('(prefers-reduced-motion: reduce)');
// 原生只回传文字，不带任务 ID。并发请求共用一个扫描层。
let ocrPending = 0;
let ocrOpen = true;
let ocrSweep, ocrFade, ocrReveal;
let ocrT0 = 0;
let zScale = 1, zTx = 0, zTy = 0, zFit = 1;

// 有图或已有识别结果时收起投放区
function syncOcrEmpty() {
  ocrPane.classList.toggle('is-empty', ocrImg.hidden && !ocrOut.value.trim());
  syncEmptyBtns();
}

function ocrVisible() {
  return current === 'ocr' && ocrOpen && !document.hidden;
}

function syncOcrScan() {
  if (ocrFade) {
    ocrFade.onfinish = null;
    ocrFade.cancel();
  }
  ocrSweep?.cancel();
  ocrReveal?.cancel();
  ocrScan.hidden = !ocrPending || !ocrVisible() || ocrImg.hidden || !ocrImg.complete || !ocrImg.naturalWidth;
  if (ocrScan.hidden || ocrMotion.matches) return;
  ocrSweep = ocrScan.firstElementChild.animate(
    [{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }],
    { duration: 800, iterations: Infinity });
}

function finishOcr(text) {
  if (ocrPending) ocrPending--;
  ocrOut.value = text;
  syncOcrEmpty();
  if (text) copyText(text);
  if (ocrPending) return;
  const secs = ocrT0 ? ` · ${((performance.now() - ocrT0) / 1000).toFixed(2)}s` : '';
  $('#ocr-hint').textContent = (text ? `识别到 ${text.length} 字` : '没识别到文字') + secs;
  if (!ocrVisible()) return;
  if (!ocrScan.hidden) {
    ocrSweep?.pause();
    ocrFade = ocrScan.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: 'forwards' });
    ocrFade.onfinish = () => {
      ocrScan.hidden = true;
      ocrSweep?.cancel();
      ocrFade.cancel();
    };
  }
  if (text) ocrReveal = ocrOut.animate([{ opacity: .78 }, { opacity: 1 }], { duration: 160, easing: EASE_OUT });
}

document.addEventListener('visibilitychange', syncOcrScan);
ocrMotion.addEventListener('change', syncOcrScan);
ocrImg.onload = () => { ocrFit(); syncOcrScan(); };
ocrImg.onerror = syncOcrScan;

// ── 左图：整图铺满作为最小缩放，滚轮以光标为锚放大，拖动平移 ──
function zApply() {
  ocrImg.style.transform = `translate(${zTx}px, ${zTy}px) scale(${zScale})`;
  // 只扫图片与视口的交集，缩放不改变线宽，平移不重启动画。
  const right = zTx + ocrImg.naturalWidth * zScale;
  const bottom = zTy + ocrImg.naturalHeight * zScale;
  ocrScan.style.inset = `${Math.max(0, zTy)}px max(0px, 100% - ${right}px) max(0px, 100% - ${bottom}px) ${Math.max(0, zTx)}px`;
}

function ocrFit() {
  const w = ocrStage.clientWidth, h = ocrStage.clientHeight;
  const nw = ocrImg.naturalWidth, nh = ocrImg.naturalHeight;
  if (!w || !h || !nw || !nh) return;
  zFit = Math.min(w / nw, h / nh);
  zScale = zFit;
  zTx = (w - nw * zFit) / 2;
  zTy = (h - nh * zFit) / 2;
  zApply();
}

// 页隐藏时量不到尺寸，切回来要重新铺一次
function ocrRefit() {
  if (!ocrImg.hidden && ocrImg.naturalWidth) ocrFit();
}

// ── 换行：默认不换行（长行横向滚动），点按钮才软折行 ──
const ocrWrapBtn = $('#ocr-wrap');
function setOcrWrap(on) {
  ocrOut.wrap = on ? 'soft' : 'off';
  ocrPane.classList.toggle('wrap', on);
  ocrWrapBtn.classList.toggle('on', on);
  ocrWrapBtn.setAttribute('aria-pressed', String(on));
}
ocrWrapBtn.addEventListener('click', () => setOcrWrap(!ocrPane.classList.contains('wrap')));
setOcrWrap(false);

function ocrFromFile(file) {
  if (!file || !file.type.startsWith('image/')) return flash('这不是图片', true);
  const reader = new FileReader();
  reader.onload = () => {
    const url = String(reader.result || '');
    const b64 = url.slice(url.indexOf(',') + 1);
    if (!b64) return;
    ocrImg.src = url;
    ocrImg.hidden = false;
    $('#ocr-ph').hidden = true;
    syncOcrEmpty();
    $('#ocr-hint').textContent = '识别中…';
    ocrT0 = performance.now();
    if (send('ocr', { image: b64 })) ocrPending++;
    else $('#ocr-hint').textContent = '识别不可用';
    ocrRefit();
    syncOcrScan();
  };
  reader.readAsDataURL(file);
}

// 面板任何位置粘图片都送去识别；粘文字仍然交给原生输入
document.addEventListener('paste', (e) => {
  const items = e.clipboardData ? [...e.clipboardData.items] : [];
  const item = items.find((i) => i.type.startsWith('image/'));
  if (!item) return;
  e.preventDefault();
  if (current !== 'ocr') selectPane('ocr');
  ocrFromFile(item.getAsFile());
});

ocrPane.addEventListener('dragover', (e) => {
  e.preventDefault();
  ocrPane.classList.add('drop');
});
ocrPane.addEventListener('dragleave', () => ocrPane.classList.remove('drop'));
ocrPane.addEventListener('drop', (e) => {
  e.preventDefault();
  ocrPane.classList.remove('drop');
  const files = e.dataTransfer ? e.dataTransfer.files : null;
  if (files && files[0]) ocrFromFile(files[0]);
});

ocrOut.addEventListener('input', syncOcrEmpty);
$('#ocr-copy').addEventListener('click', (e) => {
  if (ocrOut.value.trim()) copyText(ocrOut.value, 0, e.currentTarget);
});
ocrOut.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    if (ocrOut.value.trim()) copyText(ocrOut.value);
  }
});

ocrStage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = ocrStage.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const next = Math.min(zFit * 8, Math.max(zFit, zScale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  zTx = mx - (mx - zTx) * (next / zScale);
  zTy = my - (my - zTy) * (next / zScale);
  zScale = next;
  zApply();
}, { passive: false });

let zDrag = null;
ocrStage.addEventListener('pointerdown', (e) => {
  zDrag = { x: e.clientX, y: e.clientY, tx: zTx, ty: zTy };
  ocrStage.setPointerCapture(e.pointerId);
  ocrStage.classList.add('drag');
});
ocrStage.addEventListener('pointermove', (e) => {
  if (!zDrag) return;
  zTx = zDrag.tx + e.clientX - zDrag.x;
  zTy = zDrag.ty + e.clientY - zDrag.y;
  zApply();
});
for (const t of ['pointerup', 'pointercancel']) {
  ocrStage.addEventListener(t, () => { zDrag = null; ocrStage.classList.remove('drag'); });
}
ocrStage.addEventListener('dblclick', ocrFit);

// ── 对比：行级 LCS（先裁掉相同的头尾），左删右增配对成行 ──
const dfA = $('#df-a');
const dfB = $('#df-b');
const dfColA = $('#df-col-a');
const dfColB = $('#df-col-b');
const DF_MAX = 2000;   // 窗口最小高度 400px，两千行已经读不完
let dfOps = [];

const dfLines = (t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n'));

function diffOps(a, b) {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;

  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const n = A.length, m = B.length, w = m + 1;
  // dp[i][j] = A[i..] 与 B[j..] 的 LCS 长度
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = A[i] === B[j]
        ? dp[(i + 1) * w + j + 1] + 1
        : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }

  const ops = [];
  for (let k = 0; k < pre; k++) ops.push({ t: 'eq', l: a[k], r: b[k] });
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { ops.push({ t: 'eq', l: A[i++], r: B[j++] }); }
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) ops.push({ t: 'del', l: A[i++] });
    else ops.push({ t: 'ins', r: B[j++] });
  }
  while (i < n) ops.push({ t: 'del', l: A[i++] });
  while (j < m) ops.push({ t: 'ins', r: B[j++] });
  // 尾巴两侧各自从自己的末尾数，两边长度可能不同
  for (let k = 0; k < suf; k++) ops.push({ t: 'eq', l: a[a.length - suf + k], r: b[b.length - suf + k] });
  return ops;
}

function diffRows(ops) {
  const rows = [];
  for (let i = 0; i < ops.length;) {
    if (ops[i].t === 'eq') { rows.push({ t: 'eq', l: ops[i].l, r: ops[i].r }); i++; continue; }
    const ds = [], ins = [];
    while (i < ops.length && ops[i].t !== 'eq') {
      if (ops[i].t === 'del') ds.push(ops[i].l); else ins.push(ops[i].r);
      i++;
    }
    // 变更块按行号配对，少的一侧留空行，左右行数始终一致
    for (let k = 0; k < Math.max(ds.length, ins.length); k++) rows.push({ t: 'chg', l: ds[k], r: ins[k] });
  }
  return rows;
}

// 行内只标公共前后缀之外的那一段；不做字符级 LCS，够用且不会把一行打散
function commonWrap(l, r) {
  let p = 0;
  while (p < l.length && p < r.length && l[p] === r[p]) p++;
  let s = 0;
  while (s < l.length - p && s < r.length - p && l[l.length - 1 - s] === r[r.length - 1 - s]) s++;
  return [p, l.length - s, p, r.length - s];
}

function dfRow(text, cls, from, to) {
  const d = document.createElement('div');
  d.className = 'df-row' + (cls ? ' ' + cls : '');
  if (text === undefined) return d;   // 对面没有对应行，留空行占位
  if (from === undefined) { d.textContent = text; return d; }
  d.append(document.createTextNode(text.slice(0, from)));
  const mark = document.createElement('mark');
  mark.textContent = text.slice(from, to);
  d.append(mark, document.createTextNode(text.slice(to)));
  return d;
}

function renderDiff(rows) {
  const fa = document.createDocumentFragment();
  const fb = document.createDocumentFragment();
  for (const r of rows) {
    if (r.t === 'eq') {
      fa.append(dfRow(r.l, 'eq'));
      fb.append(dfRow(r.r, 'eq'));
      continue;
    }
    const both = r.l !== undefined && r.r !== undefined;
    const [la, lb, ra, rb] = both ? commonWrap(r.l, r.r) : [];
    // 缺行的一侧给空行占位，不带上删/增底色，否则会读成“空行被增删”
    fa.append(r.l === undefined ? dfRow() : dfRow(r.l, 'del', la, lb));
    fb.append(r.r === undefined ? dfRow() : dfRow(r.r, 'ins', ra, rb));
  }
  dfColA.textContent = '';
  dfColB.textContent = '';
  dfColA.append(fa);
  dfColB.append(fb);
  let ins = 0, del = 0;
  for (const o of dfOps) {
    if (o.t === 'ins') ins++;
    else if (o.t === 'del') del++;
  }
  $('#df-stat').textContent = `+${ins} −${del}`;
}

const dfMotion = new Set();
const dfReduced = matchMedia('(prefers-reduced-motion: reduce)');
function stopDiffMotion() {
  for (const animation of dfMotion) animation.cancel();
  dfMotion.clear();
}

function animateDiff(el, frames, duration) {
  const animation = el.animate(frames, { duration });
  dfMotion.add(animation);
  animation.onfinish = () => dfMotion.delete(animation);
}

document.addEventListener('visibilitychange', stopDiffMotion);
dfReduced.addEventListener('change', stopDiffMotion);

function setDiffView(result) {
  stopDiffMotion();
  $('#df-inputs').hidden = result;
  $('#df-view').hidden = !result;
  $('#df-back').hidden = !result;
  $('#df-stat').hidden = !result;
  $('#df-go').hidden = result;
  $('#df-swap').hidden = result;
  $('#df-copy').hidden = !result;
  if (result) {
    dfColA.scrollTop = 0;
    dfColB.scrollTop = 0;
    if (dfReduced.matches) return;
    // 只让首屏变更行同时对齐，长文本也不为屏外行创建动画。
    const visible = Math.ceil(dfColA.clientHeight / 22);
    for (const col of [dfColA, dfColB]) {
      const start = col === dfColA ? 'inset(0 6px 0 0)' : 'inset(0 0 0 6px)';
      for (let i = 0; i < visible && i < col.childElementCount; i++) {
        const row = col.children[i];
        if (row.matches('.del, .ins')) {
          animateDiff(row, [{ opacity: .65, clipPath: start }, { opacity: 1, clipPath: 'inset(0)' }], 180);
        }
      }
    }
  } else {
    $('#df-clip').hidden = true;
    dfLastInput.focus({ preventScroll: true });
  }
}

function runDiff() {
  if (!dfA.value.trim() && !dfB.value.trim()) return flash('先粘贴两段文本', true);
  let a = dfLines(dfA.value), b = dfLines(dfB.value);
  const clipped = a.length > DF_MAX || b.length > DF_MAX;
  if (clipped) { a = a.slice(0, DF_MAX); b = b.slice(0, DF_MAX); }
  dfOps = diffOps(a, b);
  renderDiff(diffRows(dfOps));
  $('#df-clip').hidden = !clipped;
  setDiffView(true);
}

// 两栏行高固定，纵向同步滚动；横向各滚各的
let dfSyncing = false;
for (const c of [dfColA, dfColB]) {
  c.addEventListener('scroll', () => {
    if (dfSyncing) return;
    dfSyncing = true;
    (c === dfColA ? dfColB : dfColA).scrollTop = c.scrollTop;
    requestAnimationFrame(() => { dfSyncing = false; });
  });
}

$('#df-go').addEventListener('click', runDiff);
$('#df-back').addEventListener('click', () => setDiffView(false));
let dfLastInput = dfA;
$('#df-swap').addEventListener('click', () => {
  stopDiffMotion();
  // 内容互换后两栏的 A/B 标签也得跟着换，否则标签和内容对不上
  const tagA = $('#df-tag-a');
  const tagB = $('#df-tag-b');
  if (tagA && tagB) [tagA.textContent, tagB.textContent] = [tagB.textContent, tagA.textContent];
  const inputs = [dfA, dfB];
  const states = [dfB, dfA].map((el) => ({
    value: el.value, placeholder: el.placeholder,
    selection: [el.selectionStart, el.selectionEnd, el.selectionDirection],
    top: el.scrollTop, left: el.scrollLeft,
  }));
  const target = dfLastInput === dfA ? dfB : dfA;
  inputs.forEach((el, i) => {
    const state = states[i];
    el.value = state.value;
    el.placeholder = state.placeholder;
    el.setSelectionRange(...state.selection);
  });
  target.focus({ preventScroll: true });
  inputs.forEach((el, i) => {
    el.scrollTop = states[i].top;
    el.scrollLeft = states[i].left;
    if (dfReduced.matches) return;
    // 上下内边距之和不变，只错开文字和占位符，边框与换行宽度不动。
    animateDiff(el, [
      { opacity: .9, easing: 'ease-out' },
      { opacity: .48, paddingTop: i ? '3px' : '15px', paddingBottom: i ? '15px' : '3px', offset: .28, easing: EASE_OUT },
      { opacity: 1 },
    ], 220);
  });
});
$('#df-copy').addEventListener('click', (e) => {
  // 统一 diff 文本：相同行两个空格、删行 -、增行 +
  const text = dfOps.map((o) => {
    if (o.t === 'eq') return '  ' + o.l;
    if (o.t === 'del') return '- ' + o.l;
    return '+ ' + o.r;
  }).join('\n');
  copyText(text, 0, e.currentTarget);
});
for (const el of [dfA, dfB]) {
  el.addEventListener('focus', () => { dfLastInput = el; });
  el.addEventListener('input', stopDiffMotion);
  el.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runDiff(); }
  });
}

window.nd = {
  emit(ev) {
    if (ev.e === 'delta') {
      appendTranslation(ev.t);
    } else if (ev.e === 'done') {
      finishTranslation();
    } else if (ev.e === 'error') {
      if (!trBusy) return;
      stopTrMotion();
      setTrBusy(false);
      trOut.textContent = '';
      $('#tr-copy').hidden = true;
      showTrErr(ev.m || '请求失败');
    } else if (ev.e === 'ocr') {
      finishOcr(ev.t || '');
    } else if (ev.e === 'fonts') {
      fontFams.ui = ev.ui || [];
      fontFams.mono = ev.mono || [];
      renderFonts('ui');
      renderFonts('mono');
    } else if (ev.e === 'autostart') {
      applyAutostart(ev.on, ev.error || '');
    } else if (ev.e === 'key') {
      trState.textContent = ev.saved ? '已设置' : '';
      trState.hidden = !ev.saved;
      trState.classList.toggle('warn', !ev.saved);
      syncResets();
    }
  },
  onExpand(open) {
    if (!open) {
      stopTrMotion();
      stopDiffMotion();
      stopJsonMotion();
      stopCalcMotion();
    }
    ocrOpen = open;
    syncOcrScan();
    if (open) focusCurrent();
  },
  // 原生每 2s 推一次本进程常驻内存（字节）
  mem(bytes) {
    if (!bytes) return;
    const mb = Math.round(bytes / 1048576);
    $('#mem').textContent = mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb + ' MB';
  },
};

// ── 恢复默认 ────────────────────────────────────────────────────────────
// 每项设置右侧一个按钮，值等于默认时收起，避免八行同款按钮铺满。
// 口径：主题 system、字体空（系统默认）、密码长度 20、开机自启关、
// Base URL / 模型见 TR_DEFAULTS、API Key 空（删掉本机保存的那份）。
function resetDirty(name) {
  switch (name) {
    case 'theme': return (localStorage.getItem(THEME_KEY) || 'system') !== 'system';
    case 'accent': return !!localStorage.getItem(ACCENT_KEY);
    case 'font-ui': return !!fontState.ui;
    case 'font-mono': return !!fontState.mono;
    case 'fs': return (parseInt(localStorage.getItem(FS_KEY), 10) || FS_DEF) !== FS_DEF;
    case 'pwlen': return pwDef.value !== String(DEFAULT_PW_LEN);
    case 'autostart': return autostartEl.checked;
    case 'tr-base': return !!trBase.value.trim() && trBase.value.trim() !== TR_DEFAULTS.baseURL;
    case 'tr-model': return !!trModel.value.trim() && trModel.value.trim() !== TR_DEFAULTS.model;
    // key 状态以原生回推为准：有 key 才给恢复按钮
    case 'tr-key': return trState.textContent !== '' && !trState.classList.contains('warn');
    default: return false;
  }
}

function syncResets() {
  for (const b of document.querySelectorAll('.settings .reset')) {
    b.hidden = !resetDirty(b.dataset.reset);
  }
}

function resetSetting(name) {
  switch (name) {
    case 'theme':
      applyTheme('system');
      break;
    case 'accent':
      applyAccent('system');
      break;
    case 'font-ui':
    case 'font-mono': {
      const k = name.slice(5);
      fontState[k] = '';
      applyFont();
      localStorage.setItem(FONT_KEY, JSON.stringify(fontState));
      break;
    }
    case 'fs':
      applyFs(FS_DEF);
      break;
    case 'pwlen':
      localStorage.removeItem(PW_LEN_KEY);
      applyDefaultLen(DEFAULT_PW_LEN);
      regenPassword(false);
      break;
    case 'autostart':
      autostartHint.textContent = '正在设置…';
      autostartHint.classList.remove('warn');
      if (!send('setAutostart', { on: false })) applyAutostart(true, '设置失败，请在系统设置里开启');
      break;
    case 'tr-base':
    case 'tr-model':
      (name === 'tr-base' ? trBase : trModel).value = name === 'tr-base' ? TR_DEFAULTS.baseURL : TR_DEFAULTS.model;
      persistTr();
      flash('已恢复默认');
      break;
    case 'tr-key':
      trKey.value = '';
      trKey.type = 'password';
      $('#tr-eye').classList.remove('on');
      send('saveKey', { key: '' });
      break;
  }
  syncResets();
}

$('#pane-settings').addEventListener('click', (e) => {
  const b = e.target.closest('.settings .reset');
  if (b) resetSetting(b.dataset.reset);
});

loadTrSettings();
updateCalc();
updateDir(detectTo(trIn.value));
growTr();
applyDefaultLen(localStorage.getItem(PW_LEN_KEY));
syncResets();
regenPassword(false);
renderHistory();
syncOcrEmpty();
syncEmptyBtns();
// 首帧后再对指示器，等字体和布局稳定
moveInd(false);
requestAnimationFrame(() => moveInd(false));
window.addEventListener('resize', () => moveInd(false));
setTimeout(focusCurrent, 120);
