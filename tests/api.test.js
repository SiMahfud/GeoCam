const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

process.env.APP_PIN = '654321';
process.env.SESSION_SECRET = 'test_secret_key_for_geocam';
process.env.GOOGLE_BROWSER_KEY = 'test_browser_key_123';

const { createApp } = require('../server');
const { getDb, closeDatabase } = require('../src/db/database');

async function startTestServer() {
  const app = createApp({ dbPath: ':memory:' });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
  };
}

test('Fase 1: Database schema, PIN auth, settings, presets, and history endpoints', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    closeDatabase();
  });

  // Verify 5 SQLite tables exist
  const db = getDb();
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map((r) => r.name);
  for (const expected of ['presets', 'location_cache', 'render_history', 'app_settings', 'auth_sessions']) {
    assert.ok(tables.includes(expected), `Missing table ${expected}`);
  }

  // Unauthenticated calls to protected API endpoints must return 401
  for (const endpoint of ['/api/presets', '/api/settings', '/api/history', '/api/location/reverse?lat=0&lng=0', '/api/weather?lat=0&lng=0']) {
    const res = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(res.status, 401, `${endpoint} should return 401 when unauthenticated`);
  }

  // Wrong PIN fails with 401
  const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: '000000' }),
  });
  assert.equal(badLogin.status, 401);

  // Valid PIN succeeds and returns HttpOnly session cookie
  const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: '654321' }),
  });
  assert.equal(goodLogin.status, 200);
  const setCookie = goodLogin.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.includes('geocam_session='), 'Expected geocam_session cookie');
  assert.ok(setCookie.toLowerCase().includes('httponly'), 'Session cookie must be HttpOnly');
  const cookieHeader = setCookie.split(';')[0];

  const loginBody = await goodLogin.json();
  assert.equal(loginBody.ok, true);
  assert.equal(loginBody.browserKey, 'test_browser_key_123');

  // Settings GET & PUT
  const getSettingsRes = await fetch(`${baseUrl}/api/settings`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(getSettingsRes.status, 200);
  const { settings } = await getSettingsRes.json();
  assert.equal(settings.badge_text, 'GeoCam');

  const putSettingsRes = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ badge_text: 'GPS Map Camera', time_format: '24h' }),
  });
  assert.equal(putSettingsRes.status, 200);
  const updatedSettings = await putSettingsRes.json();
  assert.equal(updatedSettings.settings.badge_text, 'GPS Map Camera');
  assert.equal(updatedSettings.settings.time_format, '24h');

  // Presets POST, GET, DELETE
  const createPresetRes = await fetch(`${baseUrl}/api/presets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      name: 'Rumah',
      lat: -8.250082,
      lng: 112.487974,
      title_override: 'Sumbermanjing Kulon, Jawa Timur, Indonesia',
      default_note: 'Rumah',
      map_zoom: 17,
      map_type: 'hybrid',
    }),
  });
  assert.equal(createPresetRes.status, 201);
  const { preset } = await createPresetRes.json();
  assert.equal(preset.name, 'Rumah');

  const listPresetsRes = await fetch(`${baseUrl}/api/presets`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(listPresetsRes.status, 200);
  const { presets } = await listPresetsRes.json();
  assert.equal(presets.length, 1);

  const delPresetRes = await fetch(`${baseUrl}/api/presets/${preset.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader },
  });
  assert.equal(delPresetRes.status, 200);

  // History POST & GET
  const createHistRes = await fetch(`${baseUrl}/api/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      original_filename: 'IMG_001.jpg',
      lat: -8.250082,
      lng: 112.487974,
      captured_at: '2026-03-02T07:31',
      note: 'Rumah',
      overlay_config: { title: 'Test' },
    }),
  });
  assert.equal(createHistRes.status, 201);

  const listHistRes = await fetch(`${baseUrl}/api/history`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(listHistRes.status, 200);
  const { history } = await listHistRes.json();
  assert.equal(history.length, 1);
  assert.equal(history[0].overlay_config.title, 'Test');

  // Static files & local piexifjs vendor check
  const indexRes = await fetch(`${baseUrl}/`);
  assert.equal(indexRes.status, 200);
  const piexifRes = await fetch(`${baseUrl}/vendor/piexif.js`);
  assert.equal(piexifRes.status, 200);
});

test('Persistent PIN session survives server restart and supports logout revocation', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'geocam-auth-'));
  const dbPath = path.join(tmpDir, 'geotag.db');
  const prevSecret = process.env.SESSION_SECRET;
  delete process.env.SESSION_SECRET;

  let activeServer = null;
  t.after(() => {
    if (activeServer) activeServer.close();
    closeDatabase();
    if (prevSecret !== undefined) process.env.SESSION_SECRET = prevSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // Boot #1: login and receive persistent 365-day cookie
  const app1 = createApp({ dbPath });
  activeServer = http.createServer(app1);
  await new Promise((resolve) => activeServer.listen(0, '127.0.0.1', resolve));
  const url1 = `http://127.0.0.1:${activeServer.address().port}`;

  const loginRes = await fetch(`${url1}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: '654321' }),
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('set-cookie');
  assert.ok(setCookie.includes('Max-Age=31536000'), `Expected 365-day Max-Age in: ${setCookie}`);
  const cookieHeader = setCookie.split(';')[0];

  // Simulate full server restart (close server & DB, reopen on same SQLite file)
  await new Promise((resolve) => activeServer.close(resolve));
  closeDatabase();

  const app2 = createApp({ dbPath });
  activeServer = http.createServer(app2);
  await new Promise((resolve) => activeServer.listen(0, '127.0.0.1', resolve));
  const url2 = `http://127.0.0.1:${activeServer.address().port}`;

  // Cookie remains authenticated after restart & internal_session_secret is hidden from /api/settings
  const statusRes = await fetch(`${url2}/api/auth/status`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(statusRes.status, 200);
  const statusBody = await statusRes.json();
  assert.equal(statusBody.authenticated, true);

  const settingsRes = await fetch(`${url2}/api/settings`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(settingsRes.status, 200);
  const { settings } = await settingsRes.json();
  assert.equal(settings.internal_session_secret, undefined);

  // Logout revokes session in SQLite so the same cookie is rejected afterward
  const logoutRes = await fetch(`${url2}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookieHeader },
  });
  assert.equal(logoutRes.status, 200);

  const afterLogoutStatus = await fetch(`${url2}/api/auth/status`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal((await afterLogoutStatus.json()).authenticated, false);
});
