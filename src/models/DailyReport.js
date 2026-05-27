const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const DailyReport = sequelize.define('DailyReport', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  day: {
    type: DataTypes.STRING(10), // YYYY-MM-DD
    unique: true,
    allowNull: false,
  },
  revenue: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  tablesClosed: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  itemsSold: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  unpaidCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  cancels: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'daily_reports',
  timestamps: false,
});

module.exports = DailyReport;
