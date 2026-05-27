const ArchiveEntry = require('../models/ArchiveEntry');

class ArchiveRepository {
  constructor() {}

  async getAll() {
    const entries = await ArchiveEntry.findAll({ order: [['day', 'DESC']] });
    const result = {};
    for (const e of entries) {
      if (!result[e.day]) result[e.day] = [];
      result[e.day].push(e.data);
    }
    return result;
  }

  async getByDay(day) {
    const entries = await ArchiveEntry.findAll({ where: { day } });
    return entries.map(e => e.data);
  }

  async getDays() {
    const entries = await ArchiveEntry.findAll({ attributes: ['day'], group: ['day'], order: [['day', 'DESC']] });
    return entries.map(e => e.day);
  }

  async add(day, entry, options = {}) {
    return await ArchiveEntry.create({ day, timestamp: entry.timestamp || Date.now(), data: entry }, options);
  }

  async updateByReference(day, timestamp, updates, options = {}) {
    const entry = await ArchiveEntry.findOne({ where: { timestamp }, ...options });
    if (!entry) return null;
    const updated = Object.assign({}, entry.data, updates);
    await entry.update({ data: updated }, options);
    return updated;
  }

  async setAll(archive, options = {}) {
    await ArchiveEntry.destroy({ where: {}, ...options });
    const rows = [];
    for (const [day, entries] of Object.entries(archive || {})) {
      for (const e of entries) {
        rows.push({ day, timestamp: e.timestamp || Date.now(), data: e });
      }
    }
    if (rows.length) await ArchiveEntry.bulkCreate(rows, options);
  }
}

module.exports = ArchiveRepository;
