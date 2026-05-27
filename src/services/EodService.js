/* ===================================================================
   EodService — End-of-Day report SQL persistence (Sequelize version)
   =================================================================== */

const EodReport = require('../models/EodReport');

class EodService {
  constructor() {}

  /** List all reports (summary only, sorted newest first) */
  async listAll() {
    return await EodReport.findAll({
      order: [['day', 'DESC']],
      attributes: [
        'id', 'day', 'createdAt', 'tablesClosed', 'revenue', 'paidRevenue',
        'grossRevenue', 'outstandingAmount', 'itemsSold', 'cancels', 'unpaidCount'
      ]
    });
  }

  /** Get a single full report by id */
  async getById(id) {
    return await EodReport.findByPk(id);
  }

  /** Save a new EOD report */
  async save(report) {
    if (!report.id) {
      return await EodReport.create(report);
    } else {
      const existing = await EodReport.findByPk(report.id);
      if (existing) {
        await existing.update(report);
        return existing;
      } else {
        return await EodReport.create(report);
      }
    }
  }

  /** Replace all reports (admin use only) */
  async replaceAll(reports) {
    await EodReport.destroy({ where: {} });
    await EodReport.bulkCreate(reports);
    return { imported: reports.length };
  }
}

module.exports = EodService;
