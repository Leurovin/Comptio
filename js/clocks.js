/* Minuteur, chronomètre, multi-timer, multi-chrono */
'use strict';

class Clock {
  constructor(o = {}) {
    this.id = o.id || uid();
    this.label = o.label || '';
    this.kind = o.kind || 'up';          // 'up' = chronomètre, 'down' = minuteur
    this.duration = o.duration || 0;     // ms (minuteur)
    this.elapsed = o.elapsed || 0;       // ms cumulées hors période en cours
    this.startAt = o.startAt ?? null;    // timestamp de la période en cours
    this.done = !!o.done;
    this.laps = o.laps || [];
  }
  get running() { return this.startAt !== null; }
  spent(now = Date.now()) { return this.elapsed + (this.running ? now - this.startAt : 0); }
  value(now = Date.now()) {
    return this.kind === 'down' ? Math.max(0, this.duration - this.spent(now)) : this.spent(now);
  }
  start() {
    if (this.running) return;
    if (this.kind === 'down' && (this.done || this.value() <= 0)) { this.elapsed = 0; this.done = false; }
    if (this.kind === 'down' && this.duration <= 0) return;
    this.startAt = Date.now();
  }
  pause() { if (!this.running) return; this.elapsed += Date.now() - this.startAt; this.startAt = null; }
  toggle() { this.running ? this.pause() : this.start(); }
  reset() { this.startAt = null; this.elapsed = 0; this.done = false; this.laps = []; }
  setDuration(ms) { this.duration = Math.max(0, ms); this.startAt = null; this.elapsed = 0; this.done = false; }
}

class ClockSet {
  constructor(key, kind, defaults) {
    this.key = key; this.kind = kind;
    const saved = Store.get(key, null);
    const list = Array.isArray(saved) && saved.length ? saved : defaults();
    this.clocks = list.map(o => new Clock(o));
    ClockSet.all.push(this);
  }
  save() { if (window.__noSave) return; Store.set(this.key, this.clocks); }
  add(o) { const c = new Clock({ kind: this.kind, ...o }); this.clocks.push(c); this.save(); return c; }
  remove(c) { this.clocks = this.clocks.filter(x => x !== c); this.save(); }
}
ClockSet.all = [];

/* Une collection d'horloges par instance de fenêtre ; elle continue de tourner même si la fenêtre est fermée */
ClockSet.byKey = {};
const CLOCK_DEFAULTS = {
  minuteur: ['down', () => [{ kind: 'down', duration: 5 * 60000, label: 'Minuteur' }]],
  chrono: ['up', () => [{ kind: 'up', label: 'Chronomètre' }]],
  multitimer: ['down', () => [
    { kind: 'down', duration: 5 * 60000, label: 'Équipe 1' },
    { kind: 'down', duration: 5 * 60000, label: 'Équipe 2' },
    { kind: 'down', duration: 5 * 60000, label: 'Équipe 3' }]],
  multichrono: ['up', () => [
    { kind: 'up', label: 'Intervenant 1' }, { kind: 'up', label: 'Intervenant 2' }, { kind: 'up', label: 'Intervenant 3' }]]
};
function clockSet(base, inst) {
  const key = inst.store.key(base);
  if (!ClockSet.byKey[key]) { const [kind, defs] = CLOCK_DEFAULTS[base]; ClockSet.byKey[key] = new ClockSet(key, kind, defs); }
  return ClockSet.byKey[key];
}

/* Au démarrage, on recharge toutes les horloges enregistrées (même celles dont la fenêtre est fermée) :
   elles continuent de compter, et l'alarme sonne à l'heure prévue. */
(function restoreClocks() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^of_(minuteur|chrono|multitimer|multichrono)(~\d+)?$/.exec(localStorage.key(i) || '');
      if (!m) continue;
      const key = m[1] + (m[2] || '');
      if (ClockSet.byKey[key] || !Array.isArray(Store.get(key, null))) continue;
      const [kind, defs] = CLOCK_DEFAULTS[m[1]];
      ClockSet.byKey[key] = new ClockSet(key, kind, defs);
    }
  } catch { /* stockage indisponible */ }
})();

