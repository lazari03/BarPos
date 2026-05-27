const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const EodReport = sequelize.define('EodReport', {
  id: {
    type: DataTypes.BIGINT,
    primaryKey: true,
  },
  day: {
    type: DataTypes.STRING(10), // YYYY-MM-DD
    allowNull: false,
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  tablesClosed: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  revenue: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  paidRevenue: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  grossRevenue: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  outstandingAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  itemsSold: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  cancels: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  unpaidCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  tables: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  },
  products: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  }
}, {
  tableName: 'eod_reports',
  timestamps: false,
});

module.exports = EodReport;
