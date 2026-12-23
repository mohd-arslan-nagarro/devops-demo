const express = require('express');

const app = express();
const APP_ENV = process.env.APP_ENV || 'local';
const VERSION = process.env.APP_VERSION || 'dev';

app.disable('x-powered-by');

app.get('/', (req, res) => {
  res.json({
    message: 'Hello from devops-demo',
    environment: APP_ENV,
    version: VERSION,
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'UP' });
});

app.get('/version', (req, res) => {
  res.json({ version: VERSION, environment: APP_ENV });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

module.exports = app;