/* Surveillance globale : l'alarme sonne même si on est sur un autre outil ou si l'onglet est en arrière-plan */
function watchClocks() {
  const now = Date.now();
  ClockSet.all.forEach(set => {
    if (set.kind !== 'down') return;
    let changed = false;
    set.clocks.forEach(c => {
      if (c.running && !c.done && c.value(now) <= 0) {
        const endedAt = c.startAt + (c.duration - c.elapsed), late = now - endedAt;
        c.elapsed = c.duration; c.startAt = null; c.done = true; changed = true;
        const name = c.label ? ' : ' + c.label : '';
        if (late > 4000) {        // terminé pendant que l'application était fermée
          Sound.ding();
          const min = Math.floor(late / 60000);
          toast('⏰ Temps écoulé' + name + ' (il y a ' + (min >= 1 ? min + ' min' : Math.round(late / 1000) + ' s') + ')', { alarm: true, sticky: true });
        } else {
          Sound.alarm();
          toast('⏰ Temps écoulé' + name, { alarm: true, sticky: true });
          if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate([300, 150, 300]); } catch { }
        }
      }
    });
    if (changed) set.save();
  });
}
setInterval(watchClocks, 200);
watchClocks();
/* Sauvegarde : toutes les 2 s tant qu'une horloge tourne, et à chaque fermeture ou mise en arrière-plan */
const saveClocks = () => ClockSet.all.forEach(s => s.save());
setInterval(() => ClockSet.all.forEach(s => { if (s.clocks.some(c => c.running)) s.save(); }), 2000);
window.addEventListener('pagehide', saveClocks);
window.addEventListener('beforeunload', saveClocks);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveClocks(); });

/* ---------- Aides d'affichage ---------- */
function clockState(c, now) {
  if (c.kind !== 'down') return '';
  if (c.done) return 'state-done';
  const v = c.value(now);
  if (c.running && c.duration > 0 && v <= Math.min(10000, c.duration * 0.2)) return 'state-warn';
  return '';
}
function clockText(c, now, centis) {
  const v = c.value(now);
  if (c.kind === 'down') return fmtTime(Math.ceil(v / 1000) * 1000);
  return fmtTime(v, centis);
}
function splitMS(ms) { const s = Math.round(ms / 1000); return [Math.floor(s / 60), s % 60]; }

function durationInputs(clock, set, onChange) {
  const [m, s] = splitMS(clock.duration);
  const mi = h('input', { type: 'number', min: 0, max: 999, value: m, 'aria-label': 'minutes' });
  const si = h('input', { type: 'number', min: 0, max: 59, value: s, 'aria-label': 'secondes' });
  const apply = () => {
    const mm = clamp(parseInt(mi.value) || 0, 0, 999), ss = clamp(parseInt(si.value) || 0, 0, 59);
    clock.setDuration((mm * 60 + ss) * 1000); set.save(); onChange && onChange();
  };
  mi.addEventListener('change', apply); si.addEventListener('change', apply);
  const wrap = h('div', { class: 'row' }, mi, h('span', null, 'min'), si, h('span', null, 's'));
  wrap.refresh = () => { const [a, b] = splitMS(clock.duration); mi.value = a; si.value = b; };
  return wrap;
}

/* ---------- Cadran (disque de couleur qui se réduit) ---------- */
const DIAL_COLORS = { rouge: '#d63a3a', bleu: '#1f6fd1', vert: '#1f9d55', orange: '#e8890c', violet: '#7e22ce' };
const DIAL_DEFAULT = { mode: 'num', scale: 'dur', color: 'rouge' };

