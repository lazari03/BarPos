/**
 * Import recovered bill data from May 5–7, 2026 terminal logs.
 *
 * Usage: node scripts/import-from-logs.js
 *
 * This script restores the archive entries and EOD reports that were
 * visible in the error payloads from the Windows server console logs.
 * Bills 1-40 and 68-88 are permanently lost (not visible in logs).
 * Bills 41-67 (May 5-6) and 89-96 (May 7) are fully recovered.
 */

require('dotenv').config();

const sequelize  = require('../src/database/sequelize');
const syncAll    = require('../src/database/sync');
const ArchiveRepository = require('../src/repositories/ArchiveRepository');
const EodService = require('../src/services/EodService');

/* ── Recovered bills from terminal error payloads ────────────────────── */

const EOD1_TABLES = [
  {"billNo":67,"tableId":100,"table":"Banaku","total":160,"paid":160,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"10:41","closedAt":"5/6/2026, 10:41:47 AM","timestamp":1778056907369,"items":[{"id":193,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":1,"note":"","paidAmount":80},{"id":194,"pid":199,"name":"Uje i Gazuar","price":"80.00","qty":1,"note":"","paidAmount":80}],"owner":"admin"},
  {"paid":250,"items":[{"id":192,"pid":141,"qty":1,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":250}],"owner":"admin","table":"5","total":250,"billNo":66,"status":"paid","tableId":99,"closedAt":"5/5/2026, 11:30:41 PM","openedAt":"22:57","payMethod":"cash","remaining":0,"timestamp":1778016641274},
  {"paid":500,"items":[{"id":188,"pid":141,"qty":2,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":500}],"owner":"admin","table":"4","total":500,"billNo":65,"status":"paid","tableId":97,"closedAt":"5/5/2026, 11:30:36 PM","openedAt":"22:18","payMethod":"cash","remaining":0,"timestamp":1778016636291},
  {"paid":600,"items":[{"id":186,"pid":159,"qty":3,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":240},{"id":187,"pid":144,"qty":2,"name":"Cola","note":"","price":"180.00","paidAmount":360}],"owner":"admin","table":"6","total":600,"billNo":64,"status":"paid","tableId":96,"closedAt":"5/5/2026, 10:57:00 PM","openedAt":"20:48","payMethod":"cash","remaining":0,"timestamp":1778014620522},
  {"paid":480,"items":[{"id":189,"pid":205,"qty":1,"name":"B52","note":"","price":"200.00","paidAmount":200},{"id":190,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80},{"id":191,"pid":135,"qty":1,"name":"Korca","note":"","price":"200.00","paidAmount":200}],"owner":"admin","table":"3","total":480,"billNo":63,"status":"paid","tableId":98,"closedAt":"5/5/2026, 10:56:35 PM","openedAt":"22:56","payMethod":"cash","remaining":0,"timestamp":1778014595604},
  {"paid":260,"items":[{"id":184,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80},{"id":185,"pid":148,"qty":1,"name":"Lemon Soda","note":"","price":"180.00","paidAmount":180}],"owner":"admin","table":"3","total":260,"billNo":62,"status":"paid","tableId":72,"closedAt":"5/5/2026, 9:42:45 PM","openedAt":"02:01","payMethod":"cash","remaining":0,"timestamp":1778010165069},
  {"paid":1250,"items":[{"id":182,"pid":141,"qty":5,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":1250}],"owner":"admin","table":"2","total":1250,"billNo":61,"status":"paid","tableId":95,"closedAt":"5/5/2026, 9:42:37 PM","openedAt":"20:27","payMethod":"cash","remaining":0,"timestamp":1778010157750},
  {"paid":250,"items":[{"id":183,"pid":141,"qty":1,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":250}],"owner":"admin","table":"4","total":250,"billNo":60,"status":"paid","tableId":94,"closedAt":"5/5/2026, 9:42:32 PM","openedAt":"20:27","payMethod":"cash","remaining":0,"timestamp":1778010152685},
  {"paid":160,"items":[{"id":179,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80},{"id":180,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"2","total":160,"billNo":59,"status":"paid","tableId":92,"closedAt":"5/5/2026, 8:49:26 PM","openedAt":"19:24","payMethod":"cash","remaining":0,"timestamp":1778006966196},
  {"paid":240,"items":[{"id":176,"pid":159,"qty":2,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":160},{"id":177,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"6","total":240,"billNo":58,"status":"paid","tableId":90,"closedAt":"5/5/2026, 8:48:42 PM","openedAt":"19:23","payMethod":"cash","remaining":0,"timestamp":1778006922861},
  {"paid":250,"items":[{"id":181,"pid":198,"qty":1,"name":"Vere","note":"","price":"250.00","paidAmount":250}],"owner":"admin","table":"3","total":250,"billNo":57,"status":"paid","tableId":93,"closedAt":"5/5/2026, 8:27:44 PM","openedAt":"19:41","payMethod":"cash","remaining":0,"timestamp":1778005664087},
  {"paid":250,"items":[{"id":178,"pid":141,"qty":1,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":250}],"owner":"admin","table":"4","total":250,"billNo":56,"status":"paid","tableId":91,"closedAt":"5/5/2026, 7:42:05 PM","openedAt":"19:23","payMethod":"cash","remaining":0,"timestamp":1778002925484},
  {"paid":80,"items":[{"id":175,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"4","total":80,"billNo":55,"status":"paid","tableId":89,"closedAt":"5/5/2026, 7:23:44 PM","openedAt":"18:32","payMethod":"cash","remaining":0,"timestamp":1778001824778},
  {"paid":260,"items":[{"id":173,"pid":164,"qty":1,"name":"Kapuçino Bustin","note":"","price":"180.00","paidAmount":180},{"id":174,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"6","total":260,"billNo":54,"status":"paid","tableId":88,"closedAt":"5/5/2026, 6:32:35 PM","openedAt":"18:32","payMethod":"cash","remaining":0,"timestamp":1777998755412},
  {"paid":200,"items":[{"id":172,"pid":205,"qty":1,"name":"B52","note":"","price":"200.00","paidAmount":200}],"owner":"admin","table":"1","total":200,"billNo":53,"status":"paid","tableId":87,"closedAt":"5/5/2026, 4:28:07 PM","openedAt":"16:27","payMethod":"cash","remaining":0,"timestamp":1777991287862},
  {"paid":780,"items":[{"id":167,"pid":141,"qty":2,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":500},{"id":168,"pid":199,"qty":1,"name":"Uje i Gazuar","note":"","price":"80.00","paidAmount":80},{"id":169,"pid":157,"qty":1,"name":"Ujë Tonik","note":"","price":"200.00","paidAmount":200}],"owner":"admin","table":"4","total":780,"billNo":52,"status":"paid","tableId":84,"closedAt":"5/5/2026, 3:41:07 PM","openedAt":"13:18","payMethod":"cash","remaining":0,"timestamp":1777988467106},
  {"paid":80,"items":[{"id":171,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"Banaku","total":80,"billNo":51,"status":"paid","tableId":86,"closedAt":"5/5/2026, 3:34:49 PM","openedAt":"15:24","payMethod":"cash","remaining":0,"timestamp":1777988089938},
  {"paid":80,"items":[{"id":170,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"Banaku","total":80,"billNo":50,"status":"paid","tableId":80,"closedAt":"5/5/2026, 3:24:28 PM","openedAt":"12:06","payMethod":"cash","remaining":0,"timestamp":1777987468985},
  {"paid":900,"items":[{"id":165,"pid":141,"qty":2,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":500},{"id":166,"pid":150,"qty":1,"name":"Red Bull","note":"","price":"400.00","paidAmount":400}],"owner":"admin","table":"3","total":900,"billNo":49,"status":"paid","tableId":85,"closedAt":"5/5/2026, 3:15:28 PM","openedAt":"14:23","payMethod":"cash","remaining":0,"timestamp":1777986928938},
  {"paid":1000,"items":[{"id":164,"pid":141,"qty":4,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":1000}],"owner":"admin","table":"5","total":1000,"billNo":48,"status":"paid","tableId":83,"closedAt":"5/5/2026, 1:58:33 PM","openedAt":"13:18","payMethod":"cash","remaining":0,"timestamp":1777982313168},
  {"paid":440,"items":[{"id":160,"pid":159,"qty":2,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":160},{"id":162,"pid":205,"qty":1,"name":"B52","note":"","price":"200.00","paidAmount":200},{"id":163,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"1","total":440,"billNo":47,"status":"paid","tableId":81,"closedAt":"5/5/2026, 1:24:25 PM","openedAt":"12:06","payMethod":"cash","remaining":0,"timestamp":1777980265927},
  {"paid":180,"items":[{"id":161,"pid":163,"qty":1,"name":"Kakao","note":"","price":"180.00","paidAmount":180}],"owner":"admin","table":"2","total":180,"billNo":46,"status":"paid","tableId":82,"closedAt":"5/5/2026, 1:18:39 PM","openedAt":"12:17","payMethod":"cash","remaining":0,"timestamp":1777979919984},
  {"paid":1830,"items":[{"id":153,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80},{"id":154,"pid":141,"qty":7,"name":"Bavaria kriko 0.4","note":"","price":"250.00","paidAmount":1750}],"owner":"admin","table":"5","total":1830,"billNo":45,"status":"paid","tableId":76,"closedAt":"5/5/2026, 1:18:08 PM","openedAt":"10:08","payMethod":"cash","remaining":0,"timestamp":1777979888040},
  {"paid":240,"items":[{"id":158,"pid":159,"qty":2,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":160},{"id":159,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"4","total":240,"billNo":44,"status":"paid","tableId":79,"closedAt":"5/5/2026, 12:55:44 PM","openedAt":"12:06","payMethod":"cash","remaining":0,"timestamp":1777978544823},
  {"paid":160,"items":[{"id":156,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80},{"id":157,"pid":200,"qty":1,"name":"Uje Natyral","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"2","total":160,"billNo":43,"status":"paid","tableId":78,"closedAt":"5/5/2026, 12:17:58 PM","openedAt":"11:44","payMethod":"cash","remaining":0,"timestamp":1777976278824},
  {"paid":80,"items":[{"id":155,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80}],"owner":"admin","table":"6","total":80,"billNo":42,"status":"paid","tableId":77,"closedAt":"5/5/2026, 11:44:04 AM","openedAt":"11:00","payMethod":"cash","remaining":0,"timestamp":1777974244201},
  {"paid":280,"items":[{"id":148,"pid":159,"qty":1,"name":"Kafe Espresso","note":"","price":"80.00","paidAmount":80},{"id":152,"pid":157,"qty":1,"name":"Ujë Tonik","note":"","price":"200.00","paidAmount":200}],"owner":"admin","table":"5","total":280,"billNo":41,"status":"paid","tableId":74,"closedAt":"5/5/2026, 10:08:35 AM","openedAt":"09:38","payMethod":"cash","remaining":0,"timestamp":1777968515206},
];

const EOD1_PRODUCTS = [
  {"productId":141,"productName":"Bavaria kriko 0.4","qty":59,"revenue":14750,"unitPrice":250},
  {"productId":159,"productName":"Kafe Espresso","qty":52,"revenue":4160,"unitPrice":80},
  {"productId":200,"productName":"Uje Natyral","qty":24,"revenue":1920,"unitPrice":80},
  {"productId":197,"productName":"La Trappe","qty":12,"revenue":6000,"unitPrice":500},
  {"productId":198,"productName":"Vere","qty":10,"revenue":2500,"unitPrice":250},
  {"productId":133,"productName":"Heineken","qty":8,"revenue":2400,"unitPrice":300},
  {"productId":205,"productName":"B52","qty":7,"revenue":1400,"unitPrice":200},
  {"productId":199,"productName":"Uje i Gazuar","qty":7,"revenue":560,"unitPrice":80},
  {"productId":138,"productName":"ABK","qty":6,"revenue":2100,"unitPrice":350},
  {"productId":148,"productName":"Lemon Soda","qty":6,"revenue":1080,"unitPrice":180},
  {"productId":136,"productName":"Augustiner","qty":5,"revenue":2250,"unitPrice":450},
  {"productId":135,"productName":"Korca","qty":5,"revenue":1000,"unitPrice":200},
  {"productId":144,"productName":"Cola","qty":5,"revenue":900,"unitPrice":180},
  {"productId":157,"productName":"Ujë Tonik","qty":4,"revenue":800,"unitPrice":200},
  {"productId":143,"productName":"Bravo pjeshk","qty":4,"revenue":720,"unitPrice":180},
  {"productId":163,"productName":"Kakao","qty":4,"revenue":720,"unitPrice":180},
  {"productId":172,"productName":"Raki","qty":4,"revenue":600,"unitPrice":150},
  {"productId":176,"productName":"Hendrick's Gin","qty":3,"revenue":1500,"unitPrice":500},
  {"productId":150,"productName":"Red Bull","qty":3,"revenue":1200,"unitPrice":400},
  {"productId":151,"productName":"Rose Lemonade","qty":2,"revenue":1000,"unitPrice":500},
  {"productId":203,"productName":"Bravo Rrushi","qty":2,"revenue":360,"unitPrice":180},
  {"productId":153,"productName":"Çaj i ftohtë limon","qty":2,"revenue":360,"unitPrice":180},
  {"productId":164,"productName":"Kapuçino Bustin","qty":2,"revenue":360,"unitPrice":180},
  {"productId":201,"productName":"Kokteil","qty":1,"revenue":500,"unitPrice":500},
  {"productId":132,"productName":"Corona","qty":1,"revenue":400,"unitPrice":400},
  {"productId":190,"productName":"Jägermeister","qty":1,"revenue":350,"unitPrice":350},
  {"productId":174,"productName":"Tanqueray Gin","qty":1,"revenue":300,"unitPrice":300},
  {"productId":139,"productName":"Budweiser","qty":1,"revenue":250,"unitPrice":250},
  {"productId":166,"productName":"Çokollatë e nxehtë","qty":1,"revenue":200,"unitPrice":200},
  {"productId":202,"productName":"Bravo Molle","qty":1,"revenue":180,"unitPrice":180},
  {"productId":152,"productName":"Çaj i ftohtë pjeshkë","qty":1,"revenue":180,"unitPrice":180},
  {"productId":146,"productName":"Fanta ex","qty":1,"revenue":180,"unitPrice":180},
  {"productId":165,"productName":"Çaj","qty":1,"revenue":80,"unitPrice":80},
];

const EOD2_TABLES = [
  {"billNo":96,"tableId":129,"table":"3","total":500,"paid":500,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"21:30","closedAt":"5/7/2026, 10:29:56 PM","timestamp":1778185796377,"items":[{"id":248,"pid":206,"name":"Rose Lemonade","price":"500.00","qty":1,"note":"","paidAmount":500}],"owner":"admin"},
  {"billNo":95,"tableId":126,"table":"5","total":510,"paid":510,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"20:10","closedAt":"5/7/2026, 9:51:18 PM","timestamp":1778183478410,"items":[{"id":240,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":1,"note":"","paidAmount":80},{"id":244,"pid":148,"name":"Lemon Soda","price":"180.00","qty":1,"note":"","paidAmount":180},{"id":246,"pid":141,"name":"Bavaria kriko 0.4","price":"250.00","qty":1,"note":"","paidAmount":250}],"owner":"admin"},
  {"billNo":94,"tableId":128,"table":"4","total":80,"paid":80,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"21:18","closedAt":"5/7/2026, 9:51:12 PM","timestamp":1778183472026,"items":[{"id":247,"pid":200,"name":"Uje Natyral","price":"80.00","qty":1,"note":"","paidAmount":80}],"owner":"admin"},
  {"billNo":93,"tableId":127,"table":"5","total":1640,"paid":1640,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"20:29","closedAt":"5/7/2026, 9:51:04 PM","timestamp":1778183464850,"items":[{"id":241,"pid":141,"name":"Bavaria kriko 0.4","price":"250.00","qty":4,"note":"","paidAmount":1000},{"id":242,"pid":157,"name":"Ujë Tonik","price":"200.00","qty":2,"note":"","paidAmount":400},{"id":243,"pid":199,"name":"Uje i Gazuar","price":"80.00","qty":2,"note":"","paidAmount":160},{"id":245,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":1,"note":"","paidAmount":80}],"owner":"admin"},
  {"billNo":92,"tableId":124,"table":"2","total":830,"paid":830,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"19:53","closedAt":"5/7/2026, 9:03:49 PM","timestamp":1778180629239,"items":[{"id":237,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":1,"note":"","paidAmount":80},{"id":238,"pid":141,"name":"Bavaria kriko 0.4","price":"250.00","qty":3,"note":"","paidAmount":750}],"owner":"admin"},
  {"billNo":91,"tableId":122,"table":"5","total":240,"paid":240,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"18:40","closedAt":"5/7/2026, 8:29:17 PM","timestamp":1778178557717,"items":[{"id":235,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":3,"note":"","paidAmount":240}],"owner":"admin"},
  {"billNo":90,"tableId":125,"table":"3","total":750,"paid":750,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"19:53","closedAt":"5/7/2026, 8:29:10 PM","timestamp":1778178550077,"items":[{"id":239,"pid":141,"name":"Bavaria kriko 0.4","price":"250.00","qty":3,"note":"","paidAmount":750}],"owner":"admin"},
  {"billNo":89,"tableId":123,"table":"3","total":160,"paid":160,"remaining":0,"status":"paid","payMethod":"cash","openedAt":"18:40","closedAt":"5/7/2026, 7:08:57 PM","timestamp":1778173737735,"items":[{"id":236,"pid":159,"name":"Kafe Espresso","price":"80.00","qty":2,"note":"","paidAmount":160}],"owner":"admin"},
];

/* ── EOD report headers ────────────────────────────────────────────────── */

const EOD_REPORTS = [
  {
    id:               1778057017482,
    day:              '2026-05-06',
    createdAt:        new Date('2026-05-06T08:43:37.000Z'),
    tablesClosed:     89,
    revenue:          51260,
    paidRevenue:      51260,
    grossRevenue:     51260,
    outstandingAmount:0,
    itemsSold:        246,
    cancels:          65,
    unpaidCount:      0,
    tables:           EOD1_TABLES,
    products:         EOD1_PRODUCTS,
  },
  {
    id:               1778187014089,
    day:              '2026-05-07',
    createdAt:        new Date('2026-05-07T20:50:14.000Z'),
    tablesClosed:     118,
    revenue:          63110,
    paidRevenue:      63110,
    grossRevenue:     63110,
    outstandingAmount:0,
    itemsSold:        322,
    cancels:          65,
    unpaidCount:      0,
    tables:           EOD2_TABLES,
    products:         [],  // truncated in log — product summary not recovered
  },
];

/* ── Build archive structure from bills ──────────────────────────────── */

function isoDay(dateStr) {
  // dateStr is like "5/6/2026, 10:41:47 AM"
  const d = new Date(dateStr);
  return d.toISOString().slice(0, 10);
}

function buildArchive() {
  const archive = {};
  const allBills = [...EOD1_TABLES, ...EOD2_TABLES];
  const seen = new Set();
  for (const bill of allBills) {
    if (seen.has(bill.billNo)) continue;
    seen.add(bill.billNo);
    const day = isoDay(bill.closedAt);
    if (!archive[day]) archive[day] = [];
    archive[day].push(bill);
  }
  return archive;
}

/* ── Main ─────────────────────────────────────────────────────────────── */

async function main() {
  await syncAll();

  const archiveRepo = new ArchiveRepository();
  const eodService  = new EodService();

  // Check what's already there so we don't wipe newer data
  const existing = await archiveRepo.getDays();
  if (existing.length > 0) {
    console.log('Archive already has data for days:', existing.join(', '));
    console.log('Will merge (not replace) — existing entries are kept.');
  }

  // Insert archive entries
  const archive = buildArchive();
  let insertedBills = 0;
  for (const [day, bills] of Object.entries(archive)) {
    const existingBills = await archiveRepo.getByDay(day);
    const existingNos   = new Set(existingBills.map(b => b.billNo));
    for (const bill of bills) {
      if (existingNos.has(bill.billNo)) {
        console.log(`  skip bill #${bill.billNo} (${day}) — already exists`);
        continue;
      }
      await archiveRepo.add(day, bill);
      insertedBills++;
      console.log(`  inserted bill #${bill.billNo} (${day}) total=${bill.total}`);
    }
  }
  console.log(`\nArchive: inserted ${insertedBills} bills across ${Object.keys(archive).length} days`);

  // Insert EOD reports (upsert via EodService.save)
  let insertedReports = 0;
  for (const report of EOD_REPORTS) {
    await eodService.save(report);
    insertedReports++;
    console.log(`  saved EOD report id=${report.id} day=${report.day} revenue=${report.revenue}`);
  }
  console.log(`\nEOD reports: saved ${insertedReports} reports`);

  console.log('\nImport complete.');
  await sequelize.close();
}

main().catch(err => {
  console.error('Import failed:', err.message);
  process.exit(1);
});
