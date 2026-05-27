const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Table = sequelize.define('Table', {
  id:         { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  name:       { type: DataTypes.STRING(100), allowNull: false },
  open:       { type: DataTypes.BOOLEAN, defaultValue: false },
  paid:       { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  at:         { type: DataTypes.STRING(10), defaultValue: '' },
  owner:      { type: DataTypes.STRING(50), defaultValue: 'admin' },
  payMethod:  { type: DataTypes.STRING(20), allowNull: true },
  area:       { type: DataTypes.STRING(20), defaultValue: 'inside' },
  capacity:   { type: DataTypes.INTEGER, defaultValue: 4 },
  slotId:     { type: DataTypes.INTEGER, allowNull: true },
}, { tableName: 'tables', timestamps: false });

module.exports = Table;
