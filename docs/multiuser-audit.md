# Accès multiutilisateur : audit et corrections

Date : 6 décembre 2026. Projet : Outil Marie.

## Besoin principal

Le document client demande un accès sécurisé et simultané pour l'équipe. Le dépôt possédait déjà Firebase Authentication, une liste d'accès et Firestore. Une connexion fonctionnelle ne suffisait toutefois pas à garantir la conservation des modifications concurrentes.

## Corrections réalisées

| Problème constaté dans le code | Correction |
| --- | --- |
| Écrasement possible d'une activité modifiée sur un autre poste | Transactions avec comparaison de la version lue. Une modification ou suppression obsolète est refusée. |
| Enregistrements rapprochés susceptibles de se concurrencer | File de sauvegarde par session, distinction entre données confirmées et modifications en cours. |
| Une fiche ouverte gardait des champs obsolètes après une mise à jour distante | Blocage de son autosauvegarde avec indication de fermer et rouvrir la fiche. |
| Une fenêtre de configuration pouvait soumettre un ancien formulaire après réception d'une modification distante | Vérification de la configuration à l'ouverture et avant soumission. En cas de changement, réouverture demandée. |
| Révocation ou changement de rôle ignoré par une session déjà ouverte | Écoute du document d'autorisation, masquage de l'application et rechargement de session. |
| Chargement asynchrone d'un ancien compte pouvant se terminer après un changement de session | Chargement associé à l'UID et invalidation des callbacks périmés. |
| Un document d'autorisation avec un rôle inconnu accordait la lecture | Règles serveur limitées aux deux rôles reconnus. |
| Thème et date de sauvegarde présents dans la configuration commune | Préférences individuelles sous `user_prefs/{uid}`. Le rôle consultation peut enregistrer ses préférences. |
| Base partagée vide susceptible d'importer automatiquement la base locale et ses données fictives | Initialisation vide en mémoire. Migration vers le partagé uniquement par restauration explicite. |
| Cache Firestore persistant commun au navigateur | Cache en mémoire pour les nouvelles sessions. Lecture des droits depuis le serveur. |
| Copie automatique de données partagées dans la base locale au chargement ou à la sauvegarde automatique | Suppression de ces copies implicites. Les exports explicites restent disponibles. |
| Délai de huit secondes présenté comme une sauvegarde réussie sans confirmation serveur | Écritures partagées confirmées par transactions, y compris historique et décisions de rapprochement. Les refus remontent à l'appelant. |
| Restauration annonçant un succès après échec de sauvegarde | Contrôle du résultat réel. Conservation de l'historique partagé pendant la restauration. |

Les paramètres de configuration sont comparés par groupe (salles, services, départements, etc.). Deux personnes peuvent modifier deux groupes différents. Deux modifications du même groupe peuvent produire un conflit à résoudre par rechargement. Les décisions de rapprochement restent remplaçables : elles ne disposent pas d'un éditeur avec résolution de conflit ni d'un verrou de présence.

## Preuves exécutées

La commande `npm run test:multiuser` lance et arrête les émulateurs Auth et Firestore pour le projet isolé `demo-outil-marie`. Elle utilise le SDK Firebase réel et les règles du dépôt. Aucun compte ni document de production n'est utilisé.

Résultat : **14 tests réussis**, code de sortie 0.

- Refus des anonymes, non-membres, rôles invalides et tentatives de modification de la liste d'accès.
- Consultation autorisée, écritures partagées interdites au rôle consultation, préférences limitées au compte propriétaire.
- Conservation des modifications simultanées sur deux activités distinctes.
- Rejet d'une édition et d'une suppression obsolètes.
- Fusion de groupes de configuration distincts et rejet d'un conflit sur le même groupe.
- Sérialisation des sauvegardes rapprochées, sans écho incorrect dans l'interface.
- Réception des créations, modifications et suppressions distantes.
- Séparation du thème et de la période financière par utilisatrice.
- Révocation reçue par l'écouteur et refus des lectures par le serveur.
- Préférences de consultation sans écriture de configuration commune.
- Refus serveur transmis sans faux succès ni création d'historique.
- Connexion d'un compte de test et refus d'un mauvais mot de passe via Auth Emulator.
- Test de composant AuthGate avec fournisseur simulé : changement de compte pendant le chargement et masquage après révocation.
- Démarrage sur une base partagée vide : absence d'import des données fictives locales, absence d'écriture des valeurs par défaut dans Firestore et conservation de la base locale.

