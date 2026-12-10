/* Outil Participation (formateur) : questions, QR code pour les stagiaires, résultats en direct */
'use strict';

registerTool({
  id: 'participation', name: 'Participation', icon: '📊', group: 'Groupes', desc: 'Questions aux stagiaires (QCM, nuage de mots…), résultats en direct',
  render(root, inst) {
    const el = Part.el;
    const rnd = (n, set) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join('');
    const st = Object.assign({ api: '', room: '', key: '', title: '', questions: [], cur: 0, tab: 'q' }, inst.store.get('participation', {}));
    if (!st.room) st.room = rnd(5, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
    if (!st.key) st.key = rnd(24, 'abcdefghijkmnpqrstuvwxyz23456789');
    const save = () => inst.store.set('participation', st);
    save();
    const voteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'vote.html?r=' + st.room + '&api=' + encodeURIComponent(st.api);
    const body = el('div', { class: 'col' }), tabs = el('div', { class: 'chips' });
    const status = el('div', { class: 'hint', role: 'status' });
    let pollT = 0, active = '', revealed = false, open = true;
    root.append(tabs, body);

    const say = (t, bad) => { status.textContent = t; status.style.color = bad ? '#b91c1c' : ''; };
    const api = (a, data, post) => Part.call(st.api, a, Object.assign({ room: st.room }, data), post);
    const publish = async () => {
      const r = await api('publish', { key: st.key, title: st.title, questions: st.questions }, true);
      if (!r.ok) throw new Error(r.err || 'Erreur'); return r;
    };

    function qrBox(size) {
      const box = el('div', { style: 'background:#fff;padding:8px;border-radius:12px;display:inline-block;line-height:0' });
      try { const q = qrcode(0, 'M'); q.addData(voteUrl()); q.make(); box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 1, scalable: true }); const s = box.firstChild; if (s) { s.style.width = size + 'px'; s.style.height = size + 'px'; } }
      catch { box.textContent = 'QR code indisponible'; box.style.lineHeight = '1.2'; }
      return box;
    }

    /* ---------- Réglages ---------- */
    function tabSettings() {
      const apiIn = el('input', { type: 'text', value: st.api, placeholder: 'https://script.google.com/macros/s/…/exec', oninput: e => { st.api = e.target.value.trim(); save(); } });
      const roomIn = el('input', { type: 'text', value: st.room, maxlength: 12, style: 'width:140px;text-transform:uppercase', oninput: e => { st.room = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); save(); } });
      const titleIn = el('input', { type: 'text', value: st.title, placeholder: 'Titre affiché aux stagiaires', oninput: e => { st.title = e.target.value; save(); } });
      const link = el('input', { type: 'text', readonly: true, value: st.api ? voteUrl() : '', onclick: e => e.target.select() });
      const qrWrap = el('div', { class: 'row center' }, st.api ? qrBox(220) : null);
      const refresh = () => { link.value = st.api ? voteUrl() : ''; qrWrap.innerHTML = ''; if (st.api) qrWrap.append(qrBox(220)); };
      apiIn.addEventListener('change', refresh); roomIn.addEventListener('change', refresh);
      body.append(
        el('p', { class: 'hint' }, 'Les stagiaires répondent depuis leur téléphone en scannant le QR code. Il faut un petit serveur gratuit (Google Apps Script) : voir le fichier gas/LISEZMOI.md.'),
        el('label', { class: 'lab' }, 'Adresse du serveur (URL se terminant par /exec)', apiIn),
        el('div', { class: 'row' },
          el('button', { class: 'btn small', type: 'button', onclick: async () => { say('Test…'); try { const r = await Part.call(st.api, 'ping', {}); say(r.ok ? '✓ Serveur joint (version ' + r.v + ')' : 'Réponse inattendue', !r.ok); } catch { say('Serveur injoignable : vérifie l\'adresse et le déploiement (accès « Tout le monde »).', true); } } }, 'Tester le serveur')),
        el('div', { class: 'row' }, el('label', { class: 'lab' }, 'Code de la salle', roomIn),
          el('button', { class: 'btn small', type: 'button', title: 'Nouveau code et nouvelle clé : les anciens résultats restent dans le tableur', onclick: () => { if (!confirm('Générer une nouvelle salle ? Les stagiaires devront rescanner le QR code.')) return; st.room = rnd(5, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'); st.key = rnd(24, 'abcdefghijkmnpqrstuvwxyz23456789'); save(); show(); } }, 'Nouvelle salle')),
        el('label', { class: 'lab' }, 'Titre', titleIn),
        el('div', { class: 'row' }, el('button', { class: 'btn primary', type: 'button', onclick: async () => { say('Publication…'); try { await publish(); say('✓ Questions publiées (' + st.questions.length + ')'); } catch (e) { say(String(e.message || e), true); } } }, 'Publier les questions')),
        el('label', { class: 'lab' }, 'Lien pour les stagiaires', link),
        el('div', { class: 'row' }, el('button', { class: 'btn small', type: 'button', onclick: () => { link.select(); try { navigator.clipboard.writeText(link.value); say('Lien copié'); } catch { say('Sélectionne et copie le lien'); } } }, 'Copier le lien')),
        qrWrap);
    }

    /* ---------- Questions ---------- */
    function tabQuestions() {
      const list = el('div', { class: 'col' });
      const rebuild = () => show();
      const typeSel = q => el('select', { 'aria-label': 'Type de question', onchange: e => { q.type = e.target.value; if (!Part.isChoice(q.type) && q.type !== 'rank') q.correct = undefined; save(); rebuild(); } },
        Object.entries(Part.TYPES).map(([v, t]) => el('option', { value: v, selected: q.type === v }, t)));
      st.questions.forEach((q, k) => {
        const hasOpts = q.type === 'choice' || q.type === 'rank';
        const card = el('div', { class: 'card col', style: 'padding:12px' },
          el('div', { class: 'row' }, el('strong', null, (k + 1) + '.'), typeSel(q),
            el('input', { type: 'text', value: q.serie || '', placeholder: 'Série (A, B…)', style: 'width:110px', 'aria-label': 'Série', oninput: e => { q.serie = e.target.value; save(); } }),
            el('span', { class: 'spacer' }),
            el('button', { class: 'btn small', type: 'button', title: 'Monter', onclick: () => { if (k > 0) { [st.questions[k - 1], st.questions[k]] = [st.questions[k], st.questions[k - 1]]; save(); rebuild(); } } }, '↑'),
            el('button', { class: 'btn small', type: 'button', title: 'Descendre', onclick: () => { if (k < st.questions.length - 1) { [st.questions[k + 1], st.questions[k]] = [st.questions[k], st.questions[k + 1]]; save(); rebuild(); } } }, '↓'),
            el('button', { class: 'btn small danger', type: 'button', title: 'Supprimer', onclick: () => { if (confirm('Supprimer cette question ?')) { st.questions.splice(k, 1); save(); rebuild(); } } }, '✕')),
          el('textarea', { rows: 2, placeholder: 'Texte de la question', 'aria-label': 'Texte de la question', value: q.text || '', oninput: e => { q.text = e.target.value; save(); } }),
          hasOpts ? el('label', { class: 'lab' }, 'Réponses proposées (une par ligne)', el('textarea', { rows: 4, value: (q.options || []).join('\n'), oninput: e => { q.options = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); save(); } })) : null,
          q.type === 'choice' ? el('div', { class: 'row' },
            el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !!q.multi, onchange: e => { q.multi = e.target.checked; save(); } }), 'Plusieurs réponses possibles'),
            el('label', { class: 'lab', style: 'flex-direction:row;align-items:center;gap:6px' }, 'Bonnes réponses (n°)', el('input', { type: 'text', value: (q.correct || []).map(i => i + 1).join(','), placeholder: 'ex. 1,3', style: 'width:90px', oninput: e => { const v = e.target.value.split(/[,; ]+/).map(s => parseInt(s, 10) - 1).filter(n => n >= 0); q.correct = v.length ? v : undefined; save(); } }))) : null,
          q.type === 'truefalse' ? el('label', { class: 'lab', style: 'flex-direction:row;align-items:center;gap:6px' }, 'Bonne réponse', el('select', { onchange: e => { q.correct = e.target.value === '' ? undefined : [parseInt(e.target.value, 10)]; save(); } },
            el('option', { value: '' }, '—'), el('option', { value: '0', selected: q.correct && q.correct[0] === 0 }, 'Vrai'), el('option', { value: '1', selected: q.correct && q.correct[0] === 1 }, 'Faux'))) : null,
          q.type === 'number' ? el('label', { class: 'lab', style: 'flex-direction:row;align-items:center;gap:6px' }, 'Valeur attendue (facultatif)', el('input', { type: 'text', value: typeof q.correct === 'number' ? String(q.correct) : '', style: 'width:90px', oninput: e => { const v = parseFloat(e.target.value.replace(',', '.')); q.correct = isFinite(v) ? v : undefined; save(); } })) : null,
          q.type === 'cloud' ? el('label', { class: 'lab', style: 'flex-direction:row;align-items:center;gap:6px' }, 'Mots par stagiaire', el('select', { onchange: e => { q.max = parseInt(e.target.value, 10); save(); } }, [1, 2, 3, 4, 5].map(n => el('option', { value: n, selected: (q.max || 3) === n }, n)))) : null);
        list.append(card);
      });
      const add = el('div', { class: 'row' },
        el('button', { class: 'btn primary', type: 'button', onclick: () => { const last = st.questions[st.questions.length - 1]; st.questions.push({ id: Part.nid(), type: 'choice', text: '', options: ['', ''].map((_, i) => 'Réponse ' + (i + 1)), serie: last ? last.serie : '' }); save(); rebuild(); } }, '+ Ajouter une question'),
        el('button', { class: 'btn', type: 'button', onclick: async () => { say('Publication…'); try { await publish(); say('✓ Questions publiées (' + st.questions.length + ')'); } catch (e) { say(String(e.message || e), true); } } }, 'Publier'));
      body.append(st.questions.length ? null : el('p', { class: 'hint' }, 'Aucune question. Ajoute-en une ; types possibles : choix multiple, vrai/faux, humeur, réponse courte, réponse libre, nombre, nuage de mots, classement.'), list, add);
    }

    /* ---------- En direct ---------- */
    function tabLive() {
      if (!st.api) { body.append(el('p', { class: 'hint' }, 'Renseigne d\'abord l\'adresse du serveur dans l\'onglet Réglages.')); return; }
      if (!st.questions.length) { body.append(el('p', { class: 'hint' }, 'Ajoute des questions dans l\'onglet Questions.')); return; }
      st.cur = Math.min(Math.max(0, st.cur), st.questions.length - 1);
      const sel = el('select', { 'aria-label': 'Question', style: 'flex:1;min-width:0', onchange: e => { st.cur = parseInt(e.target.value, 10); save(); show(); } },
        st.questions.map((q, i) => el('option', { value: i, selected: i === st.cur }, (i + 1) + '. ' + (q.serie ? '[' + q.serie + '] ' : '') + (q.text || '(sans texte)').slice(0, 50))));
      const q = st.questions[st.cur], resBox = el('div', { class: 'card', style: 'min-height:90px' }), info = el('div', { class: 'hint' });
      const go = d => { st.cur = Math.min(Math.max(0, st.cur + d), st.questions.length - 1); save(); show(); };
      const act = async fn => { try { await fn(); await poll(); } catch (e) { say(String(e.message || e), true); } };
      const isActive = () => active === q.id;
      const btnAct = el('button', { class: 'btn primary', type: 'button', onclick: () => act(async () => { say('…'); await publish(); const r = await api('setActive', { key: st.key, activeId: q.id }, true); if (!r.ok) throw new Error(r.err); say('✓ Question envoyée aux stagiaires'); }) }, '▶ Lancer');
      const btnStop = el('button', { class: 'btn', type: 'button', onclick: () => act(async () => { const r = await api('setActive', { key: st.key, activeId: '' }, true); if (!r.ok) throw new Error(r.err); }) }, '⏹ Arrêter');
      const btnRev = el('button', { class: 'btn', type: 'button', onclick: () => act(async () => { const r = await api('setActive', { key: st.key, revealed: !revealed }, true); if (!r.ok) throw new Error(r.err); }) }, '👁 Résultats aux stagiaires');
      const btnOpen = el('button', { class: 'btn', type: 'button', onclick: () => act(async () => { const r = await api('setActive', { key: st.key, open: !open }, true); if (!r.ok) throw new Error(r.err); }) }, '🔒 Fermer les votes');
      const btnClr = el('button', { class: 'btn danger', type: 'button', onclick: () => { if (confirm('Effacer toutes les réponses de cette question ?')) act(async () => { const r = await api('reset', { key: st.key, q: q.id }, true); if (!r.ok) throw new Error(r.err); }); } }, '🗑 Effacer');
      const paintBtns = () => { btnAct.disabled = isActive(); btnStop.disabled = !active; btnRev.disabled = !isActive(); btnRev.textContent = revealed ? '🙈 Masquer les résultats' : '👁 Résultats aux stagiaires'; btnOpen.disabled = !isActive(); btnOpen.textContent = open ? '🔒 Fermer les votes' : '🔓 Rouvrir les votes'; btnClr.disabled = !isActive(); };
      body.append(
        el('div', { class: 'row', style: 'flex-wrap:nowrap' }, el('button', { class: 'btn small', type: 'button', onclick: () => go(-1) }, '◀'), sel, el('button', { class: 'btn small', type: 'button', onclick: () => go(1) }, '▶')),
        el('h3', { style: 'margin:4px 0;font-size:1.3rem' }, q.text || '(question sans texte)'),
        el('div', { class: 'row' }, btnAct, btnStop), el('div', { class: 'row' }, btnRev, btnOpen, btnClr), info, resBox,
        el('div', { class: 'row' },
          el('button', { class: 'btn small', type: 'button', onclick: exportCsv }, '⬇ Exporter les résultats (CSV)'),
          el('details', null, el('summary', { class: 'hint' }, 'QR code'), qrBox(200))));
      let busy = false;
      async function poll() {
        if (busy || !root.isConnected) return; busy = true;
        try {
          const r = await Part.call(st.api, 'state', { room: st.room });
          if (!r.ok) { if (r.err === 'salle inconnue') { info.textContent = 'Salle non publiée : clique sur « Lancer » (ou « Publier » dans Questions).'; } else info.textContent = r.err; busy = false; paintBtns(); return; }
          active = r.state.activeId; revealed = r.state.revealed; open = r.state.open;
          info.textContent = isActive() ? (revealed ? 'Résultats affichés aux stagiaires.' : (open ? 'Question ouverte : les stagiaires répondent.' : 'Votes fermés.')) : (active ? 'Une autre question est en cours (n° ' + (st.questions.findIndex(x => x.id === active) + 1) + ').' : 'Aucune question en cours.');
          paintBtns();
          const rr = await Part.call(st.api, 'results', { room: st.room, q: q.id, key: st.key });
          if (rr.ok) { resBox.innerHTML = ''; resBox.append(Part.results(q, rr.answers, { showCorrect: true })); }
        } catch { info.textContent = 'Serveur injoignable.'; }
        busy = false;
      }
      paintBtns(); poll(); clearInterval(pollT); pollT = setInterval(() => { if (st.tab !== 'live' || !root.isConnected) { clearInterval(pollT); return; } poll(); }, 2500);
    }

    async function exportCsv() {
      try {
        const r = await Part.call(st.api, 'export', { room: st.room, key: st.key });
        if (!r.ok) throw new Error(r.err);
        const esc = v => '"' + String(v).replace(/"/g, '""') + '"', rows = [['Question', 'Type', 'Réponse'].map(esc).join(';')];
        (r.state.questions || []).forEach((q, i) => {
          const o = Part.opts(q);
          r.votes.filter(v => v.q === q.id).forEach(v => {
            const a = v.a, txt = Part.isChoice(q.type) ? (Array.isArray(a) ? a : [a]).map(x => o[x]).join(' + ') : q.type === 'rank' ? (a || []).map(x => o[x]).join(' > ') : Array.isArray(a) ? a.join(', ') : a;
            rows.push([(i + 1) + '. ' + q.text, Part.TYPES[q.type], txt].map(esc).join(';'));
          });
        });
        const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const a = el('a', { href: URL.createObjectURL(blob), download: 'participation-' + st.room + '.csv' });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (e) { say('Export impossible : ' + (e.message || e), true); }
    }

    function show() {
      clearInterval(pollT);
      tabs.innerHTML = '';
      [['q', 'Questions'], ['live', 'En direct'], ['set', 'Réglages']].forEach(([k, t]) => tabs.append(el('button', { class: 'chip' + (st.tab === k ? ' on' : ''), type: 'button', onclick: () => { st.tab = k; save(); show(); } }, t)));
      body.innerHTML = ''; status.textContent = '';
      if (st.tab === 'live') tabLive(); else if (st.tab === 'set') tabSettings(); else tabQuestions();
      body.append(status);
    }
    if (!st.api) st.tab = 'set';
    show();
  }
});
