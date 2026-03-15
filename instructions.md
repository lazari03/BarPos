# BAR POS — Build Instructions

## STATUS: IN PROGRESS

---

## YOUR ROLE

You are a senior full-stack engineer improving a **production Bar POS system** used in bars and cafés.

The system runs **locally on a PC** at `http://localhost:3000`. Waiters connect via their phones through **ngrok** or local WiFi.

All data is stored locally in `data/database.json`. No cloud. No external services.

---

## HOW YOU WORK — INCREMENTAL TASK EXECUTION

You build this system **one task at a time**.

Before writing any code:
1. Read this file to find the first `⬜ TODO` task
2. Complete **only that task** — nothing else, nothing ahead
3. Update this file: mark the task `✅ DONE`, add a short note of what was built
4. **Stop** and wait for the next prompt

**Rules:**
- Never skip a task
- Never combine two tasks into one
- The notes column must describe exactly what files were created or changed

---

## TECHNOLOGY RULES

| Concern | Technology |
|---------|-----------|
| Runtime | Node.js (CommonJS `require`) — zero npm dependencies |
| Server | Raw `http.createServer` + custom Router |
| Database | Local JSON file (`data/database.json`) — atomic tmp→rename writes |
| Sync | HTTP polling: client polls `GET /api/version` every 2s, fetches `GET /api/data` on change |
| Remote access | ngrok tunnel to port 3000 (or local WiFi) |
| Frontend | Vanilla JavaScript + HTML — **no frameworks, no bundlers** |
| Styling | CSS custom properties in `public/css/theme.css` — **no hardcoded colors anywhere** |

**NOT used:** Socket.io, WebSockets, npm dependencies, ESM modules, bundlers, React/Vue/etc.

---

## EXISTING ARCHITECTURE

```
Waiter Phones (browser via ngrok)
        │
        │  HTTP polling + REST API
        │
        ▼
Local Node.js Server (Bar PC, port 3000)
        │
        ▼
data/database.json (atomic tmp→rename writes)
```

### Backend Layers (MUST preserve)

```
Controller → Service → Repository → JsonDatabase
```

- `src/server.js` — composition root, DI wiring, static file serving
- `src/controllers/` — thin HTTP handlers
- `src/services/` — business logic
- `src/repositories/` — data access
- `src/database/JsonDatabase.js` — atomic JSON persistence
- `src/models/Roles.js` — role/permission definitions
- `src/utils/Router.js` — lightweight HTTP router

### Frontend Layers (MUST preserve)

Sequential script-tag loading in `public/index.html` — all functions are global.

```
config → utils → services → features → modules → app.js (bootstrap)
```

Active modules (all under 500 lines):
- `public/js/core/` — config.js, utils.js
- `public/js/services/` — session-stats, archive, reporting, inventory, product
- `public/js/features/` — reports-ui, waiters, ui controllers
- `public/js/app/modules/core/` — foundation.js, stats.js
- `public/js/app/modules/dashboard/` — navigation-dashboard.js
- `public/js/app/modules/orders/` — orders-billing.js
- `public/js/app/modules/products/` — products-modals-print.js
- `public/js/app/modules/reports/` — eod-export.js, archive-analytics.js
- `public/js/app/modules/system/` — admin-sync.js
- `public/js/app.js` — tiny bootstrap entry (16 lines)

### Current Database Schema

```json
{
  "products": [],
  "tables": [],
  "orders": [],
  "archive": {},
  "logs": [],
  "eodReports": [],
  "unpaid": [],
  "waiters": [],
  "inventory": [],
  "settings": { "inventoryEnabled": false },
  "counters": { "nextTableId": 1, "nextOrderId": 1, "nextProductId": 30, "nextBillId": 1 }
}
```

---

## NON-NEGOTIABLE INVARIANTS

