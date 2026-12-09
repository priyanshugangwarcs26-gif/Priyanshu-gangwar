import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { createApp } from './server/app';
import { createDatabase } from './server/db';
import { seedDatabase } from './server/seed';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');

const db = createDatabase();
const seedResult = seedDatabase(db);
if (seedResult.seeded) {
  console.log(
    `Auto-seeded empty database: ${seedResult.universities} universities, ${seedResult.users} users, ${seedResult.events} events, ${seedResult.registrations} registrations.`
  );
}

const app = createApp(db, { staticDir: distDir });
const port = Number(process.env.API_PORT || process.env.PORT || 3001);

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`CampusPulse server listening on http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
