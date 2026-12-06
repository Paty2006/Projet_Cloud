# Démonstration de la plateforme

Lancer depuis la racine du projet avec Node 24 :

```powershell
npx --yes --package=node@24 -- npm run dev:demo
```

Ouvrir http://127.0.0.1:5174/demo/index.html.

La page monte l’application complète avec ses six sections : Tableau de bord, Activités, Rapprochement GL, Grand Livre local, Configuration et Sauvegarde & Export. Les interactions utilisent des données fictives en mémoire.

## Jeux de données

- **Activité régulière** : 96 activités en 2026-2027 et 72 en 2025-2026. L’année active représente 92 323 $ de revenus et 458 heures de réservation.
- **Forte activité** : 240 activités en 2026-2027 et 72 en 2025-2026, pour vérifier les tableaux, les pages et le défilement.
- **Sans données** : état vide du dashboard et des activités.

Les données comprennent quatre salles, quatre départements, trois catégories de client et trois métiers. Les activités couvrent les quatre trimestres, le jour et le soir, les états facturés, à facturer et gratuits, ainsi que des heures supplémentaires.

Changer le scénario ou cliquer **Réinitialiser** remet les périodes et filtres à zéro. Le rechargement remet aussi le thème et les modifications à zéro. Les valeurs sont fictives et ne représentent aucun client, encaissement ou relevé réel.

## Isolation

- Serveur distinct sur le port 5174, lié à 127.0.0.1.
- Firebase désactivé par la configuration dédiée.
- L’adaptateur DB sélectionné par Vite utilise des objets en mémoire. Il n’ouvre pas IndexedDB.
- Les préférences localStorage et sessionStorage sont remplacées par un stockage en mémoire avant le chargement des composants.
- Le composant App est monté avec ses gestionnaires, mais l’entrée de production et la connexion Firebase ne sont pas chargées.
- Toutes les sections sont accessibles. Les exports déclenchés par l’utilisateur téléchargent des fichiers fictifs ; choisir un dossier de sauvegarde utilise le sélecteur local du navigateur.
- Le build de production habituel ne référence pas cette entrée. La configuration de démo refuse la commande build.

## Vérification

```powershell
npx --yes --package=node@24 -- node --import tsx --test --test-force-exit demo/demo.test.ts
npx --yes --package=node@24 -- node node_modules/typescript-native/bin/tsc --project demo/tsconfig.json
```

Le 6 décembre 2026 : quatre tests passés, typage vérifié. Le navigateur a également servi à vérifier les trois scénarios, les graphiques, la main-d’œuvre, les trimestres et l’ouverture d’une fiche. Cette démonstration valide l’affichage et les calculs avec des données synthétiques. Elle ne valide pas les intégrations cloud ni un déploiement.
