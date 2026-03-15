/* ===================================================================
   OrderRepository — Data-access for orders
   =================================================================== */

class OrderRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('orders') || [];
  }

  getByTableId(tableId) {
    return this.getAll().filter(o => o.tid === tableId);
  }

  getById(id) {
    const orders = this._db.getCollection('orders') || [];
    return orders.find(o => o.id === id) || null;
  }

  findByTableAndProduct(tableId, productId) {
    return this.getAll().find(o => o.tid === tableId && o.pid === productId) || null;
  }

  create(order) {
    const orders = this._db.getCollection('orders') || [];
    order.id = this._db.nextId('nextOrderId');
    orders.push(order);
    this._db.setCollection('orders', orders);
    return order;
  }

  update(id, fields) {
    const orders = this._db.getCollection('orders') || [];
    const idx = orders.findIndex(o => o.id === id);
    if (idx === -1) return null;
    Object.assign(orders[idx], fields);
    this._db.setCollection('orders', orders);
    return orders[idx];
  }

  delete(id) {
    const orders = this._db.getCollection('orders') || [];
    const remaining = orders.filter(o => o.id !== id);
    this._db.setCollection('orders', remaining);
    return orders.length !== remaining.length;
  }

  deleteByTableId(tableId) {
    const orders = this._db.getCollection('orders') || [];
    const remaining = orders.filter(o => o.tid !== tableId);
    const removed = orders.length - remaining.length;
    this._db.setCollection('orders', remaining);
    return removed;
  }

  setAll(orders) {
    this._db.setCollection('orders', orders);
  }
}

module.exports = OrderRepository;
