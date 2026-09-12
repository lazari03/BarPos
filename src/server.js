// Password change endpoints
// (Moved below router initialization)
/* ===================================================================
   Bar POS — Production Server (SOLID Architecture)
   Run:   node src/server.js
   Open:  http://localhost:3000
   =================================================================== */

const http = require('http');
const fs   = require('fs');
const path = require('path');
const syncDatabase = require('./database/sync');
const sequelize    = require('./database/sequelize');

const Router           = require('./utils/Router');
const SessionAuth      = require('./utils/SessionAuth');
const { loadOrCreateSecret } = require('./utils/SecretFile');
const { Roles, hasPermission } = require('./models/Roles');

// Repositories
const ProductRepository  = require('./repositories/ProductRepository');
const TableRepository    = require('./repositories/TableRepository');
const OrderRepository    = require('./repositories/OrderRepository');
const ArchiveRepository  = require('./repositories/ArchiveRepository');
const LogRepository      = require('./repositories/LogRepository');
const UnpaidRepository   = require('./repositories/UnpaidRepository');
const WaiterRepository   = require('./repositories/WaiterRepository');
const InventoryRepository = require('./repositories/InventoryRepository');
const SettingsRepository  = require('./repositories/SettingsRepository');
const CheckpointRepository = require('./repositories/CheckpointRepository');

// Services
const ProductService = require('./services/ProductService');
const TableService   = require('./services/TableService');
const AuthService    = require('./services/AuthService');
const SupportExportService    = require('./services/SupportExportService');
const EodService              = require('./services/EodService');
const FiscalizationService    = require('./services/FiscalizationService');
const ShiftService            = require('./services/ShiftService');

// Controllers
const ProductController = require('./controllers/ProductController');
const TableController   = require('./controllers/TableController');
const AuthController    = require('./controllers/AuthController');

// Sync
const DataSyncService = require('./services/DataSyncService');
const BackupService   = require('./services/BackupService');
const AutoSaveService = require('./services/AutoSaveService');

/* ── Global error guards — keep the process alive on unexpected errors ── */

process.on('uncaughtException', (err) => {
  console.error('[BarPOS] Uncaught exception (process kept alive):', err && err.message, err && err.stack);
});

process.on('unhandledRejection', (reason) => {
  console.error('[BarPOS] Unhandled promise rejection (process kept alive):', reason);
});

/* ── Configuration ────────────────────────────────────────────────── */

const PORT      = 3000;
const ROOT      = path.join(__dirname, '..');
const PUBLIC    = path.join(ROOT, 'public');
const SESSION_SECRET_FILE = path.join(ROOT, 'data', 'session-secret');

