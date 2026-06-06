const Shift = require('../models/Shift');

class ShiftRepository {
  async getAll() {
    return await Shift.findAll({ order: [['id', 'DESC']] });
  }

  async getById(id) {
    return await Shift.findByPk(id);
  }

  async getActive() {
    return await Shift.findOne({ where: { status: 'open' }, order: [['id', 'DESC']] });
  }

  async create(data) {
    return await Shift.create(data);
  }

  async update(id, fields) {
    const shift = await Shift.findByPk(id);
    if (!shift) return null;
    await shift.update(fields);
    return shift;
  }

  async closeAll() {
    await Shift.update({ status: 'closed' }, { where: { status: 'open' } });
  }
}

module.exports = ShiftRepository;
