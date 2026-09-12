/* ===================================================================
   DataSyncService — Builds /api/data snapshots from PostgreSQL
   Replaces the old ScopedSyncService + SyncService JSON-file logic
   =================================================================== */

const { Roles, hasPermission } = require('../models/Roles');
const Table    = require('../models/Table');
const Order    = require('../models/Order');
const Product  = require('../models/Product');
const sequelize = require('../database/sequelize');

const DEFAULT_BAR_NAME = 'R';

class DataSyncService {
  constructor({ productRepo, tableRepo, orderRepo, archiveRepo, logRepo, unpaidRepo, waiterRepo, eodService, settingsRepo }) {
    this._products      = productRepo;
    this._tables        = tableRepo;
    this._orders        = orderRepo;
    this._archive       = archiveRepo;
    this._logs          = logRepo;
    this._unpaid        = unpaidRepo;
    this._waiters       = waiterRepo;
    this._eod           = eodService;
    this._settingsRepo  = settingsRepo || null;
  }

  /* ── Settings ─────────────────────────────────────────────────── */

  async _getSettings() {
    if (this._settingsRepo) return await this._settingsRepo.getSnapshot();
    const Settings = require('../models/Settings');
    const row = await Settings.findOne({ where: { id: 1 } });
    return row ? {
      barName:          row.barName || DEFAULT_BAR_NAME,
      inventoryEnabled: !!row.inventoryEnabled,
      mapLocked:        !!row.mapLocked,
      restoreContext:   row.restoreContext || null,
      waiterStoreMigrated: true,
      version:          Number(row.version) || 1
    } : {
      barName: DEFAULT_BAR_NAME,
      inventoryEnabled: false,
      mapLocked: false,
      restoreContext: null,
      waiterStoreMigrated: true,
      version: 1
    };
  }

  async _ensureSettings() {
    if (this._settingsRepo) return await this._settingsRepo.ensureRow();
    const Settings = require('../models/Settings');
    const crypto = require('crypto');
    const { hashPassword } = require('../utils/PasswordCrypto');
    let row = await Settings.findOne({ where: { id: 1 } });
    if (!row) {
      const envPass = String(process.env.BARPOS_INITIAL_ADMIN_PASSWORD || '').trim();
      const bootstrapPass = envPass.length >= 8
        ? envPass
        : crypto.randomBytes(12).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
      row = await Settings.create({ id: 1, adminPassHash: hashPassword(bootstrapPass), version: Date.now() });
      console.warn('[SECURITY] Settings row created with secure admin hash. Rotate admin password after bootstrap.');
    }
    return row;
  }

  async getVersion() {
    if (this._settingsRepo) return await this._settingsRepo.getVersion();
    const s = await this._getSettings();
    return s.version;
  }

  async bumpVersion() {
    if (this._settingsRepo) return await this._settingsRepo.bumpVersion();
    await this._ensureSettings();
    const Settings = require('../models/Settings');
    const v = Date.now();
    await Settings.update({ version: v }, { where: { id: 1 } });
    return v;
  }

  async updateSettings(patch) {
    if (this._settingsRepo) return await this._settingsRepo.patch(patch);
    // Fallback: direct model access
    await this._ensureSettings();
    const Settings = require('../models/Settings');
    const allowed = {};
    if (patch.barName          !== undefined) allowed.barName          = String(patch.barName || '').trim() || DEFAULT_BAR_NAME;
    if (patch.inventoryEnabled !== undefined) allowed.inventoryEnabled = !!patch.inventoryEnabled;
    if (patch.mapLocked        !== undefined) allowed.mapLocked        = !!patch.mapLocked;
    if (patch.restoreContext   !== undefined) allowed.restoreContext   = patch.restoreContext;
    allowed.version = Date.now();
    await Settings.update(allowed, { where: { id: 1 } });
    return allowed.version;
  }

  /* ── Permission helpers ───────────────────────────────────────── */

  _can(auth, permission) {
    const role = auth && auth.role ? auth.role : '';
    return !!(role && hasPermission(role, permission));
  }

  _isAdmin(auth) {
    return auth && auth.role === Roles.ADMIN;
  }

  _actor(auth) {
    return auth && auth.username ? auth.username : '';
  }

  /* ── Snapshot builder ─────────────────────────────────────────── */

