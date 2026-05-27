/* ===================================================================
   TableService — Business logic for tables and orders
   Depends on: TableRepository, OrderRepository, ArchiveRepository,
               UnpaidRepository, LogRepository, Roles, InventoryRepository, Settings
   =================================================================== */

const { DEFAULT_OWNER, Roles } = require('../models/Roles');
const sequelize = require('../database/sequelize');

class TableService {
  /**
   * @param {import('../repositories/TableRepository')} tableRepo
   * @param {import('../repositories/OrderRepository')} orderRepo
   * @param {import('../repositories/ArchiveRepository')} archiveRepo
   * @param {import('../repositories/UnpaidRepository')} unpaidRepo
   * @param {import('../repositories/LogRepository')} logRepo
   * @param {import('../repositories/InventoryRepository')} inventoryRepo
   * @param {import('../repositories/SettingsRepository')} [settingsRepo]
   * @param {import('../repositories/ProductRepository')} [productRepo]
   */
  constructor(tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo, inventoryRepo, settingsRepo, productRepo) {
    this._tables = tableRepo;
    this._orders = orderRepo;
    this._archive = archiveRepo;
    this._unpaid = unpaidRepo;
    this._logs = logRepo;
    this._inventory = inventoryRepo;
    this._settingsRepo = settingsRepo || null;
    this._productRepo  = productRepo  || null;
  }

  // ── Inventory helpers ──────────────────────────────────────────
  async _isInventoryEnabled() {
    if (this._settingsRepo) return await this._settingsRepo.isInventoryEnabled();
    const Settings = require('../models/Settings');
    const settings = await Settings.findOne({ where: { id: 1 } });
    return settings && !!settings.inventoryEnabled;
  }

  async _shouldTrack(productId) {
    if (this._productRepo) {
      const product = await this._productRepo.getById(productId);
      return product && !!product.trackInventory;
    }
    const Product = require('../models/Product');
    const product = await Product.findByPk(productId);
    return product && !!product.trackInventory;
  }

  async _decrementInventory(productId, qty) {
    if (!await this._isInventoryEnabled() || !await this._shouldTrack(productId)) return;
    const inv = await this._inventory.getByProductId(productId);
    if (inv) {
      const newQty = Math.max(0, (inv.quantity || 0) - (qty || 1));
      await this._inventory.updateByProductId(productId, { quantity: newQty, last_updated: new Date() });
    }
  }

  async _restockInventory(productId, qty) {
    if (!await this._isInventoryEnabled() || !await this._shouldTrack(productId)) return;
    const inv = await this._inventory.getByProductId(productId);
    if (inv) {
      const newQty = (inv.quantity || 0) + (qty || 1);
      await this._inventory.updateByProductId(productId, { quantity: newQty, last_updated: new Date() });
    } else {
      await this._inventory.create({ product_id: productId, quantity: qty || 1, last_updated: new Date() });
    }
  }

  async getAllTables() { return await this._tables.getAll(); }
  async getOpenTables() { return await this._tables.getOpen(); }
  async getTable(id) { return await this._tables.getById(id); }

  async createTable(data) {
    const now = new Date();
    const at = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    const table = await this._tables.create({
      name: data.name, open: true, paid: 0, at,
      owner: data.owner || DEFAULT_OWNER, payMethod: null,
      area: data.area || 'inside', capacity: data.capacity || 4
    });
    await this._logs.add({ time: now.toISOString(), action: 'TABLE_OPEN', user: data.owner || 'system', data: { id: table.id, name: table.name } });
    return table;
  }

  async updateTable(id, fields, user) {
    const result = await this._tables.update(id, fields);
    if (result) {
      await this._logs.add({ time: new Date().toISOString(), action: 'TABLE_UPDATE', user: user || 'system', data: { tableId: id, fields } });
    }
    return result;
  }

  async transferTable(tableId, newOwner, user) {
    const table = await this._tables.getById(tableId);
    if (!table || !table.open) return null;
    const previousOwner = table.owner || DEFAULT_OWNER;
    if (previousOwner === newOwner) return table;
    await this._tables.update(tableId, { owner: newOwner });
    await this._logs.add({ time: new Date().toISOString(), action: 'TABLE_TRANSFER', user: user || 'system', data: { day: this._isoDay(), tableId, tableName: table.name, from: previousOwner, to: newOwner } });
    return await this._tables.getById(tableId);
  }

