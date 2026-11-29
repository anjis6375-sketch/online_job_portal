const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('node:path');
const config = require('./src/config/env');
const apiRoutes = require('./src/routes');
const { notFoundHandler, errorHandler } = require('./src/middlewares/error.middleware');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.resolve(config.uploadDir)));

app.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Online Job Portal API is running',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/v1', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
