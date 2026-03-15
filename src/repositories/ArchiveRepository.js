/* ===================================================================
   ArchiveRepository — Data-access for archive (closed tables)
   Archive stored by day: { "2026-03-14": [ ... ] }
   =================================================================== */

class ArchiveRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('archive') || {};
  }

  getByDay(day) {
    const archive = this.getAll();
    return archive[day] || [];
  }

  getDays() {
    return Object.keys(this.getAll()).sort().reverse();
  }

  add(day, entry) {
    const archive = this._db.getCollection('archive') || {};
    if (!archive[day]) archive[day] = [];
    archive[day].push(entry);
    this._db.setCollection('archive', archive);
    return entry;
  }

  setAll(archive) {
    this._db.setCollection('archive', archive);
  }
}

module.exports = ArchiveRepository;
