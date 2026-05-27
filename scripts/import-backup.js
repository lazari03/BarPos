#!/usr/bin/env node
/**
 * BarPOS — Standalone backup import script
 * =========================================
 * Usage:
 *   node scripts/import-backup.js <backup.json> [--dry-run]
 *
 * Requirements:
 *   • .env file in project root (DB_NAME, DB_USER, DB_PASSWORD, DB_HOST, DB_DIALECT)
 *   • npm dependencies installed  (npm install)
 *
 * What it does:
 *   1. Loads the backup JSON (both old flat format and new barpos-full-backup format)
 *   2. Replaces archive_entries, eod_reports, products, settings, unpaid, logs in the DB
 *   3. Does NOT overwrite open tables / live orders — safe to run on a running server
 *      (pass --force to also overwrite tables/orders)
 *
 * Windows:  node scripts\import-backup.js path\to\backup.json
 */

'use strict';

require('dotenv').config();
const fs   = require('fs');
const path = require('path');

// ── CLI args ──────────────────────────────────────────────────────────────────
const args     = process.argv.slice(2);
const DRY_RUN  = args.includes('--dry-run');
const FORCE    = args.includes('--force');
const filePath = args.find(a => !a.startsWith('--'));

if (!filePath) {
  console.error('Usage: node scripts/import-backup.js <backup.json> [--dry-run] [--force]');
  process.exit(1);
}

const absPath = path.resolve(filePath);
if (!fs.existsSync(absPath)) {
  console.error('File not found:', absPath);
  process.exit(1);
}

// ── Load models ───────────────────────────────────────────────────────────────
const sequelize     = require('../src/database/sequelize');
const ArchiveEntry  = require('../src/models/ArchiveEntry');
const EodReport     = require('../src/models/EodReport');
const Product       = require('../src/models/Product');
const Table         = require('../src/models/Table');
const Order         = require('../src/models/Order');
const Settings      = require('../src/models/Settings');
const Log           = require('../src/models/Log');
const Unpaid        = require('../src/models/Unpaid');

