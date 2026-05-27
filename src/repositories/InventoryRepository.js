const Inventory = require('../models/Inventory');

class InventoryRepository {
  constructor() {}

  async getAll() {
    return await Inventory.findAll({ order: [['product_id', 'ASC']] });
  }

  async getByProductId(productId) {
    return await Inventory.findOne({ where: { product_id: productId } });
  }

  async create(inventory) {
    return await Inventory.create(inventory);
  }

  async update(id, fields) {
    const inv = await Inventory.findByPk(id);
    if (!inv) return null;
    await inv.update(fields);
    return inv;
  }

  async updateByProductId(productId, fields) {
    const inv = await Inventory.findOne({ where: { product_id: productId } });
    if (!inv) return null;
    await inv.update(fields);
    return inv;
  }

  async delete(id) {
    const inv = await Inventory.findByPk(id);
    if (!inv) return false;
    await inv.destroy();
    return true;
  }

  async setAll(inventories) {
    await Inventory.destroy({ where: {} });
    await Inventory.bulkCreate(inventories);
  }
}

module.exports = InventoryRepository;
