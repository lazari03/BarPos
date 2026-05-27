# BarPOS Architecture Analysis

**Date:** May 11, 2026  
**Scope:** Complete codebase analysis with focus on financial safety, transaction integrity, and production hardening readiness

---

## Executive Summary

BarPOS implements a **layered architecture** with explicit separation of concerns using the **Repository Pattern**, **Service Layer Pattern**, and **Dependency Injection**. The system uses Node.js with PostgreSQL/Sequelize for data persistence and custom HTTP routing. The architecture is designed for multi-user POS operations with role-based access control and transaction tracking.

**Current State:** Architecture is fundamentally sound for SOLID principles. Request flow is clean and predictable. However, transaction boundaries lack atomicity in critical money-flow operations, and infrastructure code has gaps in error handling and consistency validation.

---

## 1. Folder Structure Analysis

### Current Organization

```
src/
├── controllers/          # HTTP request handlers (3 controllers)
│   ├── TableController.js
│   ├── ProductController.js
│   └── AuthController.js
├── services/            # Business logic (9 services)
│   ├── TableService.js
│   ├── ProductService.js
│   ├── AuthService.js
│   ├── DataSyncService.js        (state sync/versioning)
│   ├── BackupService.js          (restore/import)
│   ├── EodService.js             (end-of-day reporting)
│   ├── FiscalizationService.js   (tax compliance proxy)
│   ├── SupportExportService.js
│   └── DailyTimelineService.js
├── repositories/        # Data access (8 repositories)
│   ├── TableRepository.js
│   ├── OrderRepository.js
│   ├── ProductRepository.js
│   ├── ArchiveRepository.js      (closed orders snapshot)
│   ├── LogRepository.js          (audit trail)
│   ├── UnpaidRepository.js       (outstanding balances)
│   ├── WaiterRepository.js
│   └── InventoryRepository.js    (stock tracking - recent addition)
├── models/              # Data models (14 models)
│   ├── Table.js, Order.js, Product.js, User.js
│   ├── ArchiveEntry.js, Log.js, Unpaid.js, EodReport.js
│   ├── Inventory.js, DailyReport.js
│   ├── OrderItem.js, Payment.js, Settings.js
│   └── Roles.js         (permission constants)
├── middleware/          # EMPTY (no middleware layer)
├── database/
│   ├── sequelize.js     (Sequelize instance config)
│   └── sync.js          (model sync on startup)
├── utils/
│   ├── Router.js        (custom HTTP router)
│   ├── SessionAuth.js   (JWT-like session tokens)
│   └── SecretFile.js    (load/create session secret)
└── server.js            # Main HTTP server + DI root

public/                 # Static SPA frontend
data/                   # Database + runtime files
```

### Assessment

✅ **Good:** Clear separation of concerns; each layer has a single responsibility.  
✅ **Good:** Repository pattern isolates data access; easy to test and swap implementations.  
⚠️ **Gap:** No middleware layer (not using Express middleware model); auth checks are inline in route handlers.  
⚠️ **Gap:** No explicit error-handling middleware or centralized error transformation.  
⚠️ **Gap:** No utils/validators for input schema validation before reaching service layer.

---

## 2. Server Composition & Initialization

### Dependency Injection Pattern (server.js lines 61–88)

**Root Composition Location:** `src/server.js` — all objects instantiated and wired together before server starts.

```javascript
// Repositories
const productRepo   = new ProductRepository();
const tableRepo     = new TableRepository();
const orderRepo     = new OrderRepository();
const archiveRepo   = new ArchiveRepository();
const logRepo       = new LogRepository();
const unpaidRepo    = new UnpaidRepository();
const waiterRepo    = new WaiterRepository();
const inventoryRepo = new InventoryRepository(); // Recent: inventory wiring complete

// Services depend on Repositories
const productService = new ProductService(productRepo, logRepo);
const tableService   = new TableService(
  tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo, inventoryRepo
);
const authService  = new AuthService(waiterRepo);
const dataSyncService = new DataSyncService({
  productRepo, tableRepo, orderRepo, archiveRepo, logRepo, unpaidRepo, waiterRepo, eodService
});
const backupService = new BackupService({ dataSyncService, waiterRepo, eodService });

// Controllers depend on Services
const productCtrl = new ProductController(productService);
const tableCtrl   = new TableController(tableService);
const authCtrl    = new AuthController(authService, sessionAuth);
```

### HTTP Server Lifecycle

1. **Initialization (server.js)**
   - Database synced via `syncDatabase()` (calls `src/database/sync.js`)
   - SessionAuth instance created with loaded/generated secret
   - All repositories, services, controllers instantiated
   - Router configured with all routes

2. **Request Handling (server.js lines 685–725)**
   ```javascript
   const server = http.createServer(async (req, res) => {
     wrapResponse(res);  // Add .json(), .status() helpers
     req.auth = sessionAuth.readSessionFromRequest(req);  // Session parsing
     
     const match = router.match(req.method, req.url);
     if (match) {
       req.params = match.params;
       if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
         const raw = await readBody(req);  // Read body with 10MB limit
         req.body = parseJsonBody(raw);   // Parse JSON with 400 on error
       }
       await match.handler(req, res);  // Invoke matched route handler
     } else {
       // Static file serving (with directory traversal protection)
     }
   });
   ```

3. **Port Conflict Resolution**
   - `BARPOS_AUTO_KILL_PORT=1` env var gates automatic port cleanup
   - On EADDRINUSE, kills existing process via `lsof -ti` (Unix) or `netstat` (Windows)
   - Retries server listen after 500ms

### Assessment

