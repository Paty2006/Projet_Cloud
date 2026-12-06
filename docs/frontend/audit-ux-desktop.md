# Audit UX desktop et corrections

Date : 6 décembre 2026. Produit : Outil Marie.

## Verdict

La version précédente reproduisait la silhouette d’un dashboard sans organiser le travail. L’écran réunissait navigation, préférences, alerte, filtres, huit indicateurs, six graphiques et statistiques de personnel. Tout semblait important. Le résultat demandait de mémoriser les icônes, de défiler pour retrouver une information et de comprendre seul la portée de chaque commande.

L’objectif retenu est celui d’un outil desktop : comprendre où l’on est, trouver une action, obtenir un résultat lisible et revenir au travail sans perdre son contexte. La référence Apple guide la hiérarchie, les contrôles cohérents et la navigation clavier. Les accents bleu pétrole du projet restent en place.

## Constats et corrections

| Gravité | Constat observé | Conséquence | Correction appliquée |
| --- | --- | --- | --- |
| Élevée | Six icônes de navigation sans libellés visibles | Apprentissage inutile et erreurs de destination | À la demande de Darius, conservation de la barre compacte. Déploiement au survol, au défilement dessus et au focus clavier. Repli après sélection à la souris. |
| Élevée | Une expansion de menu peut recouvrir les commandes après navigation | Le clic suivant peut toucher une autre section | Repli après sélection ; ouverture par-dessus le contenu sans déplacer la page. |
| Élevée | Création, estimation et période affichées dans Configuration | Faux sentiment que ces commandes agissent sur la configuration | Commandes contextuelles : création sur Activités et dashboard, estimation et export global sur Activités ; période masquée dans Configuration et Sauvegarde. |
| Élevée | Six graphiques vides et huit zéros à l’arrivée | L’utilisateur ne sait pas s’il manque des données ou s’il doit attendre | Un seul état vide explique la période et les filtres, propose de les effacer ou de consulter les activités selon les droits. |
| Élevée | Synthèse, analyses et personnel empilés | Défilement excessif, objectifs mélangés | Trois vues nommées avec sélection explicite. Les filtres persistent entre les vues. |
| Élevée | Résultats de recherche rendus comme des div cliquables | Parcours clavier incomplet | Boutons natifs, nom accessible du champ, flèches pour parcourir, Échap pour fermer et rendre le focus. |
| Élevée | En-têtes de tri cliquables uniquement à la souris | Tri inaccessible au clavier | Boutons natifs dans les en-têtes, avec état aria-sort. |
| Moyenne | Alerte de sauvegarde non configurée dominante et longue | Le regard va à une configuration secondaire avant le travail | Message raccourci, surface neutre, action nommée. L’alerte de permission expirée conserve sa priorité. |
| Moyenne | Tous les indicateurs occupaient de grandes cartes | Faible densité utile sur desktop | Quatre indicateurs principaux, détails horaires moins saillants et graphique principal plus compact. |
| Moyenne | Portée des filtres ambiguë pour le rapprochement et le personnel | Risque de comparer des chiffres de périmètres différents | Portée explicitée ; filtres détaillés absents de Main-d’œuvre ; taux de rapprochement identifié comme global à la période. Aucun calcul métier changé. |
| Moyenne | État vide d’Activités proposait toujours de créer | Une recherche sans résultat poussait à créer un doublon | Message distinct selon présence de filtres et action de réinitialisation. |
| Moyenne | Barre d’actions de sélection seulement transparente | Commandes encore présentes dans le parcours d’accessibilité | Attribut hidden tant qu’aucune activité n’est sélectionnée. |
| Moyenne | Changement de période asynchrone sans état occupé | Clics concurrents et incertitude sur l’enregistrement | Contrôles désactivés durant la sauvegarde, indicateur de chargement, retour d’échec existant conservé. |
| Mineure | Export global représenté par un nuage seul | Signification ambiguë | Libellé Exporter visible, commande limitée à son contexte. |

## Ce qui est conservé

Les données, calculs, catégories de graphiques, exports, droits, raccourcis et raccordements du formulaire existant. Le thème sombre et les accents du projet. La navigation compacte demandée par Darius, avec libellés accessibles à la demande. Le mode clair reste disponible.

## Vérifications et limites

Audit du code et inspection navigateur du dashboard, de la liste d’activités, du dialogue de création, du rapprochement et de Configuration. Contrôles après correction à 1440 × 900 et 390 × 844. La barre mesure 78 px repliée et 248 px déployée ; le bord gauche du contenu reste à 108 px. À 390 px, document et contenu principal mesurent 390 px sans débordement global.

52 tests ciblés réussis : dashboard, filtres, export, recherche, période et sauvegarde. Deux nouveaux scénarios couvrent la séparation des vues et l’état vide ; un troisième couvre la recherche clavier et la fermeture par Échap. Les modifications ultérieures du sélecteur de période sont contrôlées séparément.