  async buildSnapshot(auth) {
    const [tables, orders, products, settings, version] = await Promise.all([
      this._tables.getAll(),
      this._orders.getAll(),
      this._products.getAll(),
      this._getSettings(),
      this.getVersion(),
    ]);

    // Filter tables by permission
    let visibleTables = tables;
    if (!this._can(auth, 'VIEW_ALL_TABLES')) {
      if (!this._can(auth, 'VIEW_OWN_TABLES')) {
        visibleTables = [];
      } else {
        const actor = this._actor(auth);
        visibleTables = tables.filter(t => t.owner === actor);
      }
    }

    const visibleTableIds = new Set(visibleTables.map(t => String(t.id)));
    const visibleOrders = orders.filter(o => visibleTableIds.has(String(o.tid)));

    // Waiters — scoped by permission
    let waitersRaw = [];
    if (this._can(auth, 'MANAGE_WAITERS') || this._can(auth, 'VIEW_ALL_TABLES')) {
      waitersRaw = await this._waiters.getAll();
    }
    const waiters = waitersRaw.map(w => ({
      username: w.username,
      name: w.name || w.username,
      role: w.role || Roles.WAITER,
      mustChangePassword: !!w.mustChangePassword,
      createdAt: w.createdAt
    }));

    // Archive
    const archive = this._can(auth, 'VIEW_ARCHIVE') ? await this._archive.getAll() : {};

    // Log
    const log = this._can(auth, 'VIEW_LOG') ? await this._logs.getAll() : [];

    // Unpaid
    const unpaid = (this._can(auth, 'RESOLVE_UNPAID') || this._can(auth, 'VIEW_DEBT_INFO'))
      ? await this._unpaid.getAll()
      : [];

    // EOD reports
    const eodReports = this._can(auth, 'VIEW_DAILY_REPORT')
      ? await this._eod.listAll()
      : [];

    // Slots, counters and areas are stored inside restoreContext
    const rc = settings.restoreContext || {};
    const slots  = Array.isArray(rc.slots)  ? rc.slots  : [];
    const inventory = Array.isArray(rc.inventory) ? rc.inventory : [];
    const areas  = Array.isArray(rc.areas)  ? rc.areas  : null;
    const nslid  = Number(rc.nslid)  || 1;
    const ntid   = Number(rc.ntid)   || 1;
    const noid   = Number(rc.noid)   || 1;
    const npid   = Number(rc.npid)   || 1;
    const nbid   = Number(rc.nbid)   || 1;

    const clientSettings = {
      inventoryEnabled: settings.inventoryEnabled,
      mapLocked:        settings.mapLocked,
      barName:          settings.barName,
      areas:            areas,
      lastEodAt:        rc.lastEodAt || 0,
      restoreContext:   this._can(auth, 'VIEW_SETTINGS') ? settings.restoreContext : null,
      waiterStoreMigrated: true
    };

    // Serialize Sequelize instances to plain objects
    const plain = arr => arr.map(item => item.get ? item.get({ plain: true }) : item);

    return {
      version,
      state: {
        tables:  plain(visibleTables),
        orders:  plain(visibleOrders),
        products: plain(products),
        slots,
        ntid, noid, npid, nbid, nslid,
        cur: null, mod: null, epid: null
      },
      archive,
      log,
      unpaid,
      waiters,
      eodReports,
      inventory,
      settings: clientSettings
    };
  }

  /* ── Full state write (called by POST /api/data) ─────────────── */

