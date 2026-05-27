const crypto = require('crypto');

function base64urlEncode(input) {
  return Buffer.from(input).toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64urlDecode(input) {
  const normalized = String(input || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

class SessionAuth {
  constructor(secret, options = {}) {
    this._secret = String(secret || 'barpos-session-secret');
    this._cookieName = options.cookieName || 'barpos_session';
    this._maxAgeSeconds = Number(options.maxAgeSeconds || (60 * 60 * 12));
  }

  _sign(payloadPart) {
    return crypto.createHmac('sha256', this._secret).update(payloadPart).digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }

  createSession(user) {
    const safeUser = {
      username: user && user.username ? String(user.username) : '',
      name: user && user.name ? String(user.name) : '',
      role: user && user.role ? String(user.role) : ''
    };
    const payload = {
      user: safeUser,
      exp: Date.now() + (this._maxAgeSeconds * 1000)
    };
    const payloadPart = base64urlEncode(JSON.stringify(payload));
    return payloadPart + '.' + this._sign(payloadPart);
  }

  verifySession(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const payloadPart = parts[0];
    const signature = parts[1];
    const expected = this._sign(payloadPart);
    const left = Buffer.from(signature);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    try {
      const payload = JSON.parse(base64urlDecode(payloadPart));
      if (!payload || !payload.user || !payload.exp || payload.exp < Date.now()) return null;
      return payload.user;
    } catch {
      return null;
    }
  }

  parseCookies(header) {
    const cookies = {};
    String(header || '').split(';').forEach((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) return;
      const key = part.slice(0, idx).trim();
      const value = part.slice(idx + 1).trim();
      if (!key) return;
      cookies[key] = decodeURIComponent(value);
    });
    return cookies;
  }

  readSessionFromRequest(req) {
    const cookies = this.parseCookies(req && req.headers ? req.headers.cookie : '');
    const token = cookies[this._cookieName];
    return this.verifySession(token);
  }

  buildSetCookie(user, options = {}) {
    const token = this.createSession(user);
    const secure = !!options.secure;
    return this._cookieName + '=' + encodeURIComponent(token) +
      '; Max-Age=' + this._maxAgeSeconds +
      '; Path=/; HttpOnly; SameSite=Strict; Priority=High' +
      (secure ? '; Secure' : '');
  }

  buildClearCookie(options = {}) {
    const secure = !!options.secure;
    return this._cookieName + '=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict; Priority=High' +
      (secure ? '; Secure' : '');
  }
}

module.exports = SessionAuth;
