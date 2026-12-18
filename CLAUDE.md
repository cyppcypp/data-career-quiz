# Data Career Quiz

Web app de quiz pour téléphone (PWA) : chaque jour, 10 questions sur Python, le machine learning
et le deep learning, avec révision espacée (boîtes de Leitner). Un seul joueur, sur iPhone
(icône sur l'écran d'accueil), qui marche aussi sur PC. Hébergée sur GitHub Pages, sans serveur :
la progression reste dans le localStorage du téléphone.

**Référence : `Data Career Quiz - Cahier des charges.md`.** Le lire en entier avant chaque étape.
En cas de doute ou de contradiction, le cahier des charges l'emporte ; demander plutôt qu'inventer.
Ce fichier reste en local, à la racine du projet : il est dans `.gitignore` et n'est pas dans le
dépôt public. S'il manque, s'arrêter et le demander à l'utilisateur.

## Étape en cours

**Étapes 1 à 6 faites, étape 7 en cours (essai d'une semaine).** L'app est en ligne, installée sur
l'iPhone, avec 416 questions en 7 thèmes (`questions/*.json`, vérifiées par
`python scripts/verifier_questions.py`).

Règles de sélection (voir `src/srs.ts`, testées dans `src/srs.test.ts`) :
- Séance de 10 (réglable : 10, 20, 30) : environ 3 révisions (50 % si les révisions s'accumulent),
  le reste en questions jamais vues. Pas de limite de nouvelles par jour.
- Question nouvelle réussie : boîte 2 ; ratée : boîte 1. Ensuite +1 boîte par bonne réponse, retour en boîte 1 sinon.
- « Tu es à jour » (tout vu, rien à revoir) : 10 questions au hasard parmi les 30 plus difficiles.
- Progression d'un thème = somme des boîtes / (5 × questions).
- Format de sauvegarde : version 2 (migration depuis la version 1 dans `src/storage.ts`).
- Contenu : aucun calcul compliqué (pas de calculatrice) ; chiffres petits ou donnés dans l'énoncé.

Reste : rappel quotidien sur l'iPhone, puis ajouter ~10 questions après chaque vrai projet sur PC.

Plan : 1 Projet · 2 Squelette en ligne · 3 Moteur · 4 Écrans · 5 Contenu · 6 Finitions ·
7 Essai d'une semaine · 8 Habitude.

## Commandes

- `npm run dev` : serveur de développement (le service worker n'y est pas actif).
- `npm run build` : vérification TypeScript puis build dans `dist/`.
- `npm run preview` : sert `dist/` comme en production.
- `npm run icons` : régénère `public/icons/` à partir de `scripts/make-icons.mjs`.

## Structure

- `index.html` : page unique, balises iPhone (plein écran, zones sûres, icône).
- `src/main.ts`, `src/style.css` : code et styles de l'app.
- `src/sw.js` : modèle du service worker ; `vite.config.ts` y injecte la liste des fichiers et une
  version à chaque build, et l'écrit dans `dist/sw.js`.
- `public/manifest.webmanifest`, `public/icons/` : manifeste et icônes (180 pour l'iPhone).
- `.github/workflows/deploy.yml` : build et publication sur GitHub Pages à chaque push sur `main`.
- `base: './'` dans Vite : chemins relatifs, valables en local et sous `/data-career-quiz/`.

## Consignes pour Claude Code

- Avancer une étape à la fois, la tester, puis expliquer ce qui a été fait et comment tester.
  Attendre le retour de l'utilisateur avant l'étape suivante.
- Ne rien ajouter hors V1 sans accord.
- Ne rien créer ni envoyer sur GitHub sans accord ; guider pas à pas.
- Dépôt public : aucune donnée personnelle (ni e-mail, ni sauvegarde de progression, ni secret).
  Commits avec l'adresse e-mail « noreply » de GitHub.
- Design : fond `#111114`, surfaces `#1c1c1e`, texte `#f5f5f7`, texte secondaire `#98989d`,
  accent `#0a84ff` ; vert et rouge seulement pour juste/faux ; police système, coins arrondis,
  bordures fines, ni ombre ni emoji ; bouton principal en bas ; boutons de réponse ≥ 48 px.
- Sécurité : pas d'`innerHTML` avec du contenu ; valider tout fichier importé.
- Questions en français, réponses vérifiées ; pour le code, réponse calculée en l'exécutant.
  Explications de 3 phrases maximum.
- Tester l'affichage en taille d'iPhone avant de dire que c'est prêt, puis dire quoi vérifier
  sur le vrai téléphone.
- À la fin de chaque étape validée : mettre à jour la section « Étape en cours » et faire un commit.
