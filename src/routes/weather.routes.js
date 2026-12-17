const express = require('express');
const { getWeather } = require('../services/weather.service');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { lat, lng, datetime } = req.query;
    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Parameter lat dan lng wajib diisi.' });
    }
    const result = await getWeather({ lat, lng, datetime });
    return res.json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Gagal mengambil data cuaca.' });
  }
});

module.exports = router;
