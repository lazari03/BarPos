const Log = require('../models/Log');

class LogRepository {
  constructor() {}

  async getAll() {
    const logs = await Log.findAll({ order: [['id', 'DESC']] });
    return logs.map(l => l.data);
  }

  async add(entry, options = {}) {
    await Log.create({ time: entry.time || new Date().toISOString(), data: entry }, options);
    return entry;
  }

  async getByDay(day) {
    const { Op } = require('sequelize');
    const logs = await Log.findAll({ where: { time: { [Op.like]: `${day}%` } } });
    return logs.map(l => l.data);
  }

  async clear(options = {}) {
    await Log.destroy({ where: {}, ...options });
  }

  async setAll(logs, options = {}) {
    await Log.destroy({ where: {}, ...options });
    await Log.bulkCreate(logs.map(l => ({ time: l.time || '', data: l })), options);
  }
}

module.exports = LogRepository;
