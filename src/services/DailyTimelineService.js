/* ===================================================================
   DailyTimelineService — Daily JSON files for yearly progress timeline
   Stores one file per day: data/daily-reports/YYYY-MM-DD.json
   =================================================================== */

const fs = require('fs');
const path = require('path');

class DailyTimelineService {
  constructor(directory) {
    this._dir = directory;
    if (!fs.existsSync(this._dir)) {
      fs.mkdirSync(this._dir, { recursive: true });
    }
  }

  upsertDay(entry) {
    const safeDay = String(entry.day || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeDay)) {
      throw new Error('Invalid day format, expected YYYY-MM-DD');
    }

    const payload = {
      day: safeDay,
      revenue: Number(entry.revenue || 0),
      tablesClosed: Number(entry.tablesClosed || 0),
      itemsSold: Number(entry.itemsSold || 0),
      unpaidCount: Number(entry.unpaidCount || 0),
      cancels: Number(entry.cancels || 0),
      updatedAt: new Date().toISOString()
    };

    const filePath = path.join(this._dir, `${safeDay}.json`);
    const tmpPath = filePath + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
    return payload;
  }

  listYear(year) {
    const y = String(year || '').trim();
    if (!/^\d{4}$/.test(y)) return [];

    const files = fs.readdirSync(this._dir)
      .filter((name) => name.startsWith(`${y}-`) && name.endsWith('.json'))
      .sort();

    return files.map((file) => {
      try {
        const raw = fs.readFileSync(path.join(this._dir, file), 'utf8');
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }).filter(Boolean);
  }
}

module.exports = DailyTimelineService;
