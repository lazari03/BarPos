const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const User = sequelize.define('User', {
  id:                 { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  username:           { type: DataTypes.STRING(50), unique: true, allowNull: false },
  passHash:           { type: DataTypes.STRING(255), allowNull: false },
  name:               { type: DataTypes.STRING(100), defaultValue: '' },
  role:               { type: DataTypes.STRING(20), defaultValue: 'waiter' },
  mustChangePassword: { type: DataTypes.BOOLEAN, defaultValue: false },
  createdAt:          { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'users', timestamps: false });

module.exports = User;
