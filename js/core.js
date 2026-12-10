/* Noyau : utilitaires, stockage, son, notifications, registre des outils */
'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}

const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const pad = n => String(n).padStart(2, '0');

/* Stockage local (préfixe pour ne pas se mélanger à d'autres sites) */
const Store = {
  get(key, def) {
    try { const v = localStorage.getItem('of_' + key); return v == null ? def : JSON.parse(v); }
    catch { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('of_' + key, JSON.stringify(val)); } catch { /* quota ou mode privé */ }
  }
};

/* Stockage propre à une instance d'outil (la 2e copie d'un outil a ses propres réglages) */
function scopedStore(n) {
  const sfx = n > 1 ? '~' + n : '';
  return { get: (k, d) => Store.get(k + sfx, d), set: (k, v) => Store.set(k + sfx, v), key: k => k + sfx };
}

/* Aléatoire de qualité cryptographique quand disponible */
function randInt(n) {
  if (n <= 1) return 0;
  const c = self.crypto && crypto.getRandomValues;
  if (!c) return Math.floor(Math.random() * n);
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do { crypto.getRandomValues(buf); } while (buf[0] >= max);
  return buf[0] % n;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* Formats de temps */
function fmtTime(ms, centis) {
  ms = Math.max(0, ms);
  const totalS = Math.floor(ms / 1000);
  const hh = Math.floor(totalS / 3600), mm = Math.floor((totalS % 3600) / 60), ss = totalS % 60;
  let s = (hh ? hh + ':' + pad(mm) : pad(mm)) + ':' + pad(ss);
  if (centis) s += '.' + pad(Math.floor((ms % 1000) / 10));
  return s;
}

/* Son */
const Sound = {
  ctx: null,
  enabled: Store.get('sound', true),
  unlock() {
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { /* pas d'audio */ }
  },
  tone(freq, start, dur, vol = 0.25, type = 'sine') {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + start;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },
  alarm() {
    if (!this.enabled) return; this.unlock();
    for (let i = 0; i < 3; i++) { this.tone(880, i * 0.45, 0.3, 0.3, 'square'); this.tone(1175, i * 0.45 + 0.15, 0.25, 0.3, 'square'); }
  },
  tick() { if (!this.enabled) return; this.unlock(); this.tone(1000, 0, 0.05, 0.12); },
  ding() { if (!this.enabled) return; this.unlock(); this.tone(660, 0, 0.25, 0.25); this.tone(990, 0.12, 0.35, 0.25); },
  toggle() { this.enabled = !this.enabled; Store.set('sound', this.enabled); }
};
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => Sound.unlock(), { once: true, passive: true }));

/* Notifications visuelles */
function toast(msg, opts = {}) {
  const box = $('#toasts');
  const t = h('div', { class: 'toast' + (opts.alarm ? ' alarm' : '') }, h('span', null, msg));
  const close = () => t.remove();
  t.append(h('button', { onclick: close }, 'OK'));
  box.append(t);
  if (!opts.sticky) setTimeout(close, opts.ms || 3500);
  return t;
}

/* Registre des outils */
const Tools = [];
function registerTool(t) { Tools.push(t); }

/* Utilitaire : liste de participants partagée entre Tirage, Équipes et Roue */
const Roster = {
  get() { return Store.get('roster', ''); },
  set(text) { Store.set('roster', text); },
  names(text) {
    return (text ?? this.get()).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }
};

/* Contexte d'un outil : chaque fenêtre garde ses boucles et nettoyages, libérés à la fermeture */
let CTX = null;
function withContext(ctx, fn) { const prev = CTX; CTX = ctx; try { return fn(); } finally { CTX = prev; } }
function newContext() { return { loops: [], cleanups: [] }; }
function disposeContext(ctx) {
  ctx.loops.forEach(f => Loop.remove(f));
  ctx.cleanups.forEach(f => { try { f(); } catch { } });
  ctx.loops = []; ctx.cleanups = [];
}

/* Boucle d'animation commune : image par image si l'onglet est visible, toutes les 250 ms sinon */
const Loop = {
  all: new Set(), raf: 0,
  add(fn) { this.all.add(fn); if (CTX) CTX.loops.push(fn); },
  remove(fn) { this.all.delete(fn); },
  tick() { const now = Date.now(); this.all.forEach(fn => { try { fn(now); } catch (e) { console.error(e); } }); },
  start() {
    if (this.raf) return;
    const frame = () => { this.tick(); this.raf = requestAnimationFrame(frame); };
    frame();
    setInterval(() => { if (document.hidden) this.tick(); }, 250);
  }
};

/* Nettoyages à exécuter à la fermeture de la fenêtre de l'outil (à appeler pendant render) */
const Cleanup = { add(fn) { if (CTX) CTX.cleanups.push(fn); } };

/* Raccourcis clavier propres à une fenêtre (ignorés dans les champs et boutons) */
function onKey(root, fn) {
  root.addEventListener('keydown', e => {
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
    fn(e);
  });
}
