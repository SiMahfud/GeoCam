require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const { initDatabase } = require('./src/db/database');
const {
  requireAuth,
  handleLogin,
  handleLogout,
  handleSessionStatus,
} = require('./src/middleware/auth');
const locationRoutes = require('./src/routes/location.routes');
const weatherRoutes = require('./src/routes/weather.routes');
const photoRoutes = require('./src/routes/photo.routes');
const presetsRoutes = require('./src/routes/presets.routes');

function createApp(options = {}) {
  initDatabase(options.dbPath);

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());

  // Static frontend assets
  app.use(express.static(path.join(__dirname, 'public')));

  // Serve piexifjs locally so frontend works without external CDN
  app.get('/vendor/piexif.js', (req, res) => {
    res.sendFile(require.resolve('piexifjs/piexif.js'));
  });

  // Auth endpoints (public)
  app.post('/api/auth/login', handleLogin);
  app.post('/api/auth/logout', handleLogout);
  app.get('/api/auth/status', handleSessionStatus);

  // Protect all remaining /api/* endpoints
  app.use('/api', requireAuth);

  app.use('/api/location', locationRoutes);
  app.use('/api/weather', weatherRoutes);
  app.use('/api/photo', photoRoutes);
  app.use('/api', presetsRoutes);

  // Multer / generic error handler
  app.use((err, req, res, next) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Ukuran file terlalu besar (maksimal 50 MB).' });
    }
    if (err) {
      return res.status(err.status || 500).json({ error: err.message || 'Terjadi kesalahan server.' });
    }
    return next();
  });

  return app;
}

if (require.main === module) {
  const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`GeoCam server berjalan di http://localhost:${PORT}`);
  });
}

module.exports = { createApp };
