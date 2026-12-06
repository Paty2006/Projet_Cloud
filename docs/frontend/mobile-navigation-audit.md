# Audit mobile : six sections dans la barre du bas

Date : 6 décembre 2026. Périmètre : application principale, navigation et obstacles mobiles. Audit du code en cours de modification sur `codex/frontend-community`. Audit suivi d’une implémentation autorisée par Darius. Aucune donnée de l’application principale modifiée.

## Corrections implémentées

Après validation de Darius, les changements suivants ont été codés :

- Navigation fixe en bas sous 900 px avec les six libellés proposés, noms accessibles complets, état courant et filtrage par permissions. Le rail desktop reste en place.
- Hauteur mesurée par ResizeObserver, réservation dans la page, safe-area et cibles tactiles de 44 px minimum pour les utilitaires concernés.
- Aucun burger mobile. Le thème et l’aide sont dans Réglages, avec l’adresse du compte et la déconnexion lorsqu’une session partagée existe. Les comptes lecture seule disposent de Réglages personnels, sans paramètres métier. Les actions thème/déconnexion sont mutualisées avec le rail desktop.
- Navigation basse masquée et inert quand un dialogue est ouvert. Un champ en saisie et un viewport visuel réduit de plus de 120 px déclenchent aussi ce comportement ; la place réservée reste stable.
- Reset centralisé du vrai conteneur de scroll, utilisé par la navigation principale, la pagination des activités et les rubriques dashboard/configuration/sauvegarde/rapprochement.
- Actions groupées dans le flux avant le tableau sur mobile, onglets d’activité défilants avec révélation de l’onglet actif, panneaux Accès rapide limités à la largeur de l’écran, marges de configuration réduites.

Les constats ci-dessous décrivent l’état initial et justifient ces changements. La simplification complète de l’en-tête, la mesure de contraste, VoiceOver/TalkBack et la recette sur appareils réels restent à valider.

## Conclusion initiale

La navigation actuelle oblige à ouvrir un menu latéral pour changer de section. Sur téléphone, ce menu disparaît avec l’en-tête lorsqu’on descend dans la page. Une barre basse persistante répond à la demande de Darius, à condition de corriger aussi le conteneur de défilement et les collisions avec les actions fixes.

Les six destinations existent. Il faut réutiliser leur définition et leurs permissions, sans créer une seconde liste indépendante. Une barre de six icônes sans texte serait trop ambiguë pour distinguer rapprochement, grand livre et sauvegarde.

## Preuves et limites

- Lecture des composants, des permissions et de la cascade Sass réelle. `style.scss` charge `responsive`, puis `workspace`, puis `navigation` : les règles mobiles ne gagnent donc pas systématiquement, contrairement au commentaire de `_responsive.scss`.
- Recherche dans `src`, `styles` et `index.html` : aucune règle `safe-area`, aucun traitement `visualViewport`, aucun `scroll-padding` identifié.
- Navigation Playwright vers `http://127.0.0.1:5173/` : délai dépassé après 60 secondes. CUA : aucun navigateur disponible depuis cet agent.
- L’audit initial reposait sur le code. L’agent principal a ensuite vérifié le rendu réel via CUA dans l’application principale ; les mesures et limites figurent en fin de rapport. Aucun clavier logiciel ni VoiceOver validé. Les tests exécutés après implémentation sont détaillés en fin de rapport.
- Ancrage : règle Cerveau consultée `02-knowledge/regles-design-frontend.md`, « Aucun bouton sans état ». Elle impose feedback pressé, état d’attente des actions asynchrones, erreur visible et focus accessible.

## Constats prioritaires

