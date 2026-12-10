/* Équipes, tirage au sort, roue */
'use strict';

/* Éditeur de liste de participants (partagé entre Équipes, Tirage et Roue) */
function rosterEditor(onChange) {
  const ta = h('textarea', { placeholder: 'Un prénom par ligne', 'aria-label': 'Liste des participants', value: Roster.get() });
  const count = h('span', { class: 'hint' });
  const upd = () => { count.textContent = Roster.names(ta.value).length + ' participant(s)'; };
  ta.addEventListener('input', () => { Roster.set(ta.value); upd(); onChange && onChange(Roster.names(ta.value)); });
  upd();
  const file = h('input', { type: 'file', accept: '.txt,.csv,text/plain', style: 'display:none', onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = (await f.text()).split(/\r?\n/).map(l => l.split(/[;,\t]/)[0].trim()).filter(Boolean).join('\n');
    ta.value = txt; ta.dispatchEvent(new Event('input')); file.value = '';
  } });
  const el = h('div', { class: 'col' },
    h('div', { class: 'row' }, h('strong', null, 'Participants'), h('span', { class: 'spacer' }), count),
    ta,
    h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => file.click() }, 'Importer un fichier'),
      h('button', { class: 'btn small', onclick: () => {
        const n = Roster.names(ta.value); ta.value = shuffle(n).join('\n'); ta.dispatchEvent(new Event('input'));
      } }, 'Mélanger l\'ordre'),
      h('button', { class: 'btn small danger', onclick: () => { if (!ta.value || confirm('Vider la liste ?')) { ta.value = ''; ta.dispatchEvent(new Event('input')); } } }, 'Vider'),
      file),
    h('div', { class: 'hint' }, 'Cette liste est partagée par les outils Équipes, Tirage au sort et Roue, et reste enregistrée sur cet appareil.'));
  el.names = () => Roster.names(ta.value);
  return el;
}

const TEAM_COLORS = ['#1f4e9c', '#c2410c', '#15803d', '#7e22ce', '#b45309', '#0e7490', '#be185d', '#4d7c0f', '#4338ca', '#9f1239'];

/* ---------- Équipes ---------- */
registerTool({
  id: 'equipes', name: 'Équipes', icon: '👥', group: 'Groupes', desc: 'Répartition aléatoire en équipes',
  render(root, inst) {
    const ed = rosterEditor();
    const mode = h('select', { 'aria-label': 'Mode' },
      h('option', { value: 'n' }, 'Nombre d\'équipes'), h('option', { value: 'k' }, 'Personnes par équipe'));
    const num = h('input', { type: 'number', min: 1, max: 99, value: inst.store.get('teams_num', 3) });
    const out = h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(210px,1fr));margin-top:16px' });
    let teams = [];
    const doIt = () => {
      const names = ed.names();
      if (names.length < 2) { toast('Ajoute au moins 2 participants.'); return; }
      let n = clamp(parseInt(num.value) || 1, 1, 99);
      inst.store.set('teams_num', n);
      const nt = mode.value === 'n' ? Math.min(n, names.length) : Math.max(1, Math.ceil(names.length / n));
      teams = Array.from({ length: nt }, () => []);
      shuffle(names).forEach((nm, i) => teams[i % nt].push(nm));
      show();
    };
    function show() {
      out.innerHTML = '';
      teams.forEach((t, i) => out.append(h('div', { class: 'team', style: 'border-top-color:' + TEAM_COLORS[i % TEAM_COLORS.length] },
        h('h3', null, 'Équipe ' + (i + 1) + ' (' + t.length + ')'), h('ul', null, t.map(n => h('li', null, n))))));
    }
    const copy = async () => {
      if (!teams.length) return;
      const txt = teams.map((t, i) => 'Équipe ' + (i + 1) + ' : ' + t.join(', ')).join('\n');
      try { await navigator.clipboard.writeText(txt); toast('Copié dans le presse-papiers.'); } catch { toast('Copie impossible sur cet appareil.'); }
    };
    root.append(h('div', { class: 'two' },
      h('div', { class: 'card' }, ed),
      h('div', { class: 'card col' },
        h('strong', null, 'Réglages'),
        h('div', { class: 'row' }, mode, num),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary big', onclick: doIt }, 'Répartir'),
          h('button', { class: 'btn', onclick: copy }, 'Copier le résultat')),
        h('div', { class: 'hint' }, 'Les équipes sont équilibrées : elles ne diffèrent jamais de plus d\'une personne. Relance autant de fois que nécessaire.'))),
      out);
  }
});

