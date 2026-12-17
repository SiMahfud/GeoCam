const fs = require('fs');
const path = require('path');
const { getDb } = require('../db/database');

const DEFAULT_CACHE_DIR = path.join(__dirname, '..', '..', 'cache', 'maps');
const ALLOWED_MAP_TYPES = new Set(['satellite', 'hybrid', 'roadmap']);

function isValidKey(key) {
  return Boolean(key && typeof key === 'string' && key.trim() && !key.includes('your_server_api_key'));
}

/**
 * Round coordinate to 5 decimal places (~1.1 meter precision).
 * @param {number|string} value
 * @returns {string}
 */
function roundCoord5(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error('Koordinat tidak valid.');
  }
  const fixed = num.toFixed(5);
  return Number(fixed) === 0 ? '0.00000' : fixed;
}

function makeCacheKey(lat, lng) {
  return `${roundCoord5(lat)}_${roundCoord5(lng)}`;
}

/**
 * Format Google Time Zone API offsets (seconds) to "GMT +07:00" format.
 */
function formatUtcOffset(totalSeconds) {
  const sign = totalSeconds >= 0 ? '+' : '-';
  const abs = Math.abs(Math.round(totalSeconds));
  const hours = String(Math.floor(abs / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((abs % 3600) / 60)).padStart(2, '0');
  return `GMT ${sign}${hours}:${minutes}`;
}

/**
 * Extract human-friendly area title, country code, and Plus Code from Google Geocoding JSON.
 */
function parseGeocodingResponse(data) {
  const results = Array.isArray(data?.results) ? data.results : [];
  const primary = results[0] || {};
  const components = Array.isArray(primary.address_components) ? primary.address_components : [];

  const findComp = (...types) =>
    components.find((c) => types.some((t) => Array.isArray(c.types) && c.types.includes(t)));

  const locality =
    findComp('sublocality_level_1', 'sublocality', 'locality', 'administrative_area_level_3')?.long_name ||
    findComp('administrative_area_level_2')?.long_name ||
    '';
  const region = findComp('administrative_area_level_1')?.long_name || '';
  const countryComp = findComp('country');
  const countryName = countryComp?.long_name || '';
  const countryCode = (countryComp?.short_name || '').toUpperCase();

  const titleParts = [locality, region, countryName].filter(Boolean);
  const title = titleParts.join(', ') || primary.formatted_address || '';

  const globalPlusCode = data?.plus_code?.global_code || primary?.plus_code?.global_code || '';
  const compoundPlusCode = data?.plus_code?.compound_code || primary?.plus_code?.compound_code || '';
  const plusCode = compoundPlusCode || globalPlusCode || '';

  return {
    title,
    full_address: primary.formatted_address || '',
    plus_code: plusCode,
    country_code: countryCode,
  };
}

/**
 * Reverse geocode & fetch timezone with SQLite caching (5-decimal precision).
 */
async function reverseGeocode(lat, lng, options = {}) {
  const fetchFn = options.fetchImpl || fetch;
  const db = options.db || getDb();
  const serverKey = options.apiKey ?? process.env.GOOGLE_SERVER_KEY;

  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || numLat < -90 || numLat > 90) {
    const err = new Error('Latitude tidak valid (-90 s.d. 90).');
    err.status = 400;
    throw err;
  }
  if (!Number.isFinite(numLng) || numLng < -180 || numLng > 180) {
    const err = new Error('Longitude tidak valid (-180 s.d. 180).');
    err.status = 400;
    throw err;
  }

  const lat5 = roundCoord5(numLat);
  const lng5 = roundCoord5(numLng);
  const cacheKey = `${lat5}_${lng5}`;

  const cached = db.prepare('SELECT * FROM location_cache WHERE cache_key = ?').get(cacheKey);
  if (cached && !options.forceRefresh) {
    return {
      cache_key: cached.cache_key,
      lat: Number(lat5),
      lng: Number(lng5),
      title: cached.title || '',
      full_address: cached.full_address || '',
      plus_code: cached.plus_code || '',
      country_code: cached.country_code || '',
      timezone_id: cached.timezone_id || '',
      utc_offset: cached.utc_offset || '',
      elevation: cached.elevation,
      cached: true,
      updated_at: cached.updated_at,
    };
  }

  if (!isValidKey(serverKey)) {
    const err = new Error('GOOGLE_SERVER_KEY belum dikonfigurasi pada file .env.');
    err.status = 503;
    throw err;
  }

  const geocodeUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  geocodeUrl.searchParams.set('latlng', `${lat5},${lng5}`);
  geocodeUrl.searchParams.set('key', serverKey);

  const timestamp = options.timestamp || Math.floor(Date.now() / 1000);
  const tzUrl = new URL('https://maps.googleapis.com/maps/api/timezone/json');
  tzUrl.searchParams.set('location', `${lat5},${lng5}`);
  tzUrl.searchParams.set('timestamp', String(timestamp));
  tzUrl.searchParams.set('key', serverKey);

  const [geoRes, tzRes] = await Promise.all([
    fetchFn(geocodeUrl.toString()),
    fetchFn(tzUrl.toString()),
  ]);

  if (!geoRes.ok) {
    const err = new Error(`Google Geocoding API HTTP ${geoRes.status}`);
    err.status = 502;
    throw err;
  }

  const geoData = await geoRes.json();
  if (geoData.status !== 'OK' && geoData.status !== 'ZERO_RESULTS') {
    const err = new Error(`Google Geocoding API error: ${geoData.status} ${geoData.error_message || ''}`.trim());
    err.status = 502;
    throw err;
  }

  const parsed = parseGeocodingResponse(geoData);

  let timezoneId = '';
  let utcOffset = '';
  let tzData = null;
  if (tzRes.ok) {
    tzData = await tzRes.json();
    if (tzData.status === 'OK') {
      timezoneId = tzData.timeZoneId || '';
      const totalOffset = (Number(tzData.rawOffset) || 0) + (Number(tzData.dstOffset) || 0);
      utcOffset = formatUtcOffset(totalOffset);
    }
  }

  const rawJson = JSON.stringify({ geocode: geoData, timezone: tzData });

  db.prepare(
    `INSERT INTO location_cache (
      cache_key, title, full_address, plus_code, country_code, timezone_id, utc_offset, elevation, raw_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(cache_key) DO UPDATE SET
      title = excluded.title,
      full_address = excluded.full_address,
      plus_code = excluded.plus_code,
      country_code = excluded.country_code,
      timezone_id = excluded.timezone_id,
      utc_offset = excluded.utc_offset,
      elevation = COALESCE(excluded.elevation, location_cache.elevation),
      raw_json = excluded.raw_json,
      updated_at = CURRENT_TIMESTAMP`
  ).run(
    cacheKey,
    parsed.title,
    parsed.full_address,
    parsed.plus_code,
    parsed.country_code,
    timezoneId,
    utcOffset,
    null,
    rawJson
  );

  return {
    cache_key: cacheKey,
    lat: Number(lat5),
    lng: Number(lng5),
    ...parsed,
    timezone_id: timezoneId,
    utc_offset: utcOffset,
    elevation: null,
    cached: false,
  };
}

