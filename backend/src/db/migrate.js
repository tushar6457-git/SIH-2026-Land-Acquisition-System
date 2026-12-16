/**
 * Ordered, transactional SQL migration runner with SHA-256 checksum verification
 * and PostgreSQL advisory lock concurrency protection.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { getPool, closePool } = require('./pool');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');
const ADVISORY_LOCK_KEY = 72616016; // stable 32-bit key for NLAMS migrations

function listMigrationFiles(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d+_.*\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'en'));
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function runMigrations({ logger = console.log, closeWhenDone = false } = {}) {
  const pool = getPool();
  const client = await pool.connect();
  const applied = [];
  const skipped = [];

  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version         VARCHAR(40) PRIMARY KEY,
        filename        VARCHAR(200) NOT NULL UNIQUE,
        checksum_sha256 CHAR(64) NOT NULL,
        applied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existingRes = await client.query(
      'SELECT version, filename, checksum_sha256 FROM schema_migrations ORDER BY version ASC'
    );
    const existingByFilename = new Map(existingRes.rows.map((r) => [r.filename, r]));

    const files = listMigrationFiles();
    for (const filename of files) {
      const version = filename.split('_')[0];
      const fullPath = path.join(MIGRATIONS_DIR, filename);
      const sqlContent = fs.readFileSync(fullPath, 'utf8');
      const checksum = sha256(sqlContent);

      const already = existingByFilename.get(filename);
      if (already) {
        if (already.checksum_sha256 !== checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration "${filename}". Refusing to continue.`
          );
        }
        skipped.push(filename);
        logger(`[migrate] SKIP (already applied): ${filename}`);
        continue;
      }

      logger(`[migrate] APPLY: ${filename}`);
      await client.query('BEGIN');
      try {
        await client.query(sqlContent);
        await client.query(
          'INSERT INTO schema_migrations (version, filename, checksum_sha256) VALUES ($1, $2, $3)',
          [version, filename, checksum]
        );
        await client.query('COMMIT');
        applied.push(filename);
        logger(`[migrate] OK: ${filename}`);
      } catch (migErr) {
        await client.query('ROLLBACK');
        logger(`[migrate] FAIL: ${filename}`);
        throw migErr;
      }
    }

    return { applied, skipped };
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]);
    } catch {
      // Ignore unlock failure on dead connection
    }
    client.release();
    if (closeWhenDone) {
      await closePool();
    }
  }
}

if (require.main === module) {
  runMigrations({ closeWhenDone: true })
    .then(({ applied, skipped }) => {
      console.log(`[migrate] Complete. Applied: ${applied.length}, Skipped: ${skipped.length}`);
    })
    .catch((err) => {
      console.error('[migrate] Error:', err.code || '', err.message);
      process.exit(1);
    });
}

module.exports = {
  runMigrations,
  listMigrationFiles
};
