# Audit mobile et animations

Vérification locale du 6 décembre 2026, application principale sur http://127.0.0.1:5173/.

## Problèmes corrigés

- Les lignes de personnel imposaient près de 900 px à un écran de 320 px. Personnel, équipements, frais, créneaux et facturation utilisent désormais des champs empilés, avec des libellés persistants et des boutons de retrait accessibles.
- La barre d’actions de facturation dépassait de la fiche. Les actions reviennent à la ligne, avec une cible tactile de 44 px minimum.
- Le Grand Livre masquait les montants hors écran. Chaque écriture devient une fiche sur téléphone, avec ses sept informations et un sélecteur de tri conservant le tri croissant/décroissant.
- Les tableaux d’analyse et de main-d’œuvre ont reçu la même présentation mobile. Les grilles à largeur minimale fixe et les canvas non initialisés ne dépassent plus.
- Les résultats de rapprochement et leur fenêtre de détails utilisent des fiches mobiles avec les montants saisis, GL et écarts nommés.
- Les huit rubriques de configuration et les sept sections d’une activité sont accessibles par des sélecteurs mobiles. La navigation desktop et les six destinations en bas sont conservées.
- Les versions de taux ont des libellés par champ. La matrice tarifaire présente chaque type de client avec son prix sur téléphone.
- Les champs des fenêtres mobiles utilisent une police de 16 px pour limiter le zoom automatique de saisie sur iOS.

## Animations

Les pages apparaissent en 220 ms, les cartes en 320 ms. Les boutons répondent immédiatement à la pression. Courbes, barres et anneau utilisent une transition de 550 ms, démarrée quand le graphique entre dans la zone visible. Les changements de préférence « réduire les animations » arrêtent les graphiques en cours. Les transitions CSS respectent également cette préférence. Aucun ajout de bibliothèque.

## Couverture navigateur

| Surface | Vérification |
| --- | --- |
| Six pages principales | Parcours à 320 px, 390 px et 768 px ; absence de débordement de page observé sur les états visités |
| Dashboard | Vue d’ensemble, Analyses et Main-d’œuvre à 320 px ; courbe avec données fictives affichée et inspectée |
| Activité existante | Sept sections à 320 px ; aucun champ, bouton ou tableau hors écran détecté dans les panneaux visités |
| Configuration | Huit panneaux à 320 px ; ouverture et annulation des formulaires compte, salle, département, emploi, équipement, tâche globale et programmable |
| Tarification | Salle Horizon existante : matrice de trois clients, débordement initial à 607 px corrigé à 320 px |
| Sauvegarde | Export, restauration et maintenance inspectés sans lancer d’opération sur les données |
| Calendrier | Mois et Jour à 320 px ; fenêtre contenue, vue journalière avec libellé d’activité |
| Desktop | Dashboard à 1280 px : barre latérale présente, navigation du bas masquée, aucune largeur de document excessive |

Les fenêtres ont été fermées sans enregistrer de modifications métier. La taille de navigateur forcée a été réinitialisée.

## Validation automatisée

Node 24.23.0, suite générale : **765 tests réussis, zéro échec**. Les tests couvrent notamment la collecte et la sauvegarde des créneaux, personnel, équipements et frais, les montants des graphiques, les actions de rapprochement et le choix des rubriques mobiles. Un test ajouté vérifie que la réduction des animations ne change pas les données affichées.

Commandes exécutées avec le binaire Node 24 disponible localement :

```text
node node_modules/tsx/dist/cli.mjs --test --test-concurrency=4 --test-force-exit "test/**/*.test.ts" "test/**/*.test.tsx"
node node_modules/typescript-native/bin/tsc
node node_modules/eslint/bin/eslint.js src
node node_modules/vite/bin/vite.js build
```

Le build signale encore des fichiers JavaScript de plus de 500 ko. Ce travail ne traite pas leur découpage.

## Limites

Contrôles réalisés dans Chromium avec des tailles de viewport mobiles, sans téléphone physique ni clavier iOS/Android. Le rapprochement peuplé est couvert par les tests de composants ; l’application principale n’avait pas d’import GL et aucun fichier n’a été importé pour cet audit. Les états conditionnels de chaque formulaire ne constituent pas une couverture exhaustive. Aucun déploiement effectué.

La règle du cerveau `02-knowledge/regles-design-frontend.md` a guidé les états pressés, les libellés et le focus visible des contrôles.

## Reprise du mouvement après retour utilisateur

La première passe d’animation décrite ci-dessus a été remplacée. Voir [la reprise du motion design](motion-design-reprise.md) pour les sources, la chorégraphie et les validations courantes. Les corrections de mise en page mobile sont conservées.
