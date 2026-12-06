# Défilement naturel sur desktop

6 décembre 2026. Demande validée par Darius : seule la sidebar reste fixe.

À partir de 901 px, la colonne principale est l'unique zone de défilement vertical des pages. Le titre, la recherche, les périodes, les actions, les onglets, les rubriques de configuration, les en-têtes de tableaux et la pagination suivent le contenu. La barre de sélection multiple suit aussi la page. Les fenêtres modales et leurs propres zones de lecture conservent leur fonctionnement.

Suppression du hook de masquage et de réduction du header, des classes correspondantes et de l'espace artificiel réservé au scroll. Le changement de section et la pagination remettent la colonne principale en haut. Les tableaux détaillés gardent uniquement leur défilement horizontal lorsque nécessaire. La mise en page mobile reste distincte.

Référence consultée dans le Cerveau : `05-projects/videos-scroll-web/_synthese.md`, doctrine de choix du mécanisme minimal adapté au besoin. La nouvelle instruction explicite de Darius remplace le comportement de header documenté précédemment.

Validation :

- 21 tests ciblés réussis : header stable, six sections, retour en haut, pagination, navigation mobile et transitions.
- TypeScript, lint et build réussis.
- Navigateur à 1280 × 800 : six pages vérifiées, aucun élément sticky dans la colonne principale. Dashboard descendu de 520 px : header à -506 px, sidebar à 14 px ; remontée de 80 px : header à -426 px, sidebar toujours à 14 px.
- Configuration, longue liste de salles : header et rubriques remontent avec le contenu, sidebar inchangée.
- À 1024 px, tableau détaillé de 1120 px dans une zone de 849 px : défilement horizontal local ; aucune surlargeur de la colonne principale.
- À 390 px : navigation basse fixe préservée, largeur de document de 390 px, aucun message d'erreur navigateur relevé.

Validation locale, aucun déploiement.
