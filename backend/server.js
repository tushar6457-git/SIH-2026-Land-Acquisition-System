const config = require('./src/config/env');
const app = require('./src/app');
const { closePool } = require('./src/db/pool');

const server = app.listen(config.port, () => {
  console.log(
    `[${config.nodeEnv}] ${config.appName} listening at http://localhost:${config.port}/`
  );
  console.log(
    `API v1 available at http://localhost:${config.port}/api/${config.apiVersion}`
  );
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nReceived ${signal}. Shutting down server gracefully...`);
  server.close(async (err) => {
    try {
      await closePool();
    } catch (poolErr) {
      console.error('Error closing PostgreSQL pool:', poolErr.code || poolErr.message);
    }
    if (err) {
      console.error('Error during server shutdown:', err.message);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
