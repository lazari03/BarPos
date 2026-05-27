#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return null;
  }
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function asNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(value) {
  return asNumber(value).toFixed(2);
}

function collectFromEodFolder(eodDir) {
  if (!fs.existsSync(eodDir)) return [];

  return fs.readdirSync(eodDir)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort()
    .map((fileName) => {
      const fullPath = path.join(eodDir, fileName);
      const j = readJson(fullPath);
      if (!j) {
        return { fileName, parseError: true };
      }
      return {
        fileName,
        id: j.id,
        day: j.day,
        revenue: asNumber(j.revenue),
        tablesClosed: asNumber(j.tablesClosed),
        itemsSold: asNumber(j.itemsSold),
        source: 'data/eod-reports'
      };
    });
}

function collectLogsFromObject(obj, sourceName) {
  const logs = safeArray(obj && (obj.logs || obj.log));
  return logs
    .filter((entry) => entry && entry.type === 'END_OF_DAY' && entry.data)
    .map((entry) => ({
      timestamp: asNumber(entry.timestamp),
      time: entry.time || '',
      actor: entry.actor || '',
      day: entry.data.day || '',
      revenue: asNumber(entry.data.revenue),
      tablesClosed: asNumber(entry.data.tablesClosed),
      itemsSold: asNumber(entry.data.itemsSold),
      source: sourceName
    }));
}

function scanBackups(backupsDir) {
  const result = {
    filesScanned: 0,
    backupsWithNonEmptyEodReportsArray: 0,
    logEvents: []
  };

  if (!fs.existsSync(backupsDir)) return result;

  const files = fs.readdirSync(backupsDir).filter((f) => f.toLowerCase().endsWith('.json')).sort();
  result.filesScanned = files.length;

  for (const fileName of files) {
    const fullPath = path.join(backupsDir, fileName);
    const j = readJson(fullPath);
    if (!j) continue;

    const eodArr = safeArray(j.eodReports);
    if (eodArr.length > 0) {
      result.backupsWithNonEmptyEodReportsArray += 1;
    }

    const events = collectLogsFromObject(j, path.join('data/backups', fileName));
    for (const ev of events) result.logEvents.push(ev);
  }

  return result;
}

function uniqueBySignature(items, signatureFn) {
  const map = new Map();
  for (const item of items) {
    const key = signatureFn(item);
    if (!map.has(key)) map.set(key, item);
  }
  return Array.from(map.values());
}

function printReport(data) {
  console.log('=== BarPOS Recoverable Reports Scan ===');
  console.log('');

  console.log('[1] data/eod-reports files');
  console.log('  Files found: ' + data.eodFiles.length);
  for (const f of data.eodFiles) {
    if (f.parseError) {
      console.log('  - ' + f.fileName + ' (parse error)');
      continue;
    }
    console.log(
      '  - ' + f.fileName +
      ' | day=' + (f.day || '?') +
      ' | id=' + (f.id == null ? '?' : String(f.id)) +
      ' | revenue=' + formatMoney(f.revenue) +
      ' | tablesClosed=' + f.tablesClosed +
      ' | itemsSold=' + f.itemsSold
    );
  }
  console.log('');

  console.log('[2] data/backups JSON snapshots');
  console.log('  Backup files scanned: ' + data.backups.filesScanned);
  console.log('  Backups with non-empty eodReports array: ' + data.backups.backupsWithNonEmptyEodReportsArray);
  console.log('  END_OF_DAY log events found (raw): ' + data.backups.logEvents.length);
  console.log('  END_OF_DAY log events (unique by timestamp): ' + data.uniqueBackupEventsByTimestamp.length);
  console.log('');

  if (data.uniqueBackupEventsByTimestamp.length > 0) {
    console.log('[3] Recoverable END_OF_DAY summaries from backups');
    for (const ev of data.uniqueBackupEventsByTimestamp) {
      console.log(
        '  - day=' + (ev.day || '?') +
        ' | revenue=' + formatMoney(ev.revenue) +
        ' | tablesClosed=' + ev.tablesClosed +
        ' | itemsSold=' + ev.itemsSold +
        ' | timestamp=' + ev.timestamp +
        ' | source=' + ev.source
      );
    }
    console.log('');
  }

  console.log('[4] data/database.json END_OF_DAY logs');
  console.log('  END_OF_DAY events in current database.json: ' + data.databaseEvents.length);
  for (const ev of data.databaseEvents) {
    console.log(
      '  - day=' + (ev.day || '?') +
      ' | revenue=' + formatMoney(ev.revenue) +
      ' | tablesClosed=' + ev.tablesClosed +
      ' | itemsSold=' + ev.itemsSold +
      ' | timestamp=' + ev.timestamp
    );
  }
  console.log('');

  console.log('Done.');
}

function main() {
  const root = process.cwd();
  const eodDir = path.join(root, 'data', 'eod-reports');
  const backupsDir = path.join(root, 'data', 'backups');
  const databasePath = path.join(root, 'data', 'database.json');

  const eodFiles = collectFromEodFolder(eodDir);
  const backups = scanBackups(backupsDir);

  const uniqueBackupEventsByTimestamp = uniqueBySignature(
    backups.logEvents,
    (ev) => String(ev.timestamp || 0)
  ).sort((a, b) => a.timestamp - b.timestamp);

  const databaseObj = readJson(databasePath) || {};
  const databaseEvents = collectLogsFromObject(databaseObj, 'data/database.json')
    .sort((a, b) => a.timestamp - b.timestamp);

  printReport({
    eodFiles,
    backups,
    uniqueBackupEventsByTimestamp,
    databaseEvents
  });
}

main();