1. **Shift logic** — Daily stats use `settings.lastEodAt` as boundary, NOT calendar midnight
2. **Sync polling** — `GET /api/version` + `GET /api/data` pattern must remain
3. **Atomic writes** — All DB saves: `writeFile(tmp)` → `rename(tmp, live)`
4. **Global functions** — HTML uses `onclick="functionName()"` — all public functions stay global
5. **Script load order** — `index.html` script tags must remain ordered by dependency
6. **Data shape** — Don't rename/remove persisted fields without migration logic
7. **No hardcoded colors** — Every color uses `var(--color-xxx)` from `theme.css`
8. **No npm dependencies** — Server runs with zero `node_modules`
9. **File size cap** — Every JS file stays under 500 lines

---

## CURRENT ROLES

| Role | Key | Albanian | Description |
|------|-----|----------|-------------|
| **Admin** | `admin` | Admin | Full control — products, tables, users, reports, EOD, reset |
| **Manager** | `manager` | Menaxher | Supervises operations, manages staff/products, views reports — no EOD/reset |
| **Bartender** | `bartender` | Barmen | Bar service, own tables, payments, sees table totals |
| **Waiter** | `waiter` | Kamarier | Table service, own tables, orders, payments |
| **Cashier** | `cashier` | Arkëtar | All payments, financial visibility, resolve unpaid — no table creation |
| **Kitchen** | `kitchen` | Kuzhinier | View orders for prep (counter screen), minimal access |

---

## QUALITY GATES — CHECK BEFORE MARKING ANY TASK ✅ DONE

- [ ] App boots at `http://localhost:3000` without errors
- [ ] Login works (admin + waiter)
- [ ] Open table / add item / change qty / close table still work
- [ ] End-of-Day still uses shift boundary (`lastEodAt`), stats reset correctly
- [ ] Archive, reports, unpaid, log views still render
- [ ] Sync polling still updates connected screens
- [ ] No errors in modified files (`get_errors`)
- [ ] `index.html` script order is valid
- [ ] All modified files under 500 lines
- [ ] No hardcoded colors — all via `var(--color-*)` from `theme.css`
- [ ] Code is in the correct layer (controller/service/repository)

---

## TASK LIST

### Phase 1 — Foundation Improvements

| # | Task | Status | Notes |
|---|------|--------|-------|
| 01 | Upgrade `theme.css`: apply the premium dark+gold theme tokens (brand, backgrounds, text, semantic, borders, typography imports, spacing, radius, shadows, animations, z-index). Update `styles.css` to use new tokens. Keep existing UI working. | ✅ DONE | Rewrote `theme.css` (88 lines) with full design system: brand gold #C8973A, dark backgrounds, DM Sans/Bebas Neue/JetBrains Mono fonts, table status + area tokens, spacing/radius/shadow/animation/z-index tokens. Updated `styles.css` (39 replacements): all font-family refs use `var(--font-body)`/`var(--font-mono)`, all hardcoded RGBA colors updated to match new palette, overlay colors use `var(--color-bg-overlay)`. Removed old Roboto font import from `index.html` (fonts now loaded via @import in theme.css). |
| 02 | Add table areas: extend table data model with `area` (inside/outside/terrace/vip/bar) and `capacity`. Update table creation modal + backend. Apply area background colors + status border colors per theme. | ✅ DONE | Backend: `TableService.js` adds `area`+`capacity` to `createTable()`, `TableController.js` destructures them. Frontend: New Table modal in `index.html` gets area `<select>` (Brenda/Jashtë/Tarracë/VIP/Bar) + capacity `<input>`. `products-modals-print.js` `doAddTable()` reads & sends area/capacity. Dashboard: `navigation-dashboard.js` renders cards with `tcard-status-{status}` + `tcard-area-{area}` CSS classes, sidebar chips with `tchip-area-{area}`, capacity shown on cards, area label in table detail header. CSS: `styles.css` adds `.tcard-status-*` border colors, `.tcard-area-*` backgrounds, `.tchip-area-*` left-border tints, `::before` uses `--color-status-*` tokens. |
| 03 | Add 4 new roles to `Roles.js`: Manager, Cashier, Accountant, Counter. Update permissions map. Update `AuthService` + login flow. Keep admin/waiter backward-compatible. | ✅ DONE | Added 4 bar-oriented roles: Manager (Menaxher), Bartender (Barmen), Cashier (Arkëtar), Kitchen (Kuzhinier). Backend: `Roles.js` expanded to 6-role enum with full permissions matrix, `STAFF_ROLES` array. `AuthService.js` stores `role` field on waiter creation. `AuthController.js` returns actual role from DB record. Frontend: `config.js` mirrors all 6 roles + permissions. `foundation.js` updated login to use `waiter.role`, added isManager/isBartender/isCashier/isKitchen helpers, logout/showApp handle all role classes dynamically. `waiters.controller.js` reads role select, shows role label in list. `stats.js` passes `roleLabels` dep. `index.html` waiter modal has role `<select>`, page renamed 'Stafi'. Existing waiters without `role` field default to 'waiter'. |
| 04 | Waiter table ownership enforcement: a waiter can view any table but can only add/cancel/modify items on their OWN tables. Another waiter CAN accept payment. Only owner or admin/manager can close. | ✅ DONE | Added `isOwner(t)` helper in `foundation.js` — returns true if user owns table or has VIEW_ALL_TABLES. `goTable()` now allows ANY staff to view ANY open table (removed blocking check). `myOpenT()` returns all open tables for any role with VIEW_OWN_TABLES. `addItem()` guarded — only owner can add items. `chQty()` guarded — only owner can increase qty. `doClose()`/`doCloseUnpaid()` guarded — only owner or admin/manager. `rBill()` shows qty +/- buttons only for owners; non-owners see read-only item list. `goTable()` hides product panel (`prod-p`) and close button for non-owners. Payment buttons remain visible for cross-waiter payments. Dashboard cards show owner name when viewing another's table. |