function dialFace() {
  const R = 78, C = 100;
  const pt = (deg, r) => [C + r * Math.sin(deg * Math.PI / 180), C - r * Math.cos(deg * Math.PI / 180)];
  const ticks = svg('g');
  const full = svg('circle', { cx: C, cy: C, r: R, fill: DIAL_COLORS.rouge });
  const wedge = svg('path', { fill: DIAL_COLORS.rouge });
  const el = svg('svg', { viewBox: '-8 -8 216 216', class: 'dialsvg', role: 'img', 'aria-label': 'Cadran du minuteur' },
    svg('circle', { cx: C, cy: C, r: R, fill: '#fff' }), full, wedge,
    svg('circle', { cx: C, cy: C, r: R + 2, fill: 'none', stroke: '#1b2433', 'stroke-width': 2.5 }),
    ticks, svg('circle', { cx: C, cy: C, r: 4, fill: '#1b2433' }));
  let built = null;
  function build(scale) {
    ticks.innerHTML = '';
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0, [x1, y1] = pt(i * 6, R + 4), [x2, y2] = pt(i * 6, R + (major ? 10 : 7));
      ticks.append(svg('line', { x1, y1, x2, y2, stroke: '#1b2433', 'stroke-width': major ? 2.2 : 1 }));
      if (scale === '60' && major) {
        const [x, y] = pt(i * 6, R + 19);
        ticks.append(svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 11, 'font-weight': 700, fill: '#1b2433' }, String(60 - i)));
      }
    }
  }
  function update(c, now, o) {
    if (built !== o.scale) { build(o.scale); built = o.scale; }
    const scaleMs = o.scale === '60' ? Math.max(3600000, c.duration) : (c.duration || 1);
    const f = clamp(c.value(now) / scaleMs, 0, 1), col = DIAL_COLORS[o.color] || DIAL_COLORS.rouge;
    full.setAttribute('fill', col); wedge.setAttribute('fill', col);
    full.style.display = f >= 0.9999 ? '' : 'none';
    if (f >= 0.9999 || f <= 0.0001) { wedge.style.display = 'none'; return; }
    const a0 = 360 * (1 - f), [x0, y0] = pt(a0, R), [x1, y1] = pt(359.99, R);
    wedge.style.display = '';
    wedge.setAttribute('d', 'M' + C + ' ' + C + ' L' + x0.toFixed(2) + ' ' + y0.toFixed(2) + ' A' + R + ' ' + R + ' 0 ' + ((360 - a0) > 180 ? 1 : 0) + ' 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' Z');
  }
  return { el: h('div', { class: 'dial' }, el), update };
}

/* Choix de l'affichage : numérique, cadran, ou les deux */
function dialOptions(inst, onChange) {
  const o = Object.assign({}, DIAL_DEFAULT, inst.store.get('dial', {}));
  const save = () => { inst.store.set('dial', o); onChange && onChange(); paint(); };
  const grp = (key, items) => h('div', { class: 'chips', role: 'group' }, items.map(([v, t]) =>
    h('button', { class: 'chip', type: 'button', 'data-k': key, 'data-v': v, onclick: () => { o[key] = v; save(); } }, t)));
  const swatches = h('div', { class: 'chips', role: 'group' }, Object.entries(DIAL_COLORS).map(([k, col]) =>
    h('button', { class: 'chip swatch', type: 'button', 'data-k': 'color', 'data-v': k, title: k, 'aria-label': k, style: '--c:' + col, onclick: () => { o.color = k; save(); } })));
  const el = h('div', { class: 'col' },
    h('div', { class: 'row' }, h('strong', null, 'Affichage'), grp('mode', [['num', 'Numérique'], ['dial', 'Horloge'], ['both', 'Les deux']])),
    h('div', { class: 'row dialopts' }, h('span', { class: 'hint' }, 'Cadran'), grp('scale', [['dur', 'Durée du minuteur'], ['60', '60 minutes']]), h('span', { class: 'hint' }, 'Couleur'), swatches));
  function paint() {
    $$('.chip[data-k]', el).forEach(c => c.classList.toggle('on', o[c.dataset.k] === c.dataset.v));
    $$('.dialopts', el).forEach(r => { r.style.display = o.mode === 'num' ? 'none' : ''; });
  }
  paint();
  return { el, o };
}