| Priorité | Constat et effet | Preuve | Correction proposée |
| --- | --- | --- | --- |
| P1 | Les six sections restent hors écran sous 900 px. Un changement de section exige d’abord de retrouver et ouvrir le menu. | `src/App.tsx:58`, `src/components/layout/Header.tsx:67`, `styles/_responsive.scss:67` | Barre basse persistante pour les six destinations autorisées. Conserver le rail desktop. |
| P1 | Sur téléphone, le changement de vue remet à zéro le mauvais conteneur. La nouvelle section peut conserver une position verticale provenant de la précédente. | `.main-content` défile à `styles/_responsive.scss:437`, tandis que `src/components/layout/useDesktopHeader.ts:50` remet seulement `view.scrollTop` à zéro. | Définir un propriétaire du scroll par breakpoint. Pour la navigation mobile, remettre `.main-content` en haut à chaque changement de section, puis gérer le focus du titre. Vérifier aussi les sauts depuis la recherche. |
| P1 | Les sept onglets d’activité peuvent dépasser la largeur du téléphone. Le parent masque le débordement et aucune règle mobile ne permet de parcourir cette rangée. | `src/components/activities/ActivityDrawer.tsx:467`, `styles/_drawer-modal.scss:26`, `styles/_drawer-modal.scss:76` | Rangée locale défilante horizontalement, onglets sans compression et onglet actif amené dans la zone visible. Réserver cette exception aux sous-sections de l’activité, pas aux six destinations principales. |
| P1 à l’intégration | Une nouvelle barre basse entrerait en conflit avec les actions groupées, déjà fixées à 24 px du bas avec un `z-index` de 1000. Le centrage à 55 % reste hérité du desktop. | `styles/_bulk-actions.scss:4` | Sur mobile, replacer les actions groupées dans la page, au-dessus des résultats sélectionnés. Éviter une seconde barre flottante permanente. |
| P1 à l’intégration | Sans réservation de hauteur, les dernières lignes, boutons et pages de pagination seraient derrière la nouvelle barre. Le geste système du bas n’est pas pris en compte. | `styles/_responsive.scss:121`, `styles/_base.scss:40`, `index.html:5` | Réserver la hauteur réelle de navigation et la zone sûre dans le conteneur de scroll. Prévoir les insets gauche/droite en paysage et `viewport-fit=cover` si le site occupe cette zone. |
| P2 | Plusieurs cibles mobiles restent petites : menu 40 px, fermeture du menu 32 px, trimestres 32 px, actions compactes 40 px. | `styles/_responsive.scss:14`, `styles/_responsive.scss:155`, `styles/_responsive.scss:163`, `styles/_workspace.scss:730` | Objectif produit : cibles d’au moins 44 × 44 CSS px. Pour la navigation basse, chaque destination doit disposer de toute sa cellule. |
| P2 | L’en-tête mobile empile titre, recherche, accès rapide, période et actions. Il défile déjà avec la page sous 640 px, ce qui libère les données après le premier écran. | `src/components/layout/Header.tsx`, `styles/_responsive.scss:137`, `styles/_responsive.scss:436` | Retirer le hamburger principal une fois la barre basse disponible. Garder un titre court, la période et une action principale ; ouvrir recherche et compte dans des surfaces dédiées plutôt que multiplier les rangées. |
| P2 | La configuration conserve une carte avec 32 px de marge interne, à l’intérieur des 16 px de marge de page. Les rubriques horizontales consomment encore de la place. | `styles/_settings.scss:4`, `styles/_settings.scss:27`, `styles/_workspace.scss:772` | Réduire la marge de carte à 12 ou 16 px sur téléphone. Garder le titre de rubrique visible et rendre la navigation locale explicite. |
| P2 | Le panneau Accès rapide a une largeur fixe de 340 px. À 320 px, il peut sortir de l’écran et être coupé par le parent. | `src/components/layout/QuickAccess.tsx:121`, `styles/_responsive.scss:439` | Limiter sa largeur à celle de l’écran moins 24 px, ou utiliser une feuille mobile. |

## Proposition précise

Une barre pleine largeur, attachée au bas, avec six cellules égales. Pas de carrousel, de destination cachée derrière « Plus », de badge décoratif, ni de bouton central surdimensionné. La couleur d’accent reste celle du projet : `--primary` et `--primary-light`.

| Ordre | Identifiant existant | Libellé visible proposé | Nom accessible et titre de page |
| --- | --- | --- | --- |
| 1 | `dashboard` | Bilan | Tableau de bord |
| 2 | `activities` | Activités | Activités |
| 3 | `validation` | Contrôle GL | Rapprochement GL |
| 4 | `account-report` | Grand livre | Grand Livre local |
| 5 | `settings` | Réglages | Configuration |
| 6 | `backup` | Données | Sauvegarde & Export |

