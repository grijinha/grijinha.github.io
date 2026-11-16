
/* =====================================================================
   Idiomas. O codigo-fonte fica em portugues; no build, os textos de
   exibicao viram L("texto") e o dicionario do idioma escolhido traduz.
   Na primeira vez o idioma vem do aparelho; depois, das Configuracoes.
   ===================================================================== */
const LANGS = {
  pt: 'Português', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano',
  ja: '日本語', ko: '한국어', zh: '简体中文', ru: 'Русский', tr: 'Türkçe', id: 'Bahasa Indonesia',
};
/* so entram no seletor os idiomas que o build incluiu (100% traduzidos) */
const LANGS_OK = Object.keys(LANGS).filter((k) => k === 'pt' || (typeof I18N !== 'undefined' && !!I18N[k]));
function langDoSistema() {
  const prefs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'pt']).map((l) => String(l).toLowerCase());
  for (const l of prefs) {
    let b = l.split(/[-_]/)[0];
    if (b === 'in') b = 'id';
    if (LANGS_OK.includes(b)) return b;
  }
  return LANGS_OK.includes('en') ? 'en' : 'pt';
}
const LANG = (() => {
  let v = null;
  try { const s = JSON.parse(localStorage.getItem('jynwarth_cfg') || 'null'); if (s && s.lang && LANGS_OK.includes(s.lang)) v = s.lang; } catch (e) { /* sem armazenamento */ }
  return v || langDoSistema();
})();
const _TR = (() => {
  if (LANG === 'pt' || typeof I18N === 'undefined' || !I18N[LANG]) return null;
  const m = new Map(), src = I18N_SRC, dst = I18N[LANG];
  for (let i = 0; i < src.length; i++) if (dst[i]) m.set(src[i], dst[i]);
  return m;
})();
/* traduz um texto; argumentos preenchem {0}, {1}... na ordem da frase traduzida */
function __L(s, ...a) {
  let t = _TR ? (_TR.get(s) || s) : s;
  if (a.length) t = t.replace(/\{(\d+)\}/g, (m, i) => String(a[+i]));
  return t;
}
/* textos que vem dos mapas (nomes de lugares, placas, portas) */
(function traduzMapas() {
  try { document.documentElement.lang = { pt: 'pt-BR', zh: 'zh-CN' }[LANG] || LANG; } catch (e) { /* sem DOM */ }
  if (!_TR || typeof MAPS === 'undefined') return;
  const F = ['name', 'nome', 'dom', 'title', 'titulo', 'msg', 'openMsg', 'prompt'];
  const tr = (o) => { for (const f of F) if (typeof o[f] === 'string') o[f] = __L(o[f]); };
  const linha = (s) => (s.startsWith('Rumo a ') ? __L('Rumo a {0}', __L(s.slice(7))) : __L(s));
  for (const m of Object.values(MAPS)) {
    tr(m);
    for (const z of m.zones || []) tr(z);
    for (const l of m.locais || []) tr(l);
    for (const e of m.ents || []) { tr(e); if (Array.isArray(e.linhas)) e.linhas = e.linhas.map((l) => [l[0], linha(l[1])]); }
  }
}());

'use strict';
/* =====================================================================
   JYNWARTH — Capitulo I: Raizes do Esquecimento
   Nucleo: tela, utilitarios, assets, entrada, audio, salvamento.
   ===================================================================== */
let VW = 480, VH = 270;
const TILE = 16;
const DIRS = ['down', 'left', 'right', 'up'];
const DIR_ROW = { down: 0, left: 1, right: 2, up: 3 };
const DIR_VEC = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
const DIR_ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function dirOf(dx, dy, fallback) {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return fallback || 'down';
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
function approach(v, t, s) { return v < t ? Math.min(t, v + s) : Math.max(t, v - s); }

/* ------------------------------------------------------------ tela */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VW; canvas.height = VH;
ctx.imageSmoothingEnabled = false;
const isTouch = (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches;

const ZOOM_TARGET = { perto: 150, medio: 190, longe: 250 };
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const portrait = H > W * 1.05;
  const showTouch = Settings.touchVisible();
  document.body.classList.toggle('portrait', portrait);
  document.body.classList.toggle('touch', showTouch);
  document.body.classList.toggle('tb-big', Settings.v.tbsize === 'grande');
  document.body.classList.toggle('tb-small', Settings.v.tbsize === 'pequeno');
  // zoom: quantos pixels do jogo cabem no lado menor da tela
  const short = Math.min(W, H);
  const target = Settings.v.zoom === 'auto' ? (showTouch ? 180 : 230) : (ZOOM_TARGET[Settings.v.zoom] || 190);
  let Z = Math.max(1, short / target);
  if (!showTouch && Z >= 2) Z = Math.round(Z * 2) / 2;
  let vw = Math.min(720, Math.max(160, Math.round(W / Z))), vh = Math.min(480, Math.max(150, Math.round(H / Z)));
  if (vw !== VW || vh !== VH || canvas.width !== vw) {
    VW = vw; VH = vh; canvas.width = VW; canvas.height = VH; ctx.imageSmoothingEnabled = false;
  }
  const cw = Math.round(VW * Z), ch = Math.round(VH * Z);
  const wrap = document.getElementById('wrap');
  wrap.style.width = cw + 'px';
  wrap.style.height = ch + 'px';
  wrap.style.left = Math.floor((W - cw) / 2) + 'px';
  wrap.style.top = Math.floor((H - ch) / 2) + 'px';
  document.documentElement.style.setProperty('--px', Z.toFixed(3));
  const hs = Settings.touchVisible() ? clamp(Math.min(cw, ch) / 400, 0.85, 1.25) : clamp(Math.min(cw, ch * 1.5) / 720, 0.8, 1.5);
  document.documentElement.style.setProperty('--hs', hs.toFixed(3));
  if (typeof G !== 'undefined' && G.world && G.player) G.world.updateCamera(G.player, 0, true);
}

/* ------------------------------------------------------------ assets */
const IMG = {}, SPR = {};
function loadAssets(onProgress) {
  const jobs = [];
  for (const [k, src] of Object.entries(ASSETS.img)) jobs.push([k, src, null]);
  for (const [k, m] of Object.entries(ASSETS.spr)) jobs.push([k, m.src, m]);
  let done = 0;
  return Promise.all(jobs.map(([k, src, m]) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { if (m) SPR[k] = Object.assign({}, m, { img: im }); else IMG[k] = im; done++; onProgress(done / jobs.length); res(); };
    im.onerror = () => { console.warn('asset falhou', k); done++; onProgress(done / jobs.length); res(); };
    im.src = src;
  })));
}
const _white = new Map();
function whiteOf(img) {
  let c = _white.get(img);
  if (!c) {
    c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    _white.set(img, c);
  }
  return c;
}
const _tint = new Map();
function tintOf(img, color) {
  let m = _tint.get(img); if (!m) { m = {}; _tint.set(img, m); }
  if (!m[color]) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    m[color] = c;
  }
  return m[color];
}
const _recolor = new Map();
function recolorOf(img, lutKey) {
  const key = img.src.length + ':' + img.width + 'x' + img.height + ':' + lutKey + ':' + (img._id || (img._id = Math.random()));
  let c = _recolor.get(key);
  if (c) return c;
  const lut = IMG['lut/' + lutKey];
  if (!lut) return img;
  const lc = document.createElement('canvas'); lc.width = lut.width; lc.height = 2;
  const lg = lc.getContext('2d'); lg.drawImage(lut, 0, 0);
  const ld = lg.getImageData(0, 0, lut.width, 2).data;
  const map = new Map();
  for (let i = 0; i < lut.width; i++) {
    const a = i * 4, b = (lut.width + i) * 4;
    map.set((ld[a] << 16) | (ld[a + 1] << 8) | ld[a + 2], [ld[b], ld[b + 1], ld[b + 2]]);
  }
  c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const t = map.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    if (t) { d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
  }
  g.putImageData(id, 0, 0);
  _recolor.set(key, c);
  return c;
}
/** Desenha um quadro de spritesheet com ancora em (x,y) da tela. */
function drawFrame(key, frame, dir, x, y, opt) {
  const s = SPR[key];
  if (!s) return;
  opt = opt || {};
  const f = Math.min(s.n - 1, Math.max(0, frame | 0));
  const row = s.rows === 4 ? DIR_ROW[dir || 'down'] : 0;
  let img = s.img;
  if (opt.lut) img = recolorOf(img, opt.lut);
  if (opt.tint) img = tintOf(s.img, opt.tint);
  const sc = opt.scale || 1, sx = sc * (opt.sx || 1), sy = sc * (opt.sy || 1);
  const dx = Math.round(x - s.ax * sx), dy = Math.round(y - s.ay * sy), dw = Math.round(s.fw * sx), dh = Math.round(s.fh * sy);
  if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
  ctx.drawImage(img, f * s.fw, row * s.fh, s.fw, s.fh, dx, dy, dw, dh);
  if (opt.flash > 0) {
    ctx.globalAlpha = Math.min(1, opt.flash) * (opt.alpha === undefined ? 1 : opt.alpha);
    ctx.drawImage(whiteOf(s.img), f * s.fw, row * s.fh, s.fw, s.fh, dx, dy, dw, dh);
  }
  ctx.globalAlpha = 1;
}
function animDur(key) { const s = SPR[key]; return s ? s.n / s.fps : 0.5; }

/* ------------------------------------------------------------ configuracoes */
const Settings = {
  v: { music: 0.55, sfx: 0.75, shake: true, numbers: true, touch: 'auto', zoom: 'auto', tbsize: 'normal', dif: 'normal', legendas: true, txt: 1, minimapa: true,
    reduz: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) },
  load() { try { const s = JSON.parse(localStorage.getItem('jynwarth_cfg') || 'null'); if (s) Object.assign(this.v, s); } catch (e) { /* sem armazenamento */ } this.apply(); },
  apply() { try { document.documentElement.style.setProperty('--txt', String(this.v.txt || 1)); } catch (e) { /* sem DOM */ } },
  save() { try { localStorage.setItem('jynwarth_cfg', JSON.stringify(this.v)); } catch (e) { /* ignora */ } },
  touchVisible() { return this.v.touch === 'on' || (this.v.touch === 'auto' && isTouch); },
};
Settings.load();
/* dificuldade: dano/vida dos chefes, dano dos inimigos e ritmo dos ataques */
const DIFS = {
  facil: { nome: __L("Fácil"), bossDmg: 0.5, bossHp: 0.7, enemyDmg: 0.7, pace: 0.62, warn: 1.45 },
  normal: { nome: __L("Normal"), bossDmg: 0.72, bossHp: 0.82, enemyDmg: 0.9, pace: 0.76, warn: 1.25 },
  dificil: { nome: __L("Difícil"), bossDmg: 1, bossHp: 1, enemyDmg: 1, pace: 1, warn: 1 },
};
const DIF = () => {
  const d = DIFS[Settings.v.dif] || DIFS.normal, c = typeof G !== 'undefined' && G.ciclo > 1 ? G.ciclo - 1 : 0; // Segundo Ciclo: tudo mais forte
  return c ? Object.assign({}, d, { bossDmg: d.bossDmg * (1 + 0.35 * c), bossHp: d.bossHp * (1 + 0.6 * c), enemyDmg: d.enemyDmg * (1 + 0.35 * c) }) : d;
};

/* ------------------------------------------------------------ entrada */
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyJ: 'attack', KeyZ: 'attack', KeyK: 'heavy', KeyX: 'heavy', KeyL: 'block', KeyC: 'block', Space: 'dodge',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyU: 'skill1', Digit1: 'skill1', KeyI: 'skill2', Digit2: 'skill2', KeyQ: 'flask',
  KeyE: 'interact', KeyF: 'interact', Enter: 'confirm', Tab: 'inventory', KeyB: 'inventory', KeyM: 'map',
  Escape: 'pause', KeyP: 'pause', KeyO: 'quests', KeyR: 'tool', Digit3: 'tool',
};
const Input = {
  held: {}, pressedSet: {}, releasedSet: {}, joy: { x: 0, y: 0, active: false }, lastDevice: isTouch ? 'touch' : 'keys',
  set(a, on) {
    if (on && !this.held[a]) this.pressedSet[a] = true;
    if (!on && this.held[a]) this.releasedSet[a] = true;
    this.held[a] = on;
  },
  pressed(a) { return !!this.pressedSet[a]; },
  released(a) { return !!this.releasedSet[a]; },
  down(a) { return !!this.held[a]; },
  consume(a) { this.pressedSet[a] = false; },
  endFrame() { this.pressedSet = {}; this.releasedSet = {}; },
  moveVec() {
    let x = 0, y = 0;
    if (this.held.left) x -= 1; if (this.held.right) x += 1;
    if (this.held.up) y -= 1; if (this.held.down) y += 1;
    if (this.joy.active) { x += this.joy.x; y += this.joy.y; }
    if (this.pad) { x += this.pad.x; y += this.pad.y; }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return [x, y, Math.min(1, m)];
  },
  clear() { this.held = {}; this.pressedSet = {}; this.releasedSet = {}; this.joy = { x: 0, y: 0, active: false }; },
};
window.addEventListener('keydown', (e) => {
  const a = KEYMAP[e.code];
  Input.lastDevice = 'keys';
  if (a) { Input.set(a, true); if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) || e.code === 'Space') e.preventDefault(); }
  Audio2.unlock();
});
window.addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) Input.set(a, false); });
window.addEventListener('blur', () => Input.clear());

function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && pads[0];
  if (!p) { Input.pad = null; return; }
  const dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
  Input.pad = { x: dz(p.axes[0] || 0), y: dz(p.axes[1] || 0) };
  const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
  const map = [[0, 'dodge'], [2, 'attack'], [3, 'heavy'], [1, 'interact'], [4, 'block'], [5, 'dash'], [6, 'skill1'], [7, 'skill2'],
    [9, 'pause'], [8, 'inventory'], [10, 'tool'], [11, 'tool'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
  if (!Input._padPrev) Input._padPrev = {};
  for (const [i, a] of map) {
    const v = b(i);
    if (v !== !!Input._padPrev[i]) { Input.set(a, v); Input.lastDevice = 'pad'; }
    Input._padPrev[i] = v;
  }
  if (b(0) && UI.anyOpen()) Input.set('confirm', true);
}

/* ------------------------------------------------------------ audio procedural */
const Audio2 = {
  ctx: null, master: null, mus: null, sfxG: null, mood: null, timer: null, step: 0, nextT: 0,
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.mus = this.ctx.createGain(); this.mus.connect(this.master);
      this.sfxG = this.ctx.createGain(); this.sfxG.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolume();
      this.timer = setInterval(() => this.tick(), 60);
      if (this._pendingMood) this.music(this._pendingMood);
    } catch (e) { this.ctx = null; }
  },
  applyVolume() { if (!this.ctx) return; this.mus.gain.value = Settings.v.music * 0.5; this.sfxG.gain.value = Settings.v.sfx * 0.6; },
  tone(freq, dur, type, vol, dest, when, slideTo, attack) {
    const c = this.ctx; if (!c) return;
    const t = when || c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxG);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noiseHit(dur, freq, vol, q, when, type, dest) {
    const c = this.ctx; if (!c) return;
    const t = when || c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol || 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxG);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  sfx(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'swing': this.noiseHit(0.14, 1800, 0.25, 0.8, t, 'highpass'); break;
      case 'swing_heavy': this.noiseHit(0.3, 700, 0.35, 0.6); this.tone(110, 0.25, 'sawtooth', 0.05, null, t, 60); break;
      case 'hit': this.noiseHit(0.08, 1200, 0.4, 1.5); this.tone(140, 0.12, 'square', 0.12, null, t, 60); break;
      case 'crit': this.noiseHit(0.1, 2400, 0.4, 2); this.tone(880, 0.18, 'square', 0.08, null, t, 1760); break;
      case 'hurt': this.tone(220, 0.25, 'sawtooth', 0.15, null, t, 90); this.noiseHit(0.12, 600, 0.3, 1); break;
      case 'block': this.tone(1200, 0.12, 'triangle', 0.15, null, t, 900); this.noiseHit(0.05, 3000, 0.2, 3); break;
      case 'parry': this.tone(1568, 0.3, 'triangle', 0.2); this.tone(2093, 0.4, 'sine', 0.12, null, t + 0.05); break;
      case 'roll': this.noiseHit(0.22, 500, 0.18, 0.7, t, 'lowpass'); break;
      case 'dash': this.noiseHit(0.18, 2200, 0.18, 0.5, t, 'highpass'); this.tone(300, 0.15, 'sine', 0.06, null, t, 900); break;
      case 'die_enemy': this.tone(300, 0.4, 'sawtooth', 0.1, null, t, 50); this.noiseHit(0.35, 400, 0.25, 0.8); break;
      case 'pickup': this.tone(988, 0.08, 'square', 0.07); this.tone(1319, 0.12, 'square', 0.07, null, t + 0.07); break;
      case 'ecos': this.tone(1760, 0.1, 'sine', 0.06); this.tone(2349, 0.12, 'sine', 0.05, null, t + 0.05); break;
      case 'chest': this.tone(392, 0.15, 'triangle', 0.15); this.tone(523, 0.15, 'triangle', 0.15, null, t + 0.12); this.tone(784, 0.3, 'triangle', 0.15, null, t + 0.24); break;
      case 'door': this.tone(80, 0.8, 'sawtooth', 0.08, null, t, 50); this.noiseHit(0.8, 300, 0.2, 0.5, t, 'lowpass'); break;
      case 'lever': this.tone(200, 0.08, 'square', 0.1); this.noiseHit(0.1, 900, 0.2, 2, t + 0.05); break;
      case 'drink': for (let i = 0; i < 4; i++) this.tone(400 + i * 90, 0.1, 'sine', 0.08, null, t + i * 0.12, 700 + i * 90); break;
      case 'heal': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.07, null, t + i * 0.08)); break;
      case 'levelup': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.09, null, t + i * 0.09)); break;
      case 'cast': this.tone(330, 0.35, 'sine', 0.12, null, t, 1320); this.noiseHit(0.3, 2500, 0.1, 1); break;
      case 'eclipse': this.tone(110, 0.9, 'sawtooth', 0.15, null, t, 40); this.tone(880, 0.6, 'sine', 0.1, null, t, 220); this.noiseHit(0.8, 300, 0.4, 0.5); break;
      case 'explode': this.noiseHit(0.6, 200, 0.5, 0.5, t, 'lowpass'); this.tone(90, 0.5, 'sine', 0.25, null, t, 30); break;
      case 'arrow': this.noiseHit(0.1, 3500, 0.2, 2, t, 'highpass'); this.tone(600, 0.06, 'triangle', 0.08, null, t, 300); break;
      case 'menu': this.tone(660, 0.05, 'square', 0.04); break;
      case 'confirm': this.tone(784, 0.07, 'square', 0.05); this.tone(1047, 0.09, 'square', 0.05, null, t + 0.06); break;
      case 'deny': this.tone(200, 0.15, 'square', 0.06, null, t, 150); break;
      case 'talk': this.tone(300 + Math.random() * 200, 0.03, 'square', 0.02); break;
      case 'step': this.noiseHit(0.04, 900, 0.05, 1); break;
      case 'roar': this.tone(70, 1.2, 'sawtooth', 0.2, null, t, 45); this.noiseHit(1.1, 250, 0.4, 0.4, t, 'lowpass'); break;
      case 'slam': this.noiseHit(0.5, 120, 0.6, 0.6, t, 'lowpass'); this.tone(55, 0.6, 'sine', 0.35, null, t, 30); break;
      case 'death': [330, 277, 220, 165].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.1, null, t + i * 0.25)); break;
      case 'shrine': [262, 330, 392, 523].forEach((f, i) => this.tone(f, 1.2, 'sine', 0.06, null, t + i * 0.15)); break;
      case 'alert': this.tone(880, 0.08, 'square', 0.05); this.tone(1175, 0.1, 'square', 0.05, null, t + 0.08); break;
      default: break;
    }
  },
  /* musica: ver 05_music.js (um tema para cada local) */
  music(mood) {
    this._pendingMood = mood;
    this.mood = mood;
    Music.play(mood, mood === 'combate' || mood === 'chefe' || mood === 'final');
  },
  tick() { Music.tick(); },
};

/* ------------------------------------------------------------ salvamento */
const SAVE_KEY = 'jynwarth_cap1_save';
const Save = {
  db: null, uid: null, ready: false, remote: null,
  async init() {
    try {
      if (window.claude && window.claude.use) {
        const db = await Promise.race([window.claude.use('db'), new Promise((r) => setTimeout(() => r(null), 8000))]);
        const user = await Promise.race([window.claude.use('user'), new Promise((r) => setTimeout(() => r(null), 3000))]);
        const uid = user && user.id ? await user.id() : null;
        if (db && uid) {
          this.db = db; this.uid = uid;
          const snap = await Promise.race([this.ref().get(), new Promise((r) => setTimeout(() => r(null), 8000))]);
          if (snap && snap.exists) this.remote = snap.data();
        }
      }
    } catch (e) { this.db = null; }
    this.ready = true;
  },
  ref() { return this.db.doc('data/users/' + this.uid + '/save'); },
  local() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  read() {
    const a = this.local(), b = this.remote ? (typeof this.remote.json === 'string' ? JSON.parse(this.remote.json) : null) : null;
    if (a && b) return (a.savedAt || 0) >= (b.savedAt || 0) ? a : b;
    return a || b;
  },
  _busy: false, _queued: null,
  write(data) {
    data.savedAt = Date.now();
    const json = JSON.stringify(data);
    try { localStorage.setItem(SAVE_KEY, json); } catch (e) { /* sem armazenamento local */ }
    if (this.db) {
      if (this._busy) { this._queued = json; return; }
      this._busy = true;
      const go = (j) => this.ref().set({ json: j, savedAt: data.savedAt }).catch(() => {}).finally(() => {
        if (this._queued) { const q = this._queued; this._queued = null; go(q); } else this._busy = false;
      });
      go(json);
    }
    this.remote = { json };
  },
  wipe() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignora */ }
    this.remote = null;
    if (this.db) this.ref().delete().catch(() => {});
  },
  exportCode(data) { return btoa(unescape(encodeURIComponent(JSON.stringify(data)))); },
  importCode(code) { return JSON.parse(decodeURIComponent(escape(atob(code.trim())))); },
};

/* =====================================================================
   Trilha sonora procedural: cada local tem um tema proprio (melodia fixa,
   harmonia, instrumentos, percussao e sons de ambiente).
   ===================================================================== */
const MODES = {
  ion: [0, 2, 4, 5, 7, 9, 11], dor: [0, 2, 3, 5, 7, 9, 10], fri: [0, 1, 3, 5, 7, 8, 10], lid: [0, 2, 4, 6, 7, 9, 11],
  mix: [0, 2, 4, 5, 7, 9, 10], eol: [0, 2, 3, 5, 7, 8, 10], loc: [0, 1, 3, 5, 6, 8, 10], har: [0, 2, 3, 5, 7, 8, 11],
  frd: [0, 1, 4, 5, 7, 8, 10], hun: [0, 2, 3, 6, 7, 8, 11],
};
/* lead: [instrumento, volume, oitava, a cada N ciclos]   arp: [instrumento, volume, padrao, 1=colcheias 2=semicolcheias, oitava]
   bass: [padrao, volume, onda]   pad: [onda, volume, corte]   dr: padroes de percussao (x forte, o fraco)   amb: sons de ambiente */
const TRACKS = {
  /* --------------------------------------------------- especiais */
  titulo: { bpm: 66, root: 50, mode: 'eol', prog: [0, 5, 2, 6, 0, 5, 3, 4], lead: ['flauta', 0.06, 1, 1], arp: ['harpa', 0.028, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['longo', 0.06], pad: ['saw', 0.022, 900], bell: [0.02, 0.5], amb: ['vento'], rev: 0.5 },
  cine: { bpm: 56, root: 48, mode: 'eol', prog: [0, 5, 3, 4], lead: ['vidro', 0.04, 1, 2], bass: ['longo', 0.05], pad: ['saw', 0.024, 800], bell: [0.018, 0.4], rev: 0.6 },
  fim: { bpm: 62, root: 55, mode: 'ion', prog: [0, 4, 5, 3, 0, 4, 3, 4], lead: ['flauta', 0.06, 1, 1], arp: ['harpa', 0.026, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['longo', 0.06], pad: ['tri', 0.03], bell: [0.02, 0.4], rev: 0.5 },
  combate: { bpm: 132, root: 52, mode: 'fri', prog: [0, 0, 1, 6], lead: ['metal', 0.045, 0, 1], arp: ['corda', 0.03, [0, 2, 1, 2, 0, 2, 1, 2], 2, 1], bass: ['ost', 0.07, 'sawtooth'], pad: ['saw', 0.018, 700], dr: { k: 'x..xx...', s: '....x...', h: 'xxxxxxxx', tk: 'x.......' }, rev: 0.25 },
  chefe: { bpm: 144, root: 45, mode: 'har', prog: [0, 5, 4, 4, 0, 5, 6, 4], lead: ['metal', 0.05, 0, 1], arp: ['corda', 0.028, [0, 1, 2, 1, 0, 1, 2, 1], 2, 1], bass: ['ost', 0.075, 'sawtooth'], pad: ['coro', 0.03], dr: { k: 'x.x.x.x.', s: '....x..x', h: 'x.x.x.x.', tk: 'x...x...' }, rev: 0.3 },
  final: { bpm: 152, root: 41, mode: 'hun', prog: [0, 5, 1, 4, 0, 5, 6, 4], lead: ['metal', 0.05, 0, 1], arp: ['corda', 0.03, [0, 1, 2, 3, 2, 1, 0, 1], 2, 1], bass: ['ost', 0.08, 'sawtooth'], pad: ['coro', 0.035], dr: { k: 'x.xxx.x.', s: '....x..x', h: 'xxxxxxxx', tk: 'x..x..x.' }, amb: ['coro'], rev: 0.35 },
  arena: { bpm: 54, root: 45, mode: 'har', prog: [0, 0, 5, 4], lead: ['metal', 0.03, -1, 2], bass: ['drone', 0.06], pad: ['saw', 0.02, 500], dr: { k: 'x..x....', v: 0.7 }, amb: ['vento'], rev: 0.55 },
  /* --------------------------------------------------- Veyra */
  floresta: { bpm: 88, root: 50, mode: 'dor', prog: [0, 3, 6, 4], lead: ['flauta', 0.055, 1, 1], arp: ['harpa', 0.026, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['pulso', 0.06], pad: ['tri', 0.026], dr: { sh: 'x.x.x.x.', fr: 'x.....o.', v: 0.6 }, amb: ['passaros'], rev: 0.35 },
  vila_raiz: { bpm: 104, root: 55, mode: 'ion', bar: 6, prog: [0, 3, 4, 0, 5, 3, 4, 4], lead: ['alaude', 0.055, 1, 1], arp: ['flauta', 0.022, [2, 1, 0, 1, 2, 1], 1, 1], bass: ['valsa', 0.06], pad: ['tri', 0.018], dr: { fr: 'x.....', wb: '..o.o.', v: 0.6 }, amb: ['passaros', 'fogo'], rev: 0.25 },
  templo_porta: { bpm: 60, root: 45, mode: 'fri', prog: [0, 1, 0, 6], lead: ['coro', 0.04, 1, 2], bass: ['drone', 0.05], pad: ['saw', 0.018, 600], bell: [0.025, 0.6], amb: ['vento', 'pingos'], rev: 0.65 },
  portao_norte: { bpm: 70, root: 45, mode: 'har', prog: [0, 0, 5, 4], lead: ['metal', 0.04, 0, 2], bass: ['longo', 0.06], pad: ['saw', 0.02, 600], dr: { tk: 'x.......', v: 0.8 }, amb: ['vento'], rev: 0.5 },
  ruinas: { bpm: 62, root: 50, mode: 'eol', prog: [0, 5, 3, 4], lead: ['caixinha', 0.045, 1, 1], pad: ['vidro', 0.02], bass: ['longo', 0.05], bell: [0.02, 0.4], amb: ['vento', 'sinos'], rev: 0.55, dly: 0.25 },
  bosque: { bpm: 78, root: 53, mode: 'lid', bar: 6, prog: [0, 1, 0, 4], lead: ['flauta', 0.05, 1, 1], arp: ['dedilhado', 0.024, [0, 1, 2, 3, 2, 1]], bass: ['seis', 0.055], pad: ['tri', 0.024], amb: ['passaros', 'agua'], rev: 0.45 },
  cabana_cacadora: { bpm: 100, root: 50, mode: 'mix', prog: [0, 6, 3, 0], lead: ['palheta', 0.045, 1, 1], arp: ['dedilhado', 0.022, [0, 2, 1, 2, 0, 2, 1, 2]], bass: ['anda', 0.06], dr: { fr: 'x..o..x.', sh: '.x.x.x.x', v: 0.6 }, amb: ['fogo', 'passaros'], rev: 0.3 },
  clareira_cervo: { bpm: 84, root: 52, mode: 'har', prog: [0, 0, 5, 4], lead: ['metal', 0.04, 0, 1], arp: ['corda', 0.022, [0, 1, 2, 1, 0, 1, 2, 1], 1, 1], bass: ['pulso', 0.065], pad: ['saw', 0.018, 700], dr: { tk: 'x..x..x.', v: 0.8 }, amb: ['vento'], rev: 0.4 },
  /* --------------------------------------------------- Nyth */
  nyth: { bpm: 54, root: 47, mode: 'eol', prog: [0, 5, 3, 6], lead: ['caixinha', 0.04, 1, 1], pad: ['coro', 0.026], bass: ['longo', 0.05], bell: [0.016, 0.3], amb: ['vento', 'coro'], rev: 0.65 },
  cemiterio: { bpm: 96, root: 45, mode: 'har', bar: 6, prog: [0, 3, 4, 0, 5, 3, 4, 4], lead: ['caixinha', 0.045, 1, 1], bass: ['valsa', 0.05], pad: ['vidro', 0.016], amb: ['grilos', 'corvos'], rev: 0.5 },
  veu: { bpm: 58, root: 42, mode: 'loc', prog: [0, 1, 0, 1], lead: ['vidro', 0.035, 1, 2], bass: ['drone', 0.05], pad: ['coro', 0.024], amb: ['coro', 'vento'], rev: 0.7 },
  pantano: { bpm: 58, root: 46, mode: 'loc', prog: [0, 1, 0, 6], lead: ['vidro', 0.035, 1, 2], arp: ['dedilhado', 0.018, [0, 2, 1, 2, 0, 2, 1, 2]], bass: ['drone', 0.055], pad: ['tri', 0.02], amb: ['agua', 'pingos', 'corvos', 'zumbido'], rev: 0.6 },
  ermida_ossian: { bpm: 60, root: 48, mode: 'eol', prog: [0, 5, 2, 6], lead: ['coro', 0.04, 1, 1], bass: ['longo', 0.05], pad: ['tri', 0.02], bell: [0.03, 0.7], amb: ['sinos', 'pingos'], rev: 0.65 },
  portao_cripta: { bpm: 52, root: 44, mode: 'fri', prog: [0, 1, 0, 1], lead: ['caixinha', 0.035, 0, 2], bass: ['drone', 0.055], pad: ['saw', 0.016, 450], dr: { k: 'x...o...', v: 0.6 }, amb: ['vento', 'coro'], rev: 0.65 },
  toca_matriarca: { bpm: 96, root: 47, mode: 'loc', prog: [0, 0, 1, 0], lead: ['vidro', 0.03, 1, 2], arp: ['corda', 0.024, [0, 1, 2, 1, 3, 1, 2, 1], 2, 1], bass: ['pulso', 0.06], dr: { h: 'x.xxx.xx', k: 'x.......', v: 0.6 }, amb: ['pingos'], rev: 0.45 },
  /* --------------------------------------------------- Ilyra */
  ilyra: { bpm: 66, root: 57, mode: 'ion', prog: [0, 5, 3, 4], lead: ['coro', 0.04, 0, 1], arp: ['harpa', 0.028, [0, 1, 2, 3, 2, 1, 0, 1]], bass: ['longo', 0.05], pad: ['tri', 0.022], amb: ['paginas', 'sinos'], rev: 0.6 },
  patio_biblioteca: { bpm: 84, root: 55, mode: 'ion', bar: 6, prog: [0, 4, 5, 3], lead: ['flauta', 0.05, 1, 1], arp: ['harpa', 0.026, [0, 1, 2, 3, 2, 1]], bass: ['seis', 0.05], pad: ['tri', 0.018], amb: ['paginas', 'passaros'], rev: 0.45 },
  arquivo_portao: { bpm: 58, root: 50, mode: 'dor', prog: [0, 3, 0, 6], lead: ['coro', 0.04, 0, 1], bass: ['drone', 0.05], pad: ['vidro', 0.02], bell: [0.028, 0.7], amb: ['paginas'], rev: 0.7 },
  /* --------------------------------------------------- Erynd */
  erynd: { bpm: 100, root: 53, mode: 'lid', prog: [0, 1, 6, 0], lead: ['vidro', 0.04, 1, 1], arp: ['quadrado', 0.02, [0, 1, 2, 3, 2, 1, 2, 3], 2, 1], bass: ['pulso', 0.06], pad: ['saw', 0.016, 1100], dr: { k: 'x...x...', h: '.x.x.x.x', v: 0.55 }, amb: ['zumbido'], rev: 0.4, dly: 0.25 },
  observatorio: { bpm: 68, root: 57, mode: 'lid', prog: [0, 1, 4, 0], lead: ['vidro', 0.045, 1, 1], arp: ['sino', 0.016, [0, 2, 1, 3, 2, 1, 0, 2]], bass: ['longo', 0.05], pad: ['tri', 0.02], amb: ['zumbido', 'sinos'], rev: 0.6, dly: 0.35 },
  praca_torres: { bpm: 112, root: 55, mode: 'mix', prog: [0, 6, 3, 4], lead: ['corda', 0.04, 1, 1], arp: ['quadrado', 0.02, [0, 2, 1, 2, 0, 2, 1, 2], 2, 1], bass: ['anda', 0.06], dr: { k: 'x..x..x.', h: 'xxxxxxxx', wb: '....x...', v: 0.55 }, amb: ['engrenagem'], rev: 0.3 },
  cordilheira: { bpm: 72, root: 54, mode: 'lid', bar: 6, prog: [0, 1, 4, 0], lead: ['vidro', 0.045, 1, 1], arp: ['sino', 0.016, [0, 1, 2, 3, 2, 1]], bass: ['seis', 0.05], pad: ['tri', 0.022], amb: ['vento', 'sinos'], rev: 0.6, dly: 0.3 },
  mirante: { bpm: 64, root: 57, mode: 'ion', prog: [0, 4, 5, 3], lead: ['flauta', 0.05, 1, 1], arp: ['harpa', 0.024, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['longo', 0.05], pad: ['tri', 0.02], amb: ['vento'], rev: 0.55 },
  portal_laboratorio: { bpm: 100, root: 50, mode: 'hun', prog: [0, 0, 5, 4], lead: ['vidro', 0.035, 1, 2], arp: ['quadrado', 0.022, [0, 1, 2, 1, 3, 1, 2, 1], 2, 1], bass: ['ost', 0.055, 'triangle'], amb: ['zumbido', 'engrenagem'], rev: 0.4, dly: 0.3 },
  pico_colosso: { bpm: 82, root: 43, mode: 'eol', prog: [0, 6, 5, 4], lead: ['metal', 0.04, 0, 1], pad: ['coro', 0.026], bass: ['pulso', 0.065], dr: { tk: 'x...x...', v: 0.8 }, amb: ['vento'], rev: 0.5 },
  /* --------------------------------------------------- Kael */
  kael: { bpm: 92, root: 43, mode: 'har', prog: [0, 5, 6, 0], lead: ['metal', 0.045, 0, 1], bass: ['ost', 0.06, 'triangle'], pad: ['saw', 0.018, 700], dr: { tk: 'x...x.x.', s: '....x...', v: 0.7 }, amb: ['fogo'], rev: 0.35 },
  acampamento: { bpm: 104, root: 48, mode: 'mix', prog: [0, 6, 3, 4], lead: ['alaude', 0.05, 1, 1], arp: ['dedilhado', 0.02, [0, 2, 1, 2, 0, 2, 1, 2]], bass: ['anda', 0.06], dr: { fr: 'x...x...', an: '......o.', v: 0.6 }, amb: ['fogo'], rev: 0.3 },
  portao_cidadela: { bpm: 80, root: 43, mode: 'har', prog: [0, 0, 4, 4], lead: ['metal', 0.045, 0, 1], pad: ['coro', 0.028], bass: ['longo', 0.065], dr: { tk: 'x.x.....', v: 0.85 }, amb: ['vento'], rev: 0.5 },
  campos: { bpm: 64, root: 43, mode: 'fri', prog: [0, 6, 5, 1], lead: ['metal', 0.04, 0, 1], pad: ['saw', 0.018, 600], bass: ['longo', 0.06], dr: { s: '..o...x.', k: 'x.......', v: 0.6 }, amb: ['vento', 'corvos'], rev: 0.5 },
  fogueira_caidos: { bpm: 72, root: 50, mode: 'dor', bar: 6, prog: [0, 3, 0, 4], lead: ['palheta', 0.045, 1, 1], arp: ['dedilhado', 0.022, [0, 1, 2, 1, 2, 1]], bass: ['seis', 0.05], amb: ['fogo'], rev: 0.35 },
  arena_brutamontes: { bpm: 108, root: 45, mode: 'fri', prog: [0, 1, 0, 6], lead: ['metal', 0.045, 0, 1], bass: ['ost', 0.065, 'sawtooth'], dr: { k: 'x..x.x..', s: '....x...', an: 'x.......', v: 0.8 }, amb: ['fogo'], rev: 0.3 },
  fornalha: { bpm: 90, root: 41, mode: 'frd', prog: [0, 1, 0, 6], lead: ['palheta', 0.04, 1, 1], bass: ['ost', 0.06, 'triangle'], pad: ['saw', 0.016, 500], dr: { an: 'x...x.o.', k: 'x.......', v: 0.6 }, amb: ['lava', 'fogo'], rev: 0.35 },
  forja_eterna: { bpm: 76, root: 46, mode: 'har', prog: [0, 3, 4, 0], lead: ['metal', 0.035, 0, 1], pad: ['coro', 0.022], bass: ['longo', 0.055], dr: { an: 'x.......', v: 0.5 }, amb: ['fogo', 'lava'], rev: 0.45 },
  boca_minas: { bpm: 70, root: 41, mode: 'loc', prog: [0, 0, 1, 0], lead: ['caixinha', 0.03, 0, 2], bass: ['drone', 0.055], pad: ['saw', 0.014, 450], amb: ['engrenagem', 'pingos', 'lava'], rev: 0.55 },
  covil_cerbero: { bpm: 120, root: 41, mode: 'frd', prog: [0, 1, 0, 1], lead: ['metal', 0.04, 0, 1], arp: ['corda', 0.024, [0, 1, 2, 1, 0, 1, 2, 1], 2, 0], bass: ['ost', 0.07, 'sawtooth'], dr: { k: 'x.x.x.x.', tk: 'x.......', v: 0.75 }, amb: ['lava'], rev: 0.3 },
  /* --------------------------------------------------- planalto */
  planalto: { bpm: 72, root: 50, mode: 'mix', prog: [0, 6, 3, 0], lead: ['metal', 0.035, 0, 1], pad: ['saw', 0.018, 900], bass: ['longo', 0.055], dr: { fr: 'x.......', v: 0.6 }, amb: ['vento'], rev: 0.5 },
  parada_mercador: { bpm: 108, root: 50, mode: 'frd', prog: [0, 0, 1, 0], lead: ['palheta', 0.045, 1, 1], arp: ['dedilhado', 0.02, [0, 1, 2, 1, 0, 1, 2, 1]], bass: ['ost', 0.055, 'triangle'], dr: { fr: 'x..o..x.', sh: 'xxxxxxxx', v: 0.55 }, amb: ['vento'], rev: 0.3 },
  fenda_eclipse: { bpm: 50, root: 41, mode: 'loc', prog: [0, 1, 6, 0], lead: ['vidro', 0.035, 1, 2], bass: ['drone', 0.055], pad: ['coro', 0.024], amb: ['coro', 'vento'], rev: 0.75 },
  /* --------------------------------------------------- interiores e masmorras */
  templo: { bpm: 64, root: 45, mode: 'dor', prog: [0, 3, 0, 6], lead: ['flauta', 0.04, 1, 2], arp: ['harpa', 0.02, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['drone', 0.05], pad: ['tri', 0.02], amb: ['pingos', 'agua'], rev: 0.6 },
  trono_kael: { bpm: 72, root: 43, mode: 'har', prog: [0, 5, 4, 4], lead: ['metal', 0.045, 0, 1], pad: ['coro', 0.03], bass: ['longo', 0.065], dr: { tk: 'x...x...', v: 0.8 }, amb: ['fogo'], rev: 0.6 },
  cripta_nyth: { bpm: 56, root: 45, mode: 'loc', prog: [0, 1, 6, 1], lead: ['caixinha', 0.04, 1, 1], pad: ['coro', 0.022], bass: ['drone', 0.05], amb: ['pingos', 'coro'], rev: 0.7 },
  arquivo: { bpm: 60, root: 52, mode: 'dor', prog: [0, 3, 6, 4], lead: ['coro', 0.04, 0, 1], arp: ['harpa', 0.022, [0, 1, 2, 3, 2, 1, 0, 1]], bass: ['longo', 0.05], amb: ['paginas'], rev: 0.65 },
  vazio: { bpm: 44, root: 41, mode: 'loc', prog: [0, 1, 0, 4], lead: ['vidro', 0.035, 1, 2], bass: ['drone', 0.06], pad: ['saw', 0.016, 400], amb: ['coro', 'zumbido'], rev: 0.8, dly: 0.3 },
  origem: { bpm: 50, root: 46, mode: 'hun', prog: [0, 5, 1, 4], lead: ['coro', 0.04, 0, 1], bass: ['drone', 0.06], pad: ['vidro', 0.02], bell: [0.02, 0.5], amb: ['coro'], rev: 0.8 },
  minas: { bpm: 84, root: 40, mode: 'frd', prog: [0, 0, 1, 0], lead: ['caixinha', 0.03, 0, 2], bass: ['ost', 0.055, 'triangle'], dr: { an: 'o.......', k: 'x...x...', v: 0.55 }, amb: ['engrenagem', 'pingos'], rev: 0.55 },
  cripta: { bpm: 52, root: 43, mode: 'fri', prog: [0, 1, 6, 0], lead: ['coro', 0.035, 0, 1], bass: ['drone', 0.055], pad: ['saw', 0.014, 450], dr: { k: 'x.......', v: 0.5 }, amb: ['pingos', 'coro', 'corvos'], rev: 0.75 },
  catacumbas: { bpm: 62, root: 48, mode: 'har', prog: [0, 5, 3, 4], lead: ['caixinha', 0.04, 1, 1], arp: ['harpa', 0.02, [0, 1, 2, 1, 2, 1, 0, 1]], bass: ['drone', 0.05], amb: ['paginas', 'pingos'], rev: 0.7 },
  laboratorio: { bpm: 116, root: 49, mode: 'hun', prog: [0, 1, 0, 5], lead: ['vidro', 0.035, 1, 1], arp: ['quadrado', 0.022, [0, 1, 2, 3, 2, 1, 2, 3], 2, 1], bass: ['ost', 0.06, 'triangle'], dr: { k: 'x...x...', h: 'x.xxx.xx', v: 0.5 }, amb: ['zumbido', 'engrenagem'], rev: 0.4, dly: 0.3 },
};
TRACKS.combate_lenda = TRACKS.combate;
/* equalizacao de volume entre as faixas (medida por RMS) */
const TRACK_GAIN = {titulo: 0.84, cine: 1.11, fim: 0.7, combate: 1.2, chefe: 0.89, final: 0.8, arena: 1.09, floresta: 0.82, vila_raiz: 1.5, templo_porta: 1.26, portao_norte: 0.85, ruinas: 1.1, bosque: 0.91, cabana_cacadora: 1.5, clareira_cervo: 1.12, nyth: 1.62, cemiterio: 2.2, veu: 0.91, pantano: 0.7, ermida_ossian: 0.96, portao_cripta: 0.98, toca_matriarca: 1.47, ilyra: 1.04, patio_biblioteca: 1.08, arquivo_portao: 0.9, erynd: 1.19, observatorio: 1.07, praca_torres: 1.42, cordilheira: 1.08, mirante: 0.9, portal_laboratorio: 1.68, pico_colosso: 0.99, kael: 1.25, acampamento: 1.74, portao_cidadela: 0.78, campos: 0.74, fogueira_caidos: 1.57, arena_brutamontes: 1.65, fornalha: 1.5, forja_eterna: 0.94, boca_minas: 1.09, covil_cerbero: 2.2, planalto: 0.91, parada_mercador: 1.9, fenda_eclipse: 1.34, templo: 0.89, trono_kael: 0.9, cripta_nyth: 1.07, arquivo: 0.99, vazio: 0.85, origem: 0.76, minas: 1.82, cripta: 1.82, catacumbas: 1.01, laboratorio: 1.58, combate_lenda: 1.1};

const Music = {
  cur: null, pending: null,
  ready() { return !!Audio2.ctx; },
  init() {
    const c = Audio2.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.ratio.value = 4; this.comp.attack.value = 0.01; this.comp.release.value = 0.3;
    Audio2.mus.disconnect(); Audio2.mus.connect(this.comp); this.comp.connect(Audio2.master);
    // reverberacao (resposta ao impulso gerada)
    const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev = c.createConvolver(); this.rev.buffer = ir;
    const rg = c.createGain(); rg.gain.value = 0.9; this.rev.connect(rg); rg.connect(Audio2.mus);
    // eco
    this.dly = c.createDelay(1.5); this.dly.delayTime.value = 0.42;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const fb = c.createGain(); fb.gain.value = 0.32;
    this.dly.connect(lp); lp.connect(fb); fb.connect(this.dly); lp.connect(Audio2.mus);
  },
  play(id, fast) {
    if (!TRACKS[id]) id = 'floresta';
    this.pending = id;
    if (!this.ready()) return;
    if (!this.comp) this.init();
    if (this.cur && this.cur.id === id) return;
    const c = Audio2.ctx, now = c.currentTime;
    if (this.cur) {
      const o = this.cur; o.dead = true;
      o.bus.gain.cancelScheduledValues(now); o.bus.gain.setValueAtTime(o.bus.gain.value, now); o.bus.gain.linearRampToValueAtTime(0.0001, now + (fast ? 0.5 : 1.8));
      setTimeout(() => { for (const n of o.cont) { try { n.stop(); } catch (e) { /* ja parado */ } } try { o.bus.disconnect(); } catch (e) { /* */ } }, 2400);
    }
    const T = TRACKS[id];
    const bus = c.createGain(); bus.gain.setValueAtTime(0.0001, now); bus.gain.linearRampToValueAtTime(TRACK_GAIN[id] || 1, now + (fast ? 0.4 : 1.4));
    bus.connect(Audio2.mus);
    const sr = c.createGain(); sr.gain.value = T.rev || 0.3; bus.connect(sr); sr.connect(this.rev);
    if (T.dly) { const sd = c.createGain(); sd.gain.value = T.dly; bus.connect(sd); sd.connect(this.dly); }
    this.dly.delayTime.setValueAtTime(Math.min(1.4, (60 / T.bpm) * 1.5), now);
    this.cur = { id, T, bus, step: 0, nextT: now + 0.12, cont: [], mel: this.melodies(id, T) };
    for (const a of T.amb || []) this.ambStart(a);
  },
  /* ------------------------------------------------------------ composicao */
  rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; },
  phrase(T, rnd, startHi) {
    const bar = T.bar || 8, hold = T.hold || 1, bars = T.prog.length * hold;
    const R = bar === 6
      ? [[[0, 3], [3, 3]], [[0, 2], [2, 1], [3, 3]], [[0, 1], [1, 1], [2, 1], [3, 3]], [[0, 6]], [[0, 3], [3, 2], [5, 1]], [[0, 2], [2, 2], [4, 2]], [[0, 4], [4, 2]]]
      : [[[0, 2], [2, 2], [4, 3], [7, 1]], [[0, 3], [3, 1], [4, 4]], [[0, 1], [1, 1], [2, 2], [4, 2], [6, 2]], [[0, 4], [4, 2], [6, 2]], [[0, 2], [2, 1], [3, 1], [4, 4]], [[0, 6], [6, 2]], [[0, 8]], [[0, 2], [3, 2], [5, 3]], [[0, 3], [3, 3], [6, 2]]];
    const slow = T.bpm < 70;
    const notes = [];
    let p = startHi ? 4 + Math.floor(rnd() * 3) : Math.floor(rnd() * 3) * 2;
    const motif = R[Math.floor(rnd() * R.length)];
    for (let b = 0; b < bars; b++) {
      const deg = T.prog[Math.floor(b / hold)];
      let rh = (b % 2 === 0 && b < bars - 1) ? motif : R[Math.floor(rnd() * R.length)];
      if (slow && rh.length > 3 && rnd() < 0.6) rh = R[Math.floor(rnd() * R.length) % 3 + (bar === 6 ? 3 : 5)] || rh;
      if (b === bars - 1) rh = bar === 6 ? [[0, 3], [3, 3]] : [[0, 2], [2, 2], [4, 4]];
      rh.forEach(([s, d], i) => {
        if (i === 0) {
          const ct = [deg, deg + 2, deg + 4, deg + 7, deg - 3, deg + 9].filter((x) => x >= -2 && x <= 11);
          ct.sort((a, c) => Math.abs(a - p) - Math.abs(c - p));
          p = ct[rnd() < 0.7 ? 0 : 1];
        } else {
          const r = rnd();
          p += r < 0.38 ? -1 : r < 0.76 ? 1 : r < 0.86 ? -2 : r < 0.94 ? 2 : (rnd() < 0.5 ? 3 : -3);
          p = Math.max(-2, Math.min(11, p));
        }
        if (b === bars - 1 && i === rh.length - 1) p = Math.abs(p - 7) < Math.abs(p) ? 7 : 0;
        if (i > 0 && rnd() < 0.08 && b !== bars - 1) return; // respiro
        notes.push({ s: b * bar + s, d, p });
      });
    }
    return notes;
  },
  melodies(id, T) {
    const rnd = this.rng(this.hash(id));
    return { A: this.phrase(T, rnd, false), B: this.phrase(T, rnd, true) };
  },
  sn(T, deg) { const M = MODES[T.mode]; const o = Math.floor(deg / 7); return M[((deg % 7) + 7) % 7] + 12 * o; },
  /* ------------------------------------------------------------ agendamento */
  tick() {
    const S = this.cur; if (!S || S.dead || !this.ready()) return;
    const c = Audio2.ctx, T = S.T;
    const spb = 60 / T.bpm / 2, bar = T.bar || 8, hold = T.hold || 1, cycBars = T.prog.length * hold;
    while (S.nextT < c.currentTime + 0.3) {
      const t = S.nextT, s = S.step, bi = Math.floor(s / bar), sib = s % bar;
      const cyc = Math.floor(bi / cycBars), bic = bi % cycBars, deg = T.prog[Math.floor(bic / hold)];
      const root = T.root;
      const chord = [deg, deg + 2, deg + 4].map((d) => root + this.sn(T, d));
      const full = cyc >= 1;
      // pad
      if (T.pad && sib === 0 && bic % hold === 0) {
        const [w, v, cut] = T.pad, dur = spb * bar * hold + 0.4;
        if (w === 'coro' || w === 'vidro') for (const n of chord) this.ins(w, n, t, dur, v);
        else for (const n of chord) this.voice(n, t, dur, { w: w === 'saw' ? 'sawtooth' : w === 'tri' ? 'triangle' : 'sine', v, a: 0.7, r: 0.9, cut: cut || 1400, det: 7 });
      }
      // baixo
      if (T.bass) this.bass(T, chord[0] - 12, t, sib, bar, spb);
      // sinos de acento
      if (T.bell && sib === 0 && this.r() < T.bell[1]) this.ins('sino', chord[Math.floor(this.r() * 3)] + 24, t, 2.5, T.bell[0]);
      // arpejo
      if (T.arp && full) {
        const [ins, v, pat, rate, oct] = T.arp;
        const ct = [...chord, chord[0] + 12];
        const sub = rate === 2 ? 2 : 1;
        for (let k = 0; k < sub; k++) {
          const idx = pat[(sib * sub + k) % pat.length];
          if (idx === undefined || idx < 0) continue;
          this.ins(ins, ct[idx % ct.length] + 12 * (oct === undefined ? 1 : oct), t + k * spb / sub, spb * 1.6 / sub, v * (sib === 0 && k === 0 ? 1.15 : 0.9));
        }
      }
      // melodia
      if (T.lead && cyc >= 1) {
        const [ins, v, oct, every] = T.lead;
        const k = cyc - 1, form = every === 2 ? ['A', null, 'B', null] : ['A', 'A', 'B', 'A', null];
        const ph = form[k % form.length];
        if (ph) {
          const pos = bic * bar + sib;
          for (const n of S.mel[ph]) if (n.s === pos) this.ins(ins, root + 12 * (1 + (oct || 0)) + this.sn(T, n.p), t, n.d * spb * 0.95, v * (sib === 0 ? 1.08 : 1));
        }
      }
      // percussao
      if (T.dr && full) this.drums(T.dr, sib, bar, t, spb);
      // ambiente pontual
      for (const a of T.amb || []) this.ambStep(a, t, sib, chord);
      S.step++; S.nextT += spb;
    }
  },
  r() { return Math.random(); },
  bass(T, r, t, sib, bar, spb) {
    const [pat, v, w] = T.bass, wave = w || 'triangle';
    const B = (n, d, vv) => this.voice(n, t, d, { w: wave, v: vv || v, a: 0.02, r: 0.12, cut: 700 });
    if (pat === 'longo') { if (sib === 0) B(r, spb * bar); }
    else if (pat === 'pulso') { if (sib % (bar / 2) === 0) B(r, spb * bar / 2); }
    else if (pat === 'ost') { B(sib % 4 === 2 ? r + 12 : r, spb * 0.85, sib % 2 ? v * 0.7 : v); }
    else if (pat === 'anda') { if (sib % 2 === 0) B(r + [0, 7, 12, 7][(sib / 2) % 4], spb * 1.8); }
    else if (pat === 'valsa') { if (sib === 0) B(r, spb * 2); else if (sib === 2 || sib === 4) { B(r + 12 + this.sn(T, 2) - this.sn(T, 0), spb, v * 0.45); B(r + 19, spb, v * 0.35); } }
    else if (pat === 'seis') { if (sib === 0) B(r, spb * 3); else if (sib === 3) B(r + 7, spb * 3, v * 0.8); }
    else if (pat === 'drone') { if (sib === 0) { B(r - 12, spb * bar + 0.3, v); B(r - 5, spb * bar + 0.3, v * 0.5); } }
  },
  drums(D, sib, bar, t, spb) {
    const vv = (D.v || 1) * 0.9, at = (p) => { if (!p) return 0; const ch = p[sib % p.length]; return ch === 'x' ? 1 : ch === 'o' ? 0.55 : 0; };
    let a;
    if ((a = at(D.k))) this.kick(t, 0.32 * a * vv);
    if ((a = at(D.s))) this.snare(t, 0.12 * a * vv);
    if ((a = at(D.h))) Audio2.noiseHit(0.035, 8000, 0.035 * a * vv, 1, t, 'highpass', this.cur.bus);
    if ((a = at(D.sh))) Audio2.noiseHit(0.06, 5200, 0.04 * a * vv, 2.5, t, 'bandpass', this.cur.bus);
    if ((a = at(D.fr))) { Audio2.tone(150, 0.22, 'sine', 0.16 * a * vv, this.cur.bus, t, 95); Audio2.noiseHit(0.08, 420, 0.06 * a * vv, 1.2, t, 'bandpass', this.cur.bus); }
    if ((a = at(D.tk))) { Audio2.tone(78, 0.6, 'sine', 0.34 * a * vv, this.cur.bus, t, 46); Audio2.noiseHit(0.18, 260, 0.12 * a * vv, 0.8, t, 'lowpass', this.cur.bus); }
    if ((a = at(D.wb))) Audio2.tone(1150, 0.05, 'sine', 0.06 * a * vv, this.cur.bus, t, 1000);
    if ((a = at(D.an))) { for (const [f, g] of [[820, 1], [2140, 0.6], [3310, 0.4]]) Audio2.tone(f, 0.7, 'sine', 0.03 * g * a * vv, this.cur.bus, t); Audio2.noiseHit(0.04, 3500, 0.05 * a * vv, 2, t, 'bandpass', this.cur.bus); }
  },
  kick(t, v) { Audio2.tone(118, 0.2, 'sine', v, this.cur.bus, t, 42); },
  snare(t, v) { Audio2.noiseHit(0.16, 1900, v, 0.8, t, 'bandpass', this.cur.bus); Audio2.tone(190, 0.08, 'triangle', v * 0.5, this.cur.bus, t, 150); },
  /* ------------------------------------------------------------ instrumentos */
  voice(n, t, dur, o) {
    const c = Audio2.ctx, f = 440 * Math.pow(2, (n - 69) / 12);
    const g = c.createGain();
    let dst = g, fl = null;
    if (o.cut) {
      fl = c.createBiquadFilter(); fl.type = o.ft || 'lowpass'; fl.Q.value = o.q || 0.7;
      if (o.fe) { fl.frequency.setValueAtTime(o.cut * o.fe, t); fl.frequency.exponentialRampToValueAtTime(o.cut, t + (o.fd || 0.25)); } else fl.frequency.value = o.cut;
      fl.connect(g); dst = fl;
    }
    const oscs = [];
    const mk = (type, mult, det, vol) => {
      const os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(f * mult, t); if (det) os.detune.value = det;
      if (vol !== 1) { const gg = c.createGain(); gg.gain.value = vol; os.connect(gg); gg.connect(dst); } else os.connect(dst);
      oscs.push(os);
    };
    mk(o.w, 1, 0, 1);
    if (o.det) mk(o.w, 1, o.det, 1);
    for (const [type, mult, vol] of o.extra || []) mk(type, mult, 0, vol);
    const a = o.a || 0.01, end = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.v, t + a);
    if (o.perc) g.gain.exponentialRampToValueAtTime(0.0001, t + o.perc);
    else { g.gain.setValueAtTime(o.v, Math.max(t + a, end - (o.r || 0.1))); g.gain.linearRampToValueAtTime(0.0001, end + (o.r || 0.1)); }
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vibF || 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * o.vib, t + 0.35);
      l.connect(lg); for (const os of oscs) lg.connect(os.frequency); oscs.push(l);
    }
    g.connect(this.cur.bus);
    const stop = (o.perc ? t + o.perc : end + (o.r || 0.1)) + 0.05;
    for (const os of oscs) { os.start(t); os.stop(stop); }
  },
  ins(name, n, t, dur, v) {
    switch (name) {
      case 'flauta': this.voice(n, t, dur, { w: 'sine', v, a: 0.06, r: 0.15, vib: 0.007, extra: [['triangle', 2, 0.12]] }); break;
      case 'harpa': this.voice(n, t, dur, { w: 'triangle', v, perc: 1.4, extra: [['sine', 2, 0.3]] }); break;
      case 'dedilhado': this.voice(n, t, dur, { w: 'triangle', v, perc: 0.7, cut: 2600 }); break;
      case 'alaude': this.voice(n, t, dur, { w: 'sawtooth', v: v * 0.7, perc: 0.9, cut: 1400, fe: 2.6, fd: 0.18, q: 2 }); break;
      case 'corda': this.voice(n, t, dur, { w: 'sawtooth', v: v * 0.7, perc: Math.max(0.25, dur * 1.2), cut: 1800, fe: 2, fd: 0.12 }); break;
      case 'palheta': this.voice(n, t, dur, { w: 'square', v: v * 0.55, a: 0.04, r: 0.12, cut: 1500, q: 3, vib: 0.005 }); break;
      case 'metal': this.voice(n, t, dur, { w: 'sawtooth', v: v * 0.75, a: 0.05, r: 0.2, cut: 1300, fe: 0.35, fd: 0.2, det: 6 }); break;
      case 'coro': this.voice(n, t, dur, { w: 'sawtooth', v: v * 0.6, a: 0.45, r: 0.6, cut: 1100, ft: 'lowpass', det: 9, vib: 0.004, vibF: 4.5 }); break;
      case 'vidro': this.voice(n, t, dur, { w: 'sine', v, a: 0.02, perc: Math.max(1.2, dur * 1.5), extra: [['sine', 3.01, 0.18], ['sine', 2, 0.25]] }); break;
      case 'caixinha': this.voice(n + 12, t, dur, { w: 'sine', v, perc: 1.1, extra: [['sine', 4, 0.22], ['triangle', 2, 0.15]] }); break;
      case 'sino': this.voice(n, t, dur, { w: 'sine', v, perc: 2.6, extra: [['sine', 2.76, 0.38], ['sine', 5.4, 0.12]] }); break;
      case 'quadrado': this.voice(n, t, dur, { w: 'square', v: v * 0.6, perc: Math.max(0.12, dur), cut: 2200 }); break;
      default: this.voice(n, t, dur, { w: 'triangle', v, perc: 0.8 });
    }
  },
  /* ------------------------------------------------------------ ambiente */
  noiseSrc() { const c = Audio2.ctx, s = c.createBufferSource(); s.buffer = Audio2.noise; s.loop = true; return s; },
  ambStart(a) {
    const c = Audio2.ctx, S = this.cur, now = c.currentTime;
    const keep = (...n) => S.cont.push(...n);
    if (a === 'vento' || a === 'agua' || a === 'lava' || a === 'fogo') {
      const s = this.noiseSrc(), f = c.createBiquadFilter(), g = c.createGain();
      const cfg = { vento: ['bandpass', 520, 0.9, 0.05], agua: ['bandpass', 1900, 0.5, 0.018], lava: ['lowpass', 170, 0.7, 0.07], fogo: ['lowpass', 380, 0.7, 0.012] }[a];
      f.type = cfg[0]; f.frequency.value = cfg[1]; f.Q.value = cfg[2]; g.gain.value = cfg[3];
      s.connect(f); f.connect(g); g.connect(S.bus);
      if (a === 'vento') {
        const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.07; lg.gain.value = 320; l.connect(lg); lg.connect(f.frequency);
        const l2 = c.createOscillator(), lg2 = c.createGain(); l2.frequency.value = 0.13; lg2.gain.value = 0.025; l2.connect(lg2); lg2.connect(g.gain);
        l.start(now); l2.start(now); keep(l, l2);
      }
      s.start(now, Math.random()); keep(s);
    } else if (a === 'zumbido') {
      const T = S.T, g = c.createGain(); g.gain.value = 0.018;
      const t1 = c.createOscillator(), t2 = c.createOscillator(); t1.type = 'sine'; t2.type = 'sine';
      t1.frequency.value = 440 * Math.pow(2, (T.root - 24 - 69) / 12); t2.frequency.value = t1.frequency.value * 1.5; t2.detune.value = 5;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 3.1; lg.gain.value = 0.008; l.connect(lg); lg.connect(g.gain);
      t1.connect(g); t2.connect(g); g.connect(S.bus); t1.start(now); t2.start(now); l.start(now); keep(t1, t2, l);
    }
  },
  ambStep(a, t, sib, chord) {
    const bus = this.cur.bus, r = this.r();
    switch (a) {
      case 'passaros': if (r < 0.05) { const f = 2600 + this.r() * 1800, n = 2 + Math.floor(this.r() * 3); for (let i = 0; i < n; i++) Audio2.tone(f * (1 + i * 0.04), 0.07, 'sine', 0.012, bus, t + i * 0.09, f * 1.35); } break;
      case 'pingos': if (r < 0.05) Audio2.tone(1400 + this.r() * 1300, 0.07, 'sine', 0.02, bus, t, 2600 + this.r() * 900); break;
      case 'agua': if (r < 0.03) Audio2.tone(700 + this.r() * 600, 0.06, 'sine', 0.012, bus, t, 1400); break;
      case 'grilos': if ((sib === 0 || sib === 4) && r < 0.7) for (let i = 0; i < 3; i++) Audio2.tone(4300, 0.03, 'sine', 0.008, bus, t + i * 0.05); break;
      case 'corvos': if (r < 0.008) for (let i = 0; i < 2; i++) Audio2.tone(560, 0.17, 'sawtooth', 0.012, bus, t + i * 0.26, 380); break;
      case 'sinos': if (r < 0.02) this.ins('sino', chord[Math.floor(this.r() * 3)] + 24, t, 3, 0.012); break;
      case 'fogo': if (r < 0.3) Audio2.noiseHit(0.02, 2500 + this.r() * 3000, 0.01 + this.r() * 0.025, 3, t + this.r() * 0.1, 'bandpass', bus); break;
      case 'lava': if (r < 0.04) Audio2.tone(80 + this.r() * 40, 0.14, 'sine', 0.05, bus, t, 210 + this.r() * 80); break;
      case 'engrenagem': Audio2.tone(sib % 2 ? 1400 : 1800, 0.02, 'square', 0.006, bus, t); break;
      case 'coro': if (r < 0.012) this.voice(chord[Math.floor(this.r() * 3)] + 12, t, 2.6, { w: 'sine', v: 0.02, a: 0.8, r: 1.2, vib: 0.006, extra: [['sine', 2, 0.2]] }); break;
      case 'paginas': if (r < 0.02) Audio2.noiseHit(0.22, 3200, 0.014, 0.8, t, 'bandpass', bus); break;
      default: break;
    }
  },
};

/* =====================================================================
   Dados do jogo: itens, armas, inimigos, missoes, dialogos, textos.
   ===================================================================== */
const ITEMS = {
  espada_andarilho: { nome: __L("Espada do Andarilho"), tipo: 'arma', icon: 'espada_andarilho', arma: 'espada', desc: __L("Lâmina gasta, mas equilibrada. Golpes rápidos em combo de três.") },
  machado_mao: { nome: __L("Machado de Raiz"), tipo: 'arma', icon: 'machado_mao', arma: 'machado', desc: __L("Pesado e lento. Cada golpe empurra o inimigo para longe.") },
  arco_curto: { nome: __L("Arco do Avô de Tobin"), tipo: 'arma', icon: 'arco_curto', arma: 'arco', desc: __L("Dispara flechas. O ataque pesado carrega uma flecha que atravessa inimigos.") },
  cajado_carvalho: { nome: __L("Cajado de Carvalho Vivo"), tipo: 'arma', icon: 'cajado_carvalho', arma: 'cajado', desc: __L("Golpes curtos. O ataque pesado gasta energia para liberar uma explosão arcana. Regenera energia mais rápido.") },
  capuz_andarilho: { nome: __L("Capuz do Andarilho"), tipo: 'armadura', icon: 'capuz_andarilho', def: 4, lut: null, desc: __L("As roupas com que você acordou. Ninguém sabe de onde vieram.") },
  manto_veyra: { nome: __L("Manto de Veyra"), tipo: 'armadura', icon: 'armadura_casca', def: 9, lut: 'veyra', desc: __L("Tecido de folhas vivas. Defesa maior e cor da floresta.") },
  manto_vazio: { nome: __L("Manto do Vazio"), tipo: 'armadura', icon: 'manto_nyth', def: 6, lut: 'vazio', crit: 0.06, desc: __L("Costurado com escuridão. Menos defesa, mais chance de crítico.") },
  amuleto_vida: { nome: __L("Amuleto da Vida"), tipo: 'amuleto', icon: 'amuleto_vida', regen: 1.2, desc: __L("Presente de Maelis. Regenera vida lentamente.") },
  medalhao: { nome: __L("Medalhão do Avô"), tipo: 'amuleto', icon: 'medalhao', crit: 0.1, desc: __L("Viu o Primeiro Eclipse. Aumenta a chance de crítico. Tobin o procura.") },
  ervas: { nome: __L("Ervas de Veyra"), tipo: 'consumivel', icon: 'ervas', heal: 25, desc: __L("Recupera 25 de vida.") },
  pao: { nome: __L("Pão da Vila"), tipo: 'consumivel', icon: 'pao', heal: 15, stam: 40, desc: __L("Recupera 15 de vida e fôlego.") },
  bomba_fogo: { nome: __L("Bomba de Fogo"), tipo: 'consumivel', icon: 'bomba_fogo', bomb: 40, desc: __L("Explode à sua frente (40 de dano em área).") },
  fragmento_frasco: { nome: __L("Fragmento de Frasco"), tipo: 'consumivel', icon: 'elixir_origem', flaskUp: true, desc: __L("Use para ganhar uma carga extra de Frasco da Origem.") },
  osso: { nome: __L("Osso Antigo"), tipo: 'material', icon: 'osso', desc: __L("Material para aprimorar armas no Lume.") },
  couro: { nome: __L("Couro Corrompido"), tipo: 'material', icon: 'couro', desc: __L("Material para aprimorar armas no Lume.") },
  seiva_viva: { nome: __L("Seiva Viva"), tipo: 'material', icon: 'seiva_viva', desc: __L("Material raro para aprimoramentos avançados.") },
  essencia_vazio: { nome: __L("Essência do Vazio"), tipo: 'material', icon: 'essencia_vazio', desc: __L("Resto de uma criatura do Vazio. Material raro.") },
  fragmento_sombrio: { nome: __L("Fragmento Sombrio"), tipo: 'material', icon: 'fragmento_sombrio', desc: __L("Eco cristalizado. Material de aprimoramento.") },
  semente_raiz: { nome: __L("Semente da Raiz"), tipo: 'missao', icon: 'seiva_viva', desc: __L("O coração de Veyra. Maelis precisa dela.") },
  coroa_partida: { nome: __L("Coroa Partida"), tipo: 'missao', icon: 'coroa_partida', desc: __L("A coroa do Guardião Sem Nome. Parece pequena demais para ele... e do tamanho certo para você.") },
  fragmento_vida: { nome: __L("Fragmento da Vida"), tipo: 'missao', icon: 'fragmento_vida', desc: __L("Um dos cinco pedaços da Origem. Pulsa no ritmo do seu coração.") },
};

const WEAPONS = {
  espada: { pre: 'sword', dmg: 13, stam: 12, range: 30, arc: 2.3, kb: 70, combo: ['attack_1', 'attack_2', 'attack_3'], hit: [0.3, 0.62], fx: 'golpe_arco',
    heavy: { kind: 'spin', dmg: 21, stam: 28, r: 38, hit: [0.36, 0.75], fx: 'golpe_pesado' } },
  machado: { pre: 'axe', dmg: 23, stam: 19, range: 32, arc: 2.1, kb: 140, combo: ['attack_1', 'attack_2'], hit: [0.38, 0.62], fx: 'golpe_machado',
    heavy: { kind: 'slam', dmg: 38, stam: 36, r: 42, off: 18, hit: [0.5, 0.66], fx: 'rachadura_chao' } },
  arco: { pre: 'bow', dmg: 11, stam: 9, ranged: true, combo: ['attack_1', 'attack_2'], release: [0.7, 0.62], speed: 300,
    heavy: { kind: 'arrow', dmg: 28, stam: 22, pierce: true, speed: 360, release: 0.72 } },
  cajado: { pre: 'staff', dmg: 9, stam: 10, range: 34, arc: 1.4, kb: 60, combo: ['attack_1', 'attack_2'], hit: [0.4, 0.66], fx: 'estocada', energyRegen: 1.6,
    heavy: { kind: 'burst', dmg: 27, stam: 16, energy: 14, r: 34, off: 36, hit: [0.55, 0.7], fx: 'explosao_arcana' } },
};
const UPGRADE_COST = [
  { ecos: 60, mats: { osso: 2 } },
  { ecos: 120, mats: { osso: 3, couro: 2 } },
  { ecos: 220, mats: { seiva_viva: 2, essencia_vazio: 2, fragmento_sombrio: 1 } },
];

const ENEMY_DEFS = {
  brotolhado: { nome: __L("Brotolhado"), hp: 28, dmg: 9, speed: 42, r: 6, sight: 110, kind: 'lunge', range: 26, windup: 0.42, active: 0.26, recover: 0.55, lunge: 135, ecos: 12, poise: 0,
    drops: [['ervas', 0.12], ['seiva_viva', 0.06]] },
  cria_do_vazio: { nome: __L("Cria do Vazio"), hp: 40, dmg: 11, speed: 34, r: 7, sight: 100, kind: 'melee', range: 22, windup: 0.5, active: 0.2, recover: 0.6, ecos: 16, poise: 0,
    drops: [['essencia_vazio', 0.25]] },
  sombra_errante: { nome: __L("Sombra Errante"), hp: 32, dmg: 10, speed: 38, r: 6, sight: 140, kind: 'ranged', range: 120, keep: 80, windup: 0.6, active: 0.1, recover: 0.8, proj: 'projetil_espectral', pspeed: 115, ecos: 18, poise: 0, float: true,
    drops: [['fragmento_sombrio', 0.35]] },
  cervo_corrompido: { nome: __L("Cervo Corrompido"), hp: 85, dmg: 17, speed: 48, r: 9, sight: 130, kind: 'charge', range: 120, melee: 26, windup: 0.7, active: 0.55, recover: 0.9, charge: 190, ecos: 35, poise: 1,
    drops: [['couro', 0.6], ['osso', 0.45]] },
  guardiao_casca: { nome: __L("Guardião de Casca"), hp: 280, dmg: 24, speed: 30, r: 12, sight: 160, kind: 'mini', range: 38, windup: 0.8, active: 0.2, recover: 1.0, ecos: 160, poise: 3, mini: true,
    drops: [['osso', 1], ['seiva_viva', 1]] },
};


const QUESTS = {
  raizes: { titulo: __L("Raízes do Esquecimento"), principal: true, passos: [
    __L("Siga para o norte e deixe as Ruínas do Despertar."),
    __L("Procure alguém na Vila Raiz, a nordeste da floresta."),
    __L("Entre no Templo Natural (penhasco a oeste) e recupere a Semente da Raiz."),
    __L("Leve a Semente da Raiz à Anciã Maelis."),
    __L("Atravesse o portão norte até o Coração das Ruínas."),
    __L("Derrote o Guardião Sem Nome."),
    __L("O Guardião descansa. Veyra está livre.")] },
  medalhao: { titulo: __L("O Medalhão de Tobin"), principal: false, passos: [
    __L("Encontre o medalhão do avô de Tobin perto do lago, a sudeste da floresta."),
    __L("Leve o medalhão a Tobin — ou fique com ele."),
    __L("Concluída.")] },
};

const LORE = {
  lore_tabua_ruinas: [__L("Tábua rúnica"), __L("“Antes dos cinco, havia um. Antes do nome, havia a Origem. Quem a partiu carregará a marca até costurá-la de volta.”")],
  lore_templo_porta: [__L("Inscrição em raízes"), __L("“Somente a marca do Eclipse abre o que Veyra fechou.”")],
  lore_templo: [__L("Tábua do templo"), __L("“O Guardião de Casca dorme sobre a Semente. Ele não distingue ladrão de salvador — apenas protege.”")],
};

const HINTS = {
  tut_mover: { keys: __L("Mover: WASD / setas · Esquiva: Espaço (segure para correr) · Dash: Shift"), touch: __L("Arraste do lado esquerdo para mover · ESQ esquiva (segure para correr)") },
  tut_lume: { keys: __L("Lume da Origem: aperte E para descansar, salvar e subir de nível"), touch: __L("Lume da Origem: toque em USAR para descansar, salvar e subir de nível") },
  tut_combate: { keys: __L("Atacar: J (combo) · Pesado: K · Bloquear: segure L · Raio Arcano: U · Frasco: Q · Menu: Esc"), touch: __L("ATQ ataca em combo · PES golpe pesado · BLQ bloqueia · ✦ Raio Arcano · frasco cura") },
};

const INTRO = [
  __L("Antes de tudo, havia a Origem: uma única realidade em que Vida, Força, Sombras, Memória e Conhecimento eram uma coisa só."),
  __L("Algo a partiu. Dos pedaços nasceram cinco reinos — Veyra, Kael, Nyth, Ilyra e Erynd."),
  __L("Séculos depois veio o Primeiro Eclipse. O Vazio começou a devorar memórias, e as criaturas esqueceram quem eram."),
  __L("Nas ruínas onde a Origem foi dividida, alguém desperta. Não lembra o próprio nome. Só sabe que a marca no braço arde."),
];

const PROP_COLLIDERS = {
  carvalho: { r: 6 }, carvalho_frutos: { r: 6 }, pinheiro: { r: 5 }, arvore_ancestral: { r: 13 }, arvore_morta: { r: 5 },
  pilar: { r: 7 }, pilar_quebrado: { r: 7 }, estatua_sem_cabeca: { r: 9 }, coluna_caida: { rect: [-14, -6, 28, 8] },
  arco_ruina: { multi: [[-12, 0, 5], [12, 0, 5]] }, rocha: { r: 7 }, pedregulho: { r: 12 }, rocha_pequena: { r: 4 },
  cabana: { rect: [-24, -22, 48, 22] }, poco: { r: 9 }, cerca: { rect: [-14, -3, 28, 4] }, menir_vinhas: { r: 6 },
  tronco_caido: { rect: [-16, -5, 32, 7] }, toco: { r: 6 }, entulho: { r: 7 }, tabua_runica: { rect: [-7, -4, 14, 5] },
  poste_lampiao: { r: 3 }, cristal_vazio: { r: 6 }, arbusto: { r: 6 }, arbusto_bagas: { r: 6 }, lume_da_origem: { r: 10 },
  arco_raizes: { multi: [[-14, 0, 5], [14, 0, 5]] },
};

/* =====================================================================
   Dados dos Capitulos II-V: itens, inimigos, chefes, missoes, capitulos.
   ===================================================================== */
Object.assign(ITEMS, {
  // armas
  machado_cinzas: { nome: __L("Machado das Cinzas"), tipo: 'arma', icon: 'machado_cinzas', arma: 'machado', mult: 1.3, desc: __L("Forjado nas brasas de Kael e ainda morno. +30% de dano.") },
  lamina_eclipse: { nome: __L("Lâmina do Eclipse"), tipo: 'arma', icon: 'lamina_eclipse', arma: 'espada', mult: 1.3, crit: 0.05, desc: __L("Corta como se a luz tivesse fio. +30% de dano e +5% de crítico.") },
  cajado_arcano: { nome: __L("Cajado Arcano de Ilyra"), tipo: 'arma', icon: 'cajado_arcano', arma: 'cajado', mult: 1.4, desc: __L("Escreve no ar enquanto golpeia. +40% de dano.") },
  arco_eclipse: { nome: __L("Arco do Eclipse"), tipo: 'arma', icon: 'arco_eclipse', arma: 'arco', mult: 1.4, desc: __L("Flechas que deixam um rastro de crepúsculo. +40% de dano.") },
  montante: { nome: __L("Montante de Varra"), tipo: 'arma', icon: 'montante', arma: 'espada', mult: 1.2, desc: __L("A espada de um capitão que não desertou. +20% de dano.") },
  // armaduras
  placa_kael: { nome: __L("Placa de Kael"), tipo: 'armadura', icon: 'placa_kael', def: 15, lut: 'kael', desc: __L("Armadura de um capitão caído. Muito resistente.") },
  veste_nyth: { nome: __L("Veste do Véu"), tipo: 'armadura', icon: 'manto_nyth', def: 10, lut: 'nyth', crit: 0.08, desc: __L("Tecida com névoa de Nyth. +8% de crítico.") },
  tunica_ilyra: { nome: __L("Túnica de Ilyra"), tipo: 'armadura', icon: 'tunica_ilyra', def: 12, lut: 'ilyra', eregen: 0.6, desc: __L("Bordada com palavras de calma. Energia regenera 60% mais rápido.") },
  robe_erynd: { nome: __L("Robe de Erynd"), tipo: 'armadura', icon: 'robe_erynd', def: 17, lut: 'erynd', energy: 15, desc: __L("Fios de latão e runas. Defesa alta e +15 de energia.") },
  // amuletos
  amuleto_forca: { nome: __L("Amuleto da Força"), tipo: 'amuleto', icon: 'amuleto_forca', dmg: 0.12, desc: __L("+12% de dano com armas.") },
  amuleto_sombras: { nome: __L("Amuleto das Sombras"), tipo: 'amuleto', icon: 'amuleto_sombras', crit: 0.12, desc: __L("+12% de chance de crítico.") },
  amuleto_memoria: { nome: __L("Amuleto da Memória"), tipo: 'amuleto', icon: 'amuleto_memoria', eregen: 1.0, regen: 0.6, desc: __L("Energia regenera o dobro e a vida se recupera devagar.") },
  amuleto_conhecimento: { nome: __L("Amuleto do Conhecimento"), tipo: 'amuleto', icon: 'amuleto_conhecimento', energy: 25, bolt: 0.3, desc: __L("+25 de energia e Raio Arcano 30% mais forte.") },
  urna_cinzas: { nome: __L("Urna das Cinzas Reais"), tipo: 'amuleto', icon: 'urna_cinzas_reais', dmg: 0.2, desc: __L("As cinzas da Rainha. Ainda queimam por Kael. +20% de dano.") },
  eco_aprisionado: { nome: __L("Eco Aprisionado"), tipo: 'amuleto', icon: 'eco_aprisionado', crit: 0.15, energy: 10, desc: __L("Mil vozes de Nyth presas num cristal. +15% de crítico e +10 de energia.") },
  // consumiveis
  frasco_energia: { nome: __L("Frasco de Energia"), tipo: 'consumivel', icon: 'frasco_energia', energyUp: 40, desc: __L("Recupera 40 de energia.") },
  pergaminho_magia: { nome: __L("Pergaminho de Fogo"), tipo: 'consumivel', icon: 'pergaminho_magia', bomb: 70, desc: __L("Explosão arcana à sua frente (70 de dano em área).") },
  // materiais
  minerio_ferro: { nome: __L("Minério de Ferro"), tipo: 'material', icon: 'minerio_ferro', desc: __L("Ferro das minas de Kael. Material de aprimoramento.") },
  brasa_eterna: { nome: __L("Brasa Eterna"), tipo: 'material', icon: 'brasa_eterna', desc: __L("Uma brasa que nunca apaga. Material raro.") },
  pena_espectral: { nome: __L("Pena Espectral"), tipo: 'material', icon: 'pena_espectral', desc: __L("Leve como um nome esquecido. Material de aprimoramento.") },
  tinta_memoria: { nome: __L("Tinta da Memória"), tipo: 'material', icon: 'tinta_memoria', desc: __L("Tinta que lembra o que escreveu. Material raro.") },
  cristal_arcano: { nome: __L("Cristal Arcano"), tipo: 'material', icon: 'cristal_arcano', desc: __L("Energia pura de Erynd. Material de aprimoramento.") },
  ouro_bruto: { nome: __L("Ouro Bruto"), tipo: 'material', icon: 'ouro_bruto', desc: __L("Ouro da Origem. Material raríssimo.") },
  // missao
  selo_kael: { nome: __L("Selo da Cidadela"), tipo: 'missao', icon: 'escudo_kael', desc: __L("O selo de ferro que abre o portão da Cidadela de Kael.") },
  nucleo_arcano: { nome: __L("Núcleo Arcano"), tipo: 'missao', icon: 'cristal_arcano', desc: __L("O coração do portal de Erynd. Pulsa como algo vivo.") },
  pagina_em_branco: { nome: __L("Página do Nome"), tipo: 'missao', icon: 'pagina_em_branco', desc: __L("Parecia em branco. Agora há um nome nela: JYNWARTH.") },
  // fragmentos
  fragmento_forca: { nome: __L("Fragmento da Força"), tipo: 'missao', icon: 'fragmento_forca', desc: __L("O segundo pedaço da Origem. Enquanto o carrega: +10% de dano.") },
  fragmento_sombras: { nome: __L("Fragmento das Sombras"), tipo: 'missao', icon: 'fragmento_sombras', desc: __L("O terceiro pedaço da Origem. Enquanto o carrega: +5% de crítico.") },
  fragmento_memoria: { nome: __L("Fragmento da Memória"), tipo: 'missao', icon: 'fragmento_memoria', desc: __L("O quarto pedaço da Origem. Enquanto o carrega: +15 de energia.") },
  fragmento_conhecimento: { nome: __L("Fragmento do Conhecimento"), tipo: 'missao', icon: 'fragmento_conhecimento', desc: __L("O quinto pedaço da Origem. Enquanto o carrega: Raio Arcano 40% mais forte.") },
  coracao_origem: { nome: __L("Coração da Origem"), tipo: 'missao', icon: 'coracao_da_origem', desc: __L("Tudo o que era um, cabendo na palma da mão.") },
});
ITEMS.fragmento_vida.desc = __L("O primeiro pedaço da Origem. Enquanto o carrega: +20 de vida máxima.");

UPGRADE_COST.push(
  { ecos: 360, mats: { minerio_ferro: 3, brasa_eterna: 1 } },
  { ecos: 540, mats: { pena_espectral: 2, tinta_memoria: 2 } },
  { ecos: 780, mats: { cristal_arcano: 3, ouro_bruto: 1 } },
);

Object.assign(ENEMY_DEFS, {
  soldado_cinzas: { nome: __L("Soldado de Cinzas"), hp: 52, dmg: 13, speed: 40, r: 7, sight: 125, kind: 'melee', range: 34, arc: 1.1, step: 80, windup: 0.5, active: 0.2, recover: 0.6, ecos: 24, poise: 1, bar: 42,
    drops: [['minerio_ferro', 0.22], ['osso', 0.15]] },
  cao_de_ferro: { nome: __L("Cão de Ferro"), hp: 36, dmg: 11, speed: 66, r: 7, sight: 135, kind: 'lunge', range: 36, windup: 0.34, active: 0.24, recover: 0.5, lunge: 190, ecos: 20, poise: 0, bar: 30,
    drops: [['couro', 0.2], ['minerio_ferro', 0.12]] },
  cavaleiro_cerco: { nome: __L("Cavaleiro de Cerco"), hp: 560, dmg: 28, speed: 32, r: 12, sight: 170, kind: 'mini', moves: ['smash', 'claw', 'smash'], range: 40, windup: 0.8, active: 0.2, recover: 0.95, ecos: 340, poise: 4, mini: true,
    drops: [['minerio_ferro', 1], ['brasa_eterna', 1]] },
  mimico_oco: { nome: __L("Mímico Oco"), hp: 64, dmg: 15, speed: 46, r: 7, sight: 115, kind: 'lunge', range: 42, windup: 0.55, active: 0.3, recover: 0.6, lunge: 175, ecos: 32, poise: 1, bar: 44,
    drops: [['pena_espectral', 0.22], ['fragmento_sombrio', 0.2]] },
  espreitador_velado: { nome: __L("Espreitador Velado"), hp: 600, dmg: 24, speed: 54, r: 11, sight: 170, kind: 'mini', moves: ['claw', 'dash', 'claw'], range: 38, windup: 0.55, active: 0.3, recover: 0.7, lunge: 240, ecos: 420, poise: 4, mini: true,
    drops: [['pena_espectral', 2], ['fragmento_sombrio', 1]] },
  tomo_animado: { nome: __L("Tomo Animado"), hp: 40, dmg: 13, speed: 40, r: 6, sight: 145, kind: 'ranged', range: 130, keep: 90, windup: 0.55, active: 0.1, recover: 0.9, proj: 'pagina_cortante', pspeed: 125, spread: 3, ecos: 30, poise: 0, float: true, bar: 28,
    drops: [['tinta_memoria', 0.15], ['pena_espectral', 0.15]] },
  espectro_tinta: { nome: __L("Espectro de Tinta"), hp: 70, dmg: 17, speed: 48, r: 7, sight: 125, kind: 'lunge', range: 40, windup: 0.5, active: 0.3, recover: 0.6, lunge: 180, ecos: 36, poise: 1, float: true, bar: 44,
    drops: [['tinta_memoria', 0.25]] },
  guardiao_arquivo: { nome: __L("Guardião do Arquivo"), hp: 680, dmg: 30, speed: 30, r: 12, sight: 170, kind: 'mini', moves: ['smash', 'claw'], range: 42, windup: 0.8, active: 0.2, recover: 0.9, ecos: 520, poise: 4, mini: true,
    drops: [['tinta_memoria', 2], ['ouro_bruto', 1]] },
  sentinela_runica: { nome: __L("Sentinela Rúnica"), hp: 48, dmg: 15, speed: 36, r: 6, sight: 160, kind: 'ranged', range: 150, keep: 100, windup: 0.6, active: 0.1, recover: 0.8, proj: 'projetil_arcano', pspeed: 150, ecos: 36, poise: 0, float: true, bar: 30,
    drops: [['cristal_arcano', 0.22]] },
  arcanista_renegado: { nome: __L("Arcanista Renegado"), hp: 80, dmg: 16, speed: 42, r: 7, sight: 150, kind: 'ranged', range: 140, keep: 95, windup: 0.7, active: 0.1, recover: 0.9, proj: 'orbe_arcano', pspeed: 120, spread: 3, blink: true, ecos: 44, poise: 1, bar: 44,
    drops: [['cristal_arcano', 0.3], ['frasco_energia', 0.1]] },
  golem_latao: { nome: __L("Golem de Latão"), hp: 820, dmg: 34, speed: 30, r: 13, sight: 180, kind: 'mini', moves: ['smash', 'claw', 'smash'], range: 44, windup: 0.75, active: 0.2, recover: 0.85, ecos: 640, poise: 5, mini: true,
    drops: [['cristal_arcano', 2], ['ouro_bruto', 1]] },
});
ENEMY_DEFS.cervo_corrompido.bar = 40;

const BOSSES = {
  guardiao_sem_nome: { nome: __L("O Guardião Sem Nome"), sub: __L("Sentinela das Ruínas da Origem"), hp: 720, r: 15, ecos: 500, flag: 'guardiao_derrotado', phases: [0.5], idle: 'p1_idle', dirs: 4, nameY: 70 },
  rainha_das_cinzas: { nome: __L("A Rainha das Cinzas"), sub: __L("Soberana Queimada de Kael"), hp: 1050, r: 14, ecos: 900, flag: 'rainha_derrotada', phases: [0.5], idle: 'p1_idle', dirs: 4, nameY: 74 },
  devorador_de_ecos: { nome: __L("O Devorador de Ecos"), sub: __L("A Fome de Nyth"), hp: 1150, r: 17, ecos: 1300, flag: 'devorador_derrotado', phases: [0.5], idle: 'p1_idle', dirs: 4, nameY: 60 },
  bibliotecario: { nome: __L("O Bibliotecário"), sub: __L("Guardião do Arquivo dos Nomes"), hp: 1100, r: 13, ecos: 1700, flag: 'bibliotecario_derrotado', phases: [0.5], idle: 'p1_idle', dirs: 4, nameY: 76 },
  a_origem: { nome: __L("A Origem"), sub: __L("Tudo o que Era Um"), hp: 1800, r: 20, ecos: 0, flag: 'origem_derrotada', phases: [0.66, 0.33], idle: 'p1_idle', dirs: 1, nameY: 120 },
};
const BOSS_DEF = BOSSES.guardiao_sem_nome;

Object.assign(QUESTS, {
  cinzas: { titulo: __L("Reino das Cinzas"), principal: true, cap: 2, passos: [
    __L("Encontre a Capitã Varra no acampamento de Kael."),
    __L("Derrote o Cavaleiro de Cerco na forja, a leste, e tome o Selo da Cidadela."),
    __L("Use o Selo no portão da Cidadela, ao norte."),
    __L("Derrote a Rainha das Cinzas no Salão do Trono."),
    __L("Kael parou de marchar.")] },
  sombras: { titulo: __L("Onde as Sombras Lembram"), principal: true, cap: 3, passos: [
    __L("Fale com a Irmã Velada, perto do Lume do cemitério."),
    __L("Recupere os três Ecos Perdidos espalhados por Nyth."),
    __L("Volte à Irmã Velada para rasgar o Véu."),
    __L("Desça à Cripta dos Ecos e enfrente o Devorador."),
    __L("Nyth voltou a lembrar.")] },
  biblioteca: { titulo: __L("Biblioteca dos Mortos"), principal: true, cap: 4, passos: [
    __L("Procure o Escriba Odren na entrada da Biblioteca."),
    __L("Acenda os três Atris da Lembrança."),
    __L("Entre no Arquivo dos Nomes e enfrente o Bibliotecário."),
    __L("O Arquivo dos Nomes foi aberto.")] },
  caminho: { titulo: __L("Torres de Erynd"), principal: true, cap: 5, passos: [
    __L("Encontre a Arquimaga Ione no alto das Torres de Erynd."),
    __L("Derrote o Golem de Latão no laboratório e recupere o Núcleo Arcano."),
    __L("Leve o Núcleo Arcano à Arquimaga Ione."),
    __L("Erynd concluído.")] },
  fragmentos: { titulo: __L("Os Cinco Fragmentos"), principal: true, passos: [
    __L("Explore os reinos e reúna os fragmentos da Origem (0/5)."),
    __L("Reúna os fragmentos da Origem (1/5). Kael fica a leste, Nyth a oeste, Ilyra e Erynd ao norte."),
    __L("Reúna os fragmentos da Origem (2/5)."),
    __L("Reúna os fragmentos da Origem (3/5)."),
    __L("Reúna os fragmentos da Origem (4/5)."),
    __L("Os cinco fragmentos estão com você. Peça à Arquimaga Ione, em Erynd, para abrir o portal."),
    __L("Atravesse o portal de Erynd e enfrente a Origem."),
    __L("A história terminou.")] },
});
const INTERIOR_QUEST = { templo: 'raizes', arena: 'raizes', kael_trono: 'cinzas', nyth_cripta: 'sombras', ilyra_arquivo: 'biblioteca', vazio: 'fragmentos', origem: 'fragmentos' };
const FRAGS = ['fragmento_vida', 'fragmento_forca', 'fragmento_sombras', 'fragmento_memoria', 'fragmento_conhecimento'];
function fragCount() { return FRAGS.filter((k) => G.has(k)).length; }
/* converte coordenadas locais de uma regiao para o mundo aberto */
function RW(m, x, y) { const o = MAPS.mundo && MAPS.mundo.regions[m]; return o ? ['mundo', x + o[0], y + o[1]] : [m, x, y]; }
QUESTS.raizes.cap = 1;

const CHAPTERS = [
  { n: 1, num: 'I', titulo: __L("Raízes do Esquecimento"), reino: __L("Veyra"), dom: __L("Reino da Vida"), cor: '#8fe87a', quest: 'raizes', map: 'ruinas', boss: 'guardiao_sem_nome', frag: 'fragmento_vida' },
  { n: 2, num: __L("II"), titulo: __L("Reino das Cinzas"), reino: __L("Kael"), dom: __L("Reino da Força"), cor: '#ff9a4a', quest: 'cinzas', map: 'kael', start: [22, 31], boss: 'rainha_das_cinzas', frag: 'fragmento_forca' },
  { n: 3, num: __L("III"), titulo: __L("Onde as Sombras Lembram"), reino: __L("Nyth"), dom: __L("Reino das Sombras"), cor: '#c19cff', quest: 'sombras', map: 'nyth', start: [22, 31], boss: 'devorador_de_ecos', frag: 'fragmento_sombras' },
  { n: 4, num: __L("IV"), titulo: __L("Biblioteca dos Mortos"), reino: __L("Ilyra"), dom: __L("Reino da Memória"), cor: '#7cc8ff', quest: 'biblioteca', map: 'ilyra', start: [22, 31], boss: 'bibliotecario', frag: 'fragmento_memoria' },
  { n: 5, num: 'V', titulo: __L("O Último Caminho"), reino: __L("Erynd"), dom: __L("Reino do Conhecimento"), cor: '#ffe69a', quest: 'caminho', map: 'erynd', start: [22, 31], boss: 'a_origem', frag: 'fragmento_conhecimento' },
];

Object.assign(LORE, {
  lore_kael_muro: [__L("Inscrição na muralha"), __L("“Kael não recua. Kael não esquece. Kael não perdoa.” Alguém riscou a segunda frase.")],
  lore_kael_forja: [__L("Placa da forja"), __L("“Aqui se forjou a coroa da Rainha, com ferro das cinco minas e uma brasa trazida da Origem.”")],
  lore_kael_trono: [__L("Estandarte rasgado"), __L("O brasão de Kael — uma mão fechada em volta de uma chama. No canto, bordado à mão: “Para quando o Andarilho voltar.”")],
  lore_nyth_lapide: [__L("Lápide sem nome"), __L("A pedra foi raspada até ficar lisa. Alguém deixou flores frescas mesmo assim.")],
  lore_nyth_cripta: [__L("Epitáfio"), __L("“Aqui jazem os que ninguém lembra. Que o Devorador tenha a decência de não mastigar.”")],
  lore_ilyra_atril: [__L("Aviso do Arquivo"), __L("“É proibido ler em voz alta os livros da ala leste. Nomes lidos em voz alta podem ser ouvidos.”")],
  lore_ilyra_mesa: [__L("Bilhete de Odren"), __L("“Lembrete: alimentar os tomos às terças. Não alimentar o Bibliotecário.”")],
  lore_erynd_telescopio: [__L("Diário de observação"), __L("“Dia 109.512 de cálculo: a Origem pulsa mais forte a cada fragmento recuperado. Ione diz que é esperança. Eu digo que é fome.”")],
  lore_erynd_maquina: [__L("Placa de latão"), __L("“Portal de Erynd. Requer Núcleo Arcano. Não atravessar sem saber voltar.”")],
  placa_veyra_oeste: [__L("Placa"), __L("← Nyth, o Cemitério dos Nomes. Leve luz.")],
  placa_veyra_leste: [__L("Placa"), __L("Kael → · Cuidado: os soldados de cinza não fazem prisioneiros.")],
  placa_vila_norte: [__L("Placa"), __L("↑ Planalto do Eclipse — de lá, Ilyra a oeste e Erynd a leste.")],
  placa_kael: [__L("Marco de fronteira"), __L("“Kael. Quem entra, entra armado.”")],
  placa_nyth: [__L("Marco de fronteira"), __L("“Nyth. Fale baixo: os mortos estão tentando lembrar.”")],
  placa_ilyra: [__L("Marco de fronteira"), __L("“Ilyra. Proibido correr, gritar ou esquecer.”")],
  placa_erynd: [__L("Marco de fronteira"), __L("“Erynd. Toda pergunta tem um preço. Algumas têm dois.”")],
  placa_planalto: [__L("Placa de pedra"), __L("← Ilyra, a Biblioteca · Erynd, as Torres →  ↓ Vila Raiz, em Veyra.")],
  placa_oeste: [__L("Placa de pedra"), __L("← Ilyra · ↓ pelo vale, Nyth, o Cemitério dos Nomes.")],
  placa_leste: [__L("Placa de pedra"), __L("Erynd → · Kael fica ao sul de Erynd, depois da floresta de Veyra.")],
  lore_planalto_fenda: [__L("Tábua rúnica"), __L("“Aqui a Origem tocou o chão quando se partiu. Cinco pedestais esperam cinco pedaços. Ninguém lembra quem os ergueu.”")],
  lore_vazio: [__L("Pedra do Limiar"), __L("Não há palavras aqui. Mas, quando você toca a pedra, ouve a própria voz dizendo “ainda não”.")],
});

Object.assign(HINTS, {
  tut_escuro: { keys: __L("Nyth é escura: lanternas e Lumes iluminam o caminho. Sombras atacam de longe — use a esquiva."), touch: __L("Nyth é escura: lanternas iluminam o caminho. Esquive dos projéteis das sombras.") },
  tut_aprimorar: { keys: __L("Novos materiais permitem aprimorar armas até +6 nos Lumes."), touch: __L("Novos materiais permitem aprimorar armas até +6 nos Lumes.") },
});

Object.assign(PROP_COLLIDERS, {
  estandarte: { r: 3 }, braseiro: { r: 5 }, suporte_armas: { rect: [-10, -5, 20, 6] }, barricada: { rect: [-15, -5, 30, 7] }, bigorna: { r: 6 },
  carrinho_mina: { r: 7 }, forja: { rect: [-12, -9, 24, 10] }, tenda_guerra: { rect: [-16, -14, 32, 14] }, balista_quebrada: { r: 8 },
  casa_pedra: { rect: [-27, -26, 54, 26] }, pinheiro_cinzas: { r: 5 }, barril: { r: 5 }, caixote: { r: 6 }, placa_sinal: { r: 3 },
  lapide: { rect: [-6, -4, 12, 5] }, lapide_cruz: { rect: [-6, -4, 12, 5] }, lapide_tombada: { r: 5 }, lanterna_fantasma: { r: 3 },
  cristal_sombrio: { r: 5 }, jaula: { r: 7 }, estatua_chorosa: { r: 7 }, casa_arruinada: { rect: [-24, -20, 48, 20] },
  estante: { rect: [-14, -8, 28, 9] }, mesa_leitura: { rect: [-10, -6, 20, 7] }, pilha_livros: { r: 5 }, candelabro: { r: 3 }, globo: { r: 5 },
  porta_pergaminhos: { r: 6 }, pedestal_tomo: { r: 5 }, arquivo_gavetas: { rect: [-9, -6, 18, 7] }, atril: { r: 5 }, ampulheta: { r: 5 },
  pilar_arcano: { r: 6 }, maquina_latao: { rect: [-12, -8, 24, 9] }, bobina_arcana: { r: 4 }, mesa_alquimia: { rect: [-11, -6, 22, 7] },
  telescopio: { r: 7 }, tanque_laboratorio: { r: 6 }, obelisco_runico: { r: 7 }, cristal_flutuante: { r: 6 }, automato_quebrado: { r: 8 },
  pedestal_fragmento: { r: 6 },
});

/* luzes para mapas escuros: raio e cor */
const LIGHTS = {
  lanterna_fantasma: [46, '#9fd8ff'], braseiro: [62, '#ffb050'], forja: [70, '#ff9040'], candelabro: [54, '#ffd890'], poste_lampiao: [56, '#ffd890'],
  cristal_flutuante: [44, '#9fe8ff'], cristal_sombrio: [34, '#c08cff'], pilar_arcano: [40, '#9fe8ff'], obelisco_runico: [40, '#ffe69a'],
  portal_viagem: [64, '#c08cff'], portal_arcano: [64, '#9fe8ff'], cristal_vazio: [30, '#e85cc8'], pedestal_fragmento: [50, '#ffe69a'],
  cogumelos_luz: [30, '#9fffc8'], estatua_chorosa: [26, '#9fd8ff'], fogo: [60, '#ffb050'],
};

/* textos da abertura e do epilogo */
const OPENING = [
  __L("Antes de tudo, havia a Origem: uma única realidade em que Vida, Força, Sombras, Memória e Conhecimento eram uma coisa só."),
  __L("Algo a partiu. Dos pedaços nasceram cinco reinos — Veyra, Kael, Nyth, Ilyra e Erynd."),
  __L("Séculos depois veio o Primeiro Eclipse. O Vazio começou a devorar memórias, e as criaturas esqueceram quem eram."),
  __L("Nas ruínas onde a Origem foi dividida, alguém desperta. Não lembra o próprio nome. Só sabe que a marca no braço arde."),
];

/* =====================================================================
   Tipos de dano, resistencias, fraquezas e bestiario.
   Os tipos vem dos 4 estilos de arma que ja existem (a troca de armas
   continua igual): espada = corte, machado = impacto, arco = perfuracao,
   cajado / Raio / Ruptura = arcano; bombas e brasas = fogo.
   ===================================================================== */
const DANO = {
  corte: { nome: __L("Corte"), cor: '#e8e8f0' },
  impacto: { nome: __L("Impacto"), cor: '#ffb050' },
  perfuracao: { nome: __L("Perfuração"), cor: '#9fe8a8' },
  arcano: { nome: __L("Arcano"), cor: '#7cc8ff' },
  fogo: { nome: __L("Fogo"), cor: '#ff6a3a' },
};
const ESTILO_DANO = { espada: 'corte', machado: 'impacto', arco: 'perfuracao', cajado: 'arcano' };
/* fraquezas (1,5x), resistencias (0,5x) e imunidades (0x) dos inimigos que ja existem */
const RESIST = {
  brotolhado: { fraco: ['fogo'], resiste: ['perfuracao'] },
  cria_do_vazio: { fraco: ['arcano'], resiste: [] },
  sombra_errante: { fraco: ['arcano'], resiste: ['corte', 'impacto'] },
  cervo_corrompido: { fraco: ['fogo', 'perfuracao'], resiste: [] },
  guardiao_casca: { fraco: ['fogo', 'impacto'], resiste: ['corte', 'perfuracao'] },
  soldado_cinzas: { fraco: ['impacto'], resiste: ['corte', 'fogo'] },
  cao_de_ferro: { fraco: ['impacto'], resiste: ['perfuracao'] },
  cavaleiro_cerco: { fraco: ['impacto'], resiste: ['corte', 'perfuracao'] },
  mimico_oco: { fraco: ['fogo'], resiste: ['corte'] },
  espreitador_velado: { fraco: ['arcano'], resiste: ['corte'] },
  tomo_animado: { fraco: ['fogo'], resiste: ['arcano'] },
  espectro_tinta: { fraco: ['fogo'], resiste: ['corte', 'impacto'] },
  guardiao_arquivo: { fraco: ['fogo'], resiste: ['arcano'] },
  sentinela_runica: { fraco: ['impacto'], resiste: ['arcano', 'perfuracao'] },
  arcanista_renegado: { fraco: ['perfuracao'], resiste: ['arcano'] },
  golem_latao: { fraco: ['impacto'], resiste: ['corte', 'perfuracao', 'fogo'] },
};
for (const [k, r] of Object.entries(RESIST)) if (ENEMY_DEFS[k]) Object.assign(ENEMY_DEFS[k], { fraco: r.fraco, resiste: r.resiste, imune: r.imune || [] });

const BESTIARIO_TXT = {
  brotolhado: __L("Brotos que esqueceram que eram plantas. Mordem antes de pensar."),
  cria_do_vazio: __L("Pedaços do Vazio que aprenderam a andar. Não têm boca, mas famintos mesmo assim."),
  sombra_errante: __L("Sombras que perderam o dono. Atiram de longe e fogem da luz."),
  cervo_corrompido: __L("Guardiões da floresta tocados pelo Vazio. Avançam em linha reta, sem frear."),
  guardiao_casca: __L("Árvore-sentinela de Veyra. A casca segura lâminas; o fogo, não."),
  soldado_cinzas: __L("Soldados de Kael que nunca souberam que a guerra acabou."),
  cao_de_ferro: __L("Cães de caça da Cidadela, forjados em ferro. Mordem em bando."),
  cavaleiro_cerco: __L("Armaduras de cerco que andam sozinhas. Só um golpe pesado as abala."),
  mimico_oco: __L("Imita o que você mais quer encontrar. Geralmente, um baú."),
  espreitador_velado: __L("Caçador de Nyth envolto em véus. Ataca de onde não se olha."),
  tomo_animado: __L("Livros de Ilyra que se recusam a ser fechados. Disparam páginas cortantes."),
  espectro_tinta: __L("Tinta derramada que lembra de ter sido escriba."),
  guardiao_arquivo: __L("Protege o Arquivo dos Nomes. Magia escorre pela pedra dele."),
  sentinela_runica: __L("Sentinelas de Erynd que ainda seguem ordens de ninguém."),
  arcanista_renegado: __L("Estudiosos que leram o que não deviam. Fogem enquanto conjuram."),
  golem_latao: __L("Colosso de latão de Erynd. Cortes escorregam; o martelo é a resposta."),
  lenda_cervo: __L("O antigo guardião do Bosque das Raízes, perdido para o Vazio."),
  lenda_matriarca: __L("Mãe de todos os véus do Pântano dos Esquecidos."),
  lenda_brutamontes: __L("O último general dos Campos de Cinza. Ainda dá ordens aos mortos."),
  lenda_cerbero: __L("O cão da Fornalha. Três vezes mais faminto que os outros."),
  lenda_colosso: __L("Um colosso rúnico que caminha pelos picos da Cordilheira."),
  capataz: __L("Capataz das Minas de Kael. Ninguém sai antes do fim do turno."),
  abade: __L("O abade que esqueceu o próprio mosteiro, no fundo da Cripta."),
  primordial: __L("O primeiro guardião das Catacumbas de Ilyra."),
  prototipo: __L("O experimento Ômega do Laboratório Perdido. Funcionou bem demais."),
};

const Dano = {
  baseKey(e) { return (e.def && e.def.base) || e.k; },
  mult(def, tipo) {
    if (!tipo || !def) return 1;
    if (def.imune && def.imune.includes(tipo)) return 0;
    if (def.fraco && def.fraco.includes(tipo)) return 1.5;
    if (def.resiste && def.resiste.includes(tipo)) return 0.5;
    return 1;
  },
  /* tipo do golpe corpo a corpo do jogador conforme a arma equipada */
  doJogador(p) {
    if (p.state === 'special') return 'arcano';
    const it = ITEMS[G.equip.arma] || {};
    return it.dano || ESTILO_DANO[it.arma] || 'corte';
  },
  registrar(e, tipo, m) {
    const B = (G.bestiario = G.bestiario || {}), k = this.baseKey(e);
    const r = (B[k] = B[k] || { mortos: 0, tipos: {} });
    if (!r.nome) r.nome = e.def.nome;
    if (!r.ondeK && G.world) { r.ondeK = G.world.cz ? G.world.cz.key : G.world.key; r.onde = G.world.cz ? G.world.cz.nome : G.world.def.name; }
    if (tipo && m !== undefined) r.tipos[tipo] = m;
  },
  morto(e) { this.registrar(e); G.bestiario[this.baseKey(e)].mortos++; },
  aviso(e, tipo, m) {
    const now = G.playTime || 0;
    if (m === 1 || (e._avisoT && now - e._avisoT < 1.2)) return;
    e._avisoT = now;
    const txt = m === 0 ? __L("IMUNE") : m > 1 ? __L("FRACO!") : __L("RESISTE");
    G.world.text(e.x, e.y - (e.big ? 58 : 40), txt, m > 1 ? DANO[tipo].cor : '#a8a0b8', { life: 0.9, vy: -18 });
    if (m > 1) G.world.addFx('impacto_magico', e.x, e.y - 12);
    else Audio2.sfx('block');
  },
};

/* palavras na tela (os digitos usam a fonte de bitmap; palavras usam este cache) */
const _labels = new Map();
function drawWord(str, x, y, color, center, alpha) {
  if (!Settings.v.numbers) return;
  const key = str + '|' + color;
  let c = _labels.get(key);
  if (!c) {
    c = document.createElement('canvas');
    const g0 = c.getContext('2d'); g0.font = 'bold 8px system-ui, sans-serif';
    const w = Math.ceil(g0.measureText(str).width) + 4; c.width = w; c.height = 12;
    const g = c.getContext('2d'); g.font = 'bold 8px system-ui, sans-serif'; g.textBaseline = 'top';
    g.fillStyle = '#120c18';
    for (const [dx, dy] of [[1, 2], [3, 2], [2, 1], [2, 3]]) g.fillText(str, dx, dy);
    g.fillStyle = color; g.fillText(str, 2, 2);
    _labels.set(key, c);
  }
  if (alpha !== undefined) ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(c, Math.round(center ? x - c.width / 2 : x), Math.round(y - 10));
  ctx.globalAlpha = 1;
}

/* =====================================================================
   Mundo: carregamento de mapa, autotile, colisao, camera e desenho.
   ===================================================================== */
const SOLID_WALL = 1, SOLID_LIQ = 2;

class World {
  constructor(key) {
    const m = MAPS[key];
    this.key = key; this.def = m; this.W = m.w; this.H = m.h;
    this.pw = m.w * TILE; this.ph = m.h * TILE;
    this.grid = m.grid;
    this.solid = new Uint8Array(m.w * m.h);
    this.colliders = [];
    this.ents = [];
    this.fx = [];
    this.texts = [];
    this.cam = { x: 0, y: 0, shake: 0, sx: 0, sy: 0 };
    this.time = 0; this.darkBoost = 0; this.darkCur = m.dark || 0;
    this.zones = m.zones || null; this.cz = null; this.locais = m.locais || []; this.cl = null; this.cgrid = new Map(); this._stamp = 0;
    if (m.zgrid) { this.zg = new Uint8Array(m.w * m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) this.zg[y * m.w + x] = m.zgrid[y].charCodeAt(x) - 48; }
    this.atlases = this.zones ? this.zones.map((z) => IMG['ts/' + z.ts]) : [IMG['ts/' + m.tileset]];
    this.build();
  }
  ch(x, y) { x = clamp(x, 0, this.W - 1); y = clamp(y, 0, this.H - 1); return this.grid[y][x]; }
  zi(x, y) { if (!this.zg) return 0; x = clamp(x, 0, this.W - 1); y = clamp(y, 0, this.H - 1); return this.zg[y * this.W + x]; }
  zoneAtPx(px, py) { return this.zones ? this.zones[this.zi(Math.floor(px / TILE), Math.floor(py / TILE))] : null; }
  Z() { return this.cz || this.def; }
  musicNow() { return (this.cl && this.cl.music) || (this.cz && this.cz.music) || this.def.music; }
  /* locais nomeados dentro das regioes (cada um com sua musica) */
  localAt(px, py, cur) {
    const tx = px / TILE, ty = py / TILE;
    if (cur && Math.hypot(tx - cur.x, ty - cur.y) < cur.r + 1.5) return cur;
    let best = null, bd = 1e9;
    for (const l of this.locais) { const d = Math.hypot(tx - l.x, ty - l.y); if (d < l.r && d < bd) { bd = d; best = l; } }
    return best;
  }
  updateLocal(silent) {
    if (!this.locais.length || !G.player || G.player.hidden) return;
    const l = this.localAt(G.player.x, G.player.y, this.cl);
    if (l === this.cl || (!silent && G.cine)) return;
    const prev = this.cl; this.cl = l;
    if (!silent) G.onLocalEnter(l, prev);
  }
  build() {
    const W = this.W, H = this.H;
    this.atlas = this.atlases[0];
    const base = document.createElement('canvas'); base.width = this.pw; base.height = this.ph;
    const g = base.getContext('2d');
    const put = (c, r, x, y, zx, zy) => g.drawImage(this.atlases[this.zi(zx === undefined ? x : zx, zy === undefined ? y : zy)], c * TILE, r * TILE, TILE, TILE, x * TILE, y * TILE, TILE, TILE);
    const vB = (i, j) => { for (const [a, b] of [[j - 1, i - 1], [j - 1, i], [j, i - 1], [j, i]]) if (this.ch(b, a) === ',') return 1; return 0; };
    const vL = (i, j) => { for (const [a, b] of [[j - 1, i - 1], [j - 1, i], [j, i - 1], [j, i]]) if (this.ch(b, a) !== '~') return 0; return 1; };
    let seed = 1234;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    this.liqCells = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cL = [vL(x, y), vL(x + 1, y), vL(x, y + 1), vL(x + 1, y + 1)];
      const r = rnd();
      if (cL.some((v) => v)) {
        const k = cL[0] + 2 * cL[1] + 4 * cL[2] + 8 * cL[3];
        if (k === 15) { put(4, 9, x, y); this.liqCells.push([x, y, this.atlases[this.zi(x, y)]]); } else put(k % 4, 9 + (k >> 2), x, y);
      } else {
        const cB = [vB(x, y), vB(x + 1, y), vB(x, y + 1), vB(x + 1, y + 1)];
        const k = cB[0] + 2 * cB[1] + 4 * cB[2] + 8 * cB[3];
        if (k === 0 || k === 15) {
          const v = r < 0.06 ? 4 + Math.floor(rnd() * 4) : (r < 0.4 ? 1 + Math.floor(rnd() * 3) : 0);
          put(4 + (v % 4), (k === 0 ? 0 : 2) + (v >> 2), x, y);
        } else put(k % 4, k >> 2, x, y);
      }
      if (this.grid[y][x] === '~') this.solid[y * W + x] = SOLID_LIQ;
    }
    // paredes: topo + 2 linhas de face
    const blk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && this.grid[y][x] === '#';
    const face = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!blk(x, y)) continue;
      const up = blk(x, y - 1) || y === 0, dn = blk(x, y + 1) || y === H - 1;
      const lf = blk(x - 1, y) || x === 0, rt = blk(x + 1, y) || x === W - 1;
      const r = !up ? 4 : (!dn ? 6 : 5), c = !lf ? 0 : (!rt ? 2 : 1);
      put(c, r, x, y);
      this.solid[y * W + x] = SOLID_WALL;
      if (!dn) for (const k of [1, 2]) if (y + k < H && !blk(x, y + k)) face[(y + k) * W + x] = k;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const f = face[y * W + x];
      if (!f) continue;
      const lf = x > 0 && face[y * W + x - 1] === f, rt = x < W - 1 && face[y * W + x + 1] === f;
      let c = !lf ? 0 : (!rt ? 2 : 1);
      if (c === 1 && rnd() < 0.15) c = 3 + Math.floor(rnd() * 2);
      put(c, f === 1 ? 7 : 8, x, y, x, y - f);
      this.solid[y * W + x] = SOLID_WALL;
    }
    Profundidade.assar(this, g, face);
    this.base = base;
    this.explored = new Uint8Array(W * H);
  }
  solidAt(cx, cy, mask) {
    if (cx < 0 || cy < 0 || cx >= this.W || cy >= this.H) return true;
    return (this.solid[cy * this.W + cx] & mask) !== 0;
  }
  hits(x, y, r, mask, ignore) {
    const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
    const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (!this.solidAt(cx, cy, mask)) continue;
      const nx = clamp(x, cx * TILE, cx * TILE + TILE), ny = clamp(y, cy * TILE, cy * TILE + TILE);
      if ((nx - x) * (nx - x) + (ny - y) * (ny - y) < r * r) return true;
    }
    const st = ++this._stamp;
    const gx0 = Math.floor((x - r) / 64), gx1 = Math.floor((x + r) / 64), gy0 = Math.floor((y - r) / 64), gy1 = Math.floor((y + r) / 64);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
     const cell = this.cgrid.get(gx + gy * 4096); if (!cell) continue;
     for (const c of cell) {
      if (c._st === st) continue; c._st = st;
      if (!c.on || c.owner === ignore || (mask === 0 && c.pass)) continue;
      if (c.r !== undefined) { if ((c.x - x) ** 2 + (c.y - y) ** 2 < (c.r + r) ** 2) return true; }
      else {
        const nx = clamp(x, c.x, c.x + c.w), ny = clamp(y, c.y, c.y + c.h);
        if ((nx - x) ** 2 + (ny - y) ** 2 < r * r) return true;
      }
     }
    }
    return false;
  }
  move(e, dx, dy, mask) {
    mask = mask === undefined ? (SOLID_WALL | SOLID_LIQ) : mask;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
    const sx = dx / steps, sy = dy / steps;
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      if (!this.hits(e.x + sx, e.y, e.r, mask, e)) e.x += sx;
      else { blocked = true; if (e.slide && Math.abs(sy) < Math.abs(sx) * 0.35) this.nudge(e, sx, 0, mask); }
      if (!this.hits(e.x, e.y + sy, e.r, mask, e)) e.y += sy;
      else { blocked = true; if (e.slide && Math.abs(sx) < Math.abs(sy) * 0.35) this.nudge(e, 0, sy, mask); }
    }
    return blocked;
  }
  /* desliza em volta de quinas: procura um desvio lateral livre de ate 6px */
  nudge(e, sx, sy, mask) {
    for (let k = 1; k <= 9; k++) for (const o of [1, -1]) {
      const ox = sy ? o * k : 0, oy = sx ? o * k : 0;
      if (!this.hits(e.x + ox + sx, e.y + oy + sy, e.r, mask, e) && !this.hits(e.x + Math.sign(ox), e.y + Math.sign(oy), e.r, mask, e)) {
        e.x += Math.sign(ox) * Math.min(1, Math.abs(sx || sy)); e.y += Math.sign(oy) * Math.min(1, Math.abs(sx || sy));
        return true;
      }
    }
    return false;
  }
  los(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1), n = Math.ceil(d / 6);
    for (let i = 1; i < n; i++) {
      const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n);
      if (this.solidAt(Math.floor(x / TILE), Math.floor(y / TILE), SOLID_WALL)) return false;
    }
    return true;
  }
  addCollider(c) {
    c.on = c.on === undefined ? true : c.on; this.colliders.push(c);
    const b = c.r !== undefined ? [c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r] : [c.x, c.y, c.x + c.w, c.y + c.h];
    for (let gy = Math.floor(b[1] / 64); gy <= Math.floor(b[3] / 64); gy++) for (let gx = Math.floor(b[0] / 64); gx <= Math.floor(b[2] / 64); gx++) {
      const k = gx + gy * 4096; let cell = this.cgrid.get(k); if (!cell) { cell = []; this.cgrid.set(k, cell); } cell.push(c);
    }
    return c;
  }
  addFx(key, x, y, opt) { const e = new Effect(key, x, y, opt || {}); this.fx.push(e); return e; }
  text(x, y, str, font, opt) { this.texts.push(Object.assign({ x, y, str: String(str), font: font || 'dano', t: 0, life: 0.9, vy: -28 }, opt || {})); }
  shake(a) { if (Settings.v.shake && !Settings.v.reduz) this.cam.shake = Math.max(this.cam.shake, a); }
  kick(nx, ny, a) { if (!Settings.v.shake || Settings.v.reduz) return; this.cam.kx = (this.cam.kx || 0) + nx * a; this.cam.ky = (this.cam.ky || 0) + ny * a; }
  updateZone(silent) {
    if (!this.zones || !G.player || G.player.hidden) return;
    const z = this.zoneAtPx(G.player.x, G.player.y);
    if (z === this.cz) return;
    // pequena histerese: so troca depois de entrar 1 tile na nova zona
    if (this.cz && !silent) {
      const p = G.player, z2 = this.zoneAtPx(p.x + Math.sign(p.vx || 0) * -16, p.y + Math.sign(p.vy || 0) * -16);
      if (z2 !== z) return;
    }
    const prev = this.cz; this.cz = z;
    if (!silent && !G.cine) G.onZoneEnter(z, prev);
  }
  updateCamera(target, dt, snap) {
    const tx = target.x - VW / 2, ty = target.y - VH / 2 - 8;
    if (snap) { this.cam.x = tx; this.cam.y = ty; }
    else { this.cam.x = lerp(this.cam.x, tx, 1 - Math.pow(0.0015, dt)); this.cam.y = lerp(this.cam.y, ty, 1 - Math.pow(0.0015, dt)); }
    this.cam.x = this.pw <= VW ? (this.pw - VW) / 2 : clamp(this.cam.x, 0, this.pw - VW);
    this.cam.y = this.ph <= VH ? (this.ph - VH) / 2 : clamp(this.cam.y, 0, this.ph - VH);
    if (this.cam.shake > 0) {
      this.cam.sx = (Math.random() * 2 - 1) * this.cam.shake; this.cam.sy = (Math.random() * 2 - 1) * this.cam.shake;
      this.cam.shake = Math.max(0, this.cam.shake - dt * 18);
    } else { this.cam.sx = 0; this.cam.sy = 0; }
    // tranco direcional curto no impacto (some em ~0,12 s)
    if (this.cam.kx || this.cam.ky) {
      this.cam.sx += this.cam.kx; this.cam.sy += this.cam.ky;
      const f = Math.pow(0.0005, dt); this.cam.kx *= f; this.cam.ky *= f;
      if (Math.abs(this.cam.kx) + Math.abs(this.cam.ky) < 0.15) { this.cam.kx = 0; this.cam.ky = 0; }
    }
    // exploracao
    const cx = Math.floor(target.x / TILE), cy = Math.floor(target.y / TILE), R = 8;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
      if (x >= 0 && y >= 0 && x < this.W && y < this.H && (x - cx) ** 2 + (y - cy) ** 2 <= R * R) this.explored[y * this.W + x] = 1;
    }
  }
  camX() { return Math.round(this.cam.x + this.cam.sx); }
  camY() { return Math.round(this.cam.y + this.cam.sy); }
  draw() {
    const cx = this.camX(), cy = this.camY();
    ctx.fillStyle = '#0e0a14'; ctx.fillRect(0, 0, VW, VH);
    const sx = Math.max(0, cx), sy = Math.max(0, cy);
    const sw = Math.min(this.pw, cx + VW) - sx, sh = Math.min(this.ph, cy + VH) - sy;
    if (sw > 0 && sh > 0) ctx.drawImage(this.base, sx, sy, sw, sh, sx - cx, sy - cy, sw, sh);
    const f = Math.floor(this.time * 4) % 4;
    for (const [x, y, at] of this.liqCells) {
      const px = x * TILE - cx, py = y * TILE - cy;
      if (px < -16 || py < -16 || px > VW || py > VH) continue;
      ctx.drawImage(at || this.atlas, (4 + f) * TILE, 9 * TILE, TILE, TILE, px, py, TILE, TILE);
    }
    // camada de chao (aneis, avisos, sombras)
    for (const e of this.ents) if (e.drawFloor && !e.dead) e.drawFloor(cx, cy);
    if (this.safe) for (const z of this.safe) {
      if (!z.ring || z.x + z.r < cx || z.x - z.r > cx + VW || z.y + z.r < cy || z.y - z.r > cy + VH) continue;
      const tt = performance.now() / 1000;
      ctx.save(); ctx.globalAlpha = 0.20 + Math.sin(tt * 1.6) * 0.06;
      ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.lineDashOffset = -tt * 6;
      ctx.beginPath(); ctx.ellipse(Math.round(z.x - cx), Math.round(z.y - cy), z.r, z.r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 0.06; ctx.fillStyle = '#ffe2a0'; ctx.fill(); ctx.restore();
    }
    for (const e of this.fx) if (e.floor) e.draw(cx, cy);
    Ambiente.chao(this, cx, cy);
    // y-sort
    const list = this.ents.filter((e) => !e.hidden && e.draw && (!e.dead || e.drawDead) && !(e.x < cx - 140 || e.x > cx + VW + 140 || e.y < cy - 60 || e.y > cy + VH + 200));
    list.sort((a, b) => (a.y + (a.zy || 0)) - (b.y + (b.zy || 0)));
    Profundidade.sombras(this, cx, cy, list);
    Juice.drawGhosts(this, cx, cy);
    for (const e of list) e.draw(cx, cy);
    for (const e of this.fx) if (!e.floor) e.draw(cx, cy);
    Juice.draw(this, cx, cy);
    Profundidade.frente(this, cx, cy);
    const Z = this.Z();
    if (Z.tint) Atmos.tint(Z.tint[0], Z.tint[1]);
    if (Z.weather) Atmos.drawWeather(this, cx, cy, this._dt || 0.016, Z.weather);
    Ambiente.luzes(this, cx, cy);
    Ambiente.draw(this, cx, cy, this._dt || 0.016);
    Mundo.ceu(this, cx, cy, this._dt || 0.016);
    Atmos.drawDark(this, cx, cy, this.darkCur);
    for (const e of this.ents) if (e.drawTop && !e.dead) e.drawTop(cx, cy);
    for (const t of this.texts) drawText(t.str, Math.round(t.x - cx), Math.round(t.y - cy), t.font, true, t.t > t.life - 0.25 ? (t.life - t.t) / 0.25 : 1);
    Juice.vinheta(this);
  }
  update(dt) {
    this.time += dt; this._dt = dt;
    this.updateZone(false);
    this.updateLocal(false);
    if (G.player && !Cine.active) {
      const sz = G.seguro(G.player.x, G.player.y);
      if (sz !== this._sz) { if (sz && sz.ring && sz.nome && this._sz !== undefined) UI.areaBanner(sz.nome, __L("Zona segura · inimigos não entram aqui")); this._sz = sz; }
    }
    if (this.key === 'abismo' && G.run) Run.update(dt);
    Mundo.update(this, dt);
    const dk = Math.min(0.85, Math.max(this.Z().dark || 0, this.darkBoost || 0) + Mundo.escuro(this));
    this.darkCur += (dk - this.darkCur) * Math.min(1, dt * 1.5);
    const freeze = G.cine, P = G.player, big = this.W * this.H > 4000;
    for (const e of this.ents) {
      if (e.dead && !e.updateDead) continue;
      if (freeze && e instanceof Enemy && !e.cineActor) { e.animT += dt; e.t += dt; continue; }
      // mundo grande: inimigos distantes e parados ficam dormindo
      if (big && P && e instanceof Enemy && !e.dead && (e.state === 'idle' || e.state === 'sleep') && (Math.abs(e.x - P.x) > 520 || Math.abs(e.y - P.y) > 400)) { e.animT += dt; continue; }
      e.update(dt);
    }
    for (const e of this.fx) e.update(dt);
    Juice.update(this, dt);
    this.fx = this.fx.filter((e) => !e.done);
    for (const t of this.texts) { t.t += dt; t.y += t.vy * dt; t.vy *= 0.92; }
    this.texts = this.texts.filter((t) => t.t < t.life);
    this.ents = this.ents.filter((e) => !e.remove);
  }
}

/* fonte bitmap de digitos (0-9 + - !) */
const DIGIT_CHARS = '0123456789+-!';
function drawText(str, x, y, font, center, alpha) {
  if (font && font[0] === '#') return drawWord(str, x, y, font, center, alpha);
  const img = IMG['ui/digitos_' + font];
  if (!img || !Settings.v.numbers) return;
  const w = 6;
  let sx = center ? Math.round(x - (str.length * w) / 2) : x;
  if (alpha !== undefined) ctx.globalAlpha = clamp(alpha, 0, 1);
  for (const ch of str) {
    const i = DIGIT_CHARS.indexOf(ch);
    if (i >= 0) ctx.drawImage(img, i * 7, 0, 7, 9, sx, y - 9, 7, 9);
    sx += w;
  }
  ctx.globalAlpha = 1;
}

const _shadows = {};
function drawShadow(x, y, rx) {
  rx = Math.max(3, Math.round(rx));
  let c = _shadows[rx];
  if (!c) {
    const ry = Math.max(2, Math.round(rx * 0.4));
    c = document.createElement('canvas'); c.width = rx * 2 + 1; c.height = ry * 2 + 1;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(8,4,14,0.38)';
    for (let yy = -ry; yy <= ry; yy++) for (let xx = -rx; xx <= rx; xx++) if ((xx / rx) ** 2 + (yy / ry) ** 2 <= 1) g.fillRect(xx + rx, yy + ry, 1, 1);
    c._ry = ry; _shadows[rx] = c;
  }
  ctx.drawImage(c, Math.round(x - rx), Math.round(y - c._ry));
}
/** Elipse pixelada (contorno ou preenchida) para aneis e avisos de ataque. */
function pixEllipse(cx, cy, rx, ry, color, fill, alpha) {
  ctx.fillStyle = color;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  if (fill) {
    for (let y = -Math.floor(ry); y <= ry; y++) {
      const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
      ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
    }
  } else {
    const n = Math.max(24, Math.floor((rx + ry) * 2.2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/* =====================================================================
   Entidades do mundo: efeitos, props, interativos, coletaveis, projeteis.
   ===================================================================== */
class Effect {
  constructor(key, x, y, o) {
    this.key = 'fx/' + key; this.x = x; this.y = y; this.t = 0; this.o = o;
    this.s = SPR[this.key]; this.done = !this.s; this.floor = !!o.floor;
    this.life = o.life || (this.s ? this.s.n / this.s.fps : 0.3);
  }
  update(dt) {
    this.t += dt;
    if (this.o.follow) { this.x = this.o.follow.x + (this.o.ox || 0); this.y = this.o.follow.y + (this.o.oy || 0); }
    if (this.o.vx) { this.x += this.o.vx * dt; this.y += (this.o.vy || 0) * dt; }
    if (this.t >= this.life && !this.o.loop) this.done = true;
    if (this.o.loop && this.o.until && this.t >= this.o.until) this.done = true;
  }
  draw(cx, cy) {
    if (!this.s) return;
    const fr = Math.floor(this.t * this.s.fps) % (this.o.loop ? this.s.n : 1e9);
    const x = this.x - cx, y = this.y - cy;
    if (this.o.rot || this.o.flip) {
      ctx.save(); ctx.translate(Math.round(x), Math.round(y));
      if (this.o.rot) ctx.rotate(this.o.rot);
      if (this.o.flip) ctx.scale(1, -1);
      drawFrame(this.key, fr, 'down', 0, 0, { alpha: this.o.alpha });
      ctx.restore();
    } else drawFrame(this.key, fr, 'down', x, y, { alpha: this.o.alpha });
  }
}

class Ent {
  constructor(d) { this.d = d || {}; this.x = (d && d.x !== undefined ? d.x * TILE : 0); this.y = (d && d.y !== undefined ? d.y * TILE : 0); this.r = 0; this.dead = false; }
  update() {}
}

class Prop extends Ent {
  constructor(d, w) {
    super(d); this.key = 'prop/' + d.n; this.t = Math.random() * 3; this.s = SPR[this.key];
    const c = PROP_COLLIDERS[d.n];
    if (c && w) {
      if (c.r) w.addCollider({ x: this.x, y: this.y, r: c.r, owner: this });
      if (c.rect) w.addCollider({ x: this.x + c.rect[0], y: this.y + c.rect[1], w: c.rect[2], h: c.rect[3], owner: this });
      if (c.multi) for (const m of c.multi) w.addCollider({ x: this.x + m[0], y: this.y + m[1], r: m[2], owner: this });
    }
    this.frame = 0;
  }
  update(dt) { this.t += dt; if (this.s && this.s.n > 1 && this.s.loop) this.frame = Math.floor(this.t * this.s.fps) % this.s.n; }
  draw(cx, cy) { drawFrame(this.key, this.frame, 'down', this.x - cx, this.y - cy); }
}

/* raiz decorativa sem sprite (marcador de mapa) */
class Nothing extends Ent { constructor(d) { super(d); this.hidden = true; } }

class Interactable extends Ent {
  constructor(d) { super(d); this.interactable = true; this.iRange = 28; this.prompt = __L("Interagir"); }
  canInteract() { return true; }
}

class Pot extends Ent {
  constructor(d, w) {
    super(d); this.r = 5; this.hp = 1; this.frame = 0; this.t = 0; this.breakable = true;
    this.col = w.addCollider({ x: this.x, y: this.y - 2, r: 5, owner: this });
  }
  hit() {
    if (this.frame) return;
    this.frame = 1; this.t = 0; this.col.on = false; Audio2.sfx('hit');
    G.world.addFx('fumaca', this.x, this.y - 6);
    const r = Math.random();
    if (r < 0.45) G.spawnEcos(this.x, this.y, randi(3, 8));
    else if (r < 0.6) G.spawnItem(this.x, this.y, 'ervas');
  }
  update(dt) { if (this.frame) { this.t += dt; this.frame = Math.min(3, 1 + Math.floor(this.t * 10)); } }
  draw(cx, cy) { drawFrame('prop/vaso_quebravel', this.frame, 'down', this.x - cx, this.y - cy); }
}

class Chest extends Interactable {
  constructor(d, w) {
    super(d); this.key = 'prop/' + (d.chest || 'bau_madeira'); this.id = d.id; this.loot = d.loot || [];
    this.open = !!G.flags['bau_' + this.id]; this.t = this.open ? 9 : 0; this.prompt = __L("Abrir");
    w.addCollider({ x: this.x - 8, y: this.y - 7, w: 16, h: 8, owner: this });
  }
  canInteract() { return !this.open; }
  interact() {
    this.open = true; this.t = 0; G.flags['bau_' + this.id] = true;
    Audio2.sfx('chest');
    setTimeout(() => {
      for (const [it, q] of this.loot) G.giveItem(it, q, true);
      G.onEvent('chest', this.id);
      G.world.addFx('brilho_interacao', this.x, this.y - 12, { loop: true, until: 1.2 });
    }, 250);
  }
  update(dt) { this.t += dt; }
  draw(cx, cy) { drawFrame(this.key, this.open ? Math.min(3, Math.floor(this.t * 12)) : 0, 'down', this.x - cx, this.y - cy); }
  drawTop(cx, cy) {
    if (!this.open && G.player && dist(G.player.x, G.player.y, this.x, this.y) < 70) {
      const f = Math.floor(G.world.time * 6) % 4;
      drawFrame('fx/brilho_interacao', f, 'down', this.x - cx, this.y - cy - 20);
    }
  }
}

class Lever extends Interactable {
  constructor(d, w) {
    super(d); this.id = d.id; this.on = !!G.flags[d.id]; this.prompt = d.prompt || __L("Puxar alavanca"); this.t = 0;
    w.addCollider({ x: this.x, y: this.y - 2, r: 5, owner: this });
  }
  canInteract() { return !this.on; }
  interact() {
    this.on = true; G.flags[this.id] = true; Audio2.sfx('lever'); G.world.shake(1.5);
    if (this.d.style === 'atril') { Audio2.sfx('shrine'); G.world.addFx('subir_nivel', this.x, this.y - 8); atrilRead(this); }
    else if (this.d.style && Side.leverUse(this)) { /* tratado pelas missoes */ }
    else G.toast(this.d.msg || __L("Uma engrenagem de raízes range em algum lugar do templo."));
    G.onEvent('lever', this.id);
  }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const ST = { menir: 'menir_vinhas', lanterna: 'lanterna_fantasma', restos: 'pilha_ossos' };
    if (ST[this.d.style]) {
      const x = this.x - cx, y = this.y - cy;
      drawFrame('prop/' + ST[this.d.style], Math.floor(this.t * 6) % (SPR['prop/' + ST[this.d.style]] ? SPR['prop/' + ST[this.d.style]].n : 1), 'down', x, y, { alpha: this.on || this.d.style === 'restos' ? 1 : 0.55 });
      if (this.on && this.d.style !== 'restos') drawFrame('fx/orbe_vida', Math.floor(this.t * 8) % 6, 'down', x, y - (this.d.style === 'menir' ? 26 : 22), { alpha: 0.8 });
      else if (!this.on && Math.floor(this.t * 2) % 2 === 0) drawFrame('fx/brilho_interacao', Math.floor(this.t * 8) % 4, 'down', x, y - 16);
      return;
    }
    if (this.d.style === 'atril') {
      drawFrame('prop/atril', 0, 'down', this.x - cx, this.y - cy);
      if (this.on) drawFrame('fx/orbe_arcano', Math.floor(this.t * 8) % 6, 'down', this.x - cx, this.y - cy - 16, { alpha: 0.85 });
      else if (Math.floor(this.t * 2) % 2 === 0) drawFrame('fx/brilho_interacao', Math.floor(this.t * 8) % 4, 'down', this.x - cx, this.y - cy - 14);
      return;
    }
    drawFrame('prop/alavanca', this.on ? 1 : 0, 'down', this.x - cx, this.y - cy);
  }
  get light() { return this.on && (this.d.style === 'atril' || this.d.style === 'menir' || this.d.style === 'lanterna') ? [56, this.d.style === 'menir' ? '#9fffb0' : '#9fd8ff'] : null; }
}

class RuneDoor extends Interactable {
  constructor(d, w) {
    super(d); this.id = d.id; this.flagsReq = d.flags || []; this.key = 'prop/porta_selada_runas';
    this.openState = !!G.flags['porta_' + this.id]; this.t = this.openState ? 9 : 0;
    this.col = w.addCollider({ x: this.x - 16, y: this.y - 34, w: 32, h: 34, owner: this, on: !this.openState });
    this.prompt = __L("Examinar");
  }
  canInteract() { return !this.openState; }
  interact() {
    if (this.d.item) {
      if (G.has(this.d.item)) { G.takeItem(this.d.item, 1); G.flags[this.d.item + '_usado'] = true; this.openDoor(); G.onEvent('door', this.id); }
      else G.say(this.d.title || __L("Portão selado"), this.d.msg || __L("Está trancado."));
      return;
    }
    const left = this.flagsReq.filter((f) => !G.flags[f]).length;
    if (left > 0 && this.d.msg) { G.say(this.d.title || __L("Porta selada"), this.d.msg.replace('{n}', left)); return; }
    if (left > 0) G.say(__L("Porta selada"), left === 2 ? __L("Runas de raiz selam a passagem. Duas alavancas ainda precisam ser puxadas.") : __L("Runas de raiz selam a passagem. Uma alavanca ainda precisa ser puxada."));
  }
  openDoor() {
    this.openState = true; this.t = 0; G.flags['porta_' + this.id] = true; this.col.on = false;
    Audio2.sfx('door'); G.world.shake(3); G.toast(this.d.openMsg || __L("A porta de runas se abriu."));
  }
  update(dt) {
    this.t += dt;
    if (!this.openState && this.flagsReq.length && this.flagsReq.every((f) => G.flags[f])) { this.openDoor(); G.onEvent('door', this.id); }
  }
  draw(cx, cy) { drawFrame(this.d.sprite ? 'prop/' + this.d.sprite : this.key, this.openState ? Math.min(3, Math.floor(this.t * 4)) : 0, 'down', this.x - cx, this.y - cy); }
}

class TempleDoor extends RuneDoor {
  constructor(d, w) { super(Object.assign({}, d, { flags: [] }), w); this.prompt = __L("Tocar as runas"); }
  canInteract() { return !this.openState; }
  interact() {
    this.openState = true; this.t = 0; G.flags['porta_' + this.id] = true; this.col.on = false;
    Audio2.sfx('door'); G.world.shake(3);
    Story.templeDoor();
  }
  update(dt) { this.t += dt; }
}

class Barrier extends Ent {
  constructor(d, w) {
    super(d); this.flag = d.flag; this.wd = d.w || 4;
    this.col = w.addCollider({ x: this.x - this.wd * 8, y: this.y - 10, w: this.wd * 16, h: 16, owner: this, on: !G.flags[this.flag] });
    this.dead = !!G.flags[this.flag]; this.t = Math.random() * 3;
  }
  update(dt) {
    this.t += dt;
    if (!this.dead && G.flags[this.flag]) {
      this.dead = true; this.col.on = false;
      for (let i = 0; i < this.wd; i++) G.world.addFx('dissolver_vazio', this.x + (i - this.wd / 2 + 0.5) * 16, this.y - 8);
      Audio2.sfx('eclipse');
    }
  }
  draw(cx, cy) {
    for (let i = 0; i < this.wd; i++) {
      const f = Math.floor(this.t * 8 + i * 2) % 6;
      drawFrame('prop/tentaculo_vazio', f, 'down', this.x - cx + (i - this.wd / 2 + 0.5) * 16, this.y - cy + (i % 2) * 3);
    }
  }
}

class BossGate extends Ent {
  constructor(d, w) {
    super(d); this.t = 0;
    this.col = w.addCollider({ x: this.x - 20, y: this.y - 8, w: 40, h: 14, owner: this, on: false });
  }
  update(dt) { this.t += dt; this.col.on = !!(G.boss && G.boss.active && !G.boss.dead); }
  draw(cx, cy) {
    if (!this.col.on) return;
    for (let i = 0; i < 3; i++) drawFrame('prop/tentaculo_vazio', Math.floor(this.t * 8 + i) % 6, 'down', this.x - cx + (i - 1) * 14, this.y - cy + 6);
  }
}

class Shrine extends Interactable {
  constructor(d, w) {
    super(d); this.id = d.id; this.nome = d.name; this.t = 0; this.prompt = __L("Descansar no Lume"); this.iRange = 30;
    w.addCollider({ x: this.x, y: this.y - 2, r: 9, owner: this });
  }
  interact() { G.restAt(this); }
  update(dt) {
    this.t += dt;
    if (!G.flags['lume_' + this.id] && G.player && dist(G.player.x, G.player.y, this.x, this.y) < 60) {
      G.flags['lume_' + this.id] = { map: G.world.key, x: this.x / TILE, y: this.y / TILE + 1.4, nome: this.nome };
      G.toast(__L("Lume acendido: {0}", this.nome));
      Audio2.sfx('shrine');
    }
  }
  draw(cx, cy) { drawFrame('prop/lume_da_origem', Math.floor(this.t * 8) % 6, 'down', this.x - cx, this.y - cy); }
}

class Lore extends Interactable {
  constructor(d, w) {
    super(d); this.text = d.text; this.key = 'prop/' + (d.n || 'tabua_runica'); this.prompt = __L("Ler");
    w.addCollider({ x: this.x - 7, y: this.y - 4, w: 14, h: 5, owner: this });
  }
  interact() {
    if (this.d.linhas) { G.say(this.d.titulo || __L("Placa"), this.d.linhas.map((l) => l[0] + ' ' + l[1]).join('   ·   ')); return; }
    const l = LORE[this.text]; G.say(l[0], l[1]); G.flags['lido_' + this.text] = true;
  }
  draw(cx, cy) { drawFrame(this.key, 0, 'down', this.x - cx, this.y - cy); }
}

class NPC extends Interactable {
  constructor(d, w) {
    super(d); this.k = d.k; this.id = d.id; this.nome = d.name; this.dir = d.face || 'down'; this.home = d.face || 'down';
    this.t = Math.random() * 2; this.r = 6; this.prompt = __L("Conversar"); this.iRange = 30;
    w.addCollider({ x: this.x, y: this.y - 2, r: 6, owner: this });
  }
  interact() {
    this.dir = dirOf(G.player.x - this.x, G.player.y - this.y);
    talkTo(this);
  }
  update(dt) {
    this.t += dt;
    const m = this.cineMove;
    if (m) {
      const d = dist(this.x, this.y, m.x, m.y);
      if (d < 1.5) { this.x = m.x; this.y = m.y; this.cineMove = null; this.moving = false; m.res(); }
      else { const st = Math.min(d, m.sp * dt); this.dir = dirOf(m.x - this.x, m.y - this.y, this.dir); this.x += (m.x - this.x) / d * st; this.y += (m.y - this.y) / d * st; this.moving = true; }
      return;
    }
    if (G.player && !G.cine && dist(G.player.x, G.player.y, this.x, this.y) > 60) this.dir = this.home;
  }
  canInteract() { return !this.hidden; }
  draw(cx, cy) {
    if (this.hidden) return;
    drawShadow(this.x - cx, this.y - cy, 7);
    if (this.k === 'eco') {
      const k = this.moving ? 'hero/walk' : 'hero/idle', sp = SPR[k];
      drawFrame(k, Math.floor(this.t * sp.fps) % sp.n, this.dir, this.x - cx, this.y - cy, { lut: 'vazio', alpha: 0.72 + 0.12 * Math.sin(this.t * 3) });
      return;
    }
    const k = 'npc/' + this.k + (this.moving ? '_walk' : '_idle'), sp = SPR[k];
    drawFrame(k, Math.floor(this.t * (this.moving ? 8 : 5)) % (sp ? sp.n : 4), this.dir, this.x - cx, this.y - cy);
  }
  get light() { return this.k === 'eco' ? [40, '#c08cff'] : null; }
  drawTop(cx, cy) {
    if (this.hidden || G.cine) return;
    const ind = npcIndicator(this.id);
    if (ind) drawFrame('ui/indicador_' + ind, Math.floor(G.world.time * 6) % 4, 'down', this.x - cx, this.y - cy - 36);
  }
}

class Hint extends Ent {
  constructor(d) { super(d); this.hidden = true; this.rr = (d.r || 3) * TILE; this.key = d.text; }
  update() {
    if (G.flags['hint_' + this.key] || !G.player) return;
    if (dist(G.player.x, G.player.y, this.x, this.y) < this.rr) {
      G.flags['hint_' + this.key] = true;
      const h = HINTS[this.key];
      G.toast(Input.lastDevice === 'touch' || Settings.touchVisible() ? h.touch : h.keys, 6);
    }
  }
}

class Exit extends Ent {
  constructor(d) { super(d); this.hidden = true; this.w = d.w * TILE; this.h = d.h * TILE; }
  update() {
    const p = G.player;
    if (!p || p.dead || G.transition) return;
    if (p.x > this.x && p.x < this.x + this.w && p.y > this.y - 4 && p.y < this.y + this.h + 4) {
      if (this.d.to === 'templo' && !G.flags['porta_porta_templo']) return;
      if (this.d.flag && !G.flags[this.d.flag]) return;
      G.changeMap(this.d.to, this.d.tx, this.d.ty, this.d.dir);
    }
  }
}

class Ring extends Ent {
  constructor(d) { super(d); this.rx = d.rx * TILE; this.ry = d.ry * TILE; this.hidden = true; }
  drawFloor(cx, cy) {
    const glow = G.boss && G.boss.active && !G.boss.dead;
    pixEllipse(this.x - cx, this.y - cy, this.rx, this.ry, glow ? '#e85cc8' : '#d8b050', false, 0.8);
    pixEllipse(this.x - cx, this.y - cy, this.rx * 0.82, this.ry * 0.82, glow ? '#a02d8c' : '#8a6a2a', false, 0.7);
    pixEllipse(this.x - cx, this.y - cy, this.rx * 0.4, this.ry * 0.4, glow ? '#e85cc8' : '#d8b050', false, 0.6);
  }
}

/* -------------------------------------------------------------- coletaveis */
class Pickup extends Ent {
  constructor(x, y, kind, val, qty) {
    super(null); this.x = x; this.y = y; this.kind = kind; this.val = val; this.qty = qty || 1;
    const a = Math.random() * Math.PI * 2, s = rand(30, 70);
    this.vx = Math.cos(a) * s; this.vy = Math.sin(a) * s * 0.6; this.z = 0; this.vz = 70; this.t = 0; this.r = 3;
  }
  update(dt) {
    this.t += dt;
    this.vz -= 260 * dt; this.z = Math.max(0, this.z + this.vz * dt);
    if (this.z === 0) { this.vx *= 0.85; this.vy *= 0.85; }
    G.world.move(this, this.vx * dt, this.vy * dt, SOLID_WALL);
    const p = G.player;
    if (p && !p.dead && this.t > 0.45) {
      const d = dist(p.x, p.y, this.x, this.y);
      if (d < 8) { this.collect(); return; }
      if (d < 48) { const k = (1 - d / 48) * 260 * dt; this.x += (p.x - this.x) / d * k * 1.6; this.y += (p.y - this.y) / d * k * 1.6; }
    }
    if (this.t > 120 && (this.kind === 'ecos' || this.kind === 'vida')) this.remove = true;
  }
  collect() {
    this.remove = true;
    if (this.kind === 'ecos') { G.ecos += this.val; Audio2.sfx('ecos'); G.world.text(this.x, this.y - 10, '+' + this.val, 'xp'); }
    else if (this.kind === 'item') G.giveItem(this.val, this.qty, true);
    else if (this.kind === 'vida') { const p = G.player; p.hp = Math.min(G.stats().maxHp, p.hp + this.val); G.world.text(this.x, this.y - 10, '+' + this.val, 'cura'); Audio2.sfx('heal'); }
    else if (this.kind === 'lost') {
      G.ecos += this.val; G.lostEcos = null; Audio2.sfx('heal');
      G.toast(__L("Você recuperou {0} ecos.", this.val));
      G.world.addFx('dissolver_luz', this.x, this.y - 10);
    }
  }
  draw(cx, cy) {
    const x = this.x - cx, y = this.y - cy - this.z - 3 + Math.sin(this.t * 4) * 1.5;
    drawShadow(this.x - cx, this.y - cy, 3);
    if (this.kind === 'ecos') {
      ctx.fillStyle = '#0e0a14'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      ctx.fillStyle = this.val >= 20 ? '#ffe69a' : '#b4c8f8'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 1, 1);
    } else if (this.kind === 'item') {
      const im = IMG['ic16/' + (ITEMS[this.val] ? ITEMS[this.val].icon : 'osso')];
      if (im) ctx.drawImage(im, Math.round(x - 8), Math.round(y - 10));
    } else if (this.kind === 'vida') {
      const im = IMG['ic16/coracao']; if (im) ctx.drawImage(im, Math.round(x - 8), Math.round(y - 11));
    } else if (this.kind === 'lost') {
      drawFrame('fx/orbe_vida', Math.floor(this.t * 10) % 6, 'down', x, y - 6, { alpha: 0.9 });
    }
  }
}

/* -------------------------------------------------------------- projeteis */
class Projectile extends Ent {
  constructor(o) {
    super(null);
    Object.assign(this, { x: o.x, y: o.y, vx: o.vx, vy: o.vy, dmg: o.dmg, owner: o.owner, key: o.key, pierce: !!o.pierce, r: o.r || 4, life: o.life || 1.6, t: 0, hitSet: new Set(), crit: o.crit || 0, kb: o.kb || 60, magic: !!o.magic, boss: !!o.boss, tipo: o.tipo || (o.magic ? 'arcano' : null), heavy: !!o.heavy });
    this.ang = Math.atan2(this.vy, this.vx); this.zy = 0; this.h = o.h || 10;
  }
  update(dt) {
    this.t += dt;
    if (this.t > this.life) { this.remove = true; return; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (G.world.solidAt(Math.floor(this.x / TILE), Math.floor(this.y / TILE), SOLID_WALL) || G.world.hits(this.x, this.y, 1, 0)) {
      this.remove = true; G.world.addFx(this.magic ? 'impacto_magico' : 'impacto', this.x, this.y - this.h); return;
    }
    if (this.owner === 'player') {
      for (const e of G.world.ents) {
        if (!e.hurtable || e.dead || this.hitSet.has(e)) continue;
        if (dist(e.x, e.y, this.x, this.y) < e.r + this.r + 2) {
          this.hitSet.add(e);
          e.takeHit(this.dmg, this.vx / Math.hypot(this.vx, this.vy), this.vy / Math.hypot(this.vx, this.vy), { kb: this.kb, crit: this.crit, magic: this.magic, tipo: this.tipo, heavy: this.heavy });
          if (G.run && this.magic) Run.onBoltHit(e, this);
          G.world.addFx(this.magic ? 'impacto_magico' : 'impacto', this.x, this.y - this.h);
          if (!this.pierce) { this.remove = true; return; }
        }
      }
      for (const e of G.world.ents) if (e.breakable && !e.frame && dist(e.x, e.y, this.x, this.y) < 8) e.hit();
    } else {
      const p = G.player;
      if (p && !p.dead && dist(p.x, p.y, this.x, this.y) < p.r + this.r) {
        if (p.receive(this.dmg, this.vx, this.vy, this)) { this.remove = true; G.world.addFx('impacto_magico', this.x, this.y - this.h); }
      }
    }
  }
  draw(cx, cy) {
    const s = SPR['fx/' + this.key];
    if (!s) return;
    drawShadow(this.x - cx, this.y - cy, 3);
    ctx.save(); ctx.translate(Math.round(this.x - cx), Math.round(this.y - cy - this.h)); ctx.rotate(this.ang);
    drawFrame('fx/' + this.key, Math.floor(this.t * s.fps) % s.n, 'down', 0, 0);
    ctx.restore();
  }
}

/* -------------------------------------------------------------- perigos (aneis, areas) */
class Hazard extends Ent {
  constructor(o) { super(null); Object.assign(this, o); this.t = 0; this.hitDone = false; this.zy = -500; }
  update(dt) {
    this.t += dt;
    const p = G.player;
    if (this.kind === 'aoe') {
      if (!this.hitDone && this.t >= this.delay) {
        this.hitDone = true;
        if (p && !p.dead && ((p.x - this.x) / this.rx) ** 2 + ((p.y - this.y) / (this.rx * 0.6)) ** 2 < 1) {
          if (p.receive(this.dmg, p.x - this.x, p.y - this.y, this) && this.erase) {
            const k = choice(['raio', 'ruptura', 'frasco']);
            G.erased = { k, t: Settings.v.dif === 'dificil' ? 7 : 4.5 };
            G.toast(__L("O Bibliotecário apagou {0} por alguns segundos!", { raio: __L("seu Raio Arcano"), ruptura: __L("sua Ruptura do Eclipse"), frasco: __L("seu Frasco da Origem") }[k]), 2.5);
          }
        }
        if (this.onHit) this.onHit();
      }
      if (this.t > this.delay + 0.15) this.remove = true;
    } else if (this.kind === 'ring') {
      const r = this.r0 + (this.r1 - this.r0) * Math.min(1, this.t / this.dur);
      this.cur = r;
      if (p && !p.dead && !this.hitDone) {
        const d = Math.hypot(p.x - this.x, (p.y - this.y) / 0.62);
        if (Math.abs(d - r) < 7) { if (p.receive(this.dmg, p.x - this.x, p.y - this.y, this)) this.hitDone = true; }
      }
      if (this.t > this.dur) this.remove = true;
    } else if (this.kind === 'beam') {
      const on = this.t >= this.warn && this.t < this.warn + this.act;
      if (on) {
        this.ang += (this.rot || 0) * dt;
        if (Math.floor(this.t * 30) % 3 === 0) G.world.addFx('impacto_magico', this.x + Math.cos(this.ang) * rand(20, this.len * 0.6), this.y + Math.sin(this.ang) * rand(20, this.len * 0.6) - 8);
        this.cd = (this.cd || 0) - dt;
        if (p && !p.dead && this.cd <= 0) {
          const dx = Math.cos(this.ang), dy = Math.sin(this.ang), px = p.x - this.x, py = p.y - this.y;
          const along = px * dx + py * dy, perp = Math.abs(px * dy - py * dx);
          if (along > 0 && along < this.len && perp < this.w / 2 + p.r) { if (p.receive(this.dmg, dy * (px * dy - py * dx > 0 ? 1 : -1), -dx * (px * dy - py * dx > 0 ? 1 : -1), this)) this.cd = 0.6; }
        }
      }
      if (this.t > this.warn + this.act) this.remove = true;
    }
  }
  drawTop(cx, cy) {
    if (this.kind !== 'beam') return;
    const x = this.x - cx, y = this.y - cy - 10, ex = x + Math.cos(this.ang) * this.len, ey = y + Math.sin(this.ang) * this.len;
    if (this.t < this.warn) {
      const k = this.t / this.warn;
      ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(this.t * 18));
      ctx.strokeStyle = '#ffe69a'; ctx.lineWidth = 1 + k * 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      return;
    }
    const s = SPR['fx/feixe_origem'];
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(this.ang);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffe69a'; ctx.fillRect(0, -this.w / 2 - 2, this.len, this.w + 4);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (s) { const fr = Math.floor(this.t * s.fps) % s.n; for (let d = 0; d < this.len; d += s.fw - 2) ctx.drawImage(s.img, fr * s.fw, 0, s.fw, s.fh, Math.round(d), -s.fh / 2, s.fw, s.fh); }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, -1, this.len, 2);
    ctx.restore();
  }
  drawFloor(cx, cy) {
    if (this.kind === 'aoe') {
      const k = Math.min(1, this.t / this.delay);
      pixEllipse(this.x - cx, this.y - cy, this.rx, this.rx * 0.6, this.c1 || '#c2401c', true, 0.18 + 0.2 * k);
      pixEllipse(this.x - cx, this.y - cy, this.rx * k, this.rx * 0.6 * k, this.c2 || '#f08a2e', false, 0.9);
      pixEllipse(this.x - cx, this.y - cy, this.rx, this.rx * 0.6, this.c3 || '#ffd27a', false, 0.9);
    } else if (this.kind === 'ring' && this.cur) {
      const a = 1 - this.t / this.dur * 0.6;
      pixEllipse(this.x - cx, this.y - cy, this.cur, this.cur * 0.62, this.c3 || '#ffe69a', false, a);
      pixEllipse(this.x - cx, this.y - cy, this.cur - 2, (this.cur - 2) * 0.62, this.c2 || '#d8b050', false, a);
      pixEllipse(this.x - cx, this.y - cy, this.cur - 4, (this.cur - 4) * 0.62, this.c1 || '#8a6a2a', false, a * 0.7);
    }
  }
}

/* -------------------------------------------------------------- Eco Perdido (Nyth) */
class EchoOrb extends Interactable {
  constructor(d) { super(d); this.id = d.id; this.t = Math.random() * 3; this.prompt = __L("Tocar o eco"); this.dead = !!G.flags['eco_' + d.id]; this.iRange = 30; }
  canInteract() { return !this.dead; }
  interact() { echoMemory(this); }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const y = this.y - cy - 14 + Math.sin(this.t * 2.2) * 3;
    drawShadow(this.x - cx, this.y - cy, 5);
    drawFrame('fx/orbe_vazio', Math.floor(this.t * 8) % 6, 'down', this.x - cx, y);
    if (Math.floor(this.t * 1.2) % 3 === 0) drawFrame('fx/aneis_eco', Math.floor((this.t * 1.2 % 1) * 6), 'down', this.x - cx, y, { alpha: 0.5 });
  }
  get light() { return [50, '#c08cff']; }
}

/* -------------------------------------------------------------- portal entre regioes */
class Portal extends Interactable {
  constructor(d) { super(d); this.t = 0; this.prompt = __L("Examinar o portal"); this.iRange = 26; this.key = 'prop/' + (d.n || 'portal_arcano'); }
  isOn() { return !this.d.flag || !!G.flags[this.d.flag]; }
  canInteract() { return !this.isOn() && !this.d.hideOff; }
  interact() { G.say(this.d.title || __L("Portal"), this.d.msg || __L("O portal está apagado.")); }
  update(dt) {
    this.t += dt;
    const p = G.player;
    if (!this.isOn() || !p || p.dead || G.transition || G.cine) return;
    if (dist(p.x, p.y, this.x, this.y) < 10) {
      Audio2.sfx('eclipse'); G.world.addFx('explosao_arcana', this.x, this.y - 16);
      if (this.d.chapter && !G.flags['cap' + this.d.chapter + '_iniciado']) { Story.chapterStart(this.d.chapter); return; }
      G.changeMap(this.d.to, this.d.tx, this.d.ty, this.d.dir || 'up');
    }
  }
  draw(cx, cy) {
    const on = this.isOn();
    if (!on && this.d.hideOff) return;
    drawFrame(this.key, on ? Math.floor(this.t * 8) % 6 : 0, 'down', this.x - cx, this.y - cy, { alpha: on ? 1 : 0.35 });
  }
  get light() { return this.isOn() ? [70, '#c08cff'] : null; }
}

/* -------------------------------------------------------------- pagina perdida (colecionavel) */
class PageNote extends Interactable {
  constructor(d) { super(d); this.id = d.id; this.t = Math.random() * 4; this.prompt = __L("Pegar a página"); this.iRange = 26; }
  interact() { this.dead = true; Side.pageFound(this); }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const y = this.y - cy - 8 + Math.sin(this.t * 2.4) * 2, im = IMG['ic16/pagina_em_branco'];
    drawShadow(this.x - cx, this.y - cy, 4);
    if (im) ctx.drawImage(im, Math.round(this.x - cx - 8), Math.round(y - 8));
    if (Math.floor(this.t * 1.5) % 2 === 0) drawFrame('fx/brilho_interacao', Math.floor(this.t * 8) % 4, 'down', this.x - cx, y - 4);
  }
  get light() { return [34, '#ffe9b0']; }
}

/* -------------------------------------------------------------- mural de cacadas */
class Board extends Interactable {
  constructor(d, w) {
    super(d); this.prompt = __L("Ler o Mural de Caçadas"); this.iRange = 28;
    w.addCollider({ x: this.x, y: this.y - 2, r: 6, owner: this });
  }
  interact() { UI.openBounties(); }
  draw(cx, cy) {
    drawShadow(this.x - cx, this.y - cy, 8);
    drawFrame('prop/' + (this.d.n || 'tabua_runica'), 0, 'down', this.x - cx, this.y - cy);
    if (Side.bountyNew()) drawFrame('fx/brilho_interacao', Math.floor(performance.now() / 120) % 4, 'down', this.x - cx, this.y - cy - 22);
  }
}

/* =====================================================================
   Cutscenes: barras de cinema, camera roteirizada, legendas, cartazes,
   cenas ilustradas desenhadas no canvas e pulo de cena.
   ===================================================================== */
const Cine = {
  active: false, skipping: false, cam: null, tw: null, scene: null, sceneT: 0, waits: [], tweens: [], cap: null,
  el() {
    if (!this._el) {
      this._el = $('#cine'); this.capEl = $('#cinecap'); this.titleEl = $('#cinetitle'); this.flashEl = $('#cineflash'); this.plateEl = $('#cineplate');
      $('#cineskip').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.skip(); });
      this.capEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.advanceCaption(); });
    }
    return this._el;
  },
  begin(o) {
    o = o || {};
    this.el();
    this.active = true; this.skipping = false; G.cine = true; this.cam = null; this.tw = null; this.noskip = !!o.noskip;
    document.body.classList.add('cine');
    this._el.classList.toggle('noskip', this.noskip);
    this.bars(o.bars !== false);
    Input.clear();
  },
  end() {
    this.el();
    this.bars(false); this.plate(null); this.cam = null; this.tw = null; this.scene = null; this.active = false; G.cine = false; this.skipping = false;
    this.tweens = []; this.hideCaption(); this.hideTitle();
    for (const w of this.waits) w.res(); this.waits = [];
    document.body.classList.remove('cine');
    if (G.player) { G.player.cineMove = null; G.player.forceFrame = undefined; G.player.hidden = false; }
    Input.clear();
  },
  bars(on) { this.el().classList.toggle('bars', !!on); },
  /* --------------------------------------------------- tempo */
  wait(s) {
    return new Promise((res) => {
      if (this.skipping || !s) return res();
      this.waits.push({ t: s, res });
    });
  },
  tween(dur, fn, ease) {
    return new Promise((res) => {
      if (this.skipping || dur <= 0) { fn(1); return res(); }
      this.tweens.push({ t: 0, dur, fn, res, ease: ease || ((k) => k) });
    });
  },
  update(dt) {
    if (this.waits.length) {
      for (const w of this.waits) w.t -= dt;
      const done = this.waits.filter((w) => w.t <= 0);
      this.waits = this.waits.filter((w) => w.t > 0);
      for (const w of done) w.res();
    }
    if (this.tweens.length) {
      for (const t of this.tweens) { t.t += dt; t.fn(t.ease(Math.min(1, t.t / t.dur))); }
      const done = this.tweens.filter((t) => t.t >= t.dur);
      this.tweens = this.tweens.filter((t) => t.t < t.dur);
      for (const t of done) t.res();
    }
    if (this.tw) {
      const w = this.tw; w.t += dt;
      const k = Math.min(1, w.t / w.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.cam = { x: lerp(w.x0, w.x1, e), y: lerp(w.y0, w.y1, e) };
      if (k >= 1) { this.tw = null; w.res(); }
    }
    if (this.scene) this.sceneT += dt;
    // legenda (maquina de escrever)
    const c = this.cap;
    if (c && c.shown < c.text.length) {
      c.shown = Math.min(c.text.length, c.shown + dt * 42);
      c.tEl.textContent = c.text.slice(0, Math.floor(c.shown));
    } else if (c && c.auto !== null) {
      c.auto -= dt;
      if (c.auto <= 0) this.advanceCaption();
    }
    if (this.active) {
      if (Input.pressed('pause') && !UI.dlg && !this.noskip) this.skip();
      else if (this.cap && (Input.pressed('confirm') || Input.pressed('attack') || Input.pressed('interact'))) this.advanceCaption();
      if (!UI.dlg) for (const a of ['attack', 'interact', 'confirm', 'pause', 'dodge', 'heavy']) Input.consume(a);
    }
  },
  skip() {
    if (!this.active || this.noskip || this.skipping) return;
    this.skipping = true;
    Audio2.sfx('menu');
    for (const w of this.waits) w.res(); this.waits = [];
    for (const t of this.tweens) { t.fn(1); t.res(); } this.tweens = [];
    if (this.tw) { this.cam = { x: this.tw.x1, y: this.tw.y1 }; const r = this.tw.res; this.tw = null; r(); }
    if (this.cap) this.advanceCaption(true);
    this.hideTitle();
    if (UI.dlg && !UI.dlg.opts) UI.closeDlg(0);
    for (const e of (G.world ? G.world.ents : [])) if (e.cineMove) { e.x = e.cineMove.x; e.y = e.cineMove.y; const r = e.cineMove.res; e.cineMove = null; r(); }
  },
  /* --------------------------------------------------- camera */
  camCenter() {
    if (this.cam) return this.cam;
    const w = G.world;
    return { x: w.cam.x + VW / 2, y: w.cam.y + VH / 2 + 8 };
  },
  camAt(x, y) { this.cam = { x, y }; this.tw = null; },
  pan(x, y, dur) {
    const c = this.camCenter();
    return new Promise((res) => {
      if (this.skipping || !dur) { this.cam = { x, y }; return res(); }
      this.tw = { x0: c.x, y0: c.y, x1: x, y1: y, t: 0, dur, res };
    });
  },
  release() { this.cam = null; this.tw = null; },
  target() { return this.cam ? { x: this.cam.x, y: this.cam.y } : null; },
  /* --------------------------------------------------- atores */
  walk(ent, x, y, sp) {
    return new Promise((res) => {
      if (this.skipping) { ent.x = x; ent.y = y; return res(); }
      ent.cineMove = { x, y, sp: sp || 52, res };
    });
  },
  /* --------------------------------------------------- textos */
  caption(text, auto) {
    this.el();
    return new Promise((res) => {
      if (this.skipping) return res();
      this.hideCaption();
      const tEl = h('span');
      this.capEl.innerHTML = ''; this.capEl.append(tEl, h('i', null, '▼'));
      this.capEl.classList.add('on');
      this.cap = { text, shown: 0, tEl, res, auto: auto === undefined ? 2.6 + text.length * 0.045 : auto };
    });
  },
  advanceCaption(force) {
    const c = this.cap; if (!c) return;
    if (!force && c.shown < c.text.length) { c.shown = c.text.length; c.tEl.textContent = c.text; return; }
    this.cap = null; this.capEl.classList.remove('on');
    c.res();
  },
  hideCaption() { if (this.capEl) this.capEl.classList.remove('on'); if (this.cap) { const r = this.cap.res; this.cap = null; r(); } },
  title(k, t, s, dur, color, low) {
    this.el();
    const el = this.titleEl;
    el.innerHTML = '';
    el.style.setProperty('--tc', color || '#f3d36b');
    el.append(h('div', { class: 'k' }, k || ''), h('div', { class: 't' }, t || ''), h('div', { class: 'ln' }), h('div', { class: 's' }, s || ''));
    el.className = low ? 'on low' : 'on';
    return this.wait(dur || 3).then(() => this.hideTitle());
  },
  hideTitle() { if (this.titleEl) this.titleEl.className = ''; },
  /* pintura de fundo em tela cheia (quadros do video de introducao) com movimento lento de camera */
  plate(key, mov) {
    this.el();
    const el = this.plateEl, im = key ? IMG['cine/' + key] : null;
    if (!el) return;
    if (!im) { el.className = ''; return; }
    el.style.backgroundImage = `url(${im.src})`;
    el.className = ''; void el.offsetWidth;
    el.className = Settings.v.reduz ? 'on' : (mov === 'kb2' ? 'on kb2' : 'on kb1');
  },
  flash(color, dur) {
    this.el();
    const f = this.flashEl;
    f.style.background = color || '#fff';
    f.style.transition = 'none'; f.style.opacity = Settings.v.reduz ? '0.3' : '1'; void f.offsetWidth;
    f.style.transition = `opacity ${dur || 0.8}s ease-out`; f.style.opacity = '0';
  },
  /* --------------------------------------------------- cenas ilustradas */
  setScene(fn) { this.scene = fn; this.sceneT = 0; },
  drawScene(dt) { ctx.save(); try { this.scene(this.sceneT, dt); } finally { ctx.restore(); } },
};
async function csay(who, text) { if (Cine.skipping) return; return UI.talk(who, text); }

/* ------------------------------------------------------------ desenho auxiliar das cenas */
const SceneFX = {
  stars: null,
  ensureStars() {
    if (this.stars && this.stars.w === VW && this.stars.h === VH) return;
    const s = []; let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < Math.round(VW * VH / 260); i++) s.push([rnd() * VW, rnd() * VH, rnd(), rnd() < 0.12]);
    this.stars = { w: VW, h: VH, s };
  },
  sky(t, top, bot) {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, top || '#07050c'); g.addColorStop(1, bot || '#160d24');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    this.ensureStars();
    for (const [x, y, p, big] of this.stars.s) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1 + p * 2) + p * 40));
      ctx.globalAlpha = a; ctx.fillStyle = p > 0.8 ? '#ffe9b0' : (p > 0.5 ? '#c8c0ff' : '#ffffff');
      ctx.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, big ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  },
  glow(x, y, r, color, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a === undefined ? 1 : a; ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  },
  disc(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(Math.round(x), Math.round(y), r, 0, Math.PI * 2); ctx.fill(); },
  eclipse(x, y, r, t, cover) {
    // sol, lua e coroa
    this.glow(x, y, r * 4, 'rgba(255,190,90,.55)', 0.6 + 0.2 * Math.sin(t * 1.3));
    this.disc(x, y, r + 1, '#ffe9b0');
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + t * 0.15, l = r * (1.25 + 0.25 * Math.sin(t * 2 + i * 1.7)) * (0.4 + 0.6 * cover);
      ctx.strokeStyle = i % 2 ? 'rgba(243,211,107,.85)' : 'rgba(181,92,232,.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2)); ctx.lineTo(x + Math.cos(a) * (r + l), y + Math.sin(a) * (r + l)); ctx.stroke();
    }
    const mx = x + (1 - cover) * r * 2.4;
    this.disc(mx, y, r, '#05030a');
    if (cover > 0.95) { ctx.strokeStyle = '#b45ce8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, Math.PI * 2); ctx.stroke(); }
  },
  silhouette(t, y0, color, seed, amp) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, VH);
    for (let x = 0; x <= VW; x += 4) {
      const v = Math.sin((x + seed * 97) * 0.021) * amp + Math.sin((x + seed * 31) * 0.057) * amp * 0.45 + Math.sin((x + seed) * 0.13) * amp * 0.15;
      ctx.lineTo(x, y0 - v);
    }
    ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  },
  particles: [],
  motes(t, dt, kind, n, dir) {
    const P = this.particles;
    while (P.length < n) P.push({ x: Math.random() * VW, y: Math.random() * VH, v: 0.4 + Math.random(), p: Math.random() * 6 });
    while (P.length > n) P.pop();
    const im = IMG['pt/' + kind];
    for (const q of P) {
      q.y += (dir || -1) * q.v * 14 * dt; q.x += Math.sin(t * 0.8 + q.p) * 6 * dt;
      if (q.y < -8) { q.y = VH + 4; q.x = Math.random() * VW; } if (q.y > VH + 8) { q.y = -4; q.x = Math.random() * VW; }
      ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t + q.p));
      if (im) ctx.drawImage(im, Math.round(q.x), Math.round(q.y)); else { ctx.fillStyle = '#ffd890'; ctx.fillRect(q.x, q.y, 1, 1); }
    }
    ctx.globalAlpha = 1;
  },
  vignette(a) {
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.3, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(4,2,8,${a === undefined ? 0.75 : a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  },
  sprite(key, x, y, t, o) {
    const s = SPR[key]; if (!s) return;
    o = o || {};
    let f = Math.floor(t * s.fps * (o.speed || 1));
    f = o.once ? Math.min(s.n - 1, f) : f % s.n;
    drawFrame(key, f, o.dir || 'down', x, y, o);
  },
};

/* ------------------------------------------------------------ cenas da abertura */
const KINGDOM_COLORS = ['#8fe87a', '#ff9a4a', '#c19cff', '#7cc8ff', '#ffe69a'];
const KINGDOM_NAMES = [__L("VEYRA"), __L("KAEL"), __L("NYTH"), __L("ILYRA"), __L("ERYND")];
const Scenes = {
  origem(t, dt, burst) {
    SceneFX.sky(t, '#05030a', '#140b22');
    const cx = VW / 2, cy = VH / 2 - 6;
    SceneFX.glow(cx, cy, 110, 'rgba(255,230,154,.55)', 0.7 + 0.2 * Math.sin(t * 2));
    // cinco luzes em orbita
    for (let i = 0; i < 5; i++) {
      const a = t * 0.9 + i * Math.PI * 2 / 5;
      let r = 52 + Math.sin(t * 1.7 + i) * 3, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.55;
      if (burst !== undefined && burst > 0) { const k = Math.min(1, burst); const ex = [0.08, 0.92, 0.12, 0.88, 0.5][i] * VW, ey = [0.2, 0.22, 0.85, 0.82, 0.08][i] * VH; x = lerp(x, ex, k * k); y = lerp(y, ey, k * k); }
      SceneFX.glow(x, y, 16, KINGDOM_COLORS[i], 0.9);
      ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    }
    if (burst === undefined || burst < 0.2) SceneFX.sprite('boss/a_origem_p1_idle', cx, cy + 86, t);
    SceneFX.motes(t, dt, 'luz', 26, -1);
    SceneFX.vignette(0.7);
  },
  ruptura(t, dt) {
    // a Origem racha e se parte em cinco
    if (t < 1.15) { SceneFX.sky(t, '#05030a', '#140b22'); SceneFX.glow(VW / 2, VH / 2, 120, 'rgba(255,230,154,.6)', 0.8); SceneFX.sprite('boss/a_origem_transicao_1_2', VW / 2, VH / 2 + 80, t, { once: true }); }
    else Scenes.origem(t, dt, (t - 1.15) / 1.6);
    if (t > 2.9) {
      ctx.font = 'bold 8px Georgia, serif'; ctx.textAlign = 'center';
      for (let i = 0; i < 5; i++) {
        const a = clamp((t - 2.9 - i * 0.18) / 0.6, 0, 1);
        const ex = [0.08, 0.92, 0.12, 0.88, 0.5][i] * VW, ey = [0.2, 0.22, 0.85, 0.82, 0.08][i] * VH;
        ctx.globalAlpha = a; ctx.fillStyle = '#0e0a14'; ctx.fillText(KINGDOM_NAMES[i], clamp(ex, 22, VW - 22) + 1, clamp(ey + 16, 12, VH - 6) + 1);
        ctx.fillStyle = KINGDOM_COLORS[i]; ctx.fillText(KINGDOM_NAMES[i], clamp(ex, 22, VW - 22), clamp(ey + 16, 12, VH - 6));
      }
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
  },
  eclipse(t, dt) {
    const cover = clamp(t / 4, 0, 1);
    SceneFX.sky(t, cover > 0.9 ? '#05030a' : '#1a0f2a', '#2a1630');
    ctx.fillStyle = `rgba(5,3,10,${cover * 0.6})`; ctx.fillRect(0, 0, VW, VH);
    SceneFX.eclipse(VW / 2, VH * 0.36, Math.min(VW, VH) * 0.13, t, cover);
    SceneFX.silhouette(t, VH * 0.78, '#1b1226', 3, 10);
    SceneFX.silhouette(t, VH * 0.9, '#0e0a14', 9, 6);
    // ruinas em silhueta
    for (const [k, x] of [['prop/pilar', 0.18], ['prop/arco_ruina', 0.5], ['prop/pilar_quebrado', 0.78], ['prop/estatua_sem_cabeca', 0.66]]) {
      const s = SPR[k]; if (!s) continue;
      drawFrame(k, 0, 'down', Math.round(VW * x), Math.round(VH * 0.93), { tint: '#120c1c' });
    }
    SceneFX.motes(t, dt, 'vazio', 34, -1);
    SceneFX.vignette(0.8);
  },
  aurora(t, dt) {
    // amanhecer usado no epilogo e nos creditos
    const k = clamp(t / 8, 0, 1);
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, k < 0.5 ? '#0b0716' : '#2a2050'); g.addColorStop(0.7, k < 0.5 ? '#2a1630' : '#e08a5a'); g.addColorStop(1, '#ffd890');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    SceneFX.ensureStars();
    ctx.globalAlpha = 1 - k;
    for (const [x, y, p] of SceneFX.stars.s) { if (y < VH * 0.6) { ctx.fillStyle = '#fff'; ctx.fillRect(x | 0, y | 0, 1, 1); } }
    ctx.globalAlpha = 1;
    SceneFX.glow(VW / 2, VH * 0.82 - k * 30, 120, 'rgba(255,220,150,.8)', 0.5 + 0.5 * k);
    SceneFX.disc(VW / 2, VH * 0.82 - k * 30, 14, '#fff2c0');
    SceneFX.silhouette(t, VH * 0.84, '#3a2440', 5, 9);
    SceneFX.silhouette(t, VH * 0.94, '#1b1226', 11, 5);
    SceneFX.motes(t, dt, 'luz', 22, -1);
  },
};

/* ------------------------------------------------------------ escuridao e clima nos mapas */
const Atmos = {
  cv: null, g: null, parts: [],
  drawDark(w, cx, cy, dark) {
    if (dark <= 0.01) return;
    if (!this.cv || this.cv.width !== VW || this.cv.height !== VH) { this.cv = document.createElement('canvas'); this.cv.width = VW; this.cv.height = VH; this.g = this.cv.getContext('2d'); }
    const g = this.g;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, VW, VH);
    g.fillStyle = `rgba(4,2,10,${dark})`; g.fillRect(0, 0, VW, VH);
    g.globalCompositeOperation = 'destination-out';
    const lights = [];
    const p = G.player;
    if (p && !p.hidden) lights.push([p.x, p.y - 10, 74 + 6 * Math.sin(w.time * 3), null]);
    for (const e of w.ents) {
      let L = null;
      if (e instanceof Shrine) L = [86, '#ffe69a'];
      else if (e instanceof Prop) L = LIGHTS[e.d.n];
      else if (e instanceof Projectile && e.owner !== 'player') L = [24, '#c08cff'];
      else if (e.light) L = e.light;
      if (!L) continue;
      const x = e.x - cx, y = e.y - cy;
      if (x < -L[0] || y < -L[0] || x > VW + L[0] || y > VH + L[0] + 40) continue;
      lights.push([e.x, e.y - 12, L[0] * (0.94 + 0.06 * Math.sin(w.time * 5 + e.x)), L[1]]);
    }
    for (const [x, y, r] of lights) {
      const gr = g.createRadialGradient(x - cx, y - cy, 0, x - cx, y - cy, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
    }
    ctx.drawImage(this.cv, 0, 0);
    // brilho colorido aditivo
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, c] of lights) {
      if (!c) continue;
      const gr = ctx.createRadialGradient(x - cx, y - cy, 0, x - cx, y - cy, r * 0.7);
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.16; ctx.fillStyle = gr; ctx.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  },
  WEATHER: {
    cinzas: { pt: 'cinza', n: 46, vx: 6, vy: 16, alt: 'brasa', altP: 0.25 },
    esporos: { pt: 'luz', n: 26, vx: 4, vy: -6 },
    vazio: { pt: 'vazio', n: 34, vx: 3, vy: -10 },
    paginas: { pt: 'pagina', n: 16, vx: 10, vy: 9, alt: 'luz', altP: 0.4 },
    arcano: { pt: 'arcano', n: 28, vx: 2, vy: -12, alt: 'circulo', altP: 0.3 },
  },
  drawWeather(w, cx, cy, dt, kind) {
    const W = this.WEATHER[kind]; if (!W) return;
    const P = this.parts;
    if (this._kind !== kind) { this._kind = kind; P.length = 0; }
    while (P.length < W.n) P.push({ x: Math.random() * VW, y: Math.random() * VH, s: 0.5 + Math.random(), p: Math.random() * 6, alt: W.alt && Math.random() < W.altP });
    for (const q of P) {
      q.x += (W.vx * q.s + Math.sin(w.time * 0.7 + q.p) * 5) * dt; q.y += W.vy * q.s * dt;
      const sx = ((q.x - cx * 0.35 * q.s) % VW + VW) % VW, sy = ((q.y - cy * 0.35 * q.s) % VH + VH) % VH;
      const im = IMG['pt/' + (q.alt ? W.alt : W.pt)];
      ctx.globalAlpha = 0.3 + 0.4 * Math.abs(Math.sin(w.time * 0.9 + q.p));
      if (im) ctx.drawImage(im, Math.round(sx) - 4, Math.round(sy) - 4);
    }
    ctx.globalAlpha = 1;
  },
  tint(color, a) { if (!color || !a) return; ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; },
};

/* =====================================================================
   Ambiente de cada regiao: particulas proprias (folhas, vaga-lumes, neve,
   brasas, nevoa, poeira de luz), raios de sol, brilho na agua e cor do ar.
   ===================================================================== */
const Ambiente = {
  P: {}, cache: {},
  // camadas por regiao: img = sprite de particula; glow = ponto de luz; neve; nevoa = manchas de neblina; raios = feixes de luz
  CAMADAS: {
    floresta: [{ t: 'img', pt: 'folha', n: 12, vx: 10, vy: 15, rot: 1 }, { t: 'glow', c: '#e4ff8a', n: 9, r: 5 }, { t: 'raios', c: '#fff2b0', a: 0.05 }],
    bosque: [{ t: 'img', pt: 'folha', n: 10, vx: 8, vy: 13, rot: 1 }, { t: 'glow', c: '#b8ff9a', n: 12, r: 5 }, { t: 'raios', c: '#f4ffd0', a: 0.045 }],
    ruinas: [{ t: 'glow', c: '#ffe2a0', n: 12, r: 3, lento: 1 }, { t: 'raios', c: '#fff6d8', a: 0.05 }],
    planalto: [{ t: 'nevoa', c: '#e8dcc0', n: 4, a: 0.05 }, { t: 'glow', c: '#fff0c0', n: 6, r: 3, lento: 1 }],
    nyth: [{ t: 'nevoa', c: '#9a7cff', n: 6, a: 0.07 }, { t: 'glow', c: '#c9a6ff', n: 8, r: 4 }],
    pantano: [{ t: 'nevoa', c: '#7fae8a', n: 6, a: 0.08 }, { t: 'glow', c: '#9dff6a', n: 16, r: 5 }],
    ilyra: [{ t: 'glow', c: '#9fd8ff', n: 12, r: 4, lento: 1 }],
    erynd: [{ t: 'glow', c: '#ffe69a', n: 9, r: 4, lento: 1 }],
    cordilheira: [{ t: 'neve', n: 46 }, { t: 'nevoa', c: '#d8f4ff', n: 3, a: 0.05 }],
    kael: [{ t: 'glow', c: '#ff8a3a', n: 8, r: 4, sobe: 1 }],
    campos: [{ t: 'glow', c: '#ff8a3a', n: 8, r: 4, sobe: 1 }, { t: 'nevoa', c: '#8a7a70', n: 3, a: 0.05 }],
    fornalha: [{ t: 'glow', c: '#ff6a20', n: 18, r: 5, sobe: 1.6 }],
    interior: [{ t: 'glow', c: '#ffe6b0', n: 10, r: 3, lento: 1 }, { t: 'raios', c: '#ffe8b0', a: 0.04 }],
  },
  COR: {
    floresta: ['#ffd88a', 0.035], bosque: ['#9aff7a', 0.03], ruinas: ['#ffe2a0', 0.03], planalto: ['#e8c890', 0.04], nyth: ['#6a3fb0', 0.07],
    pantano: ['#3f7a5a', 0.07], ilyra: ['#5aa8ff', 0.05], erynd: ['#ffd36a', 0.04], cordilheira: ['#9fe8ff', 0.05],
  },
  brilho(c, r) {
    const k = c + r;
    if (this.cache[k]) return this.cache[k];
    const s = r * 4, cv = document.createElement('canvas'); cv.width = cv.height = s;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, c); gr.addColorStop(0.18, c + 'cc'); gr.addColorStop(0.45, c + '33'); gr.addColorStop(1, c + '00');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return (this.cache[k] = cv);
  },
  chave(w) { const Z = w.Z(); return w.def && w.def.interior ? 'interior' : (Z && Z.key) || w.key; },
  /* brilho na agua (desenhado no chao, antes dos personagens) */
  chao(w, cx, cy) {
    if (!w.grid) return;
    const x0 = Math.max(0, Math.floor(cx / TILE)), y0 = Math.max(0, Math.floor(cy / TILE));
    const x1 = Math.min(w.W - 1, Math.ceil((cx + VW) / TILE)), y1 = Math.min(w.H - 1, Math.ceil((cy + VH) / TILE));
    const fase = Math.floor(w.time * 3);
    ctx.fillStyle = '#ffffff';
    for (let y = y0; y <= y1; y++) {
      const row = w.grid[y];
      for (let x = x0; x <= x1; x++) {
        if (row[x] !== '~') continue;
        const h = ((x * 73856093) ^ (y * 19349663) ^ (fase * 83492791)) >>> 0;
        if (h % 100 > 7) continue;
        ctx.globalAlpha = 0.35 + (h % 7) * 0.05;
        const px = x * TILE + (h % 11) - cx, py = y * TILE + ((h >> 4) % 11) - cy;
        ctx.fillRect(Math.round(px), Math.round(py), 3, 1); ctx.fillRect(Math.round(px) + 1, Math.round(py) - 1, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  },
  /* camadas no ar (depois dos personagens) */
  draw(w, cx, cy, dt) {
    const k = this.chave(w), C = this.CAMADAS[k], red = Settings.v.reduz;
    if (!w.def || !w.def.tint) { const cor = this.COR[k]; if (cor && !(w.Z() && w.Z().tint)) Atmos.tint(cor[0], cor[1]); }
    if (!C) return;
    const T = w.time;
    C.forEach((L, i) => {
      if (red && (L.t === 'raios' || L.t === 'nevoa')) return;
      const id = k + i, n = red ? Math.ceil((L.n || 1) / 2) : (L.n || 1);
      let P = this.P[id];
      if (!P || P.length !== n) P = this.P[id] = Array.from({ length: n }, () => ({ x: Math.random() * VW, y: Math.random() * VH, s: 0.5 + Math.random(), p: Math.random() * 6.28 }));
      if (L.t === 'raios') return this.raios(L, T, cx);
      ctx.save();
      if (L.t === 'glow') ctx.globalCompositeOperation = 'lighter';
      for (const q of P) {
        if (L.t === 'img') { q.x += (L.vx * q.s + Math.sin(T * 1.3 + q.p) * 12) * dt; q.y += L.vy * q.s * dt; }
        else if (L.t === 'glow') {
          const sp = L.lento ? 4 : 9;
          q.x += Math.sin(T * 0.6 + q.p * 3) * sp * dt; q.y += (Math.cos(T * 0.5 + q.p * 2) * sp - (L.sobe ? 14 * L.sobe * q.s : 0)) * dt;
        } else if (L.t === 'neve') { q.x += (6 + Math.sin(T + q.p) * 8) * q.s * dt; q.y += 18 * q.s * dt; }
        else if (L.t === 'nevoa') { q.x += 5 * q.s * dt; q.y += Math.sin(T * 0.2 + q.p) * 2 * dt; }
        const par = L.t === 'nevoa' ? 0.6 : 0.35 * q.s;
        const sx = ((q.x - cx * par) % VW + VW) % VW, sy = ((q.y - cy * par) % VH + VH) % VH;
        if (L.t === 'img') {
          const im = IMG['pt/' + L.pt]; if (!im) continue;
          ctx.globalAlpha = 0.75; ctx.setTransform(1, 0, 0, 1, Math.round(sx), Math.round(sy)); ctx.rotate(Math.sin(T * 2 + q.p) * 1.2);
          ctx.drawImage(im, -4, -4); ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else if (L.t === 'glow') {
          const pul = 0.45 + 0.55 * Math.abs(Math.sin(T * (1.2 + q.s) + q.p));
          const im = this.brilho(L.c, L.r);
          ctx.globalAlpha = pul * 0.9; ctx.drawImage(im, Math.round(sx - im.width / 2), Math.round(sy - im.height / 2));
        } else if (L.t === 'neve') {
          ctx.globalAlpha = 0.5 + q.s * 0.3; ctx.fillStyle = '#f4fbff'; ctx.fillRect(Math.round(sx), Math.round(sy), q.s > 1.1 ? 2 : 1, q.s > 1.1 ? 2 : 1);
        } else if (L.t === 'nevoa') {
          const im = this.brilho(L.c, 30);
          ctx.globalAlpha = L.a * 3; ctx.drawImage(im, Math.round(sx - 120), Math.round(sy - 60), 240, 120);
        }
      }
      ctx.restore();
    });
  },
  raios(L, T, cx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = L.c;
    for (let i = 0; i < 3; i++) {
      const base = ((i * 170 - cx * 0.15 + Math.sin(T * 0.15 + i) * 30) % (VW + 200) + VW + 200) % (VW + 200) - 100;
      ctx.globalAlpha = L.a * (0.6 + 0.4 * Math.sin(T * 0.4 + i * 2));
      ctx.beginPath(); ctx.moveTo(base, -10); ctx.lineTo(base + 46, -10); ctx.lineTo(base + 46 + VH * 0.55, VH + 10); ctx.lineTo(base + VH * 0.55, VH + 10); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  },
};

/* ------------------------------------------------------------ objetos vivos: vento nas arvores, sombras, brilhos */
const BALANCA = { carvalho: 0.03, carvalho_frutos: 0.03, pinheiro: 0.022, pinheiro_cinzas: 0.022, arvore_morta: 0.018, arvore_ancestral: 0.012,
  samambaia: 0.07, arbusto: 0.05, arbusto_bagas: 0.05, flores: 0.08, cogumelos_luz: 0.04, vitoria_regia: 0.03, menir_vinhas: 0.01 };
const SOMBRA = { carvalho: 15, carvalho_frutos: 15, pinheiro: 11, pinheiro_cinzas: 11, arvore_morta: 10, arvore_ancestral: 22, casa_pedra: 28, cabana: 26,
  casa_arruinada: 24, tenda_guerra: 17, poco: 10, forja: 13, estatua_chorosa: 9, estatua_sem_cabeca: 9, obelisco_runico: 8, pilar: 7, pilar_arcano: 7,
  rocha: 8, pedregulho: 10, barril: 6, caixote: 7, bigorna: 7, maquina_latao: 11, telescopio: 8, poste_lampiao: 4, braseiro: 6 };
Prop.prototype.draw = function (cx, cy) {
  const n = this.d.n, x = this.x - cx, y = this.y - cy, sh = SOMBRA[n];
  if (sh) drawShadow(x, y + 1, sh);
  const k = BALANCA[n];
  if (k && !Settings.v.reduz) {
    const T = G.world ? G.world.time : 0;
    const s = Math.sin(T * 1.25 + this.x * 0.045 + this.y * 0.02) * k + Math.sin(T * 3.1 + this.x * 0.1) * k * 0.25;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.transform(1, 0, -s, 1, 0, 0);
    drawFrame(this.key, this.frame, 'down', 0, 0); ctx.restore();
    return;
  }
  drawFrame(this.key, this.frame, 'down', x, y);
};
Object.assign(Ambiente, {
  /* brilho colorido das luzes tambem de dia + fagulhas subindo dos Lumes + reflexo nos baus fechados */
  luzes(w, cx, cy) {
    if (w.darkCur > 0.05) return; // nos lugares escuros quem desenha e o Atmos.drawDark
    const T = w.time;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const e of w.ents) {
      const x = e.x - cx, y = e.y - cy;
      if (x < -60 || y < -60 || x > VW + 60 || y > VH + 90) continue;
      let L = null;
      if (e instanceof Shrine) L = [70, '#ffe69a'];
      else if (e instanceof Prop) L = LIGHTS[e.d.n];
      else if (e.light && !(e instanceof Player)) L = e.light;
      if (L && L[1]) {
        const im = this.brilho(L[1], Math.round(L[0] / 4));
        ctx.globalAlpha = 0.22 + 0.06 * Math.sin(T * 4 + e.x);
        ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y - 12 - im.height / 2));
      }
      if (e instanceof Shrine) {
        const im = this.brilho('#ffe69a', 3);
        for (let i = 0; i < 6; i++) {
          const f = (T * 0.35 + i / 6) % 1;
          ctx.globalAlpha = Math.sin(f * Math.PI) * 0.85;
          ctx.drawImage(im, Math.round(x + Math.sin(T * 1.5 + i * 2.1) * 9 - 6), Math.round(y - 14 - f * 46 - 6));
        }
      } else if (e instanceof Chest && !e.open) {
        const f = (T * 0.5 + e.x * 0.01) % 3;
        if (f < 0.5) { const im = this.brilho('#fff4c0', 3); ctx.globalAlpha = Math.sin(f / 0.5 * Math.PI); ctx.drawImage(im, Math.round(x + 4 - 6), Math.round(y - 14 - 6)); }
      }
    }
    ctx.restore();
  },
});

/* =====================================================================
   Apresentacao 2.5D: profundidade assada no chao (oclusao ambiente junto
   as paredes, luz de borda no topo dos muros, base escura das faces),
   sombras projetadas dos objetos altos e silhuetas de primeiro plano com
   paralaxe. Tudo calculado uma vez por mapa ou reduzido no modo leve.
   ===================================================================== */
const Profundidade = {
  SOL: { c: -0.5, d: -0.3, a: 0.2 }, // direcao/comprimento/forca das sombras projetadas
  PROJETA: new Set(['carvalho', 'carvalho_frutos', 'pinheiro', 'pinheiro_cinzas', 'arvore_morta', 'arvore_ancestral', 'casa_pedra', 'cabana',
    'casa_arruinada', 'tenda_guerra', 'estatua_chorosa', 'estatua_sem_cabeca', 'obelisco_runico', 'pilar', 'pilar_arcano', 'pilar_quebrado',
    'poste_lampiao', 'menir_vinhas', 'telescopio', 'maquina_latao', 'forja', 'poco', 'arco_ruina', 'torre_vigia']),
  FRENTE: { floresta: 'carvalho', bosque: 'carvalho', ruinas: 'carvalho', pantano: 'arvore_morta', nyth: 'arvore_morta', planalto: 'arvore_morta',
    kael: 'pinheiro_cinzas', campos: 'pinheiro_cinzas', fornalha: 'pinheiro_cinzas', cordilheira: 'pinheiro', erynd: 'pinheiro', ilyra: 'pinheiro' },

  /* chamado por World.build depois de desenhar os tiles: escurece o chao junto aos muros e realca o topo */
  assar(w, g, face) {
    const W = w.W, H = w.H, T = TILE;
    const parede = (x, y) => x < 0 || y < 0 || x >= W || y >= H || w.grid[y][x] === '#' || face[y * W + x] > 0;
    const topo = (x, y) => x >= 0 && y >= 0 && x < W && y < H && w.grid[y][x] === '#';
    const gr = (x0, y0, x1, y1, a) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, `rgba(8,6,14,${a})`); l.addColorStop(1, 'rgba(8,6,14,0)'); return l; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x * T, py = y * T;
      if (topo(x, y)) {
        if (!topo(x, y - 1) && y > 0) { g.fillStyle = 'rgba(255,240,200,0.16)'; g.fillRect(px, py, T, 1); } // luz de borda
        continue;
      }
      const f = face[y * W + x];
      if (f) { // face do muro: base mais escura, como um volume
        if (f === 2 || !face[(y + 1) * W + x]) { g.fillStyle = gr(px, py + T, px, py + T * 0.35, 0.32); g.fillRect(px, py, T, T); }
        continue;
      }
      // chao: sombra de contato dos muros (acima, esquerda, direita) e uma sombra mais longa a direita (sol a esquerda)
      if (parede(x, y - 1)) { g.fillStyle = gr(px, py, px, py + 9, 0.42); g.fillRect(px, py, T, 9); }
      if (parede(x - 1, y)) { g.fillStyle = gr(px, py, px + 11, py, 0.34); g.fillRect(px, py, 11, T); }
      if (parede(x + 1, y)) { g.fillStyle = gr(px + T, py, px + T - 6, py, 0.22); g.fillRect(px + T - 6, py, 6, T); }
      if (!parede(x, y - 1) && !parede(x - 1, y) && parede(x - 1, y - 1)) { g.fillStyle = 'rgba(8,6,14,0.16)'; g.fillRect(px, py, 5, 5); }
    }
    this.ancoras(w);
  },

  /* pontos de primeiro plano: bordas de mata fechada junto a caminhos, esparsos */
  ancoras(w) {
    w.frente = [];
    if (w.key !== 'mundo' || !w.zones) return;
    const W = w.W, H = w.H;
    for (let y = 3; y < H - 1; y += 2) for (let x = 2; x < W - 2; x += 3) {
      if (w.grid[y][x] !== '#') continue;
      const h = ((x * 92821) ^ (y * 68917)) >>> 0;
      if (h % 100 > 14) continue;
      let perto = false;
      for (let k = 2; k <= 4 && !perto; k++) if (y + k < H && w.grid[y + k][x] !== '#') perto = true;
      if (!perto) continue;
      const z = w.zones[w.zi(x, y)], n = z && this.FRENTE[z.key];
      if (n && SPR['prop/' + n]) w.frente.push({ x: x * TILE + 8, y: (y + 1) * TILE, n, s: 1.5 + (h % 5) * 0.12, f: h & 1 });
    }
  },

  /* sombras projetadas dos objetos altos (antes dos personagens) */
  sombras(w, cx, cy, list) {
    if (Settings.v.reduz) return;
    const S = this.SOL;
    ctx.save(); ctx.globalAlpha = S.a;
    for (const e of list) {
      if (!(e instanceof Prop) || !this.PROJETA.has(e.d.n)) continue;
      const s = SPR[e.key]; if (!s) continue;
      const img = tintOf(s.img, '#0a0812');
      ctx.setTransform(1, 0, S.c, S.d, Math.round(e.x - cx), Math.round(e.y - cy));
      ctx.drawImage(img, (e.frame | 0) * s.fw, 0, s.fw, s.fh, -s.ax, -s.ay, s.fw, s.fh);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.restore();
  },

  /* silhuetas escuras de primeiro plano, com paralaxe; ficam transparentes perto do heroi */
  frente(w, cx, cy) {
    if (!w.frente || !w.frente.length || Settings.v.reduz) return;
    const p = G.player, mx = cx + VW / 2, my = cy + VH / 2;
    for (const a of w.frente) {
      const dx = a.x - mx, dy = a.y - my;
      if (Math.abs(dx) > VW * 0.75 || Math.abs(dy) > VH * 0.85) continue;
      const sx = VW / 2 + dx * 1.22, sy = VH / 2 + dy * 1.14 + 30;
      if (sx < -90 || sx > VW + 90 || sy < -20 || sy > VH + 160) continue;
      const s = SPR['prop/' + a.n]; if (!s) continue;
      let al = 0.8;
      if (p) { const d = Math.hypot(sx - (p.x - cx), sy - 20 - (p.y - cy)); if (d < 70) al = 0.18 + 0.74 * (d / 70); }
      ctx.save(); ctx.globalAlpha = al;
      ctx.translate(Math.round(sx), Math.round(sy)); if (a.f) ctx.scale(-1, 1);
      ctx.drawImage(tintOf(s.img, '#07090a'), 0, 0, s.fw, s.fh, -s.ax * a.s, -s.ay * a.s, s.fw * a.s, s.fh * a.s);
      ctx.restore();
    }
  },
};

/* =====================================================================
   Atores: protagonista, inimigos, mini-chefe e o Guardiao Sem Nome.
   ===================================================================== */
const ROLL_IF = [0.02, 0.6];

class Player {
  constructor(x, y) {
    this.x = x; this.y = y; this.r = 5; this.dir = 'up'; this.state = 'idle'; this.t = 0; this.anim = 'idle'; this.animT = 0;
    this.iframes = 0; this.flash = 0; this.kbx = 0; this.kby = 0; this.combo = 0; this.buf = null; this.bufT = 0;
    this.hitSet = new Set(); this.stamDelay = 0; this.dodgeT = -1; this.sprint = false; this.stepT = 0; this.dead = false; this.zy = 0;
    this.vx = 0; this.vy = 0; this.slide = true; this.runT = 0;
    const s = G.stats();
    this.hp = s.maxHp; this.stam = s.maxStam; this.energy = s.maxEnergy;
  }
  get weapon() { return WEAPONS[ITEMS[G.equip.arma].arma]; }
  sheet() {
    const base = ['idle', 'walk', 'run', 'dodge', 'dash', 'hurt', 'death', 'cast', 'special', 'drink', 'interact'];
    return 'hero/' + (base.includes(this.anim) ? this.anim : this.weapon.pre + '_' + this.anim);
  }
  setState(s, anim) { this.state = s; this.t = 0; this.animT = 0; this.anim = anim || s; this.hitSet.clear(); this.fired = false; this.applied = false; if (s !== 'idle' && s !== 'move') { this.vx = 0; this.vy = 0; } }
  frac() { return this.t / animDur(this.sheet()); }
  useStam(n) { this.stam -= n; this.stamDelay = 0.55; }
  aimAt(range) {
    let best = null, bd = range;
    const [mx, my, mm] = Input.moveVec();
    const ref = mm > 0.3 ? Math.atan2(my, mx) : DIR_ANG[this.dir];
    for (const e of G.world.ents) {
      if (!e.hurtable || e.dead || e.noAim) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d < bd && Math.abs(angDiff(ref, Math.atan2(e.y - this.y, e.x - this.x))) < 1.25 && G.world.los(this.x, this.y - 6, e.x, e.y - 6)) { bd = d; best = e; }
    }
    if (best) { this.aim = Math.atan2(best.y - this.y, best.x - this.x); this.dir = dirOf(best.x - this.x, best.y - this.y); }
    else { if (mm > 0.3) this.dir = dirOf(mx, my, this.dir); this.aim = DIR_ANG[this.dir]; }
  }
  startAttack(i) {
    const w = this.weapon;
    if (this.stam <= 0) { Audio2.sfx('deny'); return false; }
    this.combo = i % w.combo.length;
    this.aimAt(w.ranged ? 160 : 70);
    this.setState('attack', w.combo[this.combo]);
    this.useStam(w.stam * (G.run && Run.art('a_leveza') ? 0.5 : 1));
    G.noise = { x: this.x, y: this.y, t: 0 };
    Audio2.sfx(w.ranged ? 'menu' : 'swing');
    return true;
  }
  startHeavy() {
    const w = this.weapon, h = w.heavy;
    if (this.stam <= 0) { Audio2.sfx('deny'); return false; }
    if (h.energy && this.energy < h.energy) { G.toast(__L("Energia insuficiente."), 1.5); Audio2.sfx('deny'); return false; }
    this.aimAt(w.ranged ? 180 : 70);
    this.setState('heavy', 'heavy');
    this.useStam(h.stam);
    if (h.energy) this.energy -= h.energy;
    Audio2.sfx('swing_heavy');
    return true;
  }
  dmgRoll(base) {
    const s = G.stats();
    let d = base * s.dmgMult * (ITEMS[G.equip.arma].mult || 1) * (1 + 0.12 * (G.upgrades[ITEMS[G.equip.arma].arma] || 0));
    const crit = !!this.forcaCrit || !!this.critProx || Math.random() < s.crit;
    if (this.critProx && !this.forcaCrit) this.critProx = 0;
    if (crit) d *= G.run && Run.art('a_certeiro') ? 2.6 : 1.8;
    return [Math.max(1, Math.round(d * rand(0.92, 1.08))), crit];
  }
  meleeHits(range, arc, base, kb, hitFx, forte) {
    let any = false;
    if (G.run && Run.art('a_alcance')) range *= 1.3;
    for (const e of G.world.ents) {
      if (e.breakable && !e.frame && dist(this.x, this.y, e.x, e.y) < range + 6 &&
        Math.abs(angDiff(this.aim, Math.atan2(e.y - this.y, e.x - this.x))) < arc / 2 + 0.3) e.hit();
      if (!e.hurtable || e.dead || this.hitSet.has(e)) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d > range + e.r) continue;
      if (arc < 6 && Math.abs(angDiff(this.aim, Math.atan2(e.y - this.y, e.x - this.x))) > arc / 2 && d > e.r + 4) continue;
      this.hitSet.add(e);
      const [dmg, crit] = this.dmgRoll(base);
      const nx = (e.x - this.x) / (d || 1), ny = (e.y - this.y) / (d || 1);
      e.takeHit(dmg, nx, ny, { kb, crit, tipo: Dano.doJogador(this), heavy: forte || this.state === 'heavy' || this.state === 'special' || this.state === 'riposte' });
      G.world.addFx(hitFx || 'impacto', e.x - nx * e.r * 0.5, e.y - 10 - (e.big ? 20 : 0));
      any = true;
    }
    if (any) { G.hitstop(0.055); this.energy = Math.min(G.stats().maxEnergy, this.energy + 3); }
    return any;
  }
  slashFx(key, big) {
    const off = big ? 0 : 14;
    G.world.addFx(key, this.x + Math.cos(this.aim) * off, this.y - 12 + Math.sin(this.aim) * off * 0.6, { rot: this.aim + Math.PI / 2, flip: this.combo === 1 });
  }
  shoot(dmg, speed, pierce, crit) {
    const a = this.aim;
    G.world.ents.push(new Projectile({ x: this.x + Math.cos(a) * 10, y: this.y + Math.sin(a) * 6, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      dmg, owner: 'player', key: 'flecha', pierce, crit, kb: 50, life: 1.1, r: 4, tipo: (ITEMS[G.equip.arma] || {}).dano || 'perfuracao' }));
    Audio2.sfx('arrow');
  }
  cineUpdate(dt) {
    this.t += dt; this.animT += dt; this.flash = Math.max(0, this.flash - dt * 6);
    const m = this.cineMove;
    if (m) {
      const d = dist(this.x, this.y, m.x, m.y);
      if (d < 1.5) { this.x = m.x; this.y = m.y; this.cineMove = null; this.anim = 'idle'; this.animT = 0; this.state = 'idle'; m.res(); }
      else {
        const st = Math.min(d, m.sp * dt);
        this.dir = dirOf(m.x - this.x, m.y - this.y, this.dir);
        this.x += (m.x - this.x) / d * st; this.y += (m.y - this.y) / d * st;
        if (this.anim !== 'walk') { this.anim = 'walk'; this.animT = 0; }
        this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.34; Audio2.sfx('step'); }
      }
    } else if (this.state !== 'idle' && this.state !== 'move' && this.state !== 'dead' && this.frac() >= 1) this.setState('idle');
    else if (this.state === 'move') { this.state = 'idle'; this.anim = 'idle'; }
  }
  update(dt) {
    if (G.cine && !this.dead) return this.cineUpdate(dt);
    const s = G.stats(), w = this.weapon;
    this.t += dt; this.animT += dt;
    this.iframes = Math.max(0, this.iframes - dt); this.flash = Math.max(0, this.flash - dt * 6);
    if (this.dead) { if (this.t > 2.0 && !this.deathShown) { this.deathShown = true; G.onPlayerDeath(); } return; }
    // regeneracao
    this.stamDelay -= dt;
    const busy = ['attack', 'heavy', 'roll', 'dash', 'block'].includes(this.state) || this.sprint;
    if (this.stamDelay <= 0 && !busy) this.stam = Math.min(s.maxStam, this.stam + 42 * dt);
    if (this.state === 'block' && this.stamDelay <= 0) this.stam = Math.min(s.maxStam, this.stam + 14 * dt);
    this.energy = Math.min(s.maxEnergy, this.energy + 1.6 * (w.energyRegen || 1) * s.eregen * dt);
    if (G.erased && G.erased.t > 0) G.erased.t -= dt;
    if (s.regen) this.hp = Math.min(s.maxHp, this.hp + s.regen * dt);
    // empurrao
    if (Math.abs(this.kbx) + Math.abs(this.kby) > 1) { G.world.move(this, this.kbx * dt, this.kby * dt); this.kbx *= Math.pow(0.0008, dt); this.kby *= Math.pow(0.0008, dt); }
    // buffer de entrada
    if (Input.pressed('attack')) { this.buf = 'attack'; this.bufT = 0.32; }
    if (Input.pressed('heavy')) { this.buf = 'heavy'; this.bufT = 0.32; }
    this.bufT -= dt; if (this.bufT <= 0) this.buf = null;
    if (Input.pressed('tool')) this.toolT = 0.4; else this.toolT = (this.toolT || 0) - dt;
    if (Input.pressed('dodge')) this.dodgeT = 0;
    if (this.dodgeT >= 0 && Input.down('dodge')) this.dodgeT += dt;
    const tapRoll = Input.released('dodge') && this.dodgeT >= 0 && this.dodgeT < 0.22;
    if (Input.released('dodge')) this.dodgeT = -1;
    const [mx, my, mm] = Input.moveVec();
    const free = this.state === 'idle' || this.state === 'move';
    const cancel = ((this.state === 'attack' || this.state === 'heavy') && this.frac() > 0.5) || (this.state === 'hurt' && this.t > 0.16) || ((this.state === 'cast' || this.state === 'drink') && this.frac() > 0.7);
    // esquiva apertada um pouco antes da hora fica guardada e sai assim que der
    if (tapRoll && !(free || cancel)) this.rollBuf = 0.22; else this.rollBuf = Math.max(0, (this.rollBuf || 0) - dt);
    if (Input.pressed('dash') && !(free || cancel)) this.dashBuf = 0.22; else this.dashBuf = Math.max(0, (this.dashBuf || 0) - dt);
    if (free || cancel) {
      if ((tapRoll || this.rollBuf > 0) && this.stam > 0) { this.rollBuf = 0; return this.startRoll(mx, my, mm); }
      if (this.dashBuf > 0 && this.stam > 0) { this.dashBuf = 0; return this.startDash(mx, my, mm); }
      if (Input.pressed('dash') && this.stam > 0) return this.startDash(mx, my, mm);
    }
    if (Combate.entrada(this, dt)) return;
    switch (this.state) {
      case 'idle': case 'move': {
        if (this.buf === 'attack') { this.buf = null; if (this.startAttack(0)) return; }
        if (this.buf === 'heavy') { this.buf = null; if (this.startHeavy()) return; }
        if (Input.down('block') && this.stam > 0) { this.setState('block', 'block'); return; }
        if (Input.pressed('skill1')) { if (this.castBolt()) return; }
        if (Input.pressed('skill2')) { if (this.castRupture()) return; }
        if (Input.pressed('flask')) { if (this.drink()) return; }
        if (this.toolT > 0) { this.toolT = 0; if (Zelda.use(this)) return; }
        this.sprint = this.dodgeT > 0.2 && this.stam > 1 && mm > 0.2;
        if (mm > 0.85) this.runT = (this.runT || 0) + dt; else this.runT = 0;
        const jog = this.runT > 0.85;
        const tsp = mm > 0.12 ? (this.sprint ? 136 : (jog ? 104 : 86 * Math.max(0.5, mm))) : 0;
        const ux = mm > 0.12 ? mx / mm : 0, uy = mm > 0.12 ? my / mm : 0;
        const cur = Math.hypot(this.vx, this.vy);
        const k = 1 - Math.exp(-(tsp > cur ? 16 : 22) * dt);
        this.vx += (ux * tsp - this.vx) * k; this.vy += (uy * tsp - this.vy) * k;
        const spd = Math.hypot(this.vx, this.vy);
        if (spd > 4) {
          if (mm > 0.12) {
            const nd = dirOf(mx, my, this.dir);
            if (nd !== this.dir && cur > 70 && DIR_VEC[nd][0] * DIR_VEC[this.dir][0] + DIR_VEC[nd][1] * DIR_VEC[this.dir][1] < 0) G.world.addFx('poeira_passo', this.x, this.y + 1);
            this.dir = nd;
          }
          G.world.move(this, this.vx * dt, this.vy * dt);
          if (this.sprint) { this.stam -= 14 * dt; this.stamDelay = 0.4; }
          const a = spd > 97 ? 'run' : 'walk';
          if (this.anim !== a) { this.anim = a; this.animT = 0; }
          this.animT += dt * (a === 'walk' ? spd / 86 - 1 : spd / 120 - 1);
          this.state = 'move';
          this.stepT -= dt * (spd / 86);
          if (this.stepT <= 0) { this.stepT = 0.32; Audio2.sfx('step'); if (spd > 97) G.world.addFx('poeira_passo', this.x, this.y + 1); }
        } else { this.vx = 0; this.vy = 0; if (this.anim !== 'idle') { this.anim = 'idle'; this.animT = 0; } this.state = 'idle'; this.sprint = false; }
        break;
      }
      case 'attack': {
        const f = this.frac();
        if (w.ranged) {
          if (!this.fired && f >= w.release[this.combo]) { this.fired = true; const [d, c] = this.dmgRoll(w.dmg); this.shoot(d, w.speed, false, c ? 1 : 0); }
        } else {
          const [h0, h1] = w.hit;
          if (f >= h0 && !this.applied) { this.applied = true; this.slashFx(w.fx); }
          if (f >= h0 && f <= h1) this.meleeHits(w.range, w.arc, w.dmg, w.kb);
          if (f < h0) G.world.move(this, Math.cos(this.aim) * 26 * dt, Math.sin(this.aim) * 26 * dt);
        }
        if (f >= 0.55 && this.buf === 'attack' && this.combo + 1 < w.combo.length) { this.buf = null; this.startAttack(this.combo + 1); return; }
        if (f >= 0.55 && this.buf === 'heavy') { this.buf = null; if (this.startHeavy()) return; }
        if (f >= 1) { this.combo = 0; this.setState('idle'); }
        break;
      }
      case 'heavy': {
        const f = this.frac(), h = w.heavy;
        if (h.kind === 'spin') {
          if (f >= h.hit[0] && !this.applied) { this.applied = true; G.world.addFx(h.fx, this.x, this.y - 10); }
          if (f >= h.hit[0] && f <= h.hit[1]) this.meleeHits(h.r, 7, h.dmg, 120, 'impacto_pesado');
        } else if (h.kind === 'slam' || h.kind === 'burst') {
          if (f >= h.hit[0] && !this.applied) {
            this.applied = true;
            const cx = this.x + Math.cos(this.aim) * h.off, cy = this.y + Math.sin(this.aim) * h.off;
            G.world.addFx(h.fx, cx, cy - (h.kind === 'burst' ? 12 : 0), { floor: h.kind === 'slam' });
            if (h.kind === 'slam') G.world.addFx('onda_choque_chao', cx, cy, { floor: true });
            G.world.shake(h.kind === 'slam' ? 4 : 2.5); Audio2.sfx(h.kind === 'slam' ? 'slam' : 'explode');
            const ox = this.x, oy = this.y; this.x = cx; this.y = cy; const a0 = this.aim;
            this.meleeHits(h.r, 7, h.dmg, 160, 'impacto_pesado'); this.x = ox; this.y = oy; this.aim = a0;
          }
        } else if (h.kind === 'arrow') {
          if (f < h.release && Math.floor(this.t * 10) % 3 === 0) G.world.addFx('brilho_interacao', this.x + Math.cos(this.aim) * 12, this.y - 14, { life: 0.2 });
          if (!this.fired && f >= h.release) {
            this.fired = true; const [d, c] = this.dmgRoll(h.dmg);
            const a = this.aim;
            G.world.ents.push(new Projectile({ x: this.x + Math.cos(a) * 10, y: this.y + Math.sin(a) * 6, vx: Math.cos(a) * h.speed, vy: Math.sin(a) * h.speed,
              dmg: d, owner: 'player', key: 'projetil_arcano', pierce: true, crit: c, kb: 120, life: 1.0, r: 5, magic: true, tipo: 'arcano', heavy: true }));
            Audio2.sfx('arrow'); Audio2.sfx('cast');
          }
        }
        if (f >= 1) this.setState('idle');
        break;
      }
      case 'roll': {
        const f = this.t / 0.42;
        const sp = 228 * (1 - f * 0.72);
        G.world.move(this, this.rx * sp * dt, this.ry * sp * dt);
        if (f >= 1) { this.setState('idle'); if (this.buf === 'attack') { this.buf = null; this.startAttack(0); } }
        break;
      }
      case 'dash': {
        const f = this.t / 0.3;
        const sp = f < 0.6 ? 300 : 300 * (1 - (f - 0.6) / 0.4);
        G.world.move(this, this.rx * sp * dt, this.ry * sp * dt);
        if (Math.floor(this.t * 30) % 2 === 0) G.world.addFx('rastro_dash', this.x - this.rx * 10, this.y - 10, { rot: Math.atan2(this.ry, this.rx), life: 0.2 });
        if (f >= 1) this.setState('idle');
        break;
      }
      case 'block': {
        if (!Input.down('block') || this.stam <= 0) { this.setState('idle'); break; }
        if (mm > 0.3) this.dir = dirOf(mx, my, this.dir);
        if (mm > 0.15) G.world.move(this, mx * 30 * dt, my * 30 * dt);
        break;
      }
      case 'hurt': if (this.t > 0.32) this.setState('idle'); break;
      case 'riposte': case 'salto': Combate.estado(this, dt); break;
      case 'tool': case 'hook': case 'pull': Zelda.state(this, dt); break;
      case 'cast': {
        const f = this.frac();
        if (!this.fired && f >= 0.45) {
          this.fired = true;
          const a = this.aim, dmg = Math.round((16 + G.attrs.vontade * 2.5) * s.boltMult * (Math.random() < s.crit ? 1.8 : 1));
          G.world.ents.push(new Projectile({ x: this.x + Math.cos(a) * 10, y: this.y + Math.sin(a) * 6, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240,
            dmg, owner: 'player', key: 'projetil_arcano', kb: 80, life: 1.2, r: 5, magic: true, tipo: 'arcano', pierce: G.run && Run.art('a_perfurante') }));
          if (G.run) Run.onCast(this, a, dmg);
          Audio2.sfx('cast');
        }
        if (f >= 1) this.setState('idle');
        break;
      }
      case 'special': {
        const f = this.frac();
        this.iframes = Math.max(this.iframes, 0.05);
        if (!this.fired && f >= 0.48) {
          this.fired = true; G.world.addFx('ruptura_eclipse', this.x, this.y - 14); G.world.shake(5); Audio2.sfx('eclipse');
          this.aim = 0; this.meleeHits(68, 7, (36 + G.attrs.vontade * 3.5) * (G.run ? 1 + Run.bv('e_sobrecarga') / 100 : 1), 220, 'impacto_magico');
        }
        if (f >= 1) this.setState('idle');
        break;
      }
      case 'drink': {
        const f = this.frac();
        if (!this.applied && f >= 0.5) {
          this.applied = true; const heal = Math.round(s.maxHp * 0.45);
          this.hp = Math.min(s.maxHp, this.hp + heal); G.world.text(this.x, this.y - 30, '+' + heal, 'cura');
          G.world.addFx('cura', this.x, this.y - 18); Audio2.sfx('heal');
        }
        if (mm > 0.15) G.world.move(this, mx * 28 * dt, my * 28 * dt);
        if (f >= 1) this.setState('idle');
        break;
      }
      default: break;
    }
    // interacao
    if (free && Input.pressed('interact')) { const it = G.nearInteract(); if (it) { Input.consume('interact'); it.interact(); } }
    if (free && Input.pressed('confirm') && !UI.anyOpen()) { const it = G.nearInteract(); if (it) it.interact(); }
  }
  startRoll(mx, my, mm) {
    if (mm < 0.2) { mx = DIR_VEC[this.dir][0]; my = DIR_VEC[this.dir][1]; } else this.dir = dirOf(mx, my, this.dir);
    const n = Math.hypot(mx, my) || 1; this.rx = mx / n; this.ry = my / n;
    this.setState('roll', 'dodge'); this.useStam(18); this.iframes = 0;
    if (G.run) Run.onDash(this);
    Audio2.sfx('roll'); G.world.addFx('poeira_esquiva', this.x, this.y - 4);
  }
  startDash(mx, my, mm) {
    if (mm < 0.2) { mx = DIR_VEC[this.dir][0]; my = DIR_VEC[this.dir][1]; } else this.dir = dirOf(mx, my, this.dir);
    const n = Math.hypot(mx, my) || 1; this.rx = mx / n; this.ry = my / n;
    this.setState('dash', 'dash'); this.useStam(14); this.iframes = 0.12; Audio2.sfx('dash');
    if (G.run) Run.onDash(this);
  }
  erased(k) {
    if (G.erased && G.erased.k === k && G.erased.t > 0) { G.toast(__L("Apagado {0} — volta em {1}s.", G.erased.por || __L("pelo Bibliotecário"), Math.ceil(G.erased.t)), 1.2); Audio2.sfx('deny'); return true; }
    return false;
  }
  castBolt() {
    if (this.erased('raio')) return false;
    const c = G.run ? Math.round(12 * Run.ecost()) : 12;
    if (this.energy < c) { G.toast(__L("Energia insuficiente para o Raio Arcano."), 1.5); Audio2.sfx('deny'); return false; }
    this.energy -= c; this.aimAt(200); this.setState('cast', 'cast'); return true;
  }
  castRupture() {
    if (this.erased('ruptura')) return false;
    if (!G.flags.ruptura) { G.toast(__L("Sua marca ainda não despertou."), 1.5); Audio2.sfx('deny'); return false; }
    const c = G.run ? Math.round(35 * Run.ecost()) : 35;
    if (this.energy < c) { G.toast(__L("Energia insuficiente para a Ruptura do Eclipse."), 1.5); Audio2.sfx('deny'); return false; }
    this.energy -= c; this.setState('special', 'special'); this.iframes = 0.8; return true;
  }
  drink() {
    if (this.erased('frasco')) return false;
    if (G.flasks <= 0) { G.toast(__L("Sem cargas no Frasco da Origem. Descanse num Lume."), 2); Audio2.sfx('deny'); return false; }
    G.flasks--; this.setState('drink', 'drink'); Audio2.sfx('drink'); return true;
  }
  inIframes() {
    if (this.iframes > 0) return true;
    if (this.state === 'roll') { const f = this.t / 0.42; return f >= ROLL_IF[0] && f <= ROLL_IF[1]; }
    return this.state === 'special' || this.state === 'pull' || (this.state === 'salto' && this.t < 0.32) || (this.state === 'riposte' && this.t < 0.18);
  }
  receive(dmg, dx, dy, src) {
    if (this.dead || G.cutscene || G.cine) return false;
    if (this.state === 'pull') return false;
    if (G.run) { const r = Run.onHurt(dmg, src, this); if (r === null) return false; dmg = r; }
    if (this.inIframes()) { Combate.esquivou(this, src); return false; }
    const s = G.stats();
    const n = Math.hypot(dx, dy) || 1;
    if (this.state === 'block') {
      const from = Math.atan2(-dy, -dx);
      if (Math.abs(angDiff(DIR_ANG[this.dir], from)) < 1.6) {
        if (this.t < 0.2) {
          Audio2.sfx('parry'); G.world.addFx('faisca_bloqueio', this.x + Math.cos(from) * 8, this.y - 14 + Math.sin(from) * 6);
          G.world.text(this.x, this.y - 32, '!', 'critico'); G.hitstop(0.12);
          if (src && src.parried) src.parried();
          this.iframes = 0.3; Combate.aparou(this, src); return true;
        }
        this.useStam(dmg * 1.6);
        Audio2.sfx('block'); G.world.addFx('faisca_bloqueio', this.x + Math.cos(from) * 8, this.y - 14 + Math.sin(from) * 6);
        this.kbx = dx / n * 90; this.kby = dy / n * 90;
        if (this.stam > 0) { dmg = Math.round(dmg * 0.2); if (dmg <= 0) return true; }
        else { this.setState('hurt', 'hurt'); G.toast(__L("Guarda quebrada!"), 1.2); }
      }
    }
    const D = DIF();
    dmg *= src && (src.boss || (typeof BossBase !== 'undefined' && src instanceof BossBase)) ? D.bossDmg : D.enemyDmg;
    dmg = Math.max(1, Math.round(dmg * 100 / (100 + s.def * 5)));
    this.hp -= dmg; this.flash = 1; this.iframes = 0.55; G.hurtT = 0.45; G.hurtDmg = dmg;
    this.kbx = dx / n * 150; this.kby = dy / n * 150;
    G.world.text(this.x, this.y - 30, '-' + dmg, 'dano');
    G.world.shake(3); Audio2.sfx('hurt'); G.hitstop(0.06); G.stats_hurt = (G.stats_hurt || 0) + 1;
    if (this.hp <= 0) { this.hp = 0; if (G.run && Run.defy(this)) return true; this.die(); return true; }
    if (dmg >= 6 && !['special', 'drink'].includes(this.state)) this.setState('hurt', 'hurt');
    return true;
  }
  die() { this.dead = true; this.setState('dead', 'death'); Audio2.sfx('death'); G.deaths = (G.deaths || 0) + 1; }
  draw(cx, cy) {
    const x = this.x - cx, y = this.y - cy;
    drawShadow(x, y, this.state === 'roll' ? 8 : 7);
    const key = this.sheet(), sp = SPR[key];
    if (!sp) return;
    if (this.hidden) return;
    let fr = Math.floor(this.animT * sp.fps);
    if (this.forceFrame !== undefined) fr = this.forceFrame;
    else if (['idle', 'walk', 'run'].includes(this.anim)) fr %= sp.n;
    else if (this.state === 'block') fr = Math.min(sp.n - 1, fr);
    else fr = Math.min(sp.n - 1, fr);
    const blink = this.iframes > 0 && this.state !== 'roll' && this.state !== 'special' && Math.floor(this.iframes * 20) % 2 === 0;
    if ((this.state === 'roll' || this.state === 'dash') && !this.dead) {
      this._gt = (this._gt || 0) + 1;
      if (this._gt % 3 === 0) Juice.fantasma(key, fr, this.dir, this.x, this.y, this.state === 'dash' ? '#7fd8ff' : '#9a7ae0');
    }
    let ox = 0, oy = 0, sx = 1, sy = 1;
    if ((this.state === 'attack' || this.state === 'heavy' || this.state === 'riposte') && !this.weapon.ranged) {
      const f = this.frac(), k = f < 0.35 ? -f / 0.35 * 0.6 : (f < 0.6 ? (f - 0.35) / 0.25 * 1.6 - 0.6 : 1 - (f - 0.6) / 0.4);
      ox = Math.round(Math.cos(this.aim) * 2 * k); oy = Math.round(Math.sin(this.aim) * 1.4 * k);
    }
    if (this.state === 'salto') { const f = this.t / 0.52; if (f > 0.74 && f < 0.95) { const k = Math.sin((f - 0.74) / 0.21 * Math.PI) * 0.14; sx = 1 + k; sy = 1 - k; } else if (f < 0.2) { sx = 0.94; sy = 1.06; } }
    if (this.state === 'hurt' && this.t < 0.14) { const k = Math.sin(this.t / 0.14 * Math.PI) * 0.1; sx = 1 + k; sy = 1 - k; }
    drawFrame(key, fr, this.dir, x + ox, y + oy - (this.alt || 0), { lut: ITEMS[G.equip.armadura].lut, flash: this.flash * 0.8, alpha: blink ? 0.55 : 1, sx, sy });
    if (this.riposteT > 0 && !this.dead) Combate.desenhaAura(this, x, y);
  }
}

/* ===================================================================== inimigos */
class Enemy {
  constructor(d, k) {
    const def = ENEMY_DEFS[k];
    this.d = d; this.k = k; this.def = def; this.x = d.x * TILE; this.y = d.y * TILE; this.hx = this.x; this.hy = this.y;
    this.r = def.r; this.hp = Math.round(def.hp * (G.ciclo > 1 ? 1 + 0.7 * (G.ciclo - 1) : 1)); this.maxHp = this.hp; this.state = 'idle'; this.t = Math.random(); this.animT = Math.random();
    this.dir = choice(DIRS); this.flash = 0; this.kbx = 0; this.kby = 0; this.cool = 0.5; this.hurtable = true; this.dead = false;
    this.wx = this.x; this.wy = this.y; this.wT = rand(1, 3); this.poiseHits = 0; this.lastHitT = 9; this.anim = 'idle'; this.mask = def.float ? SOLID_WALL : (SOLID_WALL | SOLID_LIQ);
    this.zy = 0; this.big = !!def.mini;
  }
  sheet() { return 'en/' + (this.def.spr || this.k) + '_' + this.anim; }
  set(s, anim) { this.state = s; this.t = 0; if (anim) { this.anim = anim; this.animT = 0; } this.done = false; }
  see(p) {
    if (!(this instanceof MiniBoss) && G.seguro(p.x, p.y)) return false;
    const d = dist(this.x, this.y, p.x, p.y);
    return d < this.def.sight && G.world.los(this.x, this.y - 6, p.x, p.y - 6);
  }
  face(p) { this.dir = dirOf(p.x - this.x, p.y - this.y, this.dir); }
  moveTo(tx, ty, sp, dt) {
    const d = dist(this.x, this.y, tx, ty);
    if (d < 2) return true;
    const vx = (tx - this.x) / d, vy = (ty - this.y) / d;
    this.dir = dirOf(vx, vy, this.dir);
    if (G.run && this.slowT > 0) sp *= Run.slowMul(this);
    const blocked = G.world.move(this, vx * sp * dt, vy * sp * dt, this.mask);
    if (blocked) { // contorna obstaculo
      const side = (Math.floor(this.t * 2) % 2) ? 1 : -1;
      G.world.move(this, -vy * side * sp * dt, vx * side * sp * dt, this.mask);
    }
    return false;
  }
  update(dt) {
    if (!this.common(dt)) return;
    this.think(dt);
  }
  /* parte comum a todos os inimigos: tempos, empurrao e separacao (false = morto) */
  common(dt) {
    const p = G.player;
    this.t += dt; this.animT += dt; this.flash = Math.max(0, this.flash - dt * 6); this.cool -= dt; this.lastHitT += dt;
    if (G.run && !this.dead) Run.enemyTick(this, dt);
    if (this.dead) {
      if (this.t > 2.2) this.remove = true;
      return false;
    }
    if (this.anchored) return true;
    // heroi dentro de zona segura: o inimigo desiste e volta para casa
    if (p && !p.dead && (this.state === 'chase' || this.state === 'alert') && !(this instanceof MiniBoss) && G.seguro(p.x, p.y)) this.set('return', 'walk');
    if (Math.abs(this.kbx) + Math.abs(this.kby) > 1) { G.world.move(this, this.kbx * dt, this.kby * dt, this.mask); this.kbx *= Math.pow(0.002, dt); this.kby *= Math.pow(0.002, dt); }
    // separacao
    for (const o of G.world.ents) {
      if (o === this || !o.hurtable || o.dead) continue;
      const d = dist(this.x, this.y, o.x, o.y), m = this.r + o.r;
      if (d < m && d > 0.01) G.world.move(this, (this.x - o.x) / d * (m - d) * 0.5, (this.y - o.y) / d * (m - d) * 0.5, this.mask);
    }
    if (p && !p.dead) {
      const d = dist(this.x, this.y, p.x, p.y), m = this.r + p.r;
      if (d < m && d > 0.01) G.world.move(this, (this.x - p.x) / d * (m - d), (this.y - p.y) / d * (m - d), this.mask);
    }
    return true;
  }
  /* maquina de estados padrao */
  think(dt) {
    const p = G.player, def = this.def;
    const alive = p && !p.dead;
    switch (this.state) {
      case 'idle': {
        this.anim = 'idle';
        this.wT -= dt;
        if (this.wT <= 0) { this.wT = rand(2, 4.5); const a = rand(0, 6.28); this.wx = this.hx + Math.cos(a) * rand(10, 40); this.wy = this.hy + Math.sin(a) * rand(10, 30); }
        if (dist(this.x, this.y, this.wx, this.wy) > 3 && this.wT < 2.2) { this.anim = 'walk'; this.moveTo(this.wx, this.wy, def.speed * 0.4, dt); }
        if (alive && (this.see(p) || (G.noise && dist(this.x, this.y, G.noise.x, G.noise.y) < 110 && G.noise.t < 0.2))) {
          this.set('alert', 'idle'); this.face(p); Audio2.sfx('alert');
        }
        break;
      }
      case 'alert': if (this.t > 0.35) this.set('chase', 'walk'); break;
      case 'chase': {
        if (!alive) { this.set('return', 'walk'); break; }
        const d = dist(this.x, this.y, p.x, p.y);
        if (d > def.sight * 2.2 || dist(this.x, this.y, this.hx, this.hy) > 300) { this.set('return', 'walk'); break; }
        this.anim = 'walk';
        if (def.kind === 'ranged') {
          this.face(p);
          if (d < def.keep * 0.75) G.world.move(this, (this.x - p.x) / d * def.speed * dt, (this.y - p.y) / d * def.speed * dt, this.mask);
          else if (d > def.keep * 1.2) this.moveTo(p.x, p.y, def.speed, dt);
          else G.world.move(this, -(p.y - this.y) / d * def.speed * 0.5 * dt, (p.x - this.x) / d * def.speed * 0.5 * dt, this.mask);
          if (d < def.range && this.cool <= 0 && G.world.los(this.x, this.y - 8, p.x, p.y - 8)) this.startAtk();
        } else {
          const reach = def.kind === 'charge' ? (d < def.melee + p.r ? def.melee : def.range) : def.range;
          if (d > reach * 0.85) this.moveTo(p.x, p.y, def.speed, dt);
          else this.face(p);
          if (d < reach + p.r && this.cool <= 0 && (def.kind !== 'charge' || G.world.los(this.x, this.y, p.x, p.y))) this.startAtk();
        }
        break;
      }
      case 'windup': {
        if (this.atk !== 'charge' && alive) this.face(p);
        if (this.atk === 'lunge' || this.atk === 'charge' || this.atk === 'dash') { if (alive) this.lock = Math.atan2(p.y - this.y, p.x - this.x); }
        if (this.t >= this.wind) this.set('active');
        break;
      }
      case 'active': {
        const A = this.atk;
        if (A === 'melee' || A === 'claw') {
          if (def.step && A === 'melee' && this.t < 0.12) G.world.move(this, Math.cos(DIR_ANG[this.dir]) * def.step * dt, Math.sin(DIR_ANG[this.dir]) * def.step * dt, this.mask);
          if (!this.done) { this.done = true; this.sector(def.range + 6, A === 'melee' && def.arc ? def.arc : 1.9, def.dmg); if (def.step) G.world.addFx('estocada', this.x + Math.cos(DIR_ANG[this.dir]) * 16, this.y - 12, { rot: DIR_ANG[this.dir] }); }
          if (A === 'claw' && !this.done2 && this.t > 0.18) { this.done2 = true; this.sector(def.range + 6, 1.9, def.dmg * 0.8); }
        } else if (A === 'lunge' || A === 'charge' || A === 'dash') {
          const sp = A === 'charge' ? def.charge : def.lunge;
          if (A === 'dash' && Math.floor(this.t * 24) % 2 === 0) G.world.addFx('rastro_dash', this.x, this.y - 18, { rot: this.lock, life: 0.2 });
          const blocked = G.world.move(this, Math.cos(this.lock) * sp * dt, Math.sin(this.lock) * sp * dt, this.mask);
          this.dir = dirOf(Math.cos(this.lock), Math.sin(this.lock), this.dir);
          if (!this.done && alive && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 4) {
            this.done = true; p.receive(def.dmg, Math.cos(this.lock), Math.sin(this.lock), this);
          }
          if (A === 'charge' && blocked && this.t > 0.1) { this.set('stun', 'hurt'); G.world.shake(2); Audio2.sfx('hit'); break; }
          if (A === 'charge' && Math.floor(this.t * 20) % 3 === 0) G.world.addFx('poeira_passo', this.x, this.y);
        } else if (A === 'ranged') {
          if (!this.done && alive) {
            this.done = true;
            const a = Math.atan2(p.y - this.y, p.x - this.x), n = def.spread || 1;
            for (let i = 0; i < n; i++) {
              const aa = a + (i - (n - 1) / 2) * 0.22;
              G.world.ents.push(new Projectile({ x: this.x, y: this.y, vx: Math.cos(aa) * def.pspeed, vy: Math.sin(aa) * def.pspeed, dmg: def.dmg, owner: 'enemy', key: def.proj, life: 2.2, r: 4, h: 14 }));
            }
            if (def.blink && Math.random() < 0.5) this.blinkT = 0.6;
          }
        } else if (A === 'smash') {
          /* dano aplicado pelo Hazard criado no windup */
        }
        if (this.t >= this.act) this.set('recover');
        break;
      }
      case 'recover':
        if (this.blinkT > 0) {
          this.blinkT -= dt;
          if (this.blinkT <= 0 && alive) {
            for (let i = 0; i < 8; i++) {
              const ba = rand(0, Math.PI * 2), bx = p.x + Math.cos(ba) * def.keep, by = p.y + Math.sin(ba) * def.keep * 0.7;
              if (!G.world.hits(bx, by, this.r, this.mask)) { G.world.addFx('explosao_arcana', this.x, this.y - 12); this.x = bx; this.y = by; G.world.addFx('impacto_magico', bx, by - 12); Audio2.sfx('dash'); break; }
            }
          }
        }
        if (this.t >= def.recover) { this.set('chase', 'walk'); this.cool = rand(0.2, 0.7); } break;
      case 'stun': if (this.t > 0.9) this.set('chase', 'walk'); break;
      case 'hurt': if (this.t > 0.28) this.set('chase', 'walk'); break;
      case 'return': {
        this.anim = 'walk';
        if (this.moveTo(this.hx, this.hy, def.speed * 0.8, dt)) { this.hp = this.maxHp; this.set('idle', 'idle'); }
        if (alive && this.see(p) && this.t > 1) this.set('chase', 'walk');
        break;
      }
      default: break;
    }
  }
  startAtk() {
    const def = this.def;
    let A = def.kind;
    if (A === 'charge' && dist(this.x, this.y, G.player.x, G.player.y) < def.melee + 8) A = 'melee';
    if (A === 'mini') A = def.moves ? choice(def.moves) : (Math.random() < 0.5 ? 'smash' : 'claw');
    this.atk = A; this.done = false; this.done2 = false;
    this.wind = A === 'charge' ? def.windup : (A === 'claw' ? 0.5 : def.windup);
    this.act = A === 'lunge' || A === 'charge' ? def.active : (A === 'claw' ? 0.4 : (A === 'dash' ? 0.32 : def.active));
    this.set('windup', A === 'claw' ? 'attack_2' : 'attack');
    if (A === 'smash') {
      const a = Math.atan2(G.player.y - this.y, G.player.x - this.x);
      const cx = this.x + Math.cos(a) * 24, cy = this.y + Math.sin(a) * 24;
      this.dir = dirOf(Math.cos(a), Math.sin(a));
      G.world.ents.push(new Hazard({ kind: 'aoe', x: cx, y: cy, rx: 38, delay: this.wind, dmg: def.dmg * 1.2,
        onHit: () => { G.world.addFx('rachadura_chao', cx, cy, { floor: true }); G.world.addFx('onda_choque_chao', cx, cy, { floor: true }); G.world.shake(4); Audio2.sfx('slam'); } }));
    }
  }
  sector(range, arc, dmg) {
    const p = G.player;
    if (!p || p.dead) return;
    const d = dist(this.x, this.y, p.x, p.y);
    const a = Math.atan2(p.y - this.y, p.x - this.x);
    if (d < range + p.r && Math.abs(angDiff(DIR_ANG[this.dir], a)) < arc / 2 + 0.4) p.receive(dmg, p.x - this.x, p.y - this.y, this);
  }
  parried() { this.set('stun', 'hurt'); this.flash = 1; this.riposte = G.playTime + 1.6; }
  takeHit(dmg, nx, ny, o) {
    if (this.dead) return;
    o = o || {};
    if (this.riposte > G.playTime && this.state === 'stun' && !o.noProc) {
      this.riposte = 0; dmg = Math.round(dmg * 2.2); o.crit = true; o.kb = (o.kb || 60) * 1.8;
      G.world.text(this.x, this.y - (this.big ? 58 : 40), __L("CONTRA-ATAQUE!"), '#ffd27a', { life: 1, vy: -18 });
      G.hitstop(0.13); G.world.shake(4);
    }
    if (G.run && !o.noProc) dmg = Run.preHit(this, dmg, o);
    if (o.tipo) {
      const m = Dano.mult(this.def, o.tipo);
      if (m !== 1) { dmg = Math.round(dmg * m); Dano.aviso(this, o.tipo, m); }
      Dano.registrar(this, o.tipo, m);
      if (m === 0) { this.flash = 0.4; return; }
    }
    this.hp -= dmg; this.flash = 1; this.lastHitT = 0;
    Juice.hit(this, nx, ny, o.tipo || 'corte', o.crit, o.heavy || o.bomba);
    G.world.text(this.x, this.y - (this.big ? 44 : 26), String(dmg), o.crit ? 'critico' : 'dano');
    Audio2.sfx(o.crit ? 'crit' : 'hit');
    const kb = (o.kb || 60) * (this.def.poise ? 0.35 : 1);
    this.kbx = nx * kb; this.kby = ny * kb;
    this.rcx = nx * (o.heavy || o.crit ? 5 : 3); this.rcy = ny * (o.heavy || o.crit ? 3 : 2); this.rcT = 1;
    if (G.world && G.world.kick) G.world.kick(nx, ny, o.heavy || o.crit ? 2.2 : 1.1);
    if (this.state === 'idle' || this.state === 'return' || this.state === 'alert') this.set('chase', 'walk');
    if (G.run && !o.noProc) Run.postHit(this, dmg, o);
    if (this.hp <= 0) return this.die();
    this.poiseHits++;
    if (this.poiseHits > this.def.poise && this.state !== 'active') { this.poiseHits = 0; this.set('hurt', 'hurt'); }
  }
  die() {
    this.dead = true; this.hurtable = false; this.set('dead', 'death');
    Audio2.sfx('die_enemy');
    Juice.morte(this);
    if (this.k === 'cria_do_vazio' || this.k === 'sombra_errante' || this.k === 'espectro_tinta') G.world.addFx('dissolver_vazio', this.x, this.y - 10);
    if (typeof Side !== 'undefined') Side.onKill(this);
    if (G.run) Run.onKill(this);
    Dano.morto(this);
    if (this.summoned) { if (this.hp > -5000) G.spawnEcos(this.x, this.y, Math.round(this.def.ecos * 0.4)); return; }
    if (this.def.ecos) G.spawnEcos(this.x, this.y, this.def.ecos);
    for (const [it, ch] of this.def.drops) if (Math.random() < ch) G.spawnItem(this.x, this.y, it);
    G.onKill(this);
  }
  frameIdx(sp) {
    let fr;
    if (this.state === 'windup') fr = Math.floor(clamp(this.t / this.wind, 0, 1) * sp.n * 0.42);
    else if (this.state === 'active') fr = Math.floor(sp.n * 0.42 + clamp(this.t / this.act, 0, 1) * sp.n * 0.3);
    else if (this.state === 'recover' && (this.anim === 'attack' || this.anim === 'attack_2')) fr = Math.floor(sp.n * 0.72 + clamp(this.t / this.def.recover, 0, 1) * sp.n * 0.28);
    else if (this.dead) fr = Math.min(sp.n - 1, Math.floor(this.t * sp.fps));
    else if (this.state === 'hurt' || this.state === 'stun') fr = Math.min(sp.n - 1, Math.floor(this.t * sp.fps));
    else fr = Math.floor(this.animT * sp.fps) % sp.n;
    return Math.max(0, Math.min(sp.n - 1, fr));
  }
  draw(cx, cy) {
    const x = this.x - cx, y = this.y - cy, key = this.sheet(), sp = SPR[key];
    if (!sp) return;
    const fr = this.frameIdx(sp);
    const alpha = (this.dead && this.t > 1.4 ? Math.max(0, 1 - (this.t - 1.4) / 0.8) : 1) * (this.alphaMul === undefined ? 1 : this.alphaMul);
    drawShadow(x, y, this.r + 2);
    if (this.def.lenda && !this.dead) {
      const k = 0.5 + 0.5 * Math.sin(performance.now() / 260);
      pixEllipse(x, y, this.r + 10 + k * 2, (this.r + 10 + k * 2) * 0.55, '#ffd27a', false, 0.5 + 0.3 * k);
    }
    let sx = 1, sy = 1, ox = 0, oy = 0;
    if (this.squash > 0) { const k = Math.sin(this.squash * Math.PI) * 0.16; sx = 1 + k; sy = 1 - k; this.squash = Math.max(0, this.squash - 1 / 60 * 7); }
    // recuo visual do corpo no golpe (mesmo em quem tem armadura e nao entra em 'hurt')
    if (this.rcT > 0 && !this.dead) { const k = this.rcT * this.rcT; ox = Math.round(this.rcx * k); oy = Math.round(this.rcy * k); this.rcT = Math.max(0, this.rcT - 1 / 60 * 6); }
    // respiracao sutil parado
    else if (!this.dead && (this.anim === 'idle') && !Settings.v.reduz) { const b = Math.sin((this.animT + (this.uidB || (this.uidB = Math.random() * 9))) * 3.1); sy *= 1 + b * 0.018; sx *= 1 - b * 0.012; }
    drawFrame(key, fr, this.dir, x + ox, y + oy, { flash: this.flash * 0.9, alpha, scale: this.def.scale, sx, sy });
    if (!this.dead && this.hp < this.maxHp && !this.def.mini) {
      const w = 18, by = y - (this.def.bar || 30);
      ctx.fillStyle = '#0e0a14'; ctx.fillRect(Math.round(x - w / 2) - 1, Math.round(by) - 1, w + 2, 4);
      ctx.fillStyle = '#7a1d14'; ctx.fillRect(Math.round(x - w / 2), Math.round(by), w, 2);
      ctx.fillStyle = '#f08a2e'; ctx.fillRect(Math.round(x - w / 2), Math.round(by), Math.round(w * this.hp / this.maxHp), 2);
    }
    if (this.state === 'alert') drawText('!', Math.round(x), Math.round(y - (this.def.bar || 30)), 'critico', true);
    if (G.run && (this.marked || this.burn || this.slowT > 0)) Run.drawEnemyFx(this, x, y);
  }
}

class MiniBoss extends Enemy {
  constructor(d, k) {
    super(d, k); this.id = d.id; this.drop = d.drop; this.state = 'sleep'; this.zy = 0;
  }
  update(dt) {
    const p = G.player;
    if (this.state === 'sleep') {
      this.t += dt; this.animT += dt;
      if (p && dist(this.x, this.y, p.x, p.y) < 120 && G.world.los(this.x, this.y, p.x, p.y)) {
        this.set('chase', 'walk'); G.bossBar = { nome: this.def.nome, ent: this, sub: this.def.sub }; Audio2.sfx('roar'); G.world.shake(3); Audio2.music(this.def.musica || 'combate');
        UI.banner(this.def.nome.toUpperCase(), this.def.sub || (this.def.lenda ? __L("Lenda") : __L("Elite")));
      }
      return;
    }
    super.update(dt);
  }
  die() {
    super.die();
    G.flags['morto_' + this.id] = true;
    if (this.drop) G.spawnItem(this.x, this.y, this.drop);
    G.bossBar = null; Audio2.music(G.world.musicNow());
    G.toast(__L("{0} derrotado.", (this.def.nome)), 3);
    G.onEvent('miniboss', this.id);
  }
}


/* =====================================================================
   Feras e criaturas da expansao - lote 1: 12 inimigos com IA propria.
   Reaproveita a classe Enemy (estados, golpes, dano por tipo, bestiario)
   e so acrescenta comportamentos novos por meio de def.ai:
   investida, matilha, esquiva lateral, casco, voo erratico, rasante,
   po que apaga o Raio, teleporte, ataque pelas costas, escudo frontal,
   recuo com tiro em leque e disfarce de bau.
   ===================================================================== */
Object.assign(ENEMY_DEFS, {
  javali_espinhos: { nome: __L("Javali de Espinhos"), ai: 'javali', hp: 70, dmg: 15, speed: 40, r: 8, sight: 130, kind: 'charge', range: 130, melee: 24, windup: 0.8, active: 1.0, recover: 0.8, charge: 215, ecos: 30, poise: 1, bar: 30,
    fraco: ['fogo'], resiste: ['perfuracao'], imune: [], drops: [['couro', 0.5], ['seiva_viva', 0.1]] },
  lobo_cinza: { nome: __L("Lobo de Cinza"), ai: 'matilha', hp: 46, dmg: 12, speed: 70, r: 7, sight: 150, kind: 'lunge', range: 40, windup: 0.42, active: 0.28, recover: 0.5, lunge: 205, ecos: 22, poise: 0, bar: 32, cd: [0.6, 1.2],
    fraco: ['impacto'], resiste: ['fogo'], imune: [], drops: [['couro', 0.3], ['osso', 0.25]] },
  raposa_brasa: { nome: __L("Raposa de Brasa"), ai: 'raposa', hp: 40, dmg: 13, speed: 78, r: 6, sight: 150, kind: 'lunge', range: 36, windup: 0.3, active: 0.24, recover: 0.45, lunge: 225, ecos: 26, poise: 0, bar: 28,
    fraco: ['perfuracao'], resiste: ['fogo'], imune: [], drops: [['couro', 0.3], ['brasa_eterna', 0.06]] },
  tartaruga_bastiao: { nome: __L("Tartaruga-Bastião"), ai: 'tartaruga', hp: 150, dmg: 20, speed: 18, r: 11, sight: 110, kind: 'melee', range: 30, arc: 1.4, windup: 0.65, active: 0.2, recover: 0.8, ecos: 60, poise: 6, bar: 38,
    fraco: ['impacto', 'fogo'], resiste: ['corte', 'perfuracao'], imune: [], drops: [['escama_bastiao', 0.6], ['osso', 0.2]] },
  morcego_vela: { nome: __L("Morcego-Vela"), ai: 'morcego', hp: 22, dmg: 8, speed: 66, r: 5, sight: 140, kind: 'lunge', range: 60, windup: 0.4, active: 0.32, recover: 0.5, lunge: 190, ecos: 12, poise: 0, float: true, bar: 34, cd: [1.0, 1.8], light: [38, '#ffcf6a'],
    fraco: ['perfuracao'], resiste: ['corte'], imune: [], drops: [['pena_espectral', 0.2]] },
  harpia_cobre: { nome: __L("Harpia de Cobre"), ai: 'harpia', hp: 72, dmg: 16, speed: 62, r: 7, sight: 170, kind: 'ranged', range: 140, keep: 88, windup: 0.6, active: 0.3, recover: 0.7, lunge: 255, ecos: 44, poise: 1, float: true, bar: 44, cd: [1.2, 2.0],
    fraco: ['perfuracao'], resiste: ['arcano'], imune: [], drops: [['cristal_arcano', 0.3]] },
  mariposa_memoria: { nome: __L("Mariposa da Memória"), ai: 'mariposa', hp: 36, dmg: 9, speed: 34, r: 6, sight: 150, kind: 'ranged', range: 130, keep: 84, windup: 0.8, active: 0.3, recover: 0.9, ecos: 28, poise: 0, float: true, bar: 40, cd: [2.2, 3.2],
    fraco: ['fogo'], resiste: ['corte'], imune: [], drops: [['tinta_memoria', 0.3]] },
  fogo_fatuo: { nome: __L("Fogo-Fátuo"), ai: 'fatuo', hp: 30, dmg: 18, speed: 30, r: 6, sight: 160, kind: 'ranged', range: 150, keep: 95, windup: 1.0, active: 0.25, recover: 0.6, ecos: 24, poise: 0, float: true, bar: 30, cd: [2.6, 3.6], light: [56, '#9fefd4'],
    fraco: ['arcano'], resiste: ['corte', 'impacto'], imune: [], drops: [['essencia_vazio', 0.3]] },
  ladino_umbral: { nome: __L("Ladino Umbral"), ai: 'ladino', hp: 55, dmg: 14, speed: 58, r: 6, sight: 150, kind: 'melee', range: 26, arc: 1.6, windup: 0.42, active: 0.2, recover: 0.4, ecos: 30, poise: 0, bar: 36, cd: [1.8, 2.6],
    fraco: ['arcano'], resiste: ['perfuracao'], imune: [], drops: [['fragmento_sombrio', 0.3]] },
  guarda_brasado: { nome: __L("Guarda Brasado"), ai: 'guarda', hp: 120, dmg: 20, speed: 30, r: 9, sight: 140, kind: 'mini', moves: ['smash', 'claw'], range: 34, windup: 0.75, active: 0.2, recover: 0.85, ecos: 50, poise: 4, bar: 46,
    fraco: ['impacto'], resiste: ['corte', 'perfuracao'], imune: [], drops: [['minerio_ferro', 0.4], ['brasa_eterna', 0.05]] },
  arqueiro_raizano: { nome: __L("Arqueiro Raizano Oco"), ai: 'arqueiro', hp: 44, dmg: 11, speed: 44, r: 6, sight: 160, kind: 'ranged', range: 150, keep: 105, windup: 0.6, active: 0.1, recover: 0.8, proj: 'flecha', pspeed: 150, spread: 3, ecos: 26, poise: 0, bar: 46,
    fraco: ['fogo'], resiste: ['perfuracao'], imune: [], drops: [['seiva_viva', 0.3]] },
  bau_mimico: { nome: __L("Baú Mímico"), ai: 'mimico', unico: true, hp: 110, dmg: 22, speed: 46, r: 8, sight: 140, kind: 'lunge', range: 44, windup: 0.5, active: 0.3, recover: 0.6, lunge: 190, ecos: 90, poise: 2, bar: 30,
    fraco: ['impacto'], resiste: ['corte'], imune: [], drops: [] },
});

Object.assign(BESTIARIO_TXT, {
  javali_espinhos: __L("Dormiu sob um espinheiro e acordou com ele nas costas. Investe em linha reta e fica tonto se acerta uma parede."),
  lobo_cinza: __L("Caçam em matilha nos Campos de Cinza. Enquanto um finge atacar, os outros fecham o cerco. Feridos, recuam."),
  raposa_brasa: __L("Raposas das Fornalhas. Pulam para o lado quando você ergue a arma — mas não duas vezes seguidas."),
  tartaruga_bastiao: __L("Carrega uma fortaleza nas costas. Fechada no casco nada a fere, a menos que um golpe pesado ou uma bomba a vire."),
  morcego_vela: __L("Roubaram as velas das criptas de Nyth. Voam em zigue-zague, por cima da água, e mergulham de repente."),
  harpia_cobre: __L("Aláridas que perderam o nome e ganharam garras. Marcam o chão antes de soltar estilhaços e dão rasantes."),
  mariposa_memoria: __L("O pó das asas apaga lembranças: quem é atingido esquece o Raio Arcano por 4 segundos."),
  fogo_fatuo: __L("Luzes do pântano que chamam viajantes. Somem, surgem ao seu lado e explodem em luz. Saia do círculo!"),
  ladino_umbral: __L("Umbrais que ninguém lembrou. Surgem nas suas costas, golpeiam e somem. Fogem da luz."),
  guarda_brasado: __L("Guardas da Forja de pele de basalto. O escudo segura tudo o que vem de frente; um golpe pesado quebra a guarda."),
  arqueiro_raizano: __L("Raizanos esvaziados pelo Vazio. Recuam com um salto quando você chega perto e disparam espinhos em leque."),
  bau_mimico: __L("Um baú que respira. Observe a tampa antes de abrir. Guarda um tesouro raro."),
});

ITEMS.escama_bastiao = { nome: __L("Escama de Bastião"), tipo: 'material', icon: 'escama_bastiao', desc: __L("Placa do casco de uma Tartaruga-Bastião. Material para aprimorar armas no Lume.") };
(function () {
  const rows = ['....XXXX....', '..XXSSSSXX..', '.XSSLLLLSSX.', '.XSLLWWLLSX.', 'XSLLWLLLLLSX', 'XSLLLLGGLLSX', 'XSLLLGGGLLSX',
    '.XSLLLGLLSX.', '.XSSLLLLSSX.', '..XSSLLSSX..', '...XXSSXX...', '.....XX.....'];
  const pal = { X: '#1e1d22', S: '#545058', L: '#7d767c', W: '#c8c2bd', G: '#4a6e2e' };
  for (const [sz, pre] of [[32, 'ic/'], [16, 'ic16/']]) {
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    const g = c.getContext('2d'), k = sz >= 32 ? 2 : 1, ox = Math.floor((sz - 12 * k) / 2), oy = Math.floor((sz - 12 * k) / 2);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(ox + x * k, oy + y * k, k, k); } }));
    ASSETS.img[pre + 'escama_bastiao'] = c.toDataURL();
  }
}());

const MIMICO_TESOURO = [[['anel_ouro', 1]], [['elixir_origem', 1], ['ouro_bruto', 1]], [['fragmento_frasco', 1]],
  [['ouro_bruto', 2], ['bomba_fogo', 2]], [['pergaminho_magia', 2], ['frasco_energia', 1]]];

/* ------------------------------------------------------------ utilidades */
let _feraUid = 0;
function feraSpot(cx, cy, r0, r1, e, tries, ok, sq) {
  for (let i = 0; i < (tries || 14); i++) {
    const a = rand(0, Math.PI * 2), r = rand(r0, r1), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * (sq || 0.8);
    if (G.world.hits(x, y, e.r, e.mask)) continue;
    if (!G.world.los(cx, cy - 6, x, y - 6)) continue;
    if (ok && !ok(x, y)) continue;
    return [x, y];
  }
  return null;
}
function feraLuz(x, y, self) {
  for (const o of G.world.ents) {
    if (o === self || o.dead) continue;
    let L = 0;
    if (o instanceof Shrine) L = 86;
    else if (o instanceof Prop) { const q = LIGHTS[o.d.n]; L = q ? q[0] : 0; }
    else if (o.light && !(o.def && o.def.ai === 'ladino')) L = o.light[0];
    if (L && Math.abs(o.x - x) < L && Math.abs(o.y - y) < L && dist(x, y, o.x, o.y) < L * 0.55) return [o.x, o.y];
  }
  return null;
}
function feraEstrelas(x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + i * 2.09;
    ctx.fillStyle = i % 2 ? '#ffe69a' : '#fff4c8';
    ctx.fillRect(Math.round(x + Math.cos(a) * 7) - 1, Math.round(y + Math.sin(a) * 2.5) - 1, 2, 2);
  }
}
function feraFuga(e, fx, fy, sp, dt) {
  const d = dist(e.x, e.y, fx, fy) || 1;
  e.anim = 'walk';
  e.moveTo(e.x + (e.x - fx) / d * 40, e.y + (e.y - fy) / d * 40, sp, dt);
}
function feraLonge(e) {
  const p = G.player;
  if (!p || p.dead) { e.set('return', 'walk'); return true; }
  if (G.seguro(p.x, p.y) || dist(e.x, e.y, p.x, p.y) > e.def.sight * 2.3 || dist(e.x, e.y, e.hx, e.hy) > 330) { e.set('return', 'walk'); return true; }
  return false;
}
function feraOrbita(e, R, sp, dt, sq) {
  const p = G.player;
  e.orb += dt * (sp / Math.max(30, R)) * (e.uid % 2 ? 1 : -1);
  const tx = p.x + Math.cos(e.orb) * R, ty = p.y + Math.sin(e.orb) * R * (sq || 0.75);
  e.anim = 'walk';
  if (e.moveTo(tx, ty, sp, dt)) e.face(p);
}

/* ------------------------------------------------------------ comportamentos */
const FERA_AI = {
  /* investida em linha; atordoa-se ao bater em parede */
  javali: {
    pre(e, dt) {
      if (e.state === 'windup' && e.atk === 'charge') {
        e.pawT = (e.pawT || 0) - dt;
        if (e.pawT <= 0) { e.pawT = 0.15; G.world.addFx('poeira_passo', e.x - Math.cos(e.lock || 0) * 8, e.y + 1); }
      }
    },
    states: { stun(e) { if (e.t > 1.7) e.set('chase', 'walk'); } },
    frame(e, sp) { if (e.state === 'active' && e.atk === 'charge') return Math.floor(sp.n * 0.42 + (Math.floor(e.t * 14) % 2)); },
    drawFx(e, cx, cy) { if (e.state === 'stun') feraEstrelas(e.x - cx, e.y - cy - 24, e.t); },
  },
  /* matilha: cerca pelos lados, um finge o ataque, recua ferido */
  matilha: {
    pre(e) {
      if (e.state === 'alert' && !e.uivo) {
        e.uivo = true;
        for (const o of G.world.ents) {
          if (o !== e && o.def && o.def.ai === 'matilha' && !o.dead && (o.state === 'idle' || o.state === 'return') && dist(o.x, o.y, e.x, e.y) < 180) { o.uivo = true; o.set('alert', 'idle'); }
        }
      }
      if (!e.fugiu && e.hp < e.maxHp * 0.35 && (e.state === 'chase' || e.state === 'recover')) { e.fugiu = true; e.set('fuga', 'walk'); }
      const p = G.player;
      if (p && e.state === 'windup' && e.finta && e.t >= e.wind * 0.8) { e.finta = false; e.set('recuo', 'walk'); e.lock = Math.atan2(e.y - p.y, e.x - p.x); }
    },
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        const pack = G.world.ents.filter((o) => o.def && o.def.ai === 'matilha' && !o.dead && o.state !== 'fuga' && o.state !== 'idle' && o.state !== 'return' && dist(o.x, o.y, e.x, e.y) < 220)
          .sort((a, b) => a.uid - b.uid);
        const i = pack.indexOf(e), n = pack.length;
        e.anim = 'walk';
        if (n < 2) {
          if (d > e.def.range * 0.85) e.moveTo(p.x, p.y, e.def.speed, dt); else e.face(p);
          if (d < e.def.range + p.r && e.cool <= 0) e.startAtk();
          return;
        }
        const base = Math.atan2(pack[0].y - p.y, pack[0].x - p.x);
        const ang = base + (i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2.1);
        const tx = p.x + Math.cos(ang) * 46, ty = p.y + Math.sin(ang) * 40;
        const pos = dist(e.x, e.y, tx, ty) < 14;
        if (!pos) e.moveTo(tx, ty, e.def.speed * (d < 70 ? 0.9 : 1.1), dt); else e.face(p);
        const busy = pack.some((o) => o !== e && (o.state === 'windup' || o.state === 'active'));
        const W = G.world;
        if (e.cool <= 0 && !busy && d < e.def.range + 26 && (W._matilhaT === undefined || W.time - W._matilhaT > 0.7)) {
          W._matilhaT = W.time;
          e.finta = n >= 3 && i === n - 1 && Math.random() < 0.6;
          e.startAtk();
        }
      },
      recuo(e, dt) {
        const sp = 150 * Math.max(0, 1 - e.t / 0.35);
        G.world.move(e, Math.cos(e.lock) * sp * dt, Math.sin(e.lock) * sp * dt, e.mask);
        if (e.t > 0.4) { e.set('chase', 'walk'); e.cool = rand(0.4, 0.9); }
      },
      fuga(e, dt) {
        const p = G.player;
        if (p) feraFuga(e, p.x, p.y, e.def.speed * 1.05, dt);
        if (e.t > 2.6) { e.set('chase', 'walk'); e.cool = 0.4; }
      },
    },
  },
  /* esquiva lateral quando o heroi prepara um golpe */
  raposa: {
    pre(e, dt) {
      e.dodgeCool = (e.dodgeCool || 0) - dt;
      const p = G.player;
      if (!p || p.dead || e.dodgeCool > 0 || !['chase', 'recover', 'windup'].includes(e.state)) return;
      if ((p.state === 'attack' || p.state === 'heavy') && p.frac() < 0.5) {
        const d = dist(e.x, e.y, p.x, p.y), a = Math.atan2(e.y - p.y, e.x - p.x);
        if (d > 64 || Math.abs(angDiff(p.aim, a)) > 1.0) return;
        const s0 = Math.random() < 0.5 ? 1 : -1;
        for (const s of [s0, -s0]) {
          const vx = Math.cos(a + s * 1.57), vy = Math.sin(a + s * 1.57);
          if (!G.world.hits(e.x + vx * 26, e.y + vy * 26, e.r, e.mask)) {
            e.dvx = vx; e.dvy = vy; e.dodgeCool = 1.5; e.set('esquiva', 'walk');
            G.world.addFx('poeira_esquiva', e.x, e.y - 4); Audio2.sfx('roll');
            return;
          }
        }
      }
    },
    states: {
      esquiva(e, dt) {
        const sp = 210 * Math.max(0, 1 - e.t / 0.3);
        G.world.move(e, e.dvx * sp * dt, e.dvy * sp * dt, e.mask);
        if (Math.floor(e.t * 20) % 2 === 0) G.world.addFx('rastro_dash', e.x, e.y - 8, { rot: Math.atan2(e.dvy, e.dvx), life: 0.15 });
        if (e.t > 0.3) { e.set('chase', 'walk'); if (Math.random() < 0.6) { e.cool = 0; e.startAtk(); } }
      },
    },
    hit(e) {
      if (e.state === 'esquiva' && e.t < 0.24) { G.world.text(e.x, e.y - 30, __L("ESQUIVA"), '#ffd27a', { life: 0.7, vy: -16 }); return false; }
    },
    frame(e, sp) { if (e.state === 'esquiva') return Math.floor(e.t * 30) % sp.n; },
  },
  /* casco: imune fechada; golpe pesado ou bomba a vira de costas */
  tartaruga: {
    keep: ['casco', 'virada'],
    pre(e, dt) { e.shellCool = (e.shellCool || 0) - dt; e.anchored = e.state === 'casco' || e.state === 'virada'; },
    states: {
      casco(e) {
        e.anim = 'casco';
        if (e.t > (e.cascoT || 2.4)) {
          e.set('chase', 'walk'); e.shellCool = 2.6; e.cool = 0.6;
          const x = e.x, y = e.y;
          G.world.ents.push(new Hazard({ kind: 'aoe', x, y, rx: 34, delay: 0.32, dmg: Math.round(e.def.dmg * 0.7), c1: '#35333a', c2: '#7d767c', c3: '#c8c2bd',
            onHit: () => { G.world.addFx('onda_choque_chao', x, y, { floor: true }); G.world.shake(2.5); Audio2.sfx('slam'); } }));
        }
      },
      virada(e) {
        e.anim = 'virada';
        if (e.t > 3.4) { e.set('casco', 'casco'); e.cascoT = 0.7; }
      },
    },
    hit(e, dmg, nx, ny, o) {
      if (e.state === 'casco') {
        if (o.heavy || o.bomba) {
          e.set('virada', 'virada'); G.world.text(e.x, e.y - 36, __L("VIRADA!"), '#ffd27a', { life: 1, vy: -16 }); G.world.shake(3); Audio2.sfx('slam');
          return dmg;
        }
        G.world.addFx('faisca_bloqueio', e.x - nx * 8, e.y - 12); Audio2.sfx('block');
        if (!e._bt || G.playTime - e._bt > 0.8) { e._bt = G.playTime; G.world.text(e.x, e.y - 36, __L("BLOQUEIO"), '#c8c2bd', { life: 0.7, vy: -16 }); }
        return false;
      }
      if (e.state === 'virada') return Math.round(dmg * 1.5);
    },
    afterHit(e) {
      if (e.state !== 'virada' && e.state !== 'casco' && (e.shellCool || 0) <= 0 && Math.random() < 0.5) {
        e.set('casco', 'casco'); e.cascoT = rand(2.0, 2.8); G.world.addFx('poeira_passo', e.x, e.y);
      }
    },
    frame(e, sp) { if (e.state === 'casco' || e.state === 'virada') return Math.floor(e.animT * sp.fps) % sp.n; },
  },
  /* voo erratico em volta do heroi e mergulho */
  morcego: {
    init(e) { e.orb = rand(0, 6.28); e.orbR = rand(40, 56); },
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        e.orb += dt * (1.6 + Math.sin(e.t * 2.3) * 0.8) * (e.uid % 2 ? 1 : -1);
        const R = e.orbR + Math.sin(e.t * 3.1) * 10;
        e.anim = 'walk';
        e.moveTo(p.x + Math.cos(e.orb) * R + Math.sin(e.t * 7) * 6, p.y + Math.sin(e.orb) * R * 0.7 + Math.cos(e.t * 6) * 5, e.def.speed, dt);
        if (e.cool <= 0 && d < 70 && G.world.los(e.x, e.y - 8, p.x, p.y - 8)) e.startAtk();
      },
    },
  },
  /* circula no alto, marca estilhacos no chao e da rasantes */
  harpia: {
    init(e) { e.orb = rand(0, 6.28); },
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        if (d > 130) { e.anim = 'walk'; e.moveTo(p.x, p.y, e.def.speed, dt); } else feraOrbita(e, 86, e.def.speed, dt);
        if (e.cool <= 0 && d < 150 && G.world.los(e.x, e.y - 8, p.x, p.y - 8)) e.startAtk();
      },
    },
    atk(e) {
      e.nAtk = (e.nAtk || 0) + 1; e.done = false; e.done2 = false;
      if (e.nAtk % 3 === 0) { e.atk = 'dash'; e.wind = 0.55; e.act = 0.45; }
      else { e.atk = 'estilhaco'; e.wind = 0.6; e.act = 0.3; }
      e.set('windup', 'attack');
      return true;
    },
    pre(e) {
      if (e.state === 'active' && e.atk === 'estilhaco' && !e.done) {
        e.done = true;
        const p = G.player;
        if (!p || p.dead) return;
        for (let i = 0; i < 3; i++) {
          const a = rand(0, 6.28), r = i === 0 ? 0 : rand(18, 34), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.7;
          G.world.ents.push(new Hazard({ kind: 'aoe', x, y, rx: 15, delay: 0.75 + i * 0.12, dmg: Math.round(e.def.dmg * 0.8), c1: '#6e3220', c2: '#d88a60', c3: '#e6be5e',
            onHit: () => { G.world.addFx('impacto', x, y - 4); Audio2.sfx('hit'); } }));
        }
        Audio2.sfx('cast');
      }
    },
  },
  /* paira longe e solta po que apaga o Raio Arcano */
  mariposa: {
    init(e) { e.orb = rand(0, 6.28); },
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        if (d < 60) feraFuga(e, p.x, p.y, e.def.speed * 1.2, dt);
        else if (d > 110) { e.anim = 'walk'; e.moveTo(p.x, p.y, e.def.speed, dt); }
        else feraOrbita(e, 84, e.def.speed * 0.7, dt, 0.7);
        if (e.cool <= 0 && d < 130 && G.world.los(e.x, e.y - 8, p.x, p.y - 8)) e.startAtk();
      },
    },
    atk(e) { e.atk = 'po'; e.done = false; e.wind = e.def.windup; e.act = 0.3; e.set('windup', 'attack'); return true; },
    pre(e) {
      if (e.state === 'active' && e.atk === 'po' && !e.done) {
        e.done = true;
        const p = G.player;
        if (!p || p.dead) return;
        const a = Math.atan2(p.y - e.y, p.x - e.x), d = dist(e.x, e.y, p.x, p.y);
        G.world.ents.push(new PoMemoria(e.x, e.y, Math.cos(a) * d * 1.9, Math.sin(a) * d * 1.9, e.def.dmg));
        Audio2.sfx('cast');
      }
    },
  },
  /* atrai, teleporta para perto e explode em luz */
  fatuo: {
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        if (d < 70) feraFuga(e, p.x, p.y, e.def.speed, dt);
        else if (d > 125) { e.anim = 'walk'; e.moveTo(p.x, p.y, e.def.speed, dt); }
        else { e.anim = 'idle'; e.face(p); }
        if (e.cool <= 0 && d < 150) e.startAtk();
      },
    },
    atk(e) {
      const p = G.player;
      const s = feraSpot(p.x, p.y, 18, 28, e, 16, null, 0.55);
      if (!s) { e.cool = 1; return true; }
      G.world.addFx('dissolver_luz', e.x, e.y - 12);
      e.x = s[0]; e.y = s[1]; e.sumiu = false;
      G.world.addFx('brilho_interacao', e.x, e.y - 12); Audio2.sfx('dash');
      e.atk = 'explosao'; e.done = false; e.wind = e.def.windup; e.act = 0.25; e.set('windup', 'attack');
      const x = e.x, y = e.y;
      e.boom = new Hazard({ kind: 'aoe', x, y, rx: 42, delay: e.def.windup, dmg: e.def.dmg, c1: '#1f7a74', c2: '#9fefd4', c3: '#e8fff6',
        onHit: () => { G.world.addFx('explosao_arcana', x, y - 10); G.world.shake(3); Audio2.sfx('explode'); } });
      G.world.ents.push(e.boom);
      return true;
    },
    pre(e) {
      if (e.state === 'recover' && e.atk === 'explosao' && !e.sumiu && e.t > 0.15) {
        e.sumiu = true;
        const p = G.player, s = p ? feraSpot(p.x, p.y, 90, 130, e, 16) : null;
        if (s) { G.world.addFx('dissolver_luz', e.x, e.y - 12); e.x = s[0]; e.y = s[1]; G.world.addFx('brilho_interacao', e.x, e.y - 12); }
      }
    },
    die(e) { if (e.boom && !e.boom.hitDone) e.boom.remove = true; },
  },
  /* surge nas costas, golpeia e recua; foge da luz */
  ladino: {
    init(e) { e.alphaMul = 0.75; e.luzT = 0; },
    pre(e, dt) {
      const alvo = e.state === 'windup' || e.state === 'active' ? 1 : (e.state === 'recuo' ? 0.35 : 0.7);
      e.alphaMul += (alvo - e.alphaMul) * Math.min(1, dt * 6);
      e.luzT -= dt;
      if (e.luzT <= 0) { e.luzT = 0.3; e.luz = feraLuz(e.x, e.y, e); }
    },
    states: {
      chase(e, dt) {
        if (feraLonge(e)) return;
        const p = G.player, d = dist(e.x, e.y, p.x, p.y);
        if (e.luz) { feraFuga(e, e.luz[0], e.luz[1], e.def.speed * 1.15, dt); return; }
        if (d > 76) { e.anim = 'walk'; e.moveTo(p.x, p.y, e.def.speed, dt); }
        else { if (e.orb === undefined) e.orb = Math.atan2(e.y - p.y, e.x - p.x); feraOrbita(e, 60, e.def.speed * 0.6, dt); }
        if (e.cool <= 0 && d < 150 && G.world.los(e.x, e.y - 6, p.x, p.y - 6)) e.startAtk();
      },
      recuo(e, dt) {
        const p = G.player;
        if (p) feraFuga(e, p.x, p.y, e.def.speed * 1.25, dt);
        if (e.t > 0.8) { e.set('chase', 'walk'); e.orb = undefined; }
      },
    },
    atk(e) {
      const p = G.player, back = DIR_ANG[p.dir] + Math.PI;
      let s = null;
      for (const da of [0, 0.5, -0.5, 1.0, -1.0]) {
        const x = p.x + Math.cos(back + da) * 22, y = p.y + Math.sin(back + da) * 18;
        if (!G.world.hits(x, y, e.r, e.mask) && G.world.los(p.x, p.y - 6, x, y - 6) && !feraLuz(x, y, e)) { s = [x, y]; break; }
      }
      if (!s) return false;
      G.world.addFx('dissolver_vazio', e.x, e.y - 10);
      e.x = s[0]; e.y = s[1]; e.alphaMul = 0.25; e.face(p);
      G.world.addFx('dissolver_vazio', e.x, e.y - 10); Audio2.sfx('dash');
      e.atk = 'melee'; e.done = false; e.done2 = false; e.wind = e.def.windup; e.act = e.def.active; e.set('windup', 'attack');
      return true;
    },
    post(e, dt, prev) { if (prev === 'recover' && e.state === 'chase') e.set('recuo', 'walk'); },
  },
  /* escudo bloqueia de frente; ataque pesado ou bomba quebra a guarda */
  guarda: {
    states: { stun(e) { if (e.t > 1.5) e.set('chase', 'walk'); } },
    hit(e, dmg, nx, ny, o) {
      if (o.heavy || o.bomba || o.noProc) return;
      if (['stun', 'hurt', 'recover', 'active'].includes(e.state) || (!nx && !ny)) return;
      const from = Math.atan2(-ny, -nx);
      if (Math.abs(angDiff(DIR_ANG[e.dir], from)) > 1.25) return;
      G.world.addFx('faisca_bloqueio', e.x + Math.cos(from) * 10, e.y - 16 + Math.sin(from) * 6);
      Audio2.sfx('block');
      if (!e._bt || G.playTime - e._bt > 0.7) { e._bt = G.playTime; G.world.text(e.x, e.y - 46, __L("BLOQUEIO"), '#c8c2bd', { life: 0.7, vy: -16 }); }
      const p = G.player;
      if (p && !p.dead && dist(p.x, p.y, e.x, e.y) < 46) { p.kbx = Math.cos(from) * 70; p.kby = Math.sin(from) * 70; }
      if (p) e.face(p);
      return false;
    },
    afterHit(e, o) {
      if ((o.heavy || o.bomba) && e.state !== 'stun') {
        e.set('stun', 'hurt'); G.world.text(e.x, e.y - 46, __L("GUARDA QUEBRADA"), '#ffb050', { life: 1.1, vy: -14 }); G.world.shake(2);
      }
    },
    drawFx(e, cx, cy) { if (e.state === 'stun') feraEstrelas(e.x - cx, e.y - cy - 40, e.t); },
  },
  /* recua com um salto quando o heroi chega perto; espinhos em leque */
  arqueiro: {
    pre(e, dt) {
      e.hopCool = (e.hopCool || 0) - dt;
      const p = G.player;
      if (!p || p.dead || e.state !== 'chase' || e.hopCool > 0) return;
      const d = dist(e.x, e.y, p.x, p.y);
      if (d > 52) return;
      const vx = (e.x - p.x) / (d || 1), vy = (e.y - p.y) / (d || 1);
      if (G.world.hits(e.x + vx * 30, e.y + vy * 30, e.r, e.mask)) return;
      e.hvx = vx; e.hvy = vy; e.hopCool = 2.4; e.set('salto', 'attack_2');
      Audio2.sfx('roll'); G.world.addFx('poeira_esquiva', e.x, e.y - 4);
    },
    states: {
      salto(e, dt) {
        const sp = 170 * Math.max(0, 1 - e.t / 0.42);
        G.world.move(e, e.hvx * sp * dt, e.hvy * sp * dt, e.mask);
        if (e.t > 0.42) { e.set('chase', 'walk'); e.cool = Math.min(e.cool, 0.15); }
      },
    },
    frame(e, sp) { if (e.state === 'salto') return Math.min(sp.n - 1, Math.floor(e.t / 0.42 * sp.n)); },
  },
  /* parece um bau; morde quando aberto */
  mimico: {
    init(e, d) {
      e.chestKey = 'prop/' + (d.chest || 'bau_madeira');
      e.interactable = true; e.iRange = 28; e.prompt = __L("Abrir");
      e.state = 'disfarce'; e.anim = 'idle'; e.anchored = true; e.noAim = true; e.respira = rand(2, 5);
    },
    states: {
      disfarce(e, dt) { e.respira -= dt; if (e.respira < -0.3) e.respira = rand(3.5, 6.5); },
    },
    revela(e, morde) {
      e.interactable = false; e.anchored = false; e.noAim = false;
      G.world.text(e.x, e.y - 30, '!', 'critico');
      Audio2.sfx('roar'); G.world.shake(2);
      const p = G.player;
      if (morde && p) { e.atk = 'lunge'; e.done = false; e.wind = 0.28; e.act = 0.22; e.lock = Math.atan2(p.y - e.y, p.x - e.x); e.face(p); e.set('windup', 'attack'); }
      else e.set('chase', 'walk');
    },
    interact(e) { FERA_AI.mimico.revela(e, true); },
    parried(e) { if (e.state === 'disfarce') { FERA_AI.mimico.revela(e, false); return true; } },
    hit(e) { if (e.state === 'disfarce') FERA_AI.mimico.revela(e, false); },
    draw(e, cx, cy) {
      if (e.state !== 'disfarce') return false;
      drawFrame(e.chestKey, e.respira < 0 ? 1 : 0, 'down', e.x - cx, e.y - cy);
      return true;
    },
    drawTop(e, cx, cy) {
      if (e.state === 'disfarce' && G.player && dist(G.player.x, G.player.y, e.x, e.y) < 70) {
        drawFrame('fx/brilho_interacao', Math.floor(G.world.time * 6) % 4, 'down', e.x - cx, e.y - cy - 20);
      }
    },
    die(e) {
      if (e.d && e.d.id) G.flags['morto_' + e.d.id] = true;
      if (e.abismo) return;
      for (const [it, q] of choice(MIMICO_TESOURO)) for (let i = 0; i < q; i++) G.spawnItem(e.x + rand(-8, 8), e.y + rand(-5, 5), it);
      G.toast(__L("O Baú Mímico guardava um tesouro!"), 2.5);
    },
  },
};

/* nuvem de po da Mariposa da Memoria */
class PoMemoria extends Ent {
  constructor(x, y, vx, vy, dmg) {
    super(null); this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.dmg = dmg; this.t = 0; this.rad = 6; this.zy = -400;
  }
  update(dt) {
    this.t += dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    const k = Math.pow(0.15, dt); this.vx *= k; this.vy *= k;
    this.rad = Math.min(24, 6 + this.t * 34);
    const p = G.player;
    if (!this.hit && p && !p.dead && this.t > 0.2 && this.t < 3.2 && ((p.x - this.x) ** 2 + ((p.y - this.y) / 0.7) ** 2) < this.rad * this.rad) {
      this.hit = true;
      if (p.receive(this.dmg, p.x - this.x, p.y - this.y, this)) {
        G.erased = { k: 'raio', t: 4, por: __L("pelo Pó da Memória") };
        G.toast(__L("O pó da Mariposa apagou seu Raio Arcano por 4 segundos!"), 2.2);
      }
    }
    if (this.t > 3.5) this.remove = true;
  }
  drawFloor(cx, cy) {
    const a = this.t < 3 ? 1 : Math.max(0, 1 - (this.t - 3) / 0.5);
    const x = this.x - cx, y = this.y - cy;
    pixEllipse(x, y, this.rad, this.rad * 0.7, '#4fb0b8', true, 0.16 * a);
    pixEllipse(x, y, this.rad * 0.7, this.rad * 0.5, '#9fe8e0', true, 0.14 * a);
    for (let i = 0; i < 7; i++) {
      const ang = this.t * 1.3 + i * 0.9, r = this.rad * (0.3 + 0.6 * ((i * 37) % 10) / 10);
      ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(this.t * 6 + i));
      ctx.fillStyle = i % 2 ? '#eaffff' : '#9fe8e0';
      ctx.fillRect(Math.round(x + Math.cos(ang) * r), Math.round(y - 6 + Math.sin(ang) * r * 0.6 - (this.t * 4 + i) % 8), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------ classe */
class Fera extends Enemy {
  constructor(d, k) {
    super(d, k);
    this.ai = FERA_AI[this.def.ai] || {};
    this.uid = ++_feraUid;
    if (this.def.light) this.light = this.def.light;
    if (this.ai.init) this.ai.init(this, d);
  }
  update(dt) {
    if (!this.common(dt)) return;
    const A = this.ai, prev = this.state;
    if (A.pre && A.pre(this, dt)) return;
    const st = A.states && A.states[this.state];
    if (st) st(this, dt); else this.think(dt);
    if (prev === 'recover' && this.state === 'chase' && this.def.cd) this.cool = rand(this.def.cd[0], this.def.cd[1]);
    if (A.post && !this.dead) A.post(this, dt, prev);
  }
  startAtk() { if (this.ai.atk && this.ai.atk(this)) return; super.startAtk(); }
  takeHit(dmg, nx, ny, o) {
    if (this.dead) return;
    o = o || {};
    if (this.ai.hit) { const r = this.ai.hit(this, dmg, nx, ny, o); if (r === false) return; if (typeof r === 'number') dmg = r; }
    const st = this.state, t = this.t, anim = this.anim, animT = this.animT;
    super.takeHit(dmg, nx, ny, o);
    if (this.dead) return;
    if (this.ai.keep && this.ai.keep.includes(st) && this.state !== st) { this.state = st; this.t = t; this.anim = anim; this.animT = animT; }
    if (this.ai.afterHit) this.ai.afterHit(this, o);
  }
  die() { super.die(); if (this.ai.die) this.ai.die(this); }
  parried() { if (this.ai.parried && this.ai.parried(this)) return; super.parried(); }
  frameIdx(sp) {
    const f = this.ai.frame ? this.ai.frame(this, sp) : undefined;
    return f === undefined ? super.frameIdx(sp) : Math.max(0, Math.min(sp.n - 1, f));
  }
  draw(cx, cy) {
    if (this.ai.draw && this.ai.draw(this, cx, cy)) return;
    super.draw(cx, cy);
    if (this.ai.drawFx && !this.dead) this.ai.drawFx(this, cx, cy);
  }
  drawTop(cx, cy) { if (this.ai.drawTop) this.ai.drawTop(this, cx, cy); }
  canInteract() { return !!this.interactable && this.state === 'disfarce'; }
  interact() { if (this.ai.interact) this.ai.interact(this); }
}

/* fabrica usada pelo carregamento de mapas e pelo Abismo */
function mkEnemy(d, k) {
  const def = ENEMY_DEFS[k];
  if (!def) return null;
  if (def.unico && d.id && G.flags['morto_' + d.id]) return null;
  return def.ai ? new Fera(d, k) : new Enemy(d, k);
}

/* =====================================================================
   Chefes: base comum (fases, intro, morte) + os cinco chefes da historia.
   ===================================================================== */
const ORIGIN_SHOTS = ['orbe_vida', 'projetil_brasa', 'projetil_espectral', 'projetil_tinta', 'projetil_arcano'];

function enemyShot(x, y, ang, speed, dmg, key, o) {
  o = o || {};
  const sp = speed * (0.82 + 0.18 * DIF().pace);
  G.world.ents.push(new Projectile(Object.assign({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, dmg, owner: 'enemy', key, life: 3 * speed / sp, r: 5, h: 16, boss: true }, o)));
}
function clearEnemyHazards() {
  for (const e of G.world.ents) if ((e instanceof Hazard) || (e instanceof Projectile && e.owner !== 'player')) e.remove = true;
}

class BossBase {
  constructor(d) {
    const def = BOSSES[d.k];
    this.d = d; this.k = d.k; this.def = def; this.x = d.x * TILE; this.y = d.y * TILE; this.hx = this.x; this.hy = this.y;
    const D = DIF();
    this.r = def.r; this.hp = Math.round(def.hp * D.bossHp); this.maxHp = this.hp; this.phase = 1; this.state = 'dormant'; this.t = 0; this.anim = def.idle; this.animT = 0;
    this.dir = 'down'; this.flash = 0; this.cool = 1.2; this.hurtable = false; this.dead = false; this.active = false; this.big = true; this.zy = 0;
    this.kbx = 0; this.kby = 0; this.mask = SOLID_WALL | SOLID_LIQ; this.alpha = 1; this.lift = 0; this.minions = []; this.aim = Math.PI / 2;
    if (G.flags[def.flag]) { this.dead = true; this.remove = true; }
  }
  key(a) { return 'boss/' + this.k + '_' + a; }
  sheet() { return this.key(this.anim); }
  frac() { return this.t / animDur(this.sheet()); }
  set(s, anim) { this.state = s; this.t = 0; if (anim) { this.anim = anim; this.animT = 0; } this.done = false; this.done2 = false; this.done3 = false; this.once = false; }
  play(anim) { if (SPR[this.key(anim)]) { this.anim = anim; this.animT = 0; this.once = true; } }
  idleAnim() { return 'p' + this.phase + '_idle'; }
  moveAnim() { return this.idleAnim(); }
  transAnim() { return 'transicao'; }
  wake() {
    this.active = true; this.hurtable = true; this.set('chase', this.moveAnim()); this.cool = 0.8;
    G.bossBar = { nome: this.def.nome, ent: this, sub: this.def.sub };
    Audio2.music(this.k === 'a_origem' ? 'final' : 'chefe');
  }
  faceP(p) { this.aim = Math.atan2(p.y - this.y, p.x - this.x); this.dir = dirOf(Math.cos(this.aim), Math.sin(this.aim), this.dir); }
  sector(range, arc, dmg, kb) {
    const p = G.player; if (!p || p.dead) return false;
    const d = dist(this.x, this.y, p.x, p.y), a = Math.atan2(p.y - this.y, p.x - this.x);
    if (d < range + p.r && Math.abs(angDiff(this.aim, a)) < arc / 2) { p.receive(dmg, Math.cos(a) * (kb || 1), Math.sin(a) * (kb || 1), this); return true; }
    return false;
  }
  aoe(x, y, rx, delay, dmg, fx, o) {
    o = o || {};
    G.world.ents.push(new Hazard(Object.assign({ kind: 'aoe', x, y, rx, delay: delay * DIF().warn, dmg, boss: true,
      onHit: () => { if (fx) G.world.addFx(fx, x, y - (o.fxY || 8)); if (o.floorFx) G.world.addFx(o.floorFx, x, y, { floor: true }); if (o.shake) G.world.shake(o.shake); if (o.sfx) Audio2.sfx(o.sfx); if (o.after) o.after(); } }, o)));
  }
  ring(r1, dur, dmg, o) { G.world.ents.push(new Hazard(Object.assign({ kind: 'ring', x: this.x, y: this.y, r0: 14, r1, dur: dur * (0.6 + 0.4 * DIF().warn), dmg, boss: true }, o || {}))); }
  summon(k, n, spread) {
    this.minions = this.minions.filter((m) => !m.dead && !m.remove);
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * i / n + rand(-0.3, 0.3);
      let x = this.x + Math.cos(a) * (spread || 40), y = this.y + Math.sin(a) * (spread || 40) * 0.7;
      if (G.world.hits(x, y, 6, SOLID_WALL | SOLID_LIQ)) { x = this.x; y = this.y + 20; }
      const e = new Enemy({ x: x / TILE, y: y / TILE }, k);
      e.summoned = true; e.set('alert', 'idle'); e.updateDead = true; e.drawDead = true; e.def = Object.assign({}, e.def, { sight: 400 });
      G.world.ents.push(e); this.minions.push(e);
      G.world.addFx('circulo_runico', x, y, { floor: true }); G.world.addFx(k === 'cria_do_vazio' ? 'explosao_vazio' : 'fumaca', x, y - 10);
    }
  }
  update(dt) {
    const p = G.player;
    this.t += dt; this.animT += dt; this.flash = Math.max(0, this.flash - dt * 6); this.cool -= dt * DIF().pace;
    if (this.state === 'dormant') {
      if (p && !p.dead && !G.cine && dist(this.x, this.y, p.x, p.y) < (this.def.wake || 120)) { this.state = 'intro'; G.startBossIntro(this); }
      return;
    }
    if (this.state === 'intro') return;
    if (this.state === 'dead') {
      if (this.t > 1.0 && Math.floor(this.t * 5) !== Math.floor((this.t - dt) * 5)) G.world.addFx(this.k === 'a_origem' ? 'dissolver_luz' : (this.k === 'devorador_de_ecos' ? 'dissolver_vazio' : 'dissolver_luz'), this.x + rand(-14, 14), this.y - rand(10, 60));
      if (this.t > 2.6 && !this.reported) { this.reported = true; G.onBossDefeated(this); }
      return;
    }
    const alive = p && !p.dead;
    if (Math.abs(this.kbx) + Math.abs(this.kby) > 1) { G.world.move(this, this.kbx * dt, this.kby * dt, this.mask); this.kbx *= Math.pow(0.001, dt); this.kby *= Math.pow(0.001, dt); }
    if (alive && !this.ghost) { const d = dist(this.x, this.y, p.x, p.y), m = this.r + p.r; if (d < m && d > 0.01) G.world.move(p, (p.x - this.x) / d * (m - d), (p.y - this.y) / d * (m - d)); }
    if (this.state === 'trans') {
      const f = this.frac();
      if (f > 0.5 && !this.done) { this.done = true; this.onTransPeak(); }
      if (f >= 1) { this.phase++; this.hurtable = true; this.set('chase', this.moveAnim()); this.cool = 0.7; this.onPhase(this.phase); }
      return;
    }
    this.think(dt, p, alive);
  }
  think() {}
  onTransPeak() {
    G.world.addFx('onda_choque_chao', this.x, this.y, { floor: true }); G.world.addFx('explosao_arcana', this.x, this.y - 40);
    G.world.shake(7); Audio2.sfx('roar');
    const p = G.player;
    if (p && !p.dead) { const d = dist(this.x, this.y, p.x, p.y) || 1; p.kbx = (p.x - this.x) / d * 320; p.kby = (p.y - this.y) / d * 320; }
  }
  onPhase() {}
  parried() { this.kbx = -Math.cos(this.aim || 0) * 60; this.kby = -Math.sin(this.aim || 0) * 60; }
  takeHit(dmg, nx, ny, o) {
    if (this.dead || !this.hurtable) return;
    o = o || {};
    this.hp -= dmg; this.flash = 1;
    Juice.hit({ x: this.x, y: this.y - (this.lift || 0), r: 16, big: true, set squash(v) { /* chefes nao achatam */ } }, nx || 0, ny || 0, o.tipo || 'corte', o.crit, o.heavy || o.bomba);
    G.world.text(this.x, this.y - this.def.nameY, String(dmg), o.crit ? 'critico' : 'dano');
    Audio2.sfx(o.crit ? 'crit' : 'hit');
    const th = this.def.phases[this.phase - 1];
    if (th !== undefined && this.hp <= this.maxHp * th) {
      this.hp = Math.round(this.maxHp * th); this.hurtable = false; this.alpha = 1; this.lift = this.baseLift || 0; this.hidden = false; this.ghost = false;
      clearEnemyHazards();
      this.set('trans', this.transAnim());
      G.hitstop(0.25); Audio2.sfx('roar'); Cine.flash('rgba(255,240,200,.7)', 0.5);
      return;
    }
    if (this.hp <= 0) this.die();
  }
  die() {
    this.hp = 0; this.dead = true; this.hurtable = false; this.state = 'dead'; this.t = 0; this.anim = 'morte'; this.animT = 0; this.once = false;
    this.drawDead = true; this.updateDead = true; this.alpha = 1; this.hidden = false; this.lift = this.baseLift || 0;
    clearEnemyHazards();
    for (const m of this.minions) if (!m.dead) { m.summoned = true; m.takeHit(9999, 0, 0, {}); }
    G.hitstop(0.35); G.slowmo = 1.4; Audio2.sfx('roar'); G.world.shake(9); Cine.flash('#fff', 0.9);
    Audio2.music(G.world.musicNow());
    G.world.darkBoost = 0;
  }
  draw(cx, cy) {
    if (this.hidden) return;
    const x = this.x - cx, y = this.y - cy, key = this.sheet(), sp = SPR[key];
    if (!sp) return;
    let fr;
    const raw = Math.floor(this.animT * sp.fps);
    if (this.once) { fr = Math.min(sp.n - 1, raw); if (raw >= sp.n + 2) { this.once = false; this.anim = this.state === 'chase' ? this.moveAnim() : this.idleAnim(); } }
    else if (this.state === 'atk' || this.state === 'trans' || this.state === 'dead') fr = Math.min(sp.n - 1, raw);
    else fr = raw % sp.n;
    if (this.loopAtk) fr = raw % sp.n;
    let alpha = this.alpha;
    if (this.state === 'dead' && this.t > 1.6) alpha *= Math.max(0, 1 - (this.t - 1.6) / 1.0);
    drawShadow(x, y, Math.max(8, 20 - this.lift * 0.08));
    drawFrame(key, fr, this.def.dirs === 1 ? 'down' : this.dir, x, y - this.lift, { flash: this.flash * 0.85, alpha });
  }
}

/* ===================================================================== I. Guardiao Sem Nome */
class Guardian extends BossBase {
  moveAnim() { return 'p' + this.phase + '_walk'; }
  onPhase() { G.toast(__L("O Guardião largou o escudo. Suas rachaduras ardem com a luz da Origem."), 3); }
  think(dt, p, alive) {
    const P = 'p' + this.phase + '_';
    if (this.state === 'chase') {
      if (!alive) { this.anim = P + 'idle'; return; }
      const d = dist(this.x, this.y, p.x, p.y);
      this.dir = dirOf(p.x - this.x, p.y - this.y, this.dir);
      const sp = this.phase === 1 ? 40 : 54;
      if (d > 44) { this.anim = P + 'walk'; G.world.move(this, (p.x - this.x) / d * sp * dt, (p.y - this.y) / d * sp * dt, this.mask); } else this.anim = P + 'idle';
      if (this.cool <= 0) this.choose(d);
    } else if (this.state === 'atk') this.attackUpdate(dt);
  }
  choose(d) {
    const p = G.player;
    this.faceP(p);
    let a;
    if (this.phase === 1) {
      if (d > 90) a = Math.random() < 0.7 ? 'bash' : 'slam';
      else if (d < 58) a = Math.random() < 0.6 ? 'slash' : 'slam';
      else a = Math.random() < 0.5 ? 'slam' : 'bash';
    } else {
      if (d > 100) a = Math.random() < 0.55 ? 'onda' : 'lunge';
      else if (d < 64) a = Math.random() < 0.65 ? 'combo' : 'onda';
      else a = Math.random() < 0.5 ? 'lunge' : 'onda';
    }
    this.atk = a;
    const anim = { slash: 'p1_attack_slash', slam: 'p1_attack_slam', bash: 'p1_shield_bash', combo: 'p2_attack_combo', onda: 'p2_attack_onda', lunge: 'p2_walk' }[a];
    this.set('atk', anim); this.loopAtk = a === 'lunge';
    if (a === 'slam') {
      const cx = this.x + Math.cos(this.aim) * 34, cy = this.y + Math.sin(this.aim) * 30;
      this.aoe(cx, cy, 42, animDur(this.key('p1_attack_slam')) * 0.55, 30, null, { floorFx: 'rachadura_chao', shake: 6, sfx: 'slam', after: () => G.world.addFx('onda_choque_chao', cx, cy, { floor: true }) });
    }
    if (a === 'bash' || a === 'slash' || a === 'combo') Audio2.sfx('swing_heavy');
  }
  attackUpdate(dt) {
    const f = this.frac(), p = G.player, a = this.atk;
    const end = () => { this.loopAtk = false; this.set('chase', this.moveAnim()); this.cool = this.phase === 1 ? rand(0.7, 1.3) : rand(0.35, 0.8); };
    if (a === 'slash') {
      if (f > 0.42 && !this.done) { this.done = true; this.sector(66, 2.6, 22, 1); G.world.addFx('golpe_pesado', this.x + Math.cos(this.aim) * 20, this.y - 26 + Math.sin(this.aim) * 14, { rot: this.aim + Math.PI / 2 }); }
      if (f >= 1) end();
    } else if (a === 'slam') {
      if (f >= 1) end();
    } else if (a === 'bash') {
      if (f > 0.25 && f < 0.72) {
        G.world.move(this, Math.cos(this.aim) * 215 * dt, Math.sin(this.aim) * 215 * dt, this.mask);
        if (Math.floor(this.t * 20) % 2 === 0) G.world.addFx('poeira_passo', this.x, this.y);
        if (!this.done && p && !p.dead && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 8) { this.done = true; p.receive(20, Math.cos(this.aim) * 2, Math.sin(this.aim) * 2, this); G.world.shake(4); }
      }
      if (f >= 1) end();
    } else if (a === 'combo') {
      if (f < 0.85) G.world.move(this, Math.cos(this.aim) * 34 * dt, Math.sin(this.aim) * 34 * dt, this.mask);
      if (p && !p.dead && f < 0.5) this.faceP(p);
      if (f > 0.28 && !this.done) { this.done = true; this.sector(64, 2.6, 20); G.world.addFx('golpe_arco_eclipse', this.x + Math.cos(this.aim) * 18, this.y - 26, { rot: this.aim + Math.PI / 2 }); Audio2.sfx('swing'); }
      if (f > 0.58 && !this.done2) { this.done2 = true; this.sector(64, 2.6, 20); G.world.addFx('golpe_arco_eclipse', this.x + Math.cos(this.aim) * 18, this.y - 26, { rot: this.aim + Math.PI / 2, flip: true }); Audio2.sfx('swing'); }
      if (f > 0.86 && !this.done3) {
        this.done3 = true; const cx = this.x + Math.cos(this.aim) * 26, cy = this.y + Math.sin(this.aim) * 22;
        G.world.addFx('rachadura_chao', cx, cy, { floor: true }); G.world.addFx('onda_choque_chao', cx, cy, { floor: true }); G.world.shake(6); Audio2.sfx('slam');
        if (p && !p.dead && dist(cx, cy, p.x, p.y) < 44) p.receive(28, p.x - cx, p.y - cy, this);
      }
      if (f >= 1) end();
    } else if (a === 'onda') {
      if (f > 0.6 && !this.done) {
        this.done = true;
        this.ring(200, 1.5, 24);
        G.world.addFx('circulo_runico', this.x, this.y, { floor: true }); G.world.addFx('explosao_arcana', this.x, this.y - 44); Audio2.sfx('eclipse'); G.world.shake(4);
      }
      if (f >= 1) end();
    } else if (a === 'lunge') {
      if (this.t < 0.55 && p) {
        this.faceP(p);
        G.world.move(this, Math.cos(this.aim) * 150 * dt, Math.sin(this.aim) * 150 * dt, this.mask);
        if (Math.floor(this.t * 20) % 2 === 0) G.world.addFx('rastro_dash', this.x, this.y - 30, { rot: this.aim, life: 0.25 });
      } else { this.loopAtk = false; this.atk = 'combo'; this.set('atk', 'p2_attack_combo'); Audio2.sfx('swing_heavy'); }
    }
  }
}

/* ===================================================================== II. Rainha das Cinzas */
const FIRE = { c1: '#c2401c', c2: '#f08a2e', c3: '#ffd27a' };
class AshQueen extends BossBase {
  constructor(d) { super(d); this.baseLift = 4; this.lift = 4; this.light = [70, '#ff9040']; this.lastSummon = -20; }
  moveAnim() { return this.phase === 1 ? 'p1_flutuar' : 'p2_idle'; }
  onPhase() { G.toast(__L("A Rainha arde. O salão inteiro lembra do incêndio."), 3); }
  onTransPeak() {
    super.onTransPeak();
    this.ring(220, 1.6, 22, FIRE);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; G.world.addFx('explosao_fogo', this.x + Math.cos(a) * 50, this.y + Math.sin(a) * 30 - 10); }
  }
  think(dt, p, alive) {
    if (this.state === 'chase') {
      this.lift = this.baseLift + 3 * Math.sin(this.t * 2.2);
      if (!alive) { this.anim = this.idleAnim(); return; }
      const d = dist(this.x, this.y, p.x, p.y);
      this.faceP(p);
      const want = this.phase === 1 ? 74 : 54, sp = this.phase === 1 ? 44 : 58;
      if (d > want + 12) G.world.move(this, (p.x - this.x) / d * sp * dt, (p.y - this.y) / d * sp * dt, this.mask);
      else if (d < want - 16) G.world.move(this, -(p.x - this.x) / d * sp * 0.7 * dt, -(p.y - this.y) / d * sp * 0.7 * dt, this.mask);
      else G.world.move(this, -(p.y - this.y) / d * sp * 0.5 * dt, (p.x - this.x) / d * sp * 0.5 * dt, this.mask);
      this.anim = this.moveAnim();
      if (this.phase === 2 && Math.floor(this.t * 1.2) !== Math.floor((this.t - dt) * 1.2) && Math.random() < 0.35) {
        const x = p.x + rand(-60, 60), y = p.y + rand(-40, 40);
        if (!G.world.hits(x, y, 4, SOLID_WALL)) { G.world.addFx('chuva_cinzas', x, y - 8); this.aoe(x, y, 18, 0.9, 12, 'explosao_fogo', FIRE); }
      }
      if (this.cool <= 0) this.choose(d);
    } else if (this.state === 'atk') this.attackUpdate(dt, p);
    else if (this.state === 'dive') this.diveUpdate(dt, p);
  }
  choose(d) {
    const p = G.player; this.faceP(p);
    let a;
    const minions = this.minions.filter((m) => !m.dead).length;
    if (this.phase === 1) {
      const r = Math.random();
      if (minions < 2 && G.world.time - this.lastSummon > 14 && r < 0.3) a = 'invocar';
      else if (d < 80) a = r < 0.6 ? 'cetro' : 'chuva';
      else a = r < 0.65 ? 'chuva' : 'cetro';
    } else {
      const r = Math.random();
      if (d < 70) a = r < 0.55 ? 'varredura' : (r < 0.8 ? 'mergulho' : 'chuva');
      else a = r < 0.5 ? 'mergulho' : (r < 0.8 ? 'chuva' : 'varredura');
    }
    this.atk = a;
    const anim = { cetro: 'p1_attack_cetro', chuva: this.phase === 1 ? 'p1_attack_chuva_cinzas' : 'p2_attack_varredura', invocar: 'p1_invocar', varredura: 'p2_attack_varredura', mergulho: 'p2_attack_mergulho' }[a];
    this.set('atk', anim);
    if (a === 'invocar') this.lastSummon = G.world.time;
    Audio2.sfx(a === 'cetro' || a === 'varredura' ? 'swing_heavy' : 'cast');
  }
  attackUpdate(dt, p) {
    const f = this.frac(), a = this.atk;
    const end = (c) => { this.set('chase', this.moveAnim()); this.cool = c !== undefined ? c : (this.phase === 1 ? rand(0.8, 1.4) : rand(0.45, 0.9)); };
    if (a === 'cetro') {
      if (f > 0.45 && !this.done) {
        this.done = true; this.sector(66, 2.4, 22);
        G.world.addFx('golpe_pesado', this.x + Math.cos(this.aim) * 22, this.y - 24 + Math.sin(this.aim) * 14, { rot: this.aim + Math.PI / 2 });
        for (const o of [-0.35, 0, 0.35]) enemyShot(this.x, this.y, this.aim + o, 130, 14, 'projetil_brasa');
      }
      if (f >= 1) end();
    } else if (a === 'chuva') {
      if (f > 0.35 && !this.done && p) {
        this.done = true; Audio2.sfx('explode');
        const n = this.phase === 1 ? 6 : 9;
        for (let i = 0; i < n; i++) {
          const ang = rand(0, Math.PI * 2), r = i === 0 ? 0 : rand(16, 78);
          const x = p.x + Math.cos(ang) * r, y = p.y + Math.sin(ang) * r * 0.7;
          G.world.addFx('chuva_cinzas', x, y - 8);
          this.aoe(x, y, 24, 0.7 + i * 0.1, 18, 'explosao_fogo', Object.assign({ sfx: i % 3 === 0 ? 'explode' : null }, FIRE));
        }
      }
      if (f >= 1) end();
    } else if (a === 'invocar') {
      if (f > 0.6 && !this.done) { this.done = true; this.summon('soldado_cinzas', 2, 46); Audio2.sfx('roar'); G.toast(__L("A Rainha chama os mortos de Kael."), 2); }
      if (f >= 1) end(1.2);
    } else if (a === 'varredura') {
      if (f > 0.42 && !this.done) {
        this.done = true; this.sector(74, 3.2, 24);
        this.ring(180, 1.3, 22, FIRE);
        for (let i = 0; i < 6; i++) { const ang = this.aim + (i - 2.5) * 0.4; G.world.addFx('onda_fogo', this.x + Math.cos(ang) * 40, this.y + Math.sin(ang) * 28, { floor: true }); }
        G.world.shake(4); Audio2.sfx('explode');
      }
      if (f >= 1) end();
    } else if (a === 'mergulho') {
      this.lift = this.baseLift + Math.max(0, f - 0.3) * 260;
      this.alpha = clamp(1 - (f - 0.55) * 2.4, 0, 1);
      if (f >= 1) { this.set('dive'); this.hidden = true; this.hurtable = false; this.ghost = true; this.tx = p ? p.x : this.x; this.ty = p ? p.y : this.y; }
    }
  }
  diveUpdate(dt, p) {
    if (this.t < 1.15 * DIF().warn && p && !p.dead) { this.tx = lerp(this.tx, p.x, 1 - Math.pow(0.02, dt)); this.ty = lerp(this.ty, p.y, 1 - Math.pow(0.02, dt)); }
    if (this.t >= 1.35 * DIF().warn && !this.done) {
      this.done = true; this.x = this.tx; this.y = this.ty; this.hidden = false; this.alpha = 1; this.lift = 90;
      this.anim = 'p2_attack_mergulho'; this.animT = 0.35;
    }
    if (this.done) {
      this.lift = Math.max(this.baseLift, this.lift - 900 * dt);
      if (this.lift <= this.baseLift + 0.1 && !this.done2) {
        this.done2 = true; this.ghost = false; this.hurtable = true;
        const P = G.player;
        if (P && !P.dead && dist(this.x, this.y, P.x, P.y) < 52) P.receive(34, P.x - this.x, P.y - this.y, this);
        G.world.addFx('explosao_fogo', this.x, this.y - 12); G.world.addFx('onda_choque_chao', this.x, this.y, { floor: true }); G.world.addFx('rachadura_chao', this.x, this.y, { floor: true });
        G.world.shake(8); Audio2.sfx('slam'); Audio2.sfx('explode');
      }
      if (this.done2 && this.t > 2.3 * DIF().warn) { this.set('chase', this.moveAnim()); this.cool = 0.9; }
    }
  }
  drawFloor(cx, cy) {
    if (this.state === 'dive' && !this.done2) {
      const k = clamp(this.t / (1.35 * DIF().warn), 0, 1);
      pixEllipse(this.tx - cx, this.ty - cy, 52, 31, FIRE.c1, true, 0.15 + 0.2 * k);
      pixEllipse(this.tx - cx, this.ty - cy, 52 * k, 31 * k, FIRE.c2, false, 0.9);
      pixEllipse(this.tx - cx, this.ty - cy, 52, 31, FIRE.c3, false, 0.9);
    }
  }
}

/* ===================================================================== III. Devorador de Ecos */
const VOIDC = { c1: '#3a1a5a', c2: '#b45ce8', c3: '#e8c0ff' };
class EchoDevourer extends BossBase {
  constructor(d) { super(d); this.light = [46, '#c08cff']; }
  moveAnim() { return 'p' + this.phase + '_espreitar'; }
  onPhase() { G.world.darkBoost = 0.86; G.toast(__L("O Devorador engoliu a luz. Siga o brilho dos olhos dele."), 3.5); }
  onTransPeak() { super.onTransPeak(); this.ring(220, 1.4, 22, VOIDC); G.world.addFx('aneis_eco', this.x, this.y - 30); }
  think(dt, p, alive) {
    if (this.state === 'chase') {
      if (!alive) { this.anim = this.idleAnim(); this.alpha = 1; return; }
      const d = dist(this.x, this.y, p.x, p.y);
      this.faceP(p);
      const sp = this.phase === 1 ? 50 : 70;
      this.anim = this.moveAnim();
      if (d > 50) G.world.move(this, (p.x - this.x) / d * sp * dt, (p.y - this.y) / d * sp * dt, this.mask);
      this.alpha = this.phase === 1 && d > 110 ? Math.max(0.35, this.alpha - dt) : Math.min(1, this.alpha + dt * 2);
      if (this.cool <= 0) this.choose(d);
    } else if (this.state === 'atk') this.attackUpdate(dt, p);
    else if (this.state === 'vanish') this.vanishUpdate(dt, p);
  }
  choose(d) {
    const p = G.player; this.faceP(p);
    const r = Math.random(); let a;
    if (this.phase === 1) {
      if (d < 64) a = r < 0.65 ? 'garra' : 'rugido';
      else if (d < 150) a = r < 0.6 ? 'bote' : (r < 0.85 ? 'rugido' : 'garra');
      else a = 'bote';
    } else {
      if (d < 70) a = r < 0.6 ? 'devorar' : (r < 0.8 ? 'ecos' : 'sumir');
      else a = r < 0.4 ? 'sumir' : (r < 0.75 ? 'ecos' : 'devorar');
    }
    this.atk = a; this.alpha = 1;
    if (a === 'sumir') { this.set('vanish', 'p2_espreitar'); return; }
    const anim = { garra: 'p1_attack_garra', bote: 'p1_attack_bote', rugido: 'p1_rugido_eco', devorar: 'p2_attack_devorar', ecos: 'p2_idle' }[a];
    this.set('atk', anim);
    Audio2.sfx(a === 'rugido' ? 'roar' : 'swing_heavy');
  }
  attackUpdate(dt, p) {
    const f = this.frac(), a = this.atk;
    const end = (c) => { this.set('chase', this.moveAnim()); this.cool = c !== undefined ? c : (this.phase === 1 ? rand(0.7, 1.2) : rand(0.35, 0.8)); };
    if (a === 'garra') {
      if (p && f < 0.3) this.faceP(p);
      if (f > 0.35 && !this.done) { this.done = true; this.sector(62, 2.3, 20); G.world.addFx('golpe_arco_eclipse', this.x + Math.cos(this.aim) * 20, this.y - 18, { rot: this.aim + Math.PI / 2 }); Audio2.sfx('swing'); }
      if (f > 0.62 && !this.done2) { this.done2 = true; this.sector(62, 2.3, 20); G.world.addFx('golpe_arco_eclipse', this.x + Math.cos(this.aim) * 20, this.y - 18, { rot: this.aim + Math.PI / 2, flip: true }); Audio2.sfx('swing'); }
      if (f >= 1) end();
    } else if (a === 'bote') {
      if (f < 0.3 && p) this.faceP(p);
      if (f > 0.3 && f < 0.72) {
        G.world.move(this, Math.cos(this.aim) * 290 * dt, Math.sin(this.aim) * 290 * dt, this.mask);
        if (Math.floor(this.t * 24) % 2 === 0) G.world.addFx('rastro_dash', this.x, this.y - 20, { rot: this.aim, life: 0.25 });
        const P = G.player;
        if (!this.done && P && !P.dead && dist(this.x, this.y, P.x, P.y) < this.r + P.r + 8) { this.done = true; P.receive(26, Math.cos(this.aim) * 2, Math.sin(this.aim) * 2, this); G.world.shake(4); }
      }
      if (f >= 1) end();
    } else if (a === 'rugido') {
      if (f > 0.5 && !this.done) {
        this.done = true; this.ring(210, 1.5, 22, VOIDC); G.world.addFx('aneis_eco', this.x, this.y - 30); G.world.shake(5);
        for (let i = 0; i < 10; i++) enemyShot(this.x, this.y, i / 10 * Math.PI * 2 + this.t, 95, 14, 'projetil_espectral');
      }
      if (f >= 1) end();
    } else if (a === 'devorar') {
      if (f < 0.2 && p) this.faceP(p);
      if (f > 0.2 && f < 0.5) G.world.move(this, Math.cos(this.aim) * 210 * dt, Math.sin(this.aim) * 210 * dt, this.mask);
      if (f > 0.55 && !this.done) {
        this.done = true;
        G.world.addFx('golpe_pesado', this.x + Math.cos(this.aim) * 22, this.y - 22, { rot: this.aim + Math.PI / 2 });
        if (this.sector(60, 2.4, 30)) {
          this.hp = Math.min(this.maxHp * 0.5, this.hp + this.maxHp * 0.03); G.player.energy = Math.max(0, G.player.energy - 20);
          G.world.text(this.x, this.y - 60, '+' + Math.round(this.maxHp * 0.03), 'cura'); G.toast(__L("O Devorador mastigou um eco seu."), 1.6);
        }
        Audio2.sfx('slam');
      }
      if (f >= 1) end();
    } else if (a === 'ecos') {
      this.anim = 'p2_idle';
      if (!this.done && p) {
        this.done = true; G.world.addFx('aneis_eco', this.x, this.y - 30); Audio2.sfx('eclipse');
        for (let i = 0; i < 5; i++) {
          const ang = rand(0, Math.PI * 2), x = p.x + Math.cos(ang) * 130, y = p.y + Math.sin(ang) * 90;
          const sh = () => { const P = G.player; if (!P || G.world !== this.w0) return; enemyShot(x, y, Math.atan2(P.y - y, P.x - x), 120, 16, 'projetil_espectral', { life: 2.4 }); };
          this.w0 = G.world;
          G.world.addFx('dissolver_vazio', x, y - 10);
          setTimeout(sh, 380 + i * 160);
        }
      }
      if (this.t > 1.2) end(0.6);
    }
  }
  vanishUpdate(dt, p) {
    if (!this.done) {
      this.alpha = Math.max(0, this.alpha - dt * 2.4); this.hurtable = this.alpha > 0.3;
      if (this.alpha <= 0) {
        this.done = true; this.hidden = true; this.ghost = true;
        if (p) {
          const bx = p.x - DIR_VEC[p.dir][0] * 46, by = p.y - DIR_VEC[p.dir][1] * 36;
          if (!G.world.hits(bx, by, this.r, this.mask)) { this.x = bx; this.y = by; } else { this.x = p.x + rand(-40, 40); this.y = p.y + 40; }
        }
        this.t2 = 0;
      }
    } else {
      this.t2 += dt;
      if (this.t2 > 0.45 * DIF().warn) { this.hidden = false; this.ghost = false; this.alpha = Math.min(1, this.alpha + dt * 4); }
      if (this.t2 > 0.75 * DIF().warn) { this.hurtable = true; this.atk = 'devorar'; this.set('atk', 'p2_attack_devorar'); if (p) this.faceP(p); Audio2.sfx('roar'); }
    }
  }
}

/* ===================================================================== IV. Bibliotecario */
const INK = { c1: '#120a24', c2: '#6fc0ff', c3: '#d8f0ff' };
class Librarian extends BossBase {
  constructor(d) { super(d); this.baseLift = 3; this.lift = 3; this.light = [60, '#9fd8ff']; }
  moveAnim() { return this.phase === 1 ? 'p1_deslizar' : 'p2_idle'; }
  onPhase() { G.toast(__L("O Bibliotecário abriu o livro proibido."), 3); }
  onTransPeak() { super.onTransPeak(); this.summon('tomo_animado', 3, 60); G.world.addFx('tempestade_paginas', this.x, this.y - 30); }
  think(dt, p, alive) {
    if (this.state === 'chase') {
      this.lift = this.baseLift + 2 * Math.sin(this.t * 2);
      if (!alive) { this.anim = this.idleAnim(); return; }
      const d = dist(this.x, this.y, p.x, p.y);
      this.faceP(p); this.anim = this.moveAnim();
      const want = 96, sp = this.phase === 1 ? 46 : 56;
      if (d > want + 16) G.world.move(this, (p.x - this.x) / d * sp * dt, (p.y - this.y) / d * sp * dt, this.mask);
      else if (d < want - 24) G.world.move(this, -(p.x - this.x) / d * sp * dt, -(p.y - this.y) / d * sp * dt, this.mask);
      else G.world.move(this, -(p.y - this.y) / d * sp * 0.6 * dt, (p.x - this.x) / d * sp * 0.6 * dt, this.mask);
      if (this.cool <= 0) this.choose(d);
    } else if (this.state === 'atk') this.attackUpdate(dt, p);
    else if (this.state === 'tp') this.tpUpdate(dt, p);
  }
  choose(d) {
    const p = G.player; this.faceP(p);
    const r = Math.random(); let a;
    if (d < 52 && r < 0.7) a = 'tp';
    else if (this.phase === 1) a = r < 0.5 ? 'pena' : (r < 0.82 ? 'tempestade' : 'tp');
    else a = r < 0.42 ? 'multiplo' : (r < 0.72 ? 'apagar' : (r < 0.88 ? 'tempestade' : 'tp'));
    this.atk = a;
    if (a === 'tp') { this.set('tp'); return; }
    const anim = { pena: 'p1_attack_pena', tempestade: this.phase === 1 ? 'p1_attack_tempestade' : 'p2_attack_multiplo', multiplo: 'p2_attack_multiplo', apagar: 'p2_attack_apagar' }[a];
    this.set('atk', anim); this.spin = 0; this.spinT = 0;
    Audio2.sfx('cast');
  }
  attackUpdate(dt, p) {
    const f = this.frac(), a = this.atk;
    const end = (c) => { this.set('chase', this.moveAnim()); this.cool = c !== undefined ? c : (this.phase === 1 ? rand(0.8, 1.3) : rand(0.5, 0.9)); };
    if (a === 'pena') {
      if (p && f < 0.45) this.faceP(p);
      if (f > 0.5 && !this.done) { this.done = true; for (const o of [-0.28, 0, 0.28]) enemyShot(this.x, this.y, this.aim + o, 150, 16, 'pagina_cortante'); Audio2.sfx('arrow'); }
      if (f > 0.75 && !this.done2) { this.done2 = true; for (const o of [-0.14, 0.14]) enemyShot(this.x, this.y, this.aim + o, 165, 16, 'pagina_cortante'); Audio2.sfx('arrow'); }
      if (f >= 1) end();
    } else if (a === 'tempestade') {
      if (f > 0.35 && !this.done) { this.done = true; G.world.addFx('tempestade_paginas', this.x, this.y - 24); Audio2.sfx('eclipse'); }
      if (this.done) {
        this.spinT += dt;
        while (this.spinT > 0.09 && this.spin < 20) {
          this.spinT -= 0.09; this.spin++;
          const ang = this.spin * 0.62 + this.t;
          enemyShot(this.x, this.y, ang, 92, 14, 'pagina_cortante', { life: 2.6 });
          if (this.phase === 2) enemyShot(this.x, this.y, ang + Math.PI, 92, 14, 'projetil_tinta', { life: 2.6 });
        }
      }
      if (f >= 1 && this.spin >= 20) end();
    } else if (a === 'multiplo') {
      if (p && f < 0.4) this.faceP(p);
      if (f > 0.45 && !this.done) { this.done = true; for (let i = -3; i <= 3; i++) enemyShot(this.x, this.y, this.aim + i * 0.17, 140, 17, 'projetil_tinta'); Audio2.sfx('cast'); }
      if (f > 0.75 && !this.done2) { this.done2 = true; for (let i = -2; i <= 3; i++) enemyShot(this.x, this.y, this.aim + (i - 0.5) * 0.17, 150, 17, 'projetil_tinta'); Audio2.sfx('cast'); }
      if (f >= 1) end();
    } else if (a === 'apagar') {
      if (f > 0.3 && !this.done && p) {
        this.done = true;
        const x = p.x, y = p.y;
        this.aoe(x, y, 58, 1.15, 24, 'explosao_arcana', Object.assign({ shake: 5, sfx: 'eclipse', erase: true }, INK));
      }
      if (f >= 1) end(0.8);
    }
  }
  tpUpdate(dt, p) {
    if (!this.done) {
      this.alpha = Math.max(0, this.alpha - dt * 3); this.hurtable = this.alpha > 0.4;
      if (this.alpha <= 0) {
        this.done = true; this.hidden = true; G.world.addFx('tempestade_paginas', this.x, this.y - 24);
        for (let i = 0; i < 12; i++) {
          const a = rand(0, Math.PI * 2), r = rand(50, 110), x = this.hx + Math.cos(a) * r, y = this.hy + Math.sin(a) * r * 0.6;
          if (!G.world.hits(x, y, this.r, this.mask) && (!p || dist(x, y, p.x, p.y) > 80)) { this.x = x; this.y = y; break; }
        }
        Audio2.sfx('dash');
      }
    } else {
      this.hidden = false; this.alpha = Math.min(1, this.alpha + dt * 3);
      if (this.alpha >= 1) { this.hurtable = true; this.set('chase', this.moveAnim()); this.cool = 0.25; }
    }
  }
}

/* ===================================================================== V. A Origem */
const ORIG = { c1: '#3a2a10', c2: '#ffe69a', c3: '#ffffff' };
class OriginBoss extends BossBase {
  constructor(d) { super(d); this.light = [110, '#ffe69a']; this.ghost = false; this.mask = SOLID_WALL; this.drift = 0; }
  transAnim() { return this.phase === 1 ? 'transicao_1_2' : 'transicao_2_3'; }
  onPhase(n) {
    if (n === 2) G.toast(__L("A Origem se lembra de ter sido cinco."), 3);
    if (n === 3) { G.world.darkBoost = 0.55; G.toast(__L("O Eclipse começa dentro dela."), 3); }
  }
  onTransPeak() {
    super.onTransPeak();
    this.ring(260, 1.6, 22, ORIG);
    this.summon('cria_do_vazio', this.phase === 1 ? 2 : 3, 70);
  }
  think(dt, p, alive) {
    this.drift += dt;
    if (this.state === 'chase') {
      this.anim = this.idleAnim();
      const tx = this.hx + Math.cos(this.drift * 0.35) * 46, ty = this.hy + Math.sin(this.drift * 0.5) * 18;
      G.world.move(this, (tx - this.x) * dt * 1.2, (ty - this.y) * dt * 1.2, this.mask);
      if (!alive) return;
      this.faceP(p);
      if (this.cool <= 0) this.choose(dist(this.x, this.y, p.x, p.y));
    } else if (this.state === 'atk') this.attackUpdate(dt, p);
  }
  choose() {
    const p = G.player; this.faceP(p);
    const r = Math.random(); let a;
    if (this.phase === 1) a = r < 0.5 ? 'feixe' : 'fragmentos';
    else if (this.phase === 2) a = r < 0.38 ? 'laminas' : (r < 0.72 ? 'feixe2' : 'fragmentos');
    else a = r < 0.34 ? 'eclipse' : (r < 0.56 ? 'giro' : (r < 0.8 ? 'laminas' : 'fragmentos'));
    this.atk = a;
    const P = 'p' + this.phase + '_';
    const anim = { feixe: 'p1_attack_feixe', fragmentos: this.phase === 1 ? 'p1_attack_fragmentos' : P + 'idle', laminas: this.phase === 2 ? 'p2_attack_laminas' : 'p3_idle',
      feixe2: 'p2_attack_feixe', eclipse: 'p3_attack_eclipse', giro: 'p3_idle' }[a];
    this.set('atk', anim); this.k2 = 0;
    Audio2.sfx('cast');
  }
  beam(ang, warn, act, rot, dmg, w) {
    const D = DIF();
    G.world.ents.push(new Hazard({ kind: 'beam', x: this.x, y: this.y, ang, len: 340, w: w || 14, warn: warn * D.warn, act, rot: (rot || 0) * (0.7 + 0.3 * D.pace), dmg: dmg || 26, boss: true }));
  }
  attackUpdate(dt, p) {
    const f = this.frac(), a = this.atk;
    const end = (c) => { this.set('chase', this.idleAnim()); this.cool = c !== undefined ? c : [0, rand(1.0, 1.5), rand(0.7, 1.1), rand(0.5, 0.9)][this.phase]; };
    const P = G.player;
    if (a === 'feixe') {
      if (f > 0.3 && !this.done && P) { this.done = true; this.beam(Math.atan2(P.y - this.y, P.x - this.x), 0.75, 0.55); Audio2.sfx('eclipse'); }
      if (f >= 1) end();
    } else if (a === 'fragmentos') {
      const t1 = this.phase === 1 ? 0.5 : 0.2, t2 = this.phase === 1 ? 0.82 : 0.55;
      const dur = this.phase === 1 ? 1 : 1.1;
      const ff = this.phase === 1 ? f : this.t / dur;
      if (ff > t1 && !this.done) { this.done = true; for (let i = 0; i < 15; i++) enemyShot(this.x, this.y, i / 15 * Math.PI * 2, 105, 15, ORIGIN_SHOTS[i % 5]); Audio2.sfx('explode'); }
      if (ff > t2 && !this.done2) { this.done2 = true; for (let i = 0; i < 15; i++) enemyShot(this.x, this.y, (i + 0.5) / 15 * Math.PI * 2, 115, 15, ORIGIN_SHOTS[(i + 2) % 5]); Audio2.sfx('explode'); }
      if (ff >= 1) end();
    } else if (a === 'laminas') {
      const dur = this.phase === 2 ? animDur(this.sheet()) : 1.2, ff = this.t / dur;
      for (const [k, at] of [[0, 0.25], [1, 0.48], [2, 0.7]]) {
        if (ff > at && this.k2 === k && P) { this.k2++; const ang = Math.atan2(P.y - this.y, P.x - this.x); for (const o of [-0.16, 0, 0.16]) enemyShot(this.x, this.y, ang + o, 195, 17, 'projetil_vazio'); Audio2.sfx('dash'); }
      }
      if (ff >= 1) end();
    } else if (a === 'feixe2') {
      if (f > 0.3 && !this.done && P) {
        this.done = true; const ang = Math.atan2(P.y - this.y, P.x - this.x);
        this.beam(ang - 0.75, 0.8, 1.5, 0.55); this.beam(ang + 0.75, 0.8, 1.5, -0.55); Audio2.sfx('eclipse');
      }
      if (f >= 1) end(1.2);
    } else if (a === 'giro') {
      if (!this.done && P) { this.done = true; const ang = Math.atan2(P.y - this.y, P.x - this.x) + Math.PI * 0.6; this.beam(ang, 0.9, 2.6, 1.15, 28, 16); Audio2.sfx('eclipse'); }
      if (this.t > 3.2) end(0.6);
    } else if (a === 'eclipse') {
      if (f > 0.15 && !this.done) { this.done = true; G.world.darkBoost = 0.8; Audio2.sfx('roar'); G.world.shake(4); }
      if (f > 0.55 && !this.done2) {
        this.done2 = true; G.world.addFx('ruptura_eclipse', this.x, this.y - 60);
        for (let i = 0; i < 3; i++) setTimeout(() => { if (this.dead || G.world.key !== 'origem') return; G.world.ents.push(new Hazard(Object.assign({ kind: 'ring', x: this.x, y: this.y, r0: 16, r1: 300, dur: 1.7 * (0.6 + 0.4 * DIF().warn), dmg: 28, boss: true }, VOIDC))); Audio2.sfx('eclipse'); }, i * 620 * DIF().warn);
      }
      if (f >= 1) { G.world.darkBoost = 0.55; end(1.6); }
    }
  }
}

const BOSS_CLASSES = { guardiao_sem_nome: Guardian, rainha_das_cinzas: AshQueen, devorador_de_ecos: EchoDevourer, bibliotecario: Librarian, a_origem: OriginBoss };

/* =====================================================================
   Sensacao de combate: faiscas por tipo de dano, achatamento no golpe,
   explosao de morte, contra-ataque depois de aparar, imagens residuais
   na esquiva/dash e vinheta de vida baixa. Leve: particulas simples em
   pixels, limitadas e desligadas parcialmente em "efeitos reduzidos".
   ===================================================================== */
const JUICE_COR = {
  corte: ['#ffffff', '#e8e2d4', '#bfe4ff'],
  impacto: ['#f2c27a', '#b98048', '#6e4a2a'],
  perfuracao: ['#fff3b0', '#e6c84a', '#ffffff'],
  arcano: ['#e2b8ff', '#a46cf0', '#ffffff'],
  fogo: ['#ffe08a', '#ff8a2a', '#e0401c'],
  vazio: ['#b58cff', '#4a2a7a', '#1a1024'],
};
const Juice = {
  max: 260,
  parts(w) { return w.parts || (w.parts = []); },
  add(w, p) {
    const P = this.parts(w);
    if (P.length >= this.max) P.shift();
    P.push(p);
  },
  /* faiscas direcionais no ponto de impacto */
  hit(e, nx, ny, tipo, crit, forte) {
    const w = G.world;
    if (!w) return;
    const red = Settings.v.reduz;
    const cores = JUICE_COR[tipo] || JUICE_COR.corte;
    const n = (crit || forte ? 12 : 7) * (red ? 0.5 : 1);
    const hx = e.x - nx * e.r * 0.6, hy = e.y - (e.big ? 22 : 12) - ny * 4;
    const base = Math.atan2(ny || 0.0001, nx || 0.0001);
    for (let i = 0; i < n; i++) {
      const a = base + rand(-0.9, 0.9), sp = rand(60, crit ? 190 : 140);
      const p = { x: hx, y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75 - rand(10, 40), t: 0, life: rand(0.18, 0.38), c: choice(cores), s: rand(1, 2.2) | 0 || 1, g: 260 };
      if (tipo === 'corte' || tipo === 'perfuracao') p.risca = true;
      if (tipo === 'fogo') { p.g = -60; p.life *= 1.6; p.vy -= 30; }
      if (tipo === 'arcano') { p.g = 0; p.brilho = true; p.life *= 1.3; }
      if (tipo === 'impacto') { p.s = 2; p.g = 380; }
      this.add(w, p);
    }
    if (tipo === 'corte' && !red) this.add(w, { x: hx, y: hy, t: 0, life: 0.14, corte: true, a: base + Math.PI / 2 + rand(-0.4, 0.4), L: e.big ? 26 : 16 });
    if (tipo === 'impacto' || crit || forte) this.add(w, { x: hx, y: hy, t: 0, life: crit ? 0.26 : 0.2, anel: true, R: crit ? 22 : 15, c: crit ? '#fff4c8' : cores[0] });
    e.squash = 1;
  },
  /* explosao de morte: pedacos na cor do reino + alma subindo */
  morte(e) {
    const w = G.world;
    if (!w) return;
    const n = Settings.v.reduz ? 8 : (e.big ? 22 : 14);
    const cores = e.def && e.def.mini ? ['#ffe69a', '#ffffff', '#c9a24a'] : ['#2a1f33', '#5a4a6a', '#d8cfe0'];
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(30, 120);
      this.add(w, { x: e.x, y: e.y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 50, t: 0, life: rand(0.4, 0.8), c: choice(cores), s: 2, g: 240 });
    }
    for (let i = 0; i < (Settings.v.reduz ? 2 : 5); i++) {
      this.add(w, { x: e.x + rand(-6, 6), y: e.y - 12, vx: rand(-8, 8), vy: rand(-46, -26), t: 0, life: rand(0.8, 1.3), c: '#bfe9ff', s: 1, g: -10, brilho: true, delay: i * 0.08 });
    }
  },
  /* imagem residual do heroi */
  fantasma(key, fr, dir, x, y, cor) {
    if (Settings.v.reduz) return;
    const w = G.world;
    if (!w) return;
    const G2 = w.ghosts || (w.ghosts = []);
    if (G2.length > 10) G2.shift();
    G2.push({ key, fr, dir, x, y, t: 0, life: 0.22, cor });
  },
  update(w, dt) {
    const P = w.parts;
    if (P && P.length) {
      for (const p of P) {
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.t += dt;
        if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.vx *= Math.pow(0.08, dt); }
      }
      w.parts = P.filter((p) => p.t < p.life);
    }
    if (w.ghosts && w.ghosts.length) {
      for (const g of w.ghosts) g.t += dt;
      w.ghosts = w.ghosts.filter((g) => g.t < g.life);
    }
  },
  drawGhosts(w, cx, cy) {
    if (!w.ghosts) return;
    for (const g of w.ghosts) {
      const a = 0.45 * (1 - g.t / g.life);
      drawFrame(g.key, g.fr, g.dir, g.x - cx, g.y - cy, { tint: g.cor || '#8f6ad8', alpha: a });
    }
  },
  draw(w, cx, cy) {
    const P = w.parts;
    if (!P || !P.length) return;
    for (const p of P) {
      if (p.delay > 0) continue;
      const k = 1 - p.t / p.life, x = Math.round(p.x - cx), y = Math.round(p.y - cy);
      if (p.corte) {
        ctx.globalAlpha = k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        const L = p.L * (0.6 + 0.4 * (1 - k));
        ctx.beginPath(); ctx.moveTo(x - Math.cos(p.a) * L, y - Math.sin(p.a) * L); ctx.lineTo(x + Math.cos(p.a) * L, y + Math.sin(p.a) * L); ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = '#bfe4ff'; ctx.stroke();
        continue;
      }
      if (p.anel) {
        ctx.globalAlpha = k * 0.9;
        pixEllipse(x, y, p.R * (1 - k * 0.7), p.R * 0.6 * (1 - k * 0.7), p.c, false, k * 0.9);
        continue;
      }
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.fillStyle = p.c;
      if (p.risca) {
        const L = Math.max(2, Math.hypot(p.vx, p.vy) * 0.03);
        const a = Math.atan2(p.vy, p.vx);
        ctx.fillRect(x, y, 1, 1);
        for (let i = 1; i < L; i++) ctx.fillRect(Math.round(x - Math.cos(a) * i), Math.round(y - Math.sin(a) * i), 1, 1);
      } else {
        ctx.fillRect(x, y, p.s, p.s);
        if (p.brilho && k > 0.5) { ctx.globalAlpha = (k - 0.5); ctx.fillRect(x - 1, y, p.s + 2, p.s); ctx.fillRect(x, y - 1, p.s, p.s + 2); }
      }
    }
    ctx.globalAlpha = 1;
  },
  /* vinheta vermelha pulsando com pouca vida */
  vinheta(w) {
    const p = G.player;
    if (!p || p.dead || G.state !== 'play') return;
    const s = G.stats(), f = p.hp / s.maxHp;
    if (f > 0.3) return;
    if (!this._vg || this._vgW !== VW || this._vgH !== VH) {
      const c = document.createElement('canvas'); c.width = VW; c.height = VH;
      const g = c.getContext('2d'), gr = g.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.32, VW / 2, VH / 2, Math.max(VW, VH) * 0.62);
      gr.addColorStop(0, 'rgba(120,0,10,0)'); gr.addColorStop(1, 'rgba(150,6,20,0.85)');
      g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
      this._vg = c; this._vgW = VW; this._vgH = VH;
    }
    const pulso = Settings.v.reduz ? 0.6 : 0.55 + 0.25 * Math.sin(performance.now() / (f < 0.15 ? 160 : 280));
    ctx.globalAlpha = (1 - f / 0.3) * pulso;
    ctx.drawImage(this._vg, 0, 0);
    ctx.globalAlpha = 1;
  },
};

/* =====================================================================
   Combate avancado (reaproveita os golpes e armas que ja existem):
   - CONTRA-ATAQUE: depois de aparar (bloquear no instante do golpe), ataque
     dentro de 1 s para um golpe certeiro que avanca ate o inimigo.
   - GOLPE AEREO: ataque durante o dash = salto e queda com onda de choque.
   - ESQUIVA PERFEITA: escapar de um golpe rolando ou com dash deixa o tempo
     lento por um instante e o proximo golpe e critico.
   ===================================================================== */
const Combate = {
  aparou(p, src) {
    p.riposteT = 1.0;
    p.riposteAlvo = src && src.hurtable && !src.dead ? src : null;
    if (src && src.hurtable && !src.dead && src.state !== 'stun') {
      src.kbx = (src.x - p.x) * 2; src.kby = (src.y - p.y) * 2;
      if (src.set && !src.big) src.set('hurt', 'hurt');
    }
    G.world.text(p.x, p.y - 44, __L("APARADO!"), '#ffe69a', { life: 0.9, vy: -18 });
  },
  esquivou(p, src) {
    if (!(p.state === 'roll' || p.state === 'dash') || p.perfeita || !src || !(src instanceof Enemy || src.owner === 'enemy' || src.k)) return;
    p.perfeita = true;
    p.critProx = 1;
    G.slowmo = Math.max(G.slowmo || 0, Settings.v.reduz ? 0.25 : 0.6);
    G.world.text(p.x, p.y - 40, __L("ESQUIVA PERFEITA"), '#9fe8ff', { life: 1, vy: -16 });
    Audio2.sfx('parry');
    Juice.anelSimples && Juice.anelSimples(p.x, p.y - 10, '#9fe8ff');
  },
  /* chamada a cada quadro antes da maquina de estados; true = consumiu o quadro */
  entrada(p, dt) {
    if (p.riposteT > 0) p.riposteT -= dt;
    if (p.state !== 'roll' && p.state !== 'dash') p.perfeita = false;
    const w = p.weapon;
    // contra-ataque
    if (p.riposteT > 0 && p.buf === 'attack' && ['block', 'idle', 'move'].includes(p.state) && p.stam > 0) {
      p.buf = null; this.iniciaRiposte(p, w); return true;
    }
    // golpe aereo a partir do dash
    if (p.state === 'dash' && p.buf === 'attack' && p.t > 0.08 && p.stam > 0 && !w.ranged) {
      p.buf = null; this.iniciaSalto(p, w); return true;
    }
    return false;
  },
  iniciaRiposte(p, w) {
    const alvo = p.riposteAlvo && !p.riposteAlvo.dead ? p.riposteAlvo : null;
    p.riposteT = 0;
    if (alvo) { p.aim = Math.atan2(alvo.y - p.y, alvo.x - p.x); p.dir = dirOf(alvo.x - p.x, alvo.y - p.y, p.dir); } else p.aimAt(80);
    p.combo = w.combo.length - 1;
    p.setState('riposte', w.combo[p.combo]);
    p.useStam(w.stam * 0.5);
    p.riposteAlvoAtual = alvo;
    Audio2.sfx('swing_heavy');
    G.world.addFx('rastro_dash', p.x, p.y - 10, { rot: p.aim, life: 0.25 });
  },
  iniciaSalto(p, w) {
    p.aimAt(90);
    p.saltoVx = p.rx; p.saltoVy = p.ry;
    p.combo = 0;
    p.setState('salto', w.combo[0]);
    p.useStam(w.stam);
    Audio2.sfx('swing');
    G.world.addFx('poeira_esquiva', p.x, p.y - 4);
  },
  estado(p, dt) {
    const w = p.weapon;
    if (p.state === 'riposte') {
      const D = 0.34, f = p.t / D;
      p.animT = f * animDur(p.sheet()) * 0.95;
      const a = p.riposteAlvoAtual;
      if (f < 0.45) {
        const sp = a ? Math.min(260, Math.max(0, dist(p.x, p.y, a.x, a.y) - a.r - 8) / 0.15) : 140;
        G.world.move(p, Math.cos(p.aim) * sp * dt, Math.sin(p.aim) * sp * dt);
      }
      if (f >= 0.4 && !p.applied) {
        p.applied = true; p.slashFx(w.fx || 'corte_espada', true);
        if (w.ranged) {
          const [d] = p.dmgRoll(w.dmg * 2.2); p.shoot(Math.round(d * 1.3), w.speed * 1.2, true, 1);
        } else {
          p.forcaCrit = 1;
          const hit = p.meleeHits((w.range || 30) + 8, Math.max(w.arc || 2, 2.4), w.dmg * 1.8, 200, 'impacto_pesado');
          p.forcaCrit = 0;
          if (hit) { G.world.text(p.x, p.y - 58, __L("CONTRA-ATAQUE"), '#ffb050', { life: 1, vy: -16 }); G.world.shake(3); G.hitstop(0.1); }
        }
      }
      if (f >= 1) p.setState('idle');
      return;
    }
    // salto
    const D = 0.52, f = p.t / D;
    p.alt = Math.sin(Math.min(1, f / 0.78) * Math.PI) * 15;
    p.animT = Math.min(0.95, f) * animDur(p.sheet());
    if (f < 0.78) G.world.move(p, p.saltoVx * 120 * dt, p.saltoVy * 120 * dt);
    if (f >= 0.78 && !p.applied) {
      p.applied = true; p.alt = 0;
      G.world.addFx('onda_choque_chao', p.x, p.y, { floor: true });
      G.world.addFx('poeira_esquiva', p.x, p.y - 4);
      G.world.shake(3.5); Audio2.sfx('slam');
      const a0 = p.aim;
      const hit = p.meleeHits(34, 7, w.dmg * 1.7, 170, 'impacto_pesado', true);
      p.aim = a0;
      if (hit) G.world.text(p.x, p.y - 44, __L("GOLPE AÉREO"), '#ffd27a', { life: 0.9, vy: -16 });
    }
    if (f >= 1) { p.alt = 0; p.setState('idle'); }
  },
  desenhaAura(p, x, y) {
    const k = Math.max(0, p.riposteT);
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(G.world.time * 24);
    pixEllipse(x, y - 12, 11 + (1 - k) * 4, 14 + (1 - k) * 4, '#ffd27a', false, 1);
    ctx.globalAlpha = 1;
  },
};

/* =====================================================================
   Historia: dialogos, escolhas, missoes e finais do Capitulo I.
   ===================================================================== */
const say = (who, text) => UI.talk(who, text);
const choose = (who, text, opts) => UI.choose(who, text, opts);

async function talkTo(npc) {
  if (G.cutscene) return;
  G.cutscene = true;
  try {
    if (SIDE_NPCS[npc.id]) await Side.talk(npc);
    else if (!(await Side.deliver(npc.id, npc.nome))) await (SCRIPTS[npc.id] || (async () => say(npc.nome, '...')))(npc);
  }
  catch (e) { console.error(e); }
  finally { G.cutscene = false; G.autosave(); }
}

function npcIndicator(id) {
  const rs = Side.indicator(id);
  if (rs) return rs;
  if (SIDE_NPCS[id]) return null;
  const r2 = npcIndicator2(id);
  if (r2 !== undefined) return r2;
  const q = G.quest('raizes');
  if (id === 'maelis') { if (q <= 1 || G.has('semente_raiz')) return 'principal'; return null; }
  if (id === 'tobin') {
    const m = G.quest('medalhao');
    if (m < 0) return 'secundaria';
    if (G.has('medalhao') && m < 2) return 'entregar';
    return null;
  }
  if (id === 'aldeao' && !G.flags.falou_aldeao) return 'dialogo';
  return null;
}

const SCRIPTS = {
  async maelis() {
    const W = __L("Anciã Maelis");
    const q = G.quest('raizes');
    if (q <= 1) {
      await say(W, __L("Então a floresta deixou você passar... Poucos saem vivos das Ruínas do Despertar."));
      await say(W, __L("Essa máscara. Esse braço. Não... não pode ser."));
      const asked = new Set();
      for (;;) {
        const opts = [];
        if (!asked.has('marca')) opts.push([__L("Você me conhece?"), 'marca']);
        if (!asked.has('floresta')) opts.push([__L("O que está acontecendo com a floresta?"), 'floresta']);
        if (!asked.has('mascara')) opts.push([__L("Quem colocou esta máscara em mim?"), 'mascara']);
        opts.push([__L("Como posso ajudar?"), 'ajudar']);
        const c = await choose(W, __L("Pergunte, andarilho. Mas pergunte rápido — a noite em Veyra não é mais segura."), opts.map((o) => o[0]));
        const id = opts[c][1];
        asked.add(id);
        if (id === 'marca') {
          await say(W, __L("Conheço a marca. A mesma que ardeu no céu na noite do Primeiro Eclipse."));
          await say(W, __L("Mas você ainda não sabe quem é. Talvez seja melhor assim — por enquanto."));
          G.flags.maelis_marca = true;
        } else if (id === 'floresta') {
          await say(W, __L("O Vazio. Ele entrou pelas raízes do Templo Natural e está apodrecendo Veyra por dentro."));
          await say(W, __L("As criaturas esqueceram quem eram. Os brotos mordem, os cervos atacam os próprios filhotes."));
        } else if (id === 'mascara') {
          await say(W, __L("Ninguém coloca uma máscara de osso em alguém por acaso. Ela esconde... ou protege."));
          await say(W, __L("Se eu fosse você, não a tiraria antes de saber qual das duas coisas ela faz."));
          G.flags.maelis_mascara = true;
        } else break;
      }
      await say(W, __L("No coração do Templo Natural, a oeste, cresce a Semente da Raiz. Se o Vazio a devorar, Veyra morre."));
      await say(W, __L("Traga-a para mim e eu abro o portão do norte. É lá, no Coração das Ruínas, que está o que você procura."));
      await say(W, __L("Mais uma coisa. Sua marca está desperta — eu sinto daqui. Quando o Vazio cercar você, deixe-a queimar."));
      G.flags.ruptura = true;
      G.toast(Settings.touchVisible() ? __L("Nova habilidade: Ruptura do Eclipse (botão ✶)") : __L("Nova habilidade: Ruptura do Eclipse (tecla I)"), 5);
      Audio2.sfx('levelup');
      G.setQuest('raizes', 2);
      return;
    }
    if (G.has('semente_raiz')) {
      await say(W, __L("Você conseguiu... A semente ainda pulsa. Veyra vai sobreviver a mais um ciclo."));
      await say(W, __L("Os mortos não precisam mais disto. Você precisa."));
      G.takeItem('semente_raiz', 1);
      G.giveItem('amuleto_vida', 1, true);
      G.ecos += 150; G.toast(__L("+150 ecos"), 2);
      G.flags.portao_aberto = true;
      await say(W, __L("O portão norte está livre. O Guardião Sem Nome espera lá — ele protege as ruínas desde antes do Eclipse."));
      await say(W, __L("Dizem que ele não tem rosto porque entregou o próprio nome para nunca esquecer o dever."));
      if (G.flags.maelis_marca) await say(W, __L("E dizem também que ele espera alguém com uma marca igual à sua. Cuidado com o que ele vai lembrar por você."));
      G.setQuest('raizes', 4);
      return;
    }
    if (q === 2 || q === 3) { await say(W, __L("O templo fica a oeste, atrás do penhasco. A porta só se abre para quem carrega uma marca.")); return; }
    if (q === 4 || q === 5) { await say(W, __L("O portão norte está aberto. Descanse no Lume antes de ir — o Guardião não tem pressa, mas você tem.")); return; }
    if (G.flags.nome === 'aceitar') { await say(W, __L("Jynwarth... Então é esse o nome. Eu sabia que conhecia esse rosto atrás da máscara.")); return; }
    if (G.flags.capitulo1 && fragCount() < 5 && !G.flags.maelis_rumo) {
      G.flags.maelis_rumo = true;
      await say(W, __L("O Guardião caiu, e o fragmento escolheu você. Mas ele é só um de cinco."));
      await say(W, __L("Kael, o reino da Força, fica a leste — siga a estrada depois do lago. Nyth, o cemitério dos nomes, fica a oeste."));
      await say(W, __L("Ao norte, pelo caminho atrás da vila, está o Planalto do Eclipse. De lá se chega a Ilyra e a Erynd."));
      await say(W, __L("Vá na ordem que quiser. Só não vá despreparado: alguns reinos são bem mais perigosos que Veyra."));
      return;
    }
    if (G.flags.final === 'absorver') await say(W, __L("A luz voltou às ruínas... e ao seu braço. Não me diga o que viu lá dentro. Algumas memórias devem voltar sozinhas."));
    else await say(W, __L("O Guardião finalmente descansa. Poucos teriam devolvido a coroa. Talvez você seja melhor do que a marca que carrega."));
  },

  async tobin() {
    const W = __L("Tobin");
    const m = G.quest('medalhao');
    if (G.has('medalhao') && m < 2) {
      await say(W, __L("Esse brilho... é o medalhão do vovô! Você achou mesmo!"));
      const c = await choose(W, __L("Pode me devolver? É tudo o que sobrou dele."), [__L("Devolver o medalhão"), __L("Ficar com o medalhão")]);
      if (c === 0) {
        G.takeItem('medalhao', 1);
        await say(W, __L("Obrigado. O vovô dizia que esse medalhão viu o Primeiro Eclipse."));
        await say(W, __L("Ele contava de um homem de máscara que caminhou para dentro da luz antes de o céu escurecer. Ninguém acreditava nele."));
        await say(W, __L("Engraçado... a sua máscara é igual à que ele desenhava."));
        await say(W, __L("Toma, leva o arco dele. Você vai precisar mais do que eu."));
        G.giveItem('arco_curto', 1, true); G.ecos += 60;
        G.flags.tobin_devolvido = true;
      } else {
        await say(W, __L("...Entendi. Tudo bem. Acho que ele nunca foi meu de verdade."));
        G.flags.tobin_recusado = true;
        G.toast(__L("O medalhão pode ser equipado como amuleto (+10% de crítico)."), 4);
      }
      G.setQuest('medalhao', 2);
      return;
    }
    if (m < 0) {
      await say(W, __L("Ei, você! Não é daqui, né? Dá pra ver pela máscara."));
      await say(W, __L("Perdi o medalhão do meu avô perto do lago, a sudeste, quando aquelas coisas de raiz apareceram."));
      await say(W, __L("Se encontrar, me traz? Por favor. Tem um baú velho por lá onde eu escondia coisas..."));
      G.setQuest('medalhao', 0);
      return;
    }
    if (G.flags.tobin_devolvido) { await say(W, __L("O vovô ia gostar de saber que alguém de máscara ainda caminha por aí.")); return; }
    if (G.flags.tobin_recusado) { await say(W, '...'); return; }
    await say(W, __L("O lago fica a sudeste, depois das árvores grandes. Cuidado com os cervos."));
  },

  async aldeao() {
    const W = __L("Aldeão Ferren");
    G.flags.falou_aldeao = true;
    await say(W, __L("Dizem que o céu ficou preto por sete dias no Primeiro Eclipse."));
    await say(W, __L("Quando a luz voltou, metade da vila tinha esquecido o nome dos próprios filhos."));
    await say(W, __L("Descanse no Lume se estiver ferido. A chama da Origem cura o corpo... a memória, não."));
  },
};

/* alvos de missao para o mapa */
function questTargetRaizes() {
  const q = G.quest('raizes');
  const T = {
    0: ['ruinas', 16, 1], 1: ['floresta', 44, 10.6], 2: ['floresta', 5.5, 25], 3: ['floresta', 44, 10.6], 4: ['floresta', 28, 1], 5: ['arena', 15, 8.5],
  };
  if (q === 2 && G.world && G.world.key === 'templo') return ['templo', 20, 7];
  return T[q] || null;
}

/* =====================================================================
   Historia completa: abertura, capitulos II-V, chefes, finais e epilogo.
   ===================================================================== */
const Unlock = {
  get() { try { return Math.max(1, parseInt(localStorage.getItem('jynwarth_caps') || '1', 10) || 1); } catch (e) { return 1; } },
  set(n) { try { if (n > this.get()) localStorage.setItem('jynwarth_caps', String(n)); } catch (e) { /* sem armazenamento */ } },
  done() { try { return localStorage.getItem('jynwarth_fim') === '1'; } catch (e) { return false; } },
  setDone() { try { localStorage.setItem('jynwarth_fim', '1'); } catch (e) { /* ignora */ } },
};

const Story = {
  /* ------------------------------------------------------------ abertura do jogo */
  clearUI() { UI.stack = []; UI.endOpen = false; UI.introOpen = false; UI.ov.innerHTML = ''; UI.ov.className = ''; },
  async opening() {
    this.clearUI();
    G.reset(); G.player = null; G.world = null; G.state = 'play';
    G.flags.visitou_mundo = true; G.flags.zona_ruinas = true;
    G.loadMap('mundo');
    const p = G.player, n = SPR['hero/death'].n;
    p.dir = 'down'; p.anim = 'death'; p.forceFrame = n - 1;
    Cine.begin();
    Audio2.music('cine');
    Cine.setScene((t, dt) => Scenes.origem(t, dt));
    await Cine.caption(OPENING[0]);
    Cine.setScene((t, dt) => Scenes.ruptura(t, dt));
    setTimeout(() => { if (Cine.scene && !Cine.skipping) { Cine.flash('#fff', 1.1); Audio2.sfx('explode'); } }, 1150);
    await Cine.wait(0.6);
    setTimeout(() => { if (Cine.active && Cine.scene && !Cine.skipping) Cine.plate('reinos', 'kb1'); }, 1500);
    await Cine.caption(OPENING[1], 6.4);
    Cine.plate(null);
    Cine.setScene((t, dt) => Scenes.eclipse(t, dt));
    Audio2.sfx('eclipse');
    await Cine.caption(OPENING[2], 4.8);
    UI.fade(true); await Cine.wait(0.5);
    Cine.setScene(null);
    Cine.camAt(p.x, p.y - 14 * TILE);
    UI.fade(false);
    Audio2.music('ruinas');
    await Promise.all([Cine.pan(p.x, p.y - 8, 5.0), Cine.caption(OPENING[3], 5.2)]);
    await Cine.wait(0.4);
    Audio2.sfx('eclipse'); Cine.flash('rgba(180,92,232,.55)', 0.8); G.world.addFx('impacto_magico', p.x + 4, p.y - 12);
    await Cine.tween(1.4, (k) => { p.forceFrame = Math.round((1 - k) * (n - 1)); });
    p.forceFrame = undefined; p.setState('idle'); p.dir = 'up';
    await Cine.wait(0.3);
    await csay('', __L("A marca no seu braço arde. Em algum lugar ao norte, algo chama — com uma voz que parece a sua."));
    Cine.end();
    UI.areaBanner(__L("Ruínas do Despertar"), __L("O mundo inteiro está aberto. Siga para o norte."));
    G.autosave();
    if (Settings.touchVisible() && window.innerHeight > window.innerWidth) setTimeout(() => UI.toast(__L("Dica: gire o celular para ver mais do mundo."), 5), 4000);
  },

  /* ------------------------------------------------------------ cenas pintadas (quadros do video de abertura) */
  async templeDoor() {
    const fala = [__L("Porta do Templo"), __L("A Marca do Eclipse arde no seu braço. As runas reconhecem algo em você — e se afastam.")];
    if (Cine.active || G.cutscene) { G.say(fala[0], fala[1]); return; }
    Cine.begin();
    Cine.flash('rgba(243,211,107,.85)', 1.0); Audio2.sfx('eclipse');
    Cine.plate('monolito', 'kb2');
    await Cine.wait(1.3);
    await csay(fala[0], fala[1]);
    Cine.plate(null);
    await Cine.wait(0.5);
    Cine.end();
  },
  async limiar() {
    while (G.transition) await new Promise((r) => setTimeout(r, 120));
    if (Cine.active || !G.world || G.world.key !== 'vazio') return;
    Cine.begin();
    Cine.plate('castelo', 'kb1');
    Audio2.sfx('eclipse');
    await Cine.wait(0.9);
    await Cine.title('V', __L("O Último Caminho"), __L("Depois do Limiar, não há mapas."), 4.4, '#ffe69a');
    await csay('', __L("Uma fortaleza de sombra sob uma única coluna de luz. As luzes em volta não são estrelas: são lembranças que o Vazio ainda não devorou."));
    Cine.plate(null);
    await Cine.wait(0.6);
    Cine.end();
  },

  /* ------------------------------------------------------------ primeira chegada numa regiao */
  async discover(z) {
    while (G.cutscene || UI.dlg || UI.stack.length) await new Promise((r) => setTimeout(r, 150));
    if (Cine.active) return;
    const p = G.player;
    Cine.begin();
    p.cineMove = null; p.vx = 0; p.vy = 0; p.setState('idle');
    const cx = (z.x + z.w / 2) * TILE, cy = (z.y + z.h / 2) * TILE;
    Audio2.music(z.music);
    await Promise.all([Cine.pan(lerp(p.x, cx, 0.5), lerp(p.y, cy, 0.5), 2.8), Cine.title(z.dom.toUpperCase(), z.nome, z.nivel > 1 ? __L("nível sugerido {0}", z.nivel) : '', 3.4, z.cor)]);
    for (const [w, t] of ARRIVAL[z.key]) await csay(w, t);
    await Cine.pan(p.x, p.y - 8, 0.9);
    Cine.end();
    Audio2.music(G.world.musicNow());
    if (z.quest && z.quest !== 'raizes' && G.quest(z.quest) < 0) G.setQuest(z.quest, 0);
    UI.updateTracker();
    G.autosave();
  },

  /* ------------------------------------------------------------ apresentacao dos chefes */
  async bossIntro(b) {
    const p = G.player, I = BOSS_INTROS[b.k];
    Cine.begin();
    Audio2.music('arena');
    p.cineMove = null; p.setState('idle'); p.dir = dirOf(b.x - p.x, b.y - p.y);
    await Cine.pan((p.x + b.x) / 2, (p.y + b.y) / 2 - 16, 1.3);
    for (const [w, t] of I.lines) await csay(w, t);
    await Cine.pan(b.x, b.y - 36, 0.9);
    b.play(I.anim); Audio2.sfx('roar'); G.world.shake(7);
    if (I.fx) G.world.addFx(I.fx, b.x, b.y - (I.fxY || 30));
    await Cine.title(I.k || '', b.def.nome.toUpperCase(), b.def.sub, 2.8, I.color, true);
    if (I.after) for (const [w, t] of I.after) await csay(w, t);
    await Cine.pan(p.x, p.y - 8, 0.7);
    Cine.end();
    b.wake();
    G.autosave();
  },

  /* ------------------------------------------------------------ apos derrotar um chefe */
  async bossDefeated(b) {
    const C = CHAPTERS.find((c) => c.boss === b.k);
    Cine.begin();
    await Cine.pan(b.x, b.y - 24, 1.2);
    await (BOSS_ENDINGS[b.k] || (async () => {}))(b);
    if (b.k === 'a_origem') return this.finale(b);
    await this.fragment(b, C);
    const n = fragCount();
    await Cine.title(__L("FRAGMENTOS DA ORIGEM"), __L("{0} de 5", n), n >= 5 ? __L("Volte à Arquimaga Ione, em Erynd.") : CHAPTER_END_TEXT[C.n]()[0], 3.2, C.cor);
    Cine.end();
    const Q = QUESTS[C.quest];
    G.setQuest(C.quest, Q.passos.length - 1);
    G.flags['capitulo' + C.n] = true;
    G.updateFragQuest();
    G.autosave();
  },
  async fragment(b, C) {
    const p = G.player, o = { x: b.x, y: b.y - 30 };
    const fxKey = { 1: 'orbe_vida', 2: 'explosao_fogo', 3: 'orbe_vazio', 4: 'orbe_arcano', 5: 'orbe_arcano' }[C.n];
    G.world.fx.push(new Effect('orbe_vida', o.x, o.y, { follow: o, loop: true, until: 2.4 }));
    await csay('', __L("Algo pulsa onde o inimigo caiu — no mesmo ritmo do seu coração."));
    Audio2.sfx('cast');
    await Cine.pan(p.x, p.y - 16, 0.8);
    await Cine.tween(1.3, (k) => { o.x = lerp(b.x, p.x, k); o.y = lerp(b.y - 30, p.y - 16, k) - Math.sin(k * Math.PI) * 30; }, (k) => k * k * (3 - 2 * k));
    G.world.addFx('subir_nivel', p.x, p.y - 24); G.world.addFx(fxKey, p.x, p.y - 16);
    Cine.flash(C.cor, 0.8); Audio2.sfx('levelup');
    G.giveItem(C.frag, 1, true);
    const s = G.stats(); p.hp = s.maxHp; p.energy = s.maxEnergy;
    await Cine.wait(0.6);
    await csay(ITEMS[C.frag].nome, ITEMS[C.frag].desc);
  },

  /* ------------------------------------------------------------ final */
  async finale(b) {
    const p = G.player;
    G.flags.origem_derrotada = true;
    await csay(__L("A Origem"), __L("Então é assim que termina. Do mesmo jeito que começou: você, decidindo por todos."));
    await csay(__L("A Origem"), __L("Eu não sou o Vazio, Jynwarth. O Vazio é o que eu viro quando fico sozinha."));
    await Cine.pan(p.x, p.y - 20, 1.0);
    G.world.addFx('ruptura_eclipse', b.x, b.y - 40); Cine.flash('#fff', 1.2); Audio2.sfx('eclipse');
    G.giveItem('coracao_origem', 1, true);
    await Cine.wait(0.8);
    await csay('', __L("O Coração da Origem cabe na palma da sua mão. Cinco luzes giram dentro dele — e uma sexta, menor, que tem a cor dos seus olhos."));
    // tres caminhos: o caminho que voce trilhou fica marcado; partilhar com os oito povos exige ter ajudado as vilas
    const cam = typeof Mundo !== 'undefined' ? Mundo.caminho() : null, povosOk = typeof Mundo !== 'undefined' && Mundo.afinidade().povos >= 3;
    const ops = [__L("{0}Restaurar a Origem — e ficar dentro dela, lembrando por todos", (cam === 'herdeiro' ? '◆ ' : '')),
      __L("{0}Libertar os cinco reinos — partir o coração para sempre", (cam === 'libertador' ? '◆ ' : ''))];
    if (povosOk) ops.push(__L("{0}Partilhar o coração entre os oito povos — que todos guardem um pedaço", (cam === 'povos' ? '◆ ' : '')));
    if (cam) await csay('', cam === 'herdeiro' ? __L("A marca no seu braço arde. Tudo o que você absorveu pede para voltar a ser inteiro.") : cam === 'libertador' ? __L("Você lembra de cada coisa que devolveu pelo caminho. Elas pesam menos do que você esperava.") : __L("Oito vozes chamam o seu nome, de oito vilas diferentes."));
    const c0 = await choose(__L("O Coração da Origem"), __L("O que você faz com ele?"), ops);
    const c = c0 === 2 ? 2 : c0;
    G.flags.final_origem = c === 0 ? 'restaurar' : c === 1 ? 'libertar' : 'povos';
    Cine.skipping = false;
    if (c === 0) {
      await csay('', __L("Você fecha a mão sobre o coração e entra na luz."));
      await csay('', __L("Vida, Força, Sombras, Memória e Conhecimento voltam a ser uma coisa só — mas agora há alguém lá dentro para lembrar. O Vazio não tem mais fome."));
      await csay(__L("A Origem (com a sua voz)"), __L("Ninguém vai lembrar do seu nome. Mas todos vão lembrar de si mesmos."));
    } else if (c === 2) {
      await csay('', __L("Você ergue o coração e ele se abre como uma flor. Oito brasas pequenas sobem, giram sobre a sua cabeça — e partem."));
      await csay('', __L("Raizanos, Brasados, Umbrais, Grafos, Despertos, Ocos, Alaridas e Lamarinos: cada povo recebe uma brasa para guardar. Nenhum deles sozinho pode chamar a Origem de volta. Todos juntos, talvez."));
      await csay(__L("Jynwarth"), __L("Ninguém vai lembrar por todos. Todo mundo vai lembrar um pouco."));
    } else {
      await csay('', __L("Você aperta o coração até ele rachar. Desta vez, não há medo — só a certeza."));
      await csay('', __L("A luz se espalha em cinco direções e não volta. Sem uma Origem para devorar, o Vazio se desfaz como névoa ao sol."));
      await csay(__L("Jynwarth"), __L("...Agora cada reino vai ter que lembrar sozinho. Imperfeito. Livre."));
    }
    G.setQuest('fragmentos', QUESTS.fragmentos.passos.length - 1);
    G.flags.capitulo5 = true; G.flags.jogo_completo = true;
    Unlock.setDone();
    G.autosave();
    G.noSave = true;
    await this.epilogue(c === 0 ? 'restaurar' : c === 1 ? 'libertar' : 'povos');
  },
  async epilogue(kind) {
    const F = G.flags;
    const shots = [
      ['floresta', 44, 12, F.final === 'devolver'
        ? __L("Em Veyra, o Guardião Sem Nome descansa enfim. {0}", F.tobin_devolvido ? __L("Tobin aprende a atirar com o arco do avô e jura que um dia vai conhecer o homem da máscara.") : __L("Maelis guarda uma máscara de osso sobre a lareira e não explica a ninguém por quê."))
        : __L("Em Veyra, a floresta volta a florescer sobre as ruínas. {0}", F.tobin_devolvido ? __L("Tobin conta a todos que o andarilho de máscara devolveu o medalhão do avô.") : __L("Maelis acende o Lume todas as noites, por via das dúvidas."))],
      ['kael', 22, 22, F.rainha === 'urna'
        ? __L("Em Kael, a Capitã Varra coloca a Urna Real sobre o trono vazio. Os soldados aprendem a marchar de novo — dessa vez, para casa.")
        : __L("Em Kael, as cinzas da Rainha caem como neve morna. Varra reconstrói a cidadela pedra por pedra, e ninguém mais marcha sem saber por quê.")],
      ['nyth', 22, 24, F.ecos === 'absorver'
        ? __L("Em Nyth, as lápides continuam sem nome. Mas a Irmã Velada jura que, às vezes, os ecos sussurram a sua voz.")
        : __L("Em Nyth, cem anos de nomes voltam para casa. A Irmã Velada tira o véu pela primeira vez: o nome dela é Ysolde.")],
      ['ilyra', 22, 24, F.nome === 'recusar'
        ? __L("Em Ilyra, Odren guarda a página do seu nome numa gaveta trancada. “Para quando ele estiver pronto”, escreve na etiqueta.")
        : __L("Em Ilyra, Odren acrescenta um verbete novo ao Arquivo dos Nomes: Jynwarth — aquele que partiu a Origem e voltou para decidir.")],
      ['erynd', 22, 14, kind === 'restaurar'
        ? __L("Em Erynd, a Arquimaga Ione aponta o telescópio para o céu e vê uma sexta estrela onde antes não havia nada.")
        : __L("Em Erynd, os instrumentos param de medir a Origem. Ione desliga o portal e, pela primeira vez em trezentos anos, descansa.")],
    ];
    if (kind === 'povos') { // final dos oito povos: as brasas chegam a cada vila
      const T = { copas: __L("Na Vila das Copas, a brasa é plantada como semente. Na primavera seguinte, nasce uma árvore que brilha à noite."),
        forja: __L("Na Forja do Passo, Ardan coloca a brasa no coração da fornalha. O fogo de Kael nunca mais se apaga — nem queima ninguém."),
        vigilia: __L("Na Vigília Umbral, a brasa vira a chama de quem não tem nome. Agora ela tem dois: o seu e o de Ysolde."),
        scriptorium: __L("No Scriptorium, Tinteiro escreve a primeira página de um livro que não termina: a história de todos os povos."),
        oficina: __L("Na Oficina, Engrenagem Sete guarda a brasa numa cúpula de vidro. Calculando: esperança."),
        borda: __L("Na Borda, a Mãe Oca segura a brasa e, pela primeira vez, lembra do próprio nome."),
        ninhos: __L("Nos Ninhos do Vento, as Alaridas levam a brasa ao céu. Dizem que dá para vê-la de qualquer reino."),
        palafitas: __L("Nas Palafitas, o Velho Lodo afunda a brasa no lago. A água, que lembra de tudo, agora lembra de você.") };
      for (const [vid, text] of Object.entries(T)) {
        const l = MAPS.mundo.locais.find((x) => x.id === 'vila_' + vid); if (!l) continue;
        await new Promise((r) => UI.fade(true, r));
        if (!G.world || G.world.key !== 'mundo') G.loadMap('mundo', l.x, l.y, 'down', { scenic: true });
        G.player.hidden = true; Cine.camAt(l.x * TILE - 50, l.y * TILE);
        UI.fade(false); Audio2.music('fim');
        await Promise.all([Cine.pan(l.x * TILE + 50, l.y * TILE - 10, 5.5), Cine.caption(text, 5)]);
      }
    }
    for (const [map0, x0, y0, text] of (kind === 'povos' ? [] : shots)) {
      const [map, x, y] = RW(map0, x0, y0);
      await new Promise((r) => UI.fade(true, r));
      if (!G.world || G.world.key !== map) G.loadMap(map, x, y, 'down', { scenic: true });
      G.player.hidden = true;
      Cine.camAt(x * TILE - 70, y * TILE);
      UI.fade(false);
      Audio2.music('fim');
      await Promise.all([Cine.pan(x * TILE + 70, y * TILE - 10, 7), Cine.caption(text, 6.5)]);
    }
    await new Promise((r) => UI.fade(true, r));
    Cine.setScene((t, dt) => Scenes.aurora(t, dt));
    UI.fade(false);
    await Cine.title(__L("FIM"), kind === 'restaurar' ? __L("O Coração Lembrado") : kind === 'povos' ? __L("A Vigília dos Oito Povos") : __L("Cinco Caminhos"),
      kind === 'restaurar' ? __L("Você se tornou a memória do mundo.") : kind === 'povos' ? __L("Você deu a cada povo um pedaço do mundo para guardar.") : __L("Você devolveu o mundo a si mesmo."), 6, '#ffe69a');
    Cine.skipping = false;
    UI.showCredits(kind);
  },
};

/* ------------------------------------------------------------ falas de chegada nos capitulos */
const ARRIVAL = {
  planalto: [['', __L("Um planalto de pedra e capim alto. No centro, a terra afunda num lago escuro — como se algo enorme tivesse caído aqui.")],
    ['', __L("Cinco pedestais cercam a água. Daqui partem estradas para todos os reinos.")]],
};
const CHAPTER_ARRIVAL = {
  2: [['', __L("O ar tem gosto de ferro e cinza. Ao longe, tambores de guerra que ninguém mais toca.")],
    ['', __L("Kael — o Reino da Força. Dizem que aqui ninguém esquece uma promessa. Nem uma traição.")]],
  3: [['', __L("Uma névoa fria cobre o chão. As lápides não têm nomes — só marcas de unhas onde os nomes foram arrancados.")],
    ['', __L("Nyth — o Reino das Sombras. Aqui, as pessoas não morrem: apenas deixam de ser lembradas.")]],
  4: [['', __L("Páginas soltas flutuam no ar como mariposas. O silêncio é tão grande que você ouve a tinta secar.")],
    ['', __L("Ilyra — o Reino da Memória. Tudo o que importa foi escrito em algum lugar daqui. Inclusive você.")]],
  5: [['', __L("Torres de latão e cristal zumbem com energia. O céu acima de Erynd tem cinco luas — e uma delas está rachada.")],
    ['', __L("Erynd — o Reino do Conhecimento. O último fragmento está aqui. E, depois dele, a própria Origem.")]],
};

Object.assign(ARRIVAL, { kael: CHAPTER_ARRIVAL[2], nyth: CHAPTER_ARRIVAL[3], ilyra: CHAPTER_ARRIVAL[4], erynd: CHAPTER_ARRIVAL[5] });

/* ------------------------------------------------------------ apresentacoes dos chefes */
const BOSS_INTROS = {
  guardiao_sem_nome: { anim: 'p1_attack_slam', fx: 'onda_choque_chao', fxY: 0, color: '#f3d36b', k: __L("VEYRA · REINO DA VIDA"),
    lines: [['???', __L("...Você voltou.")], [__L("Guardião Sem Nome"), __L("Eu disse que voltaria. Mas você não lembra, não é? Ninguém que atravessa o Eclipse lembra.")]],
    after: [[__L("Guardião Sem Nome"), __L("Então lute. É a única língua que ainda falamos em comum.")]] },
  rainha_das_cinzas: { anim: 'p1_invocar', fx: 'explosao_fogo', color: '#ff9a4a', k: __L("KAEL · REINO DA FORÇA"),
    lines: [[__L("Rainha das Cinzas"), __L("Andarilho. Eu queimei tudo o que lembrava de você — e ainda assim reconheço seus passos.")],
      [__L("Rainha das Cinzas"), __L("Você prometeu que voltaria antes do Eclipse. Kael esperou. Eu esperei.")]],
    after: [[__L("Rainha das Cinzas"), __L("Agora só restam as cinzas. E cinzas não perdoam.")]] },
  devorador_de_ecos: { anim: 'p1_rugido_eco', fx: 'aneis_eco', color: '#c19cff', k: __L("NYTH · REINO DAS SOMBRAS"),
    lines: [[__L("??? (muitas vozes)"), __L("Andarilho... andarilho... nós lembramos de você...")],
      [__L("Devorador de Ecos"), __L("Cada nome que Nyth esqueceu está dentro de mim. O seu também.")]],
    after: [[__L("Devorador de Ecos"), __L("Venha buscá-lo.")]] },
  bibliotecario: { anim: 'p1_attack_tempestade', fx: 'tempestade_paginas', color: '#7cc8ff', k: __L("ILYRA · REINO DA MEMÓRIA"),
    lines: [[__L("O Bibliotecário"), __L("Eu sabia que você viria buscar o que me pediu para esconder.")],
      [__L("O Bibliotecário"), __L("“Apague meu nome”, você disse. “Se lembrarem de mim, lembrarão do que eu fiz.”")]],
    after: [[__L("O Bibliotecário"), __L("Promessas são a única tinta que não desbota. Não vou devolvê-lo.")]] },
  a_origem: { anim: 'p1_attack_fragmentos', fx: 'ruptura_eclipse', fxY: 90, color: '#ffe69a', k: __L("O CORAÇÃO DA ORIGEM"),
    lines: [[__L("A Origem (com a sua voz)"), __L("Jynwarth. Você me trouxe de volta os meus pedaços.")],
      [__L("A Origem (com a sua voz)"), __L("Vida, Força, Sombras, Memória, Conhecimento. Eu era tudo isso — até você me cortar em cinco.")]],
    after: [[__L("A Origem (com a sua voz)"), __L("Devolva o último pedaço. Devolva a si mesmo.")]] },
};

/* ------------------------------------------------------------ desfechos dos chefes */
const BOSS_ENDINGS = {
  async guardiao_sem_nome() {
    await csay(__L("Guardião Sem Nome"), __L("A coroa... sempre foi sua."));
    await csay(__L("Guardião Sem Nome"), __L("Eu só a guardei até você esquecer o bastante para conseguir carregá-la."));
    const c = await choose(__L("Fragmento da Vida"), __L("O Fragmento da Vida flutua entre você e o Guardião caído. A Coroa Partida está aos pés dele."),
      [__L("Absorver o Fragmento e ficar com a coroa"), __L("Devolver a coroa ao Guardião")]);
    Cine.skipping = false;
    if (c === 0) {
      G.flags.final = 'absorver';
      await csay('', __L("A marca no seu braço bebe a luz. Por um instante você lembra de cinco vozes falando ao mesmo tempo..."));
      await csay('', __L("...e de uma delas ser a sua."));
      G.giveItem('coroa_partida', 1, true);
    } else {
      G.flags.final = 'devolver';
      await csay('', __L("O Guardião fecha os dedos sobre a coroa partida e se desfaz em pó dourado."));
      await csay('', __L("Antes de sumir, ele sussurra: “Kael ainda espera por você.”"));
    }
  },
  async rainha_das_cinzas() {
    await csay(__L("Rainha das Cinzas"), __L("A coroa... pesa menos agora."));
    await csay(__L("Rainha das Cinzas"), __L("Você não partiu a Origem por ambição. Eu vi seu rosto naquela noite. Você estava com medo."));
    await csay(__L("Rainha das Cinzas"), __L("Diga a Varra que... não. Ela já sabe."));
    const c = await choose(__L("Rainha das Cinzas"), __L("As brasas da Rainha se apagam devagar. O que resta dela cabe nas suas mãos."), [__L("Deixar a chama apagar e libertá-la"), __L("Guardar as cinzas na Urna Real")]);
    Cine.skipping = false;
    if (c === 0) { G.flags.rainha = 'libertar'; await csay('', __L("As cinzas sobem pela claraboia e se espalham sobre Kael como neve quente. Lá fora, os soldados de cinza param de marchar.")); }
    else { G.flags.rainha = 'urna'; await csay('', __L("Você recolhe as cinzas na urna de prata. Elas ainda queimam — não de dor, mas de vontade.")); G.giveItem('urna_cinzas', 1, true); }
  },
  async devorador_de_ecos() {
    await csay(__L("Devorador de Ecos (muitas vozes)"), __L("Nós... só queríamos... ser lembrados..."));
    Cine.flash('rgba(193,156,255,.8)', 1.2); Audio2.sfx('eclipse');
    await csay('', __L("Os ecos se espalham pela cripta. Por um instante, você vê: você mesmo, diante da Origem. Cinco luzes girando. Uma rachadura no centro — e o Vazio olhando de volta."));
    const c = await choose(__L("Ecos de Nyth"), __L("Milhares de ecos flutuam ao seu redor, procurando um lugar para ir."), [__L("Libertar os ecos para Nyth"), __L("Absorver os ecos")]);
    Cine.skipping = false;
    if (c === 0) { G.flags.ecos = 'libertar'; await csay('', __L("Os ecos atravessam as paredes e voltam para quem os perdeu. Lá em cima, alguém diz o próprio nome em voz alta pela primeira vez em cem anos.")); }
    else { G.flags.ecos = 'absorver'; await csay('', __L("Os ecos entram pela marca no seu braço. Você lembra de mil vidas que não são suas — e fica mais forte por isso.")); G.giveItem('eco_aprisionado', 1, true); }
  },
  async bibliotecario() {
    await csay(__L("O Bibliotecário"), __L("Então leia. Mas saiba: um nome lembrado é um nome que pode ser chamado."));
    await csay(__L("O Bibliotecário"), __L("E ela vai chamar."));
    G.giveItem('pagina_em_branco', 1, true);
    await csay('', __L("A página em branco que ele protegia começa a se encher de tinta, letra por letra."));
    Audio2.sfx('eclipse'); Cine.flash('#fff2c0', 1.4); G.world.shake(5);
    await Cine.title(__L("SEU NOME É"), __L("JYNWARTH"), __L("Aquele que partiu a Origem"), 4.2, '#ffe69a');
    const c = await choose(__L("Jynwarth"), __L("O nome ecoa pelo Arquivo. Ele é seu — se você quiser."), [__L("Aceitar o nome"), __L("Deixar o nome na página")]);
    Cine.skipping = false;
    if (c === 0) { G.flags.nome = 'aceitar'; await csay('', __L("Você diz o nome em voz alta. Mil livros se fecham ao mesmo tempo, como numa reverência.")); }
    else { G.flags.nome = 'recusar'; await csay('', __L("Você fecha a página. Um nome não é uma corrente — mas também ainda não é uma casa.")); }
  },
  async a_origem() { /* o final e tratado em Story.finale */ },
};

/* ------------------------------------------------------------ Ecos Perdidos (Nyth) */
const ECHOES = {
  infancia: [__L("Eco Perdido — Infância"), __L("Uma criança corre entre árvores douradas. Alguém grita um nome — o seu — mas o som se apaga antes de chegar.")],
  guerra: [__L("Eco Perdido — Conselho de Guerra"), __L("Uma mesa de guerra em Kael. Uma mulher de coroa aponta o mapa: “Se você entrar na Origem, não volta.” Você responde: “Alguém precisa.”")],
  biblioteca: [__L("Eco Perdido — A Promessa"), __L("Uma biblioteca infinita. Um homem sem olhos escreve seu nome num livro e fecha a capa. “Como pediu, Andarilho. Ninguém lembrará.”")],
};
function echoCount() { return Object.keys(ECHOES).filter((k) => G.flags['eco_' + k]).length; }
async function echoMemory(orb) {
  if (G.cutscene || G.cine) return;
  G.cutscene = true;
  try {
    Cine.begin();
    G.world.addFx('aneis_eco', orb.x, orb.y - 14); Audio2.sfx('eclipse'); Cine.flash('rgba(193,156,255,.7)', 1);
    G.flags['eco_' + orb.id] = true; orb.dead = true;
    G.world.addFx('dissolver_vazio', orb.x, orb.y - 14);
    const [t, x] = ECHOES[orb.id];
    await Cine.wait(0.4);
    await Cine.caption(x, 7);
    Cine.end();
    const n = echoCount();
    G.toast(`${t} (${n}/3)`, 3);
    if (n >= 3 && G.quest('sombras') <= 1) G.setQuest('sombras', 2);
  } finally { G.cutscene = false; G.autosave(); }
}

/* ------------------------------------------------------------ Atris (Ilyra) */
const ATRIS = {
  atril_1: __L("A Origem não foi criada. Ela lembrou de si mesma até existir."),
  atril_2: __L("Quando a Origem começou a esquecer, o esquecimento ganhou forma. Os antigos o chamaram de Vazio."),
  atril_3: __L("Um andarilho com a marca do eclipse entrou na Origem e a partiu em cinco, para que o Vazio não tivesse um único coração para devorar."),
};
function atrilCount() { return Object.keys(ATRIS).filter((k) => G.flags[k]).length; }
function atrilRead(l) {
  const n = atrilCount();
  G.say(__L("Página da História ({0}/3)", n), ATRIS[l.id]);
  if (n >= 3 && G.quest('biblioteca') <= 1) setTimeout(() => G.setQuest('biblioteca', 2), 600);
}

/* ------------------------------------------------------------ NPCs dos capitulos II-V */
const nm = () => (G.flags.nome === 'aceitar' ? __L("Jynwarth") : __L("Andarilho"));
Object.assign(SCRIPTS, {
  async varra() {
    const W = __L("Capitã Varra"), q = G.quest('cinzas');
    if (q <= 0) {
      await say(W, __L("Alto! ...Essa máscara. Os velhos diziam que o Andarilho voltaria pelo Portão do Eclipse."));
      await say(W, __L("Kael caiu há sete invernos. A Rainha queimou a própria memória para não sentir a derrota — e o fogo não parou nela."));
      const asked = new Set();
      for (;;) {
        const opts = [];
        if (!asked.has('rainha')) opts.push([__L("Quem é a Rainha?"), 'rainha']);
        if (!asked.has('soldados')) opts.push([__L("O que houve com os soldados?"), 'soldados']);
        if (!asked.has('ajuda')) opts.push([__L("Por que me ajudaria?"), 'ajuda']);
        opts.push([__L("Como entro na Cidadela?"), 'entrar']);
        const c = await choose(W, __L("Fale logo. As cinzas têm ouvidos."), opts.map((o) => o[0]));
        const id = opts[c][1]; asked.add(id);
        if (id === 'rainha') { await say(W, __L("A maior guerreira que Kael já teve. Ela jurou proteger o reino até o seu retorno.")); await say(W, __L("Quando você não voltou, ela decidiu que preferia não lembrar a esperar.")); }
        else if (id === 'soldados') await say(W, __L("Marcham sem lembrar por quem lutam. Viraram cinzas que obedecem. Os cães de ferro caçam qualquer coisa que ainda sinta."));
        else if (id === 'ajuda') { await say(W, __L("Não ajudo você. Ajudo Kael.")); await say(W, __L("...E porque a Rainha disse, antes de queimar tudo, que só você poderia acordá-la.")); }
        else break;
      }
      await say(W, __L("O portão da Cidadela só abre com o Selo de Kael. O Cavaleiro de Cerco o carrega — ele guarda a forja, a leste."));
      await say(W, __L("Descanse no Lume antes. Aquilo bate como uma avalanche."));
      G.setQuest('cinzas', 1);
      return;
    }
    if (G.has('selo_kael') && !G.flags.varra_selo) {
      G.flags.varra_selo = true;
      await say(W, __L("O Selo... Então ele caiu."));
      await say(W, __L("Ele era meu irmão, sabia? O Cavaleiro. Antes das cinzas, ele cantava enquanto forjava."));
      await say(W, __L("Leve isto. Era a espada dele. Ele ia querer que fosse usada contra quem tirou a voz dele."));
      G.giveItem('montante', 1, true);
      await say(W, __L("O portão fica ao norte. E se a Rainha ainda lembrar de alguma coisa... diga que Varra não desertou."));
      return;
    }
    if (q === 1) { await say(W, __L("A forja fica a leste, depois das barricadas. O Cavaleiro não sai de lá — nunca saiu.")); return; }
    if (q === 2) { await say(W, __L("O Selo encaixa no portão norte. Vá antes que eu mude de ideia e vá no seu lugar.")); return; }
    if (q === 3) { await say(W, __L("Ela está no trono. Sempre esteve. Que as brasas sejam gentis com você.")); return; }
    if (G.flags.rainha === 'urna') await say(W, __L("Você guardou as cinzas dela. Kael vai precisar de algo para lembrar. Cuide bem disso, {0}.", nm()));
    else await say(W, __L("Os soldados pararam de marchar. Alguns viraram pó. Outros... começaram a dizer os próprios nomes. Obrigada."));
  },

  async velada() {
    const W = __L("Irmã Velada"), q = G.quest('sombras');
    if (q <= 0) {
      await say(W, __L("Você chegou ao lugar onde Nyth guarda o que o mundo quis esquecer."));
      await say(W, __L("Aqui ninguém morre de verdade. As pessoas só deixam de ser lembradas — e viram sombras."));
      await say(W, __L("O Devorador de Ecos come essas lembranças. Ele está faminto... e farejou você."));
      await say(W, __L("Para rasgar o Véu até a cripta preciso de três Ecos Perdidos que ele ainda não devorou: um no cemitério a oeste, um na cripta a leste e um no caminho das lanternas, a nordeste."));
      G.setQuest('sombras', 1);
      return;
    }
    if (q === 1) {
      const n = echoCount();
      await say(W, n === 0 ? __L("Os ecos brilham em violeta. Toque neles e veja o que guardam.") : __L("Você já encontrou {0}. Faltam {1}. Eles estão ficando mais fracos.", n, 3 - n));
      return;
    }
    if (q === 2) {
      await say(W, __L("Você viu, não viu? Esses ecos... são seus."));
      await say(W, __L("Uma infância em Veyra. Uma promessa em Kael. Um nome apagado em Ilyra. Você esteve em todo lugar antes do Eclipse."));
      await say(W, __L("Segure-se. Vou rasgar o Véu."));
      G.flags.veu_aberto = true;
      G.toast(__L("O Véu ao norte se rasgou."), 3);
      Audio2.sfx('eclipse');
      G.setQuest('sombras', 3);
      return;
    }
    if (q === 3) { await say(W, __L("O Véu está aberto, ao norte. O Devorador guarda o resto de você na cripta.")); return; }
    if (G.flags.ecos === 'absorver') await say(W, __L("Você carrega os ecos de Nyth agora. Espero que eles sejam mais gentis com você do que foram conosco."));
    else await say(W, __L("Meu nome... é Ysolde. Fazia cem anos que eu não o ouvia. Obrigada por trazê-lo de volta."));
  },

  async odren() {
    const W = __L("Escriba Odren"), q = G.quest('biblioteca');
    if (q <= 0) {
      await say(W, __L("Silêncio, por favor. Os livros estão dormindo. ...Os que mordem, principalmente."));
      await say(W, __L("Ilyra guarda tudo o que foi escrito. Toda memória que importa vira tinta aqui."));
      await say(W, __L("O Bibliotecário fechou o Arquivo dos Nomes depois do Eclipse. Disse que algumas palavras são perigosas demais."));
      await say(W, __L("Para abrir o Arquivo, acenda os três Atris da Lembrança: um na ala oeste, um na ala leste — atrás do Guardião — e um no canto das tintas, ao sudoeste."));
      G.setQuest('biblioteca', 1);
      return;
    }
    if (q === 1) { const n = atrilCount(); await say(W, __L("Atris acesos: {0} de 3. Leia cada página com atenção — a história do mundo está espalhada nelas.", n)); return; }
    if (q === 2) { await say(W, __L("As portas do Arquivo se abriram... Que os nomes tenham piedade de nós.")); return; }
    if (G.flags.nome === 'aceitar') await say(W, __L("Jynwarth. Vou escrever com a minha melhor caligrafia. Um nome desses merece."));
    else await say(W, __L("Guardei a página numa gaveta trancada. Para quando você estiver pronto. Os livros sabem esperar."));
  },

  async ione() {
    const W = __L("Arquimaga Ione"), q = G.quest('caminho');
    if (q <= 0) {
      await say(W, G.flags.nome === 'aceitar' ? __L("Então o Andarilho tem um nome de novo. Jynwarth. Calculamos este dia por trezentos anos.") : __L("O Andarilho sem nome. Calculamos este dia por trezentos anos — e você ainda chegou atrasado."));
      await say(W, __L("A Origem está se recompondo. Cada fragmento que você carrega a deixa mais perto de acordar inteira — e faminta."));
      await say(W, __L("Ela não quer ser curada. Quer voltar a ser tudo. Inclusive você."));
      await say(W, __L("Meu portal leva ao Coração da Origem, mas o Núcleo Arcano foi arrancado pelo Golem de Latão, que enlouqueceu no Eclipse. Ele está no laboratório, a leste."));
      G.setQuest('caminho', 1);
      return;
    }
    if (G.has('nucleo_arcano')) {
      await say(W, __L("O núcleo ainda está quente. Segure firme — vou encaixá-lo."));
      G.takeItem('nucleo_arcano', 1);
      G.flags.nucleo_entregue = true;
      await say(W, __L("E isto é seu. Erynd guardou o quinto pedaço da Origem por trezentos anos, esperando alguém que soubesse o que fazer com ele."));
      G.giveItem('fragmento_conhecimento', 1, true); Audio2.sfx('levelup'); G.world.addFx('subir_nivel', G.player.x, G.player.y - 24);
      G.setQuest('caminho', 3);
      G.updateFragQuest();
    }
    if (G.flags.nucleo_entregue && !G.flags.portal_ativo) {
      const n = fragCount();
      if (n < 5) {
        await say(W, __L("O portal está pronto, mas a Origem só deixa passar quem carrega os cinco fragmentos. Você tem {0}.", n));
        await say(W, __L("Os outros estão com os guardiões dos reinos: Veyra ao sul, Kael a sudeste, Nyth e Ilyra a oeste. Volte quando tiver todos."));
        return;
      }
      await say(W, __L("Os cinco... Posso sentir daqui. Prepare-se."));
      G.flags.portal_ativo = true;
      G.cutscene = false;
      Cine.begin();
      const P = G.world.ents.find((e) => e instanceof Portal);
      if (P) { await Cine.pan(P.x, P.y - 20, 1.1); G.world.addFx('explosao_arcana', P.x, P.y - 16); G.world.addFx('circulo_runico', P.x, P.y, { floor: true }); Cine.flash('rgba(160,220,255,.7)', 0.9); Audio2.sfx('eclipse'); G.world.shake(4); await Cine.wait(1.2); }
      await csay(W, __L("O portal vai abrir para o Limiar do Vazio. Depois dele, não há mapas."));
      await csay(W, __L("{0}... quando estiver diante dela, lembre que você a partiu uma vez por um motivo. Decida se o motivo ainda vale.", (G.flags.nome === 'aceitar' ? __L("Jynwarth") : __L("Andarilho"))));
      await Cine.pan(G.player.x, G.player.y - 8, 0.8);
      Cine.end();
      G.cutscene = true;
      G.updateFragQuest();
      return;
    }
    if (q === 1) { await say(W, __L("O laboratório fica a leste, atrás da parede de latão. O Golem ainda protege o núcleo como se fosse o próprio coração.")); return; }
    if (G.flags.portal_ativo && !G.flags.origem_derrotada) { await say(W, __L("O portal está aberto. Há um Lume aqui ao lado, se quiser se preparar.")); return; }
    await say(W, __L("Os instrumentos ficaram em silêncio. Pela primeira vez em trezentos anos, não sei o que vai acontecer amanhã. É maravilhoso."));
  },

  async eco() {
    const W = __L("Eco do Andarilho");
    if (!G.flags.eco_falou) {
      G.flags.eco_falou = true;
      await say(W, __L("Eu sou o que ficou aqui quando você saiu. A parte que lembrava de tudo."));
      await say(W, __L("Ela vai falar com a nossa voz. Não acredite em tudo... mas não ignore tudo também."));
      await say(W, __L("Tome. Você deixou isto aqui, junto comigo."));
      G.maxFlasks += 1; G.flasks = G.maxFlasks;
      G.toast(__L("Frasco da Origem: +1 carga máxima."), 3); Audio2.sfx('levelup');
      return;
    }
    await say(W, __L("Vá. Ela está esperando — e eu também, de certo modo."));
  },
});

/* indicadores de missao dos novos NPCs */
function npcIndicator2(id) {
  if (id === 'varra') { const q = G.quest('cinzas'); return q <= 0 || (G.has('selo_kael') && !G.flags.varra_selo) ? 'principal' : null; }
  if (id === 'velada') { const q = G.quest('sombras'); return q <= 0 || q === 2 ? 'principal' : null; }
  if (id === 'odren') return G.quest('biblioteca') <= 0 ? 'principal' : null;
  if (id === 'ione') return G.quest('caminho') <= 0 || G.has('nucleo_arcano') || (G.flags.nucleo_entregue && !G.flags.portal_ativo && fragCount() >= 5) ? 'principal' : null;
  if (id === 'eco') return G.flags.eco_falou ? null : 'dialogo';
  return undefined;
}

/* alvos de missao (coordenadas locais de cada regiao; convertidas para o mundo em questTarget) */
function questTargetFor(id) {
  const near = (list) => {
    const p = G.player, w = G.world; let best = null, bd = 1e9;
    for (const e of list) { const t = RW(e[0], e[1], e[2]); const d = w && t[0] === w.key && p ? dist(p.x, p.y, t[1] * TILE, t[2] * TILE) : 1e8; if (d < bd) { bd = d; best = e; } }
    return best;
  };
  const wk = G.world ? G.world.key : '';
  if (id === 'raizes') return questTargetRaizes();
  if (id === 'cinzas') {
    const q = G.quest('cinzas');
    if (G.has('selo_kael') && !G.flags.varra_selo && q <= 2) return ['kael', 25.6, 23.4];
    return [['kael', 25.6, 23.4], ['kael', 36.4, 17.2], ['kael', 22, 9.4], wk === 'kael_trono' ? ['kael_trono', 15, 8.6] : ['kael', 22, 8]][q] || null;
  }
  if (id === 'sombras') {
    const q = G.quest('sombras');
    if (q === 1) return near([['nyth', 3.6, 18.4, 'infancia'], ['nyth', 38, 14.2, 'guerra'], ['nyth', 39.6, 6.4, 'biblioteca']].filter((e) => !G.flags['eco_' + e[3]]));
    return [['nyth', 24.8, 25.4], null, ['nyth', 24.8, 25.4], wk === 'nyth_cripta' ? ['nyth_cripta', 15, 8.6] : ['nyth', 22, 3]][q] || null;
  }
  if (id === 'biblioteca') {
    const q = G.quest('biblioteca');
    if (q === 1) return near([['ilyra', 7.6, 11.4, 'atril_1'], ['ilyra', 36.4, 10.6, 'atril_2'], ['ilyra', 4.6, 29.8, 'atril_3']].filter((e) => !G.flags[e[3]]));
    return [['ilyra', 19, 25.2], null, wk === 'ilyra_arquivo' ? ['ilyra_arquivo', 15, 8.6] : ['ilyra', 22, 7.5]][q] || null;
  }
  if (id === 'caminho') return [['erynd', 25.6, 9.2], ['erynd', 36.4, 17.6], ['erynd', 25.6, 9.2]][G.quest('caminho')] || null;
  if (id === 'fragmentos') {
    const q = G.quest('fragmentos');
    if (q === 5) return ['erynd', 25.6, 9.2];
    if (q === 6) return wk === 'vazio' ? ['vazio', 18, 1] : (wk === 'origem' ? ['origem', 15, 9.6] : ['erynd', 22, 7.6]);
    return null;
  }
  return null;
}
function questTarget() {
  const w = G.world; if (!w) return null;
  for (const id of questOrder()) {
    const t = SIDE[id] ? Side.target(id) : questTargetFor(id);
    if (t) return RW(t[0], t[1], t[2]);
  }
  return null;
}

/* =====================================================================
   Conteudo do mundo aberto: missoes secundarias, lojas, lendas (cacadas),
   paginas perdidas e masmorras opcionais.
   ===================================================================== */
Object.assign(ITEMS, {
  elixir_origem: { nome: __L("Elixir da Origem"), tipo: 'consumivel', icon: 'elixir_origem', heal: 150, energyUp: 40, desc: __L("Recupera 150 de vida e 40 de energia.") },
  amuleto_eclipse: { nome: __L("Amuleto do Eclipse"), tipo: 'amuleto', icon: 'amuleto_eclipse', dmg: 0.08, energy: 10, eregen: 0.3, desc: __L("+8% de dano, +10 de energia e energia volta mais rápido.") },
  arco_espinhos: { nome: __L("Arco de Espinhos"), tipo: 'arma', icon: 'arco_espinhos', arma: 'arco', mult: 1.3, desc: __L("Feito com um chifre do Cervo Ancestral. +30% de dano.") },
  martelo_guerra: { nome: __L("Martelo de Guerra"), tipo: 'arma', icon: 'martelo_guerra', arma: 'machado', mult: 1.45, desc: __L("Forjado por Bruna com o ferro que você trouxe. +45% de dano.") },
  cajado_vazio: { nome: __L("Cajado do Vazio"), tipo: 'arma', icon: 'cajado_vazio', arma: 'cajado', mult: 1.55, desc: __L("Escrito com as oito páginas perdidas. +55% de dano.") },
  espada_longa: { nome: __L("Espada Ômega"), tipo: 'arma', icon: 'espada_longa', arma: 'espada', mult: 1.5, desc: __L("Arrancada do Protótipo Ômega. +50% de dano.") },
  adaga_abade: { nome: __L("Adaga do Abade"), tipo: 'arma', icon: 'adaga', arma: 'espada', mult: 1.25, crit: 0.12, desc: __L("Leve e silenciosa. +25% de dano e +12% de crítico.") },
  lanca_cacador: { nome: __L("Lança do Caçador"), tipo: 'arma', icon: 'lanca', arma: 'espada', mult: 1.4, crit: 0.06, desc: __L("Prêmio de quem caçou todas as lendas. +40% de dano, +6% de crítico.") },
  cota_malha: { nome: __L("Cota de Malha"), tipo: 'armadura', icon: 'cota_malha', def: 13, lut: 'kael', desc: __L("Anéis de ferro trançados por Bruna. Defesa alta.") },
  gibao_couro: { nome: __L("Gibão de Couro"), tipo: 'armadura', icon: 'gibao_couro', def: 8, crit: 0.04, desc: __L("Leve e resistente. +4% de crítico.") },
  anel_ferro: { nome: __L("Anel de Ferro"), tipo: 'amuleto', icon: 'anel_ferro', def: 6, dmg: 0.05, desc: __L("+6 de defesa e +5% de dano.") },
  anel_ouro: { nome: __L("Anel do Caçador"), tipo: 'amuleto', icon: 'anel_ouro', dmg: 0.12, crit: 0.1, desc: __L("Prêmio do Mural de Caçadas. +12% de dano e +10% de crítico.") },
  grimorio: { nome: __L("Grimório Vivo"), tipo: 'amuleto', icon: 'diario', bolt: 0.5, energy: 15, desc: __L("Raio Arcano 50% mais forte e +15 de energia.") },
  amuleto_raizes: { nome: __L("Amuleto das Raízes"), tipo: 'amuleto', icon: 'amuleto_vida', regen: 1.2, def: 3, desc: __L("Presente de Lyss. Regenera vida devagar e +3 de defesa.") },
  placa_soldado: { nome: __L("Placa de Identificação"), tipo: 'missao', icon: 'placa_kael', desc: __L("Nomes de soldados de Kael gravados em ferro.") },
  madeira_ancestral: { nome: __L("Chifre Ancestral"), tipo: 'missao', icon: 'madeira_ancestral', desc: __L("Um galho vivo do chifre do Cervo Ancestral. A Caçadora Aren saberia o que fazer com ele.") },
  carta_ossian: { nome: __L("Carta de Ossian"), tipo: 'missao', icon: 'carta_selada', desc: __L("Uma carta lacrada para a Anciã Maelis, em Veyra.") },
});

const L = (base, o) => Object.assign({}, ENEMY_DEFS[base], { spr: base, mini: true, lenda: true, poise: 5, sight: 170, drops: [['ouro_bruto', 0.35]] }, o);
Object.assign(ENEMY_DEFS, {
  lenda_cervo: L('cervo_corrompido', { nome: __L("Cervo Ancestral"), hp: 620, dmg: 24, speed: 62, charge: 250, ecos: 380, scale: 1.45, r: 11 }),
  lenda_matriarca: L('espreitador_velado', { nome: __L("A Matriarca do Pântano"), hp: 950, dmg: 26, ecos: 600, scale: 1.3, r: 13 }),
  lenda_brutamontes: L('cavaleiro_cerco', { nome: __L("Brutamontes de Ferro"), hp: 1150, dmg: 32, ecos: 750, scale: 1.3, r: 14 }),
  lenda_cerbero: L('cao_de_ferro', { nome: __L("Cérbero da Fornalha"), hp: 1000, dmg: 30, speed: 84, lunge: 270, ecos: 850, scale: 1.9, r: 12, bar: 50 }),
  lenda_colosso: L('golem_latao', { nome: __L("Colosso Rúnico"), hp: 1500, dmg: 36, ecos: 1000, scale: 1.3, r: 15 }),
  capataz: Object.assign({}, ENEMY_DEFS.cavaleiro_cerco, { nome: __L("Capataz de Ferro"), spr: 'cavaleiro_cerco', hp: 900, dmg: 30, ecos: 600, scale: 1.15 }),
  abade: Object.assign({}, ENEMY_DEFS.espreitador_velado, { nome: __L("Abade Esquecido"), spr: 'espreitador_velado', hp: 900, ecos: 650, scale: 1.15 }),
  primordial: Object.assign({}, ENEMY_DEFS.guardiao_arquivo, { nome: __L("Guardião Primordial"), spr: 'guardiao_arquivo', hp: 1100, ecos: 800, scale: 1.15 }),
  prototipo: Object.assign({}, ENEMY_DEFS.golem_latao, { nome: __L("Protótipo Ômega"), spr: 'golem_latao', hp: 1300, ecos: 950, scale: 1.15 }),
});

Object.assign(LORE, {
  placa_minas: [__L("Placa enferrujada"), __L("“Minas de Kael — fechadas por ordem da Rainha. Quem entrar responde ao Capataz.”")],
  placa_lab: [__L("Tábua rúnica"), __L("“Laboratório Perdido de Erynd. Experimento Ômega em andamento. NÃO ABRIR.”")],
});
Object.assign(ARRIVAL, {
  bosque: [['', __L("Árvores tão velhas que as raízes formam pontes. Aqui Veyra ainda lembra de ser selvagem.")]],
  pantano: [['', __L("A água é preta e parada. Lanternas apagadas boiam entre as lápides — como se alguém tivesse desistido de procurar.")]],
  campos: [['', __L("Campos inteiros de cinza e lanças quebradas. A última batalha de Kael nunca terminou de verdade.")]],
  fornalha: [['', __L("O chão pulsa com rios de lava. Ao norte, a boca das antigas Minas de Kael respira fumaça.")]],
  cordilheira: [['', __L("Montanhas de cobre e cristal zumbem com a mesma energia das torres de Erynd. Algo enorme se move entre os picos.")]],
});

/* ------------------------------------------------------------ missoes secundarias */
Object.assign(QUESTS, {
  s_ervas: { titulo: __L("Ervas para Lyss"), lateral: true, passos: [__L("Colete 4 Seivas Vivas (dos Brotolhos) para a Curandeira Lyss."), __L("Leve as Seivas Vivas para Lyss, na Vila Raiz."), __L("Concluída.")] },
  s_menires: { titulo: __L("Raízes Doentes"), lateral: true, passos: [__L("Toque os três menires do Bosque das Raízes, ao sul."), __L("Volte à Curandeira Lyss."), __L("Concluída.")] },
  s_cervo: { titulo: __L("O Cervo Ancestral"), lateral: true, passos: [__L("Derrote o Cervo Ancestral, no leste do Bosque das Raízes."), __L("Leve o Chifre Ancestral para a Caçadora Aren."), __L("Concluída.")] },
  s_ferro: { titulo: __L("Ferro e Brasa"), lateral: true, passos: [__L("Consiga 5 Minérios de Ferro (soldados, cães e baús de Kael)."), __L("Entregue o minério à Ferreira Bruna, no acampamento."), __L("Concluída.")] },
  s_soldados: { titulo: __L("Os Desaparecidos"), lateral: true, passos: [__L("Encontre os restos dos 3 soldados perdidos nos Campos de Cinza ({n}/3)."), __L("Leve as placas para Bruna."), __L("Concluída.")] },
  s_minas: { titulo: __L("As Minas Seladas"), lateral: true, passos: [__L("Derrote o Capataz de Ferro no fundo das Minas de Kael."), __L("Concluída.")] },
  s_lanternas: { titulo: __L("Lanternas do Pântano"), lateral: true, passos: [__L("Acenda as 4 lanternas do Pântano dos Esquecidos ({n}/4)."), __L("Fale com o Irmão Ossian."), __L("Concluída.")] },
  s_cripta: { titulo: __L("O Abade Esquecido"), lateral: true, passos: [__L("Derrote o Abade Esquecido no fundo da Cripta do Pântano."), __L("Concluída.")] },
  s_carta: { titulo: __L("Carta para Veyra"), lateral: true, passos: [__L("Leve a carta do Irmão Ossian para a Anciã Maelis, na Vila Raiz."), __L("Volte ao Irmão Ossian, no Pântano."), __L("Concluída.")] },
  s_paginas: { titulo: __L("Páginas Perdidas"), lateral: true, passos: [__L("Encontre as 8 Páginas Perdidas espalhadas pelo mundo ({n}/8)."), __L("Leve as páginas para a Estudante Mira, em Ilyra."), __L("Concluída.")] },
  s_catacumbas: { titulo: __L("As Catacumbas"), lateral: true, passos: [__L("Derrote o Guardião Primordial no fundo das Catacumbas de Ilyra."), __L("Concluída.")] },
  s_automato: { titulo: __L("Peças do Autômato"), lateral: true, passos: [__L("Consiga 4 Cristais Arcanos para a Engenheira Tessa."), __L("Entregue os cristais a Tessa, em Erynd."), __L("Concluída.")] },
  s_laboratorio: { titulo: __L("O Laboratório Perdido"), lateral: true, passos: [__L("Derrote o Protótipo Ômega no Laboratório Perdido (Cordilheira de Cobre)."), __L("Concluída.")] },
  s_cacadas: { titulo: __L("Mural de Caçadas"), lateral: true, passos: [__L("Cace as cinco Lendas do mundo ({n}/5)."), __L("Volte ao Mural de Caçadas, na Vila Raiz, para o prêmio final."), __L("Concluída.")] },
});

const LENDAS = {
  lenda_cervo: { nome: __L("Cervo Ancestral"), onde: __L("Bosque das Raízes (sul de Veyra)"), ecos: 300, alvo: ['bosque', 44.5, 41] },
  lenda_matriarca: { nome: __L("A Matriarca do Pântano"), onde: __L("Pântano dos Esquecidos (sul de Nyth)"), ecos: 450, alvo: ['pantano', 34, 29] },
  lenda_brutamontes: { nome: __L("Brutamontes de Ferro"), onde: __L("Campos de Cinza (sul de Kael)"), ecos: 550, alvo: ['campos', 30, 36] },
  lenda_cerbero: { nome: __L("Cérbero da Fornalha"), onde: __L("Fornalhas do Leste"), ecos: 650, alvo: ['fornalha', 40, 44] },
  lenda_colosso: { nome: __L("Colosso Rúnico"), onde: __L("Cordilheira de Cobre (leste de Erynd)"), ecos: 800, alvo: ['cordilheira', 12, 14] },
};
const PAGINAS = {
  pag_bosque: __L("Antes dos reinos, as árvores de Veyra eram uma só raiz que abraçava a Origem."),
  pag_pantano: __L("Nyth nasceu do que a Origem quis esquecer. Por isso suas sombras têm saudade."),
  pag_campos: __L("Kael jurou nunca recuar. Quando o Eclipse veio, preferiu queimar a fugir."),
  pag_fornalha: __L("A brasa que forjou a coroa de Kael foi tirada do coração da Origem. Ela ainda lembra do calor de lá."),
  pag_cordilheira: __L("Erynd mediu a Origem por trezentos anos e só aprendeu uma coisa: ela também mede a gente."),
  pag_planalto: __L("Os cinco pedestais do Planalto foram erguidos pelo próprio andarilho, antes de partir a Origem."),
  pag_nyth: __L("Um nome lembrado por uma única pessoa ainda é um nome inteiro."),
  pag_kael: __L("O Primeiro Eclipse não apagou o sol. Apagou a vontade de olhar para ele."),
};

const SIDE = {
  s_ervas: { zona: 'floresta', giver: 'lyss', obj: [{ collect: 'seiva_viva', n: 4 }, { talk: 'lyss', take: ['seiva_viva', 4] }], alvo: [['bosque', 28, 30], ['floresta', 37.6, 16]],
    rec: { ecos: 160, itens: [['elixir_origem', 1], ['ervas', 3]] },
    falas: { oferta: [__L("Você parece alguém que não tem medo de Brotolhos."), __L("A seiva deles cura o que as ervas não curam. Preciso de quatro para a vila. Me ajuda?")],
      espera: [__L("Quatro seivas. Os Brotolhos andam pelo bosque ao sul e pela floresta.")], entrega: [__L("Perfeitas! Ainda estão mornas."), __L("Tome — um elixir que preparei com a última seiva que tinha.")] } },
  s_menires: { zona: 'bosque', giver: 'lyss', req: () => G.quest('s_ervas') >= 2, obj: [{ flags: ['menir_1', 'menir_2', 'menir_3'] }, { talk: 'lyss' }], alvo: [null, ['floresta', 37.6, 16]],
    rec: { ecos: 260, itens: [['amuleto_raizes', 1]], frasco: 1 },
    falas: { oferta: [__L("As raízes do bosque estão doentes. Três menires antigos as acalmavam — mas ninguém os toca há anos."), __L("Toque os três menires do Bosque das Raízes. Eles reconhecem a sua marca.")],
      espera: [__L("Os menires ficam no bosque ao sul das ruínas: um a oeste, um no centro e um a leste.")], entrega: [__L("Sinto daqui: as raízes respiraram de novo."), __L("Leve este amuleto. E isto — um frasco a mais. Você vai precisar.")] } },
  s_cervo: { zona: 'bosque', giver: 'aren', obj: [{ kill: 'lenda_cervo' }, { talk: 'aren', take: ['madeira_ancestral', 1] }], alvo: [['bosque', 44.5, 41], ['bosque', 34.6, 36.2]],
    rec: { ecos: 220, itens: [['arco_espinhos', 1]] },
    falas: { oferta: [__L("Shh. Está vendo aquelas marcas? É o Cervo Ancestral. Ele era o guardião do bosque antes do Eclipse."), __L("Agora só destrói. Eu não consigo derrubá-lo sozinha. Você consegue?")],
      espera: [__L("Ele fica na clareira a leste. Cuidado com a investida — ele não para no meio do caminho.")], entrega: [__L("Você conseguiu... Que ele descanse."), __L("Fiz este arco com um galho do chifre dele. Ninguém merece mais do que você.")] } },
  s_ferro: { zona: 'kael', giver: 'bruna', obj: [{ collect: 'minerio_ferro', n: 5 }, { talk: 'bruna', take: ['minerio_ferro', 5] }], alvo: [['campos', 22, 24], ['kael', 31.4, 26.4]],
    rec: { ecos: 180, itens: [['martelo_guerra', 1]] },
    falas: { oferta: [__L("A forja está fria há sete invernos. Mas eu ainda sei bater ferro."), __L("Me traga cinco minérios e eu faço um martelo que nem a Rainha teria.")],
      espera: [__L("Cinco minérios de ferro. Soldados de cinza e cães de ferro sempre carregam algum.")], entrega: [__L("Isso é ferro bom!"), __L("*CLANG* *CLANG* ...Pronto. Cuidado: ele bate mais forte que você imagina.")] } },
  s_soldados: { zona: 'campos', giver: 'bruna', req: () => G.quest('s_ferro') >= 2, obj: [{ flags: ['restos_1', 'restos_2', 'restos_3'] }, { talk: 'bruna', take: ['placa_soldado', 3] }], alvo: [null, ['kael', 31.4, 26.4]],
    rec: { ecos: 320, itens: [['cota_malha', 1]] },
    falas: { oferta: [__L("Meus dois irmãos e um primo marcharam para os Campos de Cinza e não voltaram."), __L("Se encontrar os restos deles, traga as placas de identificação. Eles merecem ser lembrados.")],
      espera: [__L("Os Campos ficam ao sul do acampamento. Procure ossos perto das balistas quebradas.")], entrega: [__L("...Toren. Hald. E o pequeno Ivo."), __L("Obrigada. Fiz esta cota de malha para um deles. Agora ela é sua.")] } },
  s_minas: { zona: 'fornalha', auto: 'minas_kael', obj: [{ kill: 'capataz' }], alvo: [['minas_kael', 24, 9]], rec: { ecos: 400, itens: [['ouro_bruto', 1]] } },
  s_lanternas: { zona: 'pantano', giver: 'ossian', obj: [{ flags: ['lanterna_1', 'lanterna_2', 'lanterna_3', 'lanterna_4'] }, { talk: 'ossian' }], alvo: [null, ['pantano', 23.2, 19.6]],
    rec: { ecos: 300, itens: [['pena_espectral', 2]] },
    falas: { oferta: [__L("As lanternas do pântano guiavam os mortos até a cripta. Alguém as apagou."), __L("Sem luz, eles vagam e atacam quem passa. Acenda as quatro, por favor. A cripta se abrirá.")],
      espera: [__L("Quatro lanternas: duas ao norte, duas ao sul do pântano.")], entrega: [__L("Os mortos encontraram o caminho. Ouço eles agradecendo — ou reclamando. Com os mortos é difícil saber."), __L("A cripta está aberta. O Abade Esquecido ainda está lá embaixo. Tenha cuidado.")] } },
  s_cripta: { zona: 'pantano', auto: 'cripta_pantano', obj: [{ kill: 'abade' }], alvo: [['cripta_pantano', 22, 9]], rec: { ecos: 450, itens: [['elixir_origem', 1]] } },
  s_carta: { zona: 'floresta', giver: 'ossian', req: () => G.quest('s_lanternas') >= 2, give: [['carta_ossian', 1]],
    obj: [{ talk: 'maelis', take: ['carta_ossian', 1] }, { talk: 'ossian' }], alvo: [['floresta', 44, 10.6], ['pantano', 23.2, 19.6]],
    rec: { ecos: 280, itens: [['frasco_energia', 3]] },
    falas: { oferta: [__L("Tenho uma carta para Maelis, de Veyra. Fomos aprendizes juntos, antes do Eclipse."), __L("Os mortos não entregam cartas. Você entregaria?")],
      espera: [__L("Maelis vive na Vila Raiz, na floresta de Veyra, a leste daqui.")], entrega: [__L("Ela respondeu? ...Ela disse que ainda lembra de mim. Isso basta."), __L("Tome. E obrigado.")],
      maelis: [__L("Uma carta de... Ossian? Pelas raízes. Achei que Nyth tinha levado ele."), __L("Diga a ele que eu ainda lembro. Que eu sempre lembrei.")] } },
  s_paginas: { zona: 'ilyra', giver: 'mira', obj: [{ count: 'paginas', n: 8 }, { talk: 'mira' }], alvo: [null, ['ilyra', 25, 28.6]],
    rec: { ecos: 500, itens: [['cajado_vazio', 1]] },
    falas: { oferta: [__L("Oito páginas fugiram da Biblioteca durante o Eclipse. Páginas têm medo, sabia?"), __L("Elas brilham à noite. Se encontrar alguma pelo mundo, pegue para mim!")],
      espera: [__L("As páginas fugiram para todos os reinos: bosques, pântanos, campos, montanhas...")], entrega: [__L("Todas as oito! Agora o livro está completo de novo."), __L("O Odren vai ficar com inveja. Leve isto: um cajado escrito com as palavras dessas páginas.")] } },
  s_catacumbas: { zona: 'ilyra', auto: 'catacumbas', obj: [{ kill: 'primordial' }], alvo: [['catacumbas', 22, 9]], rec: { ecos: 500, itens: [['tinta_memoria', 2]] } },
  s_automato: { zona: 'erynd', giver: 'tessa', obj: [{ collect: 'cristal_arcano', n: 4 }, { talk: 'tessa', take: ['cristal_arcano', 4] }], alvo: [['cordilheira', 27, 30], ['erynd', 27.4, 28.6]],
    rec: { ecos: 350, frasco: 1 },
    falas: { oferta: [__L("Estou consertando um autômato de guarda, mas os cristais dele queimaram."), __L("Quatro Cristais Arcanos resolvem. As sentinelas rúnicas carregam alguns.")],
      espera: [__L("Quatro cristais. Na Cordilheira de Cobre, a leste, eles praticamente brotam do chão.")], entrega: [__L("Encaixam perfeitamente. Ele já está piscando!"), __L("Como agradecimento, aumentei a capacidade do seu frasco. Não pergunte como.")] } },
  s_laboratorio: { zona: 'cordilheira', auto: 'laboratorio', obj: [{ kill: 'prototipo' }], alvo: [['laboratorio', 22, 9]], rec: { ecos: 600, itens: [['ouro_bruto', 1]] } },
  s_cacadas: { zona: 'floresta', obj: [{ count: 'lendas', n: 5 }, { board: true }], alvo: [null, ['floresta', 34.6, 9.0]], rec: { ecos: 600, itens: [['anel_ouro', 1], ['lanca_cacador', 1]] } },
};
const SIDE_NPCS = {
  lyss: { quests: ['s_ervas', 's_menires'], idle: [__L("As raízes estão mais calmas desde que você chegou."), __L("Se se machucar, as ervas da vila ajudam. A seiva ajuda mais.")] },
  aren: { quests: ['s_cervo'], idle: [__L("O bosque está mais quieto agora. Quieto de um jeito bom.")] },
  bruna: { quests: ['s_ferro', 's_soldados'], loja: 'bruna', idle: [__L("A forja voltou a cantar. Precisa de algo?")] },
  ossian: { quests: ['s_lanternas', 's_carta'], idle: [__L("Os mortos dormem melhor com luz. Eu também.")] },
  mira: { quests: ['s_paginas'], idle: [__L("Sabia que tem livros aqui que leem a gente de volta?")] },
  tessa: { quests: ['s_automato'], loja: 'tessa', idle: [__L("Se precisar de peças, eu vendo. Se precisar de conselho, eu cobro.")] },
  pip: { loja: 'pip', idle: [__L("Coisas boas, preços justos. Quase sempre.")] },
  errante: { loja: 'errante', idle: [__L("Ando por todos os reinos. Nenhum deles tem troco.")] },
};
const SHOPS = {
  pip: { nome: __L("Mercador Pip"), itens: [['ervas', 25], ['pao', 15], ['frasco_energia', 60], ['bomba_fogo', 70], ['couro', 30], ['seiva_viva', 45], ['gibao_couro', 220, 1], ['fragmento_frasco', 650, 1]] },
  errante: { nome: __L("Mercador Errante"), itens: [['ervas', 30], ['frasco_energia', 55], ['pergaminho_magia', 120], ['fragmento_sombrio', 80], ['pena_espectral', 140], ['elixir_origem', 300, 2], ['fragmento_frasco', 800, 1]] },
  bruna: { nome: __L("Forja de Bruna"), itens: [['minerio_ferro', 90], ['bomba_fogo', 70], ['pao', 15], ['brasa_eterna', 420, 2], ['cota_malha', 700, 1], ['anel_ferro', 900, 1]] },
  tessa: { nome: __L("Oficina de Tessa"), itens: [['frasco_energia', 50], ['pergaminho_magia', 110], ['cristal_arcano', 160], ['ouro_bruto', 520, 2], ['tinta_memoria', 200]] },
};

const Side = {
  count(id) {
    if (id === 'paginas' || id === 's_paginas') return Object.keys(PAGINAS).filter((k) => G.flags[k]).length;
    if (id === 'lendas' || id === 's_cacadas') return Object.keys(LENDAS).filter((k) => G.flags['morto_' + k]).length;
    if (id === 's_soldados') return ['restos_1', 'restos_2', 'restos_3'].filter((k) => G.flags[k]).length;
    if (id === 's_lanternas') return ['lanterna_1', 'lanterna_2', 'lanterna_3', 'lanterna_4'].filter((k) => G.flags[k]).length;
    return 0;
  },
  objOf(id) { const S = SIDE[id], q = G.quest(id); return S && q >= 0 && q < S.obj.length ? S.obj[q] : null; },
  done(o) {
    if (!o) return false;
    if (o.collect) return G.has(o.collect, o.n || 1);
    if (o.flags) return o.flags.every((f) => G.flags[f]);
    if (o.count) return this.count(o.count) >= o.n;
    if (o.kill) return !!G.flags['morto_' + o.kill];
    return false;
  },
  /* avanca passos automaticos (coletar, flags, contagens, abates) */
  check() {
    for (const id of Object.keys(SIDE)) {
      let guard = 0;
      while (guard++ < 4) {
        const o = this.objOf(id);
        if (!o || o.talk || o.board || !this.done(o)) break;
        const q = G.quest(id);
        if (q + 1 >= SIDE[id].obj.length) { this.complete(id); break; }
        G.setQuest(id, q + 1);
      }
    }
  },
  start(id) {
    const S = SIDE[id];
    G.setQuest(id, 0);
    if (S.give) for (const [it, n] of S.give) G.giveItem(it, n, true);
    this.check();
  },
  complete(id) {
    const S = SIDE[id], r = S.rec || {};
    G.setQuest(id, QUESTS[id].passos.length - 1);
    if (r.ecos) { G.ecos += r.ecos; G.world.text(G.player.x, G.player.y - 34, '+' + r.ecos, 'xp'); Audio2.sfx('ecos'); }
    for (const [it, n] of r.itens || []) G.giveItem(it, n, true);
    if (r.frasco) { G.maxFlasks += r.frasco; G.flasks = G.maxFlasks; G.toast(__L("Frasco da Origem: +1 carga máxima."), 3); }
    Audio2.sfx('levelup'); G.world.addFx('subir_nivel', G.player.x, G.player.y - 24);
    UI.banner(__L("MISSÃO CONCLUÍDA"), QUESTS[id].titulo);
    G.autosave();
  },
  onEvent(kind, id) {
    if (kind === 'miniboss' && LENDAS[id]) this.legendKilled(id);
    setTimeout(() => this.check(), 30);
  },
  onKill() {},
  onEnter(key) {
    for (const [id, S] of Object.entries(SIDE)) if (S.auto === key && G.quest(id) < 0) { G.setQuest(id, 0); UI.toast(__L("Missão descoberta: {0}", QUESTS[id].titulo), 3); }
    this.check();
  },
  leverUse(l) {
    const st = l.d.style;
    if (st === 'menir') { Audio2.sfx('shrine'); G.world.addFx('subir_nivel', l.x, l.y - 20); G.toast(__L("O menir pulsa em verde. ({0}/3)", ['menir_1', 'menir_2', 'menir_3'].filter((k) => G.flags[k]).length), 2.5); }
    else if (st === 'lanterna') { Audio2.sfx('cast'); G.world.addFx('explosao_arcana', l.x, l.y - 20); G.toast(__L("A lanterna acende. ({0}/4)", this.count('s_lanternas')), 2.5); }
    else if (st === 'restos') {
      G.giveItem('placa_soldado', 1, true);
      const n = this.count('s_soldados');
      G.say(__L("Restos de um soldado"), [__L("Uma placa de ferro presa a ossos queimados. O nome ainda dá para ler: TOREN."), __L("Uma placa partida ao meio. Do outro lado, um desenho de criança. HALD."), __L("A menor das placas. IVO, 15 INVERNOS.")][Math.min(2, n - 1)]);
    } else return false;
    this.check();
    return true;
  },
  pageFound(p) {
    G.flags[p.id] = true; Audio2.sfx('shrine');
    const n = this.count('paginas');
    G.say(__L("Página Perdida ({0}/8)", n), PAGINAS[p.id] || '...');
    this.check(); UI.updateTracker(); G.autosave();
  },
  legendKilled(id) {
    if (G.quest('s_cacadas') >= 0 && G.quest('s_cacadas') < 2 && !G.flags['pago_' + id]) {
      G.flags['pago_' + id] = true;
      setTimeout(() => { G.ecos += LENDAS[id].ecos; G.toast(__L("Contrato cumprido: {0} — +{1} ecos.", LENDAS[id].nome, LENDAS[id].ecos), 4); Audio2.sfx('ecos'); }, 1500);
    }
  },
  bountyNew() { return G.quest('s_cacadas') < 0 || (G.quest('s_cacadas') === 1); },
  /* proximo passo de missao que pede para falar com este NPC (entregas) */
  talkStep(npcId) {
    for (const id of Object.keys(SIDE)) { const o = this.objOf(id); if (o && o.talk === npcId) return id; }
    return null;
  },
  available(npcId) {
    const N = SIDE_NPCS[npcId]; if (!N || !N.quests) return null;
    for (const id of N.quests) { const S = SIDE[id]; if (G.quest(id) < 0 && (!S.req || S.req())) return id; }
    return null;
  },
  inProgress(npcId) {
    const N = SIDE_NPCS[npcId]; if (!N || !N.quests) return null;
    for (const id of N.quests) { const q = G.quest(id); if (q >= 0 && q < QUESTS[id].passos.length - 1) return id; }
    return null;
  },
  indicator(npcId) {
    if (this.talkStep(npcId)) { const id = this.talkStep(npcId), o = this.objOf(id); if (!o.take || G.has(o.take[0], o.take[1])) return 'entregar'; }
    if (this.available(npcId)) return 'secundaria';
    return undefined;
  },
  /* entrega numa conversa (inclui NPCs da historia, como Maelis) */
  async deliver(npcId, nome) {
    const id = this.talkStep(npcId); if (!id) return false;
    const S = SIDE[id], o = this.objOf(id);
    if (o.take && !G.has(o.take[0], o.take[1])) return false;
    const lines = npcId === S.giver ? S.falas.entrega : (S.falas[npcId] || [__L("Obrigado.")]);
    for (const l of lines) await say(nome, l);
    if (o.take) G.takeItem(o.take[0], o.take[1]);
    const q = G.quest(id);
    if (q + 1 >= S.obj.length || QUESTS[id].passos.length - 1 <= q + 1) this.complete(id);
    else G.setQuest(id, q + 1);
    this.check();
    return true;
  },
  async talk(npc) {
    const id = npc.id, nome = npc.nome, N = SIDE_NPCS[id] || {};
    if (await this.deliver(id, nome)) return;
    const prog = this.inProgress(id);
    if (prog && SIDE[prog].giver === id) {
      const lines = SIDE[prog].falas.espera;
      await say(nome, lines[0] + (this.count(prog) ? __L(" ({0} até agora)", this.count(prog)) : ''));
    } else {
      const av = this.available(id);
      if (av) {
        const S = SIDE[av];
        for (const l of S.falas.oferta.slice(0, -1)) await say(nome, l);
        const c = await choose(nome, S.falas.oferta[S.falas.oferta.length - 1], [__L("Aceitar"), __L("Agora não")]);
        if (c === 0) { this.start(av); return; }
      } else if (!N.loja) await say(nome, choice(N.idle || ['...']));
    }
    if (N.loja) {
      const c = await choose(nome, choice(N.idle || [__L("Quer dar uma olhada?")]), [__L("Comprar"), __L("Até logo")]);
      if (c === 0) { G.cutscene = false; UI.openShop(N.loja); }
    }
  },
  /* alvo no mapa para uma missao secundaria */
  target(id) {
    const S = SIDE[id], q = G.quest(id); if (!S || q < 0) return null;
    let t = S.alvo && S.alvo[q];
    if (!t) {
      const o = S.obj[q];
      if (o && o.flags) {
        const w = G.world, p = G.player; let best = null, bd = 1e9;
        for (const e of w.ents) if (e instanceof Lever && o.flags.includes(e.id) && !e.on) { const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = ['mundo', e.x / TILE, e.y / TILE]; } }
        return best;
      }
      if (o && o.count === 'paginas') {
        const w = G.world, p = G.player; let best = null, bd = 1e9;
        for (const e of w.ents) if (e instanceof PageNote && !e.dead) { const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = ['mundo', e.x / TILE, e.y / TILE]; } }
        return best;
      }
      if (o && o.count === 'lendas') { const k = Object.keys(LENDAS).find((l) => !G.flags['morto_' + l]); return k ? LENDAS[k].alvo : null; }
      return null;
    }
    return t;
  },
};
function questText(id) { const Q = QUESTS[id], s = G.quest(id); return (Q.passos[Math.max(0, Math.min(s, Q.passos.length - 1))] || '').replace('{n}', Side.count(id)); }


Object.assign(INTERIOR_QUEST, { minas_kael: 's_minas', cripta_pantano: 's_cripta', catacumbas: 's_catacumbas', laboratorio: 's_laboratorio' });
const ZONE_SIDE = { bosque: 1, pantano: 1, campos: 1, fornalha: 1, cordilheira: 1 };
/* ordem das missoes ativas: seguida > regiao atual > fragmentos > principais > secundarias */
function questOrder() {
  const w = G.world, zk = w ? (w.cz ? w.cz.key : w.key) : '', zq = w ? (w.cz ? w.cz.quest : INTERIOR_QUEST[w.key]) : null;
  const act = Object.keys(QUESTS).filter((id) => { const s = G.quest(id); return s >= 0 && s < QUESTS[id].passos.length - 1; });
  const score = (id) => {
    if (G.flags.seguir === id) return 100;
    const S = SIDE[id];
    if (S && (S.zona === zk || S.auto === zk)) return ZONE_SIDE[zk] || S.auto === zk ? 90 : 40;
    if (id === zq) return 80;
    if (id === 'fragmentos') return 60;
    if (!S) return 50;
    return 10;
  };
  return act.sort((a, b) => score(b) - score(a));
}

/* =====================================================================
   Vilas dos oito povos (a beira das estradas): moradores, missoes,
   lojas, equipamentos raros de cada povo e a rotina de passeio dos NPCs.
   ===================================================================== */
Object.assign(ITEMS, {
  espada_seiva: { nome: __L("Espada de Seiva"), tipo: 'arma', icon: 'espada_seiva', arma: 'espada', mult: 1.35, regen: 0.6, raridade: 'rara', desc: __L("Presente dos Raizanos. +35% de dano e regenera vida devagar.") },
  machado_fornalha: { nome: __L("Machado da Fornalha"), tipo: 'arma', icon: 'machado_fornalha', arma: 'machado', mult: 1.6, raridade: 'rara', desc: __L("Forjado pelos Brasados no fogo do Passo. +60% de dano.") },
  lamina_veu: { nome: __L("Lâmina do Véu"), tipo: 'arma', icon: 'lamina_veu', arma: 'espada', mult: 1.3, crit: 0.12, raridade: 'rara', desc: __L("Leve como sombra. +30% de dano e +12% de crítico.") },
  cetro_memoria: { nome: __L("Cetro da Memória"), tipo: 'arma', icon: 'cetro_memoria', arma: 'cajado', mult: 1.5, energy: 12, raridade: 'rara', desc: __L("Escrito pelos Grafos. +50% de dano e +12 de energia.") },
  arco_cobre: { nome: __L("Arco de Cobre"), tipo: 'arma', icon: 'arco_cobre', arma: 'arco', mult: 1.45, raridade: 'rara', desc: __L("Molas de latão dos Despertos. +45% de dano.") },
  capuz_veu: { nome: __L("Capuz da Borda"), tipo: 'armadura', icon: 'capuz_veu', def: 10, crit: 0.06, lut: 'nyth', raridade: 'rara', desc: __L("Costurado pelos Ocos com retalhos de lembranças. Defesa boa e +6% de crítico.") },
  arco_harpia: { nome: __L("Arco da Rajada"), tipo: 'arma', icon: 'arco_harpia', arma: 'arco', mult: 1.4, crit: 0.08, raridade: 'rara', desc: __L("Feito com penas das Alaridas. +40% de dano e +8% de crítico.") },
  capuz_cacador: { nome: __L("Capuz dos Juncos"), tipo: 'armadura', icon: 'capuz_cacador', def: 9, regen: 0.8, lut: 'veyra', raridade: 'rara', desc: __L("Trançado pelos Lamarinos. Defesa boa e regenera vida.") },
});

const POVOS = {
  copas: { povo: __L("Raizanos"), alvo: 'brotolhado', n: 5, item: 'espada_seiva', loja: [['ervas', 22], ['seiva_viva', 40], ['pao', 14], ['couro', 28], ['elixir_origem', 320, 1]],
    titulo: __L("Brotos Roubados"), passo: __L("Derrote 5 Brotolhos que atacam a Vila das Copas ({n}/5)."),
    oferta: [__L("Os Brotolhos eram nossas mudas. O Vazio as fez morder a mão que as plantou."), __L("Derrube cinco deles, andarilho. A seiva que sobrar volta para a terra.")],
    espera: __L("Cinco Brotolhos. O bosque e a floresta estão cheios deles."), entrega: [__L("As raízes agradecem. Eu também."), __L("Esta espada cresceu de um galho nosso. Ela ainda está viva — cuide dela.")],
    lider: [__L("As copas estão mais verdes desde que você passou.")], m1: [__L("Eu vou ser uma árvore bem alta quando crescer!"), __L("Você tem raiz? Não? Que triste.")], m2: [__L("Só corto galho seco. O resto ainda está pensando."), __L("A estrada é segura até a vila. Depois, cuidado.")],
    anciao: [__L("Antes do Eclipse, as Copas iam de Veyra até o mar."), __L("Raizano não esquece: só cresce por cima da lembrança."), __L("Descanse no nosso Lume. Ele é velho, mas ainda acende.")] },
  forja: { povo: __L("Brasados"), alvo: 'cao_de_ferro', n: 5, item: 'machado_fornalha', loja: [['minerio_ferro', 85], ['bomba_fogo', 65], ['brasa_eterna', 400, 2], ['anel_ferro', 850, 1], ['pao', 15]],
    titulo: __L("Cães Soltos"), passo: __L("Derrote 5 Cães de Ferro perto da Forja do Passo ({n}/5)."),
    oferta: [__L("Os Cães de Ferro fugiram das Minas e agora caçam nossos carvoeiros."), __L("Cinco cães. Traga a paz de volta e eu forjo algo digno de você.")],
    espera: __L("Os cães andam pelos Campos de Cinza e pelas Fornalhas."), entrega: [__L("Ouvi o silêncio da estrada. Bom trabalho."), __L("Este machado bebeu da fornalha do Passo. Bate como um trovão.")],
    lider: [__L("A forja não dorme. Nem eu.")], m1: [__L("Mestre Ardan diz que eu só posso bater no ferro quando parar de queimar o nariz.")], m2: [__L("Carvão bom é carvão que não reclama."), __L("Kael caiu, mas o fogo dela ainda passa por aqui.")],
    anciao: [__L("Brasado nasce de uma faísca e morre virando cinza. No meio, trabalha."), __L("Nossa pele aguenta brasa. Nossos corações, nem tanto."), __L("A Rainha das Cinzas era uma de nós, antes da coroa.")] },
  vigilia: { povo: __L("Umbrais"), alvo: 'sombra_errante', n: 6, item: 'lamina_veu', loja: [['fragmento_sombrio', 75], ['pena_espectral', 130], ['ervas', 26], ['frasco_energia', 58]],
    titulo: __L("Sombras Sem Nome"), passo: __L("Dê descanso a 6 Sombras Errantes ({n}/6)."),
    oferta: [__L("Somos sombras que lembram. As Errantes esqueceram tudo — até de que sofrem."), __L("Dê descanso a seis delas. Nós guardaremos o que restar dos nomes.")],
    espera: __L("As Errantes vagam por Nyth, pelo pântano e pelo bosque."), entrega: [__L("Seis nomes voltaram para a nossa chama."), __L("Leve a Lâmina do Véu. Ela corta o que a luz não alcança.")],
    lider: [__L("Eu também esqueci meu nome. Por isso vigio o dos outros.")], m1: [__L("Fale baixo. Os nomes dormem aqui.")], m2: [__L("Às vezes eu lembro de um cheiro de pão. Não sei de quem é.")],
    anciao: [__L("Eu lembro de tudo que os outros esquecem. É pesado."), __L("Nyth não é escuridão. É saudade sem rosto."), __L("A chama sobre nossas cabeças é a última memória que cada um guardou.")] },
  scriptorium: { povo: __L("Grafos"), alvo: 'tomo_animado', n: 4, item: 'cetro_memoria', loja: [['pergaminho_magia', 105], ['tinta_memoria', 190], ['frasco_energia', 52], ['ervas', 26]],
    titulo: __L("Livros Fugitivos"), passo: __L("Recapture 4 Tomos Animados em Ilyra ({n}/4)."),
    oferta: [__L("Os Tomos Animados fugiram da Biblioteca e mordem os leitores."), __L("Recapture quatro. Encadernamos de novo, com carinho e cola.")],
    espera: __L("Os Tomos saltam pelos corredores de Ilyra."), entrega: [__L("Quatro volumes de volta às estantes. Que alívio."), __L("Escrevemos este cetro com a tinta das margens. Ele lembra cada feitiço.")],
    lider: [__L("Toda tinta é memória que aprendeu a ficar parada.")], m1: [__L("Errei uma vírgula e o texto mudou de opinião.")], m2: [__L("Copio o mesmo livro há cem anos. Ele ainda me surpreende.")],
    anciao: [__L("Nós, Grafos, somos escritos. Se alguém apagar a tinta, sumimos."), __L("Ilyra guardava as lembranças do mundo. O Eclipse rasgou as páginas."), __L("Leia devagar. Os livros sentem pressa.")] },
  oficina: { povo: __L("Despertos"), alvo: 'sentinela_runica', n: 4, item: 'arco_cobre', loja: [['frasco_energia', 48], ['cristal_arcano', 150], ['bomba_fogo', 68], ['ouro_bruto', 500, 2]],
    titulo: __L("Sentinelas Loucas"), passo: __L("Desligue 4 Sentinelas Rúnicas ({n}/4)."),
    oferta: [__L("As Sentinelas Rúnicas são nossas primas que nunca acordaram de verdade."), __L("Desligue quatro. Usaremos as peças para despertar outras.")],
    espera: __L("Sentinelas guardam Erynd e a Cordilheira de Cobre."), entrega: [__L("Peças recebidas. Calculando gratidão: muita."), __L("Este arco tem molas de latão. Ele mira antes de você.")],
    lider: [__L("Fui o sétimo a despertar. Ainda estou aprendendo a sonhar.")], m1: [__L("Tic. Tac. Desculpe, é a minha forma de pensar em voz alta.")], m2: [__L("Se eu parar de andar, alguém me dá corda?")],
    anciao: [__L("Erynd nos construiu para medir a Origem. Um dia, medimos a nós mesmos."), __L("Dentro da cúpula de vidro há uma brasa. Ninguém sabe quem a pôs lá."), __L("Despertar é fácil. Difícil é decidir o que fazer acordado.")] },
  borda: { povo: __L("Ocos"), alvo: 'cria_do_vazio', n: 6, item: 'capuz_veu', loja: [['ervas', 24], ['pao', 12], ['bomba_fogo', 72], ['elixir_origem', 300, 1], ['fragmento_frasco', 760, 1]],
    titulo: __L("O Vazio Faminto"), passo: __L("Derrote 6 Crias do Vazio ({n}/6)."),
    oferta: [__L("As Crias do Vazio comeram nossas memórias. Agora vêm buscar as suas."), __L("Derrote seis. Talvez algo do que perdemos volte com o vento.")],
    espera: __L("As Crias aparecem em todo lugar. O Vazio não tem endereço."), entrega: [__L("Eu... lembrei de uma canção. Só um pedaço. Obrigada."), __L("Costuramos este capuz com retalhos de lembranças. Ele protege o que ainda é seu.")],
    lider: [__L("Na Borda ninguém pergunta quem você foi. Só quem você vai ser.")], m1: [__L("Não lembro de onde vim. Gosto de pensar que foi de um lugar bonito.")], m2: [__L("Eu coleciono ecos. Este aqui ri sozinho.")],
    anciao: [__L("Esqueci meu nome, minha casa e meu rosto. Sobrou a vontade de ajudar."), __L("Os Ocos vivem na beira do mundo para não esquecer mais ninguém."), __L("Se um dia você esquecer quem é, venha. Aqui tem lugar.")] },
  ninhos: { povo: __L("Alaridas"), alvo: 'harpia_cobre', n: 3, item: 'arco_harpia', loja: [['frasco_energia', 50], ['couro', 30], ['pena_espectral', 135], ['ervas', 25]],
    titulo: __L("Primas Selvagens"), passo: __L("Acalme 3 Harpias de Cobre ({n}/3)."),
    oferta: [__L("As Harpias de Cobre eram Alaridas. O Eclipse as deixou só com as garras."), __L("Acalme três. Elas merecem voar em paz.")],
    espera: __L("As Harpias planam pela Cordilheira de Cobre e por Erynd."), entrega: [__L("O céu ficou mais leve."), __L("Fizemos este arco com penas que caíram no último voo delas.")],
    lider: [__L("Daqui de cima, os cinco reinos parecem um só.")], m1: [__L("Um dia eu vou voar até a lua! Ou até o próximo galho.")], m2: [__L("Vigio o vento. Ele traz notícia e traz briga.")],
    anciao: [__L("O vento sopra de Erynd para Kael desde antes da Origem se partir."), __L("Alarida que não canta esquece como voar."), __L("Olhe o céu à noite: as estrelas também estão com saudade.")] },
  palafitas: { povo: __L("Lamarinos"), alvo: 'fogo_fatuo', n: 3, item: 'capuz_cacador', loja: [['ervas', 20], ['seiva_viva', 42], ['pao', 12], ['frasco_energia', 55]],
    titulo: __L("Luzes Enganosas"), passo: __L("Apague 3 Fogos-Fátuos do pântano ({n}/3)."),
    oferta: [__L("Os Fogos-Fátuos atraem nossos pescadores para a água funda."), __L("Apague três. A rede volta cheia quando as luzes falsas somem.")],
    espera: __L("Os Fogos-Fátuos flutuam pelo Pântano dos Esquecidos."), entrega: [__L("As águas estão calmas de novo."), __L("Trançamos este capuz com juncos do fundo. Ele cura devagar, como a maré.")],
    lider: [__L("A água lembra de tudo. Por isso ela é tão pesada.")], m1: [__L("Peixe bom morde de manhã. Peixe esperto, nunca.")], m2: [__L("Eu sei prender a respiração por um dia inteiro! Quase.")],
    anciao: [__L("Os Lamarinos moram entre a terra e a água. Nem lá, nem cá."), __L("O pântano não é triste. Ele só fala devagar."), __L("Se alguém se afogar em saudade, nós puxamos de volta.")] },
};

for (const [vid, P] of Object.entries(POVOS)) {
  const q = 's_' + vid, lid = vid + '_lider';
  QUESTS[q] = { titulo: P.titulo, lateral: true, passos: [P.passo, '', __L("Concluída.")] };
  SIDE[q] = { zona: POVOS_ZONA(vid), giver: lid, obj: [{ mata: P.alvo, n: P.n }, { talk: lid }], alvo: [null, null], rec: { ecos: 240 + P.n * 30, itens: [[P.item, 1]] },
    falas: { oferta: P.oferta, espera: [P.espera], entrega: P.entrega } };
  SIDE_NPCS[lid] = { quests: [q], idle: P.lider };
  SIDE_NPCS[vid + '_morador1'] = { idle: P.m1 };
  SIDE_NPCS[vid + '_morador2'] = { idle: P.m2 };
  SIDE_NPCS[vid + '_anciao'] = { idle: P.anciao };
  SIDE_NPCS[vid + '_mercador'] = { loja: 'p_' + vid, idle: [] };
  SHOPS['p_' + vid] = { nome: __L("Loja dos {0}", P.povo), itens: P.loja };
}
function POVOS_ZONA(vid) { const l = MAPS.mundo.locais.find((x) => x.id === 'vila_' + vid); return l ? l.zona : 'floresta'; }
/* nome do lider no passo "Volte a ..." e do povo na fala do mercador (montados aqui para traduzir inteiros) */
for (const [vid, P] of Object.entries(POVOS)) {
  const e = MAPS.mundo.ents.find((x) => x.t === 'npc' && x.id === vid + '_lider');
  QUESTS['s_' + vid].passos[1] = __L("Volte a {0}, na {1}.", e ? e.name : vid, (MAPS.mundo.locais.find((x) => x.id === 'vila_' + vid) || { nome: '' }).nome);
  SIDE_NPCS[vid + '_mercador'].idle = [__L("Bem-vindo à loja dos {0}. Quem ajuda a vila paga menos... em sorrisos.", P.povo)];
  if (e) SIDE['s_' + vid].alvo[1] = ['mundo', e.x, e.y];
}

/* objetivo novo: derrotar N inimigos de um tipo (conta a partir de quando a missao comeca) */
const _mortos = (k) => (G.bestiario && G.bestiario[k] ? G.bestiario[k].mortos : 0);
const _sDone = Side.done.bind(Side), _sCount = Side.count.bind(Side), _sStart = Side.start.bind(Side);
Side.done = function (o) {
  if (o && o.mata) { const id = Object.keys(SIDE).find((k) => SIDE[k].obj[0] === o); return id ? this.count(id) >= o.n : false; }
  return _sDone(o);
};
Side.count = function (id) {
  const S = SIDE[id], o = S && S.obj[0];
  if (o && o.mata) return Math.min(o.n, Math.max(0, _mortos(o.mata) - ((G.qprog && G.qprog['m_' + id]) || 0)));
  return _sCount(id);
};
Side.start = function (id) {
  const o = SIDE[id] && SIDE[id].obj[0];
  if (o && o.mata) { G.qprog = G.qprog || {}; G.qprog['m_' + id] = _mortos(o.mata); }
  _sStart(id);
};
Side.onKill = function () { setTimeout(() => { if (G.state === 'play') { this.check(); UI.updateTracker(); } }, 0); };

/* moradores passeiam perto de casa e param para olhar o heroi */
const _npcUpd = NPC.prototype.update;
NPC.prototype.update = function (dt) {
  if (!this.d.vaga || this.cineMove || G.cine) return _npcUpd.call(this, dt);
  this.t += dt;
  const p = G.player, w = G.world;
  if (this.hx === undefined) { this.hx = this.x; this.hy = this.y; this.wt = Math.random() * 3; this.col = w.colliders.find((c) => c.owner === this); }
  if (p && (G.cutscene || dist(p.x, p.y, this.x, this.y) < 46)) { this.moving = false; if (p) this.dir = dirOf(p.x - this.x, p.y - this.y, this.dir); return; }
  if (!this.alvo) {
    this.moving = false;
    if ((this.wt -= dt) <= 0) {
      const a = Math.random() * 6.283, r = Math.random() * this.d.vaga * TILE;
      this.alvo = { x: this.hx + Math.cos(a) * r, y: this.hy + Math.sin(a) * r * 0.7 };
    }
    return;
  }
  const dx = this.alvo.x - this.x, dy = this.alvo.y - this.y, d = Math.hypot(dx, dy), sp = 22;
  if (d < 2 || (this.moving && this.travou > 0.6)) { this.alvo = null; this.wt = 1.5 + Math.random() * 3.5; this.travou = 0; this.moving = false; return; }
  const x0 = this.x, y0 = this.y;
  w.move(this, dx / d * sp * dt, dy / d * sp * dt, SOLID_WALL | SOLID_LIQ);
  this.travou = Math.hypot(this.x - x0, this.y - y0) < sp * dt * 0.3 ? (this.travou || 0) + dt : 0;
  this.moving = true; this.dir = dirOf(dx, dy, this.dir);
  if (this.col) moveCollider(w, this.col, this.x, this.y - 2);
};

/* ===================================================================== segunda missao de cada vila (corrente entre as vilas) */
Object.assign(ITEMS, {
  semente_copas: { nome: __L("Semente das Copas"), tipo: 'missao', icon: 'seiva_viva', desc: __L("Uma semente morna dos Raizanos, para a Mãe Oca, na Borda.") },
  lingote_brasado: { nome: __L("Lingote Brasado"), tipo: 'missao', icon: 'minerio_ferro', desc: __L("Ferro do Passo, ainda quente, para os Despertos.") },
  lista_nomes: { nome: __L("Lista de Nomes"), tipo: 'missao', icon: 'pagina_em_branco', desc: __L("Nomes lembrados pelos Umbrais, para os Grafos escreverem.") },
  engrenagem_desperta: { nome: __L("Engrenagem Desperta"), tipo: 'missao', icon: 'cristal_arcano', desc: __L("Uma peça que pensa sozinha, para os Ninhos do Vento.") },
  pena_alarida: { nome: __L("Pena de Vento"), tipo: 'missao', icon: 'pena_espectral', desc: __L("Uma pena que nunca cai, para os Lamarinos.") },
  coroa_povos: { nome: __L("Coroa dos Oito Povos"), tipo: 'amuleto', icon: 'coroa_partida', dmg: 0.15, def: 8, regen: 0.6, raridade: 'lendaria', desc: __L("Feita pelas oito vilas juntas. +15% de dano, +8 de defesa e regenera vida.") },
  coracao_memorias: { nome: __L("Coração das Memórias"), tipo: 'amuleto', icon: 'sino_memoria', energy: 25, eregen: 0.5, crit: 0.08, raridade: 'lendaria', desc: __L("Trinta memórias perdidas batendo juntas. +25 de energia, energia volta rápido e +8% de crítico.") },
  lamina_ciclo: { nome: __L("Lâmina do Segundo Ciclo"), tipo: 'arma', icon: 'espada_brasada', arma: 'espada', mult: 1.9, crit: 0.1, raridade: 'lendaria', desc: __L("Só quem venceu a Origem duas vezes pode erguê-la. +90% de dano e +10% de crítico.") },
});
const CORRENTE = {
  copas: { titulo: __L("Sementes para a Borda"), item: 'semente_copas', para: 'borda_lider', rec: [['elixir_origem', 2]],
    passo: __L("Leve a Semente das Copas para a Mãe Oca, na Borda."),
    oferta: [__L("Os Ocos perderam até a lembrança de como plantar."), __L("Leve esta semente para a Mãe Oca, na Borda. Ela vai saber o que fazer — ou vai aprender.")],
    espera: __L("A Borda fica na estrada entre o Planalto e Erynd."), entrega: [__L("Ela plantou? Então a Borda vai ter sombra um dia."), __L("Tome. Elixires da nossa melhor seiva.")],
    alvo: [__L("Uma semente... eu lembro do cheiro de terra molhada!"), __L("Diga aos Raizanos que a Borda vai florir.")] },
  forja: { titulo: __L("Ferro para a Oficina"), item: 'lingote_brasado', para: 'oficina_lider', rec: [['fragmento_frasco', 1]],
    passo: __L("Leve o Lingote Brasado para Engrenagem Sete, na Oficina dos Despertos."),
    oferta: [__L("Os Despertos pediram ferro bom. O nosso é o melhor."), __L("Leve este lingote até a Oficina, na estrada entre Erynd e Kael.")],
    espera: __L("A Oficina dos Despertos fica no passo entre Erynd e Kael."), entrega: [__L("Eles gostaram? Claro que gostaram."), __L("Fique com este fragmento. Faz seu frasco aguentar mais.")],
    alvo: [__L("Ferro brasado! Temperatura ideal. Calculando alegria: transbordando."), __L("Agradeça aos Brasados por mim. Em binário, se possível.")] },
  vigilia: { titulo: __L("Nomes para o Scriptorium"), item: 'lista_nomes', para: 'scriptorium_lider', rec: [['pena_espectral', 2], ['elixir_origem', 1]],
    passo: __L("Leve a Lista de Nomes ao Escriba-Mor Tinteiro, no Scriptorium."),
    oferta: [__L("Lembramos de nomes que ninguém mais lembra. Mas memória de sombra se apaga."), __L("Leve esta lista aos Grafos. Escritos, os nomes não somem mais.")],
    espera: __L("O Scriptorium fica na encosta entre Ilyra e Nyth."), entrega: [__L("Escritos para sempre. Obrigado, andarilho."), __L("Leve isto. Penas de quem já foi embora em paz.")],
    alvo: [__L("Nomes! Nomes de verdade, que ninguém escreveu ainda!"), __L("Vou copiar cada um três vezes. Diga aos Umbrais que estão salvos.")] },
  scriptorium: { titulo: __L("Tinta Rebelde"), mata: 'espectro_tinta', n: 4, rec: [['tinta_memoria', 2], ['elixir_origem', 1]],
    passo: __L("Apague 4 Espectros de Tinta em Ilyra ({n}/4)."),
    oferta: [__L("Parte da nossa tinta fugiu e virou espectro. Ela escreve coisas tristes nas paredes."), __L("Apague quatro Espectros de Tinta. Nós reescrevemos o resto.")],
    espera: __L("Os Espectros de Tinta vagam pela Biblioteca de Ilyra."), entrega: [__L("As paredes estão limpas. E as frases tristes viraram poemas."), __L("Tome esta tinta. Ela lembra do que você escrever.")] },
  oficina: { titulo: __L("Peças para os Ninhos"), item: 'engrenagem_desperta', para: 'ninhos_lider', rec: [['ouro_bruto', 1], ['frasco_energia', 3]],
    passo: __L("Leve a Engrenagem Desperta para a Matriarca Pena-Alta, nos Ninhos do Vento."),
    oferta: [__L("As Alaridas querem um sino que toque com o vento. Fizemos a peça principal."), __L("Leve até os Ninhos do Vento, no alto entre Erynd e a Cordilheira.")],
    espera: __L("Os Ninhos ficam na subida entre Erynd e a Cordilheira de Cobre."), entrega: [__L("Elas cantaram junto com o sino? Registrado como sucesso."), __L("Recompensa calculada: ouro e energia.")],
    alvo: [__L("O sino do vento! Agora os filhotes nunca se perdem no céu."), __L("Diga aos Despertos que eles também sabem cantar.")] },
  borda: { titulo: __L("Baús Famintos"), mata: 'mimico_oco', n: 3, rec: [['elixir_origem', 2], ['bomba_fogo', 3]],
    passo: __L("Derrote 3 Mímicos Ocos ({n}/3)."),
    oferta: [__L("Os Mímicos se parecem conosco: ocos por dentro. Mas eles comem quem abre."), __L("Derrote três. Ninguém merece ser engolido por um baú.")],
    espera: __L("Os Mímicos se escondem em Nyth e no Pântano. Desconfie de baús."), entrega: [__L("Três baús a menos no mundo. Três sustos a menos."), __L("Isto aqui achamos dentro deles. É seu.")] },
  ninhos: { titulo: __L("Pena para as Palafitas"), item: 'pena_alarida', para: 'palafitas_lider', rec: [['elixir_origem', 1], ['fragmento_frasco', 1]],
    passo: __L("Leve a Pena de Vento para o Velho Lodo, nas Palafitas dos Juncos."),
    oferta: [__L("Os Lamarinos nunca viram o céu de perto."), __L("Leve esta pena ao Velho Lodo. Quem segura uma pena de vento sonha que voa.")],
    espera: __L("As Palafitas ficam na trilha entre o Pântano e o Bosque."), entrega: [__L("Ele sonhou que voava? Então valeu a viagem."), __L("Fique com isto. O vento devolve o que leva.")],
    alvo: [__L("Uma pena que não cai... Então é assim o céu."), __L("Hoje à noite eu vou sonhar alto. Agradeça às Alaridas.")] },
  palafitas: { titulo: __L("Cascos no Caminho"), mata: 'tartaruga_bastiao', n: 2, rec: [['elixir_origem', 2], ['ouro_bruto', 1]],
    passo: __L("Derrote 2 Tartarugas-Bastião do pântano ({n}/2)."),
    oferta: [__L("Duas Tartarugas-Bastião fecharam nosso canal de pesca."), __L("Vire elas de barriga para cima. É o único jeito.")],
    espera: __L("Golpes pesados viram as Tartarugas. Depois, é só bater."), entrega: [__L("O canal está livre! Hoje tem peixe para todo mundo."), __L("Tome. Achamos no fundo do canal.")] },
};
for (const [vid, C] of Object.entries(CORRENTE)) {
  const q = 's_' + vid + '2', lid = vid + '_lider';
  const obj = C.mata ? [{ mata: C.mata, n: C.n }, { talk: lid }] : [{ talk: C.para, take: [C.item, 1] }, { talk: lid }];
  const falas = { oferta: C.oferta, espera: [C.espera], entrega: C.entrega };
  if (C.para) falas[C.para] = C.alvo;
  QUESTS[q] = { titulo: C.titulo, lateral: true, passos: [C.passo, QUESTS['s_' + vid].passos[1], __L("Concluída.")] };
  SIDE[q] = { zona: POVOS_ZONA(vid), giver: lid, req: () => G.quest('s_' + vid) >= 2, give: C.item ? [[C.item, 1]] : null, obj, alvo: [null, SIDE['s_' + vid].alvo[1]],
    rec: { ecos: 420, itens: C.rec }, falas };
  if (C.para) { const e = MAPS.mundo.ents.find((x) => x.t === 'npc' && x.id === C.para); if (e) SIDE[q].alvo[0] = ['mundo', e.x, e.y]; }
  SIDE_NPCS[lid].quests.push(q);
}
/* as 16 missoes das vilas completas: presente das oito vilas */
const _sComplete = Side.complete.bind(Side);
Side.complete = function (id) {
  _sComplete(id);
  const todas = Object.keys(POVOS).every((v) => [`s_${v}`, `s_${v}2`].every((q) => G.quest(q) >= QUESTS[q].passos.length - 1));
  if (todas && !G.inv.coroa_povos) setTimeout(() => { G.giveItem('coroa_povos', 1, true); UI.banner(__L("OS OITO POVOS AGRADECEM"), __L("Coroa dos Oito Povos")); }, 2600);
};

/* ===================================================================== Memorias Perdidas (30 colecionaveis) */
const MEMORIAS = [
  __L("Uma criança rindo embaixo de uma árvore que já não existe."), __L("O cheiro de pão saindo do forno de uma vila sem nome."), __L("Duas mãos segurando a mesma lanterna."),
  __L("Um juramento feito em voz baixa, antes de uma batalha."), __L("A primeira neve vista por alguém de Kael."), __L("Uma canção de ninar em uma língua esquecida."),
  __L("Um mapa desenhado na areia, apagado pela maré."), __L("O som de passos voltando para casa."), __L("Um nome escrito num muro, com giz."),
  __L("Uma carta que nunca foi enviada."), __L("O brilho da Origem visto do alto de uma torre."), __L("Um velho ensinando um menino a pescar."),
  __L("Uma promessa: “eu volto antes do inverno”."), __L("Uma flor guardada entre as páginas de um livro."), __L("O primeiro voo de uma Alarida."),
  __L("Uma forja acesa no meio da noite, para aquecer alguém."), __L("Um abraço que durou mais do que devia."), __L("Um sino tocando para ninguém."),
  __L("A última frase de um livro que ninguém terminou."), __L("Uma sombra que lembrou o próprio nome por um segundo."), __L("O silêncio depois de uma tempestade."),
  __L("Um autômato olhando o pôr do sol pela primeira vez."), __L("Um barco de papel descendo o rio."), __L("Uma coroa colocada no chão, por vontade própria."),
  __L("Uma porta deixada aberta para quem chegar tarde."), __L("Um andarilho com uma marca no braço, sorrindo."), __L("Cinco crianças de cinco reinos brincando juntas."),
  __L("Uma vela que não apagou com o vento."), __L("Alguém dizendo “obrigado” para uma árvore."), __L("Você mesmo, antes do Eclipse — e era feliz."),
];
class Memoria extends Ent {
  constructor(d) { super(d); this.id = d.id; this.t = Math.random() * 6; this.r = 6; }
  update(dt) {
    this.t += dt;
    const p = G.player;
    if (p && !p.dead && !this.dead && dist(p.x, p.y, this.x, this.y - 6) < 15) this.pegar();
  }
  pegar() {
    this.dead = true; G.flags[this.id] = true;
    const n = Object.keys(G.flags).filter((k) => /^mem_\d+$/.test(k)).length, i = (parseInt(this.id.slice(4), 10) - 1) % MEMORIAS.length;
    Audio2.sfx('shrine'); G.world.addFx('subir_nivel', this.x, this.y - 10);
    UI.toast(__L("Memória Perdida ({0}/30): {1}", n, MEMORIAS[i]), 4.5);
    const P = { 10: [300, [['fragmento_frasco', 1]]], 20: [600, [['elixir_origem', 3]]], 30: [1000, [['coracao_memorias', 1]]] }[n];
    if (P) setTimeout(() => { G.ecos += P[0]; for (const [it, q] of P[1]) G.giveItem(it, q, true); UI.banner(__L("{0} MEMÓRIAS", (n)), n === 30 ? __L("Todas lembradas.") : __L("Algo voltou com elas.")); }, 1200);
    G.autosave();
  }
  draw(cx, cy) {
    const x = this.x - cx, y = this.y - cy - 10 + Math.sin(this.t * 2) * 2.5;
    drawShadow(x, this.y - cy, 3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = Ambiente.brilho('#bfe6ff', 5); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(this.t * 3); ctx.drawImage(g, Math.round(x - 10), Math.round(y - 10));
    ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
  }
  get light() { return [30, '#bfe6ff']; }
}


/* =====================================================================
   Recursos no estilo Zelda: ferramentas (bombas e gancho), grutas secretas,
   pedacos de coracao, mato cortavel e quebra-cabecas de masmorra
   (chave pequena, chave mestra, bloco e placa, cristal atras de grades, mapa).
   ===================================================================== */
const DG_NOMES = { minas_kael: __L("Minas de Kael"), cripta_pantano: __L("Cripta do Pântano"), catacumbas: __L("Catacumbas de Ilyra"), laboratorio: __L("Laboratório Perdido") };

/* ------------------------------------------------------------ icones desenhados em codigo */
(function () {
  const mk = (n, rows, pal) => {
    const w = rows[0].length, hh = rows.length;
    for (const [sz, pre] of [[32, 'ic/'], [16, 'ic16/']]) {
      const c = document.createElement('canvas'); c.width = sz; c.height = sz;
      const g = c.getContext('2d'), k = sz >= 32 ? 2 : 1, ox = Math.floor((sz - w * k) / 2), oy = Math.floor((sz - hh * k) / 2);
      rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(ox + x * k, oy + y * k, k, k); } }));
      ASSETS.img[pre + n] = c.toDataURL();
    }
  };
  const HEART = ['..XXX...XXX..', '.XRRRX.XRRRX.', 'XRWWRRXRRRRDX', 'XRWRRRRRRRRDX', 'XRRRRRRRRRRDX', 'XRRRRRRRRRDDX',
    '.XRRRRRRRRDX.', '..XRRRRRRDX..', '...XRRRRDX...', '....XRRDX....', '.....XDX.....', '......X......'];
  const P = { X: '#2a0c14', R: '#e8344c', W: '#ffd6dc', D: '#a0182e', o: '#4a2230', Y: '#f3d36b' };
  mk('coracao', HEART, P);
  mk('peca_coracao', HEART.map((r, y) => [...r].map((ch, x) => ('RWD'.includes(ch) && (x >= 6 || y >= 6) ? 'o' : ch)).join('')), P);
  mk('gancho', ['...........KK.', '..........KGGK', '.........KGKGK', '........CKGGK.', '.......C..KK..', '......C.......', '.....C........',
    '....C.........', '...KK.........', '..KBBK........', '.KBWBK........', '.KBBK.........', 'KBBK..........', '.KK...........'],
  { K: '#1e1e28', G: '#dfe4ee', C: '#9aa0b0', B: '#6b4224', W: '#c08a52' });
}());

Object.assign(ITEMS, {
  bolsa_bombas: { nome: __L("Bolsa de Bombas"), tipo: 'ferramenta', icon: 'bomba_fogo', fanfarra: true, desc: __L("Ferramenta (tecla R ou botão de ferramenta): arremessa Bombas de Fogo. Rochas rachadas escondem grutas secretas!") },
  gancho: { nome: __L("Gancho de Corrente"), tipo: 'ferramenta', icon: 'gancho', fanfarra: true, desc: __L("Ferramenta (tecla R): prende nos postes de gancho e puxa você por cima da água. Também atordoa inimigos e puxa itens.") },
  peca_coracao: { nome: __L("Pedaço de Coração"), tipo: 'missao', icon: 'peca_coracao', fanfarra: true, desc: __L("Junte 4 pedaços para formar um Recipiente de Vida (+10 de vida máxima).") },
  recipiente_vida: { nome: __L("Recipiente de Vida"), tipo: 'missao', icon: 'coracao', fanfarra: true, desc: __L("+10 de vida máxima para sempre.") },
});
for (const [k, n] of Object.entries(DG_NOMES)) {
  ITEMS['chave_' + k] = { nome: __L("Chave Pequena"), tipo: 'missao', icon: 'chave_comum', fanfarra: true, desc: __L("Abre uma porta trancada em {0}.", n) };
  ITEMS['mestra_' + k] = { nome: __L("Chave Mestra"), tipo: 'missao', icon: 'chave_osso', fanfarra: true, desc: __L("Abre a porta do guardião em {0}.", n) };
  ITEMS['mapa_' + k] = { nome: __L("Mapa da Masmorra"), tipo: 'missao', icon: 'mapa_antigo', fanfarra: true, desc: __L("Revela todas as salas de {0}.", n) };
}
SHOPS.pip.itens.splice(6, 0, ['bolsa_bombas', 250, 1]);
SHOPS.errante.itens.push(['peca_coracao', 1200, 1]);
SIDE.s_paginas.rec.itens.push(['peca_coracao', 1]);
SIDE.s_cacadas.rec.itens.push(['peca_coracao', 1]);

/* sons novos */
(function () {
  const base = Audio2.sfx;
  Audio2.sfx = function (name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (name === 'fanfarra') {
      [67, 71, 74, 79].forEach((n, i) => this.tone(440 * Math.pow(2, (n - 69) / 12), 0.16, 'square', 0.05, null, t + i * 0.11));
      [79, 83, 86].forEach((n) => this.tone(440 * Math.pow(2, (n - 69) / 12), 1.1, 'triangle', 0.07, null, t + 0.46, null, 0.02));
      this.tone(98, 1.1, 'sine', 0.12, null, t + 0.46);
    } else if (name === 'segredo') {
      [72, 76, 79, 84, 88, 91].forEach((n, i) => this.tone(440 * Math.pow(2, (n - 69) / 12), 0.28, 'sine', 0.07, null, t + i * 0.085));
    } else if (name === 'corrente') {
      for (let i = 0; i < 5; i++) this.noiseHit(0.03, 4200, 0.06, 4, t + i * 0.03, 'bandpass');
    } else if (name === 'empurrar') {
      this.noiseHit(0.22, 220, 0.25, 0.8, t, 'lowpass'); this.tone(70, 0.2, 'sawtooth', 0.04, null, t, 55);
    } else return base.call(this, name);
  };
}());

/* ------------------------------------------------------------ utilidades */
function moveCollider(w, c, nx, ny) {
  const bounds = (cc) => (cc.r !== undefined ? [cc.x - cc.r, cc.y - cc.r, cc.x + cc.r, cc.y + cc.r] : [cc.x, cc.y, cc.x + cc.w, cc.y + cc.h]);
  let b = bounds(c);
  for (let gy = Math.floor(b[1] / 64); gy <= Math.floor(b[3] / 64); gy++) for (let gx = Math.floor(b[0] / 64); gx <= Math.floor(b[2] / 64); gx++) {
    const cell = w.cgrid.get(gx + gy * 4096); if (cell) { const i = cell.indexOf(c); if (i >= 0) cell.splice(i, 1); }
  }
  c.x = nx; c.y = ny; b = bounds(c);
  for (let gy = Math.floor(b[1] / 64); gy <= Math.floor(b[3] / 64); gy++) for (let gx = Math.floor(b[0] / 64); gx <= Math.floor(b[2] / 64); gx++) {
    const k = gx + gy * 4096; let cell = w.cgrid.get(k); if (!cell) { cell = []; w.cgrid.set(k, cell); } cell.push(c);
  }
}
function freeSpotNear(x, y, r) {
  const w = G.world;
  if (!w.hits(x, y, r, SOLID_WALL | SOLID_LIQ, G.player)) return [x, y];
  for (let rad = 4; rad < 64; rad += 4) for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const nx = x + Math.cos(a) * rad, ny = y + Math.sin(a) * rad;
    if (!w.hits(nx, ny, r, SOLID_WALL | SOLID_LIQ, G.player)) return [nx, ny];
  }
  return [x, y];
}

const Zelda = {
  tools() { return ['bolsa_bombas', 'gancho'].filter((t) => G.has(t)); },
  tool() { const t = G.equip.ferramenta; return t && G.has(t) ? t : this.tools()[0] || null; },
  onItem(id) {
    const it = ITEMS[id]; if (!it) return;
    if (it.tipo === 'ferramenta' && !G.equip.ferramenta) G.equip.ferramenta = id;
    if (id === 'bolsa_bombas' && (G.inv.bomba_fogo || 0) < 5) G.inv.bomba_fogo = 5;
    if (id === 'peca_coracao' && (G.inv.peca_coracao || 0) >= 4) { G.takeItem('peca_coracao', 4); setTimeout(() => G.giveItem('recipiente_vida', 1, true), 60); }
    if (id === 'recipiente_vida' && G.player) setTimeout(() => { G.player.hp = G.stats().maxHp; }, 50);
    if (id.startsWith('mapa_') && G.world && G.world.key === id.slice(5)) G.world.explored.fill(1);
  },
  onLoad(w) { if (G.has('mapa_' + w.key)) w.explored.fill(1); },
  hearts() { return (G.inv.recipiente_vida || 0) * 4 + (G.inv.peca_coracao || 0); },
  /* ------------------------------------------------------------ usar ferramenta */
  use(p) {
    const t = this.tool();
    if (!t) { G.toast(__L("Você ainda não tem ferramentas. Procure nas masmorras e com os mercadores."), 2.5); Audio2.sfx('deny'); return false; }
    if (t === 'bolsa_bombas') {
      if (!G.has('bomba_fogo')) { G.toast(__L("Sem bombas! Mercadores vendem e baús guardam algumas."), 2); Audio2.sfx('deny'); return false; }
      G.takeItem('bomba_fogo', 1);
      const [mx, my, mm] = Input.moveVec();
      if (mm > 0.3) p.dir = dirOf(mx, my, p.dir);
      const a = DIR_ANG[p.dir];
      G.world.ents.push(new Bomb(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 6, Math.cos(a) * 120, Math.sin(a) * 90));
      p.setState('tool', 'interact'); Audio2.sfx('swing');
      return true;
    }
    if (t === 'gancho') {
      const w = G.world, [mx, my, mm] = Input.moveVec();
      const ref = mm > 0.3 ? Math.atan2(my, mx) : DIR_ANG[p.dir];
      let best = null, bs = 1e9;
      for (const e of w.ents) {
        if (!(e instanceof HookPost) && !(e instanceof Chest && e.d.gancho)) continue;
        const d = dist(p.x, p.y, e.x, e.y); if (d < 24 || d > 150) continue;
        const da = Math.abs(angDiff(ref, Math.atan2(e.y - p.y, e.x - p.x)));
        const sc = d + da * 90; if (sc < bs) { bs = sc; best = e; }
      }
      let ang;
      if (best) ang = Math.atan2(best.y - 10 - p.y + 8, best.x - p.x);
      else { p.aimAt(150); ang = p.aim; }
      p.dir = dirOf(Math.cos(ang), Math.sin(ang), p.dir);
      p.setState('hook', 'interact');
      p.hookE = new HookShot(p, ang, best);
      w.ents.push(p.hookE); Audio2.sfx('corrente');
      return true;
    }
    return false;
  },
  /* estados do jogador ligados as ferramentas */
  state(p, dt) {
    if (p.state === 'tool') { if (p.t > 0.28) p.setState('idle'); return; }
    if (p.state === 'hook') { if (!p.hookE || p.hookE.remove) p.setState('idle'); return; }
    if (p.state === 'pull') {
      const tg = p.pullTo, d = dist(p.x, p.y, tg.x, tg.y);
      p.iframes = Math.max(p.iframes, 0.1);
      if (d < 14 || p.t > 1.6) {
        const [fx, fy] = freeSpotNear(p.x, p.y, p.r); p.x = fx; p.y = fy;
        if (p.hookE) p.hookE.remove = true; p.hookE = null; p.setState('idle'); return;
      }
      const sp = Math.min(d, 380 * dt);
      p.x += (tg.x - p.x) / d * sp; p.y += (tg.y - p.y) / d * sp;
    }
  },
  /* explosao (bomba arremessada ou usada do inventario) */
  explode(cx, cy, dmg) {
    const w = G.world;
    w.addFx('explosao_fogo', cx, cy - 10); w.addFx('fumaca', cx + 6, cy - 4); w.shake(5); Audio2.sfx('explode');
    for (const e of w.ents) {
      if (e.hurtable && !e.dead && dist(e.x, e.y, cx, cy) < 42 + e.r) e.takeHit(dmg, (e.x - cx) / 30, (e.y - cy) / 30, { kb: 160, tipo: 'fogo', bomba: true });
      if (e.breakable && !e.frame && dist(e.x, e.y, cx, cy) < 42) e.hit();
      if (e.bombable && !e.dead && e.inBlast(cx, cy)) e.blast();
    }
    const p = G.player;
    if (p && !p.dead && dist(p.x, p.y, cx, cy) < 26) p.receive(8, p.x - cx, p.y - cy, null);
  },
};

/* ------------------------------------------------------------ bomba */
class Bomb extends Ent {
  constructor(x, y, vx, vy) { super(null); this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.z = 6; this.vz = 70; this.t = 0; this.r = 4; }
  update(dt) {
    this.t += dt;
    this.vz -= 300 * dt; this.z = Math.max(0, this.z + this.vz * dt);
    if (this.z === 0) { this.vx *= Math.pow(0.02, dt); this.vy *= Math.pow(0.02, dt); if (this.vz < -60) { this.vz = -this.vz * 0.3; } else this.vz = 0; }
    G.world.move(this, this.vx * dt, this.vy * dt, SOLID_WALL);
    if (this.t > 1.5) { this.remove = true; Zelda.explode(this.x, this.y, 45); }
  }
  draw(cx, cy) {
    drawShadow(this.x - cx, this.y - cy, 4);
    const im = IMG['ic16/bomba_fogo'];
    const blink = this.t > 0.7 && Math.floor(this.t * (this.t > 1.1 ? 16 : 8)) % 2 === 0;
    if (im) {
      ctx.drawImage(im, Math.round(this.x - cx - 8), Math.round(this.y - cy - 14 - this.z));
      if (blink) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#ff5030'; ctx.fillRect(Math.round(this.x - cx - 5), Math.round(this.y - cy - 10 - this.z), 10, 9); ctx.globalAlpha = 1; }
    }
  }
}

/* ------------------------------------------------------------ gancho */
class HookShot extends Ent {
  constructor(p, ang, post) {
    super(null); this.p = p; this.ang = ang; this.post = post; this.len = 0; this.max = 150; this.phase = 'out'; this.t = 0;
    this.x = p.x; this.y = p.y; this.zy = 20;
  }
  head() { return [this.p.x + Math.cos(this.ang) * this.len, this.p.y - 8 + Math.sin(this.ang) * this.len]; }
  update(dt) {
    this.t += dt;
    const p = this.p, w = G.world;
    if (p.dead) { this.remove = true; return; }
    if (this.phase === 'out') {
      this.len += 430 * dt;
      const [hx, hy] = this.head();
      this.x = hx; this.y = hy + 8;
      if (this.post && dist(hx, hy, this.post.x, this.post.y - 12) < 12) {
        this.phase = 'pull'; p.setState('pull', 'dash'); p.pullTo = { x: this.post.x, y: this.post.y + 6 }; p.hookE = this;
        Audio2.sfx('lever'); w.addFx('faisca_bloqueio', hx, hy); return;
      }
      if (w.solidAt(Math.floor(hx / TILE), Math.floor((hy + 8) / TILE), SOLID_WALL) || this.len >= this.max) { this.phase = 'back'; if (this.len < this.max) { w.addFx('faisca_bloqueio', hx, hy); Audio2.sfx('block'); } return; }
      for (const e of w.ents) {
        if (e.hurtable && !e.dead && dist(e.x, e.y - 8, hx, hy) < (e.r || 6) + 5) {
          e.takeHit(8, Math.cos(this.ang), Math.sin(this.ang), { kb: 20, tipo: 'impacto' });
          if (e instanceof Enemy && !(e instanceof MiniBoss) && e.parried) e.parried();
          w.addFx('impacto', hx, hy); this.phase = 'back'; return;
        }
        if (e instanceof Pickup && !e.remove && dist(e.x, e.y - 6, hx, hy) < 12) { e.collect(); }
      }
    } else if (this.phase === 'back') {
      this.len -= 560 * dt;
      const [hx, hy] = this.head(); this.x = hx; this.y = hy + 8;
      if (this.len <= 4) this.remove = true;
    } else if (this.phase === 'pull') {
      this.len = dist(p.x, p.y - 8, this.post.x, this.post.y - 12);
      this.ang = Math.atan2(this.post.y - 12 - (p.y - 8), this.post.x - p.x);
      this.x = this.post.x; this.y = this.post.y;
    }
  }
  draw(cx, cy) {
    const p = this.p, n = Math.max(1, Math.floor(this.len / 5));
    const sx = p.x - cx, sy = p.y - 8 - cy;
    ctx.fillStyle = '#9aa0b0';
    for (let i = 1; i < n; i++) { const k = i / n * this.len; ctx.fillRect(Math.round(sx + Math.cos(this.ang) * k) - 1, Math.round(sy + Math.sin(this.ang) * k) - 1, 2, 2); }
    const hx = sx + Math.cos(this.ang) * this.len, hy = sy + Math.sin(this.ang) * this.len;
    ctx.save(); ctx.translate(Math.round(hx), Math.round(hy)); ctx.rotate(this.ang);
    ctx.fillStyle = '#1e1e28'; ctx.fillRect(-2, -4, 7, 8);
    ctx.fillStyle = '#dfe4ee'; ctx.fillRect(-1, -3, 5, 2); ctx.fillRect(-1, 1, 5, 2); ctx.fillRect(3, -1, 2, 2);
    ctx.restore();
  }
}
class HookPost extends Ent {
  constructor(d, w) { super(d); this.r = 4; this.t = Math.random() * 3; w.addCollider({ x: this.x, y: this.y - 2, r: 4, owner: this }); }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    drawShadow(x, y, 5);
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(x - 3, y - 20, 6, 20);
    ctx.fillStyle = '#6b4224'; ctx.fillRect(x - 2, y - 20, 4, 19);
    ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 2, y - 20, 1, 19);
    const g = 0.6 + Math.sin(this.t * 3) * 0.25;
    ctx.fillStyle = '#1e1e28'; ctx.fillRect(x - 5, y - 27, 10, 9);
    ctx.fillStyle = `rgba(243,211,107,${g})`; ctx.fillRect(x - 4, y - 26, 8, 2); ctx.fillRect(x - 4, y - 21, 8, 2); ctx.fillRect(x - 4, y - 26, 2, 7); ctx.fillRect(x + 2, y - 26, 2, 7);
  }
}

/* ------------------------------------------------------------ rocha rachada (abre com bomba) */
class CrackedRock extends Ent {
  constructor(d, w) {
    super(d); this.id = d.id; this.wd = d.w || 3; this.bombable = true; this.t = 0;
    this.col = w.addCollider({ x: this.x - this.wd * 8, y: this.y - 14, w: this.wd * 16, h: 14, owner: this });
  }
  inBlast(cx, cy) { return Math.abs(cx - this.x) < this.wd * 8 + 30 && Math.abs(cy - (this.y - 8)) < 36; }
  blast() {
    this.dead = true; this.col.on = false; G.flags['rachada_' + this.id] = true;
    for (let i = 0; i < this.wd; i++) { G.world.addFx('explosao_fogo', this.x + (i - (this.wd - 1) / 2) * 16, this.y - 12); G.world.addFx('fumaca', this.x + (i - (this.wd - 1) / 2) * 16, this.y - 6); }
    setTimeout(() => Audio2.sfx('segredo'), 350);
    G.toast(__L("Você abriu uma passagem secreta!"), 2.5);
    G.autosave();
  }
  update(dt) { this.t += dt; if (Math.random() < dt * 0.6) G.world.addFx('poeira_passo', this.x + rand(-this.wd * 7, this.wd * 7), this.y - rand(2, 10)); }
  draw(cx, cy) {
    for (let i = 0; i < this.wd; i++) {
      const x = this.x - cx + (i - (this.wd - 1) / 2) * 16, y = this.y - cy;
      drawFrame('prop/pedregulho', 0, 'down', x, y + 1);
    }
    // rachaduras
    const x0 = Math.round(this.x - cx - this.wd * 8 + 6), y0 = Math.round(this.y - cy - 16);
    ctx.fillStyle = 'rgba(20,12,10,.85)';
    for (let i = 0; i < this.wd; i++) {
      const bx = x0 + i * 16;
      ctx.fillRect(bx + 2, y0, 1, 4); ctx.fillRect(bx + 3, y0 + 3, 1, 3); ctx.fillRect(bx + 1, y0 + 5, 2, 1); ctx.fillRect(bx + 4, y0 + 6, 1, 4); ctx.fillRect(bx + 5, y0 + 9, 2, 1);
    }
  }
}

/* ------------------------------------------------------------ mato cortavel */
const CORTAVEL = new Set(['arbusto', 'arbusto_bagas', 'samambaia']);
class Bush extends Ent {
  constructor(d) { super(d); this.key = 'prop/' + d.n; this.breakable = true; this.frame = 0; this.r = 6; this.t = 0; }
  hit() {
    if (this.frame) return;
    this.frame = 1; this.dead = true; Audio2.sfx('swing');
    G.world.addFx('poeira_esquiva', this.x, this.y - 6);
    for (let i = 0; i < 5; i++) G.world.ents.push(new Leaf(this.x, this.y - 8));
    const r = Math.random();
    if (r < 0.22) G.spawnEcos(this.x, this.y, randi(2, 5));
    else if (r < 0.3) G.world.ents.push(new Pickup(this.x, this.y - 4, 'vida', 8));
    else if (r < 0.33 && G.has('bolsa_bombas')) G.spawnItem(this.x, this.y, 'bomba_fogo');
  }
  draw(cx, cy) { drawFrame(this.key, 0, 'down', this.x - cx, this.y - cy); }
}
class Leaf extends Ent {
  constructor(x, y) { super(null); this.x = x; this.y = y; this.vx = rand(-50, 50); this.vy = rand(-70, -20); this.t = 0; this.c = choice(['#4f8a3a', '#6fb04a', '#3b6a2c']); }
  update(dt) { this.t += dt; this.vy += 160 * dt; this.x += this.vx * dt; this.y += this.vy * dt; if (this.t > 0.6) this.remove = true; }
  draw(cx, cy) { ctx.globalAlpha = 1 - this.t / 0.6; ctx.fillStyle = this.c; ctx.fillRect(Math.round(this.x - cx), Math.round(this.y - cy), 3, 2); ctx.globalAlpha = 1; }
}

/* ------------------------------------------------------------ quebra-cabecas de masmorra */
class PushBlock extends Ent {
  constructor(d, w) {
    super(d); this.home = [this.x, this.y]; this.r = 7; this.push = 0; this.mv = null; this.locked = false;
    this.col = w.addCollider({ x: this.x - 8, y: this.y - 8, w: 16, h: 16, owner: this });
  }
  update(dt) {
    const p = G.player, w = G.world;
    if (this.mv) {
      const m = this.mv; m.t += dt; const k = Math.min(1, m.t / 0.24);
      this.x = m.x0 + (m.x1 - m.x0) * k; this.y = m.y0 + (m.y1 - m.y0) * k;
      if (k >= 1) { this.mv = null; moveCollider(w, this.col, this.x - 8, this.y - 8); }
      return;
    }
    if (this.locked || !p) return;
    // empurrar: andando contra o bloco
    const [mx, my, mm] = Input.moveVec();
    let dx = 0, dy = 0;
    if (mm > 0.5) { if (Math.abs(mx) > Math.abs(my) * 1.4) dx = Math.sign(mx); else if (Math.abs(my) > Math.abs(mx) * 1.4) dy = Math.sign(my); }
    const touching = (dx && Math.abs(p.y - this.y) < 9 && (this.x - p.x) * dx > 6 && (this.x - p.x) * dx < 17) ||
      (dy && Math.abs(p.x - this.x) < 9 && (this.y - p.y) * dy > 6 && (this.y - p.y) * dy < 18);
    if (touching && (p.state === 'move' || p.state === 'idle')) {
      this.push += dt;
      if (this.push > 0.32) {
        this.push = 0;
        const nx = this.x + dx * 16, ny = this.y + dy * 16;
        this.col.on = false;
        const blocked = w.hits(nx, ny, 6, SOLID_WALL | SOLID_LIQ, this) || dist(nx, ny, p.x, p.y) < 10;
        this.col.on = true;
        if (!blocked) { this.mv = { x0: this.x, y0: this.y, x1: nx, y1: ny, t: 0 }; Audio2.sfx('empurrar'); }
      }
    } else this.push = 0;
    // volta ao lugar se o jogador se afastar (evita travar o quebra-cabeca)
    if (dist(p.x, p.y, this.x, this.y) > 220 && dist(this.x, this.y, this.home[0], this.home[1]) > 2) {
      w.addFx('fumaca', this.x, this.y); this.x = this.home[0]; this.y = this.home[1]; moveCollider(w, this.col, this.x - 8, this.y - 8); w.addFx('fumaca', this.x, this.y);
    }
  }
  draw(cx, cy) {
    const x = Math.round(this.x - cx - 8), y = Math.round(this.y - cy - 8);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 1, y + 13, 16, 4);
    ctx.fillStyle = '#2a2430'; ctx.fillRect(x, y - 6, 16, 22);
    ctx.fillStyle = '#8a8296'; ctx.fillRect(x + 1, y - 5, 14, 7);
    ctx.fillStyle = '#5e566a'; ctx.fillRect(x + 1, y + 2, 14, 13);
    ctx.fillStyle = '#a9a1b6'; ctx.fillRect(x + 1, y - 5, 14, 1);
    ctx.fillStyle = this.locked ? '#7cf0ff' : '#c9b26a';
    ctx.fillRect(x + 6, y + 5, 4, 1); ctx.fillRect(x + 7, y + 4, 2, 7); ctx.fillRect(x + 5, y + 9, 6, 1);
  }
}
class Plate extends Ent {
  constructor(d) { super(d); this.flag = d.flag; this.on = !!G.flags[d.flag]; this.t = 0; }
  update(dt) {
    this.t += dt;
    if (this.on) return;
    for (const e of G.world.ents) {
      if (e instanceof PushBlock && !e.mv && dist(e.x, e.y, this.x, this.y) < 5) {
        this.on = true; e.locked = true; G.flags[this.flag] = true;
        Audio2.sfx('lever'); setTimeout(() => Audio2.sfx('segredo'), 250); G.toast(__L("Algo se abriu na sala..."), 2.5); G.world.shake(2);
      }
    }
  }
  drawFloor(cx, cy) {
    const x = Math.round(this.x - cx - 7), y = Math.round(this.y - cy - 7);
    ctx.fillStyle = '#1a1620'; ctx.fillRect(x - 1, y - 1, 16, 16);
    ctx.fillStyle = this.on ? '#3a6a7a' : '#5a5266'; ctx.fillRect(x, y, 14, 14);
    ctx.fillStyle = this.on ? '#7cf0ff' : `rgba(243,211,107,${0.5 + Math.sin(this.t * 3) * 0.3})`;
    ctx.fillRect(x + 3, y + 3, 8, 1); ctx.fillRect(x + 3, y + 10, 8, 1); ctx.fillRect(x + 3, y + 3, 1, 8); ctx.fillRect(x + 10, y + 3, 1, 8);
  }
}
class Gate extends Ent {
  constructor(d, w) {
    super(d); this.flag = d.flag; this.wd = d.w || 3; this.open = !!G.flags[d.flag]; this.k = this.open ? 1 : 0;
    this.col = w.addCollider({ x: this.x - this.wd * 8, y: this.y - 14, w: this.wd * 16, h: 14, owner: this, on: !this.open, pass: !!d.pass_ });
  }
  update(dt) {
    if (!this.open && G.flags[this.flag]) { this.open = true; this.col.on = false; Audio2.sfx('door'); G.world.shake(2); }
    if (this.open && this.k < 1) this.k = Math.min(1, this.k + dt * 1.6);
  }
  draw(cx, cy) {
    if (this.k >= 1) return;
    const x0 = Math.round(this.x - cx - this.wd * 8), yb = Math.round(this.y - cy), hh = Math.round(30 * (1 - this.k));
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 2, yb - 32, this.wd * 16 + 4, 32); ctx.clip();
    const top = yb - hh;
    ctx.fillStyle = '#16141c'; ctx.fillRect(x0, top, this.wd * 16, 3); ctx.fillRect(x0, top + Math.round(hh * 0.5), this.wd * 16, 2);
    for (let bx = x0 + 2; bx < x0 + this.wd * 16; bx += 5) {
      ctx.fillStyle = '#16141c'; ctx.fillRect(bx - 1, top, 4, hh);
      ctx.fillStyle = '#6d6a7e'; ctx.fillRect(bx, top, 2, hh);
      ctx.fillStyle = '#b0aec2'; ctx.fillRect(bx, top, 1, hh);
    }
    ctx.fillStyle = '#8a8296'; ctx.fillRect(x0, top + 1, this.wd * 16, 1);
    ctx.restore();
  }
}
class CrystalSwitch extends Ent {
  constructor(d) { super(d); this.flag = d.flag; this.on = !!G.flags[d.flag]; this.breakable = true; this.frame = this.on ? 1 : 0; this.t = 0; this.r = 5; }
  hit() {
    if (this.on) return;
    this.on = true; this.frame = 1; G.flags[this.flag] = true;
    G.world.addFx('explosao_arcana', this.x, this.y - 12); Audio2.sfx('cast'); setTimeout(() => Audio2.sfx('segredo'), 300);
    G.toast(__L("O cristal mudou de cor!"), 2);
  }
  update(dt) {
    this.t += dt;
    const p = G.player;
    if (!this.on && !this.hinted && p && dist(p.x, p.y, this.x, this.y) < 72) { this.hinted = true; G.toast(__L("Um cristal atrás das grades... talvez um Raio Arcano passe entre elas."), 3.5); }
  }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy) - 8 + Math.round(Math.sin(this.t * 2.2) * 1.5);
    drawShadow(this.x - cx, this.y - cy, 4);
    const c1 = this.on ? '#7cf0ff' : '#ff6a5a', c2 = this.on ? '#2a8aa8' : '#9c2a2a';
    ctx.fillStyle = '#1a1620'; ctx.beginPath(); ctx.moveTo(x, y - 13); ctx.lineTo(x + 7, y - 4); ctx.lineTo(x, y + 5); ctx.lineTo(x - 7, y - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 5, y - 4); ctx.lineTo(x, y + 3); ctx.lineTo(x - 5, y - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x - 5, y - 4); ctx.lineTo(x, y - 2); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.25 + Math.sin(this.t * 4) * 0.15; ctx.fillStyle = c1; ctx.fillRect(x - 9, y - 15, 18, 22); ctx.globalAlpha = 1;
  }
}
class KeyDoor extends Interactable {
  constructor(d, w) {
    super(d); this.id = d.id; this.wd = d.w || 3; this.open = !!G.flags['porta_' + d.id]; this.prompt = __L("Destrancar"); this.k = this.open ? 1 : 0;
    this.col = w.addCollider({ x: this.x - this.wd * 8, y: this.y - 14, w: this.wd * 16, h: 14, owner: this, on: !this.open });
    this.iRange = 34;
  }
  canInteract() { return !this.open; }
  interact() {
    if (G.has(this.d.item)) {
      G.takeItem(this.d.item, 1); this.open = true; this.col.on = false; G.flags['porta_' + this.id] = true;
      Audio2.sfx('door'); setTimeout(() => Audio2.sfx('segredo'), 300); G.world.shake(3);
      G.toast(this.d.boss ? __L("A Chave Mestra gira. O guardião espera do outro lado.") : __L("A porta se destrancou."), 2.5);
      G.autosave();
    } else G.say(this.d.title || __L("Porta trancada"), this.d.msg || __L("Está trancada."));
  }
  update(dt) { if (this.open && this.k < 1) this.k = Math.min(1, this.k + dt * 1.4); }
  draw(cx, cy) {
    if (this.k >= 1) return;
    const W = this.wd * 16, x0 = Math.round(this.x - cx - W / 2), yb = Math.round(this.y - cy), H = 30, a = 1 - this.k;
    ctx.save(); ctx.globalAlpha = a;
    const boss = this.d.boss;
    ctx.fillStyle = '#120e16'; ctx.fillRect(x0 - 1, yb - H - 1, W + 2, H + 1);
    ctx.fillStyle = boss ? '#4a2a3a' : '#4a3424'; ctx.fillRect(x0, yb - H, W, H);
    ctx.fillStyle = boss ? '#6a3a52' : '#6a4a30';
    for (let i = 0; i < this.wd * 2; i++) ctx.fillRect(x0 + 1 + i * 8, yb - H + 1, 6, H - 2);
    ctx.fillStyle = boss ? '#d8b04a' : '#8a8296'; ctx.fillRect(x0, yb - H, W, 2); ctx.fillRect(x0, yb - 11, W, 2); ctx.fillRect(x0, yb - H + 9, W, 2);
    // fechadura
    const lx = Math.round(this.x - cx), ly = yb - 16;
    ctx.fillStyle = boss ? '#f3d36b' : '#b0aec2'; ctx.fillRect(lx - (boss ? 6 : 4), ly - (boss ? 7 : 5), boss ? 12 : 8, boss ? 12 : 9);
    ctx.fillStyle = '#120e16'; ctx.fillRect(lx - 1, ly - 3, 2, 3); ctx.fillRect(lx - 2, ly, 4, 2);
    if (boss) { ctx.fillStyle = '#f3d36b'; ctx.fillRect(lx - 10, ly - 2, 3, 3); ctx.fillRect(lx + 7, ly - 2, 3, 3); }
    ctx.restore();
  }
}

/* =====================================================================
   Abismo da Origem — modo roguelite no estilo Hades.
   Descidas de 3 andares com salas de combate em sequencia, portas que
   mostram a recompensa da proxima sala, Bencaos dos 5 reinos (escolha
   1 de 3), Frutos da Origem, Martelos, Mercador, Fonte e chefes de andar.
   Cinzas da Origem compram melhorias permanentes no Espelho da Origem.
   ===================================================================== */
const REINOS = {
  veyra: { nome: __L("Veyra"), titulo: __L("Bênção da Vida"), cor: '#8fe87a', icon: 'fragmento_vida' },
  kael: { nome: __L("Kael"), titulo: __L("Bênção da Força"), cor: '#ff9a4a', icon: 'fragmento_forca' },
  nyth: { nome: __L("Nyth"), titulo: __L("Bênção das Sombras"), cor: '#c19cff', icon: 'fragmento_sombras' },
  ilyra: { nome: __L("Ilyra"), titulo: __L("Bênção da Memória"), cor: '#7cc8ff', icon: 'fragmento_memoria' },
  erynd: { nome: __L("Erynd"), titulo: __L("Bênção do Conhecimento"), cor: '#ffe69a', icon: 'fragmento_conhecimento' },
};
const BENCAOS = {
  v_seiva: { r: 'veyra', nome: __L("Seiva Vampírica"), v: [3, 5, 8], d: __L("Cada inimigo derrotado cura {v} de vida.") },
  v_florescer: { r: 'veyra', nome: __L("Florescer"), v: [20, 32, 48], d: __L("+{v} de vida máxima nesta descida.") },
  v_espinhos: { r: 'veyra', nome: __L("Espinhos"), v: [80, 130, 200], d: __L("Quem te atinge recebe {v}% do dano de volta.") },
  v_raizes: { r: 'veyra', nome: __L("Raízes do Desvio"), v: [4, 6, 9], d: __L("Esquivar ou dar dash cura {v} de vida (no máximo a cada 2s).") },
  k_furia: { r: 'kael', nome: __L("Fúria de Kael"), v: [20, 32, 48], d: __L("+{v}% de dano dos ataques.") },
  k_brasa: { r: 'kael', nome: __L("Golpe Ardente"), v: [5, 8, 12], d: __L("Golpes queimam: {v} de dano por segundo durante 3s.") },
  k_investida: { r: 'kael', nome: __L("Investida Flamejante"), v: [8, 13, 20], d: __L("Dash e esquiva deixam um rastro de fogo ({v} de dano).") },
  k_ferro: { r: 'kael', nome: __L("Pele de Ferro"), v: [6, 10, 16], d: __L("+{v} de defesa.") },
  n_lamina: { r: 'nyth', nome: __L("Lâmina das Sombras"), v: [10, 16, 24], d: __L("+{v}% de chance de crítico.") },
  n_passo: { r: 'nyth', nome: __L("Passo Sombrio"), v: [18, 28, 42], d: __L("Atravessar inimigos com dash ou esquiva causa {v} de dano.") },
  n_marca: { r: 'nyth', nome: __L("Marca da Morte"), v: [50, 80, 120], d: __L("O primeiro golpe marca o inimigo; o próximo causa +{v}%.") },
  n_veu: { r: 'nyth', nome: __L("Véu de Nyth"), v: [12, 18, 26], d: __L("{v}% de chance de evitar qualquer dano.") },
  i_eco: { r: 'ilyra', nome: __L("Eco do Golpe"), v: [25, 35, 50], d: __L("{v}% de chance de o golpe ecoar com metade do dano.") },
  i_memoria: { r: 'ilyra', nome: __L("Memória Viva"), v: [25, 40, 55], d: __L("Raio e Ruptura custam {v}% menos energia.") },
  i_lembranca: { r: 'ilyra', nome: __L("Lembrança"), v: [5, 8, 12], d: __L("Cada inimigo derrotado devolve {v} de energia.") },
  i_tempo: { r: 'ilyra', nome: __L("Tempo Congelado"), v: [30, 40, 55], d: __L("Golpes deixam inimigos {v}% mais lentos por 2s.") },
  e_cadeia: { r: 'erynd', nome: __L("Raio Encadeado"), v: [1, 2, 3], d: __L("O Raio Arcano salta para mais {v} inimigo(s).") },
  e_duplo: { r: 'erynd', nome: __L("Raio em Leque"), v: [2, 3, 4], d: __L("O Raio Arcano dispara {v} projéteis em leque.") },
  e_escudo: { r: 'erynd', nome: __L("Escudo Rúnico"), v: [1, 2, 3], d: __L("Em cada sala, um escudo bloqueia {v} golpe(s).") },
  e_sobrecarga: { r: 'erynd', nome: __L("Sobrecarga"), v: [35, 60, 90], d: __L("+{v}% de dano do Raio Arcano e da Ruptura.") },
};
const RARIDADE = [__L("Comum"), __L("Rara"), __L("Épica")];
const ARTEFATOS = {
  a_leveza: { nome: __L("Leveza"), d: __L("Ataques gastam metade do fôlego.") },
  a_alcance: { nome: __L("Alcance"), d: __L("+30% de alcance dos golpes corpo a corpo.") },
  a_certeiro: { nome: __L("Golpe Certeiro"), d: __L("Críticos causam 2,6x de dano (em vez de 1,8x).") },
  a_perfurante: { nome: __L("Raio Perfurante"), d: __L("O Raio Arcano atravessa inimigos.") },
  a_frasco: { nome: __L("Frasco Extra"), d: __L("+2 cargas de Frasco da Origem nesta descida.") },
  a_furia: { nome: __L("Fúria Final"), d: __L("Com menos de 35% de vida, +40% de dano.") },
};
const ESPELHO = {
  vigor: { nome: __L("Vigor do Abismo"), d: __L("+10 de vida máxima nas descidas, por nível."), custo: [15, 30, 50, 75, 100] },
  forca: { nome: __L("Força Antiga"), d: __L("+6% de dano nas descidas, por nível."), custo: [20, 40, 65, 90, 120] },
  desafio: { nome: __L("Morte Desafiadora"), d: __L("Ao cair, volte com 40% de vida. Uma vez por nível, por descida."), custo: [50, 110, 180] },
  sorte: { nome: __L("Favor dos Reinos"), d: __L("Bênçãos raras e épicas aparecem mais."), custo: [30, 70, 120] },
  refazer: { nome: __L("Destino Refeito"), d: __L("+1 troca das opções de bênção por descida."), custo: [35, 70, 120] },
  ouro: { nome: __L("Bolso do Andarilho"), d: __L("+40 de Ouro do Abismo no início de cada descida."), custo: [20, 45, 80] },
};
const ANDARES = [
  { nome: __L("Raízes Partidas"), ts: 'veyra_templo', music: 'abismo1', inim: ['brotolhado', 'cria_do_vazio', 'sombra_errante', 'cervo_corrompido', 'javali_espinhos', 'arqueiro_raizano'], elite: 'guardiao_casca', chefe: 'lenda_cervo', chefeNome: __L("Cervo do Abismo"), chefeHp: 950, weather: 'esporos', dark: 0.15, decor: ['raiz_viva', 'cogumelos_luz', 'pilar_quebrado'] },
  { nome: __L("Forja Apagada"), ts: 'kael_minas', music: 'abismo2', inim: ['soldado_cinzas', 'cao_de_ferro', 'mimico_oco', 'sombra_errante', 'lobo_cinza', 'raposa_brasa', 'guarda_brasado'], elite: 'cavaleiro_cerco', chefe: 'lenda_brutamontes', chefeNome: __L("Carrasco de Cinzas"), chefeHp: 1600, weather: 'cinzas', dark: 0.3, decor: ['braseiro', 'entulho', 'barril'] },
  { nome: __L("Memória Rachada"), ts: 'nyth_masmorra', music: 'abismo3', inim: ['espectro_tinta', 'tomo_animado', 'sentinela_runica', 'arcanista_renegado', 'mimico_oco', 'morcego_vela', 'mariposa_memoria', 'ladino_umbral', 'fogo_fatuo'], elite: 'guardiao_arquivo', chefe: 'lenda_colosso', chefeNome: __L("Eco da Origem"), chefeHp: 2300, weather: 'vazio', dark: 0.35, decor: ['cristal_sombrio', 'lanterna_fantasma', 'pilha_livros'] },
];
const PLANO = [
  ['entrada', 'combate', 'combate', 'elite', 'combate', 'descanso', 'chefe'],
  ['combate', 'combate', 'elite', 'combate', 'combate', 'descanso', 'chefe'],
  ['combate', 'combate', 'elite', 'combate', 'combate', 'descanso', 'chefe'],
];
Object.assign(TRACKS, {
  abismo1: { bpm: 126, root: 50, mode: 'dor', prog: [0, 0, 6, 4], lead: ['alaude', 0.045, 1, 1], arp: ['corda', 0.024, [0, 2, 1, 2, 0, 2, 1, 2], 2, 1], bass: ['ost', 0.065, 'sawtooth'], pad: ['saw', 0.016, 900], dr: { k: 'x..x..x.', s: '....x...', h: 'xxxxxxxx', v: 0.75 }, amb: ['vento'], rev: 0.3 },
  abismo2: { bpm: 134, root: 45, mode: 'frd', prog: [0, 1, 0, 6], lead: ['metal', 0.045, 0, 1], arp: ['corda', 0.024, [0, 1, 2, 1, 0, 1, 2, 1], 2, 1], bass: ['ost', 0.07, 'sawtooth'], dr: { k: 'x.x.x.x.', s: '....x..x', an: 'x.......', h: 'x.xxx.xx', v: 0.75 }, amb: ['fogo'], rev: 0.3 },
  abismo3: { bpm: 140, root: 47, mode: 'hun', prog: [0, 5, 1, 4], lead: ['vidro', 0.04, 1, 1], arp: ['quadrado', 0.022, [0, 1, 2, 3, 2, 1, 0, 1], 2, 1], bass: ['ost', 0.07, 'sawtooth'], pad: ['coro', 0.022], dr: { k: 'x..xx.x.', s: '....x...', h: 'xxxxxxxx', v: 0.75 }, amb: ['coro'], rev: 0.35 },
  abismo_chefe: { bpm: 150, root: 43, mode: 'har', prog: [0, 5, 4, 4, 0, 5, 6, 4], lead: ['metal', 0.05, 0, 1], arp: ['corda', 0.028, [0, 1, 2, 3, 2, 1, 0, 1], 2, 1], bass: ['ost', 0.08, 'sawtooth'], pad: ['coro', 0.032], dr: { k: 'x.xxx.x.', s: '....x..x', h: 'xxxxxxxx', tk: 'x...x...', v: 0.8 }, rev: 0.35 },
  abismo_descanso: { bpm: 70, root: 52, mode: 'lid', bar: 6, prog: [0, 1, 4, 0], lead: ['harpa', 0.045, 1, 1], arp: ['vidro', 0.016, [0, 1, 2, 3, 2, 1]], bass: ['seis', 0.05], pad: ['tri', 0.02], amb: ['agua', 'sinos'], rev: 0.6 },
});

const Run = {
  room: null,
  ativo() { return !!G.run; },
  esp(k) { return (G.meta && G.meta.espelho && G.meta.espelho[k]) || 0; },
  lv(id) { return (G.run && G.run.boons[id]) || 0; },
  bv(id) { const l = this.lv(id); return l ? BENCAOS[id].v[Math.min(3, l) - 1] : 0; },
  art(id) { return !!(G.run && G.run.art[id]); },
  /* ------------------------------------------------------------ inicio e fim */
  start() {
    const f = MAPS.mundo.ents.find((e) => e.t === 'abismo_fenda');
    G.run = { andar: 1, sala: 0, boons: {}, art: {}, ouro: 40 * this.esp('ouro'), hpBonus: 0, defy: this.esp('desafio'), rerolls: this.esp('refazer'),
      cinzas: 0, salas: 0, kills: 0, shield: 0, flaskBonus: 0, volta: { x: f ? f.x : 64, y: f ? f.y + 1.6 : 87 }, martelos: 0, t0: G.playTime };
    G.meta.runs = (G.meta.runs || 0) + 1;
    const p = G.player, s = G.stats(); p.hp = s.maxHp; p.energy = s.maxEnergy; p.stam = s.maxStam; G.flasks = G.maxFlasks;
    this.enter('entrada', { t: 'bencao', r: choice(Object.keys(REINOS)) });
  },
  finish(win, abandon) {
    const R = G.run; if (!R) return;
    const res = { win, andar: R.andar, sala: R.sala, salas: R.salas, kills: R.kills, cinzas: R.cinzas, boons: Object.assign({}, R.boons), abandon, tempo: G.playTime - R.t0 };
    G.meta.melhor = Math.max(G.meta.melhor || 0, win ? 4 : R.andar);
    if (win) {
      G.meta.vitorias = (G.meta.vitorias || 0) + 1;
      G.meta.cinzas += 100; res.cinzas += 100;
      G.ecos += 600; res.ecos = 600;
      if (!G.has('lamina_abismo')) { res.lamina = true; setTimeout(() => G.giveItem('lamina_abismo', 1, true), 900); }
    }
    for (const k of Object.keys(G.flags)) if (k.startsWith('ab_') || k.startsWith('morto_ab_')) delete G.flags[k];
    delete G.explored.abismo; delete G.killed.abismo;
    const volta = R.volta;
    G.run = null; this.room = null; this.pendente = null; G.bossBar = null; UI.runHud();
    G.player.dead = false; G.player.deathShown = false; G.player.setState('idle');
    const s = G.stats(); G.player.hp = s.maxHp; G.player.energy = s.maxEnergy; G.player.iframes = 1.5; G.flasks = G.maxFlasks;
    G.changeMap('mundo', volta.x, volta.y, 'down');
    setTimeout(() => UI.openResumo(res), 700);
  },
  lose(abandon) { this.finish(false, abandon); },
  /* ------------------------------------------------------------ salas */
  enter(kind, reward) {
    const R = G.run;
    this.room = { kind, reward, wave: 0, waves: kind === 'combate' ? (R.andar >= 2 ? 3 : 2) : kind === 'elite' ? 1 : 0, cleared: false, pend: [], spawned: false, t: 0, id: R.salas + 1 };
    MAPS.abismo = this.gen(kind);
    G.changeMap('abismo', 13, MAPS.abismo.h - 3.4, 'up');
  },
  next(door) {
    const R = G.run; if (!R || G.transition) return;
    R.sala++;
    if (door.final) { this.finish(true); return; }
    if (R.sala >= PLANO[R.andar - 1].length) { R.andar++; R.sala = 0; }
    this.enter(PLANO[R.andar - 1][R.sala], door.reward);
  },
  onLoaded(w) {
    const R = G.run, S = this.room; if (!R || !S) return;
    w.explored.fill(1);
    R.shield = this.bv('e_escudo');
    const A = ANDARES[R.andar - 1];
    const sub = S.kind === 'chefe' ? __L("Guardião do Andar") : S.kind === 'descanso' ? __L("Descanso") : S.kind === 'elite' ? __L("Sala de Elite") : __L("Sala {0}", R.sala + 1);
    UI.areaBanner(__L("{0}º Andar · {1}", R.andar, A.nome), sub);
    if (S.kind === 'entrada' || S.kind === 'descanso') this.clear(true);
    else if (S.kind === 'chefe') this.spawnBoss();
    else if (S.kind === 'elite') this.spawnElite();
    UI.runHud();
  },
  gen(kind) {
    const R = G.run, A = ANDARES[R.andar - 1], W = 26, H = 20, nk = this.nextKind();
    const nd = kind === 'entrada' || nk === 'descanso' || nk === 'chefe' || nk === 'fim' ? 1 : (Math.random() < 0.3 ? 3 : 2);
    const dx = nd === 1 ? [12] : nd === 2 ? [7, 17] : [5, 12, 19];
    const base = () => {
      const g = [];
      for (let y = 0; y < H; y++) g.push(new Array(W).fill('#'));
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) g[y][x] = '.';
      for (const x of dx) for (let y = 0; y < 4; y++) { g[y][x] = '.'; g[y][x + 1] = '.'; }
      return g;
    };
    let g = base();
    if (kind === 'combate' || kind === 'elite') {
      for (let tries = 0; tries < 40; tries++) {
        const g2 = base(), n = randi(2, 5);
        for (let i = 0; i < n; i++) {
          const x = randi(4, W - 7), y = randi(6, H - 9);
          if (Math.random() < 0.6) { for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) g2[yy][xx] = '#'; }
          else { for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 3; xx++) g2[yy][xx] = '~'; }
        }
        if (this.connected(g2, W, H, dx)) { g = g2; break; }
      }
    }
    // caminho de terra da entrada ate as portas
    for (let y = 4; y < H - 2; y++) for (const x of [12, 13]) if (g[y][x] === '.') g[y][x] = ',';
    const ents = [{ t: 'start', x: 13, y: H - 3.4 }];
    const doorsR = this.doorRewards(nd, kind);
    dx.forEach((x, i) => ents.push({ t: 'ab_porta', x: x + 1, y: 3.95, reward: doorsR[i].reward, final: doorsR[i].final }));
    for (const [x, y] of [[3.5, 5.2], [W - 3.5, 5.2], [3.5, H - 3.2], [W - 3.5, H - 3.2]]) ents.push({ t: 'prop', x, y, n: 'braseiro' });
    for (let i = 0; i < 5; i++) {
      const x = randi(3, W - 4), y = randi(6, H - 4);
      if (g[y][x] === '.' && g[y - 1][x] !== '#' && g[y - 2] && g[y - 2][x] !== '#' && Math.abs(x - 12.5) > 2) ents.push({ t: 'prop', x: x + 0.5, y: y + 0.8, n: choice(A.decor) });
    }
    if (kind === 'descanso') {
      ents.push({ t: 'ab_fonte', x: 8, y: 10 }); ents.push({ t: 'ab_mercador', x: 18, y: 10 });
    }
    return { key: 'abismo', name: __L("Abismo da Origem"), w: W, h: H, tileset: A.ts, dark: A.dark, weather: A.weather,
      music: kind === 'chefe' ? 'abismo_chefe' : kind === 'descanso' ? 'abismo_descanso' : A.music, grid: g.map((r) => r.join('')), ents };
  },
  connected(g, W, H, dx) {
    const solid = (x, y) => g[y][x] === '#' || g[y][x] === '~' || (y >= 1 && g[y - 1][x] === '#') || (y >= 2 && g[y - 2][x] === '#' && g[y - 1][x] !== '#');
    const seen = new Set(), q = [[13, H - 4]]; seen.add(13 + ',' + (H - 4));
    while (q.length) {
      const [x, y] = q.pop();
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, ny = y + ay; const k = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k) || solid(nx, ny)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    let floor = 0;
    for (let y = 4; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (!solid(x, y)) floor++;
    return dx.every((x) => seen.has(x + ',3')) && seen.size >= floor * 0.9;
  },
  nextKind() { const R = G.run; let a = R.andar, s = R.sala + 1; if (s >= PLANO[a - 1].length) { a++; s = 0; } return a > 3 ? 'fim' : PLANO[a - 1][s]; },
  doorRewards(n, kind) {
    const R = G.run, nextKind = this.nextKind();
    if (nextKind === 'fim') return [{ reward: { t: 'saida' }, final: true }];
    if (nextKind === 'descanso') return [{ reward: { t: 'descanso' } }];
    if (nextKind === 'chefe') return [{ reward: { t: 'chefe' } }];
    const pool = [];
    const add = (w, f) => { for (let i = 0; i < w; i++) pool.push(f); };
    add(42, () => ({ t: 'bencao', r: choice(Object.keys(REINOS)) }));
    add(12, () => ({ t: 'ouro' }));
    add(12, () => ({ t: 'vida' }));
    add(14, () => ({ t: 'cinzas' }));
    if (Object.keys(R.boons).length) add(12, () => ({ t: 'fruto' }));
    if (R.martelos < 2 && R.salas >= 2) add(6, () => ({ t: 'martelo' }));
    const out = [], used = new Set();
    for (let tries = 0; out.length < n && tries < 60; tries++) {
      const r = choice(pool)(); const key = r.t + (r.r || '');
      if (used.has(key)) continue; used.add(key); out.push({ reward: r });
    }
    while (out.length < n) out.push({ reward: { t: 'ouro' } });
    return out;
  },
  freeSpot(minD) {
    const w = G.world, p = G.player;
    for (let i = 0; i < 80; i++) {
      const x = rand(3, w.W - 3) * TILE, y = rand(5, w.H - 3) * TILE;
      if (w.hits(x, y, 8, SOLID_WALL | SOLID_LIQ)) continue;
      if (p && dist(x, y, p.x, p.y) < (minD || 70)) continue;
      return [x, y];
    }
    return [w.pw / 2, w.ph / 2];
  },
  edef(k) {
    const a = G.run.andar, key = 'ab' + a + '_' + k;
    if (!ENEMY_DEFS[key]) {
      const b = ENEMY_DEFS[k];
      ENEMY_DEFS[key] = Object.assign({}, b, { base: k, spr: b.spr || k, hp: Math.round(b.hp * (1 + 0.5 * (a - 1))), dmg: Math.round(b.dmg * (1 + 0.18 * (a - 1))), sight: 600, ecos: 0, drops: [] });
    }
    return key;
  },
  spawnWave() {
    const R = G.run, S = this.room, A = ANDARES[R.andar - 1];
    const n = Math.min(10, 2 + R.andar + Math.floor(R.sala / 2) + (S.wave === S.waves - 1 ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const [x, y] = this.freeSpot(80);
      S.pend.push({ x, y, k: this.edef(choice(A.inim)), t: 0.9 + i * 0.15, fx: false });
    }
    S.wave++;
  },
  spawnElite() {
    const R = G.run, A = ANDARES[R.andar - 1], key = 'abE' + R.andar;
    if (!ENEMY_DEFS[key]) { const b = ENEMY_DEFS[A.elite]; ENEMY_DEFS[key] = Object.assign({}, b, { base: A.elite, spr: b.spr || A.elite, hp: Math.round(b.hp * (0.9 + 0.55 * R.andar)), ecos: 0, drops: [], lenda: true, sight: 600, musica: A.music, sub: __L("Elite do Abismo") }); }
    const w = G.world, e = new MiniBoss({ x: 13, y: 9, id: 'ab_elite_' + this.room.id }, key);
    e.updateDead = true; e.drawDead = true; w.ents.push(e);
    this.room.boss = e;
    const S = this.room; S.waves = 1; S.wave = 1; S.spawned = true;
    for (let i = 0; i < 1 + R.andar; i++) { const [x, y] = this.freeSpot(90); S.pend.push({ x, y, k: this.edef(choice(A.inim)), t: 2 + i * 0.4 }); }
  },
  spawnBoss() {
    const R = G.run, A = ANDARES[R.andar - 1], key = 'abC' + R.andar;
    if (!ENEMY_DEFS[key]) { const b = ENEMY_DEFS[A.chefe]; ENEMY_DEFS[key] = Object.assign({}, b, { base: A.chefe, nome: A.chefeNome, hp: A.chefeHp, ecos: 0, drops: [], sight: 600, musica: 'abismo_chefe', sub: __L("Guardião do {0}º Andar", R.andar), scale: (b.scale || 1) * 1.15 }); }
    const w = G.world, e = new MiniBoss({ x: 13, y: 8.5, id: 'ab_chefe_' + R.andar }, key);
    e.updateDead = true; e.drawDead = true; w.ents.push(e);
    const S = this.room; S.boss = e; S.waves = 1; S.wave = 1; S.spawned = true; S.adds = 0;
  },
  clear(silent) {
    const S = this.room; if (!S || S.cleared) return;
    S.cleared = true; G.run.salas++;
    if (!silent) { Audio2.sfx('segredo'); UI.toast(__L("Sala purificada"), 1.6); }
    const w = G.world;
    if (S.reward && S.reward.t !== 'descanso' && S.reward.t !== 'chefe' && S.reward.t !== 'saida') w.ents.push(new RunReward(w.pw / 2, w.ph / 2 + 10, S.reward));
    if (S.kind === 'chefe') {
      w.ents.push(new RunReward(w.pw / 2 - 20, w.ph / 2 + 10, { t: 'bencao', r: choice(Object.keys(REINOS)) }));
      w.ents.push(new RunReward(w.pw / 2 + 20, w.ph / 2 + 10, { t: 'cinzas', n: 25 * G.run.andar }));
    }
    G.autosave();
  },
  /* ------------------------------------------------------------ laco */
  update(dt) {
    const S = this.room, R = G.run; if (!S || !R) return;
    S.t += dt;
    const w = G.world, p = G.player;
    if (!S.cleared && !S.spawned && S.t > 0.8 && (S.kind === 'combate')) { S.spawned = true; this.spawnWave(); }
    for (const q of S.pend) {
      q.t -= dt;
      if (!q.fx && q.t < 0.8) { q.fx = true; w.addFx('circulo_runico', q.x, q.y, { floor: true }); }
      if (q.t <= 0 && !q.done) {
        q.done = true;
        const e = mkEnemy({ x: q.x / TILE, y: q.y / TILE }, q.k); e.set('chase', 'walk'); e.updateDead = true; e.drawDead = true; e.abismo = true;
        w.ents.push(e); w.addFx('dissolver_vazio', q.x, q.y - 10);
      }
    }
    S.pend = S.pend.filter((q) => !q.done);
    if (!S.cleared && S.spawned && !S.pend.length) {
      const alive = w.ents.some((e) => e instanceof Enemy && !e.dead);
      if (!alive) {
        if (S.wave < S.waves) { S.gap = (S.gap || 0) + dt; if (S.gap > 0.7) { S.gap = 0; this.spawnWave(); } }
        else this.clear();
      }
    }
    // chefe chama reforcos
    if (S.kind === 'chefe' && S.boss && !S.boss.dead && S.boss.state !== 'sleep') {
      S.addT = (S.addT || 0) + dt;
      if (S.addT > 9 && S.adds < 6) { S.addT = 0; S.adds++; const [x, y] = this.freeSpot(90); S.pend.push({ x, y, k: this.edef(choice(ANDARES[R.andar - 1].inim)), t: 1 }); }
    }
    // bencaos ativas
    if (p && !p.dead && (p.state === 'roll' || p.state === 'dash')) {
      if (this.lv('n_passo')) for (const e of w.ents) if (e.hurtable && !e.dead && !p.dashHit.has(e) && dist(e.x, e.y, p.x, p.y) < e.r + 9) { p.dashHit.add(e); e.takeHit(this.bv('n_passo'), 0, 0, { kb: 20, noProc: true }); w.addFx('impacto_magico', e.x, e.y - 10); }
      if (this.lv('k_investida')) { p.fireT = (p.fireT || 0) - dt; if (p.fireT <= 0) { p.fireT = 0.05; w.ents.push(new FireBit(p.x, p.y, this.bv('k_investida'))); } }
    }
    for (const h of R.pendHits || []) { h.t -= dt; if (h.t <= 0 && !h.e.dead) { h.e.takeHit(h.d, 0, 0, { kb: 10, noProc: true }); w.addFx('impacto_magico', h.e.x, h.e.y - 12); } }
    if (R.pendHits) R.pendHits = R.pendHits.filter((h) => h.t > 0 && !h.e.dead);
    if (this.pendente && !UI.blocking()) { const rw = this.pendente; this.pendente = null; w.ents.push(new RunReward(p.x, p.y + 18, rw)); }
    this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0) { this.hudT = 0.4; UI.runHud(); }
  },
  /* ------------------------------------------------------------ ganchos de combate */
  stats(s) {
    const R = G.run;
    s.maxHp += R.hpBonus + this.bv('v_florescer') + 10 * this.esp('vigor');
    let m = (1 + this.bv('k_furia') / 100) * (1 + 0.06 * this.esp('forca'));
    if (this.art('a_furia') && G.player && G.player.hp < s.maxHp * 0.35) m *= 1.4;
    s.dmgMult *= m;
    s.crit += this.bv('n_lamina') / 100;
    s.def += this.bv('k_ferro');
    s.boltMult *= 1 + this.bv('e_sobrecarga') / 100;
  },
  ecost() { return 1 - this.bv('i_memoria') / 100; },
  preHit(e, dmg) {
    if (this.lv('n_marca')) {
      if (e.marked) { e.marked = false; dmg = Math.round(dmg * (1 + this.bv('n_marca') / 100)); G.world.addFx('impacto_magico', e.x, e.y - 14); }
      else e.marked = true;
    }
    return dmg;
  },
  postHit(e, dmg) {
    if (this.lv('k_brasa')) e.burn = { t: 3, dps: this.bv('k_brasa') * Dano.mult(e.def, 'fogo'), acc: 0 };
    if (this.lv('i_tempo')) e.slowT = 2;
    if (this.lv('i_eco') && Math.random() < this.bv('i_eco') / 100) (G.run.pendHits = G.run.pendHits || []).push({ e, d: Math.max(1, Math.round(dmg * 0.5)), t: 0.22 });
  },
  enemyTick(e, dt) {
    if (e.slowT > 0) e.slowT -= dt;
    if (e.burn && !e.dead) {
      e.burn.t -= dt; e.burn.acc += e.burn.dps * dt;
      if (e.burn.acc >= 1) {
        const n = Math.floor(e.burn.acc); e.burn.acc -= n; e.hp -= n; e.flash = Math.max(e.flash, 0.25);
        G.world.text(e.x + rand(-6, 6), e.y - 20, String(n), 'dano', { life: 0.5 });
        if (e.hp <= 0) e.die();
      }
      if (e.burn && e.burn.t <= 0) e.burn = null;
    }
  },
  slowMul(e) { return e.slowT > 0 ? 1 - this.bv('i_tempo') / 100 : 1; },
  onKill(e) {
    const R = G.run; R.kills++;
    const p = G.player;
    if (this.lv('v_seiva')) { const v = this.bv('v_seiva'); p.hp = Math.min(G.stats().maxHp, p.hp + v); G.world.text(p.x, p.y - 30, '+' + v, 'cura'); }
    if (this.lv('i_lembranca')) p.energy = Math.min(G.stats().maxEnergy, p.energy + this.bv('i_lembranca'));
  },
  onHurt(dmg, src, p) {
    const R = G.run, w = G.world;
    if (R.shield > 0) { R.shield--; w.text(p.x, p.y - 30, __L("Escudo"), '#ffe69a'); w.addFx('faisca_bloqueio', p.x, p.y - 14); Audio2.sfx('block'); p.iframes = 0.4; return null; }
    if (this.lv('n_veu') && Math.random() < this.bv('n_veu') / 100) { w.text(p.x, p.y - 30, __L("Desvio"), '#c19cff'); w.addFx('dissolver_vazio', p.x, p.y - 12); p.iframes = 0.3; return null; }
    if (this.lv('v_espinhos') && src && src.hurtable && !src.dead) src.takeHit(Math.max(1, Math.round(dmg * this.bv('v_espinhos') / 100)), 0, 0, { kb: 30, noProc: true });
    return dmg;
  },
  defy(p) {
    const R = G.run; if (!R || R.defy <= 0) return false;
    R.defy--; p.hp = Math.round(G.stats().maxHp * 0.4); p.iframes = 2; p.setState('idle');
    G.world.addFx('ruptura_eclipse', p.x, p.y - 14); G.world.addFx('cura', p.x, p.y - 18); Audio2.sfx('eclipse'); G.world.shake(6);
    UI.banner(__L("MORTE DESAFIADA"), R.defy ? __L("Restam {0}", R.defy) : __L("Não restam mais")); return true;
  },
  onDash(p) {
    p.dashHit = new Set();
    if (this.lv('v_raizes') && (G.playTime - (p.raizT || -9)) > 2) {
      p.raizT = G.playTime; const v = this.bv('v_raizes'); p.hp = Math.min(G.stats().maxHp, p.hp + v); G.world.text(p.x, p.y - 30, '+' + v, 'cura');
    }
  },
  onCast(p, a, dmg) {
    const n = this.bv('e_duplo');
    for (let i = 1; i < n; i++) {
      const aa = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2;
      G.world.ents.push(new Projectile({ x: p.x + Math.cos(aa) * 10, y: p.y + Math.sin(aa) * 6, vx: Math.cos(aa) * 240, vy: Math.sin(aa) * 240,
        dmg: Math.round(dmg * 0.7), owner: 'player', key: 'projetil_arcano', kb: 60, life: 1.1, r: 5, magic: true, tipo: 'arcano', pierce: this.art('a_perfurante') }));
    }
  },
  onBoltHit(e, pr) {
    const n = this.bv('e_cadeia'); if (!n || pr.chain) return;
    let from = e; const hit = new Set([e]);
    for (let i = 0; i < n; i++) {
      let best = null, bd = 110;
      for (const o of G.world.ents) if (o.hurtable && !o.dead && !hit.has(o)) { const d = dist(o.x, o.y, from.x, from.y); if (d < bd) { bd = d; best = o; } }
      if (!best) break;
      hit.add(best); G.world.ents.push(new Bolt(from.x, from.y - 10, best.x, best.y - 10));
      best.takeHit(Math.max(1, Math.round(pr.dmg * 0.6)), 0, 0, { kb: 20, noProc: true, magic: true, tipo: 'arcano' }); from = best;
    }
    if (n) Audio2.sfx('cast');
  },
  drawEnemyFx(e, x, y) {
    const top = y - (e.def.bar || 30) - 4;
    if (e.marked) { ctx.fillStyle = '#c19cff'; ctx.fillRect(Math.round(x) - 2, Math.round(top) - 2, 5, 5); ctx.fillStyle = '#1a1026'; ctx.fillRect(Math.round(x), Math.round(top), 1, 1); }
    if (e.burn && Math.random() < 0.5) { ctx.fillStyle = choice(['#ff9a4a', '#ffd06a', '#ff5a2a']); ctx.fillRect(Math.round(x + rand(-6, 6)), Math.round(y - rand(4, 20)), 2, 2); }
    if (e.slowT > 0) { ctx.fillStyle = 'rgba(124,200,255,.8)'; ctx.fillRect(Math.round(x) - 6, Math.round(y) + 1, 12, 1); }
  },
  /* ------------------------------------------------------------ bencaos */
  offer(reino) {
    const R = G.run, sorte = this.esp('sorte');
    const ids = Object.keys(BENCAOS).filter((id) => BENCAOS[id].r === reino && this.lv(id) < 3);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids.slice(0, 3).map((id) => {
      const cur = this.lv(id);
      if (cur) return { id, to: cur + 1, up: true };
      const r = Math.random(), ep = 0.05 + 0.04 * sorte, ra = 0.22 + 0.08 * sorte;
      return { id, to: r < ep ? 3 : r < ep + ra ? 2 : 1, up: false };
    });
  },
  take(o) {
    const R = G.run; R.boons[o.id] = Math.max(this.lv(o.id), o.to);
    if (o.id === 'v_florescer' && G.player) G.player.hp += this.bv('v_florescer');
    Audio2.sfx('levelup'); G.world.addFx('subir_nivel', G.player.x, G.player.y - 24);
  },
  frutoOffer() {
    const ids = Object.keys(G.run.boons).filter((id) => this.lv(id) < 3);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids.slice(0, 3).map((id) => ({ id, to: this.lv(id) + 1, up: true }));
  },
  martelos() {
    const ids = Object.keys(ARTEFATOS).filter((id) => !this.art(id));
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids.slice(0, 2);
  },
  takeArt(id) {
    const R = G.run; R.art[id] = true; R.martelos++;
    if (id === 'a_frasco') { G.flasks += 2; R.flaskBonus += 2; }
    Audio2.sfx('levelup'); G.world.addFx('subir_nivel', G.player.x, G.player.y - 24);
  },
  /* aplica a recompensa da sala */
  apply(rw) {
    const R = G.run, p = G.player, w = G.world;
    if (rw.t === 'bencao') UI.openBencao(rw.r);
    else if (rw.t === 'fruto') UI.openBencao(null, 'fruto');
    else if (rw.t === 'martelo') UI.openMartelo();
    else if (rw.t === 'ouro') { const n = randi(35, 65) + 10 * R.andar; R.ouro += n; w.text(p.x, p.y - 30, '+' + n + ' ouro', '#ffd06a'); Audio2.sfx('ecos'); UI.toast(__L("+{0} Ouro do Abismo", n), 2); }
    else if (rw.t === 'vida') { R.hpBonus += 15; const s = G.stats(); p.hp = Math.min(s.maxHp, p.hp + 30); w.addFx('cura', p.x, p.y - 18); Audio2.sfx('heal'); UI.toast(__L("Coração do Abismo: +15 de vida máxima nesta descida"), 2.5); }
    else if (rw.t === 'cinzas') { const n = rw.n || randi(12, 22) + 4 * R.andar; R.cinzas += n; G.meta.cinzas += n; w.text(p.x, p.y - 30, '+' + n + ' cinzas', '#d8c8b0'); Audio2.sfx('shrine'); UI.toast(__L("+{0} Cinzas da Origem (permanentes)", n), 2.5); }
    UI.runHud();
  },
};
Object.assign(ITEMS, {
  lamina_abismo: { nome: __L("Lâmina do Abismo"), tipo: 'arma', icon: 'lamina_eclipse', arma: 'espada', mult: 1.75, crit: 0.1, fanfarra: true, desc: __L("Forjada ao vencer o Abismo da Origem. +75% de dano e +10% de crítico.") },
});
const REWARD_INFO = {
  bencao: (r) => ({ nome: REINOS[r.r].titulo, icon: REINOS[r.r].icon, cor: REINOS[r.r].cor }),
  fruto: () => ({ nome: __L("Fruto da Origem"), icon: 'seiva_viva', cor: '#8fe8a8' }),
  martelo: () => ({ nome: __L("Martelo do Andarilho"), icon: 'martelo_guerra', cor: '#c0c8d8' }),
  ouro: () => ({ nome: __L("Ouro do Abismo"), icon: 'ouro_bruto', cor: '#ffd06a' }),
  vida: () => ({ nome: __L("Coração do Abismo"), icon: 'coracao', cor: '#ff6a7a' }),
  cinzas: () => ({ nome: __L("Cinzas da Origem"), icon: 'urna_cinzas_reais', cor: '#d8c8b0' }),
  descanso: () => ({ nome: __L("Descanso"), icon: 'frasco_vida', cor: '#9fe8ff' }),
  chefe: () => ({ nome: __L("Guardião do Andar"), icon: 'coroa_partida', cor: '#ff5a5a' }),
  saida: () => ({ nome: __L("Saída do Abismo"), icon: 'coracao_da_origem', cor: '#ffe69a' }),
};
const rewInfo = (r) => (REWARD_INFO[r.t] || REWARD_INFO.ouro)(r);

/* ------------------------------------------------------------ entidades do Abismo */
class AbyssDoor extends Ent {
  constructor(d, w) {
    super(d); this.reward = d.reward; this.final = d.final; this.t = Math.random() * 3; this.k = 0;
    this.col = w.addCollider({ x: this.x - 16, y: this.y - 14, w: 32, h: 14, owner: this });
    this.info = rewInfo(this.reward);
  }
  update(dt) {
    this.t += dt;
    const S = Run.room, open = S && S.cleared;
    if (open && this.col.on) { this.col.on = false; Audio2.sfx('door'); }
    if (open) this.k = Math.min(1, this.k + dt * 2);
    const p = G.player;
    if (open && p && !p.dead && Math.abs(p.x - this.x) < 18 && p.y < this.y - 18 && !G.transition) Run.next(this);
  }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    // icone da recompensa sobre a porta
    const im = IMG['ic/' + this.info.icon], by = y - 44 + Math.round(Math.sin(this.t * 2.5) * 2);
    ctx.globalAlpha = 0.35 + Math.sin(this.t * 3) * 0.15; ctx.fillStyle = this.info.cor; ctx.beginPath(); ctx.arc(x, by + 8, 13, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    if (im) ctx.drawImage(im, x - 16, by - 8);
    // grades
    if (this.k < 1) {
      const hh = Math.round(30 * (1 - this.k));
      ctx.fillStyle = '#16141c'; ctx.fillRect(x - 16, y - hh, 32, 3);
      for (let bx = x - 14; bx < x + 16; bx += 5) { ctx.fillStyle = '#16141c'; ctx.fillRect(bx - 1, y - hh, 4, hh); ctx.fillStyle = this.info.cor; ctx.fillRect(bx, y - hh, 1, hh); ctx.fillStyle = '#6d6a7e'; ctx.fillRect(bx + 1, y - hh, 1, hh); }
    }
  }
}
class RunReward extends Ent {
  constructor(x, y, rw) { super(null); this.x = x; this.y = y; this.rw = rw; this.t = 0; this.info = rewInfo(rw); this.r = 6; }
  update(dt) {
    this.t += dt;
    const p = G.player;
    if (this.t > 0.6 && p && !p.dead && dist(p.x, p.y, this.x, this.y) < 16 && !UI.blocking()) { this.remove = true; Run.apply(this.rw); }
  }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy) - 16 + Math.round(Math.sin(this.t * 3) * 2);
    drawShadow(this.x - cx, this.y - cy, 6);
    ctx.globalAlpha = 0.35 + Math.sin(this.t * 4) * 0.15; ctx.fillStyle = this.info.cor; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    const im = IMG['ic/' + this.info.icon]; if (im) ctx.drawImage(im, x - 16, y - 16);
  }
}
class FireBit extends Ent {
  constructor(x, y, dmg) { super(null); this.x = x + rand(-3, 3); this.y = y + rand(-2, 2); this.dmg = dmg; this.t = 0; this.tick = 0; this.hit = new Set(); }
  update(dt) {
    this.t += dt; if (this.t > 1.6) { this.remove = true; return; }
    for (const e of G.world.ents) if (e.hurtable && !e.dead && !this.hit.has(e) && dist(e.x, e.y, this.x, this.y) < e.r + 6) { this.hit.add(e); e.takeHit(this.dmg, 0, 0, { kb: 0, noProc: true, tipo: 'fogo' }); }
  }
  drawFloor(cx, cy) {
    const a = 1 - this.t / 1.6, x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    ctx.globalAlpha = a; ctx.fillStyle = choice(['#ff9a4a', '#ffd06a', '#ff5a2a']); ctx.fillRect(x - 2, y - 3 - Math.round(Math.random() * 3), 4, 4); ctx.globalAlpha = 1;
  }
}
class Bolt extends Ent {
  constructor(x0, y0, x1, y1) { super(null); this.x = x1; this.y = y1; this.x0 = x0; this.y0 = y0; this.t = 0; this.zy = 40; }
  update(dt) { this.t += dt; if (this.t > 0.18) this.remove = true; }
  draw(cx, cy) {
    ctx.strokeStyle = this.t < 0.08 ? '#ffffff' : '#ffe69a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(this.x0 - cx, this.y0 - cy);
    for (let i = 1; i < 5; i++) { const k = i / 5; ctx.lineTo(this.x0 + (this.x - this.x0) * k - cx + rand(-4, 4), this.y0 + (this.y - this.y0) * k - cy + rand(-4, 4)); }
    ctx.lineTo(this.x - cx, this.y - cy); ctx.stroke(); ctx.lineWidth = 1;
  }
}
class AbyssFountain extends Interactable {
  constructor(d, w) { super(d); this.prompt = __L("Beber da Fonte"); this.used = false; this.t = 0; w.addCollider({ x: this.x, y: this.y - 2, r: 9, owner: this }); }
  canInteract() { return !this.used; }
  interact() {
    this.used = true; const p = G.player, s = G.stats(); p.hp = s.maxHp; p.energy = s.maxEnergy; G.flasks = G.maxFlasks + G.run.flaskBonus;
    G.world.addFx('cura', p.x, p.y - 18); Audio2.sfx('heal'); UI.toast(__L("A Fonte do Abismo restaurou tudo."), 2.5);
  }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    drawShadow(x, y, 12);
    ctx.fillStyle = '#2a2430'; ctx.fillRect(x - 13, y - 10, 26, 12); ctx.fillStyle = '#6d6a7e'; ctx.fillRect(x - 12, y - 10, 24, 3);
    ctx.fillStyle = this.used ? '#3a4a5a' : `rgba(124,220,255,${0.7 + Math.sin(this.t * 3) * 0.2})`; ctx.fillRect(x - 10, y - 7, 20, 6);
    ctx.fillStyle = '#4a4458'; ctx.fillRect(x - 3, y - 26, 6, 16); ctx.fillStyle = '#8a8296'; ctx.fillRect(x - 5, y - 28, 10, 3);
    if (!this.used) { ctx.fillStyle = '#bff4ff'; ctx.fillRect(x - 1, y - 24 + Math.round((this.t * 30) % 14), 2, 3); }
  }
}
class AbyssMerchant extends Interactable {
  constructor(d, w) { super(d); this.prompt = __L("Mercador do Abismo"); this.t = 0; w.addCollider({ x: this.x, y: this.y - 2, r: 6, owner: this }); }
  interact() { UI.openLojaAbismo(); }
  update(dt) { this.t += dt; }
  draw(cx, cy) { drawFrame('npc/mercador_idle', Math.floor(this.t * 4) % (SPR['npc/mercador_idle'] ? SPR['npc/mercador_idle'].n : 1), 'down', this.x - cx, this.y - cy, { lut: 'vazio' }); }
}
class AbyssRift extends Interactable {
  constructor(d, w) { super(d); this.prompt = __L("Descer ao Abismo"); this.t = 0; this.iRange = 30; w.addCollider({ x: this.x, y: this.y - 2, r: 8, owner: this }); }
  interact() { abismoEntrar(); }
  update(dt) { this.t += dt; if (Math.random() < dt * 4) G.world.addFx('dissolver_vazio', this.x + rand(-10, 10), this.y - rand(6, 30)); }
  draw(cx, cy) { drawFrame('prop/portal_viagem', Math.floor(this.t * 8) % (SPR['prop/portal_viagem'] ? SPR['prop/portal_viagem'].n : 1), 'down', this.x - cx, this.y - cy, { lut: 'vazio' }); }
  drawTop(cx, cy) {
    const p = G.player;
    if (p && dist(p.x, p.y, this.x, this.y) < 90) drawText(__L("ABISMO"), Math.round(this.x - cx), Math.round(this.y - cy - 52), 'critico', true, 0.9);
  }
}
class AbyssMirror extends Interactable {
  constructor(d, w) { super(d); this.prompt = __L("Espelho da Origem"); this.t = 0; w.addCollider({ x: this.x, y: this.y - 2, r: 7, owner: this }); }
  interact() { UI.openEspelho(); }
  update(dt) { this.t += dt; }
  draw(cx, cy) {
    const x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    drawShadow(x, y, 8);
    ctx.fillStyle = '#1a1220'; ctx.fillRect(x - 10, y - 36, 20, 36);
    ctx.fillStyle = '#c9962a'; ctx.fillRect(x - 9, y - 35, 18, 34);
    ctx.fillStyle = '#2a1a3a'; ctx.fillRect(x - 7, y - 33, 14, 28);
    const s = Math.sin(this.t * 1.7) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(193,156,255,${0.35 + s * 0.35})`; ctx.fillRect(x - 6, y - 32 + Math.round(s * 10), 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 5, y - 31, 2, 20);
    ctx.fillStyle = '#6a4a1a'; ctx.fillRect(x - 11, y - 2, 22, 3);
  }
}
async function abismoEntrar() {
  if (G.cutscene) return;
  G.cutscene = true;
  try {
    const m = G.meta;
    await say(__L("Fenda do Abismo"), __L("Uma rachadura na própria Origem. Lá embaixo, os reinos sonham com o que poderiam ter sido — e mudam a cada descida."));
    const c = await choose(__L("Fenda do Abismo"), __L("Descer ao Abismo? Você ganha bênçãos dos 5 reinos durante a descida, mas elas se perdem ao voltar. Cinzas da Origem são permanentes (você tem {0}).", m.cinzas), [__L("Descer"), __L("Agora não")]);
    if (c === 0) { G.cutscene = false; Run.start(); }
  } finally { G.cutscene = false; }
}

/* =====================================================================
   Estado do jogo, progressao, inventario, mapas, salvamento e laco.
   ===================================================================== */
const ATTRS = {
  vigor: [__L("Vigor"), __L("+12 de vida máxima")], vontade: [__L("Vontade"), __L("+8 de energia e mais dano das habilidades")],
  folego: [__L("Fôlego"), __L("+8 de resistência")], forca: [__L("Força"), __L("+8% de dano das armas")], destreza: [__L("Destreza"), __L("+1,5% de chance de crítico")],
};

const G = {
  state: 'boot', world: null, player: null, boss: null, bossBar: null, hs: 0, cutscene: false, transition: false, noise: null,
  reset() {
    this.flags = {}; this.inv = { espada_andarilho: 1, capuz_andarilho: 1, ervas: 1 };
    this.equip = { arma: 'espada_andarilho', armadura: 'capuz_andarilho', amuleto: null };
    this.attrs = { vigor: 0, vontade: 0, folego: 0, forca: 0, destreza: 0 };
    this.level = 1; this.ecos = 0; this.flasks = 3; this.maxFlasks = 3;
    this.quests = { raizes: 0, medalhao: -1 }; this.upgrades = { espada: 0, machado: 0, arco: 0, cajado: 0 };
    this.killed = {}; this.lostEcos = null; this.lastShrine = null; this.playTime = 0; this.deaths = 0; this.explored = {}; this.qprog = {}; this.meta = { cinzas: 0, espelho: {}, runs: 0, vitorias: 0, melhor: 0 }; this.run = null; this.bestiario = {}; this.ciclo = 1;
    this.bossBar = null; this.boss = null; this.stats_hurt = 0;
  },
  stats() {
    const a = this.attrs, ar = ITEMS[this.equip.armadura] || {}, am = this.equip.amuleto ? ITEMS[this.equip.amuleto] : {}, wp = ITEMS[this.equip.arma] || {};
    const fr = (id) => ((this.inv[id] || 0) > 0 ? 1 : 0);
    const s = {
      maxHp: 100 + 12 * a.vigor + 20 * fr('fragmento_vida') + 10 * (this.inv.recipiente_vida || 0), maxStam: 80 + 8 * a.folego,
      maxEnergy: 40 + 8 * a.vontade + (ar.energy || 0) + (am.energy || 0) + 15 * fr('fragmento_memoria'),
      dmgMult: 1 + 0.08 * a.forca + (am.dmg || 0) + 0.1 * fr('fragmento_forca'),
      crit: 0.08 + 0.015 * a.destreza + (ar.crit || 0) + (am.crit || 0) + (wp.crit || 0) + 0.05 * fr('fragmento_sombras'),
      def: (ar.def || 0) + (am.def || 0), regen: am.regen || 0, eregen: 1 + (ar.eregen || 0) + (am.eregen || 0),
      boltMult: 1 + (am.bolt || 0) + 0.4 * fr('fragmento_conhecimento'),
    };
    if (this.run) Run.stats(s);
    return s;
  },
  levelCost() { return 30 + this.level * 25; },
  has(id, q) { return (this.inv[id] || 0) >= (q || 1); },
  giveItem(id, q, notify) {
    q = q || 1;
    const it = ITEMS[id];
    if (!it) return;
    if (it.tipo === 'arma' || it.tipo === 'armadura' || it.tipo === 'amuleto') this.inv[id] = 1; else this.inv[id] = (this.inv[id] || 0) + q;
    if (notify) { UI.itemToast(id, q); Audio2.sfx('pickup'); if (it.fanfarra && !this._loja) UI.itemGet(id); }
    this.onEvent('item', id);
  },
  takeItem(id, q) { this.inv[id] = Math.max(0, (this.inv[id] || 0) - (q || 1)); if (!this.inv[id]) delete this.inv[id]; },
  quest(id) { return this.quests[id] === undefined ? -1 : this.quests[id]; },
  setQuest(id, step) {
    if (this.quests[id] === step) return;
    this.quests[id] = step;
    const Q = QUESTS[id];
    const done = step >= Q.passos.length - 1;
    UI.questToast(Q.titulo, typeof questText === 'function' ? questText(id) : Q.passos[step], done);
    UI.updateTracker();
  },
  onEvent(kind, id) {
    if (typeof Side !== 'undefined') Side.onEvent(kind, id);
    if (kind === 'item' && typeof Zelda !== 'undefined') Zelda.onItem(id);
    if (kind === 'item' && id === 'semente_raiz' && this.quest('raizes') === 2) this.setQuest('raizes', 3);
    if (kind === 'item' && id === 'medalhao' && this.quest('medalhao') < 1) this.setQuest('medalhao', 1);
    if (kind === 'item' && id === 'selo_kael' && this.quest('cinzas') === 1) this.setQuest('cinzas', 2);
    if (kind === 'item' && FRAGS.includes(id) && this.world) setTimeout(() => this.updateFragQuest(), 50);
    if (kind === 'item' && id === 'nucleo_arcano' && this.quest('caminho') === 1) this.setQuest('caminho', 2);
    if (kind === 'door' && id === 'portao_cidadela' && this.quest('cinzas') <= 2) this.setQuest('cinzas', 3);
    if (kind === 'door' && id === 'arquivo_nomes' && this.quest('biblioteca') >= 0 && this.quest('biblioteca') < 2) this.setQuest('biblioteca', 2);
  },
  chapter() { return this.flags.capitulo || 1; },
  updateFragQuest() {
    const n = fragCount();
    let s = Math.min(5, n);
    if (this.flags.portal_ativo) s = 6;
    if (this.flags.origem_derrotada) s = 7;
    if (s === 0 && this.quest('fragmentos') < 0) return;
    if (this.quest('fragmentos') !== s) this.setQuest('fragmentos', s);
  },
  onKill(e) {
    if (e.d && e.idx !== undefined) { (this.killed[this.world.key] = this.killed[this.world.key] || []).push(e.idx); }
  },
  spawnEcos(x, y, total) {
    let n = Math.min(5, Math.max(1, Math.round(total / 8)));
    for (let i = 0; i < n; i++) {
      const v = i === n - 1 ? total - Math.floor(total / n) * (n - 1) : Math.floor(total / n);
      this.world.ents.push(new Pickup(x, y - 4, 'ecos', v));
    }
  },
  spawnItem(x, y, id) { this.world.ents.push(new Pickup(x, y - 4, 'item', id, 1)); },
  nearInteract() {
    const p = this.player; let best = null, bd = 1e9;
    for (const e of this.world.ents) {
      if (!e.interactable || e.dead || !e.canInteract()) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < e.iRange && d < bd) { bd = d; best = e; }
    }
    return best;
  },
  toast(msg, dur) { UI.toast(msg, dur); },
  say(title, text) {
    if (this.cutscene) return;
    this.cutscene = true;
    UI.talk(title, text).then(() => { this.cutscene = false; });
  },
  hitstop(t) { this.hs = Math.max(this.hs, t); },

  /* ------------------------------------------------------------ mapas */
  loadMap(key, tx, ty, dir, opts) {
    opts = opts || {};
    if (this.world && !opts.scenic) this.explored[this.world.key] = Array.from(this.world.explored);
    const w = new World(key);
    this.world = w; this.boss = null; this.bossBar = null;
    if (this.explored[key]) w.explored.set(this.explored[key].slice(0, w.explored.length));
    Zelda.onLoad(w);
    const killed = new Set(this.killed[key] || []);
    const defs = MAPS[key].ents;
    // zonas seguras: o inicio do jogo e o entorno de cada Lume (inimigos nao entram nem perseguem ali)
    w.safe = [];
    for (const d of defs) {
      if (d.t === 'safe') w.safe.push({ x: d.x * TILE, y: d.y * TILE, r: (d.r || 8) * TILE, ring: true, nome: d.nome });
      else if (d.t === 'shrine') w.safe.push({ x: d.x * TILE, y: d.y * TILE, r: 5 * TILE });
    }
    const naZona = (d) => w.safe.some((z) => z.ring && Math.hypot(d.x * TILE - z.x, d.y * TILE - z.y) < z.r + 3 * TILE);
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (d.vila && !Mundo.mostra(d)) continue; // vilas evoluem com o progresso
      let e = null;
      switch (d.t) {
        case 'prop': if (SPR['prop/' + d.n]) e = CORTAVEL.has(d.n) && !opts.scenic ? new Bush(d) : new Prop(d, w); break;
        case 'rachada': if (!this.flags['rachada_' + d.id]) e = new CrackedRock(d, w); break;
        case 'poste_gancho': e = new HookPost(d, w); break;
        case 'bloco': {
          e = new PushBlock(d, w);
          const pl = defs.find((x) => x.t === 'placa_pressao');
          if (pl && this.flags[pl.flag]) { e.x = pl.x * TILE; e.y = pl.y * TILE; e.locked = true; moveCollider(w, e.col, e.x - 8, e.y - 8); }
          break;
        }
        case 'placa_pressao': e = new Plate(d); break;
        case 'grade': e = new Gate(d, w); break;
        case 'cristal': e = new CrystalSwitch(d); break;
        case 'porta_chave': e = new KeyDoor(d, w); break;
        case 'ab_porta': e = new AbyssDoor(d, w); break;
        case 'ab_fonte': e = new AbyssFountain(d, w); break;
        case 'ab_mercador': e = new AbyssMerchant(d, w); break;
        case 'abismo_fenda': e = new AbyssRift(d, w); break;
        case 'espelho': e = new AbyssMirror(d, w); break;
        case 'pot': e = new Pot(d, w); break;
        case 'chest': e = new Chest(d, w); break;
        case 'lever': e = new Lever(d, w); break;
        case 'runedoor': e = new RuneDoor(d, w); break;
        case 'templedoor': e = new TempleDoor(d, w); break;
        case 'barrier': e = new Barrier(d, w); break;
        case 'bossgate': e = new BossGate(d, w); break;
        case 'shrine': e = new Shrine(d, w); break;
        case 'lore': e = new Lore(d, w); break;
        case 'npc': e = new NPC(d, w); break;
        case 'hint': e = new Hint(d); break;
        case 'exit': e = new Exit(d); break;
        case 'ring': e = new Ring(d); break;
        case 'enemy': if (!killed.has(i) && !opts.scenic && !naZona(d) && !Mundo.semVazio(d)) { e = mkEnemy(d, d.k); if (e) e.idx = i; } break;
        case 'miniboss': if (!this.flags['morto_' + d.id] && !opts.scenic) e = new MiniBoss(d, d.k); break;
        case 'boss': { if (opts.scenic) break; const b = new (BOSS_CLASSES[d.k] || Guardian)(d); if (!b.remove) { e = b; this.boss = b; } break; }
        case 'echo': e = new EchoOrb(d); break;
        case 'page': if (!this.flags[d.id]) e = new PageNote(d); break;
        case 'memoria': if (!this.flags[d.id]) e = new Memoria(d); break;
        case 'board': e = new Board(d, w); break;
        case 'portal': e = new Portal(d); break;
        default: break;
      }
      if (e) { if (e instanceof Enemy) { e.updateDead = true; e.drawDead = true; } w.ents.push(e); }
    }
    let px = tx, py = ty;
    if (px === undefined) { const st = defs.find((d) => d.t === 'start'); px = st ? st.x : w.W / 2; py = st ? st.y : w.H / 2; }
    if (!this.player) this.player = new Player(px * TILE, py * TILE);
    const p = this.player;
    p.x = px * TILE; p.y = py * TILE; p.kbx = p.kby = 0; p.dir = dir || p.dir; p.updateDead = true; p.drawDead = true;
    if (!p.dead) p.setState('idle');
    w.ents.push(p);
    if (!opts.scenic) this.desencalha(p);
    if (this.lostEcos && this.lostEcos.map === key) w.ents.push(Object.assign(new Pickup(this.lostEcos.x, this.lostEcos.y, 'lost', this.lostEcos.val), { vx: 0, vy: 0, vz: 0, t: 1 }));
    w.updateCamera(p, 0, true);
    w.updateZone(true); w.updateLocal(true);
    if (opts.scenic) return;
    Audio2.music(w.musicNow());
    if (w.cz && w.cz.key === 'floresta' && this.quest('raizes') === 0) this.setQuest('raizes', 1);
    if (key === 'arena' && this.quest('raizes') === 4) this.setQuest('raizes', 5);
    if ((key === 'vazio' || key === 'origem') && this.quest('fragmentos') === 6) this.setQuest('fragmentos', 6);
    if (key === 'kael_trono' && this.quest('cinzas') === 2) this.setQuest('cinzas', 3);
    Side.onEnter(key);
    if (key === 'abismo' && this.run) Run.onLoaded(w);
    UI.updateTracker();
  },
  /* entrou (ou saiu) de um local nomeado */
  onLocalEnter(l) {
    if (!this.bossBar && !Cine.active) Audio2.music(this.world.musicNow());
    if (!l) return;
    const first = !this.flags['local_' + l.id];
    this.flags['local_' + l.id] = true;
    const now = performance.now();
    this._lb = this._lb || {};
    if (!first && now - (this._lb[l.id] || 0) < 90000) return;
    this._lb[l.id] = now;
    const z = this.world.cz;
    UI.areaBanner(l.nome, first ? __L("Local descoberto") : (z ? z.nome : ''));
    if (first) { Audio2.sfx('shrine'); this.ecos += 15; }
  },
  /* entrou numa regiao do mundo aberto */
  onZoneEnter(z) {
    if (!z) return;
    if (!this.bossBar) Audio2.music(this.world.musicNow());
    const first = !this.flags['zona_' + z.key];
    this.flags['zona_' + z.key] = true;
    if (z.key === 'floresta' && this.quest('raizes') === 0) this.setQuest('raizes', 1);
    if (first && ARRIVAL[z.key]) { Story.discover(z); return; }
    const lv = z.nivel > 1 ? __L(" · nível sugerido {0}", z.nivel) : '';
    UI.areaBanner(z.nome, z.dom + (z.nivel > this.level + 2 ? lv : ''));
    UI.updateTracker();
  },
  changeMap(key, tx, ty, dir) {
    if (this.transition) return;
    this.transition = true;
    UI.fade(true, () => {
      const first = !this.flags['visitou_' + key];
      this.flags['visitou_' + key] = true;
      this.loadMap(key, tx, ty, dir);
      this.autosave();
      UI.fade(false, () => { this.transition = false; });
      if (first && key === 'vazio') Story.limiar();
      else if (first && key !== 'mundo') UI.areaBanner(MAPS[key].name);
    });
  },
  restAt(sh) {
    this.lastShrine = { map: this.world.key, x: sh.x / TILE, y: sh.y / TILE + 1.4, nome: sh.nome };
    this.flags['lume_' + sh.id] = { map: this.world.key, x: sh.x / TILE, y: sh.y / TILE + 1.4, nome: sh.nome };
    const s = this.stats(), p = this.player;
    p.hp = s.maxHp; p.stam = s.maxStam; p.energy = s.maxEnergy; this.flasks = this.maxFlasks;
    Audio2.sfx('shrine');
    this.world.addFx('cura', p.x, p.y - 18);
    // inimigos comuns retornam
    if (Object.keys(this.killed).length) {
      this.killed = {};
      const px = p.x / TILE, py = p.y / TILE, d = p.dir;
      this.loadMap(this.world.key, px, py, d);
    }
    this.autosave();
    UI.openShrine(sh);
  },
  startBossIntro(b) { Story.bossIntro(b); },
  onBossDefeated(b) {
    this.flags[b.def.flag] = true; this.bossBar = null;
    if (b.def.ecos) this.spawnEcos(b.x, b.y, b.def.ecos);
    UI.banner(b.k === 'a_origem' ? __L("A ORIGEM SE CALA") : __L("INIMIGO DERROTADO"), b.def.nome);
    Audio2.sfx('levelup');
    setTimeout(() => Story.bossDefeated(b), 2400);
  },
  onPlayerDeath() {
    if (this.run) { Run.lose(); return; }
    if (this.ecos > 0) this.lostEcos = { map: this.world.key, x: this.player.x, y: this.player.y, val: this.ecos };
    this.ecos = 0;
    UI.showDeath();
  },
  respawn() {
    // limpa qualquer coisa que tenha ficado presa durante a morte (cena, dialogo, menus, camera lenta)
    try { if (Cine.active) Cine.end(); } catch (e) { /* segue */ }
    if (UI.dlg) { UI.dlgQ = []; try { UI.closeDlg(0); } catch (e) { UI.dlg = null; } }
    UI.stack = []; UI.deathOpen = false;
    this.cutscene = false; this.cine = false; this.transition = false; this.hs = 0; this.slowmo = 0; this.erased = null;
    Input.clear();
    let s = this.lastShrine;
    if (!s || !MAPS[s.map]) {
      const st = MAPS.mundo.ents.find((d) => d.t === 'start');
      s = { map: 'mundo', x: st ? st.x : 73, y: st ? st.y : 94.5 };
    }
    this.killed = {};
    const p = this.player;
    p.dead = false; p.deathShown = false;
    const st = this.stats();
    p.hp = st.maxHp; p.stam = st.maxStam; p.energy = st.maxEnergy; this.flasks = this.maxFlasks;
    p.iframes = 2.5; p.alt = 0; p.riposteT = 0; p.critProx = false; p.kbx = p.kby = 0; p.cineMove = null; p.forceFrame = undefined; p.hidden = false;
    if (p.status) p.status = {};
    this.loadMap(s.map, s.x, s.y, 'down');
    p.setState('idle');
    this.desencalha(p);
    this.autosave();
    UI.fade(false);
    UI.toast(__L("Você renasceu no Lume. Ao redor dos Lumes você está a salvo."));
    this.zonaSegura(p, 5);
  },
  /* o ponto esta dentro de uma zona segura? */
  seguro(x, y) {
    const s = this.world && this.world.safe;
    if (!s || !s.length || this.run) return null;
    for (const z of s) if ((x - z.x) * (x - z.x) + (y - z.y) * (y - z.y) < z.r * z.r) return z;
    return null;
  },
  /* tira o heroi de dentro de paredes, pilares ou agua (procura o ponto livre mais proximo) */
  desencalha(p) {
    const w = this.world, mask = SOLID_WALL | SOLID_LIQ;
    if (!w.hits(p.x, p.y, p.r, mask, p)) return false;
    for (let rad = 4; rad <= 160; rad += 4) {
      const n = Math.max(8, Math.round(rad / 2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / 2;
        const x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad;
        if (!w.hits(x, y, p.r, mask, p)) { p.x = x; p.y = y; w.updateCamera(p, 0, true); return true; }
      }
    }
    return false;
  },
  /* afasta inimigos comuns de perto do heroi (renascer / inicio) */
  zonaSegura(p, tiles) {
    const R = tiles * TILE;
    for (const e of this.world.ents) {
      if (!(e instanceof Enemy) || e instanceof MiniBoss || e.dead || e === p) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < R) {
        const a = Math.atan2(e.y - p.y, e.x - p.x), x = p.x + Math.cos(a) * (R + 40), y = p.y + Math.sin(a) * (R + 40);
        if (!this.world.hits(x, y, e.r || 8, SOLID_WALL | SOLID_LIQ, e)) { e.x = x; e.y = y; e.hx = x; e.hy = y; }
        if (e.set) e.set('idle', 'idle');
      }
    }
  },

  /* ------------------------------------------------------------ salvamento */
  serialize() {
    const p = this.player;
    if (this.world) this.explored[this.world.key] = Array.from(this.world.explored);
    const ex = {};
    for (const [k, v] of Object.entries(this.explored)) ex[k] = v.map((b) => (b ? 1 : 0)).join('');
    const o = {
      v: 5, zona: this.world.cz ? this.world.cz.nome : this.world.def.name, map: this.world.key, x: p.x / TILE, y: p.y / TILE, dir: p.dir, hp: p.hp, flags: this.flags, inv: this.inv, equip: this.equip,
      attrs: this.attrs, level: this.level, ecos: this.ecos, flasks: this.flasks, maxFlasks: this.maxFlasks, quests: this.quests,
      upgrades: this.upgrades, killed: this.killed, lostEcos: this.lostEcos, lastShrine: this.lastShrine, playTime: this.playTime,
      deaths: this.deaths, explored: ex, qprog: this.qprog, ciclo: this.ciclo || 1, ew: this.world.key === 'mundo' ? this.world.W : undefined, meta: this.meta, bestiario: this.bestiario,
    };
    delete ex.abismo;
    if (this.run || this.world.key === 'abismo') {
      const v = (this.run && this.run.volta) || { x: RW('ruinas', 7, 13)[1], y: RW('ruinas', 7, 13)[2] };
      o.map = 'mundo'; o.x = v.x; o.y = v.y; o.zona = __L("Ruínas do Despertar"); o.ew = MAPS.mundo.w; o.hp = this.stats().maxHp;
      o.flags = Object.fromEntries(Object.entries(this.flags).filter(([k]) => !k.startsWith('ab_') && !k.startsWith('morto_ab_')));
    }
    return o;
  },
  autosave() {
    if (this.state !== 'play' || !this.world || !this.player || this.player.dead || this.noSave) return;
    try { Save.write(this.serialize()); UI.saveIcon(); } catch (e) { console.warn('save falhou', e); }
  },
  convertSave(d) {
    const R = (d.v || 1) < 5 && MAPS.mundo.regionsV4 ? MAPS.mundo.regionsV4 : MAPS.mundo.regions; // saves antigos: primeiro para o layout v4

    const cv = (o, px) => { if (o && R[o.map]) { const [ox, oy] = R[o.map]; o.x += ox * (px ? TILE : 1); o.y += oy * (px ? TILE : 1); o.map = 'mundo'; } };
    if (R[d.map]) { const [ox, oy] = R[d.map]; d.x += ox; d.y += oy; d.map = 'mundo'; }
    cv(d.lastShrine); cv(d.lostEcos, true);
    for (const v of Object.values(d.flags || {})) if (v && typeof v === 'object' && v.map) cv(v);
    if (d.killed) for (const k of Object.keys(d.killed)) if (R[k]) delete d.killed[k];
    if (d.explored) for (const k of Object.keys(d.explored)) if (R[k]) delete d.explored[k];
    const F = d.flags || {};
    if (F.visitou_ruinas || F.visitou_floresta) { F.zona_ruinas = true; F.zona_floresta = true; }
    for (const [n, k] of [[2, 'kael'], [3, 'nyth'], [4, 'ilyra'], [5, 'erynd']]) if (F['cap' + n + '_iniciado']) F['zona_' + k] = true;
    if (d.quests && d.quests.caminho > 3) d.quests.caminho = 3;
    if ((d.v || 1) < 4) {
      if (d.killed) delete d.killed.mundo;
      const old = d.explored && d.explored.mundo, nw = 200, nh = 120;
      if (old && old.length === 146 * 98) {
        const arr = new Array(nw * nh).fill('0');
        for (let y = 0; y < 98; y++) for (let x = 0; x < 146; x++) arr[y * nw + x] = old[y * 146 + x];
        d.explored.mundo = arr.join('');
      } else if (d.explored) delete d.explored.mundo;
    }
    if ((d.v || 1) < 5) this.remapV5(d);
    if ((d.v || 1) < 3 && d.inv) {
      const n = ['fragmento_vida', 'fragmento_forca', 'fragmento_sombras', 'fragmento_memoria', 'fragmento_conhecimento'].filter((k) => d.inv[k] > 0).length;
      if (n > 0 && !(d.quests.fragmentos >= 0)) d.quests.fragmentos = Math.min(5, n);
    }
    return d;
  },
  /* saves antigos (v4): os reinos foram afastados para caber as estradas -> converte as coordenadas do mundo */
  remapV5(d) {
    const V4 = MAPS.mundo.regionsV4, NV = MAPS.mundo.regions;
    if (!V4) return;
    const ks = ['ruinas', ...Object.keys(V4).filter((k) => k !== 'ruinas')];
    const reg = (x, y) => {
      let best = null, bd = 1e9;
      for (const k of ks) {
        const [ox, oy, w, h] = V4[k], dx = Math.max(ox - x, 0, x - (ox + w)), dy = Math.max(oy - y, 0, y - (oy + h));
        if (!dx && !dy) return k;
        if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = k; }
      }
      return best;
    };
    const mv = (o, px) => {
      if (!o || o.map !== 'mundo') return;
      const f = px ? TILE : 1, k = reg(o.x / f, o.y / f);
      o.x += (NV[k][0] - V4[k][0]) * f; o.y += (NV[k][1] - V4[k][1]) * f;
    };
    mv(d); mv(d.lastShrine); mv(d.lostEcos, true);
    for (const v of Object.values(d.flags || {})) if (v && typeof v === 'object' && v.map) mv(v);
    if (d.killed) delete d.killed.mundo;
    const old = d.explored && d.explored.mundo;
    if (old && old.length === 200 * 120) {
      const nw = MAPS.mundo.w, arr = new Array(nw * MAPS.mundo.h).fill('0');
      for (const k of ks.slice().reverse()) {
        const [ox, oy, w, h] = V4[k], [nx, ny] = NV[k];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (old[(oy + y) * 200 + ox + x] === '1') arr[(ny + y) * nw + nx + x] = '1';
      }
      d.explored.mundo = arr.join('');
    } else if (d.explored && old) delete d.explored.mundo;
  },
  load(d) {
    d = this.convertSave(d);
    if (!MAPS[d.map] || d.map === 'abismo') { d.map = 'mundo'; d.x = RW('ruinas', 7, 13)[1]; d.y = RW('ruinas', 7, 13)[2]; }
    for (const k of Object.keys(d.flags || {})) if (k.startsWith('ab_') || k.startsWith('morto_ab_')) delete d.flags[k];
    this.reset();
    for (const k of ['flags', 'inv', 'equip', 'attrs', 'level', 'ecos', 'flasks', 'maxFlasks', 'quests', 'upgrades', 'killed', 'lostEcos', 'lastShrine', 'playTime', 'deaths', 'qprog', 'meta', 'bestiario', 'ciclo'])
      if (d[k] !== undefined) this[k] = d[k];
    this.explored = {};
    for (const [k, v] of Object.entries(d.explored || {})) this.explored[k] = Array.from(v, (c) => (c === '1' ? 1 : 0));
    this.player = null; this.world = null;
    this.state = 'play';
    this.loadMap(d.map, d.x, d.y, d.dir);
    if (d.hp) this.player.hp = Math.min(this.stats().maxHp, d.hp);
    this.updateFragQuest();
  },
  newGame() { Story.opening(); },

};
G.reset();

/* ------------------------------------------------------------ laco principal */
let _last = performance.now();
/* nomes de lugares a partir de chaves (o save guarda chaves; os nomes saem no idioma atual) */
function nomeLugar(k) {
  if (!k) return '';
  const z = MAPS.mundo && MAPS.mundo.zones ? MAPS.mundo.zones.find((q) => q.key === k) : null;
  return z ? z.nome : (MAPS[k] ? MAPS[k].name : '');
}
function nomeLugarSave(sv) {
  const m = MAPS[sv.map];
  if (!m) return __L("Mundo de Jynwarth");
  if (m.zones) { const z = m.zones.find((q) => sv.x >= q.x && sv.x < q.x + q.w && sv.y >= q.y && sv.y < q.y + q.h); if (z) return z.nome; }
  return m.name;
}
function nomeLume(id, v) {
  const m = MAPS[v.map], e = m && m.ents.find((q) => q.t === 'shrine' && q.id === id);
  return e && e.name ? e.name : v.nome;
}
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - _last) / 1000)); _last = now;
  try {
    pollGamepad();
    UI.update(dt);
    Cine.update(dt);
    const playing = G.state === 'play' && !UI.stack.length && !UI.deathOpen && !UI.endOpen && !UI.introOpen && !Cine.active;
    if (document.body.classList.contains('playing') !== playing) document.body.classList.toggle('playing', playing);
    if (Cine.active && Cine.scene) {
      Cine.drawScene(dt);
    } else if (G.state === 'play' && G.world) {
      if (!UI.blocking() && !G.transition && !G.player.dead && !Cine.active) {
        if (Input.pressed('pause')) UI.openPause();
        else if (Input.pressed('inventory')) UI.openInventory();
        else if (Input.pressed('map')) UI.openMap();
        else if (Input.pressed('quests')) UI.openQuests();
      }
      if ((!UI.blocking() || (Cine.active && !UI.stack.length)) && !G.transition) {
        if (G.hs > 0) G.hs -= dt;
        else {
          let wdt = dt;
          if (G.slowmo > 0) { G.slowmo -= dt; wdt = dt * 0.3; }
          G.world.update(wdt); if (!Cine.active) G.playTime += dt; if (G.noise) G.noise.t += dt;
        }
      }
      let camT = Cine.target();
      if (!camT) {
        const b = G.bossBar && G.bossBar.ent, p = G.player;
        camT = b && b.big && b.active && !b.dead ? { x: p.x * 0.7 + b.x * 0.3, y: p.y * 0.7 + (b.y - (b.k === 'a_origem' ? 70 : 34)) * 0.3 } : null;
        if (!camT) { // camera olha um pouco para onde o heroi anda
          const lx = clamp((p.vx || 0) * 0.24, -30, 30), ly = clamp((p.vy || 0) * 0.18, -20, 20);
          G._look = G._look || { x: 0, y: 0 }; const kk = 1 - Math.exp(-3 * dt);
          G._look.x += (lx - G._look.x) * kk; G._look.y += (ly - G._look.y) * kk;
          camT = { x: p.x + G._look.x, y: p.y + G._look.y };
        }
      }
      if (G.player.dead && !G.player.deathShown && !G.run) { G._mortoT = (G._mortoT || 0) + dt; if (G._mortoT > 4) { G._mortoT = 0; G.player.deathShown = true; if (Cine.active) Cine.end(); if (UI.dlg) { UI.dlgQ = []; UI.closeDlg(0); } UI.stack = []; G.cutscene = false; G.onPlayerDeath(); } } else G._mortoT = 0;
      G.world.updateCamera(camT, dt);
      G.world.draw();
      if (!Cine.active) UI.drawHUD(); else { UI.promptEl.classList.remove('on'); UI.bossEl.classList.remove('on'); }
      document.body.classList.toggle('hudon', !Cine.active);
    } else if (G.state === 'title') { document.body.classList.remove('hudon'); Title.draw(dt); }
    else UI.drawBackground(dt);
  } catch (e) { console.error(e); UI.fatal(e); }
  Input.endFrame();
  requestAnimationFrame(frame);
}

/* =====================================================================
   Interface: HUD (canvas), dialogos, menus (DOM), toque, telas.
   ===================================================================== */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const $ = (s) => document.querySelector(s);
const iconImg = (id, cls) => h('img', { src: ASSETS.img['ic/' + (ITEMS[id] ? ITEMS[id].icon : id)], class: cls || 'ico', alt: '' });

const UI = {
  stack: [], dlg: null, toasts: [], focusI: 0, deathOpen: false, endOpen: false, introOpen: false,
  init() {
    this.ov = $('#overlay'); this.dlgEl = $('#dialog'); this.toastEl = $('#toasts'); this.trackEl = $('#tracker');
    this.promptEl = $('#prompt'); this.bannerEl = $('#banner'); this.fadeEl = $('#fade'); this.bossEl = $('#bossname');
    const r = document.documentElement.style;
    r.setProperty('--panel', `url(${ASSETS.img['ui/painel']})`);
    r.setProperty('--panel2', `url(${ASSETS.img['ui/painel_ferro']})`);
    r.setProperty('--dlg', `url(${ASSETS.img['ui/caixa_dialogo']})`);
    r.setProperty('--slot', `url(${ASSETS.img['ui/slot_normal']})`);
    r.setProperty('--slotsel', `url(${ASSETS.img['ui/slot_selecionado']})`);
    r.setProperty('--sloteq', `url(${ASSETS.img['ui/slot_equipado']})`);
    r.setProperty('--btn', `url(${ASSETS.img['ui/botao_normal']})`);
    r.setProperty('--btnh', `url(${ASSETS.img['ui/botao_hover']})`);
    r.setProperty('--plate', `url(${ASSETS.img['ui/placa_nome']})`);
    this.dlgEl.addEventListener('pointerdown', (e) => { if (!e.target.closest('.choice')) { e.preventDefault(); this.advance(); } });
    $('#wrap').addEventListener('pointerdown', (e) => { if (this.dlg && !e.target.closest('#dialog')) { e.preventDefault(); this.advance(); } });
    this.ov.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b) Audio2.sfx('menu'); });
    Touch.init();
  },
  blocking() { return !!this.dlg || this.stack.length > 0 || this.deathOpen || this.endOpen || this.introOpen || this.igOpen; },
  anyOpen() { return this.blocking(); },
  update(dt) {
    if (this.igOpen) {
      this.igT += dt;
      if ((this.igT > 0.9 && (Input.pressed('confirm') || Input.pressed('attack') || Input.pressed('interact'))) || this.igT > 5) this.nextItemGet();
      for (const a of ['attack', 'interact', 'confirm', 'heavy', 'dodge', 'tool', 'flask', 'skill1', 'skill2']) Input.consume(a);
    }
    // toasts
    for (const t of this.toasts) { t.t += dt; if (t.t > t.dur && !t.gone) { t.gone = true; t.el.classList.add('out'); setTimeout(() => t.el.remove(), 400); } }
    this.toasts = this.toasts.filter((t) => !t.gone || t.t < t.dur + 0.5);
    // dialogo
    if (this.dlg) {
      const d = this.dlg;
      if (d.shown < d.text.length) {
        const before = Math.floor(d.shown);
        d.shown = Math.min(d.text.length, d.shown + dt * 55);
        if (Math.floor(d.shown) !== before && Math.floor(d.shown) % 3 === 0) Audio2.sfx('talk');
        d.tEl.textContent = d.text.slice(0, Math.floor(d.shown));
        if (d.shown >= d.text.length && d.opts) this.showChoices();
      }
      if (d.opts && d.shown >= d.text.length) {
        if (Input.pressed('up') || Input.pressed('left')) this.focusChoice(-1);
        if (Input.pressed('down') || Input.pressed('right')) this.focusChoice(1);
        if (Input.pressed('confirm') || Input.pressed('attack') || Input.pressed('interact')) { const b = d.cEl.querySelectorAll('.choice')[d.ci]; if (b) b.click(); }
      } else if (Input.pressed('confirm') || Input.pressed('attack') || Input.pressed('interact') || Input.pressed('dodge')) this.advance();
      Input.consume('attack'); Input.consume('interact'); Input.consume('dodge'); Input.consume('confirm');
      return;
    }
    // menus
    if (this.stack.length || this.deathOpen || this.endOpen || G.state === 'title') {
      const wasOpen = this.stack.length > 0;
      const btns = Array.from(this.ov.querySelectorAll('.btn:not([disabled])')).filter((b) => b.offsetParent !== null);
      if (btns.length) {
        let i = btns.indexOf(document.activeElement);
        const mv = (k) => { i = i < 0 ? 0 : (i + k + btns.length) % btns.length; btns[i].focus(); Audio2.sfx('menu'); };
        if (Input.pressed('down') || Input.pressed('right')) mv(1);
        if (Input.pressed('up') || Input.pressed('left')) mv(-1);
        if ((Input.pressed('confirm') || Input.pressed('attack') || Input.pressed('interact')) && i >= 0) { btns[i].click(); }
      }
      if ((Input.pressed('pause') || Input.pressed('inventory') && this.top() === 'inv' || Input.pressed('map') && this.top() === 'map' || Input.pressed('quests') && this.top() === 'quests') && this.stack.length) this.back();
      if (wasOpen || this.stack.length) { for (const a of ['attack', 'interact', 'confirm', 'pause', 'inventory', 'map', 'quests', 'heavy', 'dodge', 'skill1', 'skill2', 'flask', 'tool']) Input.consume(a); }
    }
  },

  /* ------------------------------------------------------------ dialogo */
  talk(who, text) { return new Promise((res) => this.openDlg(who, text, null, res)); },
  choose(who, text, opts) { return new Promise((res) => this.openDlg(who, text, opts, res)); },
  openDlg(who, text, opts, res) {
    if (this.dlg) { (this.dlgQ = this.dlgQ || []).push([who, text, opts, res]); return; }
    const el = this.dlgEl;
    el.innerHTML = '';
    const tEl = h('div', { class: 'dtext' });
    const cEl = h('div', { class: 'choices' });
    if (who) el.append(h('div', { class: 'nameplate' }, who));
    el.append(tEl, cEl, h('div', { class: 'next' }, '▼'));
    el.classList.remove('hidden'); el.classList.toggle('noname', !who);
    document.body.classList.add('dlg');
    this.dlg = { who, text, opts, res, shown: 0, tEl, cEl, ci: 0 };
    Input.consume('interact'); Input.consume('attack');
  },
  showChoices() {
    const d = this.dlg;
    if (d.cEl.childElementCount) return;
    d.opts.forEach((o, i) => d.cEl.append(h('button', { class: 'choice' + (i === 0 ? ' sel' : ''), onclick: (e) => { e.stopPropagation(); this.closeDlg(i); } }, o)));
    this.dlgEl.classList.add('haschoice');
  },
  focusChoice(k) {
    const d = this.dlg, bs = d.cEl.querySelectorAll('.choice');
    d.ci = (d.ci + k + bs.length) % bs.length;
    bs.forEach((b, i) => b.classList.toggle('sel', i === d.ci)); Audio2.sfx('menu');
  },
  advance() {
    const d = this.dlg; if (!d) return;
    if (d.shown < d.text.length) { d.shown = d.text.length; d.tEl.textContent = d.text; if (d.opts) this.showChoices(); return; }
    if (!d.opts) this.closeDlg(0);
  },
  closeDlg(v) {
    const d = this.dlg; this.dlg = null;
    this.dlgEl.classList.add('hidden'); this.dlgEl.classList.remove('haschoice');
    document.body.classList.remove('dlg');
    Audio2.sfx('confirm');
    d.res(v);
    if (this.dlgQ && this.dlgQ.length) { const n = this.dlgQ.shift(); this.openDlg(...n); }
  },

  /* ------------------------------------------------------------ notificacoes */
  toast(msg, dur) {
    const el = h('div', { class: 'toast' }, msg);
    this.toastEl.append(el);
    this.toasts.push({ el, t: 0, dur: dur || 3 });
    while (this.toastEl.childElementCount > (Settings.touchVisible() ? 2 : 4)) this.toastEl.firstChild.remove();
  },
  itemToast(id, q) {
    const it = ITEMS[id];
    const el = h('div', { class: 'toast item' }, iconImg(id), h('span', null, `${it.nome}${q > 1 ? __L(" ×{0}", q) : ''}`));
    this.toastEl.append(el); this.toasts.push({ el, t: 0, dur: 3 });
    while (this.toastEl.childElementCount > (Settings.touchVisible() ? 2 : 4)) this.toastEl.firstChild.remove();
  },
  questToast(titulo, passo, done) {
    const el = h('div', { class: 'toast quest' }, h('b', null, done ? __L("Missão concluída") : __L("Missão atualizada")), h('span', null, titulo + ' — ' + passo));
    this.toastEl.append(el); this.toasts.push({ el, t: 0, dur: 5 });
    while (this.toastEl.childElementCount > (Settings.touchVisible() ? 2 : 4)) this.toastEl.firstChild.remove();
    Audio2.sfx('confirm');
  },
  areaBanner(name, sub) {
    const el = this.bannerEl;
    el.innerHTML = ''; el.append(h('div', { class: 'b1' }, name));
    if (sub) el.append(h('div', { class: 'b2' }, sub));
    el.className = 'show area'; clearTimeout(this._bt);
    document.body.classList.add('bn');
    this._bt = setTimeout(() => { el.className = ''; document.body.classList.remove('bn'); }, 3200);
  },
  banner(title, sub) {
    const el = this.bannerEl;
    el.innerHTML = ''; el.append(h('div', { class: 'b1' }, title), h('div', { class: 'b2' }, sub || ''));
    el.className = 'show boss'; clearTimeout(this._bt);
    this._bt = setTimeout(() => { el.className = ''; }, 3600);
  },
  updateTracker() {
    const el = this.trackEl; el.innerHTML = '';
    if (!G.world || G.run) return;
    const max = Settings.touchVisible() ? 2 : 3;
    for (const id of questOrder().slice(0, max)) {
      const Q = QUESTS[id];
      el.append(h('div', { class: 'tq' + (Q.lateral ? ' side' : ' main') + (G.flags.seguir === id ? ' seg' : '') }, h('b', null, Q.titulo), h('span', null, questText(id))));
    }
  },
  saveIcon() { const el = $('#saveicon'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); },
  fade(on, cb) {
    const el = this.fadeEl;
    el.classList.toggle('on', on);
    if (cb) setTimeout(cb, 380);
  },
  fatal(e) {
    if (this._fatal) return; this._fatal = true;
    const el = h('div', { class: 'fatal' }, __L("Ocorreu um erro: {0} — recarregue a página. Seu progresso foi salvo no último Lume.", e && e.message ? e.message : e));
    document.body.append(el);
  },

  /* ------------------------------------------------------------ HUD */
  bar(x, y, w, key, frac, bh) {
    const u = IMG['ui/barra_fundo'], f = IMG['ui/' + key], o = IMG['ui/barra_moldura'];
    const H = 10;
    const three = (img, ww) => {
      if (ww <= 4) { ctx.drawImage(img, 0, 0, ww, H, x, y, ww, H); return; }
      ctx.drawImage(img, 0, 0, 2, H, x, y, 2, H);
      ctx.drawImage(img, 2, 0, 96, H, x + 2, y, ww - 4, H);
      ctx.drawImage(img, 98, 0, 2, H, x + ww - 2, y, 2, H);
    };
    three(u, w);
    const fw = Math.round((w - 2) * clamp(frac, 0, 1));
    if (fw > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y, fw, H); ctx.clip(); three(f, w); ctx.restore(); }
    three(o, w);
  },
  drawHUD() {
    const p = G.player;
    if (!p) return;
    const now = performance.now(), dt = Math.min(0.1, (now - (this._hudT || now)) / 1000); this._hudT = now;
    HUD.update(dt);
    const touch = Settings.touchVisible();
    const bb = G.bossBar;
    document.body.classList.toggle('bossfight', !!(bb && bb.ent && !bb.ent.dead));
    this.bossEl.classList.remove('on');
    // prompt de interacao
    let pr = '';
    if (!UI.blocking() && !p.dead && (p.state === 'idle' || p.state === 'move')) {
      const it = G.nearInteract();
      if (it) pr = (touch ? __L("USAR") : (Input.lastDevice === 'pad' ? 'B' : 'E')) + ' — ' + it.prompt;
    }
    if (this.promptEl.textContent !== pr) { this.promptEl.textContent = pr; this.promptEl.classList.toggle('on', !!pr); }
    document.body.classList.toggle('canuse', !!pr);
  },
  drawBackground(dt) {
    const k = this.deathOpen ? 'ui/fundo_morte' : (this.endOpen ? 'ui/fundo_vitoria' : (this.introOpen ? 'ui/fundo_carregamento' : 'ui/fundo_titulo'));
    const im = IMG[k];
    ctx.fillStyle = '#0e0a14'; ctx.fillRect(0, 0, VW, VH);
    if (im) {
      const sc = Math.max(VW / im.width, VH / im.height);
      const w = im.width * sc, hh = im.height * sc;
      ctx.drawImage(im, Math.round((VW - w) / 2), Math.round((VH - hh) / 2 - (G.state === 'title' ? VH * 0.12 : 0)), Math.round(w), Math.round(hh));
    }
    if (G.state === 'title' && IMG['ui/logo_jynwarth']) {
      const lg = IMG['ui/logo_jynwarth'];
      const sc = Math.min(1.5, (VW - 12) / lg.width);
      const w = Math.round(lg.width * sc), hh = Math.round(lg.height * sc);
      ctx.drawImage(lg, Math.round((VW - w) / 2), Math.round(VH * 0.40), w, hh);
    }
  },

  /* ------------------------------------------------------------ menus */
  top() { return this.stack.length ? this.stack[this.stack.length - 1].id : null; },
  show(id, render) { this.stack.push({ id, render }); this.renderTop(); },
  replace(id, render) { this.stack.pop(); this.show(id, render); },
  back() {
    this.stack.pop(); Audio2.sfx('menu');
    if (this.stack.length) this.renderTop(); else this.close();
  },
  close() { this.stack = []; this.ov.innerHTML = ''; this.ov.className = ''; Input.clear(); if (G.state === 'title') this.showTitle(); },
  renderTop() {
    const top = this.stack[this.stack.length - 1];
    this.ov.innerHTML = '';
    this.ov.className = 'on';
    const panel = h('div', { class: 'panel ' + top.id });
    const close = h('button', { class: 'btn x', onclick: () => this.back(), title: __L("Voltar") }, '✕');
    const content = top.render(panel);
    panel.append(close);
    if (content) panel.append(content);
    this.ov.append(panel);
    const first = panel.querySelector('.btn.prime') || panel.querySelector('.btn:not(.x):not([disabled])');
    if (first && !Settings.touchVisible()) first.focus();
  },
  refresh() { if (this.stack.length) this.renderTop(); },
  B(label, fn, cls, dis) { return h('button', { class: 'btn ' + (cls || ''), onclick: fn, disabled: dis ? true : null }, label); },

  openPause() {
    Audio2.sfx('menu');
    this.show('pause', () => h('div', { class: 'col' },
      h('h2', null, __L("Pausa")),
      h('div', { class: 'sub' }, __L("{0} · Nível {1} · Fragmentos {2}/5 · {3}", G.world.cz ? G.world.cz.nome : G.world.def.name, G.level, fragCount(), fmtTime(G.playTime))),
      this.B(__L("Continuar"), () => this.close(), 'prime'),
      this.B(__L("Inventário"), () => this.openInventory()),
      this.B(__L("Status"), () => this.openStatus()),
      this.B(__L("Mapa"), () => this.openMap()),
      this.B(__L("Missões"), () => this.openQuests()),
      this.B(__L("Bestiário"), () => this.openBestiario()),
      this.B(__L("Configurações"), () => this.openSettings()),
      this.B(__L("Controles"), () => this.openControls()),
      G.run ? this.B(__L("Abandonar descida"), () => this.confirm(__L("Abandonar a descida? As bênçãos se perdem; as Cinzas ganhas ficam."), () => { this.close(); Run.lose(true); })) : null,
      this.B(__L("Salvar agora"), () => { G.autosave(); this.toast(__L("Jogo salvo."), 2); }),
      this.B(__L("Voltar ao título"), () => this.confirm(__L("Voltar ao título? O progresso desde o último salvamento será perdido."), () => { G.autosave(); location.reload(); })),
    ));
  },
  confirm(msg, yes) {
    this.show('confirm', () => h('div', { class: 'col' }, h('p', null, msg), this.B(__L("Sim"), yes, 'prime'), this.B(__L("Não"), () => this.back())));
  },

  invTab: 'equip', invSel: null,
  openInventory() { this.show('inv', () => this.renderInv()); },
  renderInv() {
    const tabs = [['equip', __L("Equipamento")], ['cons', __L("Consumíveis")], ['mat', __L("Materiais")], ['quest', __L("Missão")]];
    const types = { equip: ['arma', 'armadura', 'amuleto', 'ferramenta'], cons: ['consumivel'], mat: ['material'], quest: ['missao'] }[this.invTab];
    const items = Object.keys(G.inv).filter((id) => ITEMS[id] && types.includes(ITEMS[id].tipo) && G.inv[id] > 0);
    if (!items.includes(this.invSel)) this.invSel = items[0] || null;
    const grid = h('div', { class: 'grid' });
    for (const id of items) {
      const eq = Object.values(G.equip).includes(id);
      grid.append(h('button', { class: 'btn slot' + (id === this.invSel ? ' sel' : '') + (eq ? ' eq' : '') + (ITEMS[id].raridade ? ' r_' + ITEMS[id].raridade : ''), title: ITEMS[id].nome,
        onclick: () => { this.invSel = id; this.refresh(); }, onfocus: () => { if (this.invSel !== id) { this.invSel = id; this.renderDetail(det); } } },
      iconImg(id), G.inv[id] > 1 ? h('i', null, G.inv[id]) : null, eq ? h('em', null, 'E') : null));
    }
    if (!items.length) grid.append(h('div', { class: 'empty' }, __L("Nada aqui ainda.")));
    const det = h('div', { class: 'detail' });
    this.renderDetail(det);
    const eqRow = h('div', { class: 'eqrow' },
      ...['arma', 'armadura', 'amuleto', 'ferramenta'].map((k) => h('div', { class: 'eqs' }, h('small', null, { arma: __L("Arma"), armadura: __L("Armadura"), amuleto: __L("Amuleto"), ferramenta: __L("Ferram. (R)") }[k]),
        G.equip[k] ? iconImg(G.equip[k]) : h('span', { class: 'none' }, '—'))));
    return h('div', { class: 'inv' },
      h('h2', null, __L("Inventário")),
      h('div', { class: 'tabs' }, ...tabs.map(([k, l]) => h('button', { class: 'btn tab' + (k === this.invTab ? ' on' : ''), onclick: () => { this.invTab = k; this.invSel = null; this.refresh(); } }, l))),
      this.invTab === 'equip' ? eqRow : null,
      h('div', { class: 'invbody' }, grid, det));
  },
  renderDetail(det) {
    det.innerHTML = '';
    const id = this.invSel;
    if (!id) return;
    const it = ITEMS[id];
    det.append(h('div', { class: 'dh' }, iconImg(id, 'big'), h('div', null, h('b', null, it.nome), h('small', null, { arma: __L("Arma"), armadura: __L("Armadura"), amuleto: __L("Amuleto"), consumivel: __L("Consumível"), material: __L("Material"), missao: __L("Item de missão"), ferramenta: __L("Ferramenta") }[it.tipo]))));
    det.append(h('p', null, it.desc));
    const stats = [];
    if (it.tipo === 'arma') {
      const W = WEAPONS[it.arma], up = G.upgrades[it.arma] || 0, cur = WEAPONS[ITEMS[G.equip.arma].arma];
      const dmg = Math.round(W.dmg * (1 + 0.12 * up) * G.stats().dmgMult), curD = Math.round(cur.dmg * (1 + 0.12 * (G.upgrades[ITEMS[G.equip.arma].arma] || 0)) * G.stats().dmgMult);
      stats.push([__L("Dano"), dmg + (G.equip.arma !== id ? ` (${dmg - curD >= 0 ? '+' : ''}${dmg - curD})` : '')], [__L("Aprimoramento"), '+' + up], [__L("Fôlego por golpe"), W.stam], [__L("Combo"), __L("{0} golpes seguidos", W.combo.length)]);
    }
    if (it.def) stats.push([__L("Defesa"), it.def + (G.equip.armadura !== id ? ` (${it.def - (ITEMS[G.equip.armadura].def || 0) >= 0 ? '+' : ''}${it.def - (ITEMS[G.equip.armadura].def || 0)})` : '')]);
    if (it.crit) stats.push([__L("Crítico"), '+' + Math.round(it.crit * 100) + '%']);
    if (it.regen) stats.push([__L("Regeneração"), __L("{0} vida/s", (it.regen))]);
    if (it.heal) stats.push([__L("Cura"), it.heal]);
    if (stats.length) det.append(h('table', null, ...stats.map(([a, b]) => h('tr', null, h('td', null, a), h('td', null, String(b))))));
    const acts = h('div', { class: 'acts' });
    if (['arma', 'armadura', 'amuleto', 'ferramenta'].includes(it.tipo)) {
      const slot = it.tipo, eq = G.equip[slot] === id;
      if (!eq) acts.append(this.B(__L("Equipar"), () => { G.equip[slot] = id; Audio2.sfx('confirm'); const s = G.stats(); G.player.hp = Math.min(G.player.hp, s.maxHp); this.refresh(); }, 'prime'));
      else if (slot === 'amuleto') acts.append(this.B(__L("Remover"), () => { G.equip.amuleto = null; this.refresh(); }));
      else acts.append(h('span', { class: 'tag' }, __L("Equipado")));
    }
    if (it.tipo === 'consumivel') acts.append(this.B(__L("Usar"), () => this.useItem(id), 'prime'));
    det.append(acts);
  },
  useItem(id) {
    const it = ITEMS[id], p = G.player, s = G.stats();
    if (it.heal) { p.hp = Math.min(s.maxHp, p.hp + it.heal); G.world.text(p.x, p.y - 30, '+' + it.heal, 'cura'); Audio2.sfx('heal'); }
    if (it.stam) p.stam = s.maxStam;
    if (it.flaskUp) { G.maxFlasks++; G.flasks++; this.toast(__L("O Frasco da Origem agora tem {0} cargas.", G.maxFlasks), 3); Audio2.sfx('levelup'); }
    if (it.bomb) {
      const a = DIR_ANG[p.dir], cx = p.x + Math.cos(a) * 30, cy = p.y + Math.sin(a) * 24;
      this.close();
      setTimeout(() => {
        G.world.addFx('explosao_fogo', cx, cy - 10); G.world.shake(5); Audio2.sfx('explode');
        Zelda.explode(cx, cy, it.bomb);
      }, 120);
    }
    G.takeItem(id, 1);
    if (this.stack.length) this.refresh();
  },

  openStatus() {
    this.show('status', () => {
      const s = G.stats();
      return h('div', { class: 'col wide' },
        h('h2', null, __L("Status")),
        h('div', { class: 'sub' }, __L("Nível {0} · {1} ecos · próximo nível: {2} ecos (no Lume)", G.level, G.ecos, G.levelCost())),
        h('table', { class: 'stats' },
          ...Object.entries(ATTRS).map(([k, [n, d]]) => h('tr', null, h('td', null, n), h('td', { class: 'v' }, String(G.attrs[k])), h('td', { class: 'd' }, d))),
        ),
        h('table', { class: 'stats' },
          h('tr', null, h('td', null, __L("Vida")), h('td', { class: 'v' }, Math.round(G.player.hp) + ' / ' + s.maxHp)),
          h('tr', null, h('td', null, __L("Energia")), h('td', { class: 'v' }, Math.round(G.player.energy) + ' / ' + s.maxEnergy)),
          h('tr', null, h('td', null, __L("Resistência")), h('td', { class: 'v' }, String(s.maxStam))),
          h('tr', null, h('td', null, __L("Multiplicador de dano")), h('td', { class: 'v' }, __L("×{0}", s.dmgMult.toFixed(2)))),
          h('tr', null, h('td', null, __L("Crítico")), h('td', { class: 'v' }, Math.round(s.crit * 100) + '%')),
          h('tr', null, h('td', null, __L("Defesa")), h('td', { class: 'v' }, String(s.def))),
          h('tr', null, h('td', null, __L("Frasco da Origem")), h('td', { class: 'v' }, G.flasks + ' / ' + G.maxFlasks)),
          h('tr', null, h('td', null, __L("Mortes")), h('td', { class: 'v' }, String(G.deaths || 0))),
        ));
    });
  },

  openQuests() {
    this.show('quests', () => {
      const ent = Object.entries(QUESTS).filter(([id]) => G.quest(id) >= 0);
      const card = ([id, Q]) => {
        const s = G.quest(id), done = s >= Q.passos.length - 1, seg = G.flags.seguir === id;
        const step = (p, i) => (i === s ? questText(id) : p.replace(/\s*\(\{n\}\/\d+\)/, ''));
        return h('div', { class: 'quest' + (done ? ' done' : '') + (seg ? ' seg' : '') },
          h('div', { class: 'qh' }, h('b', null, (Q.lateral ? '◇ ' : '◆ ') + Q.titulo),
            done ? h('small', null, __L("Concluída")) : this.B(seg ? __L("Seguindo") : __L("Seguir"), () => { G.flags.seguir = seg ? null : id; this.updateTracker(); this.refresh(); }, seg ? 'prime sm' : 'sm')),
          h('ul', null, ...Q.passos.slice(0, done ? Q.passos.length - 1 : s + 1).map((p, i) => h('li', { class: i < s || done ? 'ok' : 'cur' }, step(p, i)))));
      };
      const act = (lat) => ent.filter(([id, Q]) => !!Q.lateral === lat).sort((a, b) => (G.quest(a[0]) >= a[1].passos.length - 1) - (G.quest(b[0]) >= b[1].passos.length - 1));
      const main = act(false), side = act(true);
      const nSide = Object.values(QUESTS).filter((Q) => Q.lateral).length, doneSide = side.filter(([id, Q]) => G.quest(id) >= Q.passos.length - 1).length;
      return h('div', { class: 'col wide' }, h('h2', null, __L("Missões")),
        main.length ? h('h3', { class: 'qsec' }, __L("Principais")) : null, ...main.map(card),
        h('h3', { class: 'qsec' }, __L("Secundárias · {0}/{1} concluídas", doneSide, nSide)),
        side.length ? null : h('p', { class: 'sub' }, __L("Converse com as pessoas dos reinos (ícone ◇ sobre a cabeça) e visite o Mural de Caçadas na Vila Raiz.")),
        ...side.map(card),
        h('p', { class: 'sub' }, __L("Páginas Perdidas: {0}/8 · Lendas caçadas: {1}/5 · Locais descobertos: {2}/{3}", Side.count('paginas'), Side.count('lendas'), (MAPS.mundo.locais || []).filter((l) => G.flags['local_' + l.id]).length, (MAPS.mundo.locais || []).length)));
    });
  },

  openMap() {
    this.show('map', () => {
      const w = G.world, k = 4;
      const cv = h('canvas', { class: 'mapcv', width: w.W * k, height: w.H * k });
      const g = cv.getContext('2d');
      const cols = w.atlases.map((at) => {
        const ac = document.createElement('canvas'); ac.width = at.width; ac.height = at.height;
        const ag = ac.getContext('2d', { willReadFrequently: true }); ag.drawImage(at, 0, 0);
        const px = (c, r) => { const d = ag.getImageData(c * 16 + 8, r * 16 + 8, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
        return { '.': px(4, 0), ',': px(4, 2), '#': px(1, 5), '~': px(4, 9) };
      });
      for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) {
        if (!w.explored[y * w.W + x]) { g.fillStyle = w.grid[y][x] === '#' ? '#0b0810' : '#16101f'; g.fillRect(x * k, y * k, k, k); continue; }
        const c = w.grid[y][x], col = cols[w.zi(x, y)];
        g.fillStyle = (w.solid[y * w.W + x] === SOLID_WALL && c !== '#') ? '#1a1522' : col[c] || col['.'];
        g.fillRect(x * k, y * k, k, k);
      }
      if (w.zones) {
        g.textAlign = 'center'; g.font = `bold ${k * 3}px Georgia, serif`;
        for (const z of w.zones) {
          if (z.key === 'ruinas') continue;
          const zx = (z.x + z.w / 2) * k, zy = (z.y + z.h / 2) * k;
          g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(z.nome.toUpperCase(), zx + 1, zy + 1);
          g.fillStyle = G.flags['zona_' + z.key] ? z.cor : '#5a4e6a'; g.fillText(z.nome.toUpperCase(), zx, zy);
        }
      }
      if (w.locais) {
        g.font = `${k * 2.2}px Georgia, serif`;
        for (const l of w.locais) {
          if (!G.flags['local_' + l.id]) continue;
          g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(l.nome, l.x * k + 1, (l.y - 2.4) * k + 1);
          g.fillStyle = '#f3e3b8'; g.fillText(l.nome, l.x * k, (l.y - 2.4) * k);
        }
      }
      const dot = (x, y, c, r) => { g.fillStyle = '#0e0a14'; g.fillRect(x * k - r - 1, y * k - r - 1, r * 2 + 3, r * 2 + 3); g.fillStyle = c; g.fillRect(x * k - r, y * k - r, r * 2 + 1, r * 2 + 1); };
      for (const e of w.ents) {
        const cx = Math.floor(e.x / TILE), cy = Math.floor(e.y / TILE);
        if (!w.explored[cy * w.W + cx]) continue;
        if (e instanceof Shrine) dot(e.x / TILE, e.y / TILE, '#ffe69a', 2);
        else if (e instanceof NPC) dot(e.x / TILE, e.y / TILE, '#6fc0ff', 1);
        else if (e instanceof Chest && !e.open) dot(e.x / TILE, e.y / TILE, '#c9962a', 1);
      }
      const qt = questTarget();
      if (qt && qt[0] === w.key) { dot(qt[1], qt[2], '#f3d36b', 3); dot(qt[1], qt[2], '#b45ce8', 1); }
      dot(G.player.x / TILE, G.player.y / TILE, '#e0b04a', 2);
      return h('div', { class: 'col wide' }, h('h2', null, w.zones ? __L("Mundo de Jynwarth") : w.def.name), cv,
        h('div', { class: 'legend' }, h('span', { class: 'lg y' }, __L("Você")), h('span', { class: 'lg g' }, __L("Lume")), h('span', { class: 'lg b' }, __L("Pessoas")),
          h('span', { class: 'lg p' }, __L("Objetivo")), h('span', { class: 'lg c' }, __L("Baú"))));
    });
  },

  openSettings() {
    const S = Settings.v;
    const slider = (label, key) => {
      const inp = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S[key], class: 'btn rng' });
      inp.addEventListener('input', () => { S[key] = parseFloat(inp.value); Settings.save(); Audio2.applyVolume(); });
      return h('label', { class: 'row' }, h('span', null, label), inp);
    };
    const toggle = (label, key) => this.B(`${label}: ${S[key] ? __L("Ligado") : __L("Desligado")}`, () => { S[key] = !S[key]; Settings.save(); this.refresh(); });
    this.show('settings', () => h('div', { class: 'col wide' },
      h('h2', null, __L("Configurações")),
      LANGS_OK.length > 1 ? this.B(__L("🌐 Idioma: {0}", LANGS[LANG]), () => this.openLanguage()) : null,
      slider(__L("Música"), 'music'), slider(__L("Efeitos sonoros"), 'sfx'),
      this.B(__L("Dificuldade: {0}", DIF().nome), () => {
        S.dif = { facil: 'normal', normal: 'dificil', dificil: 'facil' }[S.dif] || 'normal'; Settings.save(); this.refresh();
        this.toast({ facil: __L("Fácil: chefes com bem menos vida e dano, ataques mais lentos."), normal: __L("Normal: chefes equilibrados, com tempo para reagir."), dificil: __L("Difícil: chefes com força total.") }[S.dif], 3);
      }, 'prime'),
      toggle(__L("Tremor de tela"), 'shake'), toggle(__L("Números de dano"), 'numbers'), toggle(__L("Minimapa"), 'minimapa'),
      this.B(__L("Acessibilidade"), () => this.openAccess()),
      this.B(__L("Controles de toque: {0}", { auto: __L("Automático"), on: __L("Sempre"), off: __L("Nunca") }[S.touch]), () => {
        S.touch = { auto: 'on', on: 'off', off: 'auto' }[S.touch]; Settings.save(); layout(); this.refresh();
      }),
      this.B(__L("Zoom da câmera: {0}", { auto: __L("Automático"), perto: __L("Perto"), medio: __L("Médio"), longe: __L("Longe") }[S.zoom]), () => {
        S.zoom = { auto: 'perto', perto: 'medio', medio: 'longe', longe: 'auto' }[S.zoom]; Settings.save(); layout(); this.refresh();
      }),
      Settings.touchVisible() ? this.B(__L("Tamanho dos botões: {0}", { normal: __L("Normal"), grande: __L("Grande"), pequeno: __L("Pequeno") }[S.tbsize]), () => {
        S.tbsize = { normal: 'grande', grande: 'pequeno', pequeno: 'normal' }[S.tbsize]; Settings.save(); layout(); this.refresh();
      }) : null,
      this.B(__L("Tela cheia"), () => { const el = document.documentElement; (el.requestFullscreen ? el.requestFullscreen() : Promise.reject()).catch(() => this.toast(__L("Tela cheia indisponível aqui."), 2)); }),
      G.state === 'play' ? this.B(__L("Copiar código do salvamento"), () => this.exportSave()) : null,
      this.B(__L("Importar salvamento"), () => this.importSave()),
      Save.db ? h('p', { class: 'note' }, __L("Seu progresso é salvo na sua conta e neste navegador.")) : h('p', { class: 'note' }, __L("Seu progresso é salvo neste navegador. Use o código para levá-lo a outro aparelho.")),
    ));
  },
  openAccess() {
    const S = Settings.v;
    const toggle = (label, key) => this.B(`${label}: ${S[key] ? __L("Ligado") : __L("Desligado")}`, () => { S[key] = !S[key]; Settings.save(); Settings.apply(); this.refresh(); });
    this.show('access', () => h('div', { class: 'col wide' },
      h('h2', null, __L("Acessibilidade")),
      this.B(__L("Tamanho do texto: {0}", { 1: __L("Normal"), 1.15: __L("Grande"), 1.3: __L("Muito grande") }[S.txt] || __L("Normal")), () => {
        S.txt = { 1: 1.15, 1.15: 1.3, 1.3: 1 }[S.txt] || 1; Settings.save(); Settings.apply(); this.refresh();
      }),
      toggle(__L("Legendas"), 'legendas'),
      toggle(__L("Efeitos reduzidos"), 'reduz'),
      h('p', { class: 'note' }, __L("Efeitos reduzidos: menos clarões, sem tremor de tela e sem movimento de câmera nas cenas pintadas.")),
      toggle(__L("Tremor de tela"), 'shake'), toggle(__L("Números de dano"), 'numbers'),
      this.B(__L("Dificuldade: {0}", DIF().nome), () => { S.dif = { facil: 'normal', normal: 'dificil', dificil: 'facil' }[S.dif] || 'normal'; Settings.save(); this.refresh(); })));
  },
  openLanguage() {
    this.show('language', () => h('div', { class: 'col' }, h('h2', null, __L("🌐 Idioma")),
      ...LANGS_OK.map((k) => [k, LANGS[k]]).map(([k, nome]) => this.B((k === LANG ? '✓ ' : '') + nome, () => {
        if (k === LANG) { this.close(); return; }
        Settings.v.lang = k; Settings.save();
        if (G.state === 'play') G.autosave();
        document.body.style.opacity = '0.3';
        setTimeout(() => location.reload(), 120);
      }, k === LANG ? 'prime' : '')),
      h('p', { class: 'note' }, __L("O jogo reinicia no idioma escolhido. Seu progresso fica salvo."))));
  },
  exportSave() {
    const code = Save.exportCode(G.serialize());
    this.show('export', () => {
      const ta = h('textarea', { class: 'code', readonly: true }, code);
      return h('div', { class: 'col wide' }, h('h2', null, __L("Código do salvamento")), h('p', null, __L("Guarde este código para continuar em outro aparelho.")), ta,
        this.B(__L("Copiar"), () => { (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => this.toast(__L("Copiado."), 2)).catch(() => { ta.select(); this.toast(__L("Selecione e copie o texto."), 3); }); }, 'prime'));
    });
  },
  importSave() {
    this.show('import', () => {
      const ta = h('textarea', { class: 'code', placeholder: __L("Cole aqui o código do salvamento") });
      return h('div', { class: 'col wide' }, h('h2', null, __L("Importar salvamento")), ta,
        this.B(__L("Carregar"), () => {
          try { const d = Save.importCode(ta.value); if (!d.map || !MAPS[d.map]) throw new Error('código inválido'); Save.write(d); this.close(); G.load(d); this.toast(__L("Salvamento carregado."), 3); }
          catch (e) { this.toast(__L("Código inválido."), 3); }
        }, 'prime'));
    });
  },
  openControls() {
    const rows = [[__L("Mover"), __L("WASD / setas"), __L("Analógico"), __L("Arraste à esquerda")], [__L("Atacar (combo)"), 'J', __L("X / Quadrado"), __L("ATQ")], [__L("Ataque pesado"), 'K', __L("Y / Triângulo"), __L("PES")],
      [__L("Esquivar / correr (segure)"), __L("Espaço"), 'A / X', __L("ESQ")], [__L("Dash"), __L("Shift"), __L("RB / R1"), __L("DASH")], [__L("Bloquear (aparar no início)"), __L("segure L"), __L("LB / L1"), __L("BLQ")],
      [__L("Raio Arcano"), 'U', __L("LT / L2"), '✦'], [__L("Ruptura do Eclipse"), 'I', __L("RT / R2"), '✶'], [__L("Frasco da Origem"), 'Q', '—', __L("Frasco")], [__L("Interagir"), 'E', __L("B / Círculo"), __L("USAR")],
      [__L("Inventário / Mapa / Missões"), __L("Tab / M / O"), __L("Select"), __L("INV / MAPA")], [__L("Pausa"), __L("Esc"), __L("Start"), __L("MENU")]];
    this.show('controls', () => h('div', { class: 'col wide' }, h('h2', null, __L("Controles")),
      h('table', { class: 'ctl' }, h('tr', null, h('th', null, __L("Ação")), h('th', null, __L("Teclado")), h('th', null, __L("Controle")), h('th', null, __L("Toque"))),
        ...rows.map((r) => h('tr', null, ...r.map((c) => h('td', null, c))))),
      h('p', { class: 'note' }, __L("Esquivar no momento certo deixa você invulnerável. Bloquear no instante do golpe apara o ataque e desequilibra o inimigo.")),
      h('p', { class: 'note' }, __L("Depois de aparar, ataque logo para um contra-ataque crítico. Ataque durante o dash para um golpe aéreo que atinge tudo ao redor."))));
  },

  /* ------------------------------------------------------------ Lume */
  openShrine(sh) {
    this.show('shrine', () => h('div', { class: 'col' },
      h('h2', null, sh.nome),
      h('p', { class: 'sub' }, __L("Você descansou. Vida e frascos restaurados, jogo salvo. As criaturas da região despertaram de novo.")),
      this.B(__L("Subir de nível ({0} ecos)", G.levelCost()), () => this.openLevel(), 'prime'),
      this.B(__L("Aprimorar arma"), () => this.openUpgrade()),
      this.B(__L("Viajar para outro Lume"), () => this.openTravel()),
      this.B(__L("Sair"), () => this.close())));
  },
  openLevel() {
    this.show('level', () => h('div', { class: 'col wide' },
      h('h2', null, __L("Subir de nível")),
      h('div', { class: 'sub' }, __L("Nível {0} · Ecos: {1} · Custo: {2}", G.level, G.ecos, G.levelCost())),
      ...Object.entries(ATTRS).map(([k, [n, d]]) => h('div', { class: 'row lv' },
        h('div', null, h('b', null, `${n} ${G.attrs[k]}`), h('small', null, d)),
        this.B('+', () => {
          if (G.ecos < G.levelCost()) { Audio2.sfx('deny'); this.toast(__L("Ecos insuficientes."), 1.5); return; }
          G.ecos -= G.levelCost(); G.attrs[k]++; G.level++;
          const s = G.stats(); G.player.hp = s.maxHp; G.player.energy = s.maxEnergy; G.player.stam = s.maxStam;
          Audio2.sfx('levelup'); G.world.addFx('subir_nivel', G.player.x, G.player.y - 24); G.autosave(); this.refresh();
        }, 'plus', G.ecos < G.levelCost()))),
    ));
  },
  openUpgrade() {
    this.show('upgrade', () => {
      const kind = ITEMS[G.equip.arma].arma, lv = G.upgrades[kind] || 0, cost = UPGRADE_COST[lv];
      const rows = [];
      let can = !!cost;
      if (cost) {
        rows.push(h('tr', null, h('td', null, __L("Ecos")), h('td', { class: G.ecos >= cost.ecos ? 'ok' : 'no' }, `${G.ecos} / ${cost.ecos}`)));
        if (G.ecos < cost.ecos) can = false;
        for (const [m, q] of Object.entries(cost.mats)) {
          const have = G.inv[m] || 0; if (have < q) can = false;
          rows.push(h('tr', null, h('td', null, iconImg(m, 'mini'), ' ' + ITEMS[m].nome), h('td', { class: have >= q ? 'ok' : 'no' }, `${have} / ${q}`)));
        }
      }
      return h('div', { class: 'col wide' },
        h('h2', null, __L("Aprimorar arma")),
        h('div', { class: 'dh' }, iconImg(G.equip.arma, 'big'), h('div', null, h('b', null, ITEMS[G.equip.arma].nome + ' +' + lv), h('small', null, cost ? __L("Próximo: +{0} (+12% de dano)", lv + 1) : __L("Aprimoramento máximo.")))),
        cost ? h('table', null, ...rows) : null,
        cost ? this.B(__L("Aprimorar"), () => {
          G.ecos -= cost.ecos; for (const [m, q] of Object.entries(cost.mats)) G.takeItem(m, q);
          G.upgrades[kind] = lv + 1; Audio2.sfx('levelup'); this.toast(`${ITEMS[G.equip.arma].nome} +${lv + 1}`, 2); G.autosave(); this.refresh();
        }, 'prime', !can) : null,
        h('p', { class: 'note' }, __L("Cada arma tem seu próprio nível de aprimoramento.")));
    });
  },
  openTravel() {
    const lumes = Object.entries(G.flags).filter(([k, v]) => k.startsWith('lume_') && v && v.map);
    this.show('travel', () => h('div', { class: 'col' }, h('h2', null, __L("Viajar")),
      ...lumes.map(([k, v]) => this.B(nomeLume(k.slice(5), v) + (MAPS[v.map] ? ' · ' + MAPS[v.map].name : ''), () => { this.close(); G.changeMap(v.map, v.x, v.y, 'down'); })),
      lumes.length < 2 ? h('p', { class: 'note' }, __L("Acenda outros Lumes para viajar entre eles.")) : null));
  },

  /* ------------------------------------------------------------ telas */
  showTitle() { Title.show(); },
  startContinue() {
    Audio2.unlock();
    const d = Save.read();
    this.stack = []; this.ov.innerHTML = ''; this.ov.className = '';
    try { G.load(d); this.toast(__L("Bem-vindo de volta."), 2.5); }
    catch (e) { console.error(e); this.toast(__L("Não foi possível carregar o salvamento."), 3); this.showTitle(); }
  },
  startNew() {
    Audio2.unlock();
    this.stack = []; this.ov.innerHTML = ''; this.ov.className = '';
    G.newGame();
  },
  showDeath() {
    this.deathOpen = true;
    this.ov.innerHTML = ''; this.ov.className = 'on death';
    Audio2.music('titulo');
    const lost = G.lostEcos ? __L("Seus {0} ecos ficaram onde você caiu. Volte para recuperá-los.", G.lostEcos.val) : __L("O Lume chama você de volta.");
    this.ov.append(h('div', { class: 'deathbox' }, h('h1', null, __L("VOCÊ CAIU")), h('p', null, lost),
      this.B(__L("Renascer no Lume"), () => { this.deathOpen = false; this.ov.innerHTML = ''; this.ov.className = ''; this.fade(true, () => G.respawn()); }, 'prime')));
    const f = this.ov.querySelector('.btn'); if (f) f.focus();
  },
  statsTable() {
    return h('table', { class: 'stats' },
      h('tr', null, h('td', null, __L("Tempo")), h('td', { class: 'v' }, fmtTime(G.playTime))),
      h('tr', null, h('td', null, __L("Nível")), h('td', { class: 'v' }, String(G.level))),
      h('tr', null, h('td', null, __L("Mortes")), h('td', { class: 'v' }, String(G.deaths || 0))),
      h('tr', null, h('td', null, __L("Fragmentos")), h('td', { class: 'v' }, String(CHAPTERS.filter((c) => G.has(c.frag)).length) + ' / 5')));
  },
  showChapterEnd(n) {
    const C = CHAPTERS[n - 1], N = CHAPTERS[n];
    const T = CHAPTER_END_TEXT[n]();
    this.endOpen = true;
    Audio2.music('fim');
    this.ov.innerHTML = ''; this.ov.className = 'on ending';
    const box = h('div', { class: 'endbox', style: `--cc:${C.cor}` },
      h('div', { class: 'k' }, __L("FIM DO CAPÍTULO {0}", C.num)), h('h1', null, T[0]), h('p', null, T[1]), this.statsTable(),
      N ? h('p', { class: 'next' }, __L("A seguir: Capítulo {0} — {1} ({2})", N.num, N.titulo, N.reino)) : null,
      N ? this.B(__L("Seguir para o Capítulo {0} ▸", N.num), () => { this.endOpen = false; this.ov.innerHTML = ''; this.ov.className = ''; Story.chapterStart(N.n); }, 'prime') : null,
      this.B(__L("Continuar explorando"), () => {
        this.endOpen = false; this.ov.innerHTML = ''; this.ov.className = ''; Audio2.music(G.world.musicNow());
        if (N) this.toast(__L("Uma fenda para {0} se abriu na arena do chefe.", N.reino), 4);
      }),
      this.B(__L("Voltar ao título"), () => { G.autosave(); location.reload(); }));
    this.ov.append(box);
    const f = this.ov.querySelector('.btn'); if (f) f.focus();
  },
  showCredits(kind) {
    this.endOpen = true;
    this.ov.innerHTML = ''; this.ov.className = 'on credits';
    const roll = h('div', { class: 'roll' },
      h('div', { class: 'logo' }, IMG['ui/logo_jynwarth'] ? h('img', { src: IMG['ui/logo_jynwarth'].src, alt: __L("JYNWARTH") }) : __L("JYNWARTH")),
      h('p', { class: 'cr-k' }, kind === 'restaurar' ? __L("Final: O Coração Lembrado") : kind === 'povos' ? __L("Final: A Vigília dos Oito Povos") : __L("Final: Cinco Caminhos")),
      ...CREDITS.map(([a, b]) => h('div', { class: 'cr' }, h('div', { class: 'cr-a' }, a), h('div', { class: 'cr-b' }, b))),
      h('div', { class: 'cr-end' }, __L("Obrigado por jogar.")));
    const box = h('div', { class: 'creditbox' }, roll,
      h('div', { class: 'cr-btns' }, this.B(__L("Voltar ao título"), () => { location.reload(); }, 'prime')));
    this.ov.append(box);
    roll.style.animationDuration = '38s';
  },
};

const CHAPTER_END_TEXT = {
  1: () => (G.flags.final === 'devolver'
    ? [__L("O Guardião Descansa"), __L("Você devolveu a coroa. O Guardião encontrou o descanso que esperou por séculos — e o fragmento escolheu você mesmo assim.")]
    : [__L("O Herdeiro da Marca"), __L("Você absorveu o Fragmento da Vida. A marca no seu braço agora tem cinco pontas — e uma delas brilha.")]),
  2: () => (G.flags.rainha === 'urna'
    ? [__L("A Urna Real"), __L("Você guardou as cinzas da Rainha. Kael tem algo para lembrar — e você tem algo para carregar.")]
    : [__L("Neve Quente"), __L("As cinzas da Rainha caem sobre Kael. Os soldados param de marchar, e alguns lembram os próprios nomes.")]),
  3: () => (G.flags.ecos === 'absorver'
    ? [__L("Mil Vozes"), __L("Os ecos de Nyth agora vivem na sua marca. Você lembra de vidas que não são suas.")]
    : [__L("O Nome de Ysolde"), __L("Os ecos voltaram para casa. Nyth, pela primeira vez em cem anos, lembra de si mesma.")]),
  4: () => (G.flags.nome === 'aceitar'
    ? [__L("Jynwarth"), __L("Você aceitou o seu nome — e, com ele, o que fez antes do Eclipse.")]
    : [__L("A Página Fechada"), __L("Você sabe o seu nome, mas ainda não o carrega. A Origem, porém, já o ouviu.")]),
};
const CREDITS = [
  [__L("Mundo e conceito"), __L("Prompt Master de Jynwarth")],
  [__L("Roteiro, pixel art, música e código"), __L("Feitos sob medida com Claude")],
  [__L("Reinos"), __L("Veyra · Kael · Nyth · Ilyra · Erynd")],
  [__L("Chefes"), __L("O Guardião Sem Nome · A Rainha das Cinzas · O Devorador de Ecos · O Bibliotecário · A Origem")],
  [__L("Personagens"), __L("Maelis · Tobin · Capitã Varra · Irmã Velada · Escriba Odren · Arquimaga Ione · O Eco do Andarilho")],
  [__L("Motor"), __L("Canvas 2D + Web Audio, feito à mão")],
];

function fmtTime(s) { s = Math.floor(s || 0); const m = Math.floor(s / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`; }

/* ===================================================================== controles de toque */
const Touch = {
  init() {
    const root = $('#touch');
    const joy = h('div', { id: 'joyzone' }), base = h('div', { id: 'joybase' }), knob = h('div', { id: 'joyknob' });
    base.append(knob); joy.append(base, h('div', { id: 'joyhint' })); root.append(joy);
    let jid = null, ox = 0, oy = 0;
    const R = 52;
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault(); Audio2.unlock(); Input.lastDevice = 'touch';
      jid = e.pointerId; joy.setPointerCapture(jid);
      const r = joy.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
      base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px'; base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
      Input.joy = { x: 0, y: 0, active: true };
    });
    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== jid) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; let m = Math.hypot(dx, dy);
      // a base acompanha o dedo quando ele passa muito do raio (troca de direcao mais facil)
      if (m > R * 1.25) {
        const ex = (m - R * 1.25) / m; ox += dx * ex; oy += dy * ex;
        const r = joy.getBoundingClientRect();
        base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px';
        dx = e.clientX - ox; dy = e.clientY - oy; m = Math.hypot(dx, dy);
      }
      const vx = m > R ? dx / m * R : dx, vy = m > R ? dy / m * R : dy;
      knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
      // zona morta pequena e velocidade maxima a 70% do raio
      const k = clamp((m - 5) / (R * 0.7 - 5), 0, 1);
      Input.joy = { x: m > 5 ? dx / m * k : 0, y: m > 5 ? dy / m * k : 0, active: true, k };
      dx = vx; dy = vy;
      if (UI.blocking()) { // navegacao em menus com o analogico
        const now = performance.now();
        if (m > R * 0.8 && (!this._nav || now - this._nav > 260)) { this._nav = now; Input.set(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'), true); setTimeout(() => Input.clear(), 30); }
      }
    });
    const end = (e) => { if (e.pointerId !== jid) return; jid = null; base.classList.remove('on'); Input.joy = { x: 0, y: 0, active: false }; };
    joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
    const btns = h('div', { id: 'tbtns' });
    const B = (id, label, action, img) => {
      const b = h('div', { class: 'tb', id: 'tb_' + id }, img ? h('img', { src: img, alt: '' }) : label);
      if (img) b.append(h('span', null, label));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); Audio2.unlock(); Input.lastDevice = 'touch'; b.setPointerCapture(e.pointerId); b.classList.add('on'); Input.set(action, true); });
      const up = () => { b.classList.remove('on'); Input.set(action, false); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      btns.append(b);
    };
    B('atk', __L("ATACAR"), 'attack', ASSETS.img['ab/golpe']); B('pes', __L("PESADO"), 'heavy', ASSETS.img['ab/golpe_pesado']); B('esq', __L("ESQUIVA"), 'dodge', ASSETS.img['ab/esquiva']);
    B('blq', __L("BLOQ."), 'block', ASSETS.img['ab/bloqueio']); B('dash', __L("DASH"), 'dash', ASSETS.img['ab/dash']);
    B('sk1', '12', 'skill1', ASSETS.img['ab/raio_arcano']); B('sk2', '35', 'skill2', ASSETS.img['ab/ruptura_eclipse']);
    B('usar', __L("USAR"), 'interact'); B('fr', '', 'flask', ASSETS.img['ic/frasco_vida']); B('tool', '', 'tool', ASSETS.img['ic/bomba_fogo']);
    root.append(btns);
    const top = h('div', { id: 'ttop' });
    for (const [l, a] of [[__L("MAPA"), 'map'], [__L("INV"), 'inventory'], ['☰', 'pause']]) {
      const b = h('div', { class: 'tt' + (a === 'pause' ? ' menu' : '') }, l);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); Audio2.unlock(); if (!UI.blocking()) { Input.set(a, true); setTimeout(() => Input.set(a, false), 60); } else if (a === 'pause') UI.back(); });
      top.append(b);
    }
    root.append(top);
  },
};

/* =====================================================================
   HUD em DOM: medalhao do heroi, barras com rastro de dano, frascos,
   ecos com anel de nivel, atalhos de habilidade e barra de chefe.
   ===================================================================== */
const HUD = {
  ready: false, c: {}, gh: 1, ghT: 0, bgh: 1, bghT: 0, eco: 0, face: null, lastBoss: null,
  init() {
    const $h = (cls, ...k) => h('div', { class: cls }, ...k);
    this.faceCv = h('canvas', { width: 24, height: 24 });
    this.lvEl = h('b', { class: 'lv' }, '1');
    this.ringEl = $h('ring');
    this.upEl = h('i', { class: 'up' }, '▲');
    this.medal = $h('medal', this.ringEl, $h('face', this.faceCv), this.lvEl, this.upEl);
    const bar = (cls, withGhost, withVal) => {
      const fi = h('i', { class: 'fi' }), gh = withGhost ? h('i', { class: 'gh' }) : null, val = withVal ? h('span') : null;
      const el = $h('hb ' + cls, gh, fi, h('i', { class: 'sh' }), val);
      return { el, fi, gh, val };
    };
    this.hp = bar('hp', true, true); this.en = bar('en', false, true); this.st = bar('st', false, false);
    this.flEl = $h('flasks'); this.ecoNum = h('span', null, '0'); this.ecoEl = $h('ecos', h('i', { class: 'orb' }), this.ecoNum);
    this.erEl = $h('erased');
    const bars = $h('hbars', this.hp.el, this.en.el, this.st.el, $h('chips', this.flEl, this.ecoEl, this.erEl));
    this.main = $h('hmain', this.medal, bars);
    // atalhos (teclado/controle)
    const slot = (id, key, icon) => {
      const img = h('img', { alt: '' }), cd = h('i', { class: 'cd' }), kb = h('em', null, key), n = h('span');
      if (IMG[icon]) img.src = IMG[icon].src;
      const el = $h('slot s-' + id, img, cd, kb, n);
      return { el, img, cd, kb, n };
    };
    this.sk = { arma: slot('arma', 'J', 'ic/espada_andarilho'), raio: slot('raio', 'U', 'ab/raio_arcano'), ruptura: slot('ruptura', 'I', 'ab/ruptura_eclipse'), frasco: slot('frasco', 'Q', 'ic/frasco_vida'), ferr: slot('ferr', 'R', 'ic/bomba_fogo') };
    this.skills = $h('hskills', ...Object.values(this.sk).map((s) => s.el));
    // chefe
    this.bName = $h('bn'); this.bSub = $h('bs'); this.bFill = h('i', { class: 'fi' }); this.bGh = h('i', { class: 'gh' }); this.bPips = $h('pips'); this.bPh = h('em', { class: 'ph' });
    this.boss = $h('hboss', this.bName, $h('bbar', this.bGh, this.bFill, h('i', { class: 'sh' }), this.bPips), this.bSub, this.bPh);
    this.vig = $h('hvig');
    this.root = h('div', { id: 'hud' }, this.vig, this.main, this.skills, this.boss);
    $('#wrap').insertBefore(this.root, $('#tracker'));
    this.ready = true;
  },
  set(el, k, v, fn) { if (this.c[k] !== v) { this.c[k] = v; fn(v); } },
  drawFace() {
    const key = G.equip.armadura + '|' + (ITEMS[G.equip.armadura] || {}).lut;
    if (this.face === key) return;
    this.face = key;
    const s = SPR['hero/idle']; if (!s) return;
    let img = s.img; const lut = (ITEMS[G.equip.armadura] || {}).lut;
    if (lut) img = recolorOf(img, lut);
    const g = this.faceCv.getContext('2d');
    g.clearRect(0, 0, 24, 24); g.imageSmoothingEnabled = false;
    g.drawImage(img, 20, DIR_ROW.down * s.fh + 12, 24, 24, 0, 0, 24, 24);
  },
  update(dt) {
    if (!this.ready) this.init();
    try { Minimapa.update(dt); } catch (e) { console.warn(e); }
    document.body.classList.add('hudon'); this._seen = performance.now();
    const p = G.player; if (!p) return;
    const s = G.stats(), touch = Settings.touchVisible();
    this.drawFace();
    // --- vida com rastro
    const hf = clamp(p.hp / s.maxHp, 0, 1);
    if (hf < this.gh) { this.ghT += dt; if (this.ghT > 0.45) this.gh = Math.max(hf, this.gh - dt * 0.9); } else { this.gh = hf; this.ghT = 0; }
    if (hf > (this.c.hf || 0) + 0.004 && this.c.hf !== undefined) { this.hp.el.classList.remove('heal'); void this.hp.el.offsetWidth; this.hp.el.classList.add('heal'); }
    this.set(null, 'hf', hf, (v) => { this.hp.fi.style.transform = `scaleX(${v})`; });
    this.set(null, 'hg', Math.round(this.gh * 400), (v) => { this.hp.gh.style.transform = `scaleX(${v / 400})`; });
    this.set(null, 'hv', `${Math.ceil(p.hp)}/${s.maxHp}`, (v) => { this.hp.val.textContent = v; });
    const w = (n, a, b) => Math.round(clamp(a + n * b, 90, 240));
    this.set(null, 'hw', w(s.maxHp, 70, 0.62), (v) => this.hp.el.style.setProperty('--w', v));
    this.set(null, 'ew', w(s.maxEnergy, 60, 1.1), (v) => this.en.el.style.setProperty('--w', v));
    this.set(null, 'sw', w(s.maxStam, 50, 0.8), (v) => this.st.el.style.setProperty('--w', v));
    this.set(null, 'tick', Math.max(4, 25 / s.maxHp * 100), (v) => this.hp.el.style.setProperty('--tick', v + '%'));
    this.set(null, 'low', hf < 0.3 && !p.dead, (v) => { this.medal.classList.toggle('low', v); this.root.classList.toggle('lowhp', v); });
    // --- energia e folego
    this.set(null, 'ef', Math.round(clamp(p.energy / s.maxEnergy, 0, 1) * 300), (v) => { this.en.fi.style.transform = `scaleX(${v / 300})`; });
    this.set(null, 'ev', `${Math.floor(p.energy)}`, (v) => { this.en.val.textContent = v; });
    this.set(null, 'sf', Math.round(clamp(Math.max(0, p.stam) / s.maxStam, 0, 1) * 300), (v) => { this.st.fi.style.transform = `scaleX(${v / 300})`; });
    this.set(null, 'tired', p.stam < 8, (v) => this.st.el.classList.toggle('tired', v));
    // --- nivel / ecos
    const cost = G.levelCost(), prog = clamp(G.ecos / cost, 0, 1);
    this.set(null, 'lv', G.level, (v) => { this.lvEl.textContent = v; });
    this.set(null, 'ring', Math.round(prog * 100), (v) => this.ringEl.style.setProperty('--p', v + '%'));
    this.set(null, 'canup', prog >= 1, (v) => this.medal.classList.toggle('canup', v));
    if (this.eco !== G.ecos) {
      const d = G.ecos - this.eco;
      this.eco = Math.abs(d) < 2 ? G.ecos : this.eco + Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * dt * 6));
      this.ecoNum.textContent = this.eco;
      if (d > 0) this.ecoEl.classList.add('gain');
    } else this.ecoEl.classList.remove('gain');
    // --- frascos
    this.set(null, 'fl', G.flasks + '/' + G.maxFlasks + (touch ? 't' : ''), () => {
      this.flEl.innerHTML = '';
      const icon = IMG['ic16/frasco_vida'];
      if (G.maxFlasks <= 8) for (let i = 0; i < G.maxFlasks; i++) this.flEl.append(h('img', { src: icon ? icon.src : '', class: i < G.flasks ? 'on' : 'off', alt: '' }));
      else this.flEl.append(h('img', { src: icon ? icon.src : '', class: G.flasks ? 'on' : 'off', alt: '' }), h('span', null, `${G.flasks}/${G.maxFlasks}`));
    });
    const er = G.erased && G.erased.t > 0 ? G.erased : null;
    this.set(null, 'er', er ? er.k + Math.ceil(er.t) : '', () => {
      this.erEl.textContent = er ? __L("✕ {0} apagado {1}s", { raio: __L("Raio"), ruptura: __L("Ruptura"), frasco: __L("Frasco") }[er.k], Math.ceil(er.t)) : '';
      this.erEl.classList.toggle('on', !!er);
    });
    // --- atalhos
    if (!touch) {
      const it = ITEMS[G.equip.arma], up = G.upgrades[it.arma] || 0;
      this.set(null, 'wpn', G.equip.arma + up, () => { const im = IMG['ic/' + it.icon]; if (im) this.sk.arma.img.src = im.src; this.sk.arma.n.textContent = up ? '+' + up : ''; });
      const pad = Input.lastDevice === 'pad';
      this.set(null, 'pad', pad, (v) => { this.sk.arma.kb.textContent = v ? 'X' : 'J'; this.sk.raio.kb.textContent = v ? __L("LB") : 'U'; this.sk.ruptura.kb.textContent = v ? __L("RB") : 'I'; this.sk.frasco.kb.textContent = v ? '↑' : 'Q'; });
      const st = (k, ok, frac, label) => this.set(null, 'sk' + k, `${ok}|${Math.round(frac * 20)}|${label}`, () => {
        const S = this.sk[k]; S.el.classList.toggle('off', !ok); S.cd.style.setProperty('--f', Math.round((1 - frac) * 100) + '%'); S.n.textContent = label;
      });
      st('raio', er ? er.k !== 'raio' : true, clamp(p.energy / 12, 0, 1), '12');
      st('ruptura', !!G.flags.ruptura && (!er || er.k !== 'ruptura'), clamp(p.energy / 35, 0, 1), G.flags.ruptura ? '35' : '');
      st('frasco', G.flasks > 0 && (!er || er.k !== 'frasco'), 1, String(G.flasks));
      const tl = Zelda.tool();
      this.set(null, 'ferrv', tl || '', (v) => { this.sk.ferr.el.style.display = v ? '' : 'none'; if (v) { const im = IMG['ic/' + ITEMS[v].icon]; if (im) this.sk.ferr.img.src = im.src; } });
      if (tl) st('ferr', tl !== 'bolsa_bombas' || G.has('bomba_fogo'), 1, tl === 'bolsa_bombas' ? String(G.inv.bomba_fogo || 0) : '');
    }
    this.set(null, 'touchcls', touch, (v) => this.root.classList.toggle('touch', v));
    if (touch) {
      const T = (id, dim, lbl) => this.set(null, 'tb' + id, dim + '|' + lbl, () => {
        const b = document.getElementById('tb_' + id); if (!b) return;
        b.classList.toggle('dim', dim);
        let sp = b.querySelector('span'); if (!sp) { sp = h('span'); b.append(sp); }
        sp.textContent = lbl; sp.style.display = lbl ? '' : 'none';
      });
      T('sk1', p.energy < 12 || !!(er && er.k === 'raio'), '12');
      T('sk2', !G.flags.ruptura || p.energy < 35 || !!(er && er.k === 'ruptura'), G.flags.ruptura ? '35' : '');
      T('fr', G.flasks <= 0 || !!(er && er.k === 'frasco'), String(G.flasks));
      const tl = Zelda.tool();
      this.set(null, 'tbtool', tl || '', (v) => { const b = document.getElementById('tb_tool'); if (!b) return; b.style.display = v ? '' : 'none'; const im = b.querySelector('img'); if (v && im) im.src = ASSETS.img['ic/' + ITEMS[v].icon]; });
      if (tl) T('tool', tl === 'bolsa_bombas' && !G.has('bomba_fogo'), tl === 'bolsa_bombas' ? String(G.inv.bomba_fogo || 0) : '');
      const wi = IMG['ic/' + ITEMS[G.equip.arma].icon];
      this.set(null, 'tbatk', G.equip.arma, () => { const im = document.querySelector('#tb_atk img'); if (im && wi) im.src = wi.src; });
    }
    // --- chefe
    const bb = G.bossBar, alive = bb && bb.ent && !bb.ent.dead;
    if (alive) {
      const e = bb.ent, f = clamp(e.hp / e.maxHp, 0, 1);
      if (this.lastBoss !== e) {
        this.lastBoss = e; this.bgh = f;
        this.bName.textContent = bb.nome; this.bSub.textContent = bb.sub || (e.def && e.def.mini ? __L("Elite") : '');
        this.bPips.innerHTML = '';
        for (const th of (e.def && e.def.phases) || []) this.bPips.append(h('i', { style: `left:${th * 100}%` }));
        this.boss.classList.toggle('mini', !e.big);
      }
      if (f < this.bgh) { this.bghT += dt; if (this.bghT > 0.5) this.bgh = Math.max(f, this.bgh - dt * 0.5); } else { this.bgh = f; this.bghT = 0; }
      this.set(null, 'bf', Math.round(f * 1000), (v) => { this.bFill.style.transform = `scaleX(${v / 1000})`; });
      this.set(null, 'bg', Math.round(this.bgh * 1000), (v) => { this.bGh.style.transform = `scaleX(${v / 1000})`; });
      const ph = e.phase || 1, nph = ((e.def && e.def.phases) || []).length + 1;
      this.set(null, 'bph', ph + '/' + nph, () => { this.boss.dataset.ph = ph; this.bPh.textContent = nph > 1 ? ['', 'I', __L("II"), __L("III")][ph] : ''; });
      this.set(null, 'bhit', e.flash > 0.5, (v) => this.boss.classList.toggle('hit', v));
    } else this.lastBoss = null;
    this.set(null, 'bon', !!alive, (v) => this.boss.classList.toggle('on', v));
    // --- dano recebido
    if (G.hurtT > 0) { G.hurtT -= dt; this.set(null, 'hurt', true, () => { this.root.classList.remove('hurt'); void this.root.offsetWidth; this.root.classList.add('hurt'); }); }
    else this.set(null, 'hurt', false, () => {});
  },
};

/* ------------------------------------------------------------ interface: loja e mural */
Object.assign(UI, {
  openShop(shopId) {
    const S = SHOPS[shopId];
    Audio2.sfx('menu');
    this.show('shop', () => {
      const rows = S.itens.map(([id, preco0, lim]) => {
        const preco = Mundo.preco(shopId, preco0);
        const it = ITEMS[id], comprados = G.flags['loja_' + shopId + '_' + id] || 0, esgotado = lim && comprados >= lim;
        const ok = !esgotado && G.ecos >= preco;
        return h('div', { class: 'shoprow' + (esgotado ? ' out' : '') },
          iconImg(id),
          h('div', { class: 'si' }, h('b', null, it.nome + (G.inv[id] ? __L(" (tem {0})", G.inv[id]) : '')), h('small', null, it.desc || '')),
          h('div', { class: 'sp' }, esgotado ? __L("Esgotado") : `${preco} ecos` + (lim ? __L(" · restam: {0}", lim - comprados) : '')),
          this.B(__L("Comprar"), () => {
            if (!ok) { Audio2.sfx('deny'); return; }
            G.ecos -= preco; G.flags['loja_' + shopId + '_' + id] = comprados + 1;
            G._loja = true; G.giveItem(id, 1, true); G._loja = false; Audio2.sfx('ecos'); this.refresh(); G.autosave();
          }, ok ? 'prime' : '', !ok));
      });
      return h('div', { class: 'col wide' }, h('h2', null, S.nome), h('div', { class: 'sub' }, __L("Seus ecos: {0}", G.ecos)), h('div', { class: 'shoplist' }, ...rows));
    });
  },
  openBounties() {
    Audio2.sfx('menu');
    this.show('bounty', () => {
      const q = G.quest('s_cacadas'), n = Side.count('lendas');
      const rows = Object.entries(LENDAS).map(([id, L]) => {
        const morto = G.flags['morto_' + id];
        return h('div', { class: 'shoprow' + (morto ? ' done' : '') },
          h('div', { class: 'bmark' }, morto ? '✓' : '☠'),
          h('div', { class: 'si' }, h('b', null, L.nome), h('small', null, L.onde)),
          h('div', { class: 'sp' }, morto ? __L("Caçada") : `${L.ecos} ecos`));
      });
      const btn = q < 0 ? this.B(__L("Aceitar o contrato"), () => {
        Side.start('s_cacadas');
        for (const id of Object.keys(LENDAS)) if (G.flags['morto_' + id]) Side.legendKilled(id);
        this.refresh();
      }, 'prime')
        : (q === 1 ? this.B(__L("Receber o prêmio final"), () => { Side.complete('s_cacadas'); this.refresh(); }, 'prime') : null);
      return h('div', { class: 'col wide' }, h('h2', null, __L("Mural de Caçadas")),
        h('div', { class: 'sub' }, q >= 2 ? __L("Todas as lendas foram caçadas. Seu nome está no topo do mural.") : __L("Lendas caçadas: {0}/5. Cada contrato paga em ecos; as cinco juntas valem um prêmio especial.", n)),
        h('div', { class: 'shoplist' }, ...rows), btn);
    });
  },
});

/* =====================================================================
   Tela "Você obteve!" (item importante) no estilo Zelda.
   ===================================================================== */
Object.assign(UI, {
  igQ: [], igOpen: false, igT: 0,
  itemGet(id) {
    if (this.igQ.includes(id)) return;
    this.igQ.push(id);
    if (!this.igOpen) setTimeout(() => this.nextItemGet(), 280);
  },
  nextItemGet() {
    let el = document.getElementById('itemget');
    if (!el) {
      el = h('div', { id: 'itemget' });
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.igT > 0.6) this.nextItemGet(); });
      document.getElementById('wrap').append(el);
    }
    const id = this.igQ.shift();
    if (!id) { this.igOpen = false; el.className = ''; Input.clear(); return; }
    const it = ITEMS[id];
    this.igOpen = true; this.igT = 0;
    let extra = '';
    if (id === 'peca_coracao') extra = __L("Pedaços de coração: {0}/4", G.inv.peca_coracao || 4);
    if (id === 'recipiente_vida') extra = __L("Vida máxima: {0}", G.stats().maxHp);
    if (it.tipo === 'ferramenta') extra = __L("Use com a tecla R ou o botão de ferramenta.");
    el.innerHTML = '';
    el.append(h('div', { class: 'igbox' }, h('div', { class: 'rays' }), h('img', { class: 'igicon', src: ASSETS.img['ic/' + it.icon], alt: '' }),
      h('div', { class: 'igk' }, __L("Você obteve!")), h('div', { class: 'ign' }, it.nome), h('div', { class: 'igd' }, it.desc || ''),
      extra ? h('div', { class: 'igx' }, extra) : null, h('div', { class: 'igc' }, Settings.touchVisible() ? __L("toque para continuar") : __L("pressione E / J para continuar"))));
    el.className = 'on';
    Audio2.sfx('fanfarra');
  },
});

/* =====================================================================
   Tela de titulo animada + selecao de capitulos.
   ===================================================================== */
const Title = {
  t: 0, motes: [], stars: [],
  layout() {
    const land = VW > VH * 1.15;
    return land
      ? { ex: VW * 0.64, ey: VH * 0.3, er: Math.min(VW, VH) * 0.12, hx: VW * 0.64, hy: VH * 0.86, cliff: VH * 0.8, land }
      : { ex: VW * 0.5, ey: VH * 0.34, er: Math.min(VW, VH) * 0.15, hx: VW * 0.5, hy: VH * 0.6, cliff: VH * 0.55, land };
  },
  draw(dt) {
    this.t += dt;
    const t = this.t, L = this.layout();
    // ceu
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#05030a'); g.addColorStop(0.55, '#1a0f2a'); g.addColorStop(1, '#3a1830');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    SceneFX.ensureStars();
    for (const [x, y, p, big] of SceneFX.stars.s) {
      if (y > L.cliff) continue;
      ctx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (0.7 + p * 2) + p * 50));
      ctx.fillStyle = p > 0.85 ? '#ffe9b0' : (p > 0.55 ? '#c8c0ff' : '#ffffff');
      ctx.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, big ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // estrela cadente
    const sc = (t % 9) / 9;
    if (sc < 0.08) {
      const k = sc / 0.08, x = VW * (0.15 + 0.5 * k), y = VH * (0.08 + 0.12 * k);
      ctx.strokeStyle = `rgba(255,240,210,${1 - k})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 18, y - 4); ctx.stroke();
    }
    // eclipse
    SceneFX.eclipse(L.ex, L.ey, L.er, t, 1);
    SceneFX.glow(L.ex, L.ey, L.er * 3.2, 'rgba(180,92,232,.35)', 0.5 + 0.2 * Math.sin(t * 0.9));
    // nuvens
    for (let i = 0; i < 5; i++) {
      const x = ((t * (4 + i * 1.3) + i * 140) % (VW + 160)) - 80, y = L.ey + (i - 2) * 22 + Math.sin(t * 0.2 + i) * 4;
      ctx.globalAlpha = 0.1 + 0.04 * i; ctx.fillStyle = i % 2 ? '#2a1838' : '#3a2048';
      ctx.beginPath(); ctx.ellipse(x, y, 70 + i * 10, 7 + i, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // montanhas
    SceneFX.silhouette(t, L.cliff - 34, '#2a1a3a', 4 + Math.floor(t * 0.0), 16);
    SceneFX.silhouette(t, L.cliff - 14, '#1d1229', 13, 10);
    // penhasco com ruinas
    ctx.fillStyle = '#120c1c';
    ctx.beginPath(); ctx.moveTo(0, VH);
    for (let x = 0; x <= VW; x += 4) ctx.lineTo(x, L.cliff + 6 + Math.sin(x * 0.05) * 2 + Math.sin(x * 0.17) * 1.5);
    ctx.lineTo(VW, VH); ctx.fill();
    const ruins = L.land
      ? [['prop/pilar_quebrado', 0.4], ['prop/arco_ruina', 0.82], ['prop/pilar', 0.94], ['prop/estatua_sem_cabeca', 0.5]]
      : [['prop/pilar_quebrado', 0.14], ['prop/arco_ruina', 0.86], ['prop/estatua_sem_cabeca', 0.3]];
    for (const [k, x] of ruins) {
      if (!SPR[k]) continue;
      drawFrame(k, 0, 'down', Math.round(VW * x), Math.round(L.cliff + 10), { tint: '#1a1226' });
      drawFrame(k, 0, 'down', Math.round(VW * x), Math.round(L.cliff + 10), { alpha: 0.18 });
    }
    // lume e heroi
    const lx = Math.round(L.hx - 22), ly = Math.round(L.hy);
    SceneFX.glow(lx, ly - 12, 58, 'rgba(255,190,90,.55)', 0.7 + 0.15 * Math.sin(t * 7));
    if (SPR['prop/lume_da_origem']) SceneFX.sprite('prop/lume_da_origem', lx, ly, t);
    SceneFX.glow(L.hx, ly - 14, 30, 'rgba(180,92,232,.45)', 0.5 + 0.3 * Math.sin(t * 2));
    drawShadow(L.hx, ly, 7);
    SceneFX.sprite('hero/idle', L.hx, ly, t, { dir: 'up' });
    // particulas
    const P = this.motes;
    while (P.length < 44) P.push({ x: Math.random() * VW, y: Math.random() * VH, v: 0.3 + Math.random(), p: Math.random() * 6, k: Math.random() < 0.55 ? 'brasa' : 'vazio' });
    for (const q of P) {
      q.y -= q.v * 12 * dt; q.x += Math.sin(t * 0.7 + q.p) * 7 * dt;
      if (q.y < -6) { q.y = VH + 4; q.x = Math.random() * VW; }
      const im = IMG['pt/' + q.k];
      ctx.globalAlpha = 0.3 + 0.55 * Math.abs(Math.sin(t * 0.8 + q.p));
      if (im) ctx.drawImage(im, Math.round(q.x) - 4, Math.round(q.y) - 4);
    }
    ctx.globalAlpha = 1;
    SceneFX.vignette(0.7);
  },

  /* ------------------------------------------------------------ DOM */
  show() {
    G.state = 'title'; G.world = null; G.player = null;
    UI.stack = []; UI.endOpen = false; UI.deathOpen = false; UI.introOpen = false;
    document.body.classList.remove('bossfight', 'dlg');
    Audio2.music('titulo');
    const ov = UI.ov; ov.innerHTML = ''; ov.className = 'on titlemode';
    const sv = Save.read(), has = !!sv;
    const btns = [];
    const B = (label, sub, fn, cls) => {
      const b = h('button', { class: 'tbtn' + (cls ? ' ' + cls : '') }, h('span', { class: 'tl' }, label), sub ? h('span', { class: 'ts' }, sub) : null);
      b.addEventListener('click', () => { Audio2.unlock(); Audio2.sfx('menu'); fn(); });
      btns.push(b); return b;
    };
    if (has) {
      const where = nomeLugarSave(sv);
      const nf = sv.inv ? FRAGS.filter((k) => sv.inv[k] > 0).length : 0;
      B(__L("Continuar"), __L("{0}{1} · Fragmentos {2}/5", where, sv.level ? __L(" · Nível {0}", sv.level) : '', nf), () => UI.startContinue(), 'prime');
      if (sv.flags && sv.flags.zerou && typeof Ciclo !== 'undefined') B(__L("Ciclo {0}", (sv.ciclo || 1) + 1), __L("Recomeçar mais forte, com tudo o que você tem"), () => { Audio2.unlock(); Ciclo.iniciar(sv); });
    }
    B(__L("Novo jogo"), __L("Despertar nas ruínas"), () => {
      if (has) UI.confirm(__L("Começar um novo jogo vai substituir o progresso salvo. Continuar?"), () => UI.startNew());
      else UI.startNew();
    }, has ? '' : 'prime');
    B(__L("Configurações"), null, () => UI.openSettings());
    B(__L("Controles"), null, () => UI.openControls());
    const extras = [];
    if (LANGS_OK.length > 1) extras.push(B('🌐 ' + LANGS[LANG], null, () => UI.openLanguage(), 'mini'));
    Intro.els(); Intro.load();
    if (Intro.ok !== false) extras.push(B(__L("🎬 Introdução"), null, () => Intro.play(), 'mini'));
    for (const b of extras) btns.pop();
    const logo = IMG['ui/logo_jynwarth'];
    const wrap = h('div', { class: 'tscreen' },
      h('div', { class: 'tlogo' }, logo ? h('img', { src: logo.src, alt: __L("JYNWARTH") }) : h('h1', null, __L("JYNWARTH")), h('div', { class: 'tsub' }, __L("Os Cinco Reinos"))),
      h('div', { class: 'tmenu' }, ...btns, extras.length ? h('div', { class: 'trow' }, ...extras) : null),
      h('div', { class: 'tfoot' }, Unlock.done() ? __L("★ História concluída · obrigado por jogar") : __L("Mundo aberto · 5 reinos · salvamento automático")));
    ov.append(wrap);
    btns.push(...extras);
    this.focus(btns, 0);
  },
  focus(btns, i) { btns.forEach((b, k) => b.classList.toggle('sel', k === i)); if (btns[i] && !Settings.touchVisible()) btns[i].focus({ preventScroll: true }); },
  unlocked() {
    let n = Unlock.get();
    const sv = Save.read();
    if (sv && sv.flags) { for (let k = 2; k <= 5; k++) if (sv.flags['cap' + k + '_iniciado']) n = Math.max(n, k); if (sv.flags.capitulo4) n = 5; }
    return n;
  },
  chapters() {
    const n = this.unlocked(), has = !!Save.read();
    const cards = CHAPTERS.map((C) => {
      const open = C.n <= n;
      const card = h('button', { class: 'ccard' + (open ? '' : ' locked'), style: `--cc:${C.cor}` },
        h('div', { class: 'cn' }, C.num),
        h('div', { class: 'ct' }, C.titulo),
        h('div', { class: 'ck' }, C.reino + ' · ' + C.dom),
        h('div', { class: 'cs' }, open ? (C.n < n || Unlock.done() ? __L("Jogar novamente") : __L("Disponível")) : __L("Bloqueado")));
      if (open) card.addEventListener('click', () => {
        Audio2.unlock(); Audio2.sfx('menu');
        const go = () => { Audio2.unlock(); UI.stack = []; UI.ov.innerHTML = ''; UI.ov.className = ''; G.startAtChapter(C.n); };
        if (has) UI.confirm(__L("Começar o Capítulo {0} vai substituir o progresso salvo (você recebe equipamento e nível equivalentes). Continuar?", C.num), go);
        else go();
      });
      else card.addEventListener('click', () => { Audio2.sfx('deny'); UI.toast(__L("Termine o capítulo anterior para liberar."), 2); });
      return card;
    });
    UI.stack = [];
    UI.show('chapters', () => h('div', { class: 'col' }, h('h2', null, __L("Capítulos")), h('div', { class: 'sub' }, __L("Comece qualquer capítulo liberado com nível e equipamento equivalentes.")), h('div', { class: 'cgrid' }, ...cards)));
  },
};

/* =====================================================================
   Interface do Abismo da Origem: bencaos, martelos, espelho, mercador,
   resumo da descida e painel da descida.
   ===================================================================== */
Object.assign(UI, {
  bencaoTxt(id, lvl) { const B = BENCAOS[id]; return B.d.replace('{v}', B.v[Math.min(3, lvl) - 1]); },
  openBencao(reino, mode, keep) {
    const R = G.run; if (!R) return;
    let offers = keep || (mode === 'fruto' ? Run.frutoOffer() : Run.offer(reino));
    if (!offers.length) { const n = 60; R.ouro += n; UI.toast(__L("Nada mais a oferecer: +{0} Ouro do Abismo", n), 2.5); return; }
    Run.pendente = { t: mode === 'fruto' ? 'fruto' : 'bencao', r: reino };
    Audio2.sfx('shrine');
    const titulo = mode === 'fruto' ? __L("Fruto da Origem") : REINOS[reino].titulo;
    const cor = mode === 'fruto' ? '#8fe8a8' : REINOS[reino].cor;
    this.show('bencao', () => {
      const cards = offers.map((o) => {
        const B = BENCAOS[o.id], K = REINOS[B.r], cur = Run.lv(o.id);
        const rar = RARIDADE[o.to - 1];
        return h('button', { class: 'btn bcard r' + o.to, style: `--bc:${K.cor}`, onclick: () => {
          Run.pendente = null; Run.take(o); this.close(); UI.runHud();
          UI.toast(`${B.nome} ${cur ? __L("→ nível {0}", o.to) : '(' + rar + ')'}`, 2.2);
        } },
        h('img', { src: ASSETS.img['ic/' + K.icon], class: 'ico', alt: '' }),
        h('div', { class: 'bt' }, h('b', null, B.nome), h('small', { class: 'rar' }, o.up ? __L("Nível {0} → {1}", cur, o.to) : rar)),
        h('p', null, this.bencaoTxt(o.id, o.to)));
      });
      const reroll = R.rerolls > 0 && mode !== 'fruto'
        ? this.B(__L("Trocar opções ({0})", R.rerolls), () => { R.rerolls--; this.close(); this.openBencao(reino, mode); }, 'sm') : null;
      return h('div', { class: 'col wide bpanel', style: `--bc:${cor}` }, h('h2', null, titulo),
        h('div', { class: 'sub' }, mode === 'fruto' ? __L("Escolha uma bênção para fortalecer.") : __L("{0} oferece uma bênção. Escolha uma.", REINOS[reino].nome)),
        h('div', { class: 'bcards' }, ...cards), reroll);
    });
  },
  openMartelo() {
    const R = G.run; if (!R) return;
    const ids = Run.martelos();
    if (!ids.length) { R.ouro += 80; UI.toast(__L("+80 Ouro do Abismo"), 2); return; }
    Run.pendente = { t: 'martelo' };
    Audio2.sfx('shrine');
    this.show('martelo', () => h('div', { class: 'col wide bpanel', style: '--bc:#c0c8d8' }, h('h2', null, __L("Martelo do Andarilho")),
      h('div', { class: 'sub' }, __L("Uma melhoria para o seu estilo de luta nesta descida.")),
      h('div', { class: 'bcards' }, ...ids.map((id) => h('button', { class: 'btn bcard r2', style: '--bc:#c0c8d8', onclick: () => {
        Run.pendente = null; Run.takeArt(id); this.close(); UI.runHud(); UI.toast(__L("Martelo: {0}", ARTEFATOS[id].nome), 2);
      } }, h('img', { src: ASSETS.img['ic/martelo_guerra'], class: 'ico', alt: '' }), h('div', { class: 'bt' }, h('b', null, ARTEFATOS[id].nome), h('small', { class: 'rar' }, __L("Martelo"))),
      h('p', null, ARTEFATOS[id].d))))));
  },
  openEspelho() {
    Audio2.sfx('menu');
    this.show('espelho', () => {
      const M = G.meta;
      const rows = Object.entries(ESPELHO).map(([id, E]) => {
        const lv = M.espelho[id] || 0, max = E.custo.length, custo = E.custo[lv], ok = lv < max && M.cinzas >= custo;
        return h('div', { class: 'shoprow' },
          h('div', { class: 'bmark esp' }, '◈'),
          h('div', { class: 'si' }, h('b', null, `${E.nome} ${'●'.repeat(lv)}${'○'.repeat(max - lv)}`), h('small', null, E.d)),
          h('div', { class: 'sp' }, lv >= max ? __L("Máximo") : `${custo} cinzas`),
          lv >= max ? h('span') : this.B(__L("Melhorar"), () => {
            if (!ok) { Audio2.sfx('deny'); return; }
            M.cinzas -= custo; M.espelho[id] = lv + 1; Audio2.sfx('levelup'); G.autosave(); this.refresh();
          }, ok ? 'prime' : '', !ok));
      });
      return h('div', { class: 'col wide' }, h('h2', null, __L("Espelho da Origem")),
        h('div', { class: 'sub' }, __L("Cinzas da Origem: {0} · Descidas: {1} · Vitórias: {2} · Melhor andar: {3}", M.cinzas, M.runs || 0, M.vitorias || 0, M.melhor ? (M.melhor > 3 ? __L("vitória") : M.melhor + 'º') : '—')),
        h('div', { class: 'shoplist' }, ...rows),
        h('p', { class: 'sub' }, __L("As melhorias valem dentro do Abismo da Origem.")));
    });
  },
  openLojaAbismo() {
    const R = G.run; if (!R) return;
    const S = Run.room; S.loja = S.loja || {};
    Audio2.sfx('menu');
    const ITENS = [
      ['bencao', __L("Bênção de um reino"), __L("Escolha 1 entre 3 bênçãos de um reino ao acaso."), 120, 1, 'fragmento_memoria'],
      ['fruto', __L("Fruto da Origem"), __L("Fortaleça uma bênção que você já tem."), 90, 1, 'seiva_viva'],
      ['coracao', __L("Coração do Abismo"), __L("+15 de vida máxima nesta descida e cura 30."), 70, 2, 'coracao'],
      ['frasco', __L("Carga do Frasco"), __L("+1 carga do Frasco da Origem agora."), 50, 2, 'frasco_vida'],
      ['cinzas', __L("Cinzas da Origem"), __L("Troca 40 de ouro por 10 cinzas permanentes."), 40, 3, 'urna_cinzas_reais'],
    ];
    this.show('lojaab', () => {
      const rows = ITENS.map(([id, nome, d, preco, lim, icon]) => {
        const n = S.loja[id] || 0, out = n >= lim, ok = !out && R.ouro >= preco && !(id === 'fruto' && !Object.keys(R.boons).length);
        return h('div', { class: 'shoprow' + (out ? ' out' : '') }, iconImg(icon),
          h('div', { class: 'si' }, h('b', null, nome), h('small', null, d)),
          h('div', { class: 'sp' }, out ? __L("Esgotado") : `${preco} ouro`),
          this.B(__L("Comprar"), () => {
            if (!ok) { Audio2.sfx('deny'); return; }
            R.ouro -= preco; S.loja[id] = n + 1; Audio2.sfx('ecos');
            const p = G.player;
            if (id === 'bencao') { this.close(); this.openBencao(choice(Object.keys(REINOS))); return; }
            if (id === 'fruto') { this.close(); this.openBencao(null, 'fruto'); return; }
            if (id === 'coracao') { R.hpBonus += 15; p.hp = Math.min(G.stats().maxHp, p.hp + 30); }
            if (id === 'frasco') G.flasks += 1;
            if (id === 'cinzas') { G.meta.cinzas += 10; R.cinzas += 10; }
            UI.runHud(); this.refresh();
          }, ok ? 'prime' : '', !ok));
      });
      return h('div', { class: 'col wide' }, h('h2', null, __L("Mercador do Abismo")),
        h('div', { class: 'sub' }, __L("Ouro do Abismo: {0}. O ouro some quando a descida acaba.", R.ouro)), h('div', { class: 'shoplist' }, ...rows));
    });
  },
  openResumo(res) {
    Audio2.sfx(res.win ? 'levelup' : 'menu');
    const tempo = `${Math.floor(res.tempo / 60)} min ${Math.floor(res.tempo % 60)} s`;
    this.show('resumo', () => h('div', { class: 'col wide' },
      h('h2', null, res.win ? __L("Vitória no Abismo!") : (res.abandon ? __L("Descida abandonada") : __L("O Abismo te devolveu"))),
      h('div', { class: 'sub' }, res.win ? __L("Você atravessou os três andares e voltou com o eco da Origem.") : __L("Você chegou ao {0}º andar. A Fenda continua aberta.", res.andar)),
      h('table', null,
        h('tr', null, h('td', null, __L("Salas vencidas")), h('td', { class: 'v' }, String(res.salas))),
        h('tr', null, h('td', null, __L("Inimigos derrotados")), h('td', { class: 'v' }, String(res.kills))),
        h('tr', null, h('td', null, __L("Cinzas da Origem ganhas")), h('td', { class: 'v' }, String(res.cinzas))),
        res.ecos ? h('tr', null, h('td', null, __L("Ecos")), h('td', { class: 'v' }, '+' + res.ecos)) : null,
        h('tr', null, h('td', null, __L("Tempo")), h('td', { class: 'v' }, tempo))),
      Object.keys(res.boons).length ? h('div', { class: 'rboons' }, ...Object.entries(res.boons).map(([id, lv]) => h('span', { style: `--bc:${REINOS[BENCAOS[id].r].cor}` }, `${BENCAOS[id].nome} ${lv}`))) : null,
      h('p', { class: 'sub' }, __L("Gaste as cinzas ({0}) no Espelho da Origem, ao lado da Fenda.", G.meta.cinzas)),
      this.B(__L("Continuar"), () => this.close(), 'prime')));
  },
  runHud() {
    let el = document.getElementById('runhud');
    if (!G.run) { if (el) el.className = ''; return; }
    if (!el) { el = h('div', { id: 'runhud' }); document.getElementById('wrap').append(el); }
    const R = G.run, n = PLANO[Math.min(2, R.andar - 1)].length;
    el.className = 'on';
    el.innerHTML = '';
    el.append(h('div', { class: 'rl' }, h('b', null, __L("ABISMO · {0}º andar", R.andar)), h('span', null, __L(" sala {0}/{1}", R.sala + 1, n))),
      h('div', { class: 'rl' }, h('span', { class: 'ouro' }, `◈ ${R.ouro}`), h('span', { class: 'cz' }, ` ✦ ${R.cinzas}`), R.defy ? h('span', { class: 'df' }, __L(" ♥×{0}", R.defy)) : null, R.shield ? h('span', { class: 'sh' }, ` ⛨${R.shield}`) : null),
      h('div', { class: 'rb' }, ...Object.entries(R.boons).map(([id, lv]) => h('i', { style: `--bc:${REINOS[BENCAOS[id].r].cor}`, title: BENCAOS[id].nome }, String(lv))),
        ...Object.keys(R.art).map((id) => h('i', { class: 'art', title: ARTEFATOS[id].nome }, '⚒'))));
  },
});

/* ===================================================================== Segundo Ciclo (novo jogo +) */
const Ciclo = {
  /* recomeca a historia mantendo nivel, atributos, equipamentos, ecos e bestiario; inimigos ficam mais fortes */
  iniciar(sv) {
    const d = sv || JSON.parse(JSON.stringify(G.serialize()));
    const fora = new Set(['fragmento_vida', 'fragmento_forca', 'fragmento_sombras', 'fragmento_memoria', 'fragmento_conhecimento', 'coracao_origem']);
    const inv = {};
    for (const [k, v] of Object.entries(d.inv || {})) if (ITEMS[k] && ITEMS[k].tipo !== 'missao' && !fora.has(k)) inv[k] = v;
    const eq = Object.assign({}, d.equip); for (const k of Object.keys(eq)) if (eq[k] && !inv[eq[k]]) eq[k] = null;
    G._herdar = { level: d.level, attrs: d.attrs, inv, equip: eq, ecos: d.ecos || 0, maxFlasks: d.maxFlasks, flasks: d.maxFlasks, upgrades: d.upgrades, bestiario: d.bestiario || {}, meta: d.meta, ciclo: (d.ciclo || 1) + 1 };
    UI.endOpen = false; UI.stack = []; UI.ov.innerHTML = ''; UI.ov.className = '';
    G.newGame();
  },
};
const _gReset = G.reset.bind(G);
G.reset = function () {
  const h = this._herdar; _gReset();
  if (h) { Object.assign(this, h); this._herdar = null; for (const k of Object.keys(this.inv)) if (/^mem_/.test(k)) delete this.inv[k]; }
};
const _sOpen = Story.opening.bind(Story);
Story.opening = async function () {
  await _sOpen();
  if (G.ciclo > 1) setTimeout(() => UI.banner(__L("CICLO {0}", G.ciclo), __L("O mundo lembra de você. Os inimigos também.")), 600);
};
const _gSpawnEcos = G.spawnEcos.bind(G);
G.spawnEcos = function (x, y, v) { return _gSpawnEcos(x, y, G.ciclo > 1 ? Math.round(v * (1 + 0.5 * (G.ciclo - 1))) : v); };
const _gBoss = G.onBossDefeated.bind(G);
G.onBossDefeated = function (b) {
  if (b.k === 'a_origem') { G.flags.zerou = true; if (G.ciclo > 1 && !G.inv.lamina_ciclo) G.giveItem('lamina_ciclo', 1, true); }
  return _gBoss(b);
};
const _uiCred = UI.showCredits.bind(UI);
UI.showCredits = function (kind) {
  G.flags.zerou = true; G.autosave();
  _uiCred(kind);
  const btns = this.ov.querySelector('.cr-btns');
  if (btns) btns.prepend(this.B(__L("Começar o Ciclo {0} ▸", (G.ciclo || 1) + 1), () => Ciclo.iniciar(), 'prime'));
};

/* ===================================================================== portoes da historia principal
   Cada passo da historia exige a ajuda dos povos (missoes das vilas), vencer guardioes das profundezas e reunir Memorias. */
const PORTOES = {
  arena: [{ v: 'copas' }],
  kael_trono: [{ v: 'forja' }],
  nyth_cripta: [{ v: 'vigilia' }, { v: 'palafitas' }, { morto: 'abade', txt: __L("Derrote o Abade Esquecido, na Cripta do Pântano") }],
  ilyra_arquivo: [{ v: 'scriptorium' }, { morto: 'capataz', txt: __L("Derrote o Capataz de Ferro, nas Minas de Kael") }, { mem: 6 }],
  vazio: [{ v: 'oficina' }, { v: 'borda' }, { v: 'ninhos' }, { morto: 'primordial', txt: __L("Derrote o Guardião Primordial, nas Catacumbas de Ilyra") },
    { morto: 'prototipo', txt: __L("Derrote o Protótipo Ômega, no Laboratório Perdido") }, { mem: 12 }],
};
const nMemorias = () => Object.keys(G.flags).filter((k) => /^mem_\d+$/.test(k)).length;
function portaoFalta(to) {
  const R = PORTOES[to]; if (!R) return [];
  const f = [];
  for (const r of R) {
    if (r.v && G.quest('s_' + r.v) < QUESTS['s_' + r.v].passos.length - 1) {
      const e = MAPS.mundo.ents.find((x) => x.t === 'npc' && x.id === r.v + '_lider'), l = MAPS.mundo.locais.find((x) => x.id === 'vila_' + r.v);
      f.push(__L("Ajude {0}, em {1}", e ? e.name : r.v, l ? l.nome : r.v));
    } else if (r.morto && !G.flags['morto_' + r.morto]) f.push(r.txt);
    else if (r.mem && nMemorias() < r.mem) f.push(__L("Reúna {0} Memórias Perdidas ({1}/{2})", r.mem, nMemorias(), r.mem));
  }
  return f;
}
function portaoBarra(to, p, ent) {
  const f = portaoFalta(to); if (!f.length) return false;
  p.y += 12; p.vx = 0; p.vy = 0; p.kbx = 0; p.kby = 90;
  const now = performance.now();
  if (!G._portaoT || now - G._portaoT > 2500) {
    G._portaoT = now; Audio2.sfx('deny');
    G.say(__L("Névoa dos Povos"), __L("Uma névoa antiga fecha a passagem. Os oito povos guardam este caminho. Antes de seguir:\n• {0}", f.join('\n• ')));
    G.flags.portao_visto = true;
  }
  return true;
}
const _exitUpd = Exit.prototype.update;
Exit.prototype.update = function (dt) {
  const p = G.player;
  if (p && !p.dead && !G.transition && PORTOES[this.d.to] && p.x > this.x && p.x < this.x + this.w && p.y > this.y - 4 && p.y < this.y + this.h + 4 && (!this.d.flag || G.flags[this.d.flag])) {
    if (portaoBarra(this.d.to, p, this)) return;
  }
  return _exitUpd.call(this, dt);
};
const _portUpd = Portal.prototype.update;
Portal.prototype.update = function (dt) {
  const p = G.player;
  if (p && !p.dead && !G.transition && !G.cine && PORTOES[this.d.to] && this.isOn() && dist(p.x, p.y, this.x, this.y) < 12) {
    if (portaoBarra(this.d.to, p, this)) { this.t += dt; return; }
  }
  return _portUpd.call(this, dt);
};
/* lideres cujas missoes abrem a historia aparecem como missao principal */
const _sInd = Side.indicator.bind(Side);
Side.indicator = function (id) {
  const r = _sInd(id);
  if (r === 'secundaria' && /_lider$/.test(id) && this.available(id) === 's_' + id.replace(/_lider$/, '')) return 'principal';
  return r;
};

/* =====================================================================
   Bestiario: criaturas encontradas, fraquezas e resistencias descobertas.
   ===================================================================== */
Object.assign(UI, {
  openBestiario() {
    Audio2.sfx('menu');
    this.show('bestiario', () => {
      const B = G.bestiario || {};
      const keys = Object.keys(ENEMY_DEFS).filter((k) => !/^ab/.test(k));
      keys.sort((a, b) => (!!B[b] - !!B[a]) || ENEMY_DEFS[a].hp - ENEMY_DEFS[b].hp);
      const vistos = keys.filter((k) => B[k]).length;
      const chips = (lista, r, rot) => {
        if (!lista || !lista.length) return h('span', { class: 'bz none' }, __L("{0}: nenhuma", rot));
        const conh = lista.filter((t) => r.tipos[t] !== undefined);
        const falta = lista.length - conh.length;
        return h('span', { class: 'bz' }, `${rot}: `, ...conh.map((t) => h('em', { style: `color:${DANO[t].cor}` }, DANO[t].nome + ' ')), falta ? h('em', { class: 'q' }, '?'.repeat(falta)) : null);
      };
      const rows = keys.map((k) => {
        const d = ENEMY_DEFS[k], r = B[k];
        const cv = h('canvas', { class: 'bpic', width: 48, height: 48 });
        const s = SPR['en/' + (d.spr || k) + '_idle'];
        if (s) {
          const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
          const sc = Math.min(48 / s.fw, 48 / s.fh) * 1.4;
          g.drawImage(s.img, 0, DIR_ROW.down * s.fh, s.fw, s.fh, 24 - s.fw * sc / 2, 46 - s.fh * sc * 0.82, s.fw * sc, s.fh * sc);
          if (!r) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1a1424'; g.fillRect(0, 0, 48, 48); }
        }
        if (!r) return h('div', { class: 'bent off' }, cv, h('div', { class: 'si' }, h('b', null, '???'), h('small', null, __L("Ainda não encontrado."))));
        const tag = d.lenda ? __L("Lenda") : d.mini ? __L("Elite") : '';
        return h('div', { class: 'bent' }, cv, h('div', { class: 'si' },
          h('b', null, d.nome, tag ? h('i', { class: 'btag' }, tag) : null),
          h('small', null, __L("{0} · Derrotados: {1}", nomeLugar(r.ondeK) || r.onde || '—', r.mortos)),
          h('p', null, BESTIARIO_TXT[k] || ''),
          h('div', { class: 'bzs' }, chips(d.fraco, r, __L("Fraco contra")), chips(d.resiste, r, __L("Resiste")), d.imune && d.imune.length ? chips(d.imune, r, __L("Imune")) : null)));
      });
      return h('div', { class: 'col wide' }, h('h2', null, __L("Bestiário")),
        h('div', { class: 'sub' }, __L("Criaturas encontradas: {0}/{1}. Fraquezas aparecem quando você acerta com o tipo certo de dano.", vistos, keys.length)),
        h('div', { class: 'blegend' }, ...Object.entries(ESTILO_DANO).map(([a, t]) => h('span', { style: `color:${DANO[t].cor}` }, `${{ espada: __L("Espada"), machado: __L("Machado"), arco: __L("Arco"), cajado: __L("Cajado e magia") }[a]} = ${DANO[t].nome}`)), h('span', { style: `color:${DANO.fogo.cor}` }, __L("Bombas = Fogo"))),
        h('div', { class: 'shoplist blist' }, ...rows));
    });
  },
});

/* =====================================================================
   Mundo vivo: evolucao das vilas e regioes (persistente, ligada a missoes
   e capitulos reais), ciclo de dia e noite, clima por regiao, rotina dos
   moradores, criaturas raras, caravanas atacadas, reputacao nas lojas,
   finalizacoes e os tres caminhos da historia.
   Todo estado fica em G.flags (salvo com o jogo; saves antigos comecam em
   "manha, tempo limpo" e calculam o nivel das vilas a partir das missoes).
   ===================================================================== */
const Mundo = {
  ESTADOS: [__L("Abandonada"), __L("Em recuperação"), __L("Em reconstrução"), __L("Em desenvolvimento"), __L("Próspera")],
  // capitulo (reino) a que cada vila pertence: vencer o chefe daquele reino faz a vila crescer
  CAP_VILA: { copas: 1, palafitas: 1, forja: 2, vigilia: 3, borda: 3, scriptorium: 4, oficina: 'portal_ativo', ninhos: 'portal_ativo' },
  CAP_ZONA: { floresta: 1, bosque: 1, ruinas: 1, kael: 2, campos: 2, fornalha: 2, nyth: 3, pantano: 3, ilyra: 4, planalto: 4, erynd: 'portal_ativo', cordilheira: 'portal_ativo' },
  VAZIOS: new Set(['cria_do_vazio', 'sombra_errante', 'espectro_tinta', 'fogo_fatuo']),
  CLIMAS: {
    floresta: [['limpo', 6], ['chuva', 2], ['nevoa', 1]], bosque: [['limpo', 5], ['chuva', 3]], ruinas: [['limpo', 6], ['chuva', 2]],
    pantano: [['nevoa', 4], ['chuva', 3], ['limpo', 2]], nyth: [['nevoa', 5], ['limpo', 3]], planalto: [['limpo', 5], ['nevoa', 2]],
    kael: [['limpo', 4], ['cinzas', 3]], campos: [['cinzas', 4], ['limpo', 3]], fornalha: [['cinzas', 5], ['limpo', 2]],
    ilyra: [['limpo', 6], ['nevoa', 2]], erynd: [['limpo', 5], ['chuva', 2]], cordilheira: [['neve', 5], ['limpo', 3]],
  },
  CLIMA_TXT: { chuva: [__L("Começou a chover"), __L("Os inimigos enxergam menos na chuva.")], nevoa: [__L("Uma névoa baixa cobre tudo"), __L("É mais fácil passar sem ser visto.")],
    cinzas: [__L("Tempestade de cinzas"), __L("A visão fica curta para todos.")], neve: [__L("Nevasca"), __L("Andar na neve funda é mais lento.")], limpo: [__L("O tempo abriu"), ''] },

  /* ---------------------------------------------------------------- estado */
  feita(q) { return QUESTS[q] && G.quest(q) >= QUESTS[q].passos.length - 1; },
  cap(c) { return typeof c === 'string' ? !!G.flags[c] : !!G.flags['capitulo' + c]; },
  afinidade() {
    const f = G.flags, a = { herdeiro: 0, libertador: 0, povos: 0 };
    if (f.final === 'absorver') a.herdeiro++; else if (f.final === 'devolver') a.libertador++;
    if (f.rainha === 'urna') a.herdeiro++; else if (f.rainha === 'libertar') a.libertador++;
    if (f.ecos === 'absorver') a.herdeiro++; else if (f.ecos === 'libertar') a.libertador++;
    if (f.nome === 'aceitar') a.herdeiro++; else if (f.nome === 'recusar') a.libertador++;
    if (typeof POVOS !== 'undefined') a.povos = Object.keys(POVOS).filter((v) => this.feita('s_' + v + '2')).length / 2;
    return a;
  },
  caminho() { // caminho dominante (empate: povos > libertador > herdeiro so quando ha pontos)
    const a = this.afinidade();
    if (a.povos >= 3 && a.povos >= a.herdeiro && a.povos >= a.libertador) return 'povos';
    if (a.herdeiro > a.libertador) return 'herdeiro';
    if (a.libertador > a.herdeiro) return 'libertador';
    return a.povos >= 2 ? 'povos' : null;
  },
  nivelVila(vid) {
    let n = 0;
    if (this.feita('s_' + vid)) n++;
    if (this.feita('s_' + vid + '2')) n++;
    if (this.cap(this.CAP_VILA[vid])) n++;
    if (this.afinidade().povos >= 3 || G.inv.coroa_povos) n++;
    return Math.min(4, n);
  },
  nivelRegiao(z) {
    let n = this.cap(this.CAP_ZONA[z]) ? 2 : 0;
    if (typeof POVOS !== 'undefined') for (const v of Object.keys(POVOS)) if (this.CAP_VILA[v] === this.CAP_ZONA[z] && this.nivelVila(v) >= 2) { n++; break; }
    if (this.afinidade().libertador >= 2 && n) n++;
    return Math.min(4, n);
  },
  mostra(d) {
    if (!d.vila) return true;
    const n = this.nivelVila(d.vila);
    return !(d.req !== undefined && n < d.req) && !(d.ate !== undefined && n >= d.ate);
  },
  /* regioes recuperadas perdem parte das criaturas do Vazio (o mapa muda de verdade) */
  semVazio(d) {
    if (!this.VAZIOS.has(d.k) || !G.world || G.world.key !== 'mundo' || !G.world.zones) return false;
    const z = G.world.zones[G.world.zi(Math.floor(d.x), Math.floor(d.y))], n = z ? this.nivelRegiao(z.key) : 0;
    return n >= 3 || (n >= 2 && ((d.x * 7 + d.y * 13) | 0) % 2 === 0);
  },
  /* chamado depois de uma missao ou capitulo: se uma vila subiu de nivel, o mapa e refeito na hora */
  marco() {
    if (typeof POVOS === 'undefined') return;
    const antes = G.flags.vilas_nivel || {}, agora = {};
    let subiu = null;
    for (const v of Object.keys(POVOS)) { agora[v] = this.nivelVila(v); if (agora[v] > (antes[v] || 0)) subiu = v; }
    G.flags.vilas_nivel = agora;
    if (!subiu) return;
    const l = MAPS.mundo.locais.find((x) => x.id === 'vila_' + subiu);
    setTimeout(() => {
      UI.banner(l ? l.nome : subiu, this.ESTADOS[agora[subiu]]);
      if (G.world && G.world.key === 'mundo' && G.state === 'play' && !G.cine) {
        const p = G.player;
        UI.fade(true, () => { G.loadMap('mundo', p.x / TILE, p.y / TILE, p.dir || 'down'); UI.fade(false); });
      }
    }, 1800);
  },

  /* ---------------------------------------------------------------- tempo e clima */
  hora() { return G.flags.hora === undefined ? 9 : G.flags.hora; },
  noite() { const h = this.hora(); return h >= 20 || h < 5; },
  fatorNoite() { const h = this.hora(); if (h >= 21 || h < 4) return 1; if (h >= 18) return (h - 18) / 3; if (h < 7) return 1 - (h - 4) / 3; return 0; },
  clima(z) { return (G.flags.clima && z && G.flags.clima[z]) || 'limpo'; },
  climaAqui() { const w = G.world; return w && w.key === 'mundo' && w.cz ? this.clima(w.cz.key) : 'limpo'; },
  sortearClima() {
    const c = {};
    for (const [z, L] of Object.entries(this.CLIMAS)) {
      let t = L.reduce((s, x) => s + x[1], 0) * Math.random();
      for (const [k, p] of L) { t -= p; if (t <= 0) { c[z] = k; break; } }
    }
    G.flags.clima = c;
  },
  escuro(w) { // escuridao extra do mundo aberto (noite + clima)
    if (w.key !== 'mundo') return 0;
    const cl = this.climaAqui();
    return 0.5 * this.fatorNoite() + (cl === 'chuva' ? 0.12 : cl === 'cinzas' ? 0.16 : cl === 'nevoa' ? 0.06 : 0);
  },
  visao() { const c = this.climaAqui(); return c === 'nevoa' ? 0.6 : c === 'cinzas' ? 0.7 : c === 'chuva' ? 0.75 : 1; },
  update(w, dt) {
    if (w.key !== 'mundo' || G.cine || G.state !== 'play') return;
    const h0 = this.hora();
    let h = h0 + dt / 40; // 1 hora do jogo = 40 s (um dia em 16 min)
    if (h >= 24) h -= 24;
    G.flags.hora = h;
    if (!G.flags.clima || Math.floor(h0 / 4) !== Math.floor(h / 4)) {
      const antes = this.climaAqui(); this.sortearClima(); const depois = this.climaAqui();
      if (antes !== depois && this.CLIMA_TXT[depois]) UI.toast(this.CLIMA_TXT[depois][0] + (this.CLIMA_TXT[depois][1] ? '. ' + this.CLIMA_TXT[depois][1] : '.'), 3.5);
    }
    if ((h0 < 20 && h >= 20) || (h0 < 6 && h >= 6)) UI.toast(h >= 20 ? __L("Anoiteceu. Os moradores voltam para casa e criaturas raras rondam.") : __L("Amanheceu em Veyra."), 3.5);
    this.raras(w, dt); this.eventos(w, dt);
    this._sinal();
  },
  /* criaturas raras: de noite ou com tempo fechado, de vez em quando surge uma variante dourada */
  raras(w, dt) {
    this._rt = (this._rt || 0) + dt;
    if (this._rt < 45) return;
    this._rt = 0;
    const p = G.player;
    if (!p || p.dead || G.seguro(p.x, p.y)) return;
    if (!(this.noite() || this.climaAqui() !== 'limpo') || Math.random() > 0.35) return;
    if (w.ents.some((e) => e.raro && !e.dead)) return;
    const base = w.ents.filter((e) => e instanceof Enemy && !(e instanceof MiniBoss) && !e.dead && !e.big && dist(e.x, e.y, p.x, p.y) < 400);
    if (!base.length) return;
    const k = base[(Math.random() * base.length) | 0].k;
    for (let t = 0; t < 20; t++) {
      const a = Math.random() * 6.283, r = 170 + Math.random() * 60, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (w.hits(x, y, 8, SOLID_WALL | SOLID_LIQ) || G.seguro(x, y)) continue;
      const e = mkEnemy({ x: x / TILE, y: y / TILE, t: 'enemy', k }, k);
      if (!e) return;
      e.raro = true; e.hp = e.maxHp = Math.round(e.maxHp * 2.5);
      w.ents.push(e);
      UI.toast(__L("Uma criatura rara surgiu por perto — ela brilha em dourado."), 3);
      return;
    }
  },
  /* evento dinamico: caravana atacada numa estrada */
  eventos(w, dt) {
    const ev = this.ev;
    if (ev) {
      if (ev.inimigos.every((e) => e.dead)) {
        this.ev = null;
        G.ecos += 180; G.giveItem('elixir_origem', 1, true); if (Math.random() < 0.4) G.giveItem('ouro_bruto', 1, true);
        G.flags.caravanas = (G.flags.caravanas || 0) + 1;
        SIDE_NPCS.caravana = { idle: [__L("Você salvou a caravana! Pegue — é o mínimo. Que os Lumes iluminem sua estrada.")] };
        UI.banner(__L("CARAVANA SALVA"), __L("+180 ecos e um elixir"));
        setTimeout(() => { ev.npc.dead = true; }, 9000);
      }
      return;
    }
    const l = w.cl;
    if (!l || !/^estrada_/.test(l.id) || l === this._ultimaEstrada) return;
    this._ultimaEstrada = l;
    if (Math.random() > 0.35) return;
    const p = G.player, x = l.x * TILE, y = l.y * TILE;
    if (dist(p.x, p.y, x, y) < 90) return;
    SIDE_NPCS.caravana = { idle: [__L("Socorro! Eles levaram tudo o que não estava amarrado!")] };
    const npc = new NPC({ x: l.x, y: l.y, k: 'oco', id: 'caravana', name: __L("Caravaneiro"), face: 'down' }, w);
    w.ents.push(npc);
    const kinds = ['cria_do_vazio', 'sombra_errante'], inimigos = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283, e = mkEnemy({ x: l.x + Math.cos(a) * 2.6, y: l.y + Math.sin(a) * 2.2, t: 'enemy', k: kinds[i % 2] }, kinds[i % 2]);
      if (e && !w.hits(e.x, e.y, 8, SOLID_WALL | SOLID_LIQ)) { w.ents.push(e); inimigos.push(e); }
    }
    if (!inimigos.length) { npc.dead = true; return; }
    this.ev = { npc, inimigos };
    UI.toast(__L("Gritos na estrada: uma caravana está sendo atacada!"), 3.5);
  },
  /* sinaliza quando uma escolha fortalece um caminho (sem revelar o final) */
  _sinal() {
    const c = this.caminho(), visto = G.flags.caminho_visto;
    if (c && c !== visto) {
      G.flags.caminho_visto = c;
      const T = { herdeiro: __L("O Caminho do Herdeiro se fortalece: a marca no seu braço pulsa mais forte."), libertador: __L("O Caminho do Libertador se fortalece: os reinos lembram de si mesmos."), povos: __L("O Caminho dos Oito Povos se fortalece: as vilas falam o seu nome.") };
      if (visto !== undefined || G.flags.capitulo1) UI.toast(T[c], 4.5);
    }
  },
  /* ---------------------------------------------------------------- desenho do ceu (noite, entardecer, chuva, cinzas, neve) */
  ceu(w, cx, cy, dt) {
    if (w.key !== 'mundo') return;
    const h = this.hora(), cl = this.climaAqui();
    const tarde = h >= 16.5 && h < 19.5 ? 1 - Math.abs(h - 18) / 1.5 : (h >= 5 && h < 7.5 ? 1 - Math.abs(h - 6.2) / 1.3 : 0);
    if (tarde > 0) Atmos.tint('#ff8a4a', 0.12 * tarde);
    const n = this.fatorNoite(); if (n > 0) Atmos.tint('#1a2a6a', 0.16 * n);
    if (Settings.v.reduz) return;
    if (cl === 'chuva') {
      this._gotas = this._gotas || Array.from({ length: 90 }, () => ({ x: Math.random() * VW, y: Math.random() * VH, s: 0.7 + Math.random() * 0.6 }));
      ctx.save(); ctx.strokeStyle = 'rgba(190,210,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const g of this._gotas) {
        g.y += 260 * g.s * dt; g.x -= 60 * g.s * dt;
        if (g.y > VH) { g.y -= VH + 10; g.x = Math.random() * (VW + 60); }
        if (g.x < -10) g.x += VW + 20;
        ctx.moveTo(g.x, g.y); ctx.lineTo(g.x - 3 * g.s, g.y + 9 * g.s);
      }
      ctx.stroke(); ctx.restore();
    } else if (cl === 'cinzas') Ambiente.draw({ __proto__: w, def: { interior: false }, Z: () => ({ key: 'fornalha' }), time: w.time }, cx, cy, dt);
    else if (cl === 'neve' && w.cz && w.cz.key !== 'cordilheira') Ambiente.draw({ __proto__: w, def: {}, Z: () => ({ key: 'cordilheira' }), time: w.time }, cx, cy, dt);
  },
};

/* ------------------------------------------------------------------ ganchos nos sistemas existentes */
// moradores: de noite os que passeiam voltam para casa (somem) e reaparecem de manha
const _npcUpd2 = NPC.prototype.update;
NPC.prototype.update = function (dt) {
  if (this.d.vaga && G.world && G.world.key === 'mundo') this.hidden = Mundo.noite();
  if (this.hidden) return;
  return _npcUpd2.call(this, dt);
};
const _npcCan = NPC.prototype.canInteract;
NPC.prototype.canInteract = function () { return !this.hidden && (_npcCan ? _npcCan.call(this) : true); };
// visao dos inimigos com chuva/nevoa/cinzas; criaturas raras brilham
const _seeM = Enemy.prototype.see;
Enemy.prototype.see = function (p) {
  const m = Mundo.visao();
  if (m < 1 && !(this instanceof MiniBoss) && dist(this.x, this.y, p.x, p.y) > (this.def.sight || 120) * m) return false;
  return _seeM.call(this, p);
};
const _enDraw = Enemy.prototype.draw;
Enemy.prototype.draw = function (cx, cy) {
  if (this.raro && !this.dead) {
    const g = Ambiente.brilho('#ffd65a', 9); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(G.world.time * 5);
    ctx.drawImage(g, Math.round(this.x - cx - g.width / 2), Math.round(this.y - cy - 14 - g.height / 2)); ctx.restore();
  }
  return _enDraw.call(this, cx, cy);
};
// finalizacao: golpe pesado num inimigo comum quase derrotado ou atordoado encerra a luta com estilo
const _takeHit = Enemy.prototype.takeHit;
Enemy.prototype.takeHit = function (dmg, nx, ny, o) {
  if (o && o.heavy && !this.dead && !(this instanceof MiniBoss) && !this.big && this.hp - dmg > 0 && (this.hp <= this.maxHp * 0.2 || this.state === 'stagger')) {
    dmg = this.hp + 1; this.finalizado = true;
    G.world.text(this.x, this.y - 40, __L("FINALIZAÇÃO"), '#ffd65a', { life: 1.1, vy: -14 }); G.world.addFx('explosao_arcana', this.x, this.y - 12);
    G.slowmo = Math.max(G.slowmo || 0, Settings.v.reduz ? 0.15 : 0.35); G.world.shake(4);
  }
  const r = _takeHit.call(this, dmg, nx, ny, o);
  if (this.dead && !this._premiado && (this.finalizado || this.raro)) {
    this._premiado = true;
    const v = Math.round((this.def.ecos || 10) * (this.raro ? 4 : 0.5));
    G.spawnEcos(this.x, this.y, v);
    if (this.raro) { G.giveItem('elixir_origem', 1, true); if (Math.random() < 0.25) G.giveItem('ouro_bruto', 1, true); G.flags.raras = (G.flags.raras || 0) + 1; }
  }
  return r;
};
// caminho do Herdeiro: o poder absorvido aumenta o dano (+4% por escolha)
const _stats = G.stats.bind(G);
G.stats = function () { const s = _stats(); const a = Mundo.afinidade(); s.dmgMult += 0.04 * a.herdeiro; return s; };
// reputacao: lojas das vilas ficam mais baratas conforme a vila cresce (6% por nivel, mais 10% no Caminho dos Povos)
Mundo.preco = function (shopId, preco) {
  if (!/^p_/.test(shopId)) return preco;
  const n = Mundo.nivelVila(shopId.slice(2)), povos = Mundo.caminho() === 'povos' ? 0.1 : 0;
  return Math.max(1, Math.round(preco * (1 - 0.06 * n - povos)));
};
// marcos: missoes concluidas e fim de capitulo atualizam as vilas
const _sComplete2 = Side.complete.bind(Side);
Side.complete = function (id) { _sComplete2(id); Mundo.marco(); };
const _sbd = Story.bossDefeated ? Story.bossDefeated.bind(Story) : null;
if (_sbd) Story.bossDefeated = async function (b) { const r = await _sbd(b); Mundo.marco(); return r; };
// ao entrar numa vila, mostra em que estado ela esta
const _ole = G.onLocalEnter.bind(G);
G.onLocalEnter = function (l, prev) {
  const r = _ole(l, prev);
  if (l && /^vila_/.test(l.id) && typeof POVOS !== 'undefined') UI.toast(l.nome + ': ' + Mundo.ESTADOS[Mundo.nivelVila(l.id.slice(5))] + '.', 3);
  return r;
};
// moradores que chegam quando a vila cresce
if (typeof POVOS !== 'undefined') for (const v of Object.keys(POVOS)) {
  SIDE_NPCS[v + '_morador3'] = { idle: [__L("Cheguei quando a vila começou a se reerguer. Dizem que foi graças a você."), __L("Aqui tem trabalho, comida e gente boa. Não preciso de mais nada.")] };
  SIDE_NPCS[v + '_morador4'] = { idle: [__L("Nunca vi a vila tão viva. Hoje à noite tem festa perto do Lume!"), __L("Até os viajantes de outros reinos vêm comerciar aqui agora.")] };
}

/* =====================================================================
   Video de introducao (intro.mp4, ao lado do index.html) com legendas.
   Na primeira vez que o jogo abre aparece o portao "toque para comecar"
   (o navegador so deixa tocar som depois de um toque) e o video roda
   antes do titulo. Depois fica disponivel no botao "Introducao".
   Se o arquivo nao existir ou nao tocar, o jogo segue direto ao titulo.
   ===================================================================== */
const Intro = {
  SRC: 'intro.mp4',
  SUBS: [
    [0.5, 3.5, __L("Antes de tudo, havia a Origem.")],
    [4.0, 7.8, __L("Dela nasceram cinco reinos: Veyra, Kael, Nyth, Ilyra e Erynd.")],
    [8.3, 11.3, __L("Agora o Eclipse devora as memórias. E alguém desperta.")],
  ],
  on: false, playing: false, ok: null, done: null, raf: 0, cur: '',
  els() {
    if (this.el) return this.el;
    this.el = $('#intro'); this.vid = $('#introvid'); this.sub = $('#introsub'); this.go = $('#introgo'); this.skipB = $('#introskip');
    this.go.textContent = __L("▶  Toque para começar");
    $('#introhint').textContent = __L("A abertura tem som. Você pode pular quando quiser.");
    this.skipB.textContent = __L("Pular ▸▸");
    const logo = IMG['ui/logo_jynwarth'];
    if (logo) $('#introlg').append(h('img', { src: logo.src, alt: __L("JYNWARTH") }));
    this.go.addEventListener('click', () => this.play());
    this.skipB.addEventListener('click', (e) => { e.stopPropagation(); this.finish(); });
    this.vid.addEventListener('ended', () => this.finish());
    this.vid.addEventListener('error', () => {
      const era = this.ok; this.ok = false;
      if (this.on) this.finish(true);
      else if (era !== false && G.state === 'title' && !UI.stack.length) Title.show();
    });
    this.vid.addEventListener('loadedmetadata', () => { this.ok = true; if (this.on && !this.playing) this.el.className = 'on'; });
    window.addEventListener('keydown', (e) => {
      if (!this.on) return;
      if (!this.playing) { if (['Enter', 'Space', 'KeyJ', 'KeyZ', 'KeyE'].includes(e.code)) this.play(); else if (e.code === 'Escape') this.finish(); }
      else if (e.code === 'Escape' || e.code === 'Enter') this.finish();
      e.stopPropagation();
    }, true);
    return this.el;
  },
  load() {
    const v = this.vid;
    if (!v.getAttribute('src')) { v.src = this.SRC; try { v.load(); } catch (e) { this.ok = false; } }
  },
  /* primeira abertura: so mostra o portao se o video existir */
  auto() { return !Settings.v.introVisto; },
  gate(done) {
    this.els(); this.done = done; this.on = true; this.playing = false;
    this.el.className = this.ok ? 'on' : 'on wait';
    this.load();
    if (this.ok === false) { this.finish(true); return; }
    clearTimeout(this.guard);
    this.guard = setTimeout(() => { if (this.on && !this.playing && !this.ok) this.finish(true); }, 3500);
  },
  /* toca o video (precisa vir de um toque/clique para ter som) */
  play(done) {
    this.els();
    if (done) this.done = done;
    if (this.playing) return;
    this.on = true; this.playing = true;
    const v = this.vid;
    this.load();
    try { v.currentTime = 0; } catch (e) { /* ainda sem dados */ }
    v.muted = Settings.v.music <= 0;
    v.volume = Math.min(1, 0.35 + Settings.v.music);
    this.el.className = 'on playing';
    if (Audio2.ctx && Audio2.mus) Audio2.mus.gain.value = 0;
    const p = v.play();
    if (p && p.catch) p.catch(() => { v.muted = true; const q = v.play(); if (q && q.catch) q.catch(() => this.finish(true)); });
    clearTimeout(this.guard);
    this.guard = setTimeout(() => { if (this.playing && v.currentTime < 0.05) this.finish(true); }, 6000);
    const tick = () => { if (!this.playing) return; this.legenda(v.currentTime); this.raf = requestAnimationFrame(tick); };
    tick();
  },
  legenda(t) {
    let s = '';
    if (Settings.v.legendas !== false) for (const q of this.SUBS) if (t >= q[0] && t <= q[1]) s = q[2];
    if (s === this.cur) return;
    this.cur = s;
    if (s) this.sub.textContent = s;
    this.sub.classList.toggle('on', !!s);
  },
  finish(falhou) {
    if (!this.on) return;
    this.on = false; this.playing = false;
    clearTimeout(this.guard); cancelAnimationFrame(this.raf);
    try { this.vid.pause(); } catch (e) { /* ignora */ }
    this.sub.classList.remove('on'); this.cur = '';
    if (!falhou && !Settings.v.introVisto) { Settings.v.introVisto = true; Settings.save(); }
    Audio2.applyVolume();
    this.el.classList.add('out');
    setTimeout(() => { if (!this.on) this.el.className = ''; }, 720);
    const d = this.done; this.done = null;
    if (d) d();
  },
};

/* =====================================================================
   Minimapa no canto da tela: terreno explorado ao redor do heroi, Lumes,
   pessoas, baus, inimigos proximos e seta do objetivo da missao seguida.
   Barato: um ImageData pequeno redesenhado 6x por segundo.
   ===================================================================== */
const Minimapa = {
  W: 64, H: 44, K: 3, t: 0, key: null, cores: null,
  init() {
    this.cv = h('canvas', { width: this.W * this.K, height: this.H * this.K });
    this.g = this.cv.getContext('2d');
    this.base = document.createElement('canvas'); this.base.width = this.W; this.base.height = this.H;
    this.bg = this.base.getContext('2d');
    this.img = this.bg.createImageData(this.W, this.H);
    this.nome = h('div', { class: 'mmn' });
    this.el = h('div', { id: 'minimap' }, this.cv, this.nome);
    this.el.addEventListener('click', () => { if (G.state === 'play' && !UI.anyOpen()) UI.openMap(); });
    $('#hud').append(this.el);
  },
  /* cor de cada tipo de tile, amostrada dos atlas do mapa atual (uma vez por mapa) */
  prepara(w) {
    this.key = w.key + ':' + w.W;
    this.cores = w.atlases.map((at) => {
      const ac = document.createElement('canvas'); ac.width = at.width; ac.height = at.height;
      const ag = ac.getContext('2d', { willReadFrequently: true }); ag.drawImage(at, 0, 0);
      const px = (c, r) => { const d = ag.getImageData(c * 16 + 8, r * 16 + 8, 1, 1).data; return [d[0], d[1], d[2]]; };
      return { '.': px(4, 0), ',': px(4, 2), '#': px(1, 5), '~': px(4, 9) };
    });
  },
  update(dt) {
    if (!Settings.v.minimapa || !G.world || !G.player || G.cine) { if (this.el) this.el.style.display = 'none'; document.body.classList.remove('mmon'); return; }
    if (!this.el) this.init();
    this.el.style.display = '';
    document.body.classList.add('mmon');
    if (Settings.touchVisible()) {
      const r = HUD.main ? HUD.main.getBoundingClientRect() : null;
      if (r && r.width) { this.el.style.left = Math.round(r.left + 4) + 'px'; this.el.style.top = Math.round(r.bottom + 8) + 'px'; }
    } else { this.el.style.left = ''; this.el.style.top = ''; }
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1 / 6;
    const w = G.world, p = G.player;
    if (this.key !== w.key + ':' + w.W) this.prepara(w);
    const W = this.W, H = this.H, K = this.K, d = this.img.data;
    const px = Math.floor(p.x / TILE), py = Math.floor(p.y / TILE);
    const x0 = px - (W >> 1), y0 = py - (H >> 1);
    for (let j = 0; j < H; j++) {
      const ty = y0 + j;
      for (let i = 0; i < W; i++) {
        const tx = x0 + i, o = (j * W + i) * 4;
        if (tx < 0 || ty < 0 || tx >= w.W || ty >= w.H || !w.explored[ty * w.W + tx]) { d[o] = 14; d[o + 1] = 10; d[o + 2] = 20; d[o + 3] = 190; continue; }
        const c = w.grid[ty][tx];
        let rgb;
        if (w.solid[ty * w.W + tx] === SOLID_WALL && c !== '#') rgb = [34, 28, 42];
        else rgb = (this.cores[w.zi(tx, ty)] || this.cores[0])[c] || this.cores[0]['.'];
        d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
      }
    }
    this.bg.putImageData(this.img, 0, 0);
    const g = this.g;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W * K, H * K);
    g.drawImage(this.base, 0, 0, W * K, H * K);
    g.fillStyle = 'rgba(10,6,16,.18)'; g.fillRect(0, 0, W * K, H * K);
    const pos = (e) => [(e.x / TILE - x0) * K, (e.y / TILE - y0) * K];
    const dentro = (x, y) => x >= 0 && y >= 0 && x < W * K && y < H * K;
    const ponto = (x, y, c, r) => { g.fillStyle = '#0e0a14'; g.fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const e of w.ents) {
      const [x, y] = pos(e);
      if (!dentro(x, y)) continue;
      const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE);
      if (!w.explored[ty * w.W + tx]) continue;
      if (e instanceof Shrine) ponto(x, y, '#ffe69a', 2);
      else if (e instanceof NPC) ponto(x, y, '#6fc0ff', 1.5);
      else if (e instanceof Chest && !e.open) ponto(x, y, '#c9962a', 1.5);
      else if (e instanceof Enemy && !e.dead && e.hurtable && !e.noAim && dist(e.x, e.y, p.x, p.y) < 260) ponto(x, y, e.big ? '#ff6a4a' : '#d8443a', e.big ? 2 : 1);
    }
    // objetivo da missao (seta na borda quando fora da janela)
    const qt = typeof questTarget === 'function' ? questTarget() : null;
    if (qt && qt[0] === w.key) {
      let x = (qt[1] - x0) * K, y = (qt[2] - y0) * K;
      if (dentro(x, y)) { ponto(x, y, '#f3d36b', 2.5); ponto(x, y, '#b45ce8', 1); }
      else {
        const cx = W * K / 2, cy = H * K / 2, a = Math.atan2(y - cy, x - cx);
        const s = Math.min((cx - 6) / Math.abs(Math.cos(a) || 1e-3), (cy - 6) / Math.abs(Math.sin(a) || 1e-3));
        x = cx + Math.cos(a) * s; y = cy + Math.sin(a) * s;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = '#0e0a14'; g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.closePath(); g.fill();
        g.fillStyle = '#f3d36b'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-3, -4); g.lineTo(-3, 4); g.closePath(); g.fill();
        g.restore();
      }
    }
    // heroi com direcao
    const hx = (p.x / TILE - x0) * K, hy = (p.y / TILE - y0) * K, a = p.aim !== undefined && p.state === 'attack' ? p.aim : DIR_ANG[p.dir];
    g.save(); g.translate(hx, hy); g.rotate(a);
    g.fillStyle = '#0e0a14'; g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -5); g.lineTo(-2, 0); g.lineTo(-5, 5); g.closePath(); g.fill();
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-3, -3); g.lineTo(-1, 0); g.lineTo(-3, 3); g.closePath(); g.fill();
    g.restore();
    const hh = Math.floor(Mundo.hora()), cl = Mundo.climaAqui();
    const nome = (w.cz ? w.cz.nome : w.def.name) + (w.key === 'mundo' ? ' · ' + (Mundo.noite() ? '☾' : '☀') + ' ' + hh + 'h' + ({ chuva: __L(" · chuva"), nevoa: __L(" · névoa"), cinzas: __L(" · cinzas"), neve: __L(" · neve") }[cl] || '') : '');
    if (this.nome.textContent !== nome) this.nome.textContent = nome;
  },
};

/* =====================================================================
   Inicializacao.
   ===================================================================== */
window.JYN = G;
async function boot() {
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 200));
  const bar = $('#loadbar');
  await loadAssets((p) => { bar.style.width = Math.round(p * 100) + '%'; });
  UI.init();
  layout();
  $('#cineskip').textContent = __L("Pular ▸▸"); $('#saveicon').textContent = __L("◆ salvando");
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading').remove(), 600);
  if (Intro.auto()) { G.state = 'intro'; Intro.gate(() => UI.showTitle()); } else UI.showTitle();
  requestAnimationFrame((t) => { _last = t; frame(t); });
  Save.init().then(() => { if (G.state === 'title' && !UI.stack.length) UI.showTitle(); });
  window.addEventListener('visibilitychange', () => { if (document.hidden) G.autosave(); });
  window.addEventListener('pagehide', () => G.autosave());
}
boot().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = __L("Falha ao iniciar: {0}", e.message); });


