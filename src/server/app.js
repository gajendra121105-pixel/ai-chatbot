require('dotenv').config();
const express = require('express');
const path = require('node:path');
const chatRoutes = require('./routes/chat');

const app = express();
const clientDirectory = path.resolve(__dirname, '../../dist/client');

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  next();
});
app.use(express.json({ limit: '32kb', strict: true }));
app.get('/healthz', (_req, res) => res.status(200).json({ status: 'ok' }));
app.use('/api/chat', chatRoutes);
app.use(express.static(clientDirectory, { index: false, maxAge: '1h' }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  return res.sendFile(path.join(clientDirectory, 'index.html'), (error) => {
    if (error) next(error);
  });
});
app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Your request is too large.' });
  }
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  const status = Number.isInteger(error?.status) ? error.status : 500;
  if (status === 500) console.error('Request failed:', error.message);
  return res.status(status).json({
    error: status === 500 ? 'Something went wrong. Please try again.' : error.message,
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 10000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Noir server listening on port ${port}`);
  });
  server.requestTimeout = 60_000;
}

module.exports = app;
