const express = require('express');
const { reverseGeocode, getStaticMap } = require('../services/googleMaps.service');

const router = express.Router();

router.get('/reverse', async (req, res) => {
  try {
    const { lat, lng, refresh } = req.query;
    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Parameter lat dan lng wajib diisi.' });
    }
    const result = await reverseGeocode(lat, lng, { forceRefresh: refresh === '1' });
    return res.json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Gagal melakukan reverse geocoding.' });
  }
});

router.get('/static-map', async (req, res) => {
  try {
    const { lat, lng, zoom, type, refresh } = req.query;
    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Parameter lat dan lng wajib diisi.' });
    }

    const result = await getStaticMap(
      { lat, lng, zoom, type },
      { forceRefresh: refresh === '1' }
    );

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-GeoCam-Cache', result.cached ? 'HIT' : 'MISS');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    return res.send(result.buffer);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Gagal mengambil peta statis.' });
  }
});

module.exports = router;