const MIME = {
  '.html': 'text/html',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/* ── Dependency Injection Composition Root ────────────────────────── */

const productRepo  = new ProductRepository();
const tableRepo    = new TableRepository();
const orderRepo    = new OrderRepository();
const archiveRepo  = new ArchiveRepository();
const logRepo      = new LogRepository();
const unpaidRepo   = new UnpaidRepository();
const waiterRepo   = new WaiterRepository();
const inventoryRepo = new InventoryRepository();
const settingsRepo  = new SettingsRepository();
const checkpointRepo = new CheckpointRepository();
const ShiftRepository         = require('./repositories/ShiftRepository');
const shiftRepo               = new ShiftRepository();

const productService = new ProductService(productRepo, logRepo);
const tableService   = new TableService(tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo, inventoryRepo, settingsRepo, productRepo);
const authService    = new AuthService(waiterRepo, logRepo, settingsRepo);
const supportExportService = new SupportExportService({
  rootPath: ROOT
});
const eodService             = new EodService();
const fiscalizationService   = new FiscalizationService(settingsRepo);
const shiftService           = new ShiftService(shiftRepo, logRepo);
const dataSyncService = new DataSyncService({
  productRepo, tableRepo, orderRepo, archiveRepo, logRepo, unpaidRepo, waiterRepo, eodService, settingsRepo
});
const backupService   = new BackupService({ dataSyncService, waiterRepo, eodService });
const autoSaveService = new AutoSaveService({ dataSyncService, waiterRepo, checkpointRepo, intervalMs: 5 * 60 * 1000 });
const sessionSecret = process.env.BARPOS_SESSION_SECRET ||
  loadOrCreateSecret(SESSION_SECRET_FILE);
const sessionAuth = new SessionAuth(sessionSecret);

const productCtrl = new ProductController(productService);
const tableCtrl   = new TableController(tableService);
const authCtrl    = new AuthController(authService, sessionAuth);

/* ── Routing ──────────────────────────────────────────────────────── */

const router = new Router();

function requirePermission(req, res, permission, message) {
  if (req.auth && hasPermission(req.auth.role, permission)) return true;
  res.status(403).json({ error: message || 'Nuk ke leje për këtë veprim.' });
  return false;
}

function requireAdmin(req, res, message) {
  if (req.auth && req.auth.role === Roles.ADMIN) return true;
  res.status(403).json({ error: message || 'Vetëm admini lejohet.' });
  return false;
}

function isValidPassHash(passHash) {
  const value = String(passHash || '');
  if (!value) return false;
  if (/^scrypt\$[a-f0-9]+\$[a-f0-9]+$/i.test(value)) return true;
  if (/^[a-f0-9]{64}$/i.test(value)) return true;
  return false;
}

function validateImportedUsers(users) {
  for (const u of (users || [])) {
    if (!isValidPassHash(u.passHash)) {
      throw new Error('Invalid passHash for user: ' + String(u.username || 'unknown'));
    }
  }
}

async function restoreImportedUsers(usersData) {
  await waiterRepo.replaceAll(usersData);
}

// Health check — DB connectivity + row counts
router.get('/api/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    const [[{ products }]] = await sequelize.query('SELECT COUNT(*) AS products FROM products');
    const [[{ tables }]]   = await sequelize.query('SELECT COUNT(*) AS tables   FROM tables   WHERE open = true');
    const [[{ archive }]]  = await sequelize.query('SELECT COUNT(*) AS archive  FROM archive_entries');
    const [[{ eod }]]      = await sequelize.query('SELECT COUNT(*) AS eod      FROM eod_reports');
    res.json({ ok: true, db: 'connected', products: Number(products), openTables: Number(tables), archiveEntries: Number(archive), eodReports: Number(eod) });
  } catch (err) {
    res.status(503).json({ ok: false, db: 'error', error: err.message });
  }
});

// Data sync — primary endpoints consumed by the frontend SPA
router.get('/api/version', async (req, res) => {
  try {
    const version = await dataSyncService.getVersion();
    res.json({ version });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/data', async (req, res) => {
  try {
    const snapshot = await dataSyncService.buildSnapshot(req.auth);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/data', async (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Non autenticato' });
  try {
    const body = req.body || {};
    const result = await dataSyncService.applyFullSnapshot(body, req.auth);
    if (result.conflict) {
      return res.status(409).json({ latestVersion: result.latestVersion });
    }
    res.json({ ok: true, version: result.version });
  } catch (err) {
    const details = err && err.errors && err.errors.length
      ? ' | Fields: ' + err.errors.map(e => e.message).join('; ')
      : '';
    console.error('[POST /api/data] ERROR:', err && err.message, details, err && err.stack);
    res.status(500).json({ error: err.message });
  }
});

// Products
router.get('/products',         (req, res) => productCtrl.getAll(req, res));
router.get('/products/:id',     (req, res) => productCtrl.getById(req, res));
router.post('/products',        (req, res) => productCtrl.create(req, res));
router.put('/products/:id',     (req, res) => productCtrl.update(req, res));
router.delete('/products/:id',  (req, res) => productCtrl.delete(req, res));
router.post('/products/import', (req, res) => productCtrl.import(req, res));
router.delete('/products/bulk', (req, res) => productCtrl.deleteBulk(req, res));

// Auth
router.post('/auth/login', (req, res) => authCtrl.login(req, res));
router.get('/auth/session', (req, res) => authCtrl.getSession(req, res));
router.post('/auth/logout', (req, res) => authCtrl.logout(req, res));
router.post('/auth/admin-reset-password', (req, res) => authCtrl.adminResetWaiterPassword(req, res));
router.post('/auth/change-password', (req, res) => authCtrl.changePassword(req, res));

