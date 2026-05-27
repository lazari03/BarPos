const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Log = sequelize.define('Log', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  time: { type: DataTypes.STRING(30) },
  data: { type: DataTypes.JSONB, defaultValue: {} },
}, { tableName: 'logs', timestamps: false });

module.exports = Log;