« Données » doit ouvrir une page dont le titre explicite immédiatement « Sauvegarde & Export ». Confirmer la compréhension des libellés Contrôle GL et Données pendant la recette client. Les noms longs restent dans les noms accessibles.

Dimensions proposées, à valider sur rendu :

- Hauteur utile de barre : 68 px, plus `env(safe-area-inset-bottom, 0px)`.
- Six colonnes `minmax(0, 1fr)`, sans espacement entre cellules. À 320 px, cela laisse environ 53 px par destination avant insets.
- Icônes de 22 px, libellés de 11 à 12 px, hauteur de ligne 14 px. Deux lignes autorisées pour Contrôle GL et Grand livre. Ne pas tronquer les libellés ni réduire la police sous 11 px.
- Cellules cliquables sur toute leur largeur et au moins 56 px de hauteur. État actif par fond discret et texte accentué, accompagné de `aria-current="page"`. Feedback `scale(0.97)` et focus visible déjà présents dans les styles globaux, à conserver.
- Hauteur mesurée et exposée à `.main-content` pour son espace inférieur et son `scroll-padding-bottom`. La réservation doit suivre une éventuelle croissance du texte.
- Sous 900 px : navigation basse. Au-dessus : rail desktop actuel. Ce seuil conserve la frontière du code existant ; vérifier la transition en redimensionnant.

Les six destinations concernent le rôle `full_access`. Le rôle `dashboard_only` n’a accès qu’au tableau de bord (`src/state/permissions.ts:17`). Ne pas lui rendre les cinq autres sections accessibles pour satisfaire une règle visuelle. Réutiliser `canAccessView` et adapter le nombre de cellules visibles.

Le reset de scroll ne dépend pas de `window` dans les appels identifiés. Il cible `.view-container` dans le hook d’en-tête, mais aussi dans la pagination des activités (`ActivitiesView.tsx:42`), les rubriques de configuration (`settings/view.tsx:61`), le tableau de bord (`dashboard-view.tsx:234`), la sauvegarde (`BackupView.tsx:126`) et le rapprochement (`reconciliation-view.tsx:33`). Centraliser la résolution du conteneur évitera de corriger seulement le changement de section principal tout en laissant ces parcours incohérents sur téléphone.

## Dialogues, compte et clavier

La navigation générale reste sous les dialogues et inactive lorsqu’une activité, le calendrier ou une confirmation modale est ouverte. Le formulaire mobile occupe déjà toute la hauteur ; ajouter une barre générale par-dessus ferait perdre de la place et permettrait de quitter un travail en cours par erreur. Prévoir une fermeture visible et un retour du focus à l’élément déclencheur.

Décision finale de Darius : supprimer le burger, sans le remplacer par un autre menu. Le thème et l’aide sont placés dans Réglages mobile. Le compte et la déconnexion y restent accessibles. Pour un compte dashboard_only, un écran Réglages personnels contient ces seuls utilitaires ; SettingsView et les paramètres métier ne sont pas montés. Aucun changement de canAccessView ou des permissions serveur.

Au clavier logiciel ouvert, privilégier le champ en cours et la validation du formulaire. Masquer ou retirer du viewport la barre générale seulement pendant la saisie, puis la restaurer sans déplacement de lecture à la fermeture. Déterminer le comportement avec le viewport visuel et un champ éditable focalisé ; un simple test de hauteur pourrait confondre clavier et paysage. Safari iOS et Chrome Android doivent être testés sur appareil : le code actuel ne prouve rien sur ce point.

## Recette avant livraison

