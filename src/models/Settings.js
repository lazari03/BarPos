const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Settings = sequelize.define('Settings', {
  id:               { type: DataTypes.INTEGER, primaryKey: true },
  adminPassHash:    { type: DataTypes.STRING(255), allowNull: false },
  barName:          { type: DataTypes.STRING(100), defaultValue: 'RED CORNER' },
  inventoryEnabled: { type: DataTypes.BOOLEAN, defaultValue: false },
  mapLocked:        { type: DataTypes.BOOLEAN, defaultValue: false },
  restoreContext:   { type: DataTypes.JSONB, allowNull: true },
  fiscalUrl:        { type: DataTypes.TEXT, allowNull: true },
  fiscalAuth:       { type: DataTypes.TEXT, allowNull: true },
  version:          { type: DataTypes.BIGINT, defaultValue: 1 },
}, { tableName: 'settings', timestamps: false });

module.exports = Settings;
