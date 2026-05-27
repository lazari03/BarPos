const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const Payment = sequelize.define('Payment', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  order_id: {
    type: DataTypes.INTEGER,
    references: { model: 'orders', key: 'id' },
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
  },
  method: {
    type: DataTypes.STRING(20),
  },
  paid_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'payments',
  timestamps: false,
});

module.exports = Payment;
