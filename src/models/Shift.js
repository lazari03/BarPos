const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Shift = sequelize.define('Shift', {
  id:                 { type: DataTypes.BIGINT, primaryKey: true },
  name:               { type: DataTypes.STRING(50), defaultValue: '' },
  day:                { type: DataTypes.STRING(10), allowNull: false },
  status:             { type: DataTypes.STRING(10), defaultValue: 'open' }, // open | closed
  openedAt:           { type: DataTypes.STRING(30), allowNull: true },
  closedAt:           { type: DataTypes.STRING(30), allowNull: true },
  openedBy:           { type: DataTypes.STRING(50), defaultValue: 'admin' },
  closedBy:           { type: DataTypes.STRING(50), allowNull: true },
  tablesClosed:       { type: DataTypes.INTEGER, defaultValue: 0 },
  grossRevenue:       { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  paidRevenue:        { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  outstandingAmount:  { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  itemsSold:          { type: DataTypes.INTEGER, defaultValue: 0 },
  cancels:            { type: DataTypes.INTEGER, defaultValue: 0 },
  unpaidCount:        { type: DataTypes.INTEGER, defaultValue: 0 },
  tables:             { type: DataTypes.JSONB, defaultValue: [] },
  products:           { type: DataTypes.JSONB, defaultValue: [] },
  note:               { type: DataTypes.TEXT, allowNull: true },
}, { tableName: 'shifts', timestamps: false });

module.exports = Shift;