C’est un audit heuristique avec exécution locale, pas une étude d’utilisabilité avec des agents administratifs. Les temps d’accomplissement, erreurs réelles et compréhension des termes métier restent à mesurer auprès des utilisateurs. Les opérations financières et la synchronisation multi-utilisateur n’ont pas été exécutées en production. Aucun déploiement effectué.

## En-tête desktop au défilement

Choix validé par Darius : une ligne compacte conserve la recherche, la période et l’action principale. Le grand titre et les commandes secondaires se masquent. L’en-tête complet revient uniquement à une position de défilement égale à zéro. Les contrôles restent montés, donc la saisie de recherche et la sélection de période persistent.

Le comportement s’applique dès 901 px. Il suit le conteneur principal de chaque vue. La correction de navigation ci-dessous unifie aussi le défilement des activités sur ce conteneur. Les tableaux secondaires et les menus ne le pilotent pas. La réduction commence dès le premier pixel de défilement. Un espace de compensation limité aux pages courtes évite que le changement de hauteur ramène automatiquement le défilement à zéro. Une nouvelle section démarre en haut. La hauteur et les marges ne sont pas animées pendant le défilement.

Vérification navigateur sur données fictives en mémoire : à 1440 × 900, l’en-tête du dashboard passe de 129 à 59 px, libérant environ 69 px. À 901 × 800, celui d’Activités passe de 193 à 59 px. Une remontée partielle conserve la ligne compacte ; le retour à zéro rétablit l’en-tête complet. À 390 × 844, le comportement mobile reste inchangé et l’en-tête ne déborde pas horizontalement.

22 tests ciblés passent : cinq scénarios pour le défilement et la conservation des contrôles, neuf pour la période, huit pour la recherche. TypeScript, ESLint et compilation réussis. L’avertissement préexistant sur la taille des blocs JavaScript demeure.

## Références

