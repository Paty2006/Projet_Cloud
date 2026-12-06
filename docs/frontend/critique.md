# Refonte du frontend : Outil Marie

Direction révisée le 6 décembre 2026 à partir de la référence fournie : fond anthracite, rail de navigation compact, quatre indicateurs en tête, graphique principal et colonne d’heures à droite. Accents bleu pétrole du projet. Travail sur la branche `codex/frontend-community`.

## Lecture critique

Le projet porte un véritable outil métier : réservations de salles, tarification datée, facturation, rapprochement, exports et sauvegardes. La séparation des calculs dans `src/services/` et les tests existants permettent de retravailler les vues sans réécrire ces règles.

1. **Hiérarchie visuelle.** Les filtres se replient et leur nombre reste visible. Quatre indicateurs précèdent une courbe de revenus mensuels, sans points décoratifs. Les heures occupent une colonne latérale. Les filtres appliqués et les chiffres restent identiques après repli.
2. **Navigation.** Le menu mélangeait un `nav` et des `li` sans liste et plaçait le clic sur le conteneur. Il utilise maintenant une liste, des boutons et `aria-current`. Sur mobile, un bouton ferme le menu, le focus reste dedans et Échap rend le focus au bouton d’ouverture.
3. **Actions asynchrones.** Les exports rapides, le changement de thème, la déconnexion et la réinitialisation du mot de passe manquaient d’un état d’attente au niveau du bouton. Les actions retouchées affichent leur chargement et empêchent le double clic. Les erreurs restent visibles.
4. **Identité.** Une illustration de centre communautaire accompagne la connexion. Le logo existant reste en place. Le thème sombre devient la valeur initiale ; les thèmes enregistrés sont conservés. Suppression du slogan, du mini-graphique décoratif, des points devant les trimestres, de l’emoji calendrier et des titres de section redondants.

## Limites relevées, hors de la refonte

- **Poids JavaScript :** le build émet un avertissement pour des blocs de plus de 500 Ko après minification. Il faut mesurer le chargement sur un appareil mobile avant de choisir les modules à charger à la demande.
- **Cycle des graphiques :** `useChart` dans `dashboard-view.tsx` détruit et reconstruit chaque graphique à chaque rendu. Cela reste à mesurer avec un jeu d’activités représentatif.
- **Maintenance :** React et les gestionnaires DOM du tiroir coexistent. Les identifiants et raccordements existants ont été conservés ; une migration complète constitue un autre chantier.
- **Environnement :** le terminal utilisait Node 22.14.0, alors que plusieurs dépendances installées demandent une version plus récente. Les contrôles de cette refonte utilisent Node 24.23.0 via `npx --package=node@24`.

## Image

L’outil Imagegen intégré a généré l’illustration. Fichier utilisé : `public/images/community-center.jpg`, 341 947 octets. Le PNG de génération reste disponible comme original.

Prompt de génération : illustration architecturale éditoriale d’un centre culturel communautaire en perspective isométrique, auditorium éclairé, salle polyvalente, cour avec deux silhouettes et arbres géométriques. Composition verticale, bleu nuit `#142b40`, bâtiments ivoire, accents sarcelle et ambre, texture de papier, espace calme en haut pour le titre HTML. Aucun texte, logo ou graphique. Illustration conceptuelle, sans prétendre représenter un établissement réel.

## Ancrage

Notes du cerveau consultées : `02-knowledge/regles-design-frontend.md`, `05-projects/marketing-pourquoi-les-gens-achetent/_synthese.md` et `04-systemes/playbooks/offre.md`. Application : états des boutons, retour d’erreur, accessibilité, réduction de l’effort de lecture et descriptions limitées aux capacités présentes. Aucune promesse commerciale ni donnée de démonstration n’a été ajoutée aux données partagées.

## Vérification

Après adaptation à la référence sombre : 37 tests ciblés du tableau de bord, des calculs, de l’export et du sélecteur de période réussis. TypeScript, ESLint et compilation réussis. Contrôle visuel à 1440 px et 390 px ; navigation mobile vérifiée et débordement des graphiques secondaires corrigé. À 390 px, le document mesure 390 px et le contenu principal 382 px. Aucune erreur console observée. L’avertissement de compilation sur les blocs de plus de 500 Ko reste présent.

Le contrôle navigateur utilise le mode `VITE_LOCAL_ONLY=1` et les données locales. La connexion est rendue séparément pour inspecter le formulaire sans se connecter à Firebase. La synchronisation multi-utilisateur et un déploiement en production ne font pas partie de cette validation.

Résultats du 6 décembre 2026 : TypeScript et ESLint réussis ; 730 tests réussis avec une concurrence de deux fichiers. Le premier lancement à concurrence automatique donnait 728 succès : une assertion sur le résumé des filtres a conduit à conserver son sélecteur, et le test d’épinglage a réussi en relance ciblée puis dans la suite complète. Ce test utilise une attente fixe de 50 ms, ce qui le rend sensible à la charge.

Vérifications navigateur effectuées : les six sections s’ouvrent ; le bouton de nouvelle activité ouvre son formulaire ; les filtres se déplient ; le menu mobile gère le focus et Échap ; les thèmes clair et sombre s’affichent. À 390 px, le formulaire de connexion n’a pas de débordement horizontal, l’illustration charge et une demande de réinitialisation sans courriel affiche l’erreur prévue. Aucun courriel de réinitialisation n’a été envoyé.

Commandes rejouables sous PowerShell avec Node 24 installé :

```powershell
npm ci
npm run typecheck
npm run lint
npm run build
node --import tsx --test --test-force-exit --test-concurrency=2 test/**/*.test.ts test/**/*.test.tsx
$env:VITE_LOCAL_ONLY = '1'
npm run dev -- --host 127.0.0.1
```
