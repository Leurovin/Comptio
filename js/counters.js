/* Compteur et multi-compteur */
'use strict';

registerTool({
  id: 'compteur', name: 'Compteur', icon: '🔢', group: 'Comptage', desc: 'Un grand compteur plus / moins',
  render(root, inst) {
    let st = inst.store.get('compteur', { n: 0, step: 1, label: '' });
    const save = () => inst.store.set('compteur', st);
    const num = h('div', { class: 'digits xl' });
    const paint = () => { num.textContent = st.n; $$('.chip', stepBox).forEach(c => c.classList.toggle('on', +c.dataset.s === st.step)); };
    const chg = d => { st.n += d * st.step; save(); paint(); };
    const stepBox = h('div', { class: 'chips' }, [1, 2, 5, 10, 50, 100].map(s =>
      h('button', { class: 'chip', 'data-s': s, onclick: () => { st.step = s; save(); paint(); } }, '± ' + s)));
    const label = h('input', { type: 'text', class: 'title-in', value: st.label, placeholder: 'Ce que tu comptes (facultatif)',
      style: 'text-align:center;font-size:1.3rem;font-weight:650;border:1px dashed var(--line)', oninput: e => { st.label = e.target.value; save(); } });
    root.append(h('div', { class: 'card col' }, label, num,
      h('div', { class: 'counter' }, h('div', { class: 'btnrow' },
        h('button', { class: 'btn', style: 'font-size:2.6rem;min-height:96px', 'aria-label': 'Moins', onclick: () => chg(-1) }, '−'),
        h('button', { class: 'btn primary', style: 'font-size:2.6rem;min-height:96px', 'aria-label': 'Plus', onclick: () => chg(1) }, '+'))),
      h('div', { class: 'row center' }, stepBox, h('button', { class: 'btn small danger', onclick: () => { st.n = 0; save(); paint(); } }, 'Remettre à zéro')),
      h('div', { class: 'hint', style: 'text-align:center' }, 'Clavier : flèches haut et bas, ou touches + et −.')));
    paint();
    onKey(root, e => {
      if (e.key === 'ArrowUp' || e.key === '+') { e.preventDefault(); chg(1); }
      else if (e.key === 'ArrowDown' || e.key === '-') { e.preventDefault(); chg(-1); }
    });
  }
});

registerTool({
  id: 'multicompteur', name: 'Multi-compteur', icon: '📊', group: 'Comptage', desc: 'Scores et votes par équipe',
  render(root, inst) {
    let st = inst.store.get('multicompteur', {
      step: 1, items: [{ id: uid(), label: 'Équipe 1', n: 0 }, { id: uid(), label: 'Équipe 2', n: 0 }, { id: uid(), label: 'Équipe 3', n: 0 }]
    });
    const save = () => inst.store.set('multicompteur', st);
    const list = h('div', { class: 'cards' });
    const total = h('strong', { class: 'digits md' });
    const stepBox = h('div', { class: 'chips' }, [1, 2, 5, 10].map(s =>
      h('button', { class: 'chip', 'data-s': s, onclick: () => { st.step = s; save(); paintStep(); } }, '± ' + s)));
    const paintStep = () => $$('.chip', stepBox).forEach(c => c.classList.toggle('on', +c.dataset.s === st.step));
    function paintAll() {
      list.innerHTML = '';
      const max = Math.max(...st.items.map(i => i.n));
      st.items.forEach(it => {
        const val = h('div', { class: 'digits lg' }, it.n);
        const leader = st.items.length > 1 && it.n === max && max > 0;
        const card = h('div', { class: 'card mini counter', style: leader ? 'border-color:var(--ok);box-shadow:0 0 0 3px #d8f3e3' : '' },
          h('div', { class: 'row' },
            h('input', { type: 'text', class: 'title-in', value: it.label, 'aria-label': 'Nom', onchange: e => { it.label = e.target.value; save(); } }),
            h('span', { class: 'spacer' }),
            h('button', { class: 'btn small danger', 'aria-label': 'Supprimer', onclick: () => { st.items = st.items.filter(x => x !== it); save(); paintAll(); } }, '✕')),
          val,
          h('div', { class: 'btnrow' },
            h('button', { class: 'btn', 'aria-label': 'Moins', onclick: () => { it.n -= st.step; save(); paintAll(); } }, '−'),
            h('button', { class: 'btn primary', 'aria-label': 'Plus', onclick: () => { it.n += st.step; save(); paintAll(); } }, '+')));
        list.append(card);
      });
      total.textContent = 'Total : ' + st.items.reduce((a, b) => a + b.n, 0);
      paintStep();
    }
    root.append(
      h('div', { class: 'row', style: 'margin-bottom:14px' },
        h('button', { class: 'btn primary', onclick: () => { st.items.push({ id: uid(), label: 'Compteur ' + (st.items.length + 1), n: 0 }); save(); paintAll(); } }, '+ Ajouter'),
        h('button', { class: 'btn', onclick: () => { st.items.sort((a, b) => b.n - a.n); save(); paintAll(); } }, 'Trier par score'),
        h('button', { class: 'btn danger', onclick: () => { st.items.forEach(i => i.n = 0); save(); paintAll(); } }, 'Tout remettre à zéro'),
        stepBox, h('span', { class: 'spacer' }), total),
      list);
    paintAll();
  }
});
