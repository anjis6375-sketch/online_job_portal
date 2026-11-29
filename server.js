const app = require('./app');
const config = require('./src/config/env');
const { initDatabase, closeDatabase } = require('./src/config/database');

initDatabase(config.dbPath);

const server = app.listen(config.port, () => {
  console.log(`Online Job Portal backend running on http://localhost:${config.port}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}. Closing HTTP server and database...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
