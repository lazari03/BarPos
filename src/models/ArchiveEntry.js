const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const ArchiveEntry = sequelize.define('ArchiveEntry', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  day: { type: DataTypes.STRING(10), allowNull: false },
  timestamp: { type: DataTypes.BIGINT },
  data: { type: DataTypes.JSONB, defaultValue: {} },
}, { tableName: 'archive_entries', timestamps: false });

module.exports = ArchiveEntry;