### Phase 2 — Order Flow Improvements

| # | Task | Status | Notes |
|---|------|--------|-------|
| 05 | Add order status flow: NEW → PREPARING → READY. Add `status` and `createdAt` fields to order items. Update order data model in backend + frontend. | ⏭ SKIP | Impractical during rush hours — no one has time to update status per item. |
| 06 | Counter screen page (`v-counter`): live order board with 3 columns (NEW / PREPARING / READY). Polls for updates using existing sync. Add nav button for counter role. | ⏭ SKIP | Depends on Task 05 (skipped). |
| 07 | Counter screen enhancements: sound alert on new order, order timer (time since sent), mark as PREPARING, mark as READY. | ⏭ SKIP | Depends on Task 05 (skipped). |
| 08 | Item notes: add optional note field per order item (e.g. "no ice"). Show in order list + counter screen + bill print. | ✅ DONE | Added `note` field to order items. `addItem()` creates items with `note:''`. `addNote(oid)` prompts for note via browser prompt. `rBill()` shows note text in gold italic below item name + pencil button for owners. Duplicate items only merge if neither has a note. `printBill()` shows notes in italic below item line. `archiveTable()` + `doCloseUnpaid()` persist notes. CSS: `.oi-note` (gold italic) + `.oi-nbtn` (pencil button). |

### Phase 3 — Payment & Table Improvements

| # | Task | Status | Notes |
|---|------|--------|-------|
| 09 | Payment logging upgrade: when another waiter accepts payment, log both `user` (who processed) and `owner` (table owner). Add `method` field (cash/card) to payment log entries. | ✅ DONE | Added `logAction('PAYMENT', {...})` to `doPaidFull` (cash), `doPaidPOS` (pos), `doPartial` (partial) with `amount`, `method`, `owner` fields. Added `logAction('PAYMENT_RESET', {...})` to `doReset` with `amount` (previous paid). `actor` (who processed) auto-set by logAction. `TABLE_CLOSE` and `TABLE_CLOSE_UNPAID` now include `method` + `owner`. All in `orders-billing.js` (479 lines). |
| 10 | Table transfer: admin can transfer a table from one waiter to another. Add `POST /tables/:id/transfer` endpoint. Log `TABLE_TRANSFER` action. | ✅ DONE | Admin-only `TRANSFER_TABLE` permission. Backend: `transferTable()` in TableService, `transfer()` handler in TableController, route `POST /tables/:id/transfer`. Frontend: `doTransfer()` prompt-based picker in `orders-billing.js`, `transferTable()` syncs to server, gold-outlined button visible only for admin. Logs `TABLE_TRANSFER` with `from`/`to` owners on both client and server. |
| 11 | Tables management page (admin): full CRUD — create, edit, delete, duplicate tables. Assign area + seat capacity. Separate from "open table" workflow. | ⏭ SKIP | User: "no seat skip to the next" |
| 12 | Table grid UI: group open tables by owner waiter. Show area background color + status border color. Display table name, total, waiter name. | ✅ DONE | Dashboard groups tables by owner with `tgroup` sections — current user first, then admin, then alphabetical. Each group has a gold header with owner name + table count. Cards show area bg (from Task 02), status border color, table name, owner name, total, badge. Extracted `_renderTableCard()` helper. Added `.tgroup`, `.tgroup-hdr`, `.tgroup-name`, `.tgroup-cnt`, `.tc-owner` CSS classes. |