  async applyFullSnapshot(body, auth) {
    const isAdmin = this._isAdmin(auth);
    const currentVersion = Number(await this.getVersion());
    const baseVersion = body.baseVersion != null ? Number(body.baseVersion) : null;

    // Conflict: client is behind — tell it to fetch fresh state
    if (baseVersion !== null && baseVersion !== currentVersion) {
      return { conflict: true, latestVersion: currentVersion };
    }

    const state = body.state || {};

    if (isAdmin) {
      // ── Admin: full truncate-and-replace ──────────────────────────
      // Guard: refuse to wipe data if the snapshot has no products — that means
      // the client state was not fully loaded when the save fired (partial/empty snapshot).
      const incomingProducts = Array.isArray(state.products) ? state.products : [];
      if (incomingProducts.length === 0) {
        const newVersion = await this.bumpVersion();
        return { ok: true, version: newVersion };
      }

      // Valid PK: finite positive integer
      const validId = v => Number.isFinite(Number(v)) && Number(v) > 0;

      // Deduplicate by id — last entry wins (most recent client state)
      const dedupeById = arr => {
        const map = new Map();
        arr.forEach(r => map.set(Number(r.id), r));
        return Array.from(map.values());
      };

      const t = await sequelize.transaction();
      try {
        await sequelize.query('TRUNCATE TABLE tables, orders, products RESTART IDENTITY CASCADE', { transaction: t });

        const tableRows = dedupeById(
          (Array.isArray(state.tables) ? state.tables : []).filter(r => validId(r.id))
        ).map(r => ({
          id:        Number(r.id),
          name:      String(r.name || 'Tavolinë').slice(0, 100),
          open:      !!r.open,
          paid:      Number(r.paid || 0),
          at:        String(r.at || '').slice(0, 10),
          owner:     String(r.owner || 'admin').slice(0, 50),
          payMethod: r.payMethod ? String(r.payMethod).slice(0, 20) : null,
          area:      String(r.area || 'inside').slice(0, 20),
          capacity:  Number(r.capacity || 4),
          slotId:    validId(r.slotId) ? Number(r.slotId) : null,
        }));
        if (tableRows.length) {
          await Table.bulkCreate(tableRows, { transaction: t, validate: false, returning: false });
        }

        const orderRows = dedupeById(
          (Array.isArray(state.orders) ? state.orders : []).filter(r => validId(r.id) && validId(r.tid))
        ).map(r => ({
          id:         Number(r.id),
          tid:        Number(r.tid),
          pid:        r.pid != null ? Number(r.pid) : null,
          name:       String(r.name || '').slice(0, 200),
          price:      Number(r.price || 0),
          qty:        Number(r.qty || 1),
          basePrice:  r.basePrice != null ? Number(r.basePrice) : null,
          paidAmount: r.paidAmount != null ? Number(r.paidAmount) : null,
          note:       r.note ? String(r.note).slice(0, 500) : null,
        }));
        if (orderRows.length) {
          await Order.bulkCreate(orderRows, { transaction: t, validate: false, returning: false });
        }

        const productRows = dedupeById(
          (Array.isArray(state.products) ? state.products : []).filter(r => validId(r.id))
        ).map(r => ({
          id:             Number(r.id),
          name:           String(r.name || '').slice(0, 200),
          cat:            String(r.cat || 'Tjetër').slice(0, 100),
          price:          Number(r.price || 0),
          trackInventory: !!r.trackInventory,
          partyPrice:     r.partyPrice != null ? Number(r.partyPrice) : null,
        }));
        if (productRows.length) {
          await Product.bulkCreate(productRows, { transaction: t, validate: false, returning: false });
        }

        await t.commit();
      } catch (err) {
        await t.rollback();
        // Log field-level details so the root cause is visible in the console
        if (err && err.errors && err.errors.length) {
          console.error('[DataSync] Validation details:', err.errors.map(e => e.message).join('; '));
        }
        throw err;
      }

      await sequelize.query("SELECT setval(pg_get_serial_sequence('tables','id'),   GREATEST(COALESCE((SELECT MAX(id) FROM tables),   0), 1))");
      await sequelize.query("SELECT setval(pg_get_serial_sequence('orders','id'),   GREATEST(COALESCE((SELECT MAX(id) FROM orders),   0), 1))");
      await sequelize.query("SELECT setval(pg_get_serial_sequence('products','id'), GREATEST(COALESCE((SELECT MAX(id) FROM products), 0), 1))");

      // Archive, log, unpaid — admin only
      if (body.archive && typeof body.archive === 'object' && Object.keys(body.archive).length > 0) {
        await this._archive.setAll(body.archive);
      }
      if (Array.isArray(body.log) && body.log.length > 0) {
        await this._logs.setAll(body.log);
      }
      if (Array.isArray(body.unpaid) && body.unpaid.length > 0) {
        await this._unpaid.setAll(body.unpaid);
      }

      // Audit log — admin full snapshot applied
      await this._logs.add({
        time: new Date().toISOString(),
        action: 'DATA_SYNC',
        user: this._actor(auth) || 'admin',
        data: {
          tables:   Array.isArray(state.tables)   ? state.tables.length   : 0,
          orders:   Array.isArray(state.orders)   ? state.orders.length   : 0,
          products: Array.isArray(state.products) ? state.products.length : 0,
        }
      });

    } else {
      // ── Waiter: scoped update — only their own tables/orders ──────
      const actor = this._actor(auth);
      const myTables = (Array.isArray(state.tables) ? state.tables : [])
        .filter(r => r.owner === actor || (!r.owner && r.open));

      for (const r of myTables) {
        const existing = await this._tables.getById(r.id);
        const fields = {
          open:      !!r.open,
          paid:      Number(r.paid || 0),
          at:        r.at || '',
          owner:     r.owner || actor,
          payMethod: r.payMethod || null,
        };
        if (existing) {
          await this._tables.update(r.id, fields);
        } else {
          await this._tables.create({ id: r.id, name: r.name || '', area: r.area || 'inside', capacity: Number(r.capacity || 4), slotId: r.slotId != null ? Number(r.slotId) : null, ...fields });
        }

        // Replace orders for this table
        await this._orders.deleteByTableId(r.id);
        const myOrders = (Array.isArray(state.orders) ? state.orders : []).filter(o => o.tid === r.id);
        for (const o of myOrders) {
          await this._orders.create({
            id:         o.id,
            tid:        o.tid,
            pid:        o.pid,
            name:       o.name || '',
            price:      Number(o.price || 0),
            qty:        Number(o.qty || 1),
            basePrice:  o.basePrice != null ? Number(o.basePrice) : null,
            paidAmount: o.paidAmount != null ? Number(o.paidAmount) : null,
            note:       o.note || null,
          });
        }
      }

      // Close tables this waiter had open that are no longer in their snapshot
      const myTableIds = new Set(myTables.map(r => String(r.id)));
      const allTables = await this._tables.getAll();
      for (const t of allTables) {
        const plain = t.get ? t.get({ plain: true }) : t;
        if (plain.owner === actor && plain.open && !myTableIds.has(String(plain.id))) {
          await this._tables.update(plain.id, { open: false, paid: 0 });
          await this._logs.add({ time: new Date().toISOString(), action: 'TABLE_CLOSE_SILENT', user: actor, data: { tableId: plain.id, tableName: plain.name, reason: 'waiter_sync_missing' } });
        }
      }

      // ── Waiter archive sync ───────────────────────────────────────
      // Persist archive entries the waiter created (table closes). These are
      // owned by the actor and are not sent back to the waiter in buildSnapshot,
      // so we must write them here so the admin's archive stays current.
      let archiveAdded = 0;
      if (body.archive && typeof body.archive === 'object') {
        const existing = await this._archive.getAll();
        const existingTs = new Set();
        Object.values(existing).forEach(arr => arr.forEach(e => existingTs.add(String(e.timestamp))));

        for (const [day, entries] of Object.entries(body.archive)) {
          for (const entry of (Array.isArray(entries) ? entries : [])) {
            if (!entry || entry.owner !== actor) continue;
            if (existingTs.has(String(entry.timestamp))) continue;
            await this._archive.add(day, entry);
            existingTs.add(String(entry.timestamp));
            archiveAdded++;
          }
        }
      }

      // ── Waiter unpaid sync ────────────────────────────────────────
      // Persist unpaid entries this waiter created (unpaid table closes).
      let unpaidAdded = 0;
      if (Array.isArray(body.unpaid) && body.unpaid.length) {
        const existingUnpaid = await this._unpaid.getAll();
        const existingIds = new Set(existingUnpaid.map(u => String(u.id || u.timestamp)));
        for (const u of body.unpaid) {
          if (!u || u.owner !== actor) continue;
          const uid = String(u.id || u.timestamp);
          if (existingIds.has(uid)) continue;
          await this._unpaid.add(u);
          existingIds.add(uid);
          unpaidAdded++;
        }
      }

      // Bump version so admin's 2-second poller detects the new archive entries
      if (archiveAdded > 0 || unpaidAdded > 0) {
        await this.bumpVersion();
      }
    }

    // Persist slots and counters inside restoreContext (admin only)
    if (isAdmin) {
      const settingsPatch = body.settings || {};
      const existingRc = (settingsPatch.restoreContext && typeof settingsPatch.restoreContext === 'object')
        ? settingsPatch.restoreContext
        : {};
      if (Array.isArray(state.slots)) {
        existingRc.slots  = state.slots;
        existingRc.nslid  = Number(state.nslid)  || 1;
        existingRc.ntid   = Number(state.ntid)   || 1;
        existingRc.noid   = Number(state.noid)   || 1;
        existingRc.npid   = Number(state.npid)   || 1;
        existingRc.nbid   = Number(state.nbid)   || 1;
      }
      if (Array.isArray(body.inventory)) {
        existingRc.inventory = body.inventory
          .map((row) => ({
            pid: Number(row && row.pid),
            qty: Math.max(0, Number(row && row.qty) || 0),
            minQty: Math.max(0, Number(row && row.minQty) || 0),
            updatedAt: row && row.updatedAt ? row.updatedAt : null,
          }))
          .filter((row) => Number.isFinite(row.pid) && row.pid > 0);
      }
      if (Array.isArray(settingsPatch.areas)) {
        existingRc.areas  = settingsPatch.areas;
      }
      if (settingsPatch.lastEodAt != null) {
        existingRc.lastEodAt = Number(settingsPatch.lastEodAt) || 0;
      }
      settingsPatch.restoreContext = existingRc;
      const newVersion = await this.updateSettings(settingsPatch);
      return { ok: true, version: newVersion };
    }

    const newVersion = await this.bumpVersion();
    return { ok: true, version: newVersion };
  }
}

module.exports = DataSyncService;
