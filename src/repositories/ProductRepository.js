/* ===================================================================
   ProductRepository — Data-access for products
   Single Responsibility: CRUD operations on products collection
   =================================================================== */

class ProductRepository {
  /** @param {import('../database/JsonDatabase')} db */
  constructor(db) {
    this._db = db;
  }

  getAll() {
    return this._db.getCollection('products') || [];
  }

  getById(id) {
    const products = this._db.getCollection('products') || [];
    return products.find(p => p.id === id) || null;
  }

  create(product) {
    const products = this._db.getCollection('products') || [];
    product.id = this._db.nextId('nextProductId');
    products.push(product);
    this._db.setCollection('products', products);
    return product;
  }

  update(id, fields) {
    const products = this._db.getCollection('products') || [];
    const idx = products.findIndex(p => p.id === id);
    if (idx === -1) return null;
    Object.assign(products[idx], fields);
    this._db.setCollection('products', products);
    return products[idx];
  }

  /** Upsert: update if exists (by id), insert if not */
  upsert(product) {
    const products = this._db.getCollection('products') || [];
    const idx = products.findIndex(p => p.id === product.id);
    if (idx !== -1) {
      Object.assign(products[idx], product);
      this._db.setCollection('products', products);
      return { action: 'updated', product: products[idx] };
    }
    product.id = product.id || this._db.nextId('nextProductId');
    products.push(product);
    this._db.setCollection('products', products);
    return { action: 'inserted', product };
  }

  delete(id) {
    const products = this._db.getCollection('products') || [];
    const idx = products.findIndex(p => p.id === id);
    if (idx === -1) return false;
    products.splice(idx, 1);
    this._db.setCollection('products', products);
    return true;
  }

  deleteBulk(ids) {
    const products = this._db.getCollection('products') || [];
    const idSet = new Set(ids);
    const remaining = products.filter(p => !idSet.has(p.id));
    const removed = products.length - remaining.length;
    this._db.setCollection('products', remaining);
    return removed;
  }

  setAll(products) {
    this._db.setCollection('products', products);
  }
}

module.exports = ProductRepository;
