const Product = require('../models/Product');

class ProductRepository {
  constructor() {}

  async getAll() {
    return await Product.findAll({ order: [['id', 'ASC']] });
  }

  async getById(id) {
    return await Product.findByPk(id);
  }

  async create(product) {
    return await Product.create(product);
  }

  async update(id, fields) {
    const p = await Product.findByPk(id);
    if (!p) return null;
    await p.update(fields);
    return p;
  }

  async upsert(product) {
    if (product.id) {
      const existing = await Product.findByPk(product.id);
      if (existing) {
        await existing.update(product);
        return { action: 'updated', product: existing };
      }
    }
    const created = await Product.create(product);
    return { action: 'inserted', product: created };
  }

  async delete(id) {
    const p = await Product.findByPk(id);
    if (!p) return false;
    await p.destroy();
    return true;
  }

  async deleteBulk(ids) {
    const { Op } = require('sequelize');
    return await Product.destroy({ where: { id: { [Op.in]: ids } } });
  }

  async setAll(products) {
    await Product.destroy({ where: {} });
    await Product.bulkCreate(products);
  }
}

module.exports = ProductRepository;
