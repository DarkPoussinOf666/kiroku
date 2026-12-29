# Kiroku — Carnet Culturel Personnel

Application PWA personnelle en français pour suivre vos **livres**, **séries**, **films** et **mangas** avec couvertures officielles, progression détaillée, notes par épisode/chapitre, graphique hebdomadaire et fiches récap anti-spoilers.

## Stack technique

- **Frontend** : React 19, Vite 8, Tailwind CSS 4, D3, `vite-plugin-pwa` (Workbox)
- **Backend** : Express 4, TypeScript (bundlé via `esbuild` en `server.js` pour la production)
- **Base de données** : PostgreSQL + Drizzle ORM (`drizzle-orm`, `drizzle-kit`)
- **Authentification** : Firebase Auth (Google Sign-In) + vérification JWT via `firebase-admin`
- **Catalogues & enrichissement** : Google Books, OpenLibrary, TVMaze, Jikan/MAL, iTunes Movies, AniList GraphQL, Wikipédia FR et Gemini (`@google/genai`)

## Démarrage en local

1. Installer les dépendances :
   ```bash
   bun install
   ```
2. Copier `.env.example` vers `.env` et renseigner les variables PostgreSQL (et éventuellement `GEMINI_API_KEY` pour l'enrichissement Web IA).
3. Appliquer le schéma PostgreSQL :
   ```bash
   npm run db:migrate
   ```
4. Lancer le serveur de développement (`http://localhost:3000`) :
   ```bash
   npm run dev
   ```

## Scripts disponibles

- `npm run dev` : lance Express + middleware Vite en mode développement (`tsx server.ts`).
- `npm run build` : compile le frontend (`dist/`) puis bundle le serveur (`server.js`).
- `npm start` : démarre la version de production (`NODE_ENV=production node server.js`) sur `process.env.PORT || 3000`.
- `npm run lint` : vérification TypeScript (`tsc --noEmit`).
- `npm test` : exécute les tests automatisés Node (`tsx --test "src/**/*.test.ts"`).
- `npm run db:generate` : génère les migrations SQL Drizzle dans `drizzle/`.
- `npm run db:push` : pousse directement le schéma vers PostgreSQL.
- `npm run db:migrate` : applique les migrations SQL générées dans `drizzle/`.

## Variables d'environnement

Voir [`.env.example`](./.env.example).

- `PORT` : port d'écoute HTTP (défaut `3000`, injecté par Cloud Run).
- `DATABASE_URL` **ou** `SQL_INSTANCE_CONNECTION_NAME` (socket Unix `/cloudsql/...`) **ou** `SQL_HOST` / `SQL_PORT` / `SQL_DB_NAME` / `SQL_USER` / `SQL_PASSWORD` / `SQL_SSL`.
- `GEMINI_API_KEY` : optionnelle ; si absente, l'auto-enrichissement s'appuie sur les catalogues officiels, Wikipédia FR et les métadonnées OpenGraph/JSON-LD avec un bandeau d'avertissement.
- `APP_URL` : URL publique de l'application.

## Déploiement Cloud Run

1. Construire les artefacts localement (`npm run build`) et vérifier les tests (`npm run lint && npm test`).
2. Stocker les secrets (`GEMINI_API_KEY`, mot de passe PostgreSQL / `DATABASE_URL`) dans **Cloud Secret Manager** et les monter via `--set-secrets` (jamais en clair dans `--set-env-vars`).
3. Déployer avec `gcloud alpha run deploy` (`--source . --no-build --base-image=nodejs22 --run-upload`) ; le fichier `.gcloudignore` conserve `node_modules/`, `dist/`, `server.js` et `drizzle/` tout en excluant `.env*`, `.git/` et les tests.
4. Ajouter le domaine Cloud Run (et tout domaine `.cloud.run`) aux domaines autorisés dans Firebase Auth pour Google Sign-In.
