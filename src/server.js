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

const Router           = require('./utils/Router');
const JsonDatabase     = require('./database/JsonDatabase');

// Repositories
const ProductRepository  = require('./repositories/ProductRepository');
const TableRepository    = require('./repositories/TableRepository');
const OrderRepository    = require('./repositories/OrderRepository');
const ArchiveRepository  = require('./repositories/ArchiveRepository');
const LogRepository      = require('./repositories/LogRepository');
const UnpaidRepository   = require('./repositories/UnpaidRepository');
const EncryptedWaiterRepository = require('./repositories/EncryptedWaiterRepository');

// Services
const ProductService = require('./services/ProductService');
const TableService   = require('./services/TableService');
const AuthService    = require('./services/AuthService');
const SyncService    = require('./services/SyncService');
const DailyTimelineService = require('./services/DailyTimelineService');

// Controllers
const ProductController = require('./controllers/ProductController');
const TableController   = require('./controllers/TableController');
const AuthController    = require('./controllers/AuthController');
const SyncController    = require('./controllers/SyncController');

/* ── Configuration ────────────────────────────────────────────────── */

const PORT      = 3000;
const ROOT      = path.join(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'data', 'database.json');
const TIMELINE_DIR = path.join(ROOT, 'data', 'daily-reports');
const PUBLIC    = path.join(ROOT, 'public');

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

const db = new JsonDatabase(DATA_FILE);
db.load();

// Migrate from old data.json if database.json is empty
migrateOldData(db);

const productRepo  = new ProductRepository(db);
const tableRepo    = new TableRepository(db);
const orderRepo    = new OrderRepository(db);
const archiveRepo  = new ArchiveRepository(db);
const logRepo      = new LogRepository(db);
const unpaidRepo   = new UnpaidRepository(db);
const waiterRepo   = new EncryptedWaiterRepository();

const productService = new ProductService(productRepo, logRepo);
const tableService   = new TableService(tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo);
const authService    = new AuthService(waiterRepo, db);
const syncService    = new SyncService(db);
const timelineService = new DailyTimelineService(TIMELINE_DIR);

const productCtrl = new ProductController(productService);
const tableCtrl   = new TableController(tableService);
const authCtrl    = new AuthController(authService);
const syncCtrl    = new SyncController(syncService, db);

/* ── Routing ──────────────────────────────────────────────────────── */

const router = new Router();
// Password change endpoints (must be after router is initialized)
router.post('/auth/admin-reset-password', (req, res) => authCtrl.adminResetWaiterPassword(req, res));
router.post('/auth/change-password', (req, res) => {
  // If admin, require currentPassword; if waiter, require username and newPassword
  if (req.body.currentPassword) {
    return authCtrl.changeAdminPassword(req, res);
  } else {
    return authCtrl.forceOrWaiterChangePassword(req, res);
  }
});

// Sync (backward-compatible client endpoints)
router.get('/api/version', (req, res) => syncCtrl.getVersion(req, res));
router.get('/api/data',    (req, res) => syncCtrl.getData(req, res));
router.post('/api/data',   (req, res) => syncCtrl.setData(req, res));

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
router.post('/auth/change-password', (req, res) => authCtrl.changePassword(req, res));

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
router.post('/tables/:id/close',          (req, res) => tableCtrl.close(req, res));
router.post('/tables/:id/close-unpaid',   (req, res) => tableCtrl.closeUnpaid(req, res));
router.get('/tables/:id/total',           (req, res) => tableCtrl.getTotal(req, res));

// Orders
router.put('/orders/:id/qty',   (req, res) => tableCtrl.changeQty(req, res));
router.delete('/orders/:id',    (req, res) => tableCtrl.removeItem(req, res));

