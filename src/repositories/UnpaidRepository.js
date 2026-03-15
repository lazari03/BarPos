/* ===================================================================
   UnpaidRepository — Data-access for unpaid bills
   =================================================================== */

class UnpaidRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('unpaid') || [];
  }

  getUnresolved() {
    return this.getAll().filter(u => !u.resolved);
  }

  getResolved() {
    return this.getAll().filter(u => u.resolved);
  }

  getById(id) {
    return this.getAll().find(u => u.id === id) || null;
  }

  add(entry) {
    const unpaid = this._db.getCollection('unpaid') || [];
    unpaid.unshift(entry);
    this._db.setCollection('unpaid', unpaid);
    return entry;
  }

  resolve(id, resolvedAt) {
    const unpaid = this._db.getCollection('unpaid') || [];
    const entry = unpaid.find(u => u.id === id);
    if (!entry) return null;
    entry.resolved = true;
    entry.resolvedAt = resolvedAt;
    this._db.setCollection('unpaid', unpaid);
    return entry;
  }

  clear() {
    this._db.setCollection('unpaid', []);
  }

  setAll(unpaid) {
    this._db.setCollection('unpaid', unpaid);
  }
}

module.exports = UnpaidRepository;