/* ---------- Quota de sorties : chaque élément peut sortir 1, 2... x fois, par série ou sur la session ---------- */
function quotaPanel(inst, key, defaults, onChange) {
  const q = Object.assign({ max: 1, scope: 'serie', counts: {}, serie: 1 }, defaults, inst.store.get(key, {}));
  const persist = () => inst.store.set(key, q);
  const save = () => { persist(); paint(); onChange && onChange(); };
  const sel = h('select', { 'aria-label': 'Nombre de sorties maximum par élément', onchange: e => { q.max = parseInt(e.target.value, 10); save(); } },
    h('option', { value: 0 }, 'Illimité (avec remise)'),
    Array.from({ length: 20 }, (_, i) => h('option', { value: i + 1 }, i === 0 ? '1 fois (sans remise)' : (i + 1) + ' fois')));
  sel.value = String(q.max);
  const chip = (v, txt) => h('button', { class: 'chip', type: 'button', 'data-scope': v, onclick: () => { q.scope = v; save(); } }, txt);
  const scopeRow = h('div', { class: 'chips' }, chip('serie', 'Série par série'), chip('session', 'Sur toute la session'));
  const note = h('div', { class: 'hint' });
  const bNew = h('button', { class: 'btn small', type: 'button', onclick: () => { api.nextSerie(); save(); } }, 'Nouvelle série');
  const bReset = h('button', { class: 'btn small', type: 'button', onclick: () => { q.counts = {}; q.serie = 1; save(); } }, 'Tout réinitialiser');
  function paint() {
    scopeRow.style.display = q.max ? '' : 'none';
    note.style.display = q.max ? '' : 'none';
    bNew.style.display = q.max && q.scope === 'serie' ? '' : 'none';
    scopeRow.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.scope === q.scope));
    note.textContent = q.scope === 'serie'
      ? 'Chacun peut sortir ' + q.max + ' fois par série. Quand tout le monde est sorti ' + q.max + ' fois, une nouvelle série démarre toute seule.'
      : 'Chacun ne sort que ' + q.max + ' fois en tout, jusqu\'à la réinitialisation.';
  }
  const api = {
    q,
    el: h('div', { class: 'col' },
      h('label', { class: 'lab' }, 'Combien de fois un élément peut sortir', sel), scopeRow, note, h('div', { class: 'row' }, bNew, bReset)),
    count: n => q.counts[n] || 0,
    full: n => q.max > 0 && (q.counts[n] || 0) >= q.max,
    eligible: names => [...new Set(names)].filter(n => !api.full(n)),
    register(list) { list.forEach(n => { q.counts[n] = (q.counts[n] || 0) + 1; }); persist(); },
    nextSerie() { q.counts = {}; q.serie++; persist(); },
    prune(names) { Object.keys(q.counts).forEach(k => { if (!names.includes(k)) delete q.counts[k]; }); persist(); },
    info(names) {
      const total = new Set(names).size;
      if (!q.max) return total + ' élément(s), tirage avec remise';
      return (q.scope === 'serie' ? 'Série ' + q.serie : 'Session') + ' : ' + api.eligible(names).length + ' disponible(s) sur ' + total + ' (max. ' + q.max + ' fois chacun)';
    }
  };
  paint();
  return api;
}

