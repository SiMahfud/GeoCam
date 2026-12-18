const express = require('express');
const { getDb } = require('../db/database');

const router = express.Router();

const ALLOWED_MAP_TYPES = new Set(['satellite', 'hybrid', 'roadmap']);

// -------------------- SETTINGS --------------------
function readPublicSettings(db) {
  const rows = db
    .prepare("SELECT key, value FROM app_settings WHERE key NOT LIKE 'internal_%'")
    .all();
  const settings = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

router.get('/settings', (req, res) => {
  const db = getDb();
  return res.json({ settings: readPublicSettings(db) });
});

router.put('/settings', (req, res) => {
  const db = getDb();
  const updates = req.body?.settings && typeof req.body.settings === 'object'
    ? req.body.settings
    : req.body;

  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    return res.status(400).json({ error: 'Format settings tidak valid.' });
  }

  const upsert = db.prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const transaction = db.transaction((entries) => {
    for (const [k, v] of entries) {
      if (
        typeof k === 'string' &&
        k.trim().length > 0 &&
        !k.trim().startsWith('internal_') &&
        v !== undefined &&
        v !== null
      ) {
        upsert.run(k.trim(), String(v));
      }
    }
  });

  transaction(Object.entries(updates));

  return res.json({ settings: readPublicSettings(db) });
});

// -------------------- PRESETS --------------------
router.get('/presets', (req, res) => {
  const db = getDb();
  const presets = db.prepare('SELECT * FROM presets ORDER BY created_at DESC, id DESC').all();
  return res.json({ presets });
});

router.post('/presets', (req, res) => {
  const db = getDb();
  const {
    name,
    lat,
    lng,
    title_override = null,
    address_override = null,
    default_note = null,
    map_zoom = 17,
    map_type = 'hybrid',
  } = req.body || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Nama preset wajib diisi.' });
  }

  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || numLat < -90 || numLat > 90) {
    return res.status(400).json({ error: 'Latitude tidak valid (-90 s.d. 90).' });
  }
  if (!Number.isFinite(numLng) || numLng < -180 || numLng > 180) {
    return res.status(400).json({ error: 'Longitude tidak valid (-180 s.d. 180).' });
  }

  const zoom = Math.min(20, Math.max(14, Number.parseInt(map_zoom, 10) || 17));
  const safeMapType = ALLOWED_MAP_TYPES.has(map_type) ? map_type : 'hybrid';

  const info = db
    .prepare(
      `INSERT INTO presets (name, lat, lng, title_override, address_override, default_note, map_zoom, map_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name.trim(),
      numLat,
      numLng,
      title_override ? String(title_override) : null,
      address_override ? String(address_override) : null,
      default_note ? String(default_note) : null,
      zoom,
      safeMapType
    );

  const preset = db.prepare('SELECT * FROM presets WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json({ preset });
});

router.delete('/presets/:id', (req, res) => {
  const db = getDb();
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID preset tidak valid.' });
  }

  const result = db.prepare('DELETE FROM presets WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Preset tidak ditemukan.' });
  }
  return res.json({ ok: true, id });
});

// -------------------- HISTORY --------------------
router.get('/history', (req, res) => {
  const db = getDb();
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const rows = db
    .prepare('SELECT * FROM render_history ORDER BY created_at DESC, id DESC LIMIT ?')
    .all(limit);

  const history = rows.map((row) => {
    let overlayConfig = null;
    if (row.overlay_config_json) {
      try {
        overlayConfig = JSON.parse(row.overlay_config_json);
      } catch {
        overlayConfig = null;
      }
    }
    return {
      ...row,
      overlay_config: overlayConfig,
    };
  });

  return res.json({ history });
});

router.post('/history', (req, res) => {
  const db = getDb();
  const {
    original_filename = null,
    lat = null,
    lng = null,
    captured_at = null,
    note = null,
    overlay_config = null,
    overlay_config_json = null,
  } = req.body || {};

  const numLat = lat !== null && lat !== undefined && lat !== '' ? Number(lat) : null;
  const numLng = lng !== null && lng !== undefined && lng !== '' ? Number(lng) : null;

  const configStr = overlay_config_json
    ? String(overlay_config_json)
    : overlay_config
      ? JSON.stringify(overlay_config)
      : null;

  const info = db
    .prepare(
      `INSERT INTO render_history (original_filename, lat, lng, captured_at, note, overlay_config_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      original_filename ? String(original_filename) : null,
      Number.isFinite(numLat) ? numLat : null,
      Number.isFinite(numLng) ? numLng : null,
      captured_at ? String(captured_at) : null,
      note ? String(note) : null,
      configStr
    );

  const entry = db.prepare('SELECT * FROM render_history WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json({ entry });
});

module.exports = router;
