/* Application : version, paramètres, écrans blanc et noir, sauvegarde, À propos, hors ligne, démarrage */
'use strict';

const APP_VERSION = 'V.0.5.0';
const BUILD = '101226-1317';
const VERSION_DATE = '10/12/2026 à 13h17';
let installPrompt = null;

/* Son */
const btnSound = $('#btnSound');
const paintSound = () => { btnSound.textContent = Sound.enabled ? '🔔' : '🔕'; btnSound.classList.toggle('on', !Sound.enabled); btnSound.title = Sound.enabled ? 'Son activé' : 'Son coupé'; };
btnSound.addEventListener('click', () => { Sound.toggle(); paintSound(); if (Sound.enabled) Sound.ding(); });
paintSound();

/* Plein écran */
const btnFull = $('#btnFull');
if (!document.documentElement.requestFullscreen) btnFull.style.display = 'none';
btnFull.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Plein écran indisponible ici.'));
});
document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('fs', !!document.fullscreenElement); btnFull.classList.toggle('on', !!document.fullscreenElement);
  if (!document.fullscreenElement && blankFs) { blankFs = false; hideBlank(); }
});

/* Écran toujours allumé */
let wakeLock = null, wakeWanted = false;
async function acquireWake() {
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
  catch { wakeWanted = false; toast('Impossible de garder l\'écran allumé.'); }
}
async function setWake(on) {
  wakeWanted = on;
  if (on) await acquireWake(); else if (wakeLock) { wakeLock.release(); wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (wakeWanted && !wakeLock && document.visibilityState === 'visible') acquireWake(); });

/* ---------- Écran blanc / noir ---------- */
const blank = $('#blank'), blankHint = $('#blankHint');
let blankFs = false, hintTimer = 0, lastTap = 0;
function showHint() { blank.classList.add('hint'); clearTimeout(hintTimer); hintTimer = setTimeout(() => blank.classList.remove('hint'), 2800); }
function showBlank(color) {
  if (!blank.hidden && blank.classList.contains(color)) return hideBlank();
  blank.className = color; blank.hidden = false;
  blankHint.textContent = 'Double-clic ou Échap pour revenir · ' + (color === 'white' ? 'B : écran noir' : 'W : écran blanc');
  showHint(); blank.focus({ preventScroll: true });
  if (Desk.prefs.blankFs !== false && !document.fullscreenElement && document.documentElement.requestFullscreen) {
    blankFs = true; document.documentElement.requestFullscreen().catch(() => { blankFs = false; });
  }
}
function hideBlank() {
  if (blank.hidden) return;
  blank.hidden = true; blank.className = ''; clearTimeout(hintTimer);
  if (blankFs) { blankFs = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); }
}
blank.tabIndex = -1;
blank.addEventListener('dblclick', hideBlank);
blank.addEventListener('pointermove', showHint);
blank.addEventListener('pointerup', e => {
  const now = Date.now();
  if (e.pointerType === 'touch' && now - lastTap < 350) hideBlank();
  lastTap = now; showHint();
});
/* Menus déroulants de la barre : écrans vides, accueil et diaporama */
Desk.menus.screens = () => ({ title: 'Écrans vides', items: [
  { icon: h('span', { class: 'sq white' }), name: 'Écran blanc', desc: 'Touche W', run: () => showBlank('white') },
  { icon: h('span', { class: 'sq black' }), name: 'Écran noir', desc: 'Touche B', run: () => showBlank('black') }] });
Desk.menus.welcome = () => ({ title: 'Accueil', items: [
  { icon: '⛶', name: 'Présenter le diaporama', desc: 'Plein écran, flèches pour avancer', run: () => Welcome.present() },
  { icon: '✏️', name: 'Modifier l\'accueil', desc: 'Texte, image, diapositives', run: () => Welcome.edit() }] });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !blank.hidden) { hideBlank(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (k === 'b') showBlank('black'); else if (k === 'w') showBlank('white');
});

/* ---------- Sauvegarde, restauration ---------- */
const stamp = () => { const d = new Date(), p2 = n => String(n).padStart(2, '0'); return p2(d.getDate()) + p2(d.getMonth() + 1) + String(d.getFullYear()).slice(2) + '-' + p2(d.getHours()) + p2(d.getMinutes()); };
function ownKeys() { const k = []; for (let i = 0; i < localStorage.length; i++) { const n = localStorage.key(i); if (n && n.startsWith('of_')) k.push(n); } return k; }
function exportData() {
  ClockSet.all.forEach(s => s.save());
  const data = {}; ownKeys().forEach(k => { data[k] = localStorage.getItem(k); });
  const blob = new Blob([JSON.stringify({ app: 'BAObar', version: APP_VERSION, date: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'BAObar-sauvegarde-' + stamp() + '.json' });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(rd.result);
      if (j.app !== 'BAObar' || !j.data) throw new Error('format');
      window.__noSave = true;
      ownKeys().forEach(k => localStorage.removeItem(k));
      Object.entries(j.data).forEach(([k, v]) => { if (k.startsWith('of_')) localStorage.setItem(k, v); });
      location.reload();
    } catch { toast('Ce fichier n\'est pas une sauvegarde BAObar.', { ms: 5000 }); }
  };
  rd.readAsText(file);
}
function resetData() {
  if (!confirm('Tout effacer sur cet appareil (réglages, listes, minuteurs, compteurs) ? Cette action est définitive.')) return;
  window.__noSave = true; ownKeys().forEach(k => localStorage.removeItem(k)); location.reload();
}

