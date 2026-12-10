/* Sessions de formation : chaque session garde ses fenêtres, réglages, temps écoulés, équipes et diaporama d'accueil */
'use strict';

const Sessions = (() => {
  const SKIP = new Set(['of_prefs', 'of_sound', 'of_sessions']);   // réglages de l'appareil, communs à toutes les sessions
  const CLOCK_RE = /^of_(minuteur|chrono|multitimer|multichrono)(~\d+)?$/;
  const idx = Object.assign({ cur: '', list: [] }, Store.get('sessions', {}));
  if (!Array.isArray(idx.list)) idx.list = [];
  const saveIdx = () => Store.set('sessions', idx);
  if (!idx.list.length || !idx.list.some(s => s.id === idx.cur)) {
    const s = { id: uid(), name: 'Session 1', updated: Date.now() };
    idx.list.unshift(s); idx.cur = s.id; saveIdx();
  }
  const current = () => idx.list.find(s => s.id === idx.cur);
  const fmt = t => { const d = new Date(t); return d.toLocaleDateString('fr-FR') + ' ' + pad(d.getHours()) + 'h' + pad(d.getMinutes()); };

  /* --- stockage des instantanés (IndexedDB : plus de place que le localStorage) --- */
  const db = () => new Promise((res, rej) => {
    const r = indexedDB.open('baobar', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sess');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('sess', mode), q = fn(t.objectStore('sess')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  const dbGet = id => tx('readonly', s => s.get(id));
  const dbPut = (id, v) => tx('readwrite', s => s.put(v, id));
  const dbDel = id => tx('readwrite', s => s.delete(id));

  const liveKeys = () => { const k = []; for (let i = 0; i < localStorage.length; i++) { const n = localStorage.key(i); if (n && n.startsWith('of_') && !SKIP.has(n)) k.push(n); } return k; };
  const liveData = () => { const d = {}; liveKeys().forEach(k => { d[k] = localStorage.getItem(k); }); return d; };

  async function saveCurrent(quiet) {
    if (window.__noSave) return;
    try {
      ClockSet.all.forEach(s => s.save());
      await dbPut(idx.cur, { data: liveData(), at: Date.now() });
      const c = current(); if (c) { c.updated = Date.now(); saveIdx(); }
      if (!quiet) toast('Session « ' + (c ? c.name : '') + ' » enregistrée.', { ms: 2500 });
    } catch { if (!quiet) toast('Enregistrement impossible (mémoire pleine ou navigation privée).', { ms: 6000 }); }
  }
  setInterval(() => saveCurrent(true), 60000);

  async function openId(id) {
    if (id === idx.cur) return;
    await saveCurrent(true);
    const rec = await dbGet(id);
    window.__noSave = true;
    liveKeys().forEach(k => localStorage.removeItem(k));
    Object.entries((rec && rec.data) || {}).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* plein */ } });
    idx.cur = id; saveIdx(); location.reload();
  }

  /* copie d'une session : minuteurs, séries et quotas remis à zéro, le reste est conservé (équipes, listes, diaporama…) */
  function resetRuntime(data) {
    const d = Object.assign({}, data);
    Object.keys(d).forEach(k => {
      try {
        if (CLOCK_RE.test(k)) {
          const a = JSON.parse(d[k]);
          if (Array.isArray(a)) d[k] = JSON.stringify(a.map(c => Object.assign({}, c, { elapsed: 0, startAt: null, done: false, running: false, laps: Array.isArray(c.laps) ? [] : c.laps })));
        } else if (/_quota$/.test(k)) {
          const o = JSON.parse(d[k]);
          if (o && typeof o === 'object') { if (o.counts) o.counts = {}; if (Array.isArray(o.serie)) o.serie = []; d[k] = JSON.stringify(o); }
        }
      } catch { /* clé inattendue : conservée telle quelle */ }
    });
    return d;
  }
  const modelData = () => ({
    of_desk: JSON.stringify({ open: ['minuteur', 'frise', 'equipes'], rects: {}, max: {}, collapsed: {}, order: ['minuteur', 'frise', 'equipes'] }),
    of_welcome: JSON.stringify({ slides: [{ id: uid(), title: 'Titre de la formation', text: 'Nom du formateur\nDate et lieu', img: '', fit: 'cover', bg: '#1f4e9c', tone: 'light', shade: false }], auto: 0 }),
    of_welcome_i: '0'
  });

  async function create(name, mode) {
    await saveCurrent(true);
    const id = uid();
    let data = {};
    if (mode === 'copy') data = resetRuntime(liveData());
    else if (mode === 'model') data = modelData();
    await dbPut(id, { data, at: Date.now() });
    idx.list.push({ id, name: name || ('Session ' + (idx.list.length + 1)), updated: Date.now() }); saveIdx();
    await openId(id);
  }
  async function duplicate(id) {
    await saveCurrent(true);
    const rec = await dbGet(id), nid = uid(), src = idx.list.find(s => s.id === id);
    await dbPut(nid, { data: resetRuntime((rec && rec.data) || {}), at: Date.now() });
    idx.list.push({ id: nid, name: (src ? src.name : 'Session') + ' (copie)', updated: Date.now() }); saveIdx();
    toast('Session dupliquée (temps remis à zéro).', { ms: 3000 }); build();
  }
  async function remove(id) {
    if (id === idx.cur) return;
    const s = idx.list.find(x => x.id === id);
    if (!confirm('Supprimer la session « ' + (s ? s.name : '') + ' » ? Cette action est définitive.')) return;
    idx.list = idx.list.filter(x => x.id !== id); saveIdx(); await dbDel(id).catch(() => { }); build();
  }
  function rename(id) {
    const s = idx.list.find(x => x.id === id); if (!s) return;
    const n = prompt('Nom de la session :', s.name); if (n && n.trim()) { s.name = n.trim().slice(0, 60); saveIdx(); build(); footer(); }
  }

  /* --- fenêtre de gestion --- */
  const dlg = h('dialog', { id: 'sessionsDlg', 'aria-labelledby': 'ssTitle' });
  document.body.append(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  function build() {
    dlg.innerHTML = '';
    const nameIn = h('input', { type: 'text', placeholder: 'Nom de la nouvelle session', maxlength: 60, 'aria-label': 'Nom de la nouvelle session' });
    const modeSel = h('select', { 'aria-label': 'Point de départ' },
      h('option', { value: 'model' }, 'Modèle formation prêt à l\'emploi (minuteur, frise, équipes, accueil)'),
      h('option', { value: 'blank' }, 'Session vide'),
      h('option', { value: 'copy' }, 'Copie de la session actuelle (temps remis à zéro)'));
    dlg.append(
      h('h2', { id: 'ssTitle' }, 'Sessions de formation'),
      h('p', { class: 'hint' }, 'Chaque session garde ses fenêtres ouvertes, ses réglages, ses temps écoulés, ses équipes et listes, et son diaporama d\'accueil. Prépare-les à l\'avance, puis ouvre celle du jour.'),
      h('div', { class: 'col' }, idx.list.map(s => h('div', { class: 'row', style: 'align-items:center;gap:6px;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--line)' },
        h('strong', { style: 'flex:1;min-width:140px' }, (s.id === idx.cur ? '✓ ' : '') + s.name, h('small', { style: 'display:block;font-weight:400;color:var(--muted,#667)' }, 'Enregistrée le ' + fmt(s.updated))),
        s.id === idx.cur ? h('span', { class: 'hint' }, 'En cours') : h('button', { class: 'btn small primary', type: 'button', onclick: () => openId(s.id) }, 'Ouvrir'),
        h('button', { class: 'btn small', type: 'button', onclick: () => rename(s.id) }, 'Renommer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => duplicate(s.id) }, 'Dupliquer'),
        s.id === idx.cur ? null : h('button', { class: 'btn small danger', type: 'button', onclick: () => remove(s.id) }, 'Supprimer')))),
      h('h3', null, 'Nouvelle session'),
      h('div', { class: 'col' }, nameIn, modeSel,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => create(nameIn.value.trim(), modeSel.value) }, 'Créer et ouvrir'),
          h('button', { class: 'btn', type: 'button', onclick: () => saveCurrent(false) }, '💾 Enregistrer maintenant'),
          h('span', { class: 'spacer' }),
          h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Fermer'))));
  }
  function manage() { build(); if (!dlg.open) dlg.showModal(); }

  const footer = () => { const f = $('#footVersion'); if (!f) return; f.dataset.sess = ' · Session : ' + (current() ? current().name : ''); f.textContent = (f.dataset.base || f.textContent.split(' · Session')[0]) + f.dataset.sess; f.dataset.base = f.textContent.split(' · Session')[0]; };
  window.addEventListener('load', () => setTimeout(footer, 50));

  Desk.menus.sessions = () => ({ title: 'Sessions de formation', items: [
    ...idx.list.map(s => ({ icon: s.id === idx.cur ? '✓' : '📋', name: s.name, desc: s.id === idx.cur ? 'Session en cours' : 'Ouvrir cette session', run: () => openId(s.id) })),
    { icon: '➕', name: 'Gérer / créer des sessions…', desc: 'Nouvelle, renommer, dupliquer, supprimer', run: manage },
    { icon: '💾', name: 'Enregistrer maintenant', desc: 'La session en cours est aussi enregistrée automatiquement', run: () => saveCurrent(false) }] });

  return { manage, saveCurrent, openId, create, current: () => current(), list: () => idx.list };
})();
