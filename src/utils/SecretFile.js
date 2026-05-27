const fs = require('fs');
const crypto = require('crypto');
const { writeTextAtomicSync } = require('./AtomicFileStore');

function loadOrCreateSecret(filePath, size) {
  const bytes = Number(size || 48);
  try {
    const current = fs.readFileSync(filePath, 'utf8').trim();
    if (current) return current;
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }

  const secret = crypto.randomBytes(bytes).toString('hex');
  writeTextAtomicSync(filePath, secret + '\n');
  try {
    fs.chmodSync(filePath, 0o600);
  } catch (err) {}
  return secret;
}

module.exports = {
  loadOrCreateSecret: loadOrCreateSecret
};