### Phase 4 — Auto-Backup & Reliability

| # | Task | Status | Notes |
|---|------|--------|-------|
| 13 | Auto-backup: save `data/backups/database-{ISO_TIMESTAMP}.json` on every write. Keep last 48 backups, delete older ones automatically. Create `data/backups/` folder. | ✅ DONE | `JsonDatabase._createBackup()` runs after every async persist — writes `db-{ISO}.json` to `data/backups/`. `_pruneBackups()` keeps last 48, deletes older. `listBackups()` + `restoreBackup(name)` methods. API: `GET /backups`, `POST /backups/:name/restore`. Settings UI: "Kopjet Rezervë" section with list + restore button per backup. `rBackups()` loads on settings page open. |
| 14 | Crash recovery: on server restart, verify and reload all open tables + pending orders from database. Log recovery actions. | ⬜ TODO | |

### Phase 5 — Stock & Inventory

| # | Task | Status | Notes |
|---|------|--------|-------|
| 15 | Stock auto-depletion: when an order is sent, decrease stock quantity automatically. Broadcast `stock:low` warning (via sync data) when stock drops below threshold. | ⬜ TODO | |
| 16 | Stock movement in EOD report: add "Start / Sold / Remaining" per product to the shift closing report. | ⬜ TODO | |

### Phase 6 — Reports & Accountant

| # | Task | Status | Notes |
|---|------|--------|-------|
| 17 | Cashier page (`v-cashier`): show open tables needing payment, process payments, shift close button. Cashier role only sees payment-related features. | ⬜ TODO | |
| 18 | Accountant dashboard (`v-accountant`): daily revenue, payment breakdown (cash/card), top selling products. Read-only financial view. | ⬜ TODO | |
| 19 | Accountant reports: hourly sales chart (simple bar chart in vanilla JS), staff performance (orders + revenue per waiter), cancelled items report. | ⬜ TODO | |
| 20 | Accountant exports: export reports as Excel (XLSX), CSV, and JSON. Reuse existing XLSX library. | ⬜ TODO | |

### Phase 7 — Shift Reports

| # | Task | Status | Notes |
|---|------|--------|-------|
| 21 | Enhanced shift closing report: revenue, cash/card breakdown, order count, average ticket, top products, cancelled items, stock movement section. | ⬜ TODO | |

### Phase 8 — Product Improvements

| # | Task | Status | Notes |
|---|------|--------|-------|
| 22 | Product availability toggle: add `available` field. Hidden from waiter product grid when `false`, but not deleted. Admin toggle in products page. | ⬜ TODO | |
| 23 | Bulk product delete: select multiple products and delete at once. (Partially exists — verify and polish.) | ⬜ TODO | |
| 24 | Price override per table: admin/manager can override item price on a specific order (with log entry). | ⬜ TODO | |

### Phase 9 — UX Polish

| # | Task | Status | Notes |
|---|------|--------|-------|
| 25 | Touch optimization: ensure all tap targets are min 44×44px, product grid is fast (<1s to add item), quantity controls are large, no hover-only interactions. | ⬜ TODO | |
| 26 | Waiter table overview: show all tables grouped by owner waiter with totals. Waiter sees own tables first, then others (read-only). | ⬜ TODO | |
| 27 | Product category filter: one-tap category filter bar above product grid. Instant filtering without page reload. | ⬜ TODO | |

