const { Pool, types } = require('pg');
const config = require('../config/env');
const AppError = require('../utils/AppError');

// Preserve DATE (OID 1082) as raw YYYY-MM-DD strings (no timezone shift).
types.setTypeParser(1082, (val) => val);
// Preserve NUMERIC (OID 1700) as exact decimal strings (never JS floating point).
types.setTypeParser(1700, (val) => val);

let poolInstance = null;

function validateDbConfig(dbCfg = config.db) {
  const missing = [];
  if (!dbCfg.host) missing.push('DB_HOST');
  if (!dbCfg.database) missing.push('DB_NAME');
  if (!dbCfg.user) missing.push('DB_USER');
  if (!dbCfg.password) missing.push('DB_PASSWORD');
  if (missing.length > 0) {
    throw new AppError(
      `Database configuration incomplete. Missing: ${missing.join(', ')}`,
      503,
      'DB_CONFIG_MISSING'
    );
  }
  return dbCfg;
}

function getPool() {
  if (poolInstance) return poolInstance;

  const dbCfg = validateDbConfig(config.db);
  poolInstance = new Pool({
    host: dbCfg.host,
    port: dbCfg.port,
    database: dbCfg.database,
    user: dbCfg.user,
    password: dbCfg.password,
    ssl: dbCfg.ssl ? { rejectUnauthorized: true } : false,
    max: dbCfg.max,
    idleTimeoutMillis: dbCfg.idleTimeoutMillis,
    connectionTimeoutMillis: dbCfg.connectionTimeoutMillis,
    options: `-c statement_timeout=${dbCfg.statementTimeoutMs} -c TimeZone=UTC`
  });

  poolInstance.on('error', (err) => {
    console.error('[DB POOL ERROR]', err.code || 'UNKNOWN', err.message || 'Idle client error');
  });

  return poolInstance;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Executes a multi-statement callback inside a single checked-out client transaction.
 * Always commits on success, rolls back on error, and unconditionally releases in finally.
 */
async function withTransaction(callback) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('[DB ROLLBACK ERROR]', rollbackErr.code || 'UNKNOWN');
    }
    throw err;
  } finally {
    client.release();
  }
}

async function checkDatabaseHealth() {
  const start = process.hrtime.bigint();
  const pool = getPool();
  const verRes = await pool.query('SELECT version() AS version, current_database() AS database');
  let latestMigration = null;
  let migrationCount = 0;

  try {
    const migRes = await pool.query(
      'SELECT version, filename, applied_at FROM schema_migrations ORDER BY version DESC LIMIT 1'
    );
    const cntRes = await pool.query('SELECT count(*)::int AS count FROM schema_migrations');
    migrationCount = cntRes.rows[0] ? cntRes.rows[0].count : 0;
    if (migRes.rows[0]) {
      latestMigration = migRes.rows[0].filename;
    }
  } catch (err) {
    // 42P01 = undefined_table (migrations not yet run)
    if (err.code !== '42P01') throw err;
  }

  const latencyMs = Number(process.hrtime.bigint() - start) / 1e6;
  return {
    connected: true,
    postgresVersion: verRes.rows[0].version,
    database: verRes.rows[0].database,
    latestMigration,
    migrationCount,
    latencyMs: Number(latencyMs.toFixed(2)),
    spatialMode: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS'
  };
}

async function closePool() {
  if (!poolInstance) return;
  const active = poolInstance;
  poolInstance = null;
  await active.end();
}

module.exports = {
  validateDbConfig,
  getPool,
  query,
  withTransaction,
  checkDatabaseHealth,
  closePool
};
