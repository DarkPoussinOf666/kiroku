import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dotenv from 'dotenv';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from './index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveMigrationsFolder(): string {
  const candidates = [
    path.resolve(process.cwd(), 'drizzle'),
    path.resolve(__dirname, 'drizzle'),
    path.resolve(__dirname, '../../drizzle'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Dossier de migrations Drizzle introuvable (cherché dans: ${candidates.join(', ')}).`
  );
}

export async function runMigrations(): Promise<void> {
  const migrationsFolder = resolveMigrationsFolder();
  await migrate(db, { migrationsFolder });
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === __filename &&
  /^migrate\.(?:ts|js|mjs)$/.test(path.basename(__filename));

if (isDirectExecution) {
  runMigrations()
    .then(async () => {
      console.log('Migrations PostgreSQL appliquées avec succès.');
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Échec des migrations PostgreSQL:', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
