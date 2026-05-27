/* ===================================================================
   BackupService — JSON snapshot backups stored in data/backups/
   Supports listing, creating, deleting, and restoring backups.
   New backups use the same shape as POST /api/data (state-wrapped).
   Old backups (pre-SQL, flat format) are normalized on restore.
   =================================================================== */

const fs   = require('fs');
const path = require('path');

const BACKUP_DIR = path.join(__dirname, '../../data/backups');

class BackupService {
  /**
   * @param {object} opts
   * @param {import('./DataSyncService')} opts.dataSyncService
   * @param {import('../repositories/WaiterRepository')} opts.waiterRepo
   * @param {import('./EodService')} opts.eodService
   */
  constructor({ dataSyncService, waiterRepo, eodService }) {
    this._sync    = dataSyncService;
    this._waiters = waiterRepo;
    this._eod     = eodService;
  }

  /* ── Helpers ──────────────────────────────────────────────────── */

  /** Validate a backup filename — reject any path traversal attempts */
  _safeName(name) {
    if (!name || typeof name !== 'string') return null;
    const base = path.basename(name);
    if (base !== name) return null;                       // reject path components
    if (!/^[\w\-\.]+\.json$/i.test(base)) return null;   // only safe chars + .json
    return base;
  }

  _backupPath(name) {
    return path.join(BACKUP_DIR, name);
  }

  _ensureDir() {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  _isValidPassHash(passHash) {
    const value = String(passHash || '');
    if (!value) return false;
    if (/^scrypt\$[a-f0-9]+\$[a-f0-9]+$/i.test(value)) return true;
    if (/^[a-f0-9]{64}$/i.test(value)) return true;
    return false;
  }

  _validateWaiters(waiters) {
    for (const w of (waiters || [])) {
      if (!this._isValidPassHash(w.passHash)) {
        throw new Error('Invalid passHash for user: ' + String(w.username || 'unknown'));
      }
    }
  }

  async _restoreUsers(waitersData) {
    await this._waiters.replaceAll(waitersData);
  }

  /* ── List ─────────────────────────────────────────────────────── */

  list() {
    this._ensureDir();
    return fs.readdirSync(BACKUP_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        try {
          const stat = fs.statSync(this._backupPath(f));
          return { name: f, date: stat.mtime.toISOString(), size: stat.size };
        } catch (e) { return null; }
      })
      .filter(Boolean)
      .sort((a, b) => (a.date > b.date ? -1 : 1));
  }

  /* ── Create ───────────────────────────────────────────────────── */

  async create(label) {
    this._ensureDir();
    const snapshot = await this._sync.buildSnapshot({ role: 'admin', username: 'system' });
    const ts = new Date().toISOString()
      .replace(/:/g, '-')
      .replace(/\./g, '-');
    const suffix = label ? '--' + String(label).replace(/[^a-z0-9]/gi, '-') : '';
    const name = 'db-' + ts + suffix + '.json';
    fs.writeFileSync(this._backupPath(name), JSON.stringify(snapshot, null, 2), 'utf8');
    return name;
  }

  /* ── Delete ───────────────────────────────────────────────────── */

  delete(name) {
    const safe = this._safeName(name);
    if (!safe) throw new Error('Invalid backup name');
    const p = this._backupPath(safe);
    if (!fs.existsSync(p)) throw new Error('Backup not found');
    fs.unlinkSync(p);
    return true;
  }

  deleteMany(names) {
    const deleted = [], failed = [];
    for (const name of (names || [])) {
      try {
        this.delete(name);
        deleted.push({ name });
      } catch (e) {
        failed.push({ name, error: e.message });
      }
    }
    return { deleted, failed };
  }

  /* ── Restore ──────────────────────────────────────────────────── */

  async restore(name) {
    const safe = this._safeName(name);
    if (!safe) throw new Error('Invalid backup name');
    const p = this._backupPath(safe);
    if (!fs.existsSync(p)) throw new Error('Backup not found');

    // 1. Save safety snapshot of current state
    const safetyName = await this.create('before-restore');

    // 2. Load and normalize the backup file
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    const body = this._normalize(raw);

    // Validate users before destructive operations
    const waitersData = Array.isArray(body.waiters)
      ? body.waiters.filter(w => w && w.passHash)
      : [];
    this._validateWaiters(waitersData);

    // 3. Force-apply to DB (skip version conflict check)
    body.baseVersion = null;
    await this._sync.applyFullSnapshot(body);

    // 4. Restore waiters if the backup contains them
    if (waitersData.length) {
      await this._restoreUsers(waitersData);
    }

    // 5. Restore EOD reports if present
    const eodData = Array.isArray(body.eodReports) ? body.eodReports : [];
    if (eodData.length) {
      await this._eod.replaceAll(eodData);
    }

    return { ok: true, safetyBackup: safetyName };
  }

  /* ── Format normalization (old flat format → new state-wrapped) ── */

  _normalize(raw) {
    // New format already has a 'state' wrapper
    if (raw && raw.state) return raw;

    // Old flat format: { products, tables, orders, logs, archive, unpaid, ... }
    const c = raw.counters || {};
    return {
      state: {
        tables:   Array.isArray(raw.tables)   ? raw.tables   : [],
        orders:   Array.isArray(raw.orders)   ? raw.orders   : [],
        products: Array.isArray(raw.products) ? raw.products : [],
        slots:    [],
        ntid:  c.ntid  || 1,
        noid:  c.noid  || 1,
        npid:  c.npid  || 1,
        nbid:  c.nbid  || 1,
        nslid: c.nslid || 1,
        cur: null, mod: null, epid: null
      },
      archive:    raw.archive    || {},
      log:        raw.logs       || [],
      unpaid:     raw.unpaid     || [],
      waiters:    raw.waiters    || [],
      eodReports: raw.eodReports || [],
      inventory:  raw.inventory  || [],
      settings:   raw.settings   || {}
    };
  }
}

module.exports = BackupService;
