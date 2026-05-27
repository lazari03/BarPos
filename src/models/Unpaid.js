const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Unpaid = sequelize.define('Unpaid', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  resolved: { type: DataTypes.BOOLEAN, defaultValue: false },
  resolvedAt: { type: DataTypes.STRING(50) },
  data: { type: DataTypes.JSONB, defaultValue: {} },
}, { tableName: 'unpaid', timestamps: false });

module.exports = Unpaid;