// ── Normalise backup format ───────────────────────────────────────────────────
function normalize(raw) {
  // New barpos-full-backup format already has 'state' wrapper
  if (raw && raw.state) return raw;

  // Old flat format: { products, tables, orders, logs, archive, unpaid, ... }
  const c = raw.counters || {};
  return {
    state: {
      tables:   Array.isArray(raw.tables)   ? raw.tables   : [],
      orders:   Array.isArray(raw.orders)   ? raw.orders   : [],
      products: Array.isArray(raw.products) ? raw.products : [],
      slots:    [],
      ntid:  c.ntid  || 1,
      noid:  c.noid  || 1,
      npid:  c.npid  || 1,
      nbid:  c.nbid  || 1,
      nslid: c.nslid || 1,
      cur: null, mod: null, epid: null
    },
    archive:    raw.archive    || {},
    log:        raw.logs       || [],
    unpaid:     raw.unpaid     || [],
    waiters:    raw.waiters    || [],
    eodReports: raw.eodReports || [],
    inventory:  raw.inventory  || [],
    settings:   raw.settings   || {}
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log('BarPOS Import Script');
  console.log('====================');
  console.log('File   :', absPath);
  console.log('DRY RUN:', DRY_RUN);
  console.log('FORCE  :', FORCE);
  console.log('');

  // 1. Parse backup
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(absPath, 'utf8'));
  } catch (e) {
    console.error('Failed to parse JSON:', e.message);
    process.exit(1);
  }
  const body  = normalize(raw);
  const state = body.state || {};

  // 2. Stats preview
  const archiveDays    = Object.keys(body.archive || {});
  const archiveEntries = archiveDays.reduce((n, d) => n + (body.archive[d] || []).length, 0);
  const eodCount       = (body.eodReports || []).length;
  const productCount   = (state.products  || []).length;
  const tableCount     = (state.tables    || []).length;
  const orderCount     = (state.orders    || []).length;
  const logCount       = (body.log        || []).length;
  const unpaidCount    = (body.unpaid     || []).length;

  console.log('Backup summary:');
  console.log('  Archive days   :', archiveDays.join(', ') || '(none)');
  console.log('  Archive entries:', archiveEntries);
  console.log('  EOD reports    :', eodCount);
  console.log('  Products       :', productCount);
  console.log('  Tables         :', tableCount, FORCE ? '' : '(skipped — use --force to overwrite)');
  console.log('  Orders         :', orderCount, FORCE ? '' : '(skipped)');
  console.log('  Log entries    :', logCount);
  console.log('  Unpaid entries :', unpaidCount);
  console.log('');

  if (DRY_RUN) {
    console.log('DRY RUN — no changes written.');
    process.exit(0);
  }

  // 3. Connect
  await sequelize.authenticate();
  console.log('DB connected.');

  // 4. Import archive_entries
  if (archiveEntries > 0) {
    process.stdout.write('Importing archive entries... ');
    await ArchiveEntry.destroy({ where: {} });
    const rows = [];
    for (const [day, entries] of Object.entries(body.archive)) {
      for (const e of (entries || [])) {
        rows.push({ day, timestamp: e.timestamp || Date.now(), data: e });
      }
    }
    if (rows.length) await ArchiveEntry.bulkCreate(rows, { validate: false });
    console.log('done (' + rows.length + ' rows)');
  } else {
    console.log('No archive entries to import.');
  }

  // 5. Import EOD reports
  if (eodCount > 0) {
    process.stdout.write('Importing EOD reports... ');
    await EodReport.destroy({ where: {} });
    await EodReport.bulkCreate((body.eodReports || []).map(r => ({
      id:               r.id,
      day:              r.day,
      createdAt:        r.createdAt ? new Date(r.createdAt) : new Date(),
      tablesClosed:     Number(r.tablesClosed  || 0),
      revenue:          Number(r.revenue       || 0),
      paidRevenue:      Number(r.paidRevenue   || 0),
      grossRevenue:     Number(r.grossRevenue  || 0),
      outstandingAmount:Number(r.outstandingAmount || 0),
      itemsSold:        Number(r.itemsSold     || 0),
      cancels:          Number(r.cancels       || 0),
      unpaidCount:      Number(r.unpaidCount   || 0),
      tables:           r.tables   || [],
      products:         r.products || []
    })), { validate: false });
    console.log('done (' + eodCount + ' reports)');
  } else {
    console.log('No EOD reports to import.');
  }

  // 6. Import products
  if (productCount > 0) {
    process.stdout.write('Importing products... ');
    await Product.destroy({ where: {} });
    await Product.bulkCreate((state.products || []).map(r => ({
      id:             r.id,
      name:           r.name || '',
      cat:            r.cat  || 'Tjetër',
      price:          Number(r.price || 0),
      trackInventory: !!r.trackInventory,
      partyPrice:     r.partyPrice != null ? Number(r.partyPrice) : null
    })), { validate: false });
    await sequelize.query("SELECT setval(pg_get_serial_sequence('products','id'), GREATEST(COALESCE((SELECT MAX(id) FROM products), 0), 1))");
    console.log('done (' + productCount + ' products)');
  }

  // 7. Import tables + orders (only with --force)
  if (FORCE) {
    if (tableCount > 0) {
      process.stdout.write('Importing tables... ');
      await sequelize.query('TRUNCATE TABLE tables, orders RESTART IDENTITY CASCADE');
      await Table.bulkCreate((state.tables || []).map(r => ({
        id:        r.id,
        name:      r.name || '',
        open:      !!r.open,
        paid:      Number(r.paid || 0),
        at:        r.at || '',
        owner:     r.owner || 'admin',
        payMethod: r.payMethod || null,
        area:      r.area || 'inside',
        capacity:  Number(r.capacity || 4),
        slotId:    r.slotId != null ? Number(r.slotId) : null
      })), { validate: false });
      await sequelize.query("SELECT setval(pg_get_serial_sequence('tables','id'), GREATEST(COALESCE((SELECT MAX(id) FROM tables), 0), 1))");
      console.log('done (' + tableCount + ' tables)');
    }
    if (orderCount > 0) {
      process.stdout.write('Importing orders... ');
      await Order.bulkCreate((state.orders || []).map(r => ({
        id:         r.id,
        tid:        r.tid,
        pid:        r.pid,
        name:       r.name || '',
        price:      Number(r.price || 0),
        qty:        Number(r.qty || 1),
        basePrice:  r.basePrice  != null ? Number(r.basePrice)  : null,
        paidAmount: r.paidAmount != null ? Number(r.paidAmount) : null,
        note:       r.note || null
      })), { validate: false });
      await sequelize.query("SELECT setval(pg_get_serial_sequence('orders','id'), GREATEST(COALESCE((SELECT MAX(id) FROM orders), 0), 1))");
      console.log('done (' + orderCount + ' orders)');
    }
  }

  // 8. Import logs
  if (logCount > 0) {
    process.stdout.write('Importing log entries... ');
    await Log.destroy({ where: {} });
    await Log.bulkCreate((body.log || []).map(r => ({
      time: r.time || new Date().toISOString(),
      data: r
    })), { validate: false });
    console.log('done (' + logCount + ' entries)');
  }

  // 9. Import unpaid
  if (unpaidCount > 0) {
    process.stdout.write('Importing unpaid entries... ');
    await Unpaid.destroy({ where: {} });
    await Unpaid.bulkCreate((body.unpaid || []).map(r => ({
      resolved:   !!r.resolved,
      resolvedAt: r.resolvedAt || null,
      data:       r
    })), { validate: false });
    console.log('done (' + unpaidCount + ' entries)');
  }

  // 10. Import settings (barName, lastEodAt, inventory, slots, counters via restoreContext)
  if (body.settings && Object.keys(body.settings).length > 0) {
    process.stdout.write('Importing settings... ');
    const s = body.settings;
    const patch = {};
    if (s.barName          !== undefined) patch.barName          = String(s.barName || '').trim();
    if (s.inventoryEnabled !== undefined) patch.inventoryEnabled = !!s.inventoryEnabled;
    if (s.mapLocked        !== undefined) patch.mapLocked        = !!s.mapLocked;

    // Build restoreContext to carry lastEodAt, slots, counters, inventory, areas, partyMode
    const rc = (s.restoreContext && typeof s.restoreContext === 'object') ? Object.assign({}, s.restoreContext) : {};
    if (s.lastEodAt != null)    rc.lastEodAt  = Number(s.lastEodAt) || 0;
    if (s.partyMode)             rc.partyMode  = s.partyMode;
    if (Array.isArray(s.areas))  rc.areas      = s.areas;
    if (Array.isArray(body.state && body.state.slots ? body.state.slots : [])) {
      const slots = body.state.slots || [];
      if (slots.length) rc.slots = slots;
    }
    if (typeof body.state === 'object') {
      const st = body.state;
      if (st.ntid  != null) rc.ntid  = Number(st.ntid);
      if (st.noid  != null) rc.noid  = Number(st.noid);
      if (st.npid  != null) rc.npid  = Number(st.npid);
      if (st.nbid  != null) rc.nbid  = Number(st.nbid);
      if (st.nslid != null) rc.nslid = Number(st.nslid);
    }
    if (Array.isArray(body.inventory) && body.inventory.length) {
      rc.inventory = body.inventory.map(row => ({
        pid: Number(row.pid), qty: Math.max(0, Number(row.qty) || 0),
        minQty: Math.max(0, Number(row.minQty) || 0), updatedAt: row.updatedAt || null
      })).filter(row => Number.isFinite(row.pid) && row.pid > 0);
    }
    patch.restoreContext = rc;

    const [existing] = await Settings.findAll({ where: { id: 1 } });
    if (existing) {
      await Settings.update(patch, { where: { id: 1 } });
    }
    // (if no settings row exists, skip — bootstrap creates it on first login)
    console.log('done');
  }

  console.log('');
  console.log('Import complete.');
  await sequelize.close();
}

main().catch(err => {
  console.error('\nFATAL:', err.message || err);
  process.exit(1);
});
