/* ===================================================================
   SyncService — Handles data sync/versioning for multi-client poll
   =================================================================== */

class SyncService {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getVersion() {
    return this._db.getVersion();
  }

  /** Return full data snapshot for client sync */
  getFullSnapshot() {
    return this._db.getAll();
  }

  /** Accept full client snapshot (legacy compatibility) */
  setFullSnapshot(data) {
    this._db.replaceAll(data);
  }
}

module.exports = SyncService;
