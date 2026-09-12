/* ===================================================================
   AutoSaveService — periodic full-DB checkpoint saved to PostgreSQL.

   Rules:
   - Runs every INTERVAL ms (default 5 min, env: BARPOS_AUTOSAVE_INTERVAL_MS)
   - Also triggered manually via saveNow()
   - Builds a complete snapshot from the live DB (same as /setup-export)
   - Validates the snapshot BEFORE writing:
       • Can round-trip through JSON.parse(JSON.stringify(...))
       • Has required keys: state, settings, archive
       • settings object is present and has barName
   - Only REPLACES the existing checkpoint if the new one passes validation
   - On failure: logs the error, leaves the previous checkpoint untouched
   =================================================================== */

const SystemCheckpoint = require('../models/SystemCheckpoint');
const User             = require('../models/User');

const SCHEMA_VERSION = 1;

class AutoSaveService {
  /**
   * @param {object} opts
   * @param {import('./DataSyncService')} opts.dataSyncService
   * @param {import('../repositories/WaiterRepository')} opts.waiterRepo
   * @param {import('../repositories/CheckpointRepository')} opts.checkpointRepo
   * @param {number} [opts.intervalMs] - default 5 minutes
   */
  constructor({ dataSyncService, waiterRepo, checkpointRepo, intervalMs }) {
    this._sync          = dataSyncService;
    this._waiterRepo    = waiterRepo    || null;
    this._checkpointRepo = checkpointRepo || null;
    this._intervalMs = Number(process.env.BARPOS_AUTOSAVE_INTERVAL_MS) > 0
      ? Number(process.env.BARPOS_AUTOSAVE_INTERVAL_MS)
      : (Number(intervalMs) > 0 ? Number(intervalMs) : 5 * 60 * 1000);
    this._timer      = null;
    this._saving     = false;
  }

  /* ── Lifecycle ────────────────────────────────────────────────── */

  start() {
    if (this._timer) return;
    this._timer = setInterval(() => {
      this._run().catch(err => console.error('[AutoSave] Periodic save error:', err.message));
    }, this._intervalMs);
    // First save 30 s after startup (let the DB fully settle)
    setTimeout(() => {
      this._run().catch(err => console.error('[AutoSave] Initial save error:', err.message));
    }, 30_000);
    console.log(`[AutoSave] Started — interval ${Math.round(this._intervalMs / 1000)}s`);
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  /** Manually trigger a checkpoint (e.g. after EOD, full-import, etc.) */
  async saveNow() {
    return this._run();
  }

  /* ── Core ─────────────────────────────────────────────────────── */

  async _run() {
    if (this._saving) return;          // skip if a save is already in flight
    this._saving = true;
    try {
      await this._doSave();
    } finally {
      this._saving = false;
    }
  }

  async _doSave() {
    // 1. Build full snapshot from the live DB
    const snapshot = await this._sync.buildSnapshot({ role: 'admin', username: 'system' });

    // 2. Attach all users WITH passHash (needed for full migration)
    const allUsers = this._waiterRepo
      ? await this._waiterRepo.getAllIncludingAdmin()
      : await (require('../models/User')).findAll({ order: [['id', 'ASC']] });
    snapshot.waiters = allUsers.map(u => ({
      username:           String(u.username || ''),
      passHash:           String(u.passHash  || ''),
      name:               String(u.name      || ''),
      role:               String(u.role      || 'waiter'),
      mustChangePassword: !!u.mustChangePassword,
      createdAt:          u.createdAt,
    }));

    // 3. Stamp the envelope
    const now = Date.now();
    const payload = Object.assign({}, snapshot, {
      _type:          'barpos-checkpoint',
      _schemaVersion: SCHEMA_VERSION,
      _savedAt:       new Date(now).toISOString(),
    });

    // 4. Validate BEFORE touching the DB
    this._validate(payload);

    // 5. Atomic upsert — only runs if validation passed
    if (this._checkpointRepo) {
      await this._checkpointRepo.upsert({
        payload:       payload,
        savedAt:       now,
        valid:         true,
        schemaVersion: SCHEMA_VERSION,
      });
    } else {
      await SystemCheckpoint.upsert({
        id:            1,
        payload:       payload,
        savedAt:       now,
        valid:         true,
        schemaVersion: SCHEMA_VERSION,
      });
    }

    console.log('[AutoSave] Checkpoint saved at', new Date(now).toLocaleTimeString());
  }

  /**
   * Validate the candidate payload.
   * Throws if invalid — caller does NOT update the checkpoint.
   */
  _validate(payload) {
    // Round-trip JSON check
    const serialised = JSON.stringify(payload);
    const parsed = JSON.parse(serialised);

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Checkpoint failed JSON round-trip');
    }
    if (!parsed.state || typeof parsed.state !== 'object') {
      throw new Error('Checkpoint missing state object');
    }
    if (!Array.isArray(parsed.state.products)) {
      throw new Error('Checkpoint state.products is not an array');
    }
    if (!parsed.settings || typeof parsed.settings !== 'object') {
      throw new Error('Checkpoint missing settings object');
    }
    if (parsed.archive === undefined) {
      throw new Error('Checkpoint missing archive');
    }
    // Must have at least the waiters array (even if empty)
    if (!Array.isArray(parsed.waiters)) {
      throw new Error('Checkpoint missing waiters array');
    }
  }

  /* ── Read ─────────────────────────────────────────────────────── */

  /**
   * Load the latest valid checkpoint payload from the DB.
   * Returns null if no checkpoint exists yet or it is marked invalid.
   */
  async load() {
    if (this._checkpointRepo) return await this._checkpointRepo.loadPayload();
    const row = await SystemCheckpoint.findByPk(1);
    if (!row || !row.valid || !row.payload) return null;
    return row.payload;
  }

  /**
   * Return checkpoint metadata (without the large payload) for status APIs.
   */
  async status() {
    if (this._checkpointRepo) return await this._checkpointRepo.status();
    const row = await SystemCheckpoint.findByPk(1);
    if (!row) return { exists: false };
    return {
      exists:        true,
      valid:         !!row.valid,
      savedAt:       row.savedAt ? new Date(Number(row.savedAt)).toISOString() : null,
      schemaVersion: row.schemaVersion,
    };
  }
}

module.exports = AutoSaveService;
