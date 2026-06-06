// Script to sync all Sequelize models and test the database connection
const sequelize = require('./sequelize');

// Load all models so Sequelize is aware of them
require('../models/Product');
require('../models/User');
require('../models/Table');
require('../models/Order');
require('../models/Settings');
require('../models/ArchiveEntry');
require('../models/Log');
require('../models/Unpaid');
require('../models/EodReport');
require('../models/SystemCheckpoint');
require('../models/Inventory');
require('../models/Shift');

async function syncAll() {
  await sequelize.authenticate();
  console.log('Database connection established.');

  // Migrate eod_reports.id from INTEGER to BIGINT if still integer
  // (Date.now() IDs overflow a 32-bit INTEGER)
  try {
    const [[col]] = await sequelize.query(
      `SELECT data_type FROM information_schema.columns
       WHERE table_name = 'eod_reports' AND column_name = 'id'`
    );
    if (col && col.data_type === 'integer') {
      await sequelize.query('ALTER TABLE eod_reports ALTER COLUMN id TYPE BIGINT');
      console.log('Migrated eod_reports.id → BIGINT');
    }
  } catch (_) { /* table may not exist yet — sync will create it */ }

  await sequelize.sync({ alter: true });
  console.log('All models synchronized successfully.');
}

// Allow running standalone: node src/database/sync.js
if (require.main === module) {
  syncAll().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}

module.exports = syncAll;