/* ---------- Minuteur ---------- */
registerTool({
  id: 'minuteur', name: 'Minuteur', icon: '⏳', group: 'Temps', desc: 'Compte à rebours, numérique ou à cadran',
  render(root, inst) {
    const set = clockSet('minuteur', inst), c = set.clocks[0];
    const digits = h('div', { class: 'digits xl' }, '00:00');
    const dial = dialFace();
    const bar = h('i'); const prog = h('div', { class: 'progress' }, bar);
    const gap = h('div', { style: 'height:12px' });
    const box = h('div', { class: 'card' }, dial.el, digits, gap, prog);
    const startBtn = h('button', { class: 'btn primary big', onclick: () => { c.toggle(); set.save(); paintBtns(); } }, 'Démarrer');
    const resetBtn = h('button', { class: 'btn big', onclick: () => { c.elapsed = 0; c.startAt = null; c.done = false; set.save(); paintBtns(); } }, 'Remise à zéro');
    const inputs = durationInputs(c, set, () => paintBtns());
    const adj = d => { c.duration = Math.max(0, c.duration + d); c.done = c.done && c.value() <= 0; set.save(); inputs.refresh(); };
    /* 4 boutons de durée personnalisables */
    let presets = inst.store.get('presets', [5, 10, 15, 30]);
    if (!Array.isArray(presets) || presets.length !== 4) presets = [5, 10, 15, 30];
    const chips = h('div', { class: 'chips' });
    let editing = false;
    const fmtMin = m => (m < 1 ? Math.round(m * 60) + ' s' : (Number.isInteger(m) ? m : String(m).replace('.', ',')) + ' min');
    function paintChips() {
      chips.innerHTML = '';
      if (!editing) {
        presets.forEach(m => chips.append(h('button', { class: 'chip', onclick: () => { c.setDuration(Math.round(m * 60000)); set.save(); inputs.refresh(); paintBtns(); } }, fmtMin(m))));
        chips.append(h('button', { class: 'chip', title: 'Modifier les 4 boutons de durée', 'aria-label': 'Modifier les 4 boutons de durée', onclick: () => { editing = true; paintChips(); } }, '✏️'));
      } else {
        const ins = presets.map(m => h('input', { type: 'number', min: '0.5', step: '0.5', value: String(m), style: 'width:70px', 'aria-label': 'Durée en minutes' }));
        chips.append(...ins, h('span', { class: 'hint' }, 'min'),
          h('button', { class: 'chip', onclick: () => {
            const v = ins.map((i, k) => { const n = parseFloat(String(i.value).replace(',', '.')); return n > 0 ? Math.min(n, 999) : presets[k]; });
            presets = v; inst.store.set('presets', presets); editing = false; paintChips();
          } }, '✓ Enregistrer'));
      }
    }
    paintChips();
    const opts = dialOptions(inst, applyMode);
    function applyMode() {
      const m = opts.o.mode;
      dial.el.style.display = m === 'num' ? 'none' : '';
      digits.className = 'digits ' + (m === 'num' ? 'xl' : 'lg');
      prog.style.display = gap.style.display = m === 'num' ? '' : 'none';
    }
    function paintBtns() {
      startBtn.textContent = c.running ? 'Pause' : (c.elapsed > 0 && !c.done ? 'Reprendre' : 'Démarrer');
      startBtn.disabled = c.duration <= 0;
    }
    root.append(box,
      h('div', { class: 'row center', style: 'margin:14px 0' }, startBtn, resetBtn),
      h('div', { class: 'card col' },
        h('div', { class: 'row' }, h('strong', null, 'Durée'), inputs, h('span', { class: 'spacer' }),
          h('button', { class: 'btn small', onclick: () => adj(-60000) }, '− 1 min'),
          h('button', { class: 'btn small', onclick: () => adj(60000) }, '+ 1 min'),
          h('button', { class: 'btn small', onclick: () => adj(-10000) }, '− 10 s'),
          h('button', { class: 'btn small', onclick: () => adj(10000) }, '+ 10 s')),
        chips, opts.el,
        h('div', { class: 'hint' }, 'Astuce : la barre d\'espace démarre ou met en pause. L\'alarme sonne même si tu changes d\'outil.')));
    paintBtns(); applyMode();
    onKey(root, e => { if (e.code === 'Space') { e.preventDefault(); c.toggle(); set.save(); paintBtns(); } });
    Loop.add(now => {
      digits.textContent = clockText(c, now);
      if (opts.o.mode !== 'num') dial.update(c, now, opts.o);
      bar.style.width = c.duration ? (c.value(now) / c.duration * 100) + '%' : '0%';
      box.className = 'card ' + clockState(c, now);
      const want = c.running ? 'Pause' : (c.elapsed > 0 && !c.done ? 'Reprendre' : 'Démarrer');
      if (startBtn.textContent !== want) paintBtns();
    });
  }
});

