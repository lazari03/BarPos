/* ===================================================================
   SettingsRepository — single-row settings table (id = 1)
   Centralises all Settings model access.  Eliminates direct model
   usage scattered across AuthService, DataSyncService,
   FiscalizationService, and TableService.
   =================================================================== */

const Settings  = require('../models/Settings');
const crypto    = require('crypto');
const { hashPassword } = require('../utils/PasswordCrypto');

const DEFAULT_BAR_NAME = 'R';

class SettingsRepository {
  /* ── Bootstrap / ensure ─────────────────────────────────────── */

  /**
   * Return the single settings row (id=1).
   * Does NOT auto-create — call ensureRow() on startup.
   * @returns {Promise<Settings|null>}
   */
  async get() {
    return await Settings.findOne({ where: { id: 1 } });
  }

  /**
   * Ensure the settings row exists.  Creates it with a secure random
   * admin password hash if missing.  Safe to call multiple times.
   * @returns {Promise<Settings>}
   */
  async ensureRow() {
    let row = await Settings.findOne({ where: { id: 1 } });
    if (!row) {
      const envPass = String(process.env.BARPOS_INITIAL_ADMIN_PASSWORD || '').trim();
      const bootstrapPass = envPass.length >= 8
        ? envPass
        : crypto.randomBytes(12).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
      row = await Settings.create({
        id: 1,
        adminPassHash: hashPassword(bootstrapPass),
        version: Date.now(),
      });
      console.warn('[SECURITY] Settings row bootstrapped. Rotate admin password immediately.');
    }
    return row;
  }

  /* ── Read helpers ───────────────────────────────────────────── */

  async getAdminPassHash() {
    const row = await this.get();
    return row ? row.adminPassHash : null;
  }

  async getVersion() {
    const row = await this.get();
    return row ? (Number(row.version) || 1) : 1;
  }

  async isInventoryEnabled() {
    const row = await this.get();
    return row ? !!row.inventoryEnabled : false;
  }

  async getFiscalConfig() {
    const row = await this.get();
    return {
      url:  row ? (row.fiscalUrl  || null) : null,
      auth: row ? (row.fiscalAuth || null) : null,
    };
  }

  /**
   * Returns the canonical settings object consumed by the frontend snapshot.
   */
  async getSnapshot() {
    const row = await this.get();
    if (!row) {
      return {
        barName: DEFAULT_BAR_NAME,
        inventoryEnabled: false,
        mapLocked: false,
        restoreContext: null,
        waiterStoreMigrated: true,
        version: 1,
      };
    }
    return {
      barName:             row.barName          || DEFAULT_BAR_NAME,
      inventoryEnabled:    !!row.inventoryEnabled,
      mapLocked:           !!row.mapLocked,
      restoreContext:      row.restoreContext    || null,
      waiterStoreMigrated: true,
      version:             Number(row.version)  || 1,
    };
  }

  /* ── Write helpers ──────────────────────────────────────────── */

  async setAdminPassHash(hash) {
    await this.ensureRow();
    await Settings.update({ adminPassHash: hash }, { where: { id: 1 } });
  }

  async bumpVersion() {
    await this.ensureRow();
    const v = Date.now();
    await Settings.update({ version: v }, { where: { id: 1 } });
    return v;
  }

  /**
   * Apply a partial settings patch.  Only recognised keys are written.
   * Bumps version automatically.
   */
  async patch(fields) {
    await this.ensureRow();
    const allowed = {};
    if (fields.barName          !== undefined) allowed.barName          = String(fields.barName || '').trim() || DEFAULT_BAR_NAME;
    if (fields.inventoryEnabled !== undefined) allowed.inventoryEnabled = !!fields.inventoryEnabled;
    if (fields.mapLocked        !== undefined) allowed.mapLocked        = !!fields.mapLocked;
    if (fields.restoreContext   !== undefined) allowed.restoreContext   = fields.restoreContext;
    if (fields.fiscalUrl        !== undefined) allowed.fiscalUrl        = fields.fiscalUrl || null;
    if (fields.fiscalAuth       !== undefined) allowed.fiscalAuth       = fields.fiscalAuth || null;
    if (fields.adminPassHash    !== undefined) allowed.adminPassHash    = fields.adminPassHash;
    allowed.version = Date.now();
    await Settings.update(allowed, { where: { id: 1 } });
    return allowed.version;
  }
}

module.exports = SettingsRepository;
