# Reprise du motion design

6 décembre 2026. Application principale, sans déploiement.

## Critique de la première passe

Les fondus s’appliquaient uniformément à des blocs entiers. Ils ne montraient ni la relation entre deux états, ni l’ordre de lecture. Le hook des graphiques détruisait chaque instance après chaque rendu React : ouvrir un filtre pouvait relancer les graphes sans changement des données. Les onglets changeaient de fond instantanément.

## Sources réellement consultées

Cerveau :

- `05-projects/Projet 3D Web Animation/04-web-animation-patterns.md`, section « Micro-interactions & motion design » : mouvement interruptible, courbes d’accélération adaptées, séparation entre entrée et mise à jour, budget d’animation limité.
- `09-archive/05-projects/veille-web-design-motion-scroll/rapports/2026-06-24-session-44-motion-triage-matrix-choisir-bon-moteur.md` : choisir le moteur selon l’intention ; CSS/WAAPI pour l’interface, ne pas ajouter GSAP uniquement pour des fondus.

Skills lus : `cerveau`, `transitions-dev`, `transitions-polish`, `gsap-react`. Les deux skills Transitions sont appliqués ici. La recette `16-tabs-sliding.md` fournit le CSS du sélecteur glissant et son positionnement mesuré. Ses couleurs et dimensions sont adaptées par des surcharges séparées. GSAP n’est pas ajouté : Chart.js possède déjà son moteur de transition des données.

Documentation officielle vérifiée : [mise à jour des graphiques](https://www.chartjs.org/docs/latest/developers/updates.html), [tracé progressif](https://www.chartjs.org/docs/latest/samples/animations/progressive-line.html), [animations](https://www.chartjs.org/docs/latest/configuration/animations.html).

## Mouvement livré

| Interaction | Mouvement | Intention |
| --- | --- | --- |
| Entrée dans le dashboard | Indicateurs puis titres de graphiques ; décalage de 40 ms, plafonné à 160 ms | Donner un ordre de lecture |
| Choix d’un onglet | Indicateur mesuré, glissement de 250 ms | Montrer le changement de sélection |
| Première apparition des barres | Croissance avec départs décalés, budget de décalage plafonné à 200 ms | Lire les catégories en séquence |
| Première apparition de la courbe | Tracé de gauche à droite, environ 650 ms | Suivre la période chronologiquement |
| Changement de filtre | Conservation des objets de séries et interpolation en 300 ms | Comprendre la nouvelle répartition |
| Anneau | Ouverture angulaire, puis évolution des proportions | Montrer la composition |
| Rendu sans changement de données | Aucun redémarrage des graphiques | Éviter le mouvement gratuit |

Les valeurs financières restent exactes. Pas de compteur inventant des montants intermédiaires. Pas de boucle décorative, de parallaxe ou de détournement du défilement. Les fondus génériques de la première passe sont retirés. Le mouvement des indicateurs est immédiat au clavier et lors du redimensionnement. La préférence de réduction des animations est respectée ; les animations actives des titres sont annulées au focus et au démontage.

## Vérification

- 24 tests ciblés réussis : dashboard, chiffres des graphiques, identité des séries après mise à jour, callbacks actualisés, plafond de cascade et réduction des animations.
- TypeScript et build réussis. Avertissement de poids des bundles supérieur à 500 ko toujours présent, sans nouvelle dépendance.
- Navigateur Chromium : courbe et anneau, filtres Jour/Soir, indicateurs d’onglets, retour aux données complètes ; vérification à 1280 px et 320 px.
- Aucun message d’erreur navigateur pendant ces interactions. Largeur du contenu à 320 px : 312 px. Taille de navigateur forcée réinitialisée.
- Pas de mesure instrumentée de FPS ni de test sur téléphone physique. Les captures vérifient le rendu et les états finaux ; elles ne constituent pas une mesure de fluidité.


## Extension aux autres pages et formulaires

6 décembre 2026.

- Navigation : entrée latérale de 12 px en 220 ms, sens lié à l'ordre des sections. Aucun délai avant rendu, aucune conservation de pages inactives. Le dashboard conserve sa propre séquence pour éviter une double animation.
- Saisie : la première interaction dans la page interrompt le mouvement. Un changement de page rapide annule la transition précédente. Aucun mouvement au premier affichage ni lors d'un simple nouveau rendu React.
- Formulaires : ouverture commune en 250 ms. Sur desktop, léger agrandissement depuis 97 % ; sur mobile, déplacement vertical de 16 px sans réduction du texte. Même animation pour les fenêtres React montées à la demande et les fenêtres historiques activées par classe.
- Sous-sections : transition courte de 180 ms entre les rubriques de configuration et les onglets de la fiche activité.
- Couches : suppression de l'isolation de la zone principale qui plaçait les formulaires derrière le voile global sur desktop. Suppression du deuxième voile des formulaires de configuration. Les animations de page excluent les fenêtres fixes et leurs ancêtres.
- Accessibilité : les fenêtres inactives utilisent `visibility: hidden` pour retirer leurs contrôles du parcours clavier. Les mouvements sont désactivés avec `prefers-reduced-motion`, y compris si la préférence change pendant une transition JS.
- Aucune modification des sauvegardes, de la validation métier ou des mécanismes de fermeture des formulaires React.

Source complémentaire consultée : Cerveau, `02-knowledge/design-motion/accessibilite-performance-motion.md`. Application des recettes locales `transitions-dev/06-modal.md` et `08-page-side-by-side.md`, adaptée aux fenêtres centrées existantes et à la navigation synchrone. CSS pour les fenêtres, WAAPI pour le mouvement interruptible des pages ; aucune bibliothèque ajoutée.

Contrôles de cette extension :

- 26 tests ciblés réussis : transitions, interruption, réduction des mouvements, absence de WAAPI, configuration, navigation des activités et rapprochement.
- TypeScript, ESLint et build Vite réussis. Avertissement préexistant sur les gros fichiers du build.
- Navigateur : six pages parcourues à 1280 px puis 390 px ; aucune largeur excédentaire mesurée sur les six pages mobiles. Formulaire de tâche programmable, création d'activité, calendrier et fiche d'activité ouverts puis fermés sans enregistrement.
- Formulaire de configuration : une seule couche de fond active ; le formulaire est bien au premier plan. Fermeture avec Échap vérifiée.
- Fiche activité à 320 px : largeur de 320 px et hauteur de 740 px, navigation basse masquée pendant l'ouverture. Aucun message d'erreur navigateur sur ce parcours.
- La préférence de réduction du mouvement est testée en environnement DOM simulé ; pas de mesure FPS ni de vérification sur téléphone physique.


La première exécution complète a donné 772 réussites et un échec sur le test de changement d'année financière. Ce test utilisait une pause fixe de 50 ms avant de lire une mise à jour asynchrone. Remplacement par `waitFor` sur les mêmes assertions, avec un plafond de 3 secondes. Les six tests du filtre de période passent après correction.

Relance complète finale : 773 tests réussis, 0 échec, 0 ignoré. Code de sortie 0, durée 120 secondes.
