const crypto = require('crypto');

function sha256(password) {
  return crypto.createHash('sha256')
    .update(String(password || ''), 'utf8')
    .digest('hex');
}

function isLegacyHash(value) {
  return /^[a-f0-9]{64}$/i.test(String(value || ''));
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(
    String(password || ''),
    salt,
    64
  ).toString('hex');
  return ['scrypt', salt, hash].join('$');
}

function verifyScrypt(password, encoded) {
  const parts = String(encoded || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1];
  const expected = Buffer.from(parts[2], 'hex');
  const actual = crypto.scryptSync(
    String(password || ''),
    salt,
    expected.length
  );
  return actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected);
}

function verifyPassword(password, encoded) {
  if (!encoded) return false;
  if (String(encoded).indexOf('scrypt$') === 0) {
    return verifyScrypt(password, encoded);
  }
  if (isLegacyHash(encoded)) {
    return sha256(password) === String(encoded);
  }
  return false;
}

function needsRehash(encoded) {
  return String(encoded || '').indexOf('scrypt$') !== 0;
}

module.exports = {
  hashPassword: hashPassword,
  verifyPassword: verifyPassword,
  needsRehash: needsRehash,
  sha256: sha256,
  isLegacyHash: isLegacyHash
};
