const config = require('./src/config/env');
const app = require('./src/app');

const server = app.listen(config.port, () => {
  console.log(
    `[${config.nodeEnv}] ${config.appName} listening at http://localhost:${config.port}/`
  );
  console.log(
    `API v1 available at http://localhost:${config.port}/api/${config.apiVersion}`
  );
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down server gracefully...`);
  server.close((err) => {
    if (err) {
      console.error('Error during server shutdown:', err);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
