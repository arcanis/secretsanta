import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHandler, openDatabase } from './app.ts';

const port = Number(process.env.PORT ?? 8787);
const dbFile = process.env.DATABASE_FILE ?? path.resolve('data', 'secretsanta.db');
const staticDir = process.env.STATIC_DIR ?? path.resolve('dist');

mkdirSync(path.dirname(dbFile), {recursive: true});

const db = openDatabase(dbFile);
const server = createServer(createHandler(db, staticDir));

server.listen(port, () => {
  console.log(`Secret Santa listening on http://localhost:${port} (db: ${dbFile})`);
});

const shutdown = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
