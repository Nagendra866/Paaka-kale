const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');

// Initialize DB & seed before mounting routes
require('./db');

const authRoutes = require('./routes/auth');
const drinksRoutes = require('./routes/drinks');
const ordersRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const settingsRoutes = require('./routes/settings');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, brand: 'Paka Kale Siridhanya Drinks', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/drinks', drinksRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);

// Serve built frontend if present (production mode)
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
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

app.listen(PORT, () => {
  console.log(`Paka Kale API listening on http://localhost:${PORT}`);
});
