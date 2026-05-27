const Unpaid = require('../models/Unpaid');

class UnpaidRepository {
  constructor() {}

  async getAll() {
    const rows = await Unpaid.findAll({ order: [['id', 'DESC']] });
    return rows.map(r => Object.assign({}, r.data, { id: r.id, resolved: r.resolved, resolvedAt: r.resolvedAt }));
  }

  async getUnresolved() {
    const rows = await Unpaid.findAll({ where: { resolved: false } });
    return rows.map(r => Object.assign({}, r.data, { id: r.id, resolved: r.resolved }));
  }

  async getResolved() {
    const rows = await Unpaid.findAll({ where: { resolved: true } });
    return rows.map(r => Object.assign({}, r.data, { id: r.id, resolved: r.resolved, resolvedAt: r.resolvedAt }));
  }

  async getById(id, options = {}) {
    return await Unpaid.findByPk(id, options);
  }

  async add(entry, options = {}) {
    const row = await Unpaid.create({ resolved: false, data: entry }, options);
    return Object.assign({}, entry, { id: row.id });
  }

  async resolve(id, resolvedAt, updates = {}, options = {}) {
    const row = await Unpaid.findByPk(id, options);
    if (!row) return null;
    const updated = Object.assign({}, row.data, updates, { resolved: true, resolvedAt });
    await row.update({ resolved: true, resolvedAt, data: updated }, options);
    return updated;
  }

  async clear(options = {}) {
    await Unpaid.destroy({ where: {}, ...options });
  }

  async setAll(unpaidList, options = {}) {
    await Unpaid.destroy({ where: {}, ...options });
    await Unpaid.bulkCreate(unpaidList.map(u => ({
      resolved: !!u.resolved,
      resolvedAt: u.resolvedAt || null,
      data: u
    })), options);
  }
}

module.exports = UnpaidRepository;