/* ---------- Paramètres ---------- */
const setDlg = $('#settings');
function openSettings() {
  const P = Desk.prefs;
  const seg = (key, opts) => h('div', { class: 'chips' }, opts.map(([v, t]) => h('button', { class: 'chip' + (P[key] === v ? ' on' : ''), type: 'button', 'aria-pressed': String(P[key] === v), onclick: () => { Desk.setPref(key, v); build(); } }, t)));
  const check = (label, on, fn) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: e => fn(e.target.checked) }), label);
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { if (e.target.files[0]) importData(e.target.files[0]); } });
  function build() {
    setDlg.innerHTML = '';
    setDlg.append(
      h('h2', { id: 'setTitle' }, 'Paramètres'),
      h('h3', null, 'Position de la barre d\'outils'),
      seg('dock', [['left', 'À gauche'], ['right', 'À droite'], ['top', 'En haut'], ['bottom', 'En bas']]),
      h('p', { class: 'hint' }, 'Sur un petit écran (téléphone), la barre passe automatiquement en bas.'),
      h('h3', null, 'Taille des icônes'),
      seg('size', [['s', 'Petites'], ['m', 'Moyennes'], ['l', 'Grandes']]),
      h('h3', null, 'Mise en page des fenêtres'),
      seg('layout', [['tile', 'Pavé (côte à côte)'], ['free', 'Superposition libre']]),
      h('p', { class: 'hint' }, 'Pavé : les fenêtres se partagent toute la surface, sans se chevaucher. Glisse la barre de titre d\'une fenêtre sur une autre pour échanger leurs places. Superposition : chaque fenêtre se déplace et se redimensionne librement.'),
      h('h3', null, 'Taille des fenêtres en pavé'),
      seg('cell', [['m', 'Compacte (comme « Dé »)'], ['s', 'Très compacte'], ['auto', 'Remplir l\'écran']]),
      h('p', { class: 'hint' }, 'Compacte : les fenêtres gardent une petite taille et se placent côte à côte, puis passent à la ligne. Si elles dépassent, la zone défile.'),
      h('h3', null, 'Écran d\'accueil'),
      h('p', { class: 'hint' }, 'Quand aucune fenêtre n\'est ouverte, l\'écran reste vide. Tu peux y afficher un texte de bienvenue, une image ou un petit diaporama.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: () => { setDlg.close(); Welcome.edit(); } }, 'Modifier l\'accueil'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { setDlg.close(); Welcome.present(); } }, 'Présenter le diaporama')),
      h('h3', null, 'Affichage'),
      check('Écran blanc ou noir en plein écran (touches W et B)', P.blankFs !== false, v => Desk.setPref('blankFs', v)),
      'wakeLock' in navigator ? check('Garder l\'écran allumé tant que cette page est ouverte', wakeWanted, v => setWake(v)) : null,
      h('h3', null, 'Sauvegarde'),
      h('p', { class: 'hint' }, 'Les temps, les réglages, les listes et la disposition sont enregistrés automatiquement sur cet appareil. Les minuteurs continuent de compter même si tu fermes la page. Pour les transférer vers un autre appareil, exporte puis importe un fichier.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: exportData }, 'Exporter une sauvegarde'),
        h('button', { class: 'btn small', type: 'button', onclick: () => file.click() }, 'Importer'),
        h('button', { class: 'btn small danger', type: 'button', onclick: resetData }, 'Tout effacer'), file),
      h('form', { method: 'dialog' }, h('button', { class: 'btn primary close', value: 'close' }, 'Fermer')));
  }
  build();
  if (setDlg.showModal) setDlg.showModal(); else setDlg.setAttribute('open', '');
}
$('#btnSettings').addEventListener('click', openSettings);
setDlg.addEventListener('click', e => { if (e.target === setDlg) setDlg.close(); });

/* ---------- À propos ---------- */
const aboutDlg = $('#about');
$('#aboutVersion').textContent = APP_VERSION;
$('#aboutDate').textContent = VERSION_DATE;
$('#footVersion').textContent = 'Version ' + APP_VERSION + ' · ' + VERSION_DATE;
$('#btnAbout').addEventListener('click', () => {
  if (aboutDlg.showModal) aboutDlg.showModal();
  else toast('BAObar — Vincent LEFRANT — contact@vincentlefrant.fr — ' + APP_VERSION + ' (' + VERSION_DATE + ')', { ms: 8000 });
});
aboutDlg.addEventListener('click', e => { if (e.target === aboutDlg) aboutDlg.close(); });

/* Installation */
const btnInstall = $('#btnInstall');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; btnInstall.hidden = false; });
btnInstall.addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; btnInstall.hidden = true; });
window.addEventListener('appinstalled', () => { btnInstall.hidden = true; });

/* Hors ligne */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}

Desk.init();
