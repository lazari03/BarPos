const Table = require('../models/Table');

class TableRepository {
  constructor() {}

  async getAll(options = {}) {
    return await Table.findAll(options);
  }

  async getOpen(options = {}) {
    return await Table.findAll({ where: { open: true }, ...options });
  }

  async getById(id, options = {}) {
    return await Table.findByPk(id, options);
  }

  async create(table, options = {}) {
    return await Table.create(table, options);
  }

  async update(id, fields, options = {}) {
    const t = await Table.findByPk(id, options);
    if (!t) return null;
    await t.update(fields, options);
    return t;
  }

  async delete(id, options = {}) {
    const t = await Table.findByPk(id, options);
    if (!t) return false;
    await t.destroy(options);
    return true;
  }

  async setAll(tables, options = {}) {
    await Table.destroy({ where: {}, ...options });
    await Table.bulkCreate(tables, options);
  }
}

module.exports = TableRepository;