  async mergeTables(fromTableId, toTableId, user) {
    return await sequelize.transaction(async (transaction) => {
      const tx = { transaction };
      if (fromTableId === toTableId) return null;
      const fromTable = await this._tables.getById(fromTableId, tx);
      const toTable   = await this._tables.getById(toTableId, tx);
      if (!fromTable || !fromTable.open) return null;
      if (!toTable   || !toTable.open)   return null;

      // Move each order from the source table into the target, merging same products
      const fromOrders = await this._orders.getByTableId(fromTableId, tx);
      for (const o of fromOrders) {
        const existing = await this._orders.findByTableAndProduct(toTableId, o.pid, tx);
        if (existing) {
          await this._orders.update(existing.id, { qty: existing.qty + o.qty }, tx);
          await this._orders.delete(o.id, tx);
        } else {
          await this._orders.update(o.id, { tid: toTableId }, tx);
        }
      }

      // Carry over any partial payment already made on the source table
      const newPaid = (toTable.paid || 0) + (fromTable.paid || 0);
      await this._tables.update(toTableId, { paid: newPaid }, tx);

      // Free the source table
      await this._tables.update(fromTableId, { open: false, paid: 0 }, tx);

      await this._logs.add({
        time: new Date().toISOString(), action: 'TABLE_MERGE', user: user || 'system',
        data: { day: this._isoDay(), fromTableId, fromTableName: fromTable.name, toTableId, toTableName: toTable.name }
      }, tx);
      return await this._tables.getById(toTableId, tx);
    });
  }

  async moveTable(fromTableId, toTableId, user) {
    return await sequelize.transaction(async (transaction) => {
      const tx = { transaction };
      if (fromTableId === toTableId) return null;
      const fromTable = await this._tables.getById(fromTableId, tx);
      const toTable   = await this._tables.getById(toTableId, tx);
      if (!fromTable || !fromTable.open) return null;
      if (!toTable || toTable.open) return null; // target must be closed/empty

      const fromOrders = await this._orders.getByTableId(fromTableId, tx);
      for (const o of fromOrders) {
        await this._orders.update(o.id, { tid: toTableId }, tx);
      }

      await this._tables.update(toTableId, {
        open: true,
        owner: fromTable.owner || null,
        at: fromTable.at || null,
        paid: fromTable.paid || 0,
        payMethod: fromTable.payMethod || null
      }, tx);
      await this._tables.update(fromTableId, { open: false, paid: 0, owner: null, at: null, payMethod: null }, tx);

      await this._logs.add({
        time: new Date().toISOString(), action: 'TABLE_MOVE', user: user || 'system',
        data: { day: this._isoDay(), fromTableId, fromTableName: fromTable.name, toTableId, toTableName: toTable.name }
      }, tx);
      return await this._tables.getById(toTableId, tx);
    });
  }

  async getOrders(tableId) { return await this._orders.getByTableId(tableId); }
  async getAllOrders() { return await this._orders.getAll(); }

  async addItem(tableId, product, user) {
    const existing = await this._orders.findByTableAndProduct(tableId, product.id);
    let order;
    if (existing) {
      order = await this._orders.update(existing.id, { qty: existing.qty + 1 });
      await this._decrementInventory(product.id, 1);
    } else {
      order = await this._orders.create({ tid: tableId, pid: product.id, name: product.name, price: product.price, qty: 1 });
      await this._decrementInventory(product.id, 1);
    }
    const table = await this._tables.getById(tableId);
    await this._logs.add({ time: new Date().toISOString(), action: 'ADD_ITEM', user: user || 'system', data: { day: this._isoDay(), tableId, tableName: table ? table.name : '', product: product.name, qty: 1, price: product.price } });
    return order;
  }

  async changeQty(orderId, delta, user) {
    const order = await this._orders.getById(orderId);
    if (!order) return null;
    const table = await this._tables.getById(order.tid);
    if (delta < 0) {
      await this._logs.add({ time: new Date().toISOString(), action: 'CANCEL_ITEM', user: user || 'system', data: { day: this._isoDay(), tableId: order.tid, tableName: table ? table.name : '', product: order.name, qty: 1, price: order.price, mode: 'decrease' } });
      await this._restockInventory(order.pid, Math.abs(delta));
    } else {
      await this._decrementInventory(order.pid, delta);
    }
    const newQty = order.qty + delta;
    if (newQty <= 0) { await this._orders.delete(orderId); return null; }
    return await this._orders.update(orderId, { qty: newQty });
  }

  async removeItem(orderId, user) {
    const order = await this._orders.getById(orderId);
    if (!order) return false;
    const table = await this._tables.getById(order.tid);
    await this._logs.add({ time: new Date().toISOString(), action: 'CANCEL_ITEM', user: user || 'system', data: { day: this._isoDay(), tableId: order.tid, tableName: table ? table.name : '', product: order.name, qty: order.qty, price: order.price, mode: 'remove' } });
    await this._restockInventory(order.pid, order.qty);
    return await this._orders.delete(orderId);
  }

  async tableTotal(tableId, options = {}) {
    const orders = await this._orders.getByTableId(tableId, options);
    return orders.reduce((s, o) => s + (o.price || 0) * (o.qty || 0), 0);
  }