Des tests de composants supplémentaires couvrent le formulaire de configuration devenu obsolète et l'autosauvegarde d'une fiche modifiée à distance. Ils utilisent un DOM simulé et ne constituent pas un test de deux téléphones physiques.

Vérification finale : suite générale **763/763**, code 0, avec quatre fichiers concurrents (`tsx --test --test-concurrency=4 --test-force-exit test/**/*.test.ts test/**/*.test.tsx`). TypeScript, ESLint et compilation Vite validés. Journaux locaux : `.vite/final-tests.log`, `.vite/final-typecheck.log`, `.vite/final-lint.log`, `.vite/final-build.log`. L'import de la couche partagée sans API `crypto` a également été exécuté avec succès pour préserver les aperçus HTTP sur réseau local.

### Rejouer sous PowerShell

Prérequis : dépendances installées, Node 24, Java 21 disponible, ports 8088 et 9098 libres.

```powershell
Set-Location C:\Users\Darius\Desktop\Projet_Cloud
npx --yes --package=node@24 -- npm run test:multiuser
```

Le profil `VITE_FIREBASE_EMULATORS=1` est réservé au serveur de développement. Le contournement local `VITE_LOCAL_ONLY=1` est également limité au développement ; il n'enlève pas l'authentification d'un build de production.

## Production : accès bloqué, aucun déploiement

Les lectures Firebase Hosting du projet `outil-marie-examen` ont renvoyé **403, caller does not have permission**, avec chacun des deux comptes CLI disponibles. Les règles réellement déployées, les comptes clients et l'état des données en ligne n'ont donc pas pu être vérifiés. Les corrections sont dans le dépôt, sans publication.

Pour terminer la recette en ligne : utiliser un compte Firebase autorisé pour ce projet, vérifier les comptes et rôles existants, publier les corrections après validation de Darius, puis exécuter un scénario sur deux sessions distinctes. Vérifier création, modification, conflit sur une même fiche, lecture seule et révocation.

## Limites et compléments utiles

1. **Documents partagés** : les fichiers et dossiers liés utilisent des handles conservés dans l'IndexedDB du poste. Firestore partage leur identifiant, pas le contenu du fichier. Un espace documentaire partagé avec ses propres droits reste à définir et à intégrer.
2. **Sauvegarde centrale** : les exports JSON et la sauvegarde dans un dossier local ne prouvent pas l'existence d'une sauvegarde serveur automatique. Configuration, rétention et restauration de cette sauvegarde restent à vérifier avec l'accès Firebase.
3. **Lecture seule** : `dashboard_only` limite l'interface au tableau de bord et interdit les écritures partagées. Les règles autorisent néanmoins la lecture des documents source nécessaires aux graphiques. Ce rôle ne fournit pas une confidentialité champ par champ.
4. **Réseau** : aucune coupure physique de connexion n'a été validée. Les transactions attendent une confirmation serveur ; le travail hors ligne durable n'est pas promis. Le test `disableNetwork()` du SDK ne constituait pas une simulation fiable de coupure des RPC de transaction et n'a pas été retenu comme preuve.
5. **Volume** : les restaurations volumineuses restent soumises aux limites des transactions Firestore. Aucun test de charge ni de restauration de plusieurs milliers d'activités n'a été exécuté.
6. **Copies déjà exportées** : une révocation bloque les futurs accès partagés ; elle n'efface pas les fichiers que la personne a déjà téléchargés ni les anciennes sauvegardes locales.

Après la recette du besoin principal, les ajouts les plus utiles sont un indicateur de synchronisation, l'affichage des personnes qui consultent une fiche, puis une gestion des accès dans l'application. Ils ne sont pas inclus dans ces corrections.

Références techniques : [transactions Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions), [tests des règles avec les émulateurs](https://firebase.google.com/docs/firestore/security/test-rules-emulator), [limites de l'émulateur Firestore](https://firebase.google.com/docs/emulator-suite/connect_firestore).
