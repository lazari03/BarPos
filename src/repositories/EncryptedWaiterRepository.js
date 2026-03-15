/* ===================================================================
   EncryptedWaiterRepository — AES-encrypted JSON file for waiters
   =================================================================== */

const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const ALGO = 'aes-256-cbc';
const KEY = crypto.createHash('sha256').update('barpos-waiters-key').digest();
const IV = Buffer.alloc(16, 0); // static IV for simplicity (improve for prod)
const FILE = path.join(__dirname, '../../data/waiters.json');

function encrypt(data) {
  const cipher = crypto.createCipheriv(ALGO, KEY, IV);
  let enc = cipher.update(JSON.stringify(data), 'utf8', 'base64');
  enc += cipher.final('base64');
  return enc;
}

function decrypt(enc) {
  const decipher = crypto.createDecipheriv(ALGO, KEY, IV);
  let dec = decipher.update(enc, 'base64', 'utf8');
  dec += decipher.final('utf8');
  return JSON.parse(dec);
}

class EncryptedWaiterRepository {
  constructor() {
    this._file = FILE;
  }

  _read() {
    if (!fs.existsSync(this._file)) return [];
    const raw = fs.readFileSync(this._file, 'utf8');
    if (!raw) return [];
    try { return decrypt(raw); } catch { return []; }
  }

  _write(waiters) {
    const enc = encrypt(waiters);
    fs.writeFileSync(this._file, enc, 'utf8');
  }

  getAll() {
    return this._read();
  }

  getByUsername(username) {
    return this.getAll().find(w => w.username === username) || null;
  }

  create(waiter) {
    const waiters = this.getAll();
    waiters.push(waiter);
    this._write(waiters);
    return waiter;
  }

  update(username, update) {
    const waiters = this.getAll();
    const idx = waiters.findIndex(w => w.username === username);
    if (idx === -1) return false;
    waiters[idx] = { ...waiters[idx], ...update };
    this._write(waiters);
    return true;
  }

  delete(username) {
    const waiters = this.getAll();
    const remaining = waiters.filter(w => w.username !== username);
    this._write(remaining);
    return waiters.length !== remaining.length;
  }

  setAll(waiters) {
    this._write(waiters);
  }
}

module.exports = EncryptedWaiterRepository;
