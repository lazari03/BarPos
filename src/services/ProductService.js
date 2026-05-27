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

  async getAll() {
    return await this._products.getAll();
  }

  async getById(id) {
    return await this._products.getById(id);
  }

  _resolveTrackInventory(data, currentValue) {
    if (data.trackInventory === undefined) return currentValue !== false;
    return data.trackInventory !== false;
  }

  async create(data) {
    const product = await this._products.create({
      name: data.name,
      cat: data.cat || 'Tjetër',
      price: parseFloat(data.price) || 0,
      trackInventory: this._resolveTrackInventory(data, true)
    });
    await this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_CREATE',
      user: data.user || 'system',
      data: { id: product.id, name: product.name }
    });
    return product;
  }

  async update(id, data) {
    const current = await this._products.getById(id);
    if (!current) return null;
    const fields = {};
    if (data.name !== undefined) fields.name = data.name;
    if (data.cat !== undefined) fields.cat = data.cat;
    if (data.price !== undefined) fields.price = parseFloat(data.price);
    if (data.trackInventory !== undefined || data.cat !== undefined) {
      fields.trackInventory = this._resolveTrackInventory(data, current.trackInventory);
    }
    const product = await this._products.update(id, fields);
    if (product) {
      await this._logs.add({
        time: new Date().toISOString(),
        action: 'PRODUCT_UPDATE',
        user: data.user || 'system',
        data: { id, name: product.name }
      });
    }
    return product;
  }

  async delete(id, user) {
    const product = await this._products.getById(id);
    const ok = await this._products.delete(id);
    if (ok && product) {
      await this._logs.add({
        time: new Date().toISOString(),
        action: 'PRODUCT_DELETE',
        user: user || 'system',
        data: { id, name: product.name }
      });
    }
    return ok;
  }

  /** UPSERT: if product with same id exists → update, else insert */
  async importProducts(products, user) {
    let inserted = 0, updated = 0, skipped = 0;
    for (const p of products) {
      if (!p.name || !p.price || p.price <= 0) { skipped++; continue; }
      const result = await this._products.upsert({
        id: p.id || undefined,
        name: p.name,
        cat: p.cat || 'Tjetër',
        price: parseFloat(p.price),
        trackInventory: this._resolveTrackInventory(p, true)
      });
      if (result.action === 'inserted') inserted++;
      else updated++;
    }
    await this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_IMPORT',
      user: user || 'system',
      data: { inserted, updated, skipped }
    });
    return { inserted, updated, skipped };
  }

  /** Bulk delete by id array */
  async deleteBulk(ids, user) {
    const removed = await this._products.deleteBulk(ids);
    await this._logs.add({
      time: new Date().toISOString(),
      action: 'PRODUCT_BULK_DELETE',
      user: user || 'system',
      data: { ids, removed }
    });
    return { removed };
  }
}

module.exports = ProductService;