1. Largeurs 320, 360, 390 et 430 px ; paysage ; tablette étroite ; transition 900/901 px. Six libellés lisibles et six cibles disponibles sans défilement horizontal pour le rôle complet.
2. Chaque destination depuis le haut puis depuis le bas d’une longue page : bonne section, état actif correct, titre et première donnée visibles. Les filtres conservés doivent rester cohérents avec la nouvelle vue.
3. Dernière activité, dernière ligne comptable et pagination accessibles au-dessus de la barre. Aucun défilement horizontal global.
4. Ouvrir une activité puis parcourir les sept onglets. Ouvrir le calendrier et une confirmation. La navigation d’arrière-plan reste inactive ; fermeture et retour du focus fonctionnent.
5. Sélectionner plusieurs activités : actions groupées lisibles et aucune collision avec la barre ou le dialogue.
6. Clavier de recherche et champ placé en fin de formulaire : champ, message d’erreur et action de validation visibles. Vérification sur Safari iOS et Chrome Android réels.
7. VoiceOver/TalkBack, clavier externe, texte agrandi et mouvement réduit. Vérifier noms, état courant, ordre du focus et absence de navigation dupliquée dans l’arbre accessible.
8. Compte complet et lecture seule, modes clair/sombre, aide et déconnexion. Aucun changement des permissions serveur.

L’implémentation locale est décrite en tête du rapport. La recette visuelle sur appareil reste à exécuter ; aucun déploiement effectué.


## Validation exécutée après implémentation

- 28 tests ciblés réussis, 0 échec. Commande : `npx --yes --package=node@24 -- node node_modules/tsx/dist/cli.mjs --test --test-force-exit test/mobile-navigation.test.tsx test/desktop-header.test.tsx test/activities-navigation.test.tsx test/focus-trap.test.ts test/form-state-bar.test.ts`. Sortie : `.vite/mobile-tests.log`.
- Les six nouveaux tests vérifient les destinations et leurs identifiants, les droits lecture seule, l’inactivation sous dialogue/menu, le reset du conteneur mobile, le focus qui ignore les sections inert, et la réaction à un viewport de clavier simulé.
- TypeScript : code de sortie 0, après correction d’une annotation de mock dans le test. Sortie : `.vite/mobile-typecheck.log`.
- ESLint sur `src` : code de sortie 0. Sortie : `.vite/mobile-lint.log`.
- Build Vite : code de sortie 0. Avertissements de chunks supérieurs à 500 kB et temps de plugins ; pas d’erreur de compilation. Sortie : `.vite/mobile-build.log`.
- `git diff --check` sur les fichiers concernés : code de sortie 0.
- Limite : Happy DOM valide les comportements, pas les positions réelles ni les zones sûres d’un téléphone. La vérification navigateur ci-dessous complète ces tests ; aucune recette Safari iOS/Chrome Android sur appareil réel.

## Fichiers touchés par ce lot mobile

`src/App.tsx`, `src/components/layout/MobileNavigation.tsx`, `src/components/layout/page-scroll.ts`, `src/components/layout/Header.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/useDesktopHeader.ts`, `src/components/activities/ActivitiesView.tsx`, `src/components/settings/view.tsx`, `src/components/dashboard-view.tsx`, `src/components/backup/BackupView.tsx`, `src/components/reconciliation-view.tsx`, `src/activities-dom/form-state-bar.ts`, `src/utils/focus-trap.ts`, `styles/_mobile-navigation.scss`, `style.scss`, `index.html`, `test/mobile-navigation.test.tsx`, et le présent rapport. Les modifications préexistantes de ces fichiers sont conservées.


## Vérification du rendu par l’agent principal

Résultats transmis par l’agent principal après contrôle CUA sur `http://127.0.0.1:5173/` :

- Captures pleine page à 390 × 844 : Activités et Configuration. Capture à 320 × 640 : Données.
- À 320 px, les six boutons mesurent 53,33 × 63 px. Les six destinations sont visibles.
- Activation des six sections avec Entrée : titre correct, `aria-current` correct, `.main-content.scrollTop` revenu à 0 à chaque changement.
- Fiche d’activité ouverte : la barre basse porte `aria-hidden=true` et `inert=true`. Ces attributs disparaissent à la fermeture.
- À 1280 × 800 : barre basse en `display:none`, navigation du rail en `display:block`. Viewport de test rétabli après vérification.
- Le clic natif CUA n’a pas abouti dans la surface embarquée. Cette recette prouve la disposition et la navigation au clavier simulé, pas une interaction tactile réelle.
- Point d’accessibilité préexistant relevé : certains dialogues inactifs masqués par opacité apparaissent dans l’arbre accessible (Calendrier, Détails, Activités supprimées). Ils ne proviennent pas du lot mobile. Prévoir une correction de leur masquage sémantique dans un lot dédié.