// Archive / Logs / Stats
router.get('/archive',      (req, res) => tableCtrl.getArchive(req, res));
router.get('/archive/days',  (req, res) => tableCtrl.getArchiveDays(req, res));
router.get('/archive/:day',  (req, res) => tableCtrl.getArchiveByDay(req, res));
router.get('/unpaid',        (req, res) => tableCtrl.getUnpaid(req, res));
router.post('/unpaid/:id/resolve', (req, res) => tableCtrl.resolveUnpaid(req, res));
router.get('/stats/daily',   (req, res) => tableCtrl.getDailyStats(req, res));
router.get('/logs',           (req, res) => tableCtrl.getLogs(req, res));

// End of Day / Reset
router.post('/end-of-day',  (req, res) => tableCtrl.endOfDay(req, res));
router.post('/full-reset',  (req, res) => tableCtrl.fullReset(req, res));

// Backups
router.get('/backups', (req, res) => { res.json(db.listBackups()); });
router.post('/backups/:name/restore', (req, res) => {
  const ok = db.restoreBackup(req.params.name);
  if (!ok) return res.status(404).json({ error: 'Backup not found or invalid' });
  res.json({ ok: true });
});

// Daily Timeline (one JSON file per day)
router.post('/timeline/daily', (req, res) => {
  try {
    const saved = timelineService.upsertDay(req.body || {});
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
router.get('/timeline/:year', (req, res) => {
  const data = timelineService.listYear(req.params.year);
  res.json(data);
});

/* ── HTTP Helpers ─────────────────────────────────────────────────── */

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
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

  // ── API routes ─────────────────────────────────────────────────
  const match = router.match(req.method, req.url);
  if (match) {
    try {
      req.params = match.params;
      // Parse JSON body for POST/PUT/DELETE
      if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
        const raw = await readBody(req);
        try { req.body = JSON.parse(raw); } catch { req.body = {}; }
      } else {
        req.body = {};
      }
      await match.handler(req, res);
    } catch (err) {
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

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
});

/* ── Port conflict handling ───────────────────────────────────────── */

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n  Port ${PORT} is in use. Freeing...`);
    const { execSync } = require('child_process');
    try {
      if (process.platform === 'win32') {
        const out = execSync(`netstat -aon | findstr ":${PORT} " | findstr "LISTENING"`, { encoding: 'utf8' });
        const pids = [...new Set(out.trim().split('\n').map(l => l.trim().split(/\s+/).pop()))];
        pids.forEach(pid => { try { execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' }); } catch(e) {} });
      } else {
        execSync(`lsof -ti:${PORT} | xargs kill -9`, { stdio: 'ignore' });
      }
    } catch (e) { /* nothing to kill */ }
    setTimeout(() => { server.listen(PORT); }, 500);
  } else {
    console.error(err);
    process.exit(1);
  }
});

server.listen(PORT, () => {
  console.log(`\n  ┌───────────────────────────────────────┐`);
  console.log(`  │  Bar POS running at http://localhost:${PORT} │`);
  console.log(`  │  Database: data/database.json          │`);
  console.log(`  │  Press Ctrl+C to stop                  │`);
  console.log(`  └───────────────────────────────────────┘\n`);
});

/* ── Migration from old data.json ─────────────────────────────────── */

function migrateOldData(db) {
  const oldFile = path.join(ROOT, 'data.json');
  if (!fs.existsSync(oldFile)) return;

  const products = db.getCollection('products');
  if (products && products.length > 0) return; // already migrated

  try {
    const raw = fs.readFileSync(oldFile, 'utf8');
    const old = JSON.parse(raw);
    if (old.state) {
      db.setMultiple({
        products: old.state.products || [],
        tables: old.state.tables || [],
        orders: old.state.orders || [],
        archive: old.archive || {},
        logs: old.log || [],
        unpaid: old.unpaid || [],
        waiters: old.waiters || [],
        counters: {
          nextTableId: old.state.ntid || 1,
          nextOrderId: old.state.noid || 1,
          nextProductId: old.state.npid || 30,
          nextBillId: old.state.nbid || 1
        }
      });
      console.log('  ✓ Migrated data from old data.json');
    }
  } catch (err) {
    console.warn('  Warning: Could not migrate old data.json:', err.message);
  }
}