/* ---------- Tirage au sort ---------- */
registerTool({
  id: 'tirage', name: 'Tirage au sort', icon: '🎯', group: 'Groupes', desc: 'Désigne une ou plusieurs personnes',
  render(root, inst) {
    let alive = true; Cleanup.add(() => { alive = false; });
    const ed = rosterEditor(names => { quota.prune(names); paintMeta(); });
    const quota = quotaPanel(inst, 'tirage_quota', { max: 1, scope: 'serie' }, () => paintMeta());
    const big = h('div', { class: 'bigname' }, '?');
    const hist = h('div', { class: 'history' });
    const meta = h('div', { class: 'hint' });
    const howMany = h('input', { type: 'number', min: 1, max: 20, value: 1 });
    let busy = false;
    function paintMeta() {
      const names = ed.names();
      hist.innerHTML = '';
      Object.entries(quota.q.counts).forEach(([n, c]) => hist.append(h('span', { class: quota.full(n) ? 'full' : '' }, quota.q.max === 1 ? n : n + ' ×' + c)));
      meta.textContent = quota.info(names);
    }
    function go() {
      if (busy) return;
      const names = ed.names(), q = quota.q;
      if (!names.length) { toast('La liste est vide.'); return; }
      const k = clamp(parseInt(howMany.value) || 1, 1, 20);
      let pool = quota.eligible(names), fresh = false;
      if (!pool.length) {
        if (q.scope === 'serie') { quota.nextSerie(); pool = quota.eligible(names); fresh = true; }
        else { toast('Tout le monde est déjà sorti ' + q.max + ' fois sur la session. Réinitialise pour recommencer.', { ms: 5000 }); return; }
      }
      let winners = shuffle(pool).slice(0, k);
      quota.register(winners);
      if (winners.length < k) {
        if (q.max && q.scope === 'serie') {      // la série est finie : on complète avec la suivante
          quota.nextSerie(); fresh = true;
          const more = shuffle(quota.eligible(names).filter(n => !winners.includes(n))).slice(0, k - winners.length);
          quota.register(more); winners = winners.concat(more);
        } else if (q.max) toast('Seulement ' + winners.length + ' personne(s) disponible(s).');
      }
      busy = true;
      const shown = [...new Set(names)];
      let delay = 40;
      const step = () => {
        if (!alive) return;
        if (delay < 330) {
          big.textContent = shown[randInt(shown.length)];
          Sound.tick();
          delay *= 1.13; setTimeout(step, delay);
        } else {
          big.textContent = winners.join('  ·  ');
          big.style.fontSize = winners.length > 1 ? 'clamp(1.4rem,5cqw,3rem)' : '';
          Sound.ding();
          if (fresh) toast('Nouvelle série : ' + quota.q.serie, { ms: 2500 });
          paintMeta(); busy = false;
        }
      };
      step();
    }
    root.append(h('div', { class: 'two' },
      h('div', { class: 'card' }, ed),
      h('div', { class: 'card col' },
        big,
        h('div', { class: 'row center' },
          h('button', { class: 'btn primary big', onclick: go }, 'Tirer au sort'),
          h('label', { class: 'row', style: 'gap:6px' }, howMany, 'personne(s)')),
        quota.el, meta, hist)));
    paintMeta();
  }
});

