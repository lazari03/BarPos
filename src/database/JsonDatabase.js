/* ===================================================================
   JsonDatabase — Atomic JSON file persistence layer
   Single Responsibility: read/write JSON to disk safely
   =================================================================== */

const fs = require('fs');
const path = require('path');

const DEFAULT_DATA = {
  products: [],
  inventory: [],
  settings: { inventoryEnabled: false },
  tables: [],
  orders: [],
  archive: {},
  logs: [],
  eodReports: [],
  unpaid: [],
  waiters: [],
  counters: { nextTableId: 1, nextOrderId: 1, nextProductId: 30, nextBillId: 1 }
};

class JsonDatabase {
  /**
   * @param {string} filePath — absolute path to database.json
   */
  constructor(filePath) {
    this._filePath = filePath;
    this._data = null;
    this._version = Date.now();
    this._writing = false;
    this._pendingWrite = false;
    this._backupDir = path.join(path.dirname(filePath), 'backups');
    this._maxBackups = 48;
  }

  /* ── Lifecycle ────────────────────────────────────────────────── */

  /** Load database from disk (or create with defaults) */
  load() {
    const dir = path.dirname(this._filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this._filePath)) {
      this._data = JSON.parse(JSON.stringify(DEFAULT_DATA));
      this._writeSyncSafe();
    } else {
      try {
        const raw = fs.readFileSync(this._filePath, 'utf8');
        this._data = JSON.parse(raw);
        // Ensure all keys exist (forward-compatible migrations)
        for (const key of Object.keys(DEFAULT_DATA)) {
          if (this._data[key] === undefined) {
            this._data[key] = JSON.parse(JSON.stringify(DEFAULT_DATA[key]));
          }
        }
      } catch (err) {
        console.error('Database read error, resetting to defaults:', err.message);
        this._data = JSON.parse(JSON.stringify(DEFAULT_DATA));
        this._writeSyncSafe();
      }
    }
    this._version = Date.now();
    return this;
  }

  /* ── Reads ────────────────────────────────────────────────────── */

  /** Return a deep clone of a top-level collection */
  getCollection(name) {
    if (!this._data) throw new Error('Database not loaded');
    const col = this._data[name];
    if (col === undefined) return undefined;
    return JSON.parse(JSON.stringify(col));
  }

  /** Return the full data snapshot (deep clone) */
  getAll() {
    if (!this._data) throw new Error('Database not loaded');
    return JSON.parse(JSON.stringify(this._data));
  }

  /** Return current version number (for sync polling) */
  getVersion() {
    // Use file mtime if possible, else in-memory version
    try {
      const stat = fs.statSync(this._filePath);
      return stat.mtimeMs;
    } catch {
      return this._version;
    }
  }

  /* ── Writes ───────────────────────────────────────────────────── */

  /** Replace a top-level collection and persist */
  setCollection(name, data) {
    if (!this._data) throw new Error('Database not loaded');
    this._data[name] = data;
    this._persistAsync();
  }

  /** Bulk-replace multiple collections at once */
  setMultiple(updates) {
    if (!this._data) throw new Error('Database not loaded');
    for (const [key, value] of Object.entries(updates)) {
      this._data[key] = value;
    }
    this._persistAsync();
  }

  /** Replace entire data snapshot (used for full import/sync) */
  replaceAll(data) {
    this._data = data;
    this._persistAsync();
  }

  /* ── Counter helpers ──────────────────────────────────────────── */

  /** Get and increment a named counter atomically */
  nextId(counterName) {
    if (!this._data.counters) this._data.counters = {};
    const val = this._data.counters[counterName] || 1;
    this._data.counters[counterName] = val + 1;
    return val;
  }

  /* ── Internal persistence ─────────────────────────────────────── */

  /** Synchronous write — used only during init */
  _writeSyncSafe() {
    const tmp = this._filePath + '.tmp';
    const json = JSON.stringify(this._data, null, 2);
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, this._filePath);
    this._version = Date.now();
  }

  /** Async debounced persistence — atomic rename strategy */
  _persistAsync() {
    this._pendingWrite = true;
    if (this._writing) return; // will retry after current write
    this._writing = true;
    this._pendingWrite = false;

    const tmp = this._filePath + '.tmp';
    const json = JSON.stringify(this._data, null, 2);

    fs.writeFile(tmp, json, 'utf8', (err) => {
      if (err) {
        console.error('Database write error:', err.message);
        this._writing = false;
        if (this._pendingWrite) this._persistAsync();
        return;
      }
      fs.rename(tmp, this._filePath, (renameErr) => {
        if (renameErr) {
          console.error('Database rename error:', renameErr.message);
        }
        this._version = Date.now();
        this._writing = false;
        this._createBackup(json);
        if (this._pendingWrite) this._persistAsync();
      });
    });
  }

  /* ── Backup ───────────────────────────────────────────────────── */

  _createBackup(json) {
    try {
      if (!fs.existsSync(this._backupDir)) fs.mkdirSync(this._backupDir, { recursive: true });
      var now = new Date();
      var ts = now.toISOString().replace(/[:.]/g, '-');
      var name = 'db-' + ts + '.json';
      fs.writeFile(path.join(this._backupDir, name), json, 'utf8', () => {
        this._pruneBackups();
      });
    } catch (e) { console.warn('Backup write error:', e.message); }
  }

  _pruneBackups() {
    try {
      var files = fs.readdirSync(this._backupDir)
        .filter(f => f.startsWith('db-') && f.endsWith('.json'))
        .sort();
      while (files.length > this._maxBackups) {
        var old = files.shift();
        fs.unlink(path.join(this._backupDir, old), () => {});
      }
    } catch (e) { /* ignore */ }
  }

  listBackups() {
    try {
      if (!fs.existsSync(this._backupDir)) return [];
      return fs.readdirSync(this._backupDir)
        .filter(f => f.startsWith('db-') && f.endsWith('.json'))
        .sort()
        .reverse()
        .map(f => {
          var st = fs.statSync(path.join(this._backupDir, f));
          return { name: f, size: st.size, date: st.mtime.toISOString() };
        });
    } catch (e) { return []; }
  }

  restoreBackup(filename) {
    var fp = path.join(this._backupDir, filename);
    if (!fs.existsSync(fp)) return false;
    try {
      var raw = fs.readFileSync(fp, 'utf8');
      var data = JSON.parse(raw);
      this._data = data;
      this._writeSyncSafe();
      return true;
    } catch (e) {
      console.error('Restore error:', e.message);
      return false;
    }
  }
}

module.exports = JsonDatabase;
