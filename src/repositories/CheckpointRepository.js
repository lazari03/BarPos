/* ===================================================================
   CheckpointRepository — wraps SystemCheckpoint model access.
   Eliminates direct model usage in AutoSaveService.
   =================================================================== */

const SystemCheckpoint = require('../models/SystemCheckpoint');

class CheckpointRepository {
  /**
   * Atomically upsert the single checkpoint row (id=1).
   * @param {{ payload: object, savedAt: number, valid: boolean, schemaVersion: number }} data
   */
  async upsert(data) {
    await SystemCheckpoint.upsert({
      id:            1,
      payload:       data.payload,
      savedAt:       data.savedAt,
      valid:         !!data.valid,
      schemaVersion: data.schemaVersion || 1,
    });
  }

  /**
   * Load the checkpoint row.  Returns null if none exists or it is marked invalid.
   * @returns {Promise<object|null>}
   */
  async loadPayload() {
    const row = await SystemCheckpoint.findByPk(1);
    if (!row || !row.valid || !row.payload) return null;
    return row.payload;
  }

  /**
   * Return lightweight metadata (no payload).
   * @returns {Promise<object>}
   */
  async status() {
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

module.exports = CheckpointRepository;