## Ajustement validé : suppression du burger mobile

- Le bouton, ses propriétés, le panneau latéral mobile et son état d’ouverture ont été retirés du chemin React. Le rail est monté uniquement en desktop.
- Les deux options hors session sont Apparence et Centre d’aide. En session partagée, le même bloc affiche aussi le compte et Se déconnecter.
- `useWorkspaceActions.ts` mutualise les opérations du rail desktop et de `MobilePreferences.tsx` : persistance du thème, rollback, état d’attente et déconnexion avec erreur visible restent les mêmes.
- Compte complet : six sections en bas, Préférences en tête de Configuration sur mobile. Compte lecture seule : Bilan et Réglages personnels, sans autorisation ni montage de la configuration métier.
- 20 tests ciblés réussis : mobile-navigation, desktop-header et settings-view. Ils vérifient notamment l’absence du burger, les options personnelles, le rappel d’aide et l’accès au bouton de sortie. Sortie `.vite/mobile-preferences-tests.log` ; code 0.
- Typecheck code 0 : `.vite/mobile-preferences-typecheck.log`. Le build final et la suite générale de ce dernier ajustement sont exécutés par l’agent principal.
- Fichiers supplémentaires : `src/components/layout/useWorkspaceActions.ts`, `src/components/settings/MobilePreferences.tsx`. Ajustements dans App, Header, Sidebar, MobileNavigation, SettingsView, styles mobiles et test mobile.

Contrôle CUA final à 390 × 844 : aucun bouton burger dans le DOM, Apparence et Centre d'aide visibles dans Réglages. L'aide s'ouvre et se ferme depuis ce nouvel emplacement. À 1280 × 800, le rail est présent, la barre basse est masquée et les préférences mobiles ne sont pas montées. Le viewport a été rétabli. La déconnexion en session Firebase réelle n'a pas été testée dans ce navigateur local.

Validation finale commune : **763 tests généraux réussis**, code 0, concurrence limitée à quatre fichiers. Les 14 tests multiutilisateurs sont également réussis. TypeScript, ESLint et compilation validés. La compilation conserve un avertissement de taille sur certains bundles. Le texte de l'aide précise maintenant d'attendre « Enregistré » et de traiter une erreur ou un conflit avant de fermer une fiche.


## Cause du test instable sous charge

Le test de fermeture du dialogue restait parfois `inert=true` malgré l’attente de 5 secondes. Le problème a été reproduit sans React avec Happy DOM 20.10.6 : `src/mutation-observer/MutationObserverListener.ts:43` place la fonction de notification uniquement dans une `WeakRef`. Un passage du ramasse-miettes peut la collecter alors que l’observateur reste actif. La fermeture ne déclenche ensuite plus sa notification.

Reproduction locale isolée : `npx --yes --package=node@24 -- node --expose-gc .vite/mobile-observer-gc-repro.mjs`. Résultat : 1 callback après ouverture, toujours 1 après fermeture et GC, code 1. Cette reproduction n’utilise ni le composant mobile ni React.

Le contournement est limité au test mobile : conserver une référence forte aux reporters de mutation pendant son exécution, via le `PropertySymbol.mutationListeners` exporté par Happy DOM. Le test continue de passer par le véritable MutationObserver et les commits React ; aucune notification ni mise à jour de composant n’est simulée. Un GC facultatif entre ouverture et fermeture permet de vérifier le cas causal avec `--expose-gc`. Aucun changement du composant ou de `node_modules`.

Validation : trois exécutions consécutives du fichier avec Node 24 et --expose-gc, chacune 8/8 réussie et code 0. Journaux .vite/mobile-navigation-gc-1.log, -2.log, -3.log. Typecheck final code 0 (.vite/mobile-navigation-gc-typecheck.log).
