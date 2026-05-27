# BarPOS PostgreSQL Migration Progress

## ✅ Completed

### Infrastructure
- PostgreSQL@18 installed and running via `brew services`
- Database `barpos` and user `barpos_user` created
- `npm install sequelize pg pg-hstore dotenv` complete
- `src/database/sequelize.js` — Sequelize connection with dotenv
- `src/database/sync.js` — syncs all models with `sequelize.sync({ alter: true })`

### Models (all correct schemas)
- `src/models/Table.js` — name, open, paid, at, owner, payMethod, area, capacity
- `src/models/Order.js` — tid, pid, name, price, qty
- `src/models/Product.js` — name, cat, price, trackInventory
- `src/models/User.js` — username, passHash, name, role, mustChangePassword, createdAt
- `src/models/Settings.js` — adminPassHash, barName, inventoryEnabled, mapLocked, restoreContext, version
- `src/models/ArchiveEntry.js`, `Log.js`, `Unpaid.js`, `DailyReport.js`, `EodReport.js`

### Repositories (all Sequelize, no JSON)
- `ProductRepository`, `TableRepository`, `OrderRepository`
- `ArchiveRepository`, `LogRepository`, `UnpaidRepository`
- `WaiterRepository` — fixed: getAll returns all non-admin roles, no role filter on login

### Services
- `ProductService`, `TableService` — fully async Sequelize
- `AuthService` — fully async, createWaiter passes name field
- `DailyTimelineService` — Sequelize upsert + listYear
- `EodService` — Sequelize listAll / getById / save / replaceAll
- `SupportExportService` — reads from Sequelize models for data summary
- `DataSyncService` — builds full `/api/data` snapshot from PostgreSQL

### Controllers
- `ProductController`, `TableController`, `AuthController` — all async

### Server
- `src/server.js` — clean, no JSON imports, DB sync on startup
- `GET /api/version` — returns current sync version from Settings
- `GET /api/data` — returns permission-scoped full snapshot
- `POST /api/data` — currently saves only `settings` portion, bumps version

### Deleted dead files
- `src/services/SyncService.js`
- `src/services/SyncMergeService.js`
- `src/services/ScopedSyncService.js`
- `src/controllers/SyncController.js`
- `src/repositories/EncryptedWaiterRepository.js`
- `src/database/JsonDatabase.js`

---

## ❌ Remaining Issues

### Critical — POST /api/data ignores full state
The frontend's `saveToFile()` POSTs the **entire application state** (tables, orders, products,
archive, log, unpaid, waiters, eodReports, settings) to `POST /api/data`.
The current handler only saves `body.settings` — all tables, orders, products, archive, log,
unpaid changes from the client are silently discarded.
**Fix needed:** `DataSyncService` must implement a full state-sync method that persists every
collection to its SQL table and handles version conflict detection (409 if client `baseVersion`
doesn't match server version).

### Bug — SupportExportService._runtimeMeta() crashes
`this._dataFile` is referenced in `_runtimeMeta()` but never set in the constructor.
Calling `GET /support-export` (if that route exists) will throw `TypeError: cannot read _dataFile of undefined`.
**Fix:** Remove `database: fileState(this._dataFile)` line (the JSON database no longer exists).

### Minor — DailyTimelineService duplicate export
`module.exports = DailyTimelineService;` appears twice (lines 44 and 46).
**Fix:** Remove the duplicate line.

### Cleanup — Unused placeholder models creating empty tables
`OrderItem.js`, `Payment.js`, `Inventory.js` are required in `sync.js` but have no repositories
or services using them. They create empty tables in PostgreSQL on every startup.
**Fix:** Either remove them from `sync.js` (and delete the model files) if not planned,
or keep them if fiscalization/inventory features will use them.

### Minor — SupportExportService counts only waiters, not all staff
`User.count({ where: { role: 'waiter' } })` misses managers, bartenders, etc.
**Fix:** Change to `User.count({ where: { role: { [Op.ne]: 'admin' } } })`
