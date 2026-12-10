/* Dé et multi-dés */
'use strict';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function dieEl(sides, value, onclick) {
  const e = h('div', { class: 'die' + (sides === 6 ? ' d6' : ''), role: 'button', tabindex: 0, 'aria-label': 'Dé à ' + sides + ' faces', onclick });
  e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onclick && onclick(); } });
  paintDie(e, sides, value);
  return e;
}
function paintDie(e, sides, value) {
  e.innerHTML = '';
  if (sides === 6 && value >= 1) {
    const on = new Set(PIPS[value]);
    for (let i = 0; i < 9; i++) e.append(on.has(i) ? h('span', { class: 'pip' }) : h('span'));
  } else {
    e.append(h('span', null, value > 0 ? value : '?'));
    if (sides !== 6) e.append(h('span', { class: 'tag' }, 'd' + sides));
  }
}

/* Animation : fait défiler des valeurs puis fixe le résultat */
function rollAnimation(dice, done) {
  dice.forEach(d => d.el.classList.add('rolling'));
  let n = 0;
  const iv = setInterval(() => {
    n++;
    dice.forEach(d => paintDie(d.el, d.sides, 1 + randInt(d.sides)));
    Sound.tick();
    if (n >= 9) {
      clearInterval(iv);
      dice.forEach(d => { d.el.classList.remove('rolling'); d.value = 1 + randInt(d.sides); paintDie(d.el, d.sides, d.value); });
      Sound.ding(); done && done();
    }
  }, 75);
  Cleanup.add(() => clearInterval(iv));
}

const SIDES = [4, 6, 8, 10, 12, 20, 100];

registerTool({
  id: 'de', name: 'Dé', icon: '🎲', group: 'Hasard', desc: 'Un dé à 4, 6, 8, 10, 12, 20 ou 100 faces',
  render(root, inst) {
    let st = inst.store.get('de', { sides: 6, value: 0, history: [] }), busy = false;
    const zone = h('div', { class: 'dice' });
    const hist = h('div', { class: 'history' });
    const chips = h('div', { class: 'chips' }, SIDES.map(s => h('button', { class: 'chip', 'data-s': s, onclick: () => { if (busy) return; st.sides = s; st.value = 0; inst.store.set('de', st); build(); } }, 'd' + s)));
    let die;
    function build() {
      zone.innerHTML = ''; die = { sides: st.sides, value: st.value };
      die.el = dieEl(st.sides, st.value, roll); die.el.style.setProperty('--s', 'clamp(120px,min(40cqw,40cqh),240px)'); zone.append(die.el);
      $$('.chip', chips).forEach(c => c.classList.toggle('on', +c.dataset.s === st.sides));
      hist.innerHTML = ''; st.history.slice(-14).forEach(v => hist.append(h('span', null, v)));
    }
    function roll() {
      if (busy) return; busy = true;
      rollAnimation([die], () => { busy = false; st.value = die.value; st.history.push(die.value); st.history = st.history.slice(-30); inst.store.set('de', st); hist.innerHTML = ''; st.history.slice(-14).forEach(v => hist.append(h('span', null, v))); });
    }
    root.append(h('div', { class: 'card col' }, zone,
      h('div', { class: 'row center' }, h('button', { class: 'btn primary big', onclick: roll }, 'Lancer le dé')),
      h('div', { class: 'row center' }, chips),
      h('div', { class: 'row center' }, h('span', { class: 'hint' }, 'Derniers résultats :'), hist)));
    build();
  }
});

registerTool({
  id: 'multide', name: 'Multi-dés', icon: '🎰', group: 'Hasard', desc: 'Plusieurs dés, avec le total',
  render(root, inst) {
    let st = inst.store.get('multide', { dice: [{ sides: 6, value: 0 }, { sides: 6, value: 0 }] }), busy = false;
    const zone = h('div', { class: 'dice' });
    const total = h('div', { class: 'digits lg' });
    let els = [];
    const sum = () => st.dice.reduce((a, d) => a + (d.value || 0), 0);
    function build() {
      zone.innerHTML = ''; els = [];
      st.dice.forEach((d, i) => {
        const el = dieEl(d.sides, d.value, () => rollSome([i])); d.el = el; zone.append(el);
      });
      total.textContent = st.dice.some(d => d.value) ? 'Total : ' + sum() : '';
    }
    function rollSome(idx) {
      if (busy) return; busy = true;
      rollAnimation(idx.map(i => st.dice[i]), () => { busy = false; total.textContent = 'Total : ' + sum(); inst.store.set('multide', { dice: st.dice.map(({ sides, value }) => ({ sides, value })) }); });
    }
    const add = s => { if (busy || st.dice.length >= 12) return; st.dice.push({ sides: s, value: 0 }); build(); };
    root.append(h('div', { class: 'card col' }, zone, total,
      h('div', { class: 'row center' },
        h('button', { class: 'btn primary big', onclick: () => rollSome(st.dice.map((_, i) => i)) }, 'Lancer tous les dés')),
      h('div', { class: 'row center' }, h('span', { class: 'hint' }, 'Ajouter :'),
        h('div', { class: 'chips' }, SIDES.map(s => h('button', { class: 'chip', onclick: () => add(s) }, '+ d' + s))),
        h('button', { class: 'btn small', onclick: () => { if (!busy) { st.dice.pop(); build(); } } }, 'Retirer le dernier'),
        h('button', { class: 'btn small danger', onclick: () => { if (!busy) { st.dice = []; build(); } } }, 'Vider')),
      h('div', { class: 'hint', style: 'text-align:center' }, 'Clique sur un dé pour le relancer seul.')));
    build();
  }
});
