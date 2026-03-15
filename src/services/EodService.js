/* ===================================================================
   EodService — End-of-Day report file persistence
   Each report is saved as a separate JSON file in data/eod-reports/
   so they survive full resets and are always available.
   =================================================================== */

const fs   = require('fs');
const path = require('path');

class EodService {
  constructor(directory) {
    this._dir = directory;
    // Ensure directory exists
    if (!fs.existsSync(this._dir)) {
      fs.mkdirSync(this._dir, { recursive: true });
    }
  }

  /** List all reports (summary only, sorted newest first) */
  listAll() {
    const files = fs.readdirSync(this._dir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .reverse();

    return files.map(file => {
      try {
        const raw = fs.readFileSync(path.join(this._dir, file), 'utf8');
        const report = JSON.parse(raw);
        // Return summary (without full tables array to keep response small)
        return {
          id:           report.id,
          day:          report.day,
          createdAt:    report.createdAt,
          tablesClosed: report.tablesClosed,
          revenue:      report.revenue,
          itemsSold:    report.itemsSold,
          cancels:      report.cancels,
          unpaidCount:  report.unpaidCount
        };
      } catch (e) {
        return null;
      }
    }).filter(Boolean);
  }

  /** Get a single full report by id */
  getById(id) {
    const files = fs.readdirSync(this._dir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this._dir, file), 'utf8');
        const report = JSON.parse(raw);
        if (String(report.id) === String(id)) return report;
      } catch (e) { /* skip corrupt files */ }
    }
    return null;
  }

  /** Save a new EOD report to file */
  save(report) {
    if (!report.id) report.id = Date.now();
    // Filename: YYYY-MM-DD_timestamp.json for easy sorting
    const filename = `${report.day}_${report.id}.json`;
    const filepath = path.join(this._dir, filename);

    // Atomic write: write to tmp then rename
    const tmp = filepath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf8');
    fs.renameSync(tmp, filepath);

    return report;
  }
}

module.exports = EodService;
