# BAObar

Boîte à outils d'animation pour formations, conçue par Vincent LEFRANT (contact@vincentlefrant.fr).

Application web installable et 100 % hors ligne pour animer une formation : minuteur, chronomètre, multi-timer, multi-chrono, équipes, tirage au sort, roue, compteur, multi-compteur, dé, multi-dés, horloge, feu tricolore, frise de séance.

## Interface

- Une barre d'outils compacte, avec de petits logos, ouvre chaque outil dans sa propre fenêtre. Chaque logo de groupe (Temps, Groupes, Hasard, Comptage, Affichage) déroule un sous-menu : clic sur un outil pour l'ouvrir ou le fermer, bouton « + » pour en ouvrir une copie.
- Paramètres (roue dentée) : la barre d'outils se place à gauche, à droite, en haut ou en bas, avec des icônes petites, moyennes ou grandes.
- Deux mises en page, au choix (bouton ▦ ou ❐ de la barre, ou Paramètres) :
  - Pavé : les fenêtres se partagent toute la surface côte à côte, sans se chevaucher, et se réorganisent seules à chaque ouverture ou fermeture. Glisser la barre de titre d'une fenêtre sur une autre échange leurs places.
  - Superposition : chaque fenêtre se déplace, se redimensionne et se réduit librement ; « Ranger » les met en mosaïque.
- Écran blanc et écran noir (boutons de la barre, ou touches W et B) : plein écran vide pour la vidéoprojection. Double-clic ou Échap pour revenir. Les minuteurs continuent de tourner, et les alertes restent visibles.
- Les alertes (« Temps écoulé ») s'affichent au milieu de la page.
- Les fenêtres s'agrandissent (ou double-clic sur la barre de titre) et se ferment. Le bouton ⧉ détache un outil dans une vraie fenêtre, que tu peux poser n'importe où sur ton écran. Si le navigateur la bloque, autorise les fenêtres surgissantes pour le site.
- Minuteur et multi-timer : affichage numérique, en horloge (disque de couleur qui se réduit) ou les deux, 5 couleurs.
- Tirage au sort et roue : chaque élément peut sortir 1, 2 ou x fois, ou en illimité, soit série par série (une nouvelle série démarre quand tout le monde est sorti x fois), soit sur toute la session.
- Sauvegarde : les temps, réglages, listes et dispositions sont enregistrés automatiquement. Les minuteurs et chronomètres continuent de compter même si la page est fermée : au retour, le temps est à jour, et une alerte indique les minuteurs terminés pendant l'absence. Paramètres : export et import d'un fichier de sauvegarde.
- Sur petit écran (téléphone), une seule fenêtre est affichée à la fois, en plein écran, et la barre passe en bas.

Aucune dépendance, aucun outil de compilation : ce sont des fichiers HTML, CSS et JavaScript simples.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt GitHub (par exemple `outils-formation`) et envoie-y tout le contenu de ce dossier, avec `index.html` à la racine.
2. Dans le dépôt : Settings, Pages, Source « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Au bout d'une minute, l'application est disponible à l'adresse `https://TON-COMPTE.github.io/outils-formation/`.

## Installation sur les appareils

Ouvre l'adresse une première fois avec une connexion, puis :

- Ordinateur (Chrome ou Edge) : icône d'installation dans la barre d'adresse.
- Android (Chrome) : menu, « Installer l'application ».
- iPhone ou iPad (Safari) : bouton Partager, « Sur l'écran d'accueil ».

Ensuite, tout fonctionne sans connexion.

## Mettre à jour l'application

Après une modification, mets à jour `APP_VERSION` (format V.x.y.z), `BUILD` (jjmmaa-hhmm) et `VERSION_DATE` dans `js/app.js` (affichés dans « À propos » et en bas de page), et la valeur de `BUILD` dans la ligne `const CACHE = ...` de `sw.js`, pour que les appareils récupèrent les nouveaux fichiers. Si tu ajoutes un fichier, ajoute-le aussi à la liste `ASSETS` de `sw.js`.

## Organisation du code

- `js/core.js` : utilitaires, stockage local, son, notifications.
- `js/clocks.js` : minuteur, chronomètre, multi-timer, multi-chrono.
- `js/groups.js` : équipes, tirage au sort, roue (liste de participants partagée).
- `js/counters.js` : compteur, multi-compteur.
- `js/dice.js` : dé, multi-dés.
- `js/display.js` : horloge, feu tricolore, frise.
- `js/desk.js` : barre d'outils et sous-menus, fenêtres en pavé ou en superposition, détachement.
- `js/app.js` : version, paramètres, écrans blanc et noir, sauvegarde, À propos, hors ligne.

Pour créer un outil : appeler `registerTool({ id, name, icon, group, desc, render(root) { ... } })` dans un fichier JS, puis le déclarer dans `index.html` et `sw.js`. Sa taille par défaut se règle dans `DEFAULT_SIZE` de `js/desk.js`.

## Données

Les réglages, listes et états (minuteurs en cours compris) sont enregistrés dans le navigateur de chaque appareil. Rien n'est envoyé sur Internet.

## Écran d'accueil et menus (V.0.2.0)

- Au démarrage, la zone de travail est vide (seule la barre est visible).
- Bouton ☰ : « Tous les outils » (14 outils, « + » pour en ouvrir une copie).
- Un seul logo « Écrans » (blanc / noir, touches W et B).
- Logo 🎞️ : texte ou image de bienvenue, petit diaporama (module `js/welcome.js`), présentation plein écran.

## Taille des fenêtres en pavé (V.0.3.0)

Réglages > « Taille des fenêtres en pavé » : Compacte (comme « Dé »), Très compacte ou Remplir l écran. Les fenêtres se placent côte à côte puis passent à la ligne ; la zone défile si besoin.

## Sessions de formation et PowerPoint (V.0.4.0)

- Logo 🗂️ : sessions de formation (fenêtres, réglages, temps écoulés, équipes et diaporama sauvegardés par session). Création : modèle prêt à l'emploi, vide, ou copie. Les instantanés sont dans IndexedDB.
- Accueil > Modifier : « Importer un PowerPoint (.pptx) » (texte et image de chaque diapositive, via `js/vendor/jszip.min.js`) ou « Importer des images » (une par diapositive).
- Nouveau logo (boîte à outils débordant d'outils), dans `icons/`.

## Participation stagiaires (V.0.5.0)

- Outil « Participation » (groupe Groupes) : questions (choix multiple, vrai/faux, humeur, réponse courte, réponse libre, nombre, nuage de mots, classement), QR code, résultats en direct, export CSV.
- Page stagiaires : `vote.html` (à la racine du dépôt). Serveur : `gas/Code.gs` (voir `gas/LISEZMOI.md`).