/* ---------- Chronomètre ---------- */
registerTool({
  id: 'chrono', name: 'Chronomètre', icon: '⏱️', group: 'Temps', desc: 'Avec tours intermédiaires',
  render(root, inst) {
    const set = clockSet('chrono', inst), c = set.clocks[0];
    const digits = h('div', { class: 'digits xl wide' }, '00:00.00');
    const startBtn = h('button', { class: 'btn primary big', onclick: () => { c.toggle(); set.save(); paint(); } }, 'Démarrer');
    const lapBtn = h('button', { class: 'btn big', onclick: () => {
      if (!c.running) return; const t = c.value(), prev = c.laps.length ? c.laps[c.laps.length - 1].total : 0;
      c.laps.push({ total: t, lap: t - prev }); set.save(); paintLaps();
    } }, 'Tour');
    const resetBtn = h('button', { class: 'btn big', onclick: () => { c.reset(); set.save(); paint(); paintLaps(); } }, 'Remise à zéro');
    const lapsBox = h('div', { class: 'card', style: 'margin-top:16px' });
    function paint() {
      startBtn.textContent = c.running ? 'Pause' : (c.elapsed > 0 ? 'Reprendre' : 'Démarrer');
      lapBtn.disabled = !c.running;
    }
    function paintLaps() {
      lapsBox.innerHTML = '';
      if (!c.laps.length) { lapsBox.append(h('span', { class: 'hint' }, 'Les tours apparaîtront ici.')); return; }
      const best = Math.min(...c.laps.map(l => l.lap)), worst = Math.max(...c.laps.map(l => l.lap));
      const tbl = h('table', { style: 'width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums' },
        h('tr', null, ['Tour', 'Durée', 'Cumul'].map(t => h('th', { style: 'text-align:left;padding:4px 8px;color:var(--muted)' }, t))));
      c.laps.slice().reverse().forEach((l, i) => {
        const n = c.laps.length - i;
        const col = c.laps.length > 2 ? (l.lap === best ? 'var(--ok)' : l.lap === worst ? 'var(--bad)' : '') : '';
        tbl.append(h('tr', { style: col ? 'color:' + col : '' }, [n, fmtTime(l.lap, true), fmtTime(l.total, true)].map(t => h('td', { style: 'padding:4px 8px' }, t))));
      });
      lapsBox.append(tbl);
    }
    root.append(h('div', { class: 'card' }, digits),
      h('div', { class: 'row center', style: 'margin:16px 0' }, startBtn, lapBtn, resetBtn), lapsBox);
    paint(); paintLaps();
    onKey(root, e => { if (e.code === 'Space') { e.preventDefault(); c.toggle(); set.save(); paint(); } });
    Loop.add(now => { digits.textContent = fmtTime(c.value(now), true); if ((startBtn.textContent === 'Pause') !== c.running) paint(); });
  }
});

