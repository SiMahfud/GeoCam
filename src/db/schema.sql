-- 1. Preset lokasi yang sering digunakan
CREATE TABLE IF NOT EXISTS presets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    title_override TEXT,
    address_override TEXT,
    default_note TEXT,
    map_zoom INTEGER DEFAULT 17,
    map_type TEXT DEFAULT 'hybrid',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Cache Google Geocoding & Static Map (hemat kuota API)
CREATE TABLE IF NOT EXISTS location_cache (
    cache_key TEXT PRIMARY KEY,
    title TEXT,
    full_address TEXT,
    plus_code TEXT,
    country_code TEXT,
    timezone_id TEXT,
    utc_offset TEXT,
    elevation REAL,
    raw_json TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Riwayat pembuatan foto (metadata saja agar disk hemat)
CREATE TABLE IF NOT EXISTS render_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_filename TEXT,
    lat REAL,
    lng REAL,
    captured_at TEXT,
    note TEXT,
    overlay_config_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Pengaturan default aplikasi
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- 5. Sesi autentikasi persisten (tahan restart server)
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO app_settings (key, value) VALUES
    ('badge_text', 'GeoCam'),
    ('time_format', '12h'),
    ('jpeg_quality', '0.92'),
    ('default_map_type', 'hybrid'),
    ('default_map_zoom', '17'),
    ('show_minimap', 'true'),
    ('show_weather', 'true'),
    ('show_compass', 'true'),
    ('show_elevation', 'true'),
    ('show_badge', 'true'),
    ('show_note', 'true'),
    ('card_scale', '1.0');
