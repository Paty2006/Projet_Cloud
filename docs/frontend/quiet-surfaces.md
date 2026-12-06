# Nettoyage des surfaces

6 décembre 2026. Application principale, sans déploiement.

## Décision

Darius demande une interface sobre : retirer les cadres décoratifs et les cartes imbriquées, faire ressortir les données. Le défilement naturel desktop et la sidebar fixe sont conservés.

## Changements

- Dashboard : indicateurs sans boîte, hiérarchie typographique, graphiques ouverts séparés par une ligne fine. Retrait des enveloppes autour des onglets et des fonds colorés des statistiques internes.
- Activités et rapprochement : retrait du cadre extérieur des tableaux et du fond des barres de filtres. Les lignes, états et contrôles restent identifiables.
- Grand Livre : groupes dépliables séparés par des lignes ; codes comptables en texte plutôt qu'en badges décoratifs.
- Configuration : suppression de la grande carte englobante et des cartes par entrée. Couleur de salle alignée avec le nom, texte descriptif en dessous.
- Données : exports, statut, rappel et sauvegarde automatique présentés en sections. Retrait de la boîte autour du rappel ; boutons d'export à leur largeur utile.
- Formulaires : grilles de tarifs, distributions et réservations séparées par des lignes. Retrait des trois niveaux de cadres dans les tarifs ; conservation des champs, des numéros d'étape, des aides et des contrôles.
- Les champs, menus, fenêtres modales, zones de dépôt et états de focus conservent leur surface fonctionnelle.

## Références consultées

Skills locaux `frontend-design` et `design-critique`. Notes Cerveau `02-knowledge/design-motion/anti-patterns-ce-qui-fait-IA-ou-cheap.md` et `02-knowledge/design-motion/teardown-references-premium.md` : éviter l'imbrication de cartes, préserver une hiérarchie de densité et vérifier les contrastes par le calcul.

## Validation

- Six pages parcourues à 1280 px et 390 px. Aucun débordement horizontal mesuré à 390 px.
- Formulaire de salle ouvert et annulé à 320 px : largeur du formulaire 320 px, contenu et largeur scrollable de 312 px. Aucune donnée métier enregistrée pendant cette vérification.
- Rendu du dashboard observé en thèmes sombre et clair. Contrastes WCAG calculés sur quatre textes HTML du dashboard : sombre de 7,08 à 9,28 avant renforcement ; clair après correction de 5,52 à 5,71. Il ne s'agit pas d'un audit de contraste exhaustif des graphiques et de tous les états.
- 45 tests existants réussis : dashboard, configuration, Grand Livre, rapprochement, sauvegardes, défilement desktop.
- TypeScript, lint et build Vite réussis. Avertissement préexistant sur les fichiers de plus de 500 kB.
- Aucun message d'erreur navigateur relevé. Thème sombre et taille normale du navigateur rétablis.
