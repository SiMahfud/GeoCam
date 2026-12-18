const crypto = require('crypto');
const { getDb } = require('../db/database');

const COOKIE_NAME = 'geocam_session';
const DAY_MS = 24 * 60 * 60 * 1000;

function getSessionTtlMs() {
  const days = Number.parseInt(process.env.SESSION_TTL_DAYS, 10);
  const effectiveDays = Number.isFinite(days) && days > 0 ? days : 365;
  return effectiveDays * DAY_MS;
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }

  try {
    const db = getDb();
    const row = db
      .prepare("SELECT value FROM app_settings WHERE key = 'internal_session_secret'")
      .get();
    if (row && row.value) {
      return row.value;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    db.prepare(
      "INSERT OR IGNORE INTO app_settings (key, value) VALUES ('internal_session_secret', ?)"
    ).run(generated);
    const saved = db
      .prepare("SELECT value FROM app_settings WHERE key = 'internal_session_secret'")
      .get();
    if (saved && saved.value) {
      return saved.value;
    }
  } catch {
    // Fallback if DB is unavailable
  }

  return `${process.env.APP_PIN || '123456'}_geocam_default_secret`;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function getCookieOptions(req, maxAge) {
  const isProd = process.env.NODE_ENV === 'production';
  const opts = {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && isSecureRequest(req),
    path: '/',
  };
  if (typeof maxAge === 'number') {
    opts.maxAge = maxAge;
  }
  return opts;
}

/**
 * Timing-safe string comparison to avoid side-channel leaks on PIN/HMAC verification.
 */
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createSessionToken() {
  const now = Date.now();
  const ttlMs = getSessionTtlMs();
  const issuedAt = now.toString(36);
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${issuedAt}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  const token = `${payload}.${sig}`;

  try {
    const db = getDb();
    db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(now);
    db.prepare(
      'INSERT OR REPLACE INTO auth_sessions (token_hash, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?)'
    ).run(hashToken(token), now, now + ttlMs, now);
  } catch {
    // Ignore if DB is not initialized
  }

  return token;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [issuedAt, nonce, sig] = parts;
  const payload = `${issuedAt}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');

  if (!safeEqual(sig, expectedSig)) return false;

  const issuedMs = parseInt(issuedAt, 36);
  if (Number.isNaN(issuedMs)) return false;

  const now = Date.now();
  const ttlMs = getSessionTtlMs();

  try {
    const db = getDb();
    const row = db
      .prepare('SELECT expires_at, last_seen_at FROM auth_sessions WHERE token_hash = ?')
      .get(hashToken(token));
    if (!row || row.expires_at <= now) {
      return false;
    }

    // Sliding expiration: extend DB session if > 1 day has passed since last check
    if (now - row.last_seen_at >= DAY_MS) {
      db.prepare(
        'UPDATE auth_sessions SET expires_at = ?, last_seen_at = ? WHERE token_hash = ?'
      ).run(now + ttlMs, now, hashToken(token));
    }
    return true;
  } catch {
    return now - issuedMs <= ttlMs;
  }
}

/**
 * Middleware protecting all /api/* routes except /api/auth/*.
 */
function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!verifySessionToken(token)) {
    return res.status(401).json({ error: 'Unauthorized: silakan login dengan PIN.' });
  }
  return next();
}

function isAuthenticated(req) {
  const token = req.cookies?.[COOKIE_NAME];
  return verifySessionToken(token);
}

function handleLogin(req, res) {
  const configuredPin = process.env.APP_PIN || '123456';
  const submittedPin = req.body?.pin;

  if (!submittedPin || !safeEqual(String(submittedPin).trim(), String(configuredPin).trim())) {
    return res.status(401).json({ error: 'PIN salah.' });
  }

  const token = createSessionToken();
  res.cookie(COOKIE_NAME, token, getCookieOptions(req, getSessionTtlMs()));

  return res.json({
    ok: true,
    browserKey: process.env.GOOGLE_BROWSER_KEY || '',
  });
}

function handleLogout(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const db = getDb();
      db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
    } catch {
      // ignore
    }
  }
  res.clearCookie(COOKIE_NAME, getCookieOptions(req));
  return res.json({ ok: true });
}

function handleSessionStatus(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  const authenticated = verifySessionToken(token);

  if (authenticated && token) {
    // Refresh persistent cookie expiry on session check (sliding persistence)
    res.cookie(COOKIE_NAME, token, getCookieOptions(req, getSessionTtlMs()));
  }

  return res.json({
    authenticated,
    browserKey: authenticated ? process.env.GOOGLE_BROWSER_KEY || '' : '',
  });
}

module.exports = {
  COOKIE_NAME,
  getSessionTtlMs,
  requireAuth,
  isAuthenticated,
  handleLogin,
  handleLogout,
  handleSessionStatus,
  createSessionToken,
  verifySessionToken,
};