// End-of-day reports
router.get('/eod-reports', async (req, res) => {
  if (!requirePermission(req, res, 'VIEW_DAILY_REPORT', 'Nuk ke leje për raportet ditore.')) return;
  res.json(await eodService.listAll());
});
router.get('/eod-reports/:id', async (req, res) => {
  if (!requirePermission(req, res, 'VIEW_DAILY_REPORT', 'Nuk ke leje për raportet ditore.')) return;
  const report = await eodService.getById(req.params.id);
  if (!report) return res.status(404).json({ error: 'Raporti nuk u gjet' });
  res.json(report);
});
router.post('/eod-reports', async (req, res) => {
  if (!requirePermission(req, res, 'END_OF_DAY', 'Nuk ke leje për mbylljen ditore.')) return;
  const report = req.body || {};
  if (!report.day) return res.status(400).json({ error: 'day required' });
  const saved = await eodService.save(report);
  res.status(201).json(saved);
});

// ── Shifts ─────────────────────────────────────────────────────────────
router.get('/api/shifts', async (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Jo i autentikuar' });
  try { res.json(await shiftService.listAll()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/api/shifts/active', async (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Jo i autentikuar' });
  try { res.json(await shiftService.getActive()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/api/shifts/:id', async (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Jo i autentikuar' });
  try {
    const shift = await shiftService.getById(req.params.id);
    if (!shift) return res.status(404).json({ error: 'Turni nuk u gjet' });
    res.json(shift);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/api/shifts', async (req, res) => {
  if (!requirePermission(req, res, 'MANAGE_SHIFT', 'Nuk ke leje për menaxhimin e turneve.')) return;
  try {
    const shift = await shiftService.open(req.body || {}, req.auth && req.auth.username);
    res.status(201).json(shift);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/api/shifts/:id/close', async (req, res) => {
  if (!requirePermission(req, res, 'MANAGE_SHIFT', 'Nuk ke leje për mbylljen e turnit.')) return;
  try {
    const data  = req.body || {};
    const shift = await shiftService.close(req.params.id, data, req.auth && req.auth.username);
    if (!shift) return res.status(404).json({ error: 'Turni nuk u gjet' });

    // Write the shift's tables into the server archive so every device sees
    // them in real-time — waiter's local archive is never synced otherwise.
    const tables = Array.isArray(data.tables) ? data.tables : [];
    if (tables.length) {
      const day = shift.day || new Date().toISOString().slice(0, 10);
      for (const t of tables) {
        const ts = t.timestamp || (Date.now() + Math.random() * 1000 | 0);
        await archiveRepo.add(day, {
          billNo:    t.billNo    || null,
          tableId:   t.tableId   || null,
          table:     t.table     || t.name  || '',
          total:     Number(t.total    || 0),
          paid:      Number(t.paid     || 0),
          remaining: Number(t.remaining != null ? t.remaining : Math.max(0, Number(t.total || 0) - Number(t.paid || 0))),
          status:    t.status    || 'paid',
          payMethod: t.payMethod || 'cash',
          openedAt:  t.openedAt  || '',
          closedAt:  t.closedAt  || data.closedAt || '',
          timestamp: ts,
          items:     Array.isArray(t.items) ? t.items : [],
          owner:     t.owner     || (req.auth && req.auth.username) || 'admin',
          shiftId:   String(shift.id),
        });
      }
      // Bump the data version so all connected clients reload their archive
      await dataSyncService.bumpVersion();
    }

    res.json(shift);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Schema synchronization (add missing columns, safe — never drops data) ──
router.post('/api/sync-schema', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const syncDatabase = require('./database/sync');
    await syncDatabase();
    await logRepo.add({ time: new Date().toISOString(), action: 'SCHEMA_SYNC', user: req.auth && req.auth.username ? req.auth.username : 'admin', data: {} });
    res.json({ ok: true, message: 'Skema u sinkronizua me sukses. Kolonat e reja u shtuan pa fshirë të dhënat.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Live bills — current open tables snapshot for analytics ─────────────
router.get('/api/live-bills', async (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Jo i autentikuar' });
  try {
    const [tables, orders] = await Promise.all([
      tableRepo.getOpen(),
      orderRepo.getAll()
    ]);
    const bills = tables.map(t => {
      const items = orders.filter(o => o.tid === t.id).map(o => ({
        id: o.id, pid: o.pid, name: o.name, price: Number(o.price || 0),
        qty: o.qty || 1, note: o.note || '',
        paidAmount: Number(o.paidAmount || 0)
      }));
      const total = items.reduce((s, i) => s + i.price * i.qty, 0);
      const paidAmt = Number(t.paid || 0);
      return {
        id: t.id, name: t.name, area: t.area || 'inside',
        owner: t.owner || 'admin', at: t.at || '',
        payMethod: t.payMethod || null,
        total, paid: paidAmt,
        remaining: Math.max(0, total - paidAmt),
        items
      };
    });
    res.json(bills);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Waiters
router.get('/waiters',              (req, res) => authCtrl.getWaiters(req, res));
router.post('/waiters',             (req, res) => authCtrl.createWaiter(req, res));
router.delete('/waiters/:username', (req, res) => authCtrl.deleteWaiter(req, res));

// Tables
router.get('/tables',                     (req, res) => tableCtrl.getAll(req, res));
router.get('/tables/open',                (req, res) => tableCtrl.getOpen(req, res));
router.get('/tables/:id',                 (req, res) => tableCtrl.getById(req, res));
router.post('/tables',                    (req, res) => tableCtrl.create(req, res));
router.put('/tables/:id',                 (req, res) => tableCtrl.update(req, res));
router.get('/tables/:id/orders',          (req, res) => tableCtrl.getOrders(req, res));
router.post('/tables/:id/items',          (req, res) => tableCtrl.addItem(req, res));
router.post('/tables/:id/pay',            (req, res) => tableCtrl.pay(req, res));
router.post('/tables/:id/reset-payment',  (req, res) => tableCtrl.resetPayment(req, res));
router.post('/tables/:id/transfer',       (req, res) => tableCtrl.transfer(req, res));
router.post('/tables/:id/merge',          (req, res) => tableCtrl.merge(req, res));
router.post('/tables/:id/move',           (req, res) => tableCtrl.move(req, res));
router.post('/tables/:id/close',          (req, res) => tableCtrl.close(req, res));
router.post('/tables/:id/close-unpaid',   (req, res) => tableCtrl.closeUnpaid(req, res));
// Orders
router.get('/backups', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try { res.json(backupService.list()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/backups', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const name = await backupService.create();
    res.status(201).json({ ok: true, name });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/backups/delete', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { names } = req.body || {};
  if (!Array.isArray(names)) return res.status(400).json({ error: 'names array required' });
  try { res.json(backupService.deleteMany(names)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/backups/delete', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { names } = req.body || {};
  if (!Array.isArray(names)) return res.status(400).json({ error: 'names array required' });
  try { res.json(backupService.deleteMany(names)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/backups/:name', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    backupService.delete(req.params.name);
    res.json({ ok: true });
  } catch (err) {
    const status = err.message === 'Backup not found' ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

router.post('/backups/:name/restore', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const result = await backupService.restore(req.params.name);
    res.json(result);
  } catch (err) {
    const status = err.message === 'Backup not found' ? 404 : 500;
    res.status(status).json({ error: err.message });
  }
});

// Support export
router.get('/support-export', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const exp = await supportExportService.createExport();
    res.setHeader('Content-Disposition', 'attachment; filename="' + exp.filename + '"');
    res.json(exp.payload);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Full setup export — includes all DB data + full users (with passHash) for cross-machine migration
router.get('/setup-export', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const snapshot = await dataSyncService.buildSnapshot({ role: 'admin', username: 'system' });
    // Include ALL users with passHash so they can be fully restored on import
    const allUsers = (await waiterRepo.getAllIncludingAdmin()).map(u => ({
      username:           u.username,
      passHash:           u.passHash,
      name:               u.name || u.username,
      role:               u.role,
      mustChangePassword: !!u.mustChangePassword,
      createdAt:          u.createdAt
    }));
    const barName = snapshot.settings && snapshot.settings.barName ? snapshot.settings.barName : 'BarPOS';
    const payload = Object.assign({}, snapshot, {
      _type:       'barpos-full-backup',
      _version:    1,
      _exportedAt: new Date().toISOString(),
      _barName:    barName,
      waiters:     allUsers   // override: include passHash for restoration
    });
    const filename = 'BarPOS_Backup_' + new Date().toISOString().slice(0, 10) + '.json';
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.json(payload);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Full setup import — restores DB + users from a previously exported backup file
router.post('/setup-import', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const safetyName = await backupService.create('before-setup-import');
    const body = backupService._normalize(req.body);
    const usersData = Array.isArray(body.waiters) ? body.waiters.filter(w => w && w.passHash) : [];
    validateImportedUsers(usersData);

    body.baseVersion = null;  // force-apply, skip conflict check
    await dataSyncService.applyFullSnapshot(body);

    // Restore users if the backup includes passHash (full backup)
    if (usersData.length) {
      await restoreImportedUsers(usersData);
    }

    // Restore EOD reports
    const eodData = Array.isArray(body.eodReports) ? body.eodReports : [];
    if (eodData.length) await eodService.replaceAll(eodData);

    // Audit log — setup import (note: applyFullSnapshot already logs DATA_SYNC)
    await logRepo.add({ time: new Date().toISOString(), action: 'SETUP_IMPORT', user: req.auth && req.auth.username ? req.auth.username : 'admin', data: { safetyBackup: safetyName, waiters: usersData.length, eodReports: eodData.length } });

    res.json({ ok: true, safetyBackup: safetyName });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// End of Day / Reset
router.post('/end-of-day',  (req, res) => tableCtrl.endOfDay(req, res));
router.post('/full-reset',  (req, res) => tableCtrl.fullReset(req, res));

// ── Auto-save checkpoint ────────────────────────────────────────────
// GET /api/checkpoint/export — download the latest valid checkpoint from DB
router.get('/api/checkpoint/export', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const payload = await autoSaveService.load();
    if (!payload) return res.status(404).json({ error: 'No checkpoint saved yet. Trigger a manual save first.' });
    const barName = (payload.settings && payload.settings.barName) || 'BarPOS';
    const filename = 'BarPOS_Checkpoint_' + new Date().toISOString().slice(0, 10) + '.json';
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.json(payload);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/checkpoint/status — metadata only (no payload)
router.get('/api/checkpoint/status', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try { res.json(await autoSaveService.status()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/checkpoint/save — manually trigger an immediate checkpoint
router.post('/api/checkpoint/save', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await autoSaveService.saveNow();
    res.json(await autoSaveService.status());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Session restore — imports archive, log, unpaid, eodReports from a browser export
router.post('/api/restore-session', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const body = req.body || {};
    const results = {};
    if (body.archive && typeof body.archive === 'object' && Object.keys(body.archive).length) {
      await archiveRepo.setAll(body.archive);
      results.archive = Object.keys(body.archive).length + ' days';
    }
    if (Array.isArray(body.log) && body.log.length) {
      await logRepo.setAll(body.log);
      results.log = body.log.length + ' entries';
    }
    if (Array.isArray(body.unpaid) && body.unpaid.length) {
      await unpaidRepo.setAll(body.unpaid);
      results.unpaid = body.unpaid.length + ' entries';
    }
    if (Array.isArray(body.eodReports) && body.eodReports.length) {
      await eodService.replaceAll(body.eodReports);
      results.eodReports = body.eodReports.length + ' reports';
    }
    // Audit log
    await logRepo.add({ time: new Date().toISOString(), action: 'RESTORE_SESSION', user: req.auth && req.auth.username ? req.auth.username : 'admin', data: results });
    res.json({ ok: true, restored: results });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Fiscalization proxy (easyPos Local API) ─────────────────────────
router.post('/api/fiscalization/invoices', async (req, res) => {
  if (!req.auth) return res.status(401).json({ status: 1, error: 'Not authenticated' });
  try {
    // Accept both { invoice: {...} } (adapter format) and flat payload
    const payload = (req.body && req.body.invoice) ? req.body.invoice : (req.body || {});
    const result  = await fiscalizationService.proxyInvoice(payload);
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 1, error: err.message });
  }
});

router.get('/api/fiscalization/config', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const cfg = await fiscalizationService.getConfig();
    // Never return the auth string; return url + status + source
    res.json({ url: cfg.url, configured: cfg.configured, source: cfg.source || 'db' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/fiscalization/config', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const { url, auth: authStr } = req.body || {};
    await fiscalizationService.saveConfig(url, authStr);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/fiscalization/test', async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const result = await fiscalizationService.testConnection();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});



/* ── HTTP Helpers ─────────────────────────────────────────────────── */

function readBody(req) {
  const maxBodyBytes = Number(process.env.BARPOS_MAX_BODY_BYTES || (10 * 1024 * 1024));
  return new Promise((resolve, reject) => {
    let body = '';
    let totalBytes = 0;
    req.on('data', chunk => {
      totalBytes += chunk.length;
      if (totalBytes > maxBodyBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        req.destroy(err);
        return;
      }
      body += chunk;
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function parseJsonBody(raw) {
  if (!raw || !String(raw).trim()) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    const e = new Error('Invalid JSON body');
    e.statusCode = 400;
    throw e;
  }
}

/** Wrap raw Node res with convenience methods */
function wrapResponse(res) {
  res.json = function (data) {
    const json = JSON.stringify(data);
    res.writeHead(res._statusCode || 200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache'
    });
    res.end(json);
  };
  res.status = function (code) {
    res._statusCode = code;
    return res;
  };
  return res;
}

/* ── Server ───────────────────────────────────────────────────────── */

const server = http.createServer(async (req, res) => {
  wrapResponse(res);
  req.auth = sessionAuth.readSessionFromRequest(req);

  // ── API routes ─────────────────────────────────────────────────
  const match = router.match(req.method, req.url);
  if (match) {
    try {
      req.params = match.params;
      // Parse JSON body for POST/PUT/DELETE
      if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
        const raw = await readBody(req);
        req.body = parseJsonBody(raw);
      } else {
        req.body = {};
      }
      await match.handler(req, res);
    } catch (err) {
      if (err && err.statusCode) {
        res.status(err.statusCode).json({ error: err.message || 'Request error' });
        return;
      }
      console.error('API error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
    return;
  }

  // ── Static file serving ────────────────────────────────────────
  let filePath = path.join(PUBLIC, req.url === '/' ? 'index.html' : req.url);
  filePath = path.normalize(filePath);

  // Security: prevent directory traversal
  if (!filePath.startsWith(PUBLIC)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext  = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  const base = path.basename(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const headers = { 'Content-Type': mime };

    if (base === 'service-worker.js' || base === 'manifest.json') {
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    } else if (ext === '.html') {
      headers['Cache-Control'] = 'no-cache';
    } else {
      headers['Cache-Control'] = 'public, max-age=86400';
    }

    res.writeHead(200, headers);
    res.end(data);
  });
});

/* ── Port conflict handling ───────────────────────────────────────── */

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n  Port ${PORT} is in use. Attempting cleanup...`);
    const { execSync } = require('child_process');
    try {
      if (process.platform === 'win32') {
        const out = execSync(`netstat -aon | findstr ":${PORT} " | findstr "LISTENING"`, { encoding: 'utf8' });
        const pids = [...new Set(out.trim().split('\n').map(l => l.trim().split(/\s+/).pop()).filter(Boolean))];
        pids.forEach(pid => { try { execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' }); } catch(e) {} });
      } else {
        execSync(`lsof -ti:${PORT} | xargs kill -9`, { stdio: 'ignore' });
      }
    } catch (e) { /* nothing to kill */ }
    setTimeout(() => { server.listen(PORT); }, 1000);
  } else {
    console.error('[BarPOS] Server error:', err);
    // Don't exit — the supervisor will restart if needed; log and stay up
  }
});

syncDatabase().then(() => {
  autoSaveService.start();
  server.listen(PORT, () => {
    console.log(`\n  ┌───────────────────────────────────────┐`);
    console.log(`  │  Bar POS running at http://localhost:${PORT} │`);
    console.log(`  │  Database: PostgreSQL (Sequelize)       │`);
    console.log(`  │  Press Ctrl+C to stop                  │`);
    console.log(`  └───────────────────────────────────────┘\n`);
  });
}).catch(err => {
  console.error('Failed to connect to database:', err.message);
  process.exit(1);
});
