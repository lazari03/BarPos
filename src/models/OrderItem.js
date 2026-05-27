const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const OrderItem = sequelize.define('OrderItem', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  order_id: {
    type: DataTypes.INTEGER,
    references: { model: 'orders', key: 'id' },
  },
  product_id: {
    type: DataTypes.INTEGER,
    references: { model: 'products', key: 'id' },
  },
  quantity: {
    type: DataTypes.INTEGER,
  },
  price: {
    type: DataTypes.DECIMAL(10, 2),
  },
}, {
  tableName: 'order_items',
  timestamps: false,
});

module.exports = OrderItem;
