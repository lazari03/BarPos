/* ===================================================================
   WaiterRepository — Data-access for waiter accounts
   =================================================================== */

class WaiterRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('waiters') || [];
  }

  getByUsername(username) {
    return this.getAll().find(w => w.username === username) || null;
  }

  create(waiter) {
    const waiters = this._db.getCollection('waiters') || [];
    waiters.push(waiter);
    this._db.setCollection('waiters', waiters);
    return waiter;
  }

  delete(username) {
    const waiters = this._db.getCollection('waiters') || [];
    const remaining = waiters.filter(w => w.username !== username);
    this._db.setCollection('waiters', remaining);
    return waiters.length !== remaining.length;
  }

  setAll(waiters) {
    this._db.setCollection('waiters', waiters);
  }
}

module.exports = WaiterRepository;