✅ **Good:** Single composition root at startup; all dependencies explicit.  
✅ **Good:** Request lifecycle is clean: auth → routing → body parsing → handler → response.  
✅ **Good:** Body size limit enforced (default 10MB, configurable via `BARPOS_MAX_BODY_BYTES`).  
✅ **Good:** Malformed JSON returns 400 immediately.  
⚠️ **Gap:** No global error handler for async errors in route handlers; relies on per-route try/catch.  
⚠️ **Gap:** Auth middleware is inline (`req.auth = sessionAuth.readSessionFromRequest(req)`) rather than expressed as chainable middleware.  
⚠️ **Gap:** Route-level permission checks (`requirePermission`, `requireAdmin`) are not centralized; duplicated logic in many handlers.

---

## 3. Design Patterns Identified

### A. Repository Pattern (Primary Data Abstraction)

**Implementation:** Each entity has a Repository class that wraps Sequelize model access.

**Example: TableRepository.js**
```javascript
class TableRepository {
  async getAll(options = {}) { return await Table.findAll(options); }
  async getOpen(options = {}) { return await Table.findAll({ where: { open: true }, ...options }); }
  async getById(id, options = {}) { return await Table.findByPk(id, options); }
  async create(table, options = {}) { return await Table.create(table, options); }
  async update(id, fields, options = {}) { /* ... */ }
  async delete(id, options = {}) { /* ... */ }
  async setAll(tables, options = {}) { /* bulk replace */ }
}
```

**Purpose:**
- Isolates Sequelize from business logic
- Enables testability (can mock repositories)
- All write operations accept `options` param for transaction context

**Strengths:**
- Options parameter allows transaction passing: `repo.update(id, fields, { transaction })`
- Supports both single operations and bulk operations (`setAll`)

