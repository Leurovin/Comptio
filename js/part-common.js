/* Participation : éléments communs à l'outil du formateur et à la page des stagiaires (vote.html) */
'use strict';

const Part = (() => {
  const TYPES = {
    choice: 'Choix multiple', truefalse: 'Vrai / faux', mood: 'Humeur (émojis)', short: 'Réponse courte',
    long: 'Réponse libre (texte long)', number: 'Nombre', cloud: 'Nuage de mots', rank: 'Classement'
  };
  const MOOD = ['😀', '🙂', '😐', '🙁', '😡'];
  const isChoice = t => t === 'choice' || t === 'truefalse' || t === 'mood';
  const opts = q => q.type === 'truefalse' ? ['Vrai', 'Faux'] : q.type === 'mood' ? MOOD : (q.options || []);
  const nid = () => 'q' + Math.random().toString(36).slice(2, 8);

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
    return e;
  }

  /* ----- appels au serveur (Google Apps Script) ----- */
  async function call(base, a, data, post) {
    if (!base) throw new Error('Adresse du serveur manquante');
    let r;
    if (post) r = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ a }, data)) });
    else r = await fetch(base + (base.includes('?') ? '&' : '?') + new URLSearchParams(Object.assign({ a }, data)).toString(), { cache: 'no-store' });
    return r.json();
  }

  /* ----- agrégation des réponses ----- */
  const norm = s => String(s == null ? '' : s).trim();
  function aggregate(q, answers) {
    const A = (answers || []).filter(x => x != null);
    const r = { n: A.length };
    if (isChoice(q.type)) {
      const o = opts(q); r.counts = o.map(() => 0);
      A.forEach(a => (Array.isArray(a) ? a : [a]).forEach(i => { if (r.counts[i] != null) r.counts[i]++; }));
    } else if (q.type === 'rank') {
      const o = opts(q); r.avg = o.map(() => 0); const c = o.map(() => 0);
      A.forEach(a => { if (Array.isArray(a)) a.forEach((idx, pos) => { if (r.avg[idx] != null) { r.avg[idx] += pos + 1; c[idx]++; } }); });
      r.avg = r.avg.map((s, i) => c[i] ? s / c[i] : null);
    } else if (q.type === 'number') {
      r.values = A.map(Number).filter(v => isFinite(v)).sort((x, y) => x - y);
      const v = r.values; r.n = v.length;
      if (v.length) { r.min = v[0]; r.max = v[v.length - 1]; r.mean = v.reduce((s, x) => s + x, 0) / v.length; r.median = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; }
    } else if (q.type === 'cloud') {
      const m = new Map();
      A.forEach(a => (Array.isArray(a) ? a : [a]).map(norm).filter(Boolean).forEach(w => { const k = w.toLowerCase(); m.set(k, (m.get(k) || 0) + 1); }));
      r.words = [...m.entries()].sort((x, y) => y[1] - x[1]);
    } else {
      const m = new Map();
      A.map(norm).filter(Boolean).forEach(t => { const k = t.toLowerCase(); const e = m.get(k) || { t, c: 0 }; e.c++; m.set(k, e); });
      r.texts = [...m.values()].sort((x, y) => y.c - x.c);
      r.n = A.filter(a => norm(a)).length;
    }
    return r;
  }

  const fmtN = n => (Math.round(n * 100) / 100).toString().replace('.', ',');
  const COLORS = ['#1f4e9c', '#ea580c', '#16a34a', '#7c3aed', '#db2777', '#0891b2', '#ca8a04'];

  /* ----- affichage des résultats ----- */
  function results(q, answers, opt = {}) {
    const g = aggregate(q, answers), box = el('div', { class: 'pt-res' });
    box.append(el('div', { class: 'pt-n' }, g.n + (g.n > 1 ? ' réponses' : ' réponse')));
    const correct = opt.showCorrect ? q.correct : null;
    if (isChoice(q.type)) {
      const o = opts(q), max = Math.max(1, ...g.counts);
      o.forEach((t, i) => {
        const ok = Array.isArray(correct) && correct.includes(i), pct = g.n ? Math.round(g.counts[i] / g.n * 100) : 0;
        box.append(el('div', { class: 'pt-bar' + (ok ? ' ok' : '') },
          el('div', { class: 'pt-lab' }, (ok ? '✓ ' : '') + t),
          el('div', { class: 'pt-track' }, el('i', { style: 'width:' + (g.counts[i] / max * 100) + '%;background:' + (ok ? '#16a34a' : COLORS[i % COLORS.length]) })),
          el('div', { class: 'pt-val' }, g.counts[i] + ' · ' + pct + ' %')));
      });
    } else if (q.type === 'rank') {
      const o = opts(q), order = o.map((t, i) => ({ t, v: g.avg[i] })).sort((x, y) => (x.v == null) - (y.v == null) || x.v - y.v);
      order.forEach((x, k) => box.append(el('div', { class: 'pt-bar' }, el('div', { class: 'pt-lab' }, (k + 1) + '. ' + x.t), el('div', { class: 'pt-val', style: 'grid-column:2/4' }, x.v == null ? '—' : 'rang moyen ' + fmtN(x.v)))));
    } else if (q.type === 'number') {
      if (g.n) box.append(el('div', { class: 'pt-stats' }, ['Moyenne ' + fmtN(g.mean), 'Médiane ' + fmtN(g.median), 'Min ' + fmtN(g.min), 'Max ' + fmtN(g.max)].map(t => el('span', null, t))),
        el('div', { class: 'pt-words' }, g.values.map(v => el('span', { class: 'pt-chip' }, fmtN(v)))));
      if (opt.showCorrect && typeof q.correct === 'number') box.append(el('div', { class: 'pt-good' }, 'Réponse attendue : ' + fmtN(q.correct)));
    } else if (q.type === 'cloud') {
      const mx = g.words.length ? g.words[0][1] : 1;
      box.append(el('div', { class: 'pt-cloud' }, g.words.slice(0, 60).map(([w, c], i) =>
        el('span', { style: 'font-size:' + (16 + Math.round(c / mx * 34)) + 'px;color:' + COLORS[i % COLORS.length], title: c + ' fois' }, w))));
    } else {
      box.append(el('div', { class: 'pt-list' }, g.texts.slice(0, 80).map(x => el('div', { class: 'pt-txt' }, x.t, x.c > 1 ? el('b', null, ' ×' + x.c) : null))));
    }
    return box;
  }

  /* ----- style commun (injecté une fois) ----- */
  const css = `.pt-res{display:flex;flex-direction:column;gap:8px}.pt-n{font-weight:700;color:#5b6577}
.pt-bar{display:grid;grid-template-columns:minmax(90px,1.2fr) 2fr 92px;gap:8px;align-items:center}.pt-lab{font-weight:600;overflow-wrap:anywhere}
.pt-track{background:#e8ecf4;border-radius:8px;height:20px;overflow:hidden}.pt-track i{display:block;height:100%;border-radius:8px;transition:width .4s}.pt-val{font-variant-numeric:tabular-nums;color:#5b6577;white-space:nowrap}
.pt-bar.ok .pt-lab{color:#15803d}.pt-stats{display:flex;gap:10px;flex-wrap:wrap;font-weight:700}.pt-stats span{background:#eef2fb;padding:4px 10px;border-radius:10px}
.pt-words{display:flex;gap:6px;flex-wrap:wrap}.pt-chip{background:#eef2fb;border-radius:999px;padding:2px 10px}.pt-good{color:#15803d;font-weight:700}
.pt-cloud{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;justify-content:center;padding:10px;line-height:1.1;font-weight:700}
.pt-list{display:flex;flex-direction:column;gap:6px}.pt-txt{background:#f4f6fb;border-radius:10px;padding:8px 12px;overflow-wrap:anywhere;white-space:pre-wrap}`;
  if (!document.getElementById('pt-css')) { const s = document.createElement('style'); s.id = 'pt-css'; s.textContent = css; document.head.append(s); }

  return { TYPES, MOOD, isChoice, opts, nid, el, call, aggregate, results };
})();
