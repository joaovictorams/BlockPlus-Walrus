// SQLite via libSQL. The same code talks to a local file or a hosted Turso database:
//   local (default):  TURSO_DATABASE_URL unset  -> file:database.sqlite
//   production:       TURSO_DATABASE_URL="libsql://<db>.turso.io" + TURSO_AUTH_TOKEN
import { createClient } from '@libsql/client';

const client = createClient({
    url: process.env.TURSO_DATABASE_URL || 'file:database.sqlite',
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
});

// libSQL rejects undefined parameters, so map them to NULL.
const fix = (args) => args.map((a) => (a === undefined ? null : a));
// Plain objects, so rows serialize cleanly with res.json().
const toObjects = (rs) => rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])));

// better-sqlite3-style facade, but async: always `await db.prepare(sql).get(...)`.
const db = {
    exec: (sql) => client.execute(sql),
    prepare(sql) {
        const exec = (a) => client.execute({ sql, args: fix(a) });
        return {
            run: async (...a) => {
                const rs = await exec(a);
                return { changes: rs.rowsAffected, lastInsertRowid: rs.lastInsertRowid };
            },
            get: async (...a) => toObjects(await exec(a))[0],
            all: async (...a) => toObjects(await exec(a)),
        };
    },
};

await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT UNIQUE,
        email TEXT UNIQUE,
        password TEXT NOT NULL,
        wallet TEXT,
        username TEXT UNIQUE,
        tx_digest TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

await db.exec(`
    CREATE TABLE IF NOT EXISTS file (
        id INTEGER PRIMARY KEY AUTOINCREMENT UNIQUE,
        hash TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        size REAL NOT NULL,
        original_filename TEXT NOT NULL,
        sui_object_id TEXT,
        end_epoch INTEGER,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
    )
`);

// Migrations for databases created by earlier versions (adds columns, never drops data).
async function addColumnIfMissing(table, column, type) {
    const cols = (await db.prepare(`PRAGMA table_info(${table})`).all()).map((c) => c.name);
    if (!cols.includes(column)) await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}
await addColumnIfMissing('users', 'tx_digest', 'TEXT');
await addColumnIfMissing('file', 'sui_object_id', 'TEXT');
await addColumnIfMissing('file', 'end_epoch', 'INTEGER');

// One registration per payment: a transaction digest can't be reused.
await db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_tx_digest ON users (tx_digest) WHERE tx_digest IS NOT NULL`);

console.log(`✅ Database ready (${process.env.TURSO_DATABASE_URL ? 'Turso' : 'local file'})`);

export default db;