**Gaps:**
- Not all repositories fully leverage transaction-awareness (query methods don't always accept options)
- No query builder abstraction; raw Sequelize queries in DataSyncService (`sequelize.query()`)

---

### B. Service Layer (Business Logic Orchestration)

**Implementation:** Services coordinate repositories, models, and cross-domain logic.

**Example: TableService.js (lines 1–50)**
```javascript
class TableService {
  constructor(tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo, inventoryRepo) {
    this._tables = tableRepo;
    this._orders = orderRepo;
    this._archive = archiveRepo;
    this._unpaid = unpaidRepo;
    this._logs = logRepo;
    this._inventory = inventoryRepo;  // Injected for stock tracking
  }

  async createTable(data) {
    const table = await this._tables.create({ name: data.name, open: true, ...data });
    await this._logs.add({ action: 'TABLE_OPEN', ... });  // Audit trail
    return table;
  }

  async _decrementInventory(productId, qty) {
    if (!await this._isInventoryEnabled()) return;
    if (!await this._shouldTrack(productId)) return;
    const inv = await this._inventory.getByProductId(productId);
    // Update stock ledger
  }
}
```

**Pattern:**
- Each service encapsulates one business domain
- Repositories injected in constructor
- Crosscutting concerns (audit logging) handled at service layer

**Strengths:**
- Clear separation of domain logic from HTTP concerns
- Inventory tracking wired through DI (recent phase 5 completion)
- Logging centralized in service operations

**Gaps:**
- No transaction management at service level; financial operations (closeTable, mergeTables) lack atomic boundaries
- No input validation before mutation (validation happens in controller, but loosely)
- Money-flow operations not wrapped in `sequelize.transaction()`

---

### C. Controller Layer (HTTP Request Binding)

**Implementation:** Controllers map HTTP requests to service operations.

**Example: TableController.js (lines 1–80)**
```javascript
class TableController {
  constructor(service) { this._service = service; }

  _role(req) { return req.auth && req.auth.role ? req.auth.role : ''; }

  _requirePermission(req, res, permission, message) {
    const role = this._role(req);
    if (role && hasPermission(role, permission)) return true;
    res.status(403).json({ error: message });
    return false;
  }

  async getOpen(req, res) {
    res.json(this._visibleTables(req, await this._service.getOpenTables()));
  }

  async close(req, res) {
    if (!this._requirePermission(req, res, 'CLOSE_TABLE')) return;
    const tableId = parseInt(req.params.id);
    const result = await this._service.closeTable(tableId, this._actor(req));
    if (!result) return res.status(404).json({ error: 'Table not found' });
    res.json(result);
  }
}
```

**Pattern:**
- Thin controllers; minimal logic
- Auth/permission checks before service call
- Service-level errors propagated to HTTP response

**Strengths:**
- Request/response binding is explicit
- Role-based filtering applied at controller level (e.g., `_visibleTables`)

**Gaps:**
- Permission logic duplicated across controllers (no middleware extraction)
- Loose error classification (all errors → 500 or specific status depends on handler)
- No input schema validation before passing to service

---

### D. Roles & Permission Model

**Implementation:** `src/models/Roles.js`

```javascript
const Roles = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  WAITER: 'waiter'
};

function hasPermission(role, permission) {
  const perms = {
    admin: [/* all */],
    manager: ['VIEW_ALL_TABLES', 'CLOSE_TABLE', 'END_OF_DAY', ...],
    waiter: ['VIEW_OWN_TABLES', 'ADD_ITEM', 'VIEW_DAILY_REPORT', ...]
  };
  return (perms[role] || []).includes(permission);
}
```

**Strengths:**
- Declarative permission system
- Role-based access control (RBAC) at all critical endpoints

**Gaps:**
- Permission checks are in route handlers and controller methods (not centralized)
- No permission caching or performance optimization
- Hard-coded permission mappings (not database-driven)

---

### E. Session Authentication Pattern

**Implementation:** `src/utils/SessionAuth.js` — custom JWT-like tokens

```javascript
class SessionAuth {
  createSession(user) {
    const payload = { user: { username, name, role }, exp: Date.now() + 12h };
    const payloadPart = base64urlEncode(JSON.stringify(payload));
    return payloadPart + '.' + sign(payloadPart);  // JWT structure
  }

  verifySession(token) {
    // Time-safe comparison, expiry check, etc.
    return payload.user;  // or null if invalid/expired
  }
}
```

**Strengths:**
- Custom implementation avoids dependency on external JWT libraries
- Time-safe comparison prevents timing attacks
- Stateless tokens (can scale horizontally)

**Gaps:**
- Session stored in cookie; no refresh token mechanism
- Token revocation not possible (stateless) — logged-out user's token still valid until expiry
- No token versioning for security invalidation

---

### F. Data Sync & Versioning Pattern

**Implementation:** `src/services/DataSyncService.js` — Frontend/Backend state reconciliation

```javascript
async buildSnapshot(auth) {
  // Query all collections and return current state snapshot
  return { 
    version: Date.now(),  // Timestamp-based versioning
    tables: [...],
    orders: [...],
    products: [...],
    inventory: [...],  // Recent: added in phase 5
    eodReports: [...],
    settings: {...}
  };
}

async applyFullSnapshot(body, auth) {
  // Check version conflict: if baseVersion < server version, reject with 409
  if (body.baseVersion && body.baseVersion < this._serverVersion) {
    return { conflict: true, latestVersion: this._serverVersion };
  }
  // Otherwise apply full state reset in transaction
  await sequelize.transaction(async (trx) => {
    await Table.destroy({ where: {}, transaction: trx });
    await Table.bulkCreate(body.tables, { transaction: trx });
    // ... other collections
  });
}
```

**Pattern:**
- Frontend holds current version; sends full state + version to server
- Server compares versions and either accepts or rejects with 409 Conflict
- On accept, atomically replaces all collections

**Strengths:**
- Prevents stale writes (version conflict detection)
- Full state sync is transactional
- Role-aware filtering on GET /api/data (waiters see only own tables)

**Gaps:**
- Version is timestamp-based; can clash if operations happen rapidly
- Full state replacement is destructive; no merge logic for concurrent edits
- Inventory recently added to sync but may have sync gaps in edge cases

---

## 4. Request Flow (HTTP → Service → Repository → Model)

### Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│ HTTP Request (GET /tables/1/orders)                                     │
└────────────────────────┬────────────────────────────────────────────────┘
                         │
                         ▼
        ┌────────────────────────────────────────┐
        │ server.js: http.createServer           │
        │ - wrapResponse(res)                    │
        │ - req.auth = sessionAuth.verify()      │
        │ - router.match(method, url)            │
        └────────────┬───────────────────────────┘
                     │ Match: TableController.getOrders
                     ▼
        ┌────────────────────────────────────────┐
        │ TableController.getOrders(req, res)    │
        │ - _canViewTable(req, table)            │
        │ - requirePermission() check            │
        └────────────┬───────────────────────────┘
                     │ Call: tableService.getTable(id)
                     ▼
        ┌────────────────────────────────────────┐
        │ TableService.getTable(id)              │
        │ - this._tables = tableRepo             │
        │ - return tableRepo.getById(id)         │
        └────────────┬───────────────────────────┘
                     │ Query via: Table.findByPk(id)
                     ▼
        ┌────────────────────────────────────────┐
        │ TableRepository.getById(id, options)   │
        │ - Table.findByPk(id, options)          │
        │ - Return Sequelize instance            │
        └────────────┬───────────────────────────┘
                     │ Query: SELECT * FROM tables WHERE id = ?
                     ▼
        ┌────────────────────────────────────────┐
        │ PostgreSQL (via Sequelize)             │
        │ - Return row if found                  │
        └────────────┬───────────────────────────┘
                     │ Result: Table object or null
                     ▼
        ┌────────────────────────────────────────┐
        │ TableController.getOrders result       │
        │ - res.json(table.orders || [])         │
        │ - 200 JSON response                    │
        └────────────────────────────────────────┘
```

### Example: Money-Flow Operation (POST /tables/:id/close) — **Problem Case**

```
Request: POST /tables/123/close { user: "john" }

┌──────────────────────────────────────────────────────────────┐
│ TableController.close()                                      │
│ - Check permission: hasPermission('manager', 'CLOSE_TABLE')  │
│ - Call: tableService.closeTable(123, 'john')                 │
└──────────────────────┬───────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────┐
│ TableService.closeTable()                                    │ ⚠️ NOT IN TRANSACTION
│                                                               │
│ Step 1: await this._tables.update(123, {open: false})        │
│         ✓ Table marked closed                                │
│                                                               │
│ Step 2: await this._archive.add({...closed orders...})       │
│         ✓ Orders archived (snapshot)                         │
│                                                               │
│ Step 3: await this._orders.deleteAll({tid: 123})             │
│         ✓ Orders deleted from live table                     │
│                                                               │
│ Step 4: await this._unpaid.add({...if unpaid...})            │
│         ✓ Unpaid entries created if needed                   │
│                                                               │
│ ⚠️ CRASH HERE → Database now corrupted!                      │
│    - Table shows closed                                       │
│    - Some orders in archive, some not                        │
│    - Unpaid entries may be incomplete                        │
└──────────────────────────────────────────────────────────────┘
```

**Problem:** No transaction wrapper. If crash occurs between steps, data consistency breaks.

**Current Code (TableService.js lines 180–195):**
```javascript
async closeTable(id, user) {
  const table = await this._tables.getById(id);
  if (!table || !table.open) return null;
  
  await this._tables.update(id, { open: false });  // Step 1: Exposed
  await this._archive.add({ ...table data... });    // Step 2: Exposed
  await this._orders.deleteAll({ tid: id });        // Step 3: Exposed
  
  await this._logs.add({ action: 'TABLE_CLOSE', ... });
  return await this._tables.getById(id);
}
```

---

## 5. Authentication & Authorization Layers

### Session Auth Flow

1. **Login (POST /auth/login)**
   ```javascript
   // AuthController.login()
   const user = await authService.authenticate(username, passHash);
   if (!user) return res.status(401).json({ error: 'Invalid credentials' });
   
   const session = sessionAuth.createSession(user);
   res.setHeader('Set-Cookie', `barpos_session=${session}; HttpOnly; SameSite=Lax`);
   res.json({ user });
   ```

2. **Request Auth Header**
   ```javascript
   // server.js: req.auth = sessionAuth.readSessionFromRequest(req);
   readSessionFromRequest(req) {
     const cookie = (req.headers.cookie || '').split(';')
       .find(c => c.includes('barpos_session='));
     if (!cookie) return null;
     const token = cookie.split('=')[1];
     return this.verifySession(token);
   }
   ```

3. **Verification**
   ```javascript
   verifySession(token) {
     if (!token) return null;
     const [payloadPart, signature] = token.split('.');
     const expected = this._sign(payloadPart);
     if (!timingSafeEqual(signature, expected)) return null;  // Timing-safe comparison
     const payload = JSON.parse(base64urlDecode(payloadPart));
     if (payload.exp < Date.now()) return null;  // Expired
     return payload.user;  // { username, role, name }
   }
   ```

### Authorization (Role-Based Access Control)

**Pattern:** Inline checks in route handlers and controller methods

```javascript
function requirePermission(req, res, permission, message) {
  if (req.auth && hasPermission(req.auth.role, permission)) return true;
  res.status(403).json({ error: message });
  return false;
}

// Usage in route handler:
router.post('/tables/:id/close', (req, res) => tableCtrl.close(req, res));

// Usage in controller:
async close(req, res) {
  if (!this._requirePermission(req, res, 'CLOSE_TABLE')) return;
  // ... proceed
}
```

### Permission Matrix (Roles.js)

```javascript
hasPermission(role, permission) {
  const perms = {
    admin: [
      'VIEW_ALL_TABLES', 'CREATE_TABLE', 'CLOSE_TABLE', 'MERGE_TABLES',
      'MOVE_TABLE', 'END_OF_DAY', 'VIEW_DAILY_REPORT', 'MANAGE_USERS',
      'MANAGE_PRODUCTS', 'VIEW_LOGS', ...
    ],
    manager: [
      'VIEW_ALL_TABLES', 'CLOSE_TABLE', 'MERGE_TABLES', 'END_OF_DAY',
      'VIEW_DAILY_REPORT', 'VIEW_LOGS', ...
    ],
    waiter: [
      'VIEW_OWN_TABLES', 'ADD_ITEM', 'REMOVE_ITEM', 'PAY_TABLE',
      'VIEW_DAILY_REPORT', ...
    ]
  };
  return (perms[role] || []).includes(permission);
}
```

### Assessment

✅ **Good:** Session tokens are stateless (can scale).  
✅ **Good:** Time-safe comparison prevents timing attacks.  
✅ **Good:** Role-based access control enforced at all critical endpoints.  
⚠️ **Gap:** No permission middleware; checks are repeated in many handlers.  
⚠️ **Gap:** Token revocation not possible (stateless); logged-out users' tokens valid until expiry.  
⚠️ **Gap:** Auth layer has no API key support for machine-to-machine access.  
⚠️ **Gap:** No audit trail for failed auth attempts (logged, but not queryable).

---

## 6. Transaction Boundaries & Financial Safety

### Current State: **CRITICAL GAPS**

#### A. Money-Flow Operations (Currently NOT Transactional)

**Affected operations:**
- `TableService.closeTable()` — Table + Orders + Archive + Unpaid (4-step operation)
- `TableService.closeTableUnpaid()` — Mark unpaid without deleting orders
- `TableService.mergeTables()` — Update multiple tables + orders
- `TableService.moveTable()` — Transfer orders between tables
- `TableService.endOfDay()` — Close all open tables + generate EOD report

**Example: closeTable() vulnerability**

```javascript
// Current code (NOT transactional):
async closeTable(id, user) {
  await this._tables.update(id, { open: false });     // 1. Table closed
  await this._archive.add({ ...data... });            // 2. Orders archived
  await this._orders.deleteAll({ tid: id });          // 3. Orders deleted
  // ⚠️ CRASH HERE: Step 3 or 4 incomplete
  await this._logs.add({ action: 'TABLE_CLOSE', ... });
  return await this._tables.getById(id);
}
```

**Problem:** If crash/DB connection loss occurs between steps, data consistency breaks:
- Table shows closed but orders still exist (or vice versa)
- Archive incomplete (partial rows)
- Money counts become unreliable (EOD reports incorrect)

#### B. Restore/Import Atomicity (Partially Mitigated)

**Location:** `src/server.js` lines 430–455 and `BackupService.restore()`

**Current Flow:**
```javascript
router.post('/setup-import', async (req, res) => {
  const safetyName = await backupService.create('before-setup-import');  // 1. Safety backup
  const body = backupService._normalize(req.body);
  await dataSyncService.applyFullSnapshot(body);  // 2. Apply snapshot (TRANSACTIONAL ✓)
  if (usersData.length) {
    await restoreImportedUsers(usersData);  // 3. Restore users (TRANSACTIONAL ✓)
  }
  await eodService.replaceAll(eodData);  // 4. Restore EOD reports
  res.json({ ok: true, safetyBackup: safetyName });
});
```

**Assessment:**
- ✅ applyFullSnapshot() IS wrapped in transaction (DataSyncService.js line 217)
- ✅ restoreImportedUsers() IS wrapped in transaction (server.js line 125)
- ⚠️ BUT: These are separate transactions; if one succeeds and another fails, inconsistency possible
- ✅ GOOD: Safety backup created before any mutation (rollback possible)

#### C. Inventory Tracking Atomicity

**Recent Addition (Phase 5):** Inventory decrements/restocks during order operations

```javascript
// TableService.addItem():
async _decrementInventory(productId, qty) {
  if (!await this._isInventoryEnabled()) return;
  const inv = await this._inventory.getByProductId(productId);
  if (inv) {
    const newQty = Math.max(0, (inv.quantity || 0) - qty);
    await this._inventory.updateByProductId(productId, { quantity: newQty });  // ⚠️ Not in transaction
  }
}
```

**Gap:** Inventory updates not wrapped in transaction with order creation. If crash occurs between order insert and inventory decrement:
- Order exists but stock not decremented
- Inventory count incorrect

---

### Models Using sequelize.transaction() — Currently

**Location:** `src/services/DataSyncService.js` line 217

```javascript
await sequelize.transaction(async (transaction) => {
  await Table.destroy({ where: {}, transaction });
  await Table.bulkCreate(body.tables, { transaction });
  // ... other collections
});
```

**Assessment:**
- ✅ Full-snapshot restore IS atomic
- ✅ Repositories support transaction option: `repo.update(id, fields, { transaction })`
- ⚠️ BUT: Money-flow operations (closeTable, etc.) do NOT use transaction wrapper

---

### Recommendations for Transaction Safety

**Short-term (Critical):**
1. Wrap `closeTable()`, `mergeTables()`, `moveTable()` in `sequelize.transaction()`
2. Ensure inventory decrements happen within same transaction as order creation
3. Add pre-flight validation (all checks before any mutation)

**Medium-term:**
1. Create a `TransactionService` wrapper to enforce atomic boundaries
2. Add event log for state changes (idempotency support)
3. Implement compensating transaction pattern for cross-service operations

**Long-term:**
1. Consider saga pattern for complex workflows
2. Add distributed tracing for financial transactions
3. Implement audit versioning (store all state changes)

---

## 7. Current Architecture Diagram

### System Components & Layers

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (SPA)                                  │
│                      public/index.html + js/css                          │
└────────────────────────────┬────────────────────────────────────────────┘
                             │ HTTP/JSON + Session Cookie
                             ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    HTTP Server & Routing Layer                           │
│                      (src/server.js)                                     │
│   ┌─────────────────────────────────────────────────────────────────┐   │
│   │ Request Flow:                                                   │   │
│   │ 1. Wrap response (add .json(), .status() helpers)              │   │
│   │ 2. Parse session from cookie                                   │   │
│   │ 3. Match route via Router (custom pattern → handler)           │   │
│   │ 4. For POST/PUT/DELETE: read body (10MB limit) + parse JSON    │   │
│   │ 5. Invoke matched handler (controller method)                  │   │
│   │ 6. Return JSON or static file                                  │   │
│   └─────────────────────────────────────────────────────────────────┘   │
│                                                                           │
│   Auth Flow:                                                              │
│   ├─ SessionAuth.readSessionFromRequest() → Parse cookie                │
│   ├─ SessionAuth.verifySession() → JWT verification + expiry check      │
│   └─ Result: req.auth = { username, role, name } or null               │
└──────────┬──────────────────────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Controller Layer                                     │
│   ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐         │
│   │ TableController │  │ProductController│  │ AuthController  │         │
│   ├─────────────────┤  ├─────────────────┤  ├─────────────────┤         │
│   │ .getAll()       │  │ .getAll()       │  │ .login()        │         │
│   │ .getOpen()      │  │ .create()       │  │ .changePassword()│        │
│   │ .addItem()      │  │ .update()       │  │ .getSession()   │         │
│   │ .close()        │  │ .delete()       │  │ .logout()       │         │
│   │ .merge()        │  │                 │  │ .getWaiters()   │         │
│   │ .endOfDay()     │  │                 │  │ .createWaiter() │         │
│   └────────┬────────┘  └────────┬────────┘  └────────┬────────┘         │
│            │                    │                    │                  │
│   Responsibilities:             │                    │                  │
│   - Auth/permission checks      │                    │                  │
│   - Request ↔ service binding   │                    │                  │
│   - Role-based filtering        │                    │                  │
└────────────┼────────────────────┼────────────────────┼──────────────────┘
             │                    │                    │
             ▼                    ▼                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Service Layer (Business Logic)                      │
│   ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐      │
│   │ TableService     │  │ ProductService   │  │ AuthService      │      │
│   ├──────────────────┤  ├──────────────────┤  ├──────────────────┤      │
│   │ Operations:      │  │ Operations:      │  │ Operations:      │      │
│   │ .createTable()   │  │ .getAll()        │  │ .authenticate()  │      │
│   │ .closeTable()    │  │ .create()        │  │ .validatePass()  │      │
│   │ .addItem() ✓     │  │ .update()        │  │                  │      │
│   │ .mergeTables()   │  │ .delete()        │  │                  │      │
│   │ .moveTable()     │  │                  │  │                  │      │
│   │ .endOfDay()      │  │ Collaborators:   │  │ Collaborators:   │      │
│   │ ._decrement      │  │ ├─ LogRepository │  │ ├─ WaiterRepo    │      │
│   │  Inventory()  ✓  │  │ └─ ProductRepo   │  │ └─ SessionAuth   │      │
│   │ ._restock        │  │                  │  │                  │      │
│   │  Inventory()  ✓  │  │                  │  │                  │      │
│   │                  │  │                  │  │                  │      │
│   │ + DataSyncService (state reconciliation + versioning)       │      │
│   │ + BackupService (export/import/restore + atomicity mgmt)    │      │
│   │ + EodService (end-of-day report generation)                 │      │
│   │ + FiscalizationService (tax compliance proxy)               │      │
│   └──────────┬───────┘  └────────┬─────────┘  └────────┬────────┘      │
│              │                   │                     │                │
│   Cross-service Patterns:        │                     │                │
│   - Logging via LogRepository    │                     │                │
│   - Inventory tracking (Phase 5) │                     │                │
│   - Audit trail for all ops      │                     │                │
└──────────────┼───────────────────┼─────────────────────┼────────────────┘
               │                   │                     │
               ▼                   ▼                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Repository Layer (Data Access)                        │
│   ┌─────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐  │
│   │TableRepo    │  │OrderRepo     │  │ProductRepo   │  │LogRepo     │  │
│   │ .getAll()   │  │ .getAll()    │  │ .getAll()    │  │ .add()     │  │
│   │ .getOpen()  │  │ .getById()   │  │ .getById()   │  │ .setAll()  │  │
│   │ .getById()  │  │ .create()    │  │ .create()    │  │            │  │
│   │ .create()   │  │ .delete()    │  │ .update()    │  │            │  │
│   │ .update()   │  │ .setAll()    │  │ .delete()    │  │            │  │
│   │ .delete()   │  │              │  │ .setAll()    │  │            │  │
│   │ .setAll()   │  │              │  │              │  │            │  │
│   └──────┬──────┘  └──────┬───────┘  └──────┬───────┘  └────┬───────┘  │
│          │                │                 │              │           │
│   ┌──────────────┐  ┌────────────┐  ┌─────────────────┐  ┌──────────┐ │
│   │ArchiveRepo   │  │UnpaidRepo  │  │InventoryRepo ✓ │  │WaiterRepo│ │
│   │ .add()       │  │ .add()     │  │ .getByProduct   │  │ .getAll()│ │
│   │ .setAll()    │  │ .setAll()  │  │ .update...      │  │ .getById()
│   │              │  │            │  │ .create()       │  │ .create()│ │
│   └──────────────┘  └────────────┘  └─────────────────┘  └──────────┘ │
│                                                                         │
│   Pattern: All repos accept options param for transaction context      │
│   repo.update(id, fields, { transaction })                             │
└──────────┬───────────────────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          Model Layer                                     │
│   ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐ │
│   │ Table    │  │ Order    │  │ Product  │  │User      │  │Settings  │ │
│   │ - id     │  │ - id     │  │ - id     │  │ - id     │  │ - id     │ │
│   │ - name   │  │ - tid    │  │ - name   │  │ - user.. │  │ - inv..  │ │
│   │ - open   │  │ - pid    │  │ - price  │  │ - pass   │  │ - barNm  │ │
│   │ - paid   │  │ - name   │  │ - cat    │  │ - role   │  │ - auth   │ │
│   │ - owner  │  │ - price  │  │ - track  │  │          │  │          │ │
│   │ - area   │  │ - qty    │  │  Inventory│ │          │  │          │ │
│   └──────────┘  └──────────┘  │          │  └──────────┘  └──────────┘ │
│                               │ - prod_id│                             │
│   ┌──────────┐  ┌──────────┐  │ - qty    │  ┌──────────┐  ┌──────────┐ │
│   │ Archive  │  │ Log      │  │ - updated│  │ Unpaid   │  │EodReport │ │
│   │ - id     │  │ - id     │  └──────────┘  │ - id     │  │ - id     │ │
│   │ - day    │  │ - action │               │ - tid    │  │ - day    │ │
│   │ - data   │  │ - user   │               │ - amount │  │ - date   │ │
│   └──────────┘  └──────────┘               │ - reason │  │ - data   │ │
│                                            └──────────┘  └──────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Sequelize ORM Layer                                  │
│   - Manages DB connection, migrations, transactions                      │
│   - Model definitions synced on startup (src/database/sync.js)          │
│   - Supports both queries and transactions                               │
└───────────────────────┬──────────────────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      PostgreSQL Database                                 │
│   Tables: tables, orders, products, users, archive_entries, logs,       │
│           unpaid, eod_reports, inventory, settings                      │
│                                                                           │
│   Connection: Via environment variables (PG_HOST, PG_USER, PG_PASS)    │
│   Transactions: Supported via sequelize.transaction()                   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 8. Architecture Strengths

### ✅ Core Strengths

1. **Clean Layering**
   - Clear separation: Controller → Service → Repository → Model
   - Each layer has single responsibility
   - Easy to trace request flow

2. **Explicit Dependency Injection**
   - All dependencies passed in constructor
   - Single composition root (server.js) makes wiring visible
   - Enables testing and swapping implementations

3. **Repository Pattern for Data Access**
   - Database logic isolated from business logic
   - All repositories support transaction context
   - Easy to mock in tests

4. **Audit Trail / Logging**
   - All money-flow operations logged to LogRepository
   - Timestamp and actor (user) captured
   - Comprehensive audit trail for compliance

5. **Role-Based Access Control**
   - Declarative permission matrix (Roles.js)
   - Checked at both controller and service levels
   - Clear permission names (VIEW_OWN_TABLES, CLOSE_TABLE, etc.)

6. **Session Authentication**
   - Stateless JWT-like tokens (can scale horizontally)
   - Time-safe comparison prevents timing attacks
   - HttpOnly cookie with SameSite (CSRF protected)

7. **State Versioning & Conflict Detection**
   - Frontend/backend sync with version numbers
   - Conflict detection (409 response)
   - Full-state atomic restore capability

8. **Inventory Wiring (Recent Phase 5)**
   - InventoryRepository injected and functional
   - Stock decrements during order creation
   - Stock restocked during cancellation/close
   - Respects trackInventory flag per product

9. **Financial Data Consistency**
   - Archive captures closed orders (snapshot)
   - Unpaid tracking separate from open orders
   - EOD reports immutable (historical audit)

10. **Error Handling Standards**
    - Request body size limit (10MB)
    - Malformed JSON returns 400
    - Invalid permission returns 403
    - Not found returns 404

---

## 9. Architecture Gaps & Deficiencies

### ⚠️ Critical Gaps

1. **Transaction Atomicity in Money-Flow Operations**
   - `closeTable()`, `mergeTables()`, `moveTable()`, `endOfDay()` NOT wrapped in transactions
   - Mid-operation crash leaves database corrupted
   - Risk: Money counts unreliable, audit trail incomplete

2. **Inventory Decrement Not Atomic with Order Creation**
   - Inventory updates happen AFTER order insertion
   - Crash between insert and decrement leaves stock inconsistent
   - No rollback if inventory update fails

3. **No Global Error Handler**
   - Each route has its own try/catch
   - No centralized error transformation
   - Error response format inconsistent across endpoints

4. **Auth/Permission Checks Not Centralized**
   - Middleware pattern not used
   - `requirePermission()` / `requireAdmin()` duplicated across handlers
   - Easy to accidentally omit permission check

5. **Token Revocation Impossible**
   - Stateless JWT tokens can't be invalidated
   - Logged-out users' tokens still valid until expiry (12 hours)
   - No session blacklist support

---

### ⚠️ Operational Gaps

6. **Loose Database Migration Strategy**
   - Models synced at runtime via `sequelize.sync({ alter: true })`
   - No formal migration versioning (no Sequelize CLI migrations)
   - Production database schema changes at every startup (risky)

7. **No Structured Input Validation**
   - Validation scattered in controllers and services
   - No schema validation library (e.g., Joi, Zod)
   - Easy for invalid data to reach database

8. **Middleware Layer Empty**
   - No middleware for CORS, rate limiting, request logging
   - CORS not configured (may restrict frontend access)
   - No rate limiting protection

9. **Error Classification Weak**
   - All errors propagated as 500 or specific status
   - No error codes for machine-readable error handling
   - Difficult for frontend to distinguish error types

10. **No Performance Instrumentation**
    - No query logging or performance metrics
    - No endpoint latency tracking
    - No database connection pooling visibility

---

### ⚠️ Security Gaps

11. **No Input Schema Validation Before Mutation**
    - POST /products accepts any data
    - POST /tables/123/items accepts any JSON
    - No validation before database write

12. **No CORS Configuration**
    - Frontend may not be allowed to make requests if served from different origin
    - No Access-Control-Allow-* headers

13. **No Rate Limiting**
    - Brute-force attacks possible on /auth/login
    - No request throttling

14. **Session Secret Generated at Runtime**
    - If server restarts, session secret changes
    - All existing tokens become invalid
    - Feature: loads from file if exists, generates if not

15. **No API Documentation or OpenAPI Spec**
    - No swagger/OpenAPI for frontend discovery
    - Routes must be manually discovered

---

## 10. Recommendations for Improvements

### Priority 1: Financial Safety (Critical)

**1.1 Wrap Money-Flow Operations in Transactions**
- [ ] Modify `TableService.closeTable()` to wrap all steps in `sequelize.transaction()`
- [ ] Apply same pattern to `mergeTables()`, `moveTable()`, `endOfDay()`
- [ ] Add pre-flight validation before any mutation
- [ ] Test: Inject failures at each step and verify rollback

**1.2 Atomic Inventory + Order Operations**
- [ ] Modify `addItem()` to create order AND decrement inventory in same transaction
- [ ] Ensure inventory restock is atomic with order cancellation
- [ ] Test: Crash injection between order insert and inventory decrement

**1.3 Add Compensating Transaction Pattern for Complex Workflows**
- [ ] For operations spanning multiple services, implement compensating actions
- [ ] Example: If EOD report generation fails after tables closed, rollback table closures
- [ ] Document recovery procedure for partial failures

---

### Priority 2: Operational Excellence

**2.1 Formalize Database Migrations**
- [ ] Replace `sequelize.sync({ alter: true })` with explicit migrations
- [ ] Implement versioning (e.g., Sequelize CLI or Umzug)
- [ ] Never auto-alter production schema at startup
- [ ] Document schema changes per release

**2.2 Centralize Error Handling**
- [ ] Create `ErrorHandler` class with standard error codes
- [ ] Implement global error handler for async errors
- [ ] Standardize response format: `{ ok: false, error: {...}, code: "ERR_...", status: 400 }`
- [ ] Map all error types to appropriate HTTP status codes

**2.3 Centralize Permission Checks**
- [ ] Create `@requirePermission('CLOSE_TABLE')` decorator or middleware
- [ ] Extract permission logic into middleware layer
- [ ] Fail fast on unauthorized access (before service call)

**2.4 Add Structured Input Validation**
- [ ] Integrate Joi or Zod for schema validation
- [ ] Define schemas for all POST/PUT endpoints
- [ ] Return 400 with validation errors before reaching service
- [ ] Example: `POST /products` schema: `{ name: string, price: number > 0, category: enum }`

---

### Priority 3: Security Hardening

**3.1 Configure CORS**
- [ ] Add CORS middleware with explicit allowed origins
- [ ] Restrict to frontend domain only (not `*`)
- [ ] Example: `Access-Control-Allow-Origin: https://barpos.example.com`

**3.2 Implement Rate Limiting**
- [ ] Add rate limiting middleware (e.g., `express-rate-limit` logic)
- [ ] Stricter limits on /auth/login (5 attempts per minute per IP)
- [ ] Looser limits on read endpoints (1000 req/minute)
- [ ] Track by IP + username for auth endpoints

**3.3 Add Request Logging & Monitoring**
- [ ] Log all auth attempts (success + failure)
- [ ] Log all financial transactions (close, merge, EOD)
- [ ] Aggregate suspicious patterns (multiple failed logins, rapid transaction volume)
- [ ] Alert operator on anomalies

**3.4 Implement Token Revocation (Blacklist)**
- [ ] Store logout timestamps per user session
- [ ] On verify, check if token issued before logout time
- [ ] OR: Implement short-lived tokens (1 hour) + refresh tokens
- [ ] Stateless approach: embed logout_before timestamp in token

---

### Priority 4: Observability & Debugging

**4.1 Add Request Tracing**
- [ ] Assign unique request ID to each request
- [ ] Log request ID in all service/repository operations
- [ ] Enable correlation of multi-step operations

**4.2 Add Performance Metrics**
- [ ] Track endpoint latency (p50, p95, p99)
- [ ] Track database query count per request
- [ ] Alert on slow requests (>1s)

**4.3 Add API Documentation**
- [ ] Generate OpenAPI 3.0 spec from code
- [ ] Host interactive Swagger UI at /api/docs
- [ ] Document error codes and examples

---

### Priority 5: Testing Infrastructure

**5.1 Add Unit Tests**
- [ ] Test all repository methods (mocked DB)
- [ ] Test service logic (mocked repositories)
- [ ] Test permission matrix
- [ ] Test password policy

**5.2 Add Integration Tests**
- [ ] Test full request flow (controller → service → repo → DB)
- [ ] Test transaction rollback on simulated failures
- [ ] Test full-state import/export

**5.3 Add E2E Tests**
- [ ] Login → Open Table → Add Items → Close Table → Verify Archive
- [ ] Test merge, move, EOD workflows
- [ ] Test backup/restore cycle

---

## 11. Summary: Architecture Maturity Assessment

| Dimension | Rating | Comments |
|-----------|--------|----------|
| **Layering** | ⭐⭐⭐⭐ | Clean separation: Controller → Service → Repository → Model |
| **DI & Composition** | ⭐⭐⭐⭐ | Explicit, single root, easy to test |
| **Data Access** | ⭐⭐⭐⭐ | Repository pattern solid; transaction support available |
| **Auth & RBAC** | ⭐⭐⭐ | Stateless JWT, role-based perms; gaps in middleware centralization |
| **Error Handling** | ⭐⭐ | Ad-hoc per-handler; no global strategy |
| **Transaction Safety** | ⭐⭐ | CRITICAL: Money-flow ops not atomic |
| **Input Validation** | ⭐⭐ | Scattered; no schema library |
| **Observability** | ⭐⭐ | Audit logging present; lacks metrics/tracing |
| **Security** | ⭐⭐⭐ | Good session auth; gaps in rate limiting, CORS, input validation |
| **Testing** | ⭐ | No automated tests; manual verification only |
| **Operational Docs** | ⭐⭐ | Some docs exist; gaps in migration, recovery procedures |
| **Overall Readiness** | ⭐⭐⭐ | **Good foundation; critical finance defects must be fixed before production** |

---

## 12. Next Steps for Production Hardening

1. **Immediate (Block Release):**
   - Wrap all money-flow operations in transactions
   - Add pre-flight validation + fail-fast error handling
   - Test transaction rollback under simulated failures

2. **Before Go-Live:**
   - Implement centralized error handler
   - Add input schema validation
   - Configure CORS + rate limiting
   - Implement audit alerting for suspicious patterns

3. **Post-Launch:**
   - Add request tracing and performance metrics
   - Implement token refresh + blacklist
   - Formalize database migrations
   - Build comprehensive E2E test suite

---

## Appendix: Key File References

- [src/server.js](src/server.js) — HTTP server, DI composition root
- [src/controllers/TableController.js](src/controllers/TableController.js) — Table request handling
- [src/services/TableService.js](src/services/TableService.js) — Table business logic (includes inventory wiring)
- [src/repositories/TableRepository.js](src/repositories/TableRepository.js) — Data access
- [src/models/Table.js](src/models/Table.js) — Data model
- [src/utils/SessionAuth.js](src/utils/SessionAuth.js) — Session token management
- [src/models/Roles.js](src/models/Roles.js) — Permission matrix
- [src/services/DataSyncService.js](src/services/DataSyncService.js) — State sync + transactions
- [src/database/sync.js](src/database/sync.js) — Model synchronization
- [package.json](package.json) — Dependencies (Sequelize, pg, dotenv)

---

**End of Architecture Analysis**
