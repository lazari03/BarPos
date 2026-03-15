/* ===================================================================
   LogRepository — Data-access for audit logs
   =================================================================== */

class LogRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('logs') || [];
  }

  add(entry) {
    const logs = this._db.getCollection('logs') || [];
    logs.unshift(entry);
    this._db.setCollection('logs', logs);
    return entry;
  }

  getByDay(day) {
    return this.getAll().filter(l => l.time && l.time.startsWith(day));
  }

  clear() {
    this._db.setCollection('logs', []);
  }

  setAll(logs) {
    this._db.setCollection('logs', logs);
  }
}

module.exports = LogRepository;