/* ---------- Cartes pour multi-timer / multi-chrono ---------- */
function multiView(root, set, opts, inst) {
  const down = set.kind === 'down';
  const list = h('div', { class: 'cards' });
  const cards = new Map();
  let exclusive = !!inst.store.get(set.key + '_excl', false);
  const opts2 = down ? dialOptions(inst, () => cards.forEach(applyCard)) : null;
  function applyCard(x) {
    if (!x.dial) return;
    const m = opts2.o.mode;
    x.dial.el.style.display = m === 'num' ? 'none' : '';
    x.digits.style.display = m === 'dial' ? 'none' : '';
    x.prog.style.display = m === 'num' ? '' : 'none';
  }

  function build(c) {
    const digits = h('div', { class: 'digits' }, '00:00');
    const bar = h('i'); const prog = down ? h('div', { class: 'progress' }, bar) : null;
    const startBtn = h('button', { class: 'btn primary', onclick: () => {
      if (!c.running && exclusive) set.clocks.forEach(o => o !== c && o.pause());
      c.toggle(); set.save();
    } }, 'Démarrer');
    const title = h('input', { type: 'text', class: 'title-in', value: c.label, placeholder: 'Nom', 'aria-label': 'Nom',
      onchange: e => { c.label = e.target.value; set.save(); } });
    const durIn = down ? durationInputs(c, set) : null;
    const dial = down ? dialFace() : null;
    const card = h('div', { class: 'card mini' },
      h('div', { class: 'row' }, title, h('span', { class: 'spacer' }),
        h('button', { class: 'btn small danger', title: 'Supprimer', 'aria-label': 'Supprimer', onclick: () => { set.remove(c); cards.delete(c.id); card.remove(); } }, '✕')),
      dial && dial.el, digits, prog,
      h('div', { class: 'row', style: 'margin-top:10px' }, startBtn,
        h('button', { class: 'btn', onclick: () => { c.kind === 'down' ? (c.elapsed = 0, c.startAt = null, c.done = false) : c.reset(); set.save(); } }, 'Zéro'),
        durIn));
    const x = { c, card, digits, bar, startBtn, dial, prog };
    cards.set(c.id, x);
    if (down) applyCard(x);
    return card;
  }
  set.clocks.forEach(c => list.append(build(c)));

  const excl = h('input', { type: 'checkbox', checked: exclusive, onchange: e => { exclusive = e.target.checked; inst.store.set(set.key + '_excl', exclusive); } });
  const total = h('strong', { class: 'digits md', style: 'text-align:right' });
  const bar = h('div', { class: 'row', style: 'margin-bottom:14px' },
    h('button', { class: 'btn primary', onclick: () => { set.clocks.forEach(c => c.start()); set.save(); } }, 'Tout démarrer'),
    h('button', { class: 'btn', onclick: () => { set.clocks.forEach(c => c.pause()); set.save(); } }, 'Tout en pause'),
    h('button', { class: 'btn', onclick: () => { set.clocks.forEach(c => down ? (c.elapsed = 0, c.startAt = null, c.done = false) : c.reset()); set.save(); } }, 'Tout remettre à zéro'),
    h('button', { class: 'btn', onclick: () => {
      const c = set.add(down ? { duration: (set.clocks.at(-1)?.duration) || 300000, label: opts.prefix + ' ' + (set.clocks.length + 1) } : { label: opts.prefix + ' ' + (set.clocks.length + 1) });
      list.append(build(c));
    } }, '+ Ajouter'),
    h('span', { class: 'spacer' }),
    !down && h('label', { class: 'check' }, excl, 'Un seul à la fois'),
    !down && total);
  root.append(bar);
  if (opts2) root.append(h('div', { class: 'card', style: 'margin-bottom:14px' }, opts2.el));
  root.append(list);
  if (!down) root.append(h('p', { class: 'hint' }, 'Idéal pour mesurer les temps de parole : le total additionne tous les chronomètres.'));
  Loop.add(now => {
    let sum = 0;
    cards.forEach(({ c, card, digits, bar, startBtn, dial }) => {
      digits.textContent = clockText(c, now, false);
      if (down) { bar.style.width = (c.duration ? c.value(now) / c.duration * 100 : 0) + '%'; if (opts2.o.mode !== 'num') dial.update(c, now, opts2.o); }
      card.className = 'card mini ' + clockState(c, now);
      const t = c.running ? 'Pause' : (c.elapsed > 0 && !c.done ? 'Reprendre' : 'Démarrer');
      if (startBtn.textContent !== t) startBtn.textContent = t;
      sum += c.spent(now);
    });
    if (!down) total.textContent = 'Total ' + fmtTime(sum);
  });
}

registerTool({
  id: 'multitimer', name: 'Multi-timer', icon: '⏲️', group: 'Temps', desc: 'Plusieurs minuteurs en parallèle',
  render(root, inst) { multiView(root, clockSet('multitimer', inst), { prefix: 'Équipe' }, inst); }
});
registerTool({
  id: 'multichrono', name: 'Multi-chrono', icon: '🕒', group: 'Temps', desc: 'Plusieurs chronomètres, temps de parole',
  render(root, inst) { multiView(root, clockSet('multichrono', inst), { prefix: 'Intervenant' }, inst); }
});
