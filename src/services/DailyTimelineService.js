/* ===================================================================
   DailyTimelineService — SQL version using Sequelize
   =================================================================== */

const DailyReport = require('../models/DailyReport');

class DailyTimelineService {
  constructor() {}

  async upsertDay(entry) {
    const safeDay = String(entry.day || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeDay)) {
      throw new Error('Invalid day format, expected YYYY-MM-DD');
    }

    const values = {
      day: safeDay,
      revenue: Number(entry.revenue || 0),
      tablesClosed: Number(entry.tablesClosed || 0),
      itemsSold: Number(entry.itemsSold || 0),
      unpaidCount: Number(entry.unpaidCount || 0),
      cancels: Number(entry.cancels || 0),
      updatedAt: new Date()
    };

    const [report] = await DailyReport.upsert(values);
    return report;
  }

  async listYear(year) {
    const y = String(year || '').trim();
    if (!/^\d{4}$/.test(y)) return [];
    return await DailyReport.findAll({
      where: {
        day: {
          [require('sequelize').Op.like]: `${y}-%`
        }
      },
      order: [['day', 'ASC']]
    });
  }
}

module.exports = DailyTimelineService;
