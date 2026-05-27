const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Product = sequelize.define('Product', {
  id:             { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  name:           { type: DataTypes.STRING(200), allowNull: false },
  cat:            { type: DataTypes.STRING(100), defaultValue: 'Tjetër' },
  price:          { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  trackInventory: { type: DataTypes.BOOLEAN, defaultValue: true },
  partyPrice:     { type: DataTypes.DECIMAL(10, 2), allowNull: true, defaultValue: null },
}, { tableName: 'products', timestamps: false });

module.exports = Product;