  async tableStatus(tableId, options = {}) {
    const table = await this._tables.getById(tableId, options);
    if (!table) return null;
    const tt = await this.tableTotal(tableId, options);
    const p = table.paid || 0;
    if (tt === 0) return 'empty';
    if (p >= tt) return 'paid';
    if (p > 0) return 'partial';
    return 'unpaid';
  }

  async payFull(tableId, method, user) {
    const tt = await this.tableTotal(tableId);
    const result = await this._tables.update(tableId, { paid: tt, payMethod: method || 'cash' });
    if (result) {
      const table = await this._tables.getById(tableId);
      await this._logs.add({ time: new Date().toISOString(), action: 'PAYMENT', user: user || 'system', data: { day: this._isoDay(), tableId, tableName: table ? table.name : '', total: tt, method: method || 'cash' } });
    }
    return result;
  }

  async payPartial(tableId, amount, user) {
    const table = await this._tables.getById(tableId);
    if (!table) return null;
    const tt = await this.tableTotal(tableId);
    const newPaid = Math.min(tt, (table.paid || 0) + amount);
    const result = await this._tables.update(tableId, { paid: newPaid });
    if (result) {
      await this._logs.add({ time: new Date().toISOString(), action: 'PAYMENT_PARTIAL', user: user || 'system', data: { day: this._isoDay(), tableId, tableName: table.name || '', total: tt, amount, newPaid } });
    }
    return result;
  }

  async resetPayment(tableId, user) {
    const table = await this._tables.getById(tableId);
    const result = await this._tables.update(tableId, { paid: 0, payMethod: null });
    if (result) {
      await this._logs.add({ time: new Date().toISOString(), action: 'PAYMENT_RESET', user: user || 'system', data: { day: this._isoDay(), tableId, tableName: table ? table.name : '' } });
    }
    return result;
  }

  async closeTable(tableId, user) {
    return await sequelize.transaction(async (transaction) => {
      const tx = { transaction };
      const table = await this._tables.getById(tableId, tx);
      if (!table) return null;
      const tt = await this.tableTotal(tableId, tx);
      const status = await this.tableStatus(tableId, tx);
      const items = (await this._orders.getByTableId(tableId, tx)).map(o => ({ id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty }));
      
      // Restock unsold items (for cancelled orders / reversals)
      for (const item of items) {
        if (status === 'unpaid' || item.qty < 0) {
          await this._restockInventory(item.pid, Math.abs(item.qty || 0));
        }
      }
      
      const now = new Date();
      const archiveEntry = { tableId: table.id, table: table.name, total: tt, paid: table.paid || 0, remaining: Math.max(0, tt - (table.paid || 0)), status, payMethod: table.payMethod || 'cash', openedAt: table.at, closedAt: now.toLocaleString(), timestamp: now.getTime(), items, owner: table.owner || DEFAULT_OWNER };
      await this._archive.add(this._isoDay(now), archiveEntry, tx);
      await this._orders.deleteByTableId(tableId, tx);
      await this._tables.update(tableId, { open: false }, tx);
      await this._logs.add({ time: now.toISOString(), action: 'TABLE_CLOSE', user: user || 'system', data: { day: this._isoDay(now), tableId: table.id, tableName: table.name, total: tt, paid: table.paid || 0, remaining: archiveEntry.remaining } }, tx);
      return archiveEntry;
    });
  }

  async closeTableUnpaid(tableId, description, user) {
    return await sequelize.transaction(async (transaction) => {
      const tx = { transaction };
      const table = await this._tables.getById(tableId, tx);
      if (!table) return null;
      const tt = await this.tableTotal(tableId, tx);
      const closeStatus = await this.tableStatus(tableId, tx);
      const items = (await this._orders.getByTableId(tableId, tx)).map(o => ({ id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty }));
      
      // Restock all items on unpaid close
      for (const item of items) {
        await this._restockInventory(item.pid, item.qty || 0);
      }
      
      const now = new Date();
      const archiveDay = this._isoDay(now);
      const archiveTimestamp = now.getTime();
      const closedAt = now.toLocaleString();
      const unpaidEntry = { id: archiveTimestamp, tableId: table.id, table: table.name, description, total: tt, paid: table.paid || 0, remaining: Math.max(0, tt - (table.paid || 0)), openedAt: table.at, closedAt, timestamp: archiveTimestamp, items, owner: table.owner || DEFAULT_OWNER, status: closeStatus, archiveDay, archiveTimestamp, resolved: false };
      await this._unpaid.add(unpaidEntry, tx);
      await this._archive.add(archiveDay, { tableId: table.id, table: table.name, total: tt, paid: table.paid || 0, remaining: unpaidEntry.remaining, status: closeStatus, payMethod: table.payMethod || 'cash', openedAt: table.at, closedAt, timestamp: archiveTimestamp, items, owner: table.owner || DEFAULT_OWNER }, tx);
      await this._orders.deleteByTableId(tableId, tx);
      await this._tables.update(tableId, { open: false }, tx);
      await this._logs.add({ time: now.toISOString(), action: 'TABLE_CLOSE_UNPAID', user: user || 'system', data: { day: this._isoDay(now), tableId: table.id, tableName: table.name, description, total: tt, paid: table.paid || 0, remaining: unpaidEntry.remaining } }, tx);
      return unpaidEntry;
    });
  }

