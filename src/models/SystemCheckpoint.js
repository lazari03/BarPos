const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

/**
 * SystemCheckpoint — single-row table (id = 1) that holds the last
 * known-good full DB snapshot.  AutoSaveService writes here every
 * N minutes.  A new row only replaces the existing one after the
 * new payload has been validated (round-trip JSON parse + schema check).
 */
const SystemCheckpoint = sequelize.define('SystemCheckpoint', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    defaultValue: 1,
  },
  payload: {
    type: DataTypes.JSONB,
    allowNull: false,
  },
  savedAt: {
    type: DataTypes.BIGINT,
    allowNull: false,
    defaultValue: 0,
  },
  valid: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  schemaVersion: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
}, { tableName: 'system_checkpoint', timestamps: false });

module.exports = SystemCheckpoint;
