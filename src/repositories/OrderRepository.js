const Order = require('../models/Order');

class OrderRepository {
  constructor() {}

  async getAll(options = {}) {
    return await Order.findAll(options);
  }

  async getByTableId(tableId, options = {}) {
    return await Order.findAll({ where: { tid: tableId }, ...options });
  }

  async getById(id, options = {}) {
    return await Order.findByPk(id, options);
  }

  async findByTableAndProduct(tableId, productId, options = {}) {
    return await Order.findOne({ where: { tid: tableId, pid: productId }, ...options });
  }

  async create(order, options = {}) {
    return await Order.create(order, options);
  }

  async update(id, fields, options = {}) {
    const o = await Order.findByPk(id, options);
    if (!o) return null;
    await o.update(fields, options);
    return o;
  }

  async delete(id, options = {}) {
    const o = await Order.findByPk(id, options);
    if (!o) return false;
    await o.destroy(options);
    return true;
  }

  async deleteByTableId(tableId, options = {}) {
    return await Order.destroy({ where: { tid: tableId }, ...options });
  }

  async setAll(orders, options = {}) {
    await Order.destroy({ where: {}, ...options });
    await Order.bulkCreate(orders, options);
  }
}

module.exports = OrderRepository;