  async endOfDay(user) {
    return await sequelize.transaction(async (transaction) => {
      const tx = { transaction };
      const openTables = await this._tables.getOpen(tx);
      const day = this._isoDay();
      const results = [];
      for (const t of openTables) {
        const tt = await this.tableTotal(t.id, tx);
        const status = await this.tableStatus(t.id, tx);
        const now = new Date();
        const archiveTimestamp = now.getTime() + t.id;
        const closedAt = now.toLocaleString();
        const items = (await this._orders.getByTableId(t.id, tx)).map(o => ({ id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty }));
        await this._archive.add(day, { tableId: t.id, table: t.name, total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0)), status, payMethod: t.payMethod || 'cash', openedAt: t.at, closedAt, timestamp: archiveTimestamp, items, owner: t.owner || DEFAULT_OWNER }, tx);
        if ((status === 'unpaid' && tt > 0) || status === 'partial') {
          await this._unpaid.add({ id: archiveTimestamp, tableId: t.id, table: t.name, description: 'Mbyllje ditore automatike', total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0)), openedAt: t.at, closedAt, timestamp: archiveTimestamp, items, owner: t.owner || DEFAULT_OWNER, status, archiveDay: day, archiveTimestamp, resolved: false }, tx);
        }
        await this._logs.add({ time: new Date().toISOString(), action: 'TABLE_CLOSE_EOD', user: user || 'system', data: { day, tableId: t.id, tableName: t.name, total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0)) } }, tx);
        await this._orders.deleteByTableId(t.id, tx);
        await this._tables.update(t.id, { open: false }, tx);
        results.push({ table: t.name, total: tt, status });
      }
      await this._logs.add({ time: new Date().toISOString(), action: 'END_OF_DAY', user: user || 'system', data: { day, tablesClosed: openTables.length } }, tx);
      return results;
    });
  }

  async getUnpaid() { return await this._unpaid.getAll(); }
  async getUnresolvedUnpaid() { return await this._unpaid.getUnresolved(); }

  async resolveUnpaid(id, user) {
    const existing = await this._unpaid.getById(id);
    if (!existing) return null;
    const resolvedAt = new Date().toLocaleString();
    const entry = await this._unpaid.resolve(id, resolvedAt, { status: 'resolved', paid: existing.total || existing.paid || 0, remaining: 0 });
    if (entry) {
      if (entry.archiveTimestamp) {
        await this._archive.updateByReference(entry.archiveDay, entry.archiveTimestamp, { status: 'resolved', paid: entry.total || existing.total || 0, remaining: 0, resolvedAt });
      }
      await this._logs.add({ time: new Date().toISOString(), action: 'UNPAID_RESOLVED', user: user || 'system', data: { day: this._isoDay(), table: entry.table, description: entry.description, amount: existing.remaining } });
    }
    return entry;
  }

  canManageTable(table, user) {
    if (!table) return false;
    const actor = String(user || '').trim().toLowerCase();
    if (!actor) return false;
    return actor === Roles.ADMIN || actor === String(table.owner || DEFAULT_OWNER).trim().toLowerCase();
  }

  async getArchive() { return await this._archive.getAll(); }
  async getArchiveDays() { return await this._archive.getDays(); }
  async getArchiveByDay(day) { return await this._archive.getByDay(day); }

  async todayClosedTables() { return await this._archive.getByDay(this._isoDay()); }
  async dailyRevenue() { const t = await this.todayClosedTables(); return t.reduce((s, x) => s + (x.total || 0), 0); }
  async dailyClosedCount() { const t = await this.todayClosedTables(); return t.length; }
  async dailyItemsSold() { const t = await this.todayClosedTables(); return t.reduce((s, x) => s + (x.items || []).reduce((n, i) => n + (i.qty || 0), 0), 0); }

  async fullReset(user) {
    await this._tables.setAll([]);
    await this._orders.setAll([]);
    await this._archive.setAll({});
    await this._logs.add({ time: new Date().toISOString(), action: 'FULL_RESET', user: user || 'system', data: {} });
    await this._unpaid.setAll([]);
  }

  /** Expose log history via service — controllers must not reach into private repos. */
  async getLogs() {
    return await this._logs.getAll();
  }

  _isoDay(d) {
    const x = d || new Date();
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
}

module.exports = TableService;
