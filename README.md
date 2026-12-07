# Outil Marie

Outil de gestion des activités, de la facturation et du rapprochement comptable.

L'application est hébergée sur **Firebase** et partagée par toute l'équipe :
chaque personne se connecte avec son compte, et les données (salles,
personnel, tarifs, activités, réservations, rapprochement) sont conservées
dans Firestore et synchronisées en temps réel entre les postes. Elle reste
utilisable sur téléphone (consultation hors du bureau).

Adresse : https://projet-cloud-73e07.web.app (ou
https://projet-cloud-73e07.firebaseapp.com si la première est bloquée par le
réseau).

## Démarrage

1. Ouvrir l'application dans un navigateur **Chrome** ou **Edge** (voir la
   section [Sauvegarde automatique](#sauvegarde-automatique-et-restauration)
   ci-dessous — cette fonctionnalité ne fonctionne que sur ces navigateurs).
2. Les six sections principales sont accessibles depuis le rail de gauche sur
   ordinateur, la barre du bas sur mobile ou les raccourcis clavier **Alt+1** à **Alt+6** :

   | Raccourci | Section              |
   | --------- | --------------------- |
   | Alt+1     | Tableau de bord       |
   | Alt+2     | Journal des activités |
   | Alt+3     | Rapprochement GL      |
   | Alt+4     | Rapport de compte     |
   | Alt+5     | Configuration         |
   | Alt+6     | Sauvegarde            |

Sur mobile, Apparence et Centre d'aide se trouvent dans **Réglages**. La
déconnexion y apparaît pour une session partagée. Les comptes en consultation
disposent du Bilan et des Réglages personnels uniquement.

## Accès de l'équipe (administratrice)