- [Apple : concevoir pour macOS](https://developer.apple.com/design/human-interface-guidelines/designing-for-macos/) : densité adaptée au grand écran et usage des conventions desktop.
- [Apple : barres d’outils](https://developer.apple.com/design/human-interface-guidelines/toolbars/) : commandes liées au contenu et action principale identifiable.
- Cerveau : `02-knowledge/regles-design-frontend.md`, lu pendant l’audit. Application : état pressé, sauvegarde occupée, retour d’échec et focus visible.

## Prochaine preuve utilisateur

Faire réaliser quatre tâches sur une copie de données : retrouver une activité, changer de période, examiner les revenus d’un département et retrouver les heures d’un emploi. Noter les hésitations, erreurs et retours en arrière. Cette mesure validera les choix de hiérarchie ; la réussite des tests techniques seule ne le prouve pas.

Contrôles finaux : les 9 tests du sélecteur de période passent après ajout de l’état de sauvegarde. TypeScript et ESLint réussis. Compilation réussie avec l’avertissement déjà présent sur les blocs JavaScript supérieurs à 500 Ko. Un jeu isolé de huit activités fictives a permis de vérifier la synthèse chiffrée et le rendu des cinq graphiques d’analyses après changement de vue ; aucune de ces données n’a été enregistrée dans l’application. Les barres horizontales ont une épaisseur maximale de 24 px, pour qu’une catégorie unique ne devienne pas un bloc surdimensionné. Les couleurs catégorielles reprennent l’accent du projet ; vert et ambre sont réservés au statut de facturation.

## Démonstration avec données fictives

Une entrée locale dédiée utilise les vrais composants du dashboard, des analyses, de la main-d’œuvre et des activités. Trois jeux sont disponibles : 96 activités sur l’année active, 240 activités et une sélection vide. Les jeux renseignés incluent aussi 72 activités de l’année précédente. Le jeu régulier affiche 92 323 $ de revenus et 458 heures d’occupation.

Lancement et isolation : voir `demo/README.md`. Serveur distinct sur http://127.0.0.1:5174/demo/index.html ; stockage en mémoire, Firebase désactivé et aucune entrée ajoutée au build production.

Vérification navigateur : changement de scénario, changement de trimestre, cinq graphiques d’analyse visibles, tableaux horaires et coûts de personnel renseignés, ouverture et fermeture d’une fiche en consultation. Aucune erreur console observée. Les quatre tests du jeu de données et de l’adaptateur mémoire passent ; le typage de la démo est vérifié séparément.

## Correction de navigation dans Activités

La capture de Darius expose le problème principal : un tableau contraint en hauteur, onze colonnes et plusieurs commandes fixes ne laissent parfois qu’une ligne visible. Le précédent audit n’avait pas suffisamment vérifié les petites hauteurs de fenêtre avec une liste renseignée.

Corrections : un seul défilement vertical sur desktop, six colonnes métier par défaut, colonnes COBA et services accessibles par « Colonnes détaillées », salles en toutes lettres, bouton natif sur chaque nom pour ouvrir la fiche et organisme en seconde ligne. Le bouton de réinitialisation apparaît seulement lorsque des filtres sont actifs. La pagination reste accessible en bas, porte les libellés Précédent/Suivant et replace la nouvelle page au début de la liste. Les en-têtes suivent le défilement.

Vérification réelle à 1280 × 520 : quatre lignes complètes restent visibles après réduction de l’en-tête. Le tableau n’a plus de défilement interne ; sa hauteur correspond à celle de ses lignes. À 901 px de large, la vue simplifiée ne déborde pas horizontalement. À 390 px, le document reste à 390 px. Les huit tests ciblés passent : colonnes et recherche, pagination, ouverture de fiche et comportement de l’en-tête. TypeScript vérifié.


## Navigation généralisée et correction du périmètre

Corrections du 6 décembre 2026 : les pages Grand Livre, rapprochement, configuration et sauvegarde utilisent le défilement principal sur desktop. Les alertes de sauvegarde défilent avec le contenu. Le Grand Livre présente des fiches de compte repliables ; les réglages conservent leur navigation latérale et leurs lignes sont accessibles au clavier. La sauvegarde sépare exportation, restauration et maintenance. L’aide du rapprochement est repliée par défaut, et ses filtres portent directement les compteurs.

Précision de Darius : le comportement au défilement concerne uniquement l’en-tête. L’empilement des cartes a été retiré, avec son hook, ses attributs et ses styles. Les graphiques, listes et tableaux défilent normalement. L’en-tête devient compact dès le premier défilement et retrouve sa taille complète uniquement à zéro.

L’ancienne démo masquait quatre sections de la barre latérale. Elle monte maintenant le composant App complet : Tableau de bord, Activités, Rapprochement GL, Grand Livre local, Configuration et Sauvegarde & Export. Les données et préférences restent en mémoire sur le serveur de démonstration, sans connexion Firebase. Le rapprochement dispose de lignes fictives.

Vérification navigateur à 1440 × 850 : ouverture des quatre sections rétablies, six entrées visibles, six cartes d’analyse en position normale, en-tête réduit à 59 px après quelques pixels de défilement et rétabli au retour à zéro. Aucun déploiement effectué.

## Graphiques de l’application principale

Les changements sont intégrés dans `src/components/dashboard/dashboard-charts.ts`, `src/components/dashboard-view.tsx` et `styles/_charts.scss`, importé par la feuille globale. La démo utilise exactement ces composants.

Courbe de revenus pétrole avec remplissage progressif, axes discrets, mois horizontaux, montant total et moyenne mensuelle calculés sur la sélection. Barres affinées avec extrémités arrondies et valeurs précises affichées à droite. Infobulles et couleurs adaptées aux thèmes clair et sombre. Les valeurs, les montants négatifs, les filtres et les intitulés complets des infobulles sont conservés. Les totaux horaires affichés suivent les séries visibles de la légende.

Validation : TypeScript, ESLint et build réussis ; 19 tests ciblés réussis. Rendu contrôlé sur les données fictives, en clair et en sombre, sans erreur console observée. Dans l’application locale principale visitée, la période 2026-2027 est vide. Aucune donnée fictive n’a été écrite dans sa base. Aucun déploiement.


## Ajustements finaux demandés sur le site principal

Les données fictives ont été ajoutées dans la base locale de l’application sur le port 5173 : 168 activités au total, dont 96 sur 2026-2027 (92 323 $ et 458 heures). Elles sont identifiées par le préfixe [Fictif]. La fusion conserve les activités, les réglages et les codes déjà présents ; elle ne crée pas de doublons en cas de répétition. Une sauvegarde de sécurité `avant_donnees_fictives` précède l’écriture. La présence des données a été vérifiée après rechargement du site. L’action de chargement est disponible seulement dans l’état vide du serveur de développement local et refuse le mode cloud.

Le comportement précédent de l’en-tête est remplacé : il se masque à la descente, réapparaît en ligne compacte dès le premier mouvement vers le haut et retrouve sa taille complète tout en haut. Les champs restent montés pour conserver la saisie et la période. Un champ en cours de saisie reste accessible. Le défilement des menus et tableaux internes ne pilote pas l’en-tête. La position est préservée lors du changement de hauteur, y compris en bas de page.

Le sidebar conserve les mêmes positions verticales ouvert ou fermé. Sur les fenêtres basses, la hauteur des boutons et les espacements sont réduits ; la navigation peut défiler seulement si nécessaire, tandis que le thème et l’aide restent accessibles. Vérification à 975 × 533 : les huit boutons sont visibles, avec des positions verticales identiques avant et après expansion.

Le bandeau permanent « Données sur cet appareil uniquement » a été retiré à la demande de Darius. La configuration des sauvegardes reste dans sa section.

Validation finale : 27 tests ciblés réussis, TypeScript et ESLint réussis. Contrôle navigateur de la persistance des données, des deux états du sidebar, de la disparition de l’en-tête et de son rappel après une remontée de 1,33 px en bas des analyses. Aucun déploiement.
