/* Horloge, feu tricolore, frise (déroulé de séance) */
'use strict';

const SVGNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  kids.flat().forEach(k => e.append(k.nodeType ? k : document.createTextNode(k)));
  return e;
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Horloge ---------- */
registerTool({
  id: 'horloge', name: 'Horloge', icon: '🕐', group: 'Affichage', desc: 'Heure et date en grand',
  render(root, inst) {
    let st = inst.store.get('horloge', { digital: true, analog: true, seconds: true, date: true });
    const digits = h('div', { class: 'digits xl wide' });
    const date = h('div', { class: 'digits md', style: 'font-weight:600;color:var(--muted);margin-top:8px' });
    const face = svg('svg', { viewBox: '0 0 200 200', class: 'clockface', role: 'img', 'aria-label': 'Horloge analogique' });
    face.append(svg('circle', { cx: 100, cy: 100, r: 96, fill: '#fff', stroke: '#1b2433', 'stroke-width': 4 }));
    for (let i = 0; i < 60; i++) {
      const a = i * 6 * Math.PI / 180, big = i % 5 === 0, r1 = big ? 82 : 89, r2 = 94;
      face.append(svg('line', { x1: 100 + Math.sin(a) * r1, y1: 100 - Math.cos(a) * r1, x2: 100 + Math.sin(a) * r2, y2: 100 - Math.cos(a) * r2, stroke: '#1b2433', 'stroke-width': big ? 3 : 1 }));
    }
    for (let i = 1; i <= 12; i++) {
      const a = i * 30 * Math.PI / 180;
      face.append(svg('text', { x: 100 + Math.sin(a) * 68, y: 100 - Math.cos(a) * 68 + 7, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 700, fill: '#1b2433' }, String(i)));
    }
    const hand = (len, w, col) => { const l = svg('line', { x1: 100, y1: 108, x2: 100, y2: 100 - len, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' }); face.append(l); return l; };
    const hH = hand(46, 6, '#1b2433'), hM = hand(68, 4, '#1b2433'), hS = hand(76, 2, '#d63a3a');
    face.append(svg('circle', { cx: 100, cy: 100, r: 5, fill: '#1b2433' }));
    const zone = h('div', { class: 'card col', style: 'align-items:center' }, digits, date, face);
    const opts = h('div', { class: 'row center', style: 'margin-top:14px' }, [['digital', 'Numérique'], ['analog', 'Analogique'], ['seconds', 'Secondes'], ['date', 'Date']].map(([k, t]) =>
      h('button', { class: 'chip' + (st[k] ? ' on' : ''), onclick: e => { st[k] = !st[k]; inst.store.set('horloge', st); e.currentTarget.classList.toggle('on', st[k]); layout(); last = ''; } }, t)));
    function layout() { digits.style.display = st.digital ? '' : 'none'; face.style.display = st.analog ? '' : 'none'; date.style.display = st.date ? '' : 'none'; }
    root.append(zone, opts); layout();
    let last = '';
    Loop.add(now => {
      const d = new Date(now), key = Math.floor(now / 250) + '|' + JSON.stringify(st);
      if (key === last) return; last = key;
      const hh = d.getHours(), mm = d.getMinutes(), ss = d.getSeconds();
      digits.textContent = pad(hh) + ':' + pad(mm) + (st.seconds ? ':' + pad(ss) : '');
      date.textContent = cap(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
      const sec = ss + d.getMilliseconds() / 1000;
      hH.setAttribute('transform', 'rotate(' + ((hh % 12) * 30 + mm * 0.5) + ' 100 100)');
      hM.setAttribute('transform', 'rotate(' + (mm * 6 + ss * 0.1) + ' 100 100)');
      hS.setAttribute('transform', 'rotate(' + (sec * 6) + ' 100 100)');
      hS.style.display = st.seconds ? '' : 'none';
    });
  }
});

/* ---------- Feu tricolore ---------- */
registerTool({
  id: 'feu', name: 'Feu tricolore', icon: '🚦', group: 'Affichage', desc: 'Niveau sonore, consignes, passage de relais',
  render(root, inst) {
    let st = inst.store.get('feu', {
      active: 'green', auto: false,
      labels: { red: 'Silence', orange: 'Chuchotez', green: 'Vous pouvez parler' },
      dur: { green: 60, orange: 10, red: 30 }
    });
    const save = () => inst.store.set('feu', st);
    const lamps = {}, order = ['red', 'orange', 'green'];
    const light = h('div', { class: 'light' }, order.map(c => (lamps[c] = h('button', { class: 'lamp ' + c, 'aria-label': c, onclick: () => { st.active = st.active === c ? 'none' : c; phaseStart = Date.now(); save(); paint(); } }))));
    const msg = h('div', { class: 'lightmsg' });
    const count = h('div', { class: 'digits md', style: 'text-align:center;color:var(--muted)' });
    let phaseStart = Date.now();
    function paint() {
      order.forEach(c => lamps[c].classList.toggle('on', st.active === c));
      msg.textContent = st.active === 'none' ? '' : st.labels[st.active];
      msg.style.color = { red: '#d63a3a', orange: '#d9780a', green: '#1f9d55', none: '' }[st.active];
    }
    const labelIn = c => h('label', { class: 'lab' }, { red: 'Rouge', orange: 'Orange', green: 'Vert' }[c],
      h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('input', { type: 'text', value: st.labels[c], oninput: e => { st.labels[c] = e.target.value; save(); paint(); } }),
        h('input', { type: 'number', min: 1, max: 3600, value: st.dur[c], title: 'secondes (cycle auto)', onchange: e => { st.dur[c] = clamp(parseInt(e.target.value) || 1, 1, 3600); save(); } }), h('span', { class: 'hint' }, 's')));
    const auto = h('input', { type: 'checkbox', checked: st.auto, onchange: e => { st.auto = e.target.checked; phaseStart = Date.now(); if (st.auto && st.active === 'none') st.active = 'green'; save(); paint(); } });
    root.append(h('div', { class: 'two' },
      h('div', { class: 'card col', style: 'align-items:center' }, light, msg, count),
      h('div', { class: 'card col' },
        h('strong', null, 'Consignes associées à chaque couleur'),
        order.map(labelIn),
        h('label', { class: 'check' }, auto, 'Cycle automatique vert → orange → rouge (durées en secondes ci-dessus)'),
        h('div', { class: 'hint' }, 'Clique sur une lumière pour l\'allumer ou l\'éteindre.'))));
    paint();
    Loop.add(now => {
      if (st.auto && st.active !== 'none') {
        const left = st.dur[st.active] * 1000 - (now - phaseStart);
        if (left <= 0) { st.active = { green: 'orange', orange: 'red', red: 'green' }[st.active]; phaseStart = now; save(); paint(); Sound.ding(); }
        else count.textContent = fmtTime(Math.ceil(left / 1000) * 1000);
      } else count.textContent = '';
    });
  }
});

/* ---------- Frise (déroulé de séance) ---------- */
registerTool({
  id: 'frise', name: 'Frise de séance', icon: '📅', group: 'Affichage', desc: 'Déroulé de la journée avec barre de progression',
  render(root, inst) {
    const PAL = ['#1f4e9c', '#15803d', '#c2410c', '#7e22ce', '#0e7490', '#be185d'];
    let st = inst.store.get('frise', {
      start: '09:00',
      segs: [
        { title: 'Accueil et tour de table', min: 15, c: 0, pause: false },
        { title: 'Apports théoriques', min: 45, c: 1, pause: false },
        { title: 'Pause', min: 15, c: 0, pause: true },
        { title: 'Atelier en sous-groupes', min: 60, c: 2, pause: false },
        { title: 'Déjeuner', min: 60, c: 0, pause: true },
        { title: 'Mise en pratique', min: 90, c: 3, pause: false },
        { title: 'Bilan et évaluation', min: 20, c: 4, pause: false }]
    });
    const save = () => inst.store.set('frise', st);
    const baseDate = () => { const [a, b] = st.start.split(':').map(Number); const d = new Date(); d.setHours(a || 0, b || 0, 0, 0); return d.getTime(); };
    const bounds = () => { let t = baseDate(); return st.segs.map(s => { const o = { a: t, b: t + s.min * 60000 }; t = o.b; return o; }); };
    const colorOf = s => s.pause ? '#cbd5e1' : PAL[s.c % PAL.length];
    const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

    const curTitle = h('div', { class: 'digits lg', style: 'font-size:clamp(1.4rem,6cqw,3.4rem);letter-spacing:0' });
    const curTime = h('div', { class: 'digits xl', style: 'font-size:clamp(2.4rem,min(14cqw,20cqh),7rem)' });
    const pbar = h('i'); const prog = h('div', { class: 'progress' }, pbar);
    const nextLine = h('div', { class: 'hint', style: 'text-align:center;font-size:1.05rem;margin-top:10px' });
    const top = h('div', { class: 'card' }, curTitle, curTime, prog, nextLine);
    const fr = h('div', { class: 'frise' }); const nowMark = h('div', { class: 'now' });
    const list = h('div', { class: 'seglist' });
    const endInfo = h('span', { class: 'hint' });

    let lastCur = -2;
    function rebuild() {
      lastCur = -2; fr.innerHTML = ''; list.innerHTML = '';
      const total = st.segs.reduce((a, s) => a + s.min, 0) || 1, bd = bounds();
      st.segs.forEach((s, i) => {
        fr.append(h('div', { class: 'seg' + (s.pause ? ' pause' : ''), style: 'width:' + (s.min / total * 100) + '%;background:' + colorOf(s), title: s.title + ' (' + s.min + ' min)' }, s.title));
        const row = h('div', { class: 'segrow', 'data-i': i },
          h('button', { class: 'dot', style: 'background:' + colorOf(s), title: 'Changer la couleur', 'aria-label': 'Couleur', onclick: () => { s.c = (s.c + 1) % PAL.length; save(); rebuild(); } }),
          h('input', { type: 'text', value: s.title, 'aria-label': 'Titre', onchange: e => { s.title = e.target.value; save(); rebuild(); } }),
          h('input', { type: 'number', min: 1, max: 999, value: s.min, 'aria-label': 'Minutes', onchange: e => { s.min = clamp(parseInt(e.target.value) || 1, 1, 999); save(); rebuild(); } }),
          h('span', { class: 'when' }, hhmm(bd[i].a) + ' → ' + hhmm(bd[i].b)),
          h('div', { class: 'row', style: 'gap:4px;flex-wrap:nowrap' },
            h('button', { class: 'btn small' + (s.pause ? ' on' : ''), title: 'Marquer comme pause', 'aria-label': 'Pause', onclick: () => { s.pause = !s.pause; save(); rebuild(); } }, '☕'),
            h('button', { class: 'btn small', 'aria-label': 'Monter', disabled: i === 0, onclick: () => { [st.segs[i - 1], st.segs[i]] = [st.segs[i], st.segs[i - 1]]; save(); rebuild(); } }, '▲'),
            h('button', { class: 'btn small', 'aria-label': 'Descendre', disabled: i === st.segs.length - 1, onclick: () => { [st.segs[i + 1], st.segs[i]] = [st.segs[i], st.segs[i + 1]]; save(); rebuild(); } }, '▼'),
            h('button', { class: 'btn small danger', 'aria-label': 'Supprimer', onclick: () => { st.segs.splice(i, 1); save(); rebuild(); } }, '✕')));
        list.append(row);
      });
      fr.append(nowMark);
      const e = bd.length ? bd[bd.length - 1].b : baseDate();
      const tot = st.segs.reduce((a, s) => a + s.min, 0);
      endInfo.textContent = 'Durée totale : ' + Math.floor(tot / 60) + ' h ' + pad(tot % 60) + ' — fin prévue à ' + hhmm(e);
    }
    const startIn = h('input', { type: 'time', value: st.start, style: 'width:130px', onchange: e => { if (e.target.value) { st.start = e.target.value; save(); rebuild(); } } });
    root.append(top,
      h('div', { style: 'margin:16px 0' }, fr),
      h('div', { class: 'card col' },
        h('div', { class: 'row' }, h('label', { class: 'row', style: 'gap:8px;font-weight:600' }, 'Début de la séance', startIn),
          h('button', { class: 'btn small', onclick: () => { const d = new Date(); st.start = pad(d.getHours()) + ':' + pad(d.getMinutes()); startIn.value = st.start; save(); rebuild(); } }, 'Commencer maintenant'),
          h('span', { class: 'spacer' }), endInfo),
        list,
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => { st.segs.push({ title: 'Nouvelle séquence', min: 30, c: st.segs.length % PAL.length, pause: false }); save(); rebuild(); } }, '+ Ajouter une séquence'),
          h('span', { class: 'hint' }, '☕ = pause (affichée en gris). La frise suit l\'heure réelle de l\'appareil.'))));
    rebuild();
    Loop.add(now => {
      const bd = bounds(); if (!bd.length) { curTitle.textContent = 'Aucune séquence'; return; }
      const startT = bd[0].a, endT = bd[bd.length - 1].b, total = endT - startT;
      let idx = bd.findIndex(b => now >= b.a && now < b.b);
      if (now < startT) idx = -1; else if (now >= endT) idx = bd.length;
      nowMark.style.display = (now >= startT && now <= endT) ? '' : 'none';
      nowMark.style.left = ((now - startT) / total * 100) + '%';
      if (idx === -1) {
        curTitle.textContent = 'La séance commence à ' + hhmm(startT); curTime.textContent = fmtTime(Math.ceil((startT - now) / 1000) * 1000); pbar.style.width = '0%';
        nextLine.textContent = 'Première séquence : ' + st.segs[0].title;
      } else if (idx === bd.length) {
        curTitle.textContent = 'Séance terminée'; curTime.textContent = '✓'; pbar.style.width = '100%'; nextLine.textContent = 'Fin prévue à ' + hhmm(endT);
      } else {
        const b = bd[idx], s = st.segs[idx];
        curTitle.textContent = (s.pause ? '☕ ' : '') + s.title;
        curTime.textContent = fmtTime(Math.ceil((b.b - now) / 1000) * 1000);
        pbar.style.width = ((now - b.a) / (b.b - b.a) * 100) + '%'; pbar.style.background = colorOf(s) === '#cbd5e1' ? '#64748b' : colorOf(s);
        const n = st.segs[idx + 1]; nextLine.textContent = n ? 'Ensuite : ' + n.title + ' à ' + hhmm(b.b) : 'Dernière séquence, fin à ' + hhmm(b.b);
      }
      if (idx !== lastCur) {
        lastCur = idx;
        $$('.segrow', list).forEach((r, i) => { r.classList.toggle('cur', i === idx); r.classList.toggle('past', i < idx); });
      }
    });
  }
});