Il n'y a pas d'inscription libre : l'administratrice crée les comptes et
décide de leur rôle dans la [console Firebase](https://console.firebase.google.com/project/projet-cloud-73e07).

1. **Authentication > Users > Ajouter un utilisateur** : courriel et mot de
   passe temporaire (la personne pourra le changer avec « Mot de passe
   oublié » sur l'écran de connexion).
2. **Firestore Database > collection `allowed_users`** : créer un document
   dont l'identifiant est le courriel **en minuscules**, avec un champ texte
   `role` :
   - `full_access` : peut consulter et modifier ;
   - `dashboard_only` : consultation du tableau de bord seulement (aucune modification).
3. **Supabase > SQL Editor** : ajouter la même personne à la liste de
   l'équipe pour les pièces justificatives :
   `insert into public.team_members (email, role) values ('courriel@exemple.com', 'full_access');`
4. Pour retirer un accès, supprimer le document `allowed_users`, désactiver
   le compte dans Authentication et supprimer la ligne `team_members`.

Un compte qui n'est pas dans `allowed_users` peut se connecter mais ne voit
aucune donnée : les règles de sécurité ([firestore.rules](firestore.rules))
refusent toute lecture.

### Travail simultané et état de validation

Le code protège les activités contre les écrasements concurrents : une version
obsolète est refusée et la personne doit recharger ou rouvrir la fiche. Les
préférences visuelles et la période financière appartiennent à chaque compte.
Une base partagée vide n'importe jamais automatiquement les données locales.

Les écritures partagées attendent la confirmation du serveur. Une connexion
Internet est nécessaire ; aucune sauvegarde hors ligne durable n'est promise.
Les fichiers liés à un dossier local ne sont pas transférés aux autres postes.

Voir [l'audit multiutilisateur](docs/multiuser-audit.md) pour les corrections,
les tests automatisés et les limites.

## Nouveautés demandées par les utilisatrices

- **Calendrier** : filtre par salle (menu « Toutes les salles » ou puces de
  la légende pour en combiner plusieurs) ; le choix est mémorisé.
- **Tableau de bord** : filtres par trimestres, mois ou période libre,
  jour/soir (soir = à partir de 17 h, réglable), département, type et
  catégorie de client, salle ; heures facturées / à facturer / non
  facturées ; graphiques à barres horizontales ; tableau « Détail par » mois,
  département, catégorie ou salle ; bouton « Exporter cette vue (Excel) ».
- **Export Excel** : nouveau modèle « Rapport d'analyse » avec catégorie de
  client, mois, moment (jour/soir), heures d'occupation, statut de
  facturation et une feuille « PAR MOIS ».

Définitions utilisées (à ajuster au besoin) :

- *Facturée* : l'activité a un montant et est à l'état facturée/terminée
  (ou a une date de facturation) ; *À facturer* : un montant mais pas encore
  facturée ; *Non facturée* : aucun montant (sans frais).
- *Catégorie de client* : le type de client de la grille tarifaire choisi
  dans la réservation ; à défaut, Interne/Externe.

## Pièces justificatives en ligne (Supabase)

Les factures, reçus et contrats déposés dans l'onglet « Pièces
justificatives » d'une activité sont conservés dans **Supabase Storage**
(espace privé `pieces-justificatives`, un dossier par numéro d'activité,
25 Mo maximum par fichier). Supabase accepte le jeton de connexion Firebase
(authentification tierce) : aucune seconde connexion n'est demandée.

- Lecture : comptes `full_access` et `dashboard_only` ; ajout et
  suppression : `full_access` seulement.
- Mise en place : exécuter une fois [supabase-storage.sql](supabase-storage.sql)
  dans le SQL Editor du projet Supabase (crée l'espace, la table
  `team_members` et les règles d'accès).
- Configuration côté application : [src/supabase/config.ts](src/supabase/config.ts)
  (adresse du projet et clé publique).

## Données de démonstration

`SEED_EMAIL=... SEED_PASSWORD=... npx tsx scripts/seed-demo-data.ts` ajoute des
activités fictives (nom commençant par « [Fictif] ») dans la base partagée,
avec un compte `full_access`. Elles servent aux essais et à la présentation.

## Configuration initiale

Avant de créer des activités, il faut configurer les données de base dans
**Configuration** (Alt+5) :

- **Salles** : les espaces qui peuvent être réservés, avec leurs salles
  liées (réservées automatiquement avec la salle principale), le personnel
  et les frais associés.
- **Personnel** (salaires) : les postes et leurs taux horaires.
- **Services** : les prestations offertes et leurs tarifs.
- **Comptes** : le plan de comptes du grand livre utilisé pour la
  facturation et le rapprochement.
- **Taxes** : les taux de taxes applicables.

Les tarifs (salles, personnel, services) supportent un historique de taux
daté : on peut ajouter une nouvelle version de tarif avec une date d'entrée
en vigueur, sans perdre les taux précédents (utile pour les activités déjà
passées).

## Sauvegarde automatique et restauration

> En version partagée, les données sont déjà conservées par Firebase ; la
> sauvegarde dans un fichier reste disponible comme copie de sécurité
> supplémentaire.

L'application utilise la **File System Access API** du navigateur pour
sauvegarder automatiquement les données dans un fichier choisi par
l'utilisatrice. Cette API n'est disponible que sur **Chrome** et **Edge**
(pas sur Firefox ni Safari).

Dans la section **Sauvegarde** (Alt+6) :

1. Cliquer sur le bouton de connexion du fichier de sauvegarde automatique
   et choisir (ou créer) un fichier, par exemple
   `compta_marie_autosave.json`, sur un support fiable (disque local,
   OneDrive, clé USB, etc.).
2. Une fois connecté, l'application réécrit ce fichier automatiquement à
   chaque modification importante des données. Il n'y a rien d'autre à
   faire.
3. Il est recommandé de garder ce fichier sur un emplacement synchronisé
   (OneDrive, Google Drive, etc.) pour se protéger d'une panne de
   l'ordinateur.

### Restaurer une sauvegarde

En cas de problème (données corrompues, mauvaise manipulation, changement
d'ordinateur) :

1. Ouvrir l'application sur l'ordinateur où elle doit être restaurée.
2. Aller dans **Sauvegarde** (Alt+6).
3. Utiliser l'option de restauration à partir d'un fichier et sélectionner
   le fichier de sauvegarde (`compta_marie_autosave.json` ou un export
   manuel précédent).
4. Vérifier que les données affichées (salles, activités, personnel)
   correspondent à ce qui est attendu avant de continuer à travailler.

Il est aussi possible d'exporter manuellement les données en Excel depuis
cette section, pour un archivage ponctuel indépendant de la sauvegarde
automatique.

### Si le navigateur n'est pas supporté

Si l'application signale que la sauvegarde automatique n'est pas
disponible, c'est que le navigateur utilisé (Firefox, Safari) ne supporte
pas la File System Access API. Utiliser Chrome ou Edge pour bénéficier de
la sauvegarde automatique ; l'export manuel en Excel reste disponible dans
tous les cas comme filet de sécurité.

## Développement

```bash
npm install
npm run dev        # serveur de développement
npm run build       # build de production
npm test             # suite de tests
npm run test:coverage # couverture de tests
npm run typecheck    # vérification des types
npm run lint          # analyse statique
npm run deploy        # build + mise en ligne sur Firebase Hosting
npm run deploy:rules  # publier firestore.rules
```

`VITE_LOCAL_ONLY=1 npm run dev` lance l'app en mode local (IndexedDB, sans
connexion) pour essayer des changements sans toucher aux données partagées.
Le déploiement demande d'être connecté une fois avec
`npx firebase-tools login`.

Voir [test/SMOKE_TEST_CHECKLIST.md](test/SMOKE_TEST_CHECKLIST.md) pour la
liste de vérifications manuelles à effectuer avant de fusionner sur `main`.
