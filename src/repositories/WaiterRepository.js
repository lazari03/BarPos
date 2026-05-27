const { Op } = require('sequelize');
const sequelize = require('../database/sequelize');
const User = require('../models/User');

class WaiterRepository {
  constructor() {}

  async getAll() {
    return await User.findAll({ where: { role: { [Op.ne]: 'admin' } }, order: [['id', 'ASC']] });
  }

  async getByUsername(username) {
    return await User.findOne({ where: { username } });
  }

  async create(waiter) {
    return await User.create(waiter);
  }

  async update(username, fields) {
    const user = await User.findOne({ where: { username } });
    if (!user) return false;
    await user.update(fields);
    return user;
  }

  async delete(username) {
    const user = await User.findOne({ where: { username } });
    if (!user) return false;
    await user.destroy();
    return true;
  }

  /**
   * Atomically destroy all waiters and bulk-create replacements.
   * Used by BackupService restore to avoid direct model access.
   * @param {Array} users
   */
  async replaceAll(users) {
    await sequelize.transaction(async (transaction) => {
      await User.destroy({ where: {}, transaction });
      if (users && users.length) {
        await User.bulkCreate(users.map(w => ({
          username:           w.username,
          passHash:           w.passHash,
          name:               w.name || w.username || '',
          role:               w.role || 'waiter',
          mustChangePassword: !!w.mustChangePassword,
          createdAt:          w.createdAt || new Date()
        })), { transaction });
      }
    });
  }

  /**
   * Return ALL users including admin (used by AutoSaveService for full checkpoint).
   */
  async getAllIncludingAdmin() {
    return await User.findAll({ order: [['id', 'ASC']] });
  }
}

module.exports = WaiterRepository;
