const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { initDatabase, closeDatabase } = require('../src/db/database');
const {
  roundCoord5,
  makeCacheKey,
  formatUtcOffset,
  reverseGeocode,
  getStaticMap,
} = require('../src/services/googleMaps.service');
const { getWeather } = require('../src/services/weather.service');

test('Fase 2: Google Maps reverse geocode caching (5 decimals) & static map file cache', async (t) => {
  const db = initDatabase(':memory:');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'geocam-maps-'));
  t.after(() => {
    closeDatabase();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  assert.equal(roundCoord5(-8.250082), '-8.25008');
  assert.equal(makeCacheKey(-8.250082, 112.487974), '-8.25008_112.48797');
  assert.equal(formatUtcOffset(25200), 'GMT +07:00');

  let fetchCalls = 0;
  const mockFetch = async (url) => {
    fetchCalls += 1;
    if (url.includes('/geocode/json')) {
      return {
        ok: true,
        json: async () => ({
          status: 'OK',
          plus_code: { compound_code: 'QFXQ+X5 Sumbermanjing Kulon' },
          results: [
            {
              formatted_address: 'Jl. Raya Sumbermanjing Kulon, Malang, Jawa Timur 65162, Indonesia',
              address_components: [
                { long_name: 'Sumbermanjing Kulon', types: ['locality'] },
                { long_name: 'Jawa Timur', types: ['administrative_area_level_1'] },
                { long_name: 'Indonesia', short_name: 'ID', types: ['country'] },
              ],
            },
          ],
        }),
      };
    }
    if (url.includes('/timezone/json')) {
      return {
        ok: true,
        json: async () => ({
          status: 'OK',
          timeZoneId: 'Asia/Jakarta',
          rawOffset: 25200,
          dstOffset: 0,
        }),
      };
    }
    if (url.includes('/staticmap')) {
      return {
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  // First reverseGeocode call hits Google API (2 requests: geocode + timezone)
  const first = await reverseGeocode(-8.250082, 112.487974, {
    db,
    apiKey: 'fake_valid_key',
    fetchImpl: mockFetch,
  });
  assert.equal(first.cached, false);
  assert.equal(first.country_code, 'ID');
  assert.equal(first.utc_offset, 'GMT +07:00');
  assert.equal(first.title, 'Sumbermanjing Kulon, Jawa Timur, Indonesia');
  assert.equal(fetchCalls, 2);

  // Second call within same 5-decimal coordinate hits SQLite cache (0 new fetch calls)
  const second = await reverseGeocode(-8.250084, 112.487971, {
    db,
    apiKey: 'fake_valid_key',
    fetchImpl: mockFetch,
  });
  assert.equal(second.cached, true);
  assert.equal(fetchCalls, 2);

  // Static map first call hits Google Static Map API and caches PNG on disk
  const map1 = await getStaticMap(
    { lat: -8.250082, lng: 112.487974, zoom: 17, type: 'hybrid' },
    { cacheDir: tmpDir, apiKey: 'fake_valid_key', fetchImpl: mockFetch }
  );
  assert.equal(map1.cached, false);
  assert.equal(fetchCalls, 3);
  assert.ok(fs.existsSync(path.join(tmpDir, map1.filename)));

  // Second static map request hits local file cache (0 new fetch calls)
  const map2 = await getStaticMap(
    { lat: -8.250081, lng: 112.487973, zoom: 17, type: 'hybrid' },
    { cacheDir: tmpDir, apiKey: 'fake_valid_key', fetchImpl: mockFetch }
  );
  assert.equal(map2.cached, true);
  assert.equal(fetchCalls, 3);
});

test('Fase 2: Open-Meteo Forecast vs Historical Archive routing', async () => {
  const seenUrls = [];
  const mockWeatherFetch = async (url) => {
    seenUrls.push(url);
    return {
      ok: true,
      json: async () => ({
        elevation: 245.4,
        timezone: 'Asia/Jakarta',
        utc_offset_seconds: 25200,
        hourly: {
          time: ['2025-01-10T07:00', '2025-01-10T08:00', '2026-12-17T07:00'],
          temperature_2m: [24.2, 26.5, 29.1],
          relative_humidity_2m: [84, 78, 72],
          wind_speed_10m: [7.5, 9.2, 11.4],
          weather_code: [1, 2, 0],
        },
      }),
    };
  };

  // Historical date (> 5 days ago) uses archive-api.open-meteo.com
  const hist = await getWeather(
    { lat: -8.25008, lng: 112.48797, datetime: '2025-01-10T07:31' },
    { fetchImpl: mockWeatherFetch, now: '2026-12-17T12:00:00Z' }
  );
  assert.ok(seenUrls[0].startsWith('https://archive-api.open-meteo.com/v1/archive'));
  assert.equal(hist.source, 'open-meteo-archive');
  assert.equal(hist.temperature, 24.2);
  assert.equal(hist.elevation, 245);

  // Recent/today date uses api.open-meteo.com/v1/forecast
  const live = await getWeather(
    { lat: -8.25008, lng: 112.48797, datetime: '2026-12-17T07:31' },
    { fetchImpl: mockWeatherFetch, now: '2026-12-17T12:00:00Z' }
  );
  assert.ok(seenUrls[1].startsWith('https://api.open-meteo.com/v1/forecast'));
  assert.equal(live.source, 'open-meteo-forecast');
  assert.equal(live.temperature, 29.1);
});