/**
 * Fetch Google Maps Static API image and cache PNG locally in cache/maps/.
 */
async function getStaticMap({ lat, lng, zoom = 17, type = 'hybrid' }, options = {}) {
  const fetchFn = options.fetchImpl || fetch;
  const cacheDir = options.cacheDir || DEFAULT_CACHE_DIR;
  const serverKey = options.apiKey ?? process.env.GOOGLE_SERVER_KEY;

  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || numLat < -90 || numLat > 90) {
    const err = new Error('Latitude tidak valid (-90 s.d. 90).');
    err.status = 400;
    throw err;
  }
  if (!Number.isFinite(numLng) || numLng < -180 || numLng > 180) {
    const err = new Error('Longitude tidak valid (-180 s.d. 180).');
    err.status = 400;
    throw err;
  }

  const safeZoom = Math.min(20, Math.max(14, Number.parseInt(zoom, 10) || 17));
  const safeType = ALLOWED_MAP_TYPES.has(type) ? type : 'hybrid';

  const lat5 = roundCoord5(numLat);
  const lng5 = roundCoord5(numLng);

  fs.mkdirSync(cacheDir, { recursive: true });
  const filename = `${lat5}_${lng5}_z${safeZoom}_${safeType}.png`;
  const filePath = path.join(cacheDir, filename);

  if (fs.existsSync(filePath) && !options.forceRefresh) {
    const buffer = fs.readFileSync(filePath);
    return {
      buffer,
      contentType: 'image/png',
      cached: true,
      filename,
    };
  }

  if (!isValidKey(serverKey)) {
    const err = new Error('GOOGLE_SERVER_KEY belum dikonfigurasi pada file .env.');
    err.status = 503;
    throw err;
  }

  const staticUrl = new URL('https://maps.googleapis.com/maps/api/staticmap');
  staticUrl.searchParams.set('center', `${lat5},${lng5}`);
  staticUrl.searchParams.set('zoom', String(safeZoom));
  staticUrl.searchParams.set('size', '320x320');
  staticUrl.searchParams.set('scale', '2');
  staticUrl.searchParams.set('maptype', safeType);
  staticUrl.searchParams.set('markers', `color:red|${lat5},${lng5}`);
  staticUrl.searchParams.set('key', serverKey);

  const response = await fetchFn(staticUrl.toString());
  if (!response.ok) {
    const err = new Error(`Google Maps Static API HTTP ${response.status}`);
    err.status = 502;
    throw err;
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length === 0) {
    const err = new Error('Google Maps Static API mengembalikan gambar kosong.');
    err.status = 502;
    throw err;
  }

  fs.writeFileSync(filePath, buffer);

  return {
    buffer,
    contentType: response.headers.get('content-type') || 'image/png',
    cached: false,
    filename,
  };
}

module.exports = {
  roundCoord5,
  makeCacheKey,
  formatUtcOffset,
  parseGeocodingResponse,
  reverseGeocode,
  getStaticMap,
  isValidKey,
};
