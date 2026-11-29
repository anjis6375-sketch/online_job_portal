const path = require('node:path');

require('dotenv').config();

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'data', 'job_portal.db'),
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-access-secret-change-in-prod',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-prod',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
  uploadDir: process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'),
};

module.exports = config;
