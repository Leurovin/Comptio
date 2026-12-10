/* Bureau : barre d'outils (4 positions, sous-menus), fenêtres en pavé ou en superposition, détachables */
'use strict';

const GROUP_ORDER = ['Temps', 'Groupes', 'Hasard', 'Comptage', 'Affichage'];
const DEFAULT_SIZE = {
  minuteur: [480, 640], chrono: [460, 540], multitimer: [660, 480], multichrono: [660, 480],
  equipes: [780, 580], tirage: [780, 540], roue: [820, 620],
  de: [460, 480], multide: [600, 480], compteur: [440, 520], multicompteur: [660, 480],
  horloge: [480, 560], feu: [680, 580], frise: [800, 660]
};
const INTERACTIVE = 'input,textarea,select,button,a,canvas,label,[role=button]';

const GROUP_ICON = { Temps: '⏱️', Groupes: '👥', Hasard: '🎲', Comptage: '🔢', Affichage: '🖥️' };

const Desk = (() => {
  const el = $('#desk'), fly = $('#flyout');
  const st = Object.assign({ open: [], rects: {}, max: {}, collapsed: {}, order: [] }, Store.get('desk', {}));
  const prefs = Object.assign({ dock: 'left', layout: 'tile', size: 'm' }, Store.get('prefs', {}));
  /* valeurs anciennes ou invalides : retour aux valeurs par défaut */
  if (!['left', 'right', 'top', 'bottom'].includes(prefs.dock)) prefs.dock = 'left';
  if (!['tile', 'free'].includes(prefs.layout)) prefs.layout = 'tile';
  if (!['s', 'm', 'l'].includes(prefs.size)) prefs.size = 'm';
  if (!['auto', 'm', 's'].includes(prefs.cell)) prefs.cell = 'm';   // taille des fenêtres en pavé
  const savePrefs = () => Store.set('prefs', prefs);
  let flyKey = null;
  const menus = {};          // menus déroulants ajoutés par d'autres modules : { titre, items:[{icon,name,desc,run}] }
  const wins = new Map();            // id -> { tool, win, body, ctx, popup }
  let zTop = 20;
  const isCompact = () => document.body.classList.contains('compact');
  const isTile = () => prefs.layout === 'tile' && !isCompact();
  const baseOf = id => id.split('~')[0];
  const nOf = id => parseInt(id.split('~')[1] || '1', 10);
  const toolOf = id => Tools.find(t => t.id === baseOf(id));
  const idsOf = base => [...wins.keys()].filter(i => baseOf(i) === base);
  const titleOf = id => toolOf(id).name + (nOf(id) > 1 ? ' ' + nOf(id) : '');

  function save() {
    Store.set('desk', { open: [...wins.keys()], rects: st.rects, max: st.max, collapsed: st.collapsed, order: st.order });
  }

  /* ----- géométrie ----- */
  const size = () => ({ W: el.clientWidth || 1000, H: el.clientHeight || 600 });
  function clampRect(r) {
    const { W, H } = size();
    const w = clamp(r.w, 260, Math.max(260, W - 8)), hh = clamp(r.h, 160, Math.max(160, H - 8));
    return { x: clamp(r.x, -(w - 110), Math.max(0, W - 110)), y: clamp(r.y, 0, Math.max(0, H - 44)), w, h: hh };
  }
  function defaultRect(id) {
    const [w, hh] = DEFAULT_SIZE[baseOf(id)] || [520, 480], { W, H } = size();
    const n = wins.size;
    const x = Math.min(16 + (n % 8) * 34, Math.max(8, W - Math.min(w, W - 16) - 8));
    const y = 12 + (n % 8) * 34;
    return { x, y: Math.min(y, Math.max(8, H - 200)), w: Math.min(w, W - 16), h: Math.min(hh, H - 16) };
  }
  function applyRect(win, r) {
    win.style.left = r.x + 'px'; win.style.top = r.y + 'px'; win.style.width = r.w + 'px'; win.style.height = r.h + 'px';
  }
  function currentRect(w) {
    const win = w.win, prev = st.rects[win.dataset.id] || { h: 400 };
    return { x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.classList.contains('collapsed') ? prev.h : win.offsetHeight };
  }

  /* ----- ouverture, fermeture ----- */
  function open(id) {
    const tool = toolOf(id); if (!tool) return;
    const exist = wins.get(id);
    if (exist) { reveal(id); return; }
    const body = h('div', { class: 'win-body', tabindex: '-1' });
    const btn = (act, txt, title, cls = '') => h('button', { class: 'win-btn ' + cls, 'data-act': act, title, 'aria-label': title, type: 'button' }, txt);
    const title = h('div', { class: 'win-title' },
      h('span', { 'aria-hidden': 'true' }, tool.icon), h('span', { class: 'nm' }, titleOf(id)),
      btn('detach', '⧉', 'Détacher dans une fenêtre séparée'), btn('collapse', '–', 'Réduire'), btn('max', '▢', 'Agrandir'), btn('close', '✕', 'Fermer', 'close'));
    const handle = h('div', { class: 'win-resize', title: 'Redimensionner' });
    const win = h('section', { class: 'win', 'data-id': id, 'aria-label': titleOf(id) }, title, body, handle);
    const w = { tool, win, body, ctx: newContext(), popup: null };
    wins.set(id, w); el.append(win);
    withContext(w.ctx, () => {
      try { tool.render(body, { id, n: nOf(id), store: scopedStore(nOf(id)) }); }
      catch (err) { console.error(err); body.append(h('div', { class: 'card' }, 'Cet outil a rencontré une erreur : ' + err.message)); }
    });
    const r = clampRect(st.rects[id] || defaultRect(id)); st.rects[id] = r; applyRect(win, r);
    if (st.max[id]) win.classList.add('max');
    if (st.collapsed[id] && !isTile()) win.classList.add('collapsed');
    if (!st.order.includes(id)) st.order.push(id);
    wire(w, title, handle);
    focus(id); refresh(); save();
  }

  function close(id) {
    const w = wins.get(id); if (!w) return;
    if (w.popup) { const p = w.popup; w.popup = null; try { p.close(); } catch { } }
    disposeContext(w.ctx); w.win.remove(); wins.delete(id);
    delete st.max[id]; delete st.collapsed[id]; st.order = st.order.filter(x => x !== id);
    const front = [...wins.values()].filter(x => !x.popup).sort((a, b) => (+a.win.style.zIndex) - (+b.win.style.zIndex)).pop();
    if (front) focus(front.win.dataset.id);
    refresh(); save();
  }
  function closeAll() { [...wins.keys()].forEach(close); }

  function focus(id) {
    const w = wins.get(id); if (!w) return;
    wins.forEach(x => x.win.classList.remove('front'));
    w.win.classList.add('front'); w.win.style.zIndex = ++zTop;
  }
  function reveal(id) {
    const w = wins.get(id); if (!w) return;
    if (w.popup) { try { w.popup.focus(); } catch { } return; }
    if (w.win.classList.contains('collapsed')) { w.win.classList.remove('collapsed'); delete st.collapsed[id]; }
    focus(id); w.body.focus({ preventScroll: true }); refresh(); save();
  }
  /* Clic sur un outil de la barre : ouvre, ramène devant, ou ferme s'il est déjà devant et seul */
  function toggle(base) {
    const ids = idsOf(base);
    if (!ids.length) return open(base);
    const top = ids.slice().sort((a, b) => (+wins.get(a).win.style.zIndex || 0) - (+wins.get(b).win.style.zIndex || 0)).pop();
    const w = wins.get(top);
    if (w.popup) return reveal(top);
    if (ids.length === 1 && w.win.classList.contains('front') && !w.win.classList.contains('collapsed')) return close(top);
    reveal(top);
  }
  /* Ouvre une copie supplémentaire du même outil (ses propres réglages et son propre état) */
  function openNew(base) {
    const ids = idsOf(base);
    if (!ids.length) return open(base);
    let n = 2; while (wins.has(base + '~' + n)) n++;
    open(base + '~' + n);
  }

  function setMax(id, on) {
    const w = wins.get(id); if (!w) return;
    w.win.classList.toggle('max', on);
    if (on) { st.max[id] = true; Object.assign(w.win.style, { left: '0px', top: '0px', width: '100%', height: '100%' }); w.win.classList.remove('collapsed'); delete st.collapsed[id]; }
    else { delete st.max[id]; if (isTile()) tile(); else applyRect(w.win, clampRect(st.rects[id])); }
    save(); w.body.focus({ preventScroll: true });
  }
  function setCollapsed(id, on) {
    const w = wins.get(id); if (!w) return;
    w.win.classList.toggle('collapsed', on); on ? st.collapsed[id] = true : delete st.collapsed[id]; save();
  }

  /* ----- interactions : déplacer, redimensionner, boutons ----- */
  function wire(w, title, handle) {
    const id = w.win.dataset.id, win = w.win;
    win.addEventListener('pointerdown', e => {
      if (!win.classList.contains('front')) focus(id);
      if (!e.target.closest(INTERACTIVE)) w.body.focus({ preventScroll: true });
    }, true);
    title.addEventListener('pointerdown', e => {
      if (e.target.closest('.win-btn') || isCompact() || win.classList.contains('max') || e.button > 0) return;
      e.preventDefault(); title.setPointerCapture(e.pointerId); document.body.classList.add('dragging');
      const sx = e.clientX, sy = e.clientY, ox = win.offsetLeft, oy = win.offsetTop, { W, H } = size();
      if (isTile()) {            // pavé : on glisse la fenêtre sur une autre pour échanger leurs places
        win.classList.add('lift');
        const mvT = ev => { win.style.left = ox + ev.clientX - sx + 'px'; win.style.top = oy + ev.clientY - sy + 'px'; };
        const upT = ev => {
          title.removeEventListener('pointermove', mvT); title.removeEventListener('pointerup', upT); title.removeEventListener('pointercancel', upT);
          const dr = el.getBoundingClientRect(), px = ev.clientX - dr.left, py = ev.clientY - dr.top;
          const hit = [...wins.values()].find(o => o !== w && !o.popup && !o.win.classList.contains('max') &&
            px >= o.win.offsetLeft && px <= o.win.offsetLeft + o.win.offsetWidth && py >= o.win.offsetTop && py <= o.win.offsetTop + o.win.offsetHeight);
          document.body.classList.remove('dragging'); win.classList.remove('lift');
          if (hit && ev.type === 'pointerup') {
            const ord = orderIds(), a = ord.indexOf(id), b = ord.indexOf(hit.win.dataset.id);
            if (a > -1 && b > -1) { ord.splice(a, 1); ord.splice(b, 0, id); st.order = ord; }
          }
          tile(); save();
        };
        title.addEventListener('pointermove', mvT); title.addEventListener('pointerup', upT); title.addEventListener('pointercancel', upT);
        return;
      }
      const mv = ev => {
        win.style.left = clamp(ox + ev.clientX - sx, -(win.offsetWidth - 110), W - 110) + 'px';
        win.style.top = clamp(oy + ev.clientY - sy, 0, H - 44) + 'px';
      };
      const up = () => {
        title.removeEventListener('pointermove', mv); title.removeEventListener('pointerup', up); title.removeEventListener('pointercancel', up);
        document.body.classList.remove('dragging'); st.rects[id] = currentRect(w); save();
      };
      title.addEventListener('pointermove', mv); title.addEventListener('pointerup', up); title.addEventListener('pointercancel', up);
    });
    handle.addEventListener('pointerdown', e => {
      if (isCompact() || isTile() || e.button > 0) return;
      e.preventDefault(); e.stopPropagation(); handle.setPointerCapture(e.pointerId); document.body.classList.add('dragging');
      const sx = e.clientX, sy = e.clientY, ow = win.offsetWidth, oh = win.offsetHeight;
      const mv = ev => {
        win.style.width = Math.max(260, ow + ev.clientX - sx) + 'px';
        win.style.height = Math.max(160, oh + ev.clientY - sy) + 'px';
      };
      const up = () => {
        handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
        document.body.classList.remove('dragging'); st.rects[id] = currentRect(w); save();
      };
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
    });
    title.addEventListener('click', e => {
      const b = e.target.closest('.win-btn'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'close') close(id);
      else if (act === 'max') setMax(id, !win.classList.contains('max'));
      else if (act === 'collapse' && !isTile()) setCollapsed(id, !win.classList.contains('collapsed'));
      else if (act === 'detach') detach(id);
    });
    title.addEventListener('dblclick', e => { if (!e.target.closest('.win-btn') && !isCompact()) setMax(id, !win.classList.contains('max')); });
  }

  /* ----- détachement dans une vraie fenêtre (au-dessus du navigateur, déplaçable sur le bureau) ----- */
  async function detach(id) {
    const w = wins.get(id); if (!w || w.popup) return;
    const r = w.win.getBoundingClientRect();
    const width = Math.round(Math.max(320, r.width)), height = Math.round(Math.max(240, r.height - 40));
    let pw = null;
    if (window.documentPictureInPicture && !Desk.noPip) {
      try { pw = await documentPictureInPicture.requestWindow({ width, height }); } catch { pw = null; }
    }
    if (!pw) pw = window.open('', 'baobar-' + id, 'popup=yes,width=' + width + ',height=' + height + ',left=' + Math.round(window.screenX + r.left + 40) + ',top=' + Math.round(window.screenY + r.top + 80));
    if (!pw) { toast('Le navigateur a bloqué la fenêtre. Autorise les fenêtres surgissantes pour ce site.', { ms: 7000 }); return; }
    const doc = pw.document;
    doc.title = titleOf(id) + ' — BAObar';
    doc.documentElement.lang = 'fr';
    const meta = doc.createElement('meta'); meta.name = 'viewport'; meta.content = 'width=device-width, initial-scale=1'; doc.head.append(meta);
    $$('link[rel=stylesheet]').forEach(l => { const n = doc.createElement('link'); n.rel = 'stylesheet'; n.href = l.href; doc.head.append(n); });
    doc.body.className = 'pop';
    doc.body.append(w.body);
    doc.addEventListener('pointerdown', e => { if (!e.target.closest(INTERACTIVE)) w.body.focus({ preventScroll: true }); }, true);
    w.popup = pw; w.win.classList.add('detached');
    pw.addEventListener('pagehide', () => {
      if (w.popup !== pw) return;
      w.popup = null;
      if (!wins.has(id)) return;
      w.win.insertBefore(w.body, w.win.querySelector('.win-resize')); w.win.classList.remove('detached');
      focus(id); refresh(); save();
    });
    refresh();
  }
  window.addEventListener('pagehide', () => wins.forEach(w => { if (w.popup) { const p = w.popup; w.popup = null; try { p.close(); } catch { } } }));

  /* ----- mosaïque ----- */
  function arrange() {
    if (isTile()) return tile();
    const list = [...wins.values()].filter(w => !w.popup);
    if (!list.length) return;
    const { W, H } = size(), n = list.length, cols = Math.min(Math.ceil(Math.sqrt(n)), Math.max(1, Math.floor(W / 340))), rows = Math.ceil(n / cols), gap = 8;
    const cw = Math.floor((W - gap * (cols + 1)) / cols), ch = Math.floor((H - gap * (rows + 1)) / rows);
    list.forEach((w, i) => {
      const id = w.win.dataset.id, c = i % cols, r = Math.floor(i / cols);
      w.win.classList.remove('max', 'collapsed'); delete st.max[id]; delete st.collapsed[id];
      st.rects[id] = { x: gap + c * (cw + gap), y: gap + r * (ch + gap), w: cw, h: ch };
      applyRect(w.win, st.rects[id]);
    });
    save();
  }

  /* ----- pavé : les fenêtres se partagent toute la surface, sans se chevaucher ----- */
  const orderIds = () => {
    const ids = [...wins.keys()], ord = st.order.filter(i => ids.includes(i));
    ids.forEach(i => { if (!ord.includes(i)) ord.push(i); });
    return ord;
  };
  function tile() {
    if (!isTile()) return;
    const list = orderIds().map(id => wins.get(id)).filter(w => w && !w.popup);
    const n = list.length; if (!n) return;
    const { W, H } = size(), gap = 6;
    const fixed = prefs.cell !== 'auto';
    if (fixed) {   // fenêtres de taille compacte (comme la fenêtre « dé »), côte à côte, qui passent à la ligne
      const CW = prefs.cell === 's' ? 300 : 400, CH = prefs.cell === 's' ? 340 : 470;
      const cols = Math.max(1, Math.min(n, Math.floor((W - gap) / (CW + gap))));
      const rows = Math.ceil(n / cols);
      const cw = (W - gap * (cols + 1)) / cols;
      let chh = Math.min(CH, (H - gap * (rows + 1)) / rows);
      chh = Math.max(chh, Math.min(CH, 260));
      list.forEach((w, i) => {
        const r = Math.floor(i / cols), c = i % cols, id = w.win.dataset.id;
        w.win.classList.remove('collapsed'); delete st.collapsed[id];
        if (w.win.classList.contains('max')) return;
        applyRect(w.win, { x: Math.round(gap + c * (cw + gap)), y: Math.round(gap + r * (chh + gap)), w: Math.round(cw), h: Math.round(chh) });
      });
      el.style.overflowY = (rows * (chh + gap) + gap > H) ? 'auto' : 'hidden';
      return;
    }
    el.style.overflowY = 'hidden';
    let cols = 1, bestScore = Infinity;
    for (let c = 1; c <= n; c++) {            // le nombre de colonnes qui donne des cases proches du format 4:3
      const rows = Math.ceil(n / c), cw = (W - gap * (c + 1)) / c, chh = (H - gap * (rows + 1)) / rows;
      let score = Math.abs(Math.log(cw / chh / 1.3));
      if (cw < 300) score += 2 + (300 - cw) / 100;
      if (chh < 220) score += 2 + (220 - chh) / 100;
      if (score < bestScore) { bestScore = score; cols = c; }
    }
    const rows = Math.ceil(n / cols), base = Math.floor(n / rows), extra = n % rows, chh = (H - gap * (rows + 1)) / rows;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const count = base + (r < extra ? 1 : 0), cw = (W - gap * (count + 1)) / count;
      for (let c = 0; c < count; c++) {
        const w = list[idx++], id = w.win.dataset.id;
        w.win.classList.remove('collapsed'); delete st.collapsed[id];
        if (w.win.classList.contains('max')) continue;
        applyRect(w.win, { x: Math.round(gap + c * (cw + gap)), y: Math.round(gap + r * (chh + gap)), w: Math.round(cw), h: Math.round(chh) });
      }
    }
  }
  function placeAll() {
    if (isTile()) return tile();
    wins.forEach(w => { const id = w.win.dataset.id; if (!w.win.classList.contains('max') && st.rects[id]) { st.rects[id] = clampRect(st.rects[id]); applyRect(w.win, st.rects[id]); } });
  }

  /* ----- barre d'outils : boutons de groupes et sous-menus ----- */
  function renderDock() {
    const box = $('#dkGroups'); box.innerHTML = '';
    GROUP_ORDER.forEach(g => {
      const n = [...wins.keys()].filter(id => toolOf(id)?.group === g).length;
      box.append(h('button', { class: 'dk grp' + (flyKey === g ? ' on' : ''), type: 'button', title: g, 'aria-label': g, 'aria-haspopup': 'menu', 'aria-expanded': String(flyKey === g), 'data-group': g,
        onclick: () => toggleFlyout(g) }, GROUP_ICON[g], n ? h('span', { class: 'n' }, n) : null));
    });
    $$('[data-fly]').forEach(b => { b.classList.toggle('on', flyKey === b.dataset.fly); b.setAttribute('aria-expanded', String(flyKey === b.dataset.fly)); });
    const bl = $('#btnLayout'), tiled = prefs.layout === 'tile';
    bl.textContent = tiled ? '▦' : '❐';
    bl.title = tiled ? 'Mise en page : pavé. Cliquer pour passer en superposition.' : 'Mise en page : superposition. Cliquer pour passer en pavé.';
    bl.setAttribute('aria-label', bl.title); bl.classList.toggle('on', tiled);
    $('#btnArrange').style.display = tiled ? 'none' : '';
  }
  function toolRow(t) {
    const ids = idsOf(t.id), det = ids.some(i => wins.get(i).popup);
    return h('div', { class: 'fo-row' },
      h('button', { class: 'fo-btn' + (ids.length ? ' open' : '') + (det ? ' detached' : ''), type: 'button', role: 'menuitem', onclick: () => { closeFlyout(); toggle(t.id); } },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, t.icon), h('span', { class: 'fo-name' }, t.name, h('small', null, t.desc)), ids.length > 1 ? h('span', { class: 'n' }, ids.length) : null),
      h('button', { class: 'fo-plus', type: 'button', title: 'Ouvrir une autre fenêtre « ' + t.name + ' »', 'aria-label': 'Ouvrir un autre ' + t.name, onclick: () => { closeFlyout(); openNew(t.id); } }, '+'));
  }
  function buildGroup(g) {
    fly.append(h('div', { class: 'fo-title' }, GROUP_ICON[g] + ' ' + g));
    Tools.filter(t => t.group === g).forEach(t => fly.append(toolRow(t)));
  }
  function buildAll() {
    fly.append(h('div', { class: 'fo-title' }, '☰ Tous les outils'));
    const wrap = h('div', { class: 'fo-all' });
    GROUP_ORDER.forEach(g => {
      const list = Tools.filter(t => t.group === g); if (!list.length) return;
      wrap.append(h('div', { class: 'fo-group' }, h('div', { class: 'fo-title' }, GROUP_ICON[g] + ' ' + g), list.map(toolRow)));
    });
    fly.append(wrap);
  }
  function buildMenu(def) {
    fly.append(h('div', { class: 'fo-title' }, def.title));
    def.items.forEach(it => fly.append(h('div', { class: 'fo-row' },
      h('button', { class: 'fo-btn', type: 'button', role: 'menuitem', onclick: () => { closeFlyout(); it.run(); } },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, it.icon), h('span', { class: 'fo-name' }, it.name, it.desc ? h('small', null, it.desc) : null)))));
  }
  function placeFlyout(btn) {
    const r = btn.getBoundingClientRect(), f = fly.getBoundingClientRect(), d = document.body.dataset.dock, vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, m = 6;
    let x = r.left, y = r.top;
    if (d === 'left') { x = r.right + m; y = r.top; }
    else if (d === 'right') { x = r.left - f.width - m; y = r.top; }
    else if (d === 'top') { x = r.left; y = r.bottom + m; }
    else { x = r.left; y = r.top - f.height - m; }
    fly.style.left = clamp(x, m, Math.max(m, vw - f.width - m)) + 'px';
    fly.style.top = clamp(y, m, Math.max(m, vh - f.height - m)) + 'px';
  }
  function openFlyout(key) {
    flyKey = key; fly.innerHTML = ''; fly.classList.toggle('wide', key === 'all');
    if (key === 'all') buildAll(); else if (menus[key]) buildMenu(menus[key]()); else buildGroup(key);
    fly.hidden = false; renderDock();
    placeFlyout($('[data-fly="' + key + '"]') || $('#dkGroups [data-group="' + key + '"]'));
  }
  function closeFlyout() { if (flyKey === null) return; flyKey = null; fly.hidden = true; renderDock(); }
  function toggleFlyout(key) { flyKey === key ? closeFlyout() : openFlyout(key); }
  document.addEventListener('pointerdown', e => { if (flyKey !== null && !e.target.closest('#flyout, .dk.grp, [data-fly]')) closeFlyout(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFlyout(); });

  function setPref(k, v) {
    prefs[k] = v; savePrefs(); closeFlyout(); applyPrefs();
    if (k === 'layout') placeAll();
    refresh(); setTimeout(layout, 0);
  }
  function applyPrefs() {
    const compact = document.documentElement.clientWidth < 600;
    document.body.classList.toggle('compact', compact);
    const side = prefs.dock === 'left' || prefs.dock === 'right';
    document.body.dataset.dock = compact && side ? 'bottom' : prefs.dock;
    document.body.dataset.size = prefs.size; document.body.dataset.layout = prefs.layout;
  }
  function refresh() {
    renderDock(); tile();
    document.body.classList.toggle('empty', ![...wins.values()].some(w => !w.popup));
  }

  /* ----- adaptation à la taille de l'écran ----- */
  function layout() {
    applyPrefs(); placeAll();
    if (flyKey !== null) closeFlyout();
  }

  function init() {
    Loop.start();
    applyPrefs();
    $('#btnLayout').addEventListener('click', () => setPref('layout', prefs.layout === 'tile' ? 'free' : 'tile'));
    $('#btnArrange').addEventListener('click', arrange);
    $('#btnCloseAll').addEventListener('click', closeAll);
    $$('[data-fly]').forEach(b => b.addEventListener('click', () => toggleFlyout(b.dataset.fly)));
    Welcome.init(el); refresh();
    new ResizeObserver(layout).observe(el);
    window.addEventListener('resize', layout);
    (st.open || []).forEach(open);
    refresh();
  }
  return { init, open, openNew, close, closeAll, toggle, arrange, detach, tile, wins, st, prefs, setPref, menus, noPip: false };
})();
