const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const { ensureDbReady, isPostgres } = require('./db');
const asyncHandler = require('./utils/asyncHandler');

const authRoutes = require('./routes/auth');
const drinksRoutes = require('./routes/drinks');
const ordersRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const settingsRoutes = require('./routes/settings');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors(
    allowedOrigins.length > 0
      ? {
          origin: allowedOrigins,
          credentials: true,
        }
      : undefined
  )
);
app.use(express.json({ limit: '1mb' }));

app.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    await ensureDbReady();
    res.json({
      ok: true,
      brand: 'Paka Kale Siridhanya Drinks',
      database: isPostgres ? 'postgres' : 'sqlite',
      timestamp: new Date().toISOString(),
    });
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/drinks', drinksRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);

// Serve built frontend when running locally in single-port mode
if (!process.env.VERCEL) {
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
}

// 404 handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

if (!process.env.VERCEL && require.main === module) {
  ensureDbReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Paka Kale API listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

module.exports = app;
