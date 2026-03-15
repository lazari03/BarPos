/* ===================================================================
   TableRepository — Data-access for tables
   =================================================================== */

class TableRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('tables') || [];
  }

  getOpen() {
    return this.getAll().filter(t => t.open);
  }

  getById(id) {
    const tables = this._db.getCollection('tables') || [];
    return tables.find(t => t.id === id) || null;
  }

  create(table) {
    const tables = this._db.getCollection('tables') || [];
    table.id = this._db.nextId('nextTableId');
    tables.push(table);
    this._db.setCollection('tables', tables);
    return table;
  }

  update(id, fields) {
    const tables = this._db.getCollection('tables') || [];
    const idx = tables.findIndex(t => t.id === id);
    if (idx === -1) return null;
    Object.assign(tables[idx], fields);
    this._db.setCollection('tables', tables);
    return tables[idx];
  }

  delete(id) {
    const tables = this._db.getCollection('tables') || [];
    const remaining = tables.filter(t => t.id !== id);
    this._db.setCollection('tables', remaining);
    return tables.length !== remaining.length;
  }

  setAll(tables) {
    this._db.setCollection('tables', tables);
  }
}

module.exports = TableRepository;
