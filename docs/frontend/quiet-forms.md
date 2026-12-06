# Fiches et formulaires sobres

Date : 6 décembre 2026.

## Changements

- Un fond unique par fenêtre, titres moins lourds, pieds de formulaire sans bande de fond supplémentaire.
- Fiches d’activité : sections repliables avec chevrons, réservations sans double cadre, générateur de créneaux et tarifs personnalisés séparés par un trait discret. Historique présenté en liste, sans cartes ni second défilement vertical.
- Formulaires de configuration : mêmes espacements et titres. Conditions programmables séparées, boutons ET / OU dans les couleurs du projet et sélection annoncée avec aria-pressed.
- Sur mobile, les lignes de saisie deviennent des groupes avec séparateurs, sans carte entourant chaque ligne.
- Export Excel : sections et sous-sections sans cadres, quatre modes en deux colonnes sur desktop et une sur mobile, choix actif teinté, champs natifs remplacés par les classes existantes du projet, titres sans emojis décoratifs. Les actions des préréglages ont un nom accessible.
- Champs, zones de dépôt, avertissements, validations, focus clavier et comportement des formulaires conservés. Styles de simplification limités à l’écran pour préserver les impressions.

## Vérifications exécutées

- 140 tests existants ciblés : fiches d’activité, réservations, salles, créneaux, personnel, équipements, configuration, création, export et rapprochement.
- Après la dernière finition des contrôles : 14 de ces tests réexécutés, tous réussis.
- TypeScript sans émission, ESLint et build Vite : codes de sortie 0. Avertissement existant sur les chunks de plus de 500 ko.
- Application principale locale, données fictives : sept sections de la fiche parcourues ; sept formulaires d’ajout de configuration ouverts puis annulés ; création d’activité et export personnalisé ouverts sans soumission.
- Inspection visuelle desktop 1280 × 900. Inspection mobile 320 × 800 des tarifs, conditions programmables, facturation et export, y compris dates personnalisées et colonnes. Aucun débordement horizontal des fenêtres et de leur contenu contrôlés : largeur fenêtre 320, contenu 312, scrollWidth identique.
- Export contrôlé en thèmes sombre et clair. Focus visible observé sur la création d’activité. Aucune erreur console observée pendant le contrôle final.
- Les états serveur, authentification et tous les jeux possibles de données n’ont pas été parcourus dans le navigateur. Aucun déploiement.

## Références de conception

Règles du Cerveau : `02-knowledge/design-motion/anti-patterns-ce-qui-fait-IA-ou-cheap.md` (limiter les cartes imbriquées et privilégier la hiérarchie), `02-knowledge/design-motion/teardown-references-premium.md` (retenue et états interactifs), `02-knowledge/design-motion/accessibilite-performance-motion.md` (respect des préférences de mouvement). Aucun nouveau mécanisme de défilement ajouté.
