/* ===================================================================
   ProductService — Business logic for products
   Depends on: ProductRepository, LogRepository
   =================================================================== */

class ProductService {
  /**
   * @param {import('../repositories/ProductRepository')} productRepo
   * @param {import('../repositories/LogRepository')} logRepo
   */
  constructor(productRepo, logRepo) {
    this._products = productRepo;
    this._logs = logRepo;
  }

  getAll() {
    return this._products.getAll();
  }

  getById(id) {
    return this._products.getById(id);
  }

  create(data) {
    const product = this._products.create({
      name: data.name,
      cat: data.cat || 'Tjetër',
      price: parseFloat(data.price) || 0
    });
    this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_CREATE',
      user: data.user || 'system',
      data: { id: product.id, name: product.name }
    });
    return product;
  }

  update(id, data) {
    const fields = {};
    if (data.name !== undefined) fields.name = data.name;
    if (data.cat !== undefined) fields.cat = data.cat;
    if (data.price !== undefined) fields.price = parseFloat(data.price);
    const product = this._products.update(id, fields);
    if (product) {
      this._logs.add({
        time: new Date().toISOString(),
        action: 'PRODUCT_UPDATE',
        user: data.user || 'system',
        data: { id, name: product.name }
      });
    }
    return product;
  }

  delete(id, user) {
    const product = this._products.getById(id);
    const ok = this._products.delete(id);
    if (ok && product) {
      this._logs.add({
        time: new Date().toISOString(),
        action: 'PRODUCT_DELETE',
        user: user || 'system',
        data: { id, name: product.name }
      });
    }
    return ok;
  }

  /** UPSERT: if product with same id exists → update, else insert */
  importProducts(products, user) {
    let inserted = 0, updated = 0, skipped = 0;
    for (const p of products) {
      if (!p.name || !p.price || p.price <= 0) { skipped++; continue; }
      const result = this._products.upsert({
        id: p.id || undefined,
        name: p.name,
        cat: p.cat || 'Tjetër',
        price: parseFloat(p.price)
      });
      if (result.action === 'inserted') inserted++;
      else updated++;
    }
    this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_IMPORT',
      user: user || 'system',
      data: { inserted, updated, skipped }
    });
    return { inserted, updated, skipped };
  }

  /** Bulk delete by id array */
  deleteBulk(ids, user) {
    const removed = this._products.deleteBulk(ids);
    this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_BULK_DELETE',
      user: user || 'system',
      data: { ids, removed }
    });
    return { removed };
  }
}

module.exports = ProductService;
