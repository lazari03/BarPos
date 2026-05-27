const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Order = sequelize.define('Order', {
  id:         { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  tid:        { type: DataTypes.INTEGER, allowNull: false },
  pid:        { type: DataTypes.INTEGER, allowNull: false },
  name:       { type: DataTypes.STRING(200), allowNull: false },
  price:      { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  qty:        { type: DataTypes.INTEGER, defaultValue: 1 },
  basePrice:  { type: DataTypes.DECIMAL(10, 2), allowNull: true, defaultValue: null },
  paidAmount: { type: DataTypes.DECIMAL(10, 2), allowNull: true, defaultValue: null },
  note:       { type: DataTypes.TEXT, allowNull: true, defaultValue: null },
}, { tableName: 'orders', timestamps: false });

module.exports = Order;