### Phase 10 — Logging Completeness

| # | Task | Status | Notes |
|---|------|--------|-------|
| 28 | Ensure every action is logged with structured format: `TABLE_OPEN`, `ITEM_ADD`, `ITEM_CANCEL`, `PAYMENT`, `TABLE_CLOSE`, `TABLE_TRANSFER`, `PRODUCT_IMPORT`, `PRODUCT_DELETE`, `SHIFT_OPEN`, `SHIFT_CLOSE`, `LOGIN`, `LOGOUT`. Audit existing logs and fill gaps. | ⬜ TODO | |

### Phase 11 — Final QA

| # | Task | Status | Notes |
|---|------|--------|-------|
| 29 | Test all waiter ownership rules end-to-end: own table ops, other table view-only, payment by another waiter, manager override. | ⬜ TODO | |
| 30 | Test all role permissions: admin full access, manager overrides, waiter limited, cashier payments only, accountant read-only, counter orders only. | ⬜ TODO | |
| 31 | Test sync across multiple devices: open two browsers, verify all actions propagate via polling. Test through ngrok tunnel. | ⬜ TODO | |

---

## API CONTRACTS (Existing — preserve these)

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/version` | Sync polling — returns version number |
| GET | `/api/data` | Sync — full data snapshot |
| POST | `/api/data` | Sync — full data write |
| GET/POST | `/products`, `/products/:id`, `/products/import`, `/products/bulk` | Product CRUD |
| POST | `/auth/login`, `/auth/change-password` | Authentication |
| GET/POST/DELETE | `/waiters`, `/waiters/:username` | Waiter management |
| GET/POST/PUT | `/tables`, `/tables/:id`, `/tables/:id/items`, `/tables/:id/pay`, `/tables/:id/close` | Table + order ops |
| GET | `/archive`, `/archive/days`, `/archive/:day` | Archive data |
| GET | `/unpaid`, POST `/unpaid/:id/resolve` | Unpaid bills |
| GET | `/stats/daily`, `/logs` | Stats + logs |
| POST | `/end-of-day`, `/full-reset` | System ops |
| POST/GET | `/timeline/daily`, `/timeline/:year` | Daily timeline |

**New endpoints** will be added as tasks require them — always document here.

---

## WAITER OWNERSHIP RULES (implement in Task 04)

| Action | Own Table | Other's Table | Admin/Manager |
|--------|-----------|--------------|---------------|
| View table | ✅ | ✅ | ✅ |
| See items + bill | ✅ | ✅ | ✅ |
| Add items | ✅ | ❌ | ✅ |
| Cancel items | ✅ | ❌ | ✅ |
| Modify qty | ✅ | ❌ | ✅ |
| Accept payment | ✅ | ✅ | ✅ |
| Close table | ✅ | ❌ | ✅ |

---

## TABLE COLORS (implement in Task 02)

**Status → border-color:**

| Status | Color | Token |
|--------|-------|-------|
| FREE | gray | `--color-status-free` |
| OPEN | green | `--color-status-open` |
| PAID | orange | `--color-status-paid` |

**Area → background-color** (no red, no green):

| Area | Color | Token |
|------|-------|-------|
| Inside | blue | `--color-area-inside` |
| Outside | beige | `--color-area-outside` |
| Terrace | sand | `--color-area-terrace` |
| VIP | purple | `--color-area-vip` |
| Bar | dark slate | `--color-area-bar` |

---

## PROMPT TEMPLATE — Copy before every request

```
Read instructions.md and complete the first ⬜ TODO task.
Preserve all existing behavior, API contracts, data shape, global function names, and script load order.
Keep shift logic based on lastEodAt (not calendar midnight).
Keep sync via GET /api/version + GET /api/data polling.
No Socket.io, no npm dependencies, no bundlers.
All colors via var(--color-*) from theme.css.
All files under 500 lines.
Mark the task ✅ DONE with notes, then stop.
```
