const crypto = require('crypto');

const COOKIE_NAME = 'geocam_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

function getSessionSecret() {
  return process.env.SESSION_SECRET || `${process.env.APP_PIN || '123456'}_geocam_default_secret`;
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
  const issuedAt = Date.now().toString(36);
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${issuedAt}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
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
  if (Date.now() - issuedMs > SESSION_TTL_MS) return false;

  return true;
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
  const isProd = process.env.NODE_ENV === 'production';

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && req.secure,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });

  return res.json({
    ok: true,
    browserKey: process.env.GOOGLE_BROWSER_KEY || '',
  });
}

function handleLogout(req, res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  return res.json({ ok: true });
}

function handleSessionStatus(req, res) {
  const authenticated = isAuthenticated(req);
  return res.json({
    authenticated,
    browserKey: authenticated ? process.env.GOOGLE_BROWSER_KEY || '' : '',
  });
}

module.exports = {
  COOKIE_NAME,
  requireAuth,
  isAuthenticated,
  handleLogin,
  handleLogout,
  handleSessionStatus,
  createSessionToken,
  verifySessionToken,
};