/* ---------- Roue ---------- */
registerTool({
  id: 'roue', name: 'Roue', icon: '🎡', group: 'Groupes', desc: 'Roue de la chance personnalisable',
  render(root, inst) {
    let alive = true; Cleanup.add(() => { alive = false; });
    const ta = h('textarea', { 'aria-label': 'Éléments de la roue', value: inst.store.get('wheel_entries', 'Oui\nNon\nPeut-être\nPlus tard') });
    const canvas = h('canvas', { 'aria-label': 'Roue' });
    const result = h('div', { class: 'bigname', style: 'margin-top:10px' }, '');
    const quota = quotaPanel(inst, 'wheel_quota', { max: 0, scope: 'serie' }, () => { if (!spinning) draw(); paintMeta(); });
    const meta = h('div', { class: 'hint' });
    const paintMeta = () => { meta.textContent = quota.info(items()); };
    let theta = Math.random() * Math.PI * 2, spinning = false;
    const items = () => ta.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const COLORS = ['#1f4e9c', '#c2410c', '#15803d', '#7e22ce', '#b45309', '#0e7490', '#be185d', '#4d7c0f', '#4338ca', '#9f1239'];

    function draw() {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const size = canvas.clientWidth || 400;
      if (canvas.width !== Math.round(size * dpr)) { canvas.width = canvas.height = Math.round(size * dpr); }
      const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, size, size);
      const r = size / 2 - 4, cx = size / 2, cy = size / 2, list = items(), n = list.length;
      if (!n) { g.fillStyle = '#667085'; g.font = '600 18px system-ui'; g.textAlign = 'center'; g.fillText('Ajoute des éléments', cx, cy); return; }
      const seg = Math.PI * 2 / n;
      for (let i = 0; i < n; i++) {
        const a0 = theta + i * seg, a1 = a0 + seg;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
        g.fillStyle = COLORS[i % COLORS.length]; if (n > 1 && n % COLORS.length === 1 && i === n - 1) g.fillStyle = '#475467';
        if (quota.full(list[i])) g.fillStyle = '#a7b0c0';
        g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.save(); g.translate(cx, cy); g.rotate(a0 + seg / 2);
        const fpx = clamp(r * seg * 0.42, 10, r * 0.13);
        g.font = '700 ' + fpx + 'px system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'right'; g.textBaseline = 'middle';
        let t = list[i]; const maxW = r * 0.78;
        while (g.measureText(t).width > maxW && t.length > 1) t = t.slice(0, -2) + '…';
        g.fillText(t, r * 0.93, 0); g.restore();
      }
      g.beginPath(); g.arc(cx, cy, r * 0.09, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#1b2433'; g.stroke();
    }
    const winnerAt = th => {
      const n = items().length, seg = Math.PI * 2 / n, a = ((1.5 * Math.PI - th) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      return Math.floor(a / seg) % n;
    };
    function spin() {
      const list = items(); if (spinning || list.length < 2) { if (list.length < 2) toast('Ajoute au moins 2 éléments.'); return; }
      let ok = list.map((t, j) => j).filter(j => !quota.full(list[j])), fresh = false;
      if (!ok.length) {
        if (quota.q.scope === 'serie') { quota.nextSerie(); ok = list.map((t, j) => j); fresh = true; draw(); }
        else { toast('Tous les éléments sont sortis ' + quota.q.max + ' fois sur la session. Réinitialise pour recommencer.', { ms: 5000 }); return; }
      }
      spinning = true; result.textContent = '';
      const n = list.length, seg = Math.PI * 2 / n, i = ok[randInt(ok.length)], u = 0.12 + Math.random() * 0.76;
      const base = 1.5 * Math.PI - (i + u) * seg;
      const k = Math.ceil((theta + Math.PI * 2 * (5 + Math.random() * 2) - base) / (Math.PI * 2));
      const from = theta, to = base + k * Math.PI * 2, dur = 5200, t0 = performance.now();
      let lastIdx = winnerAt(from);
      const frame = now => {
        if (!alive) return;
        const p = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
        theta = from + (to - from) * e; draw();
        const idx = winnerAt(theta); if (idx !== lastIdx) { lastIdx = idx; Sound.tick(); }
        if (p < 1) requestAnimationFrame(frame);
        else {
          spinning = false; result.textContent = list[i]; Sound.ding();
          quota.register([list[i]]); draw(); paintMeta();
          if (fresh) toast('Nouvelle série : ' + quota.q.serie, { ms: 2500 });
        }
      };
      requestAnimationFrame(frame);
    }
    ta.addEventListener('input', () => { inst.store.set('wheel_entries', ta.value); quota.prune(items()); if (!spinning) draw(); paintMeta(); });
    canvas.addEventListener('click', spin);
    const ro = new ResizeObserver(() => { if (!spinning) draw(); }); ro.observe(canvas); Cleanup.add(() => ro.disconnect());

    root.append(h('div', { class: 'two' },
      h('div', null, h('div', { class: 'wheelwrap' }, h('div', { class: 'pointer' }), canvas), result),
      h('div', { class: 'card col' },
        h('div', { class: 'row' }, h('strong', null, 'Éléments de la roue (un par ligne)')),
        ta,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary big', onclick: spin }, 'Lancer la roue'),
          h('button', { class: 'btn small', onclick: () => { ta.value = Roster.get(); ta.dispatchEvent(new Event('input')); } }, 'Charger les participants')),
        quota.el, meta,
        h('div', { class: 'hint' }, 'Tu peux aussi cliquer directement sur la roue pour la lancer. Les éléments déjà sortis le maximum de fois apparaissent en gris.'))));
    paintMeta();
    requestAnimationFrame(draw); setTimeout(draw, 60);
  }
});
