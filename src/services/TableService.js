/* ===================================================================
   TableService — Business logic for tables and orders
   Depends on: TableRepository, OrderRepository, ArchiveRepository,
               UnpaidRepository, LogRepository, Roles
   =================================================================== */

const { DEFAULT_OWNER } = require('../models/Roles');

class TableService {
  constructor(tableRepo, orderRepo, archiveRepo, unpaidRepo, logRepo) {
    this._tables = tableRepo;
    this._orders = orderRepo;
    this._archive = archiveRepo;
    this._unpaid = unpaidRepo;
    this._logs = logRepo;
  }

  /* ── Table CRUD ───────────────────────────────────────────────── */

  getAllTables() { return this._tables.getAll(); }
  getOpenTables() { return this._tables.getOpen(); }
  getTable(id) { return this._tables.getById(id); }

  createTable(data) {
    const now = new Date();
    const at = now.getHours().toString().padStart(2, '0') + ':' +
               now.getMinutes().toString().padStart(2, '0');
    const table = this._tables.create({
      name: data.name,
      open: true,
      paid: 0,
      at: at,
      owner: data.owner || DEFAULT_OWNER,
      payMethod: null,
      area: data.area || 'inside',
      capacity: data.capacity || 4
    });
    this._logs.add({
      time: now.toISOString(),
      action: 'TABLE_OPEN',
      user: data.owner || 'system',
      data: { id: table.id, name: table.name }
    });
    return table;
  }

  updateTable(id, fields) {
    return this._tables.update(id, fields);
  }

  transferTable(tableId, newOwner, user) {
    const table = this._tables.getById(tableId);
    if (!table || !table.open) return null;
    const previousOwner = table.owner || DEFAULT_OWNER;
    if (previousOwner === newOwner) return table;
    this._tables.update(tableId, { owner: newOwner });
    this._logs.add({
      time: new Date().toISOString(),
      action: 'TABLE_TRANSFER',
      user: user || 'system',
      data: {
        day: this._isoDay(),
        tableId,
        tableName: table.name,
        from: previousOwner,
        to: newOwner
      }
    });
    return this._tables.getById(tableId);
  }

  /* ── Order Management ─────────────────────────────────────────── */

  getOrders(tableId) { return this._orders.getByTableId(tableId); }
  getAllOrders() { return this._orders.getAll(); }

  addItem(tableId, product, user) {
    const existing = this._orders.findByTableAndProduct(tableId, product.id);
    let order;
    if (existing) {
      order = this._orders.update(existing.id, { qty: existing.qty + 1 });
    } else {
      order = this._orders.create({
        tid: tableId,
        pid: product.id,
        name: product.name,
        price: product.price,
        qty: 1
      });
    }
    const table = this._tables.getById(tableId);
    this._logs.add({
      time: new Date().toISOString(),
      action: 'ADD_ITEM',
      user: user || 'system',
      data: {
        day: this._isoDay(),
        tableId,
        tableName: table ? table.name : '',
        product: product.name,
        qty: 1,
        price: product.price
      }
    });
    return order;
  }

  changeQty(orderId, delta, user) {
    const order = this._orders.getById(orderId);
    if (!order) return null;
    const table = this._tables.getById(order.tid);

    if (delta < 0) {
      this._logs.add({
        time: new Date().toISOString(),
        action: 'CANCEL_ITEM',
        user: user || 'system',
        data: {
          day: this._isoDay(),
          tableId: order.tid,
          tableName: table ? table.name : '',
          product: order.name,
          qty: 1,
          price: order.price,
          mode: 'decrease'
        }
      });
    }

    const newQty = order.qty + delta;
    if (newQty <= 0) {
      this._orders.delete(orderId);
      return null;
    }
    return this._orders.update(orderId, { qty: newQty });
  }

  removeItem(orderId, user) {
    const order = this._orders.getById(orderId);
    if (!order) return false;
    const table = this._tables.getById(order.tid);
    this._logs.add({
      time: new Date().toISOString(),
      action: 'CANCEL_ITEM',
      user: user || 'system',
      data: {
        day: this._isoDay(),
        tableId: order.tid,
        tableName: table ? table.name : '',
        product: order.name,
        qty: order.qty,
        price: order.price,
        mode: 'remove'
      }
    });
    return this._orders.delete(orderId);
  }

  /* ── Table Total / Status ─────────────────────────────────────── */

  tableTotal(tableId) {
    const orders = this._orders.getByTableId(tableId);
    return orders.reduce((s, o) => s + o.price * o.qty, 0);
  }

  tableStatus(tableId) {
    const table = this._tables.getById(tableId);
    if (!table) return null;
    const tt = this.tableTotal(tableId);
    const p = table.paid || 0;
    if (tt === 0) return 'empty';
    if (p >= tt) return 'paid';
    if (p > 0) return 'partial';
    return 'unpaid';
  }

  /* ── Payment ──────────────────────────────────────────────────── */

  payFull(tableId, method) {
    const tt = this.tableTotal(tableId);
    return this._tables.update(tableId, { paid: tt, payMethod: method || 'cash' });
  }

  payPartial(tableId, amount) {
    const table = this._tables.getById(tableId);
    if (!table) return null;
    const tt = this.tableTotal(tableId);
    const newPaid = Math.min(tt, (table.paid || 0) + amount);
    return this._tables.update(tableId, { paid: newPaid });
  }

  resetPayment(tableId) {
    return this._tables.update(tableId, { paid: 0, payMethod: null });
  }

  /* ── Close / Archive ──────────────────────────────────────────── */

  closeTable(tableId, user) {
    const table = this._tables.getById(tableId);
    if (!table) return null;
    const tt = this.tableTotal(tableId);
    const status = this.tableStatus(tableId);
    const items = this._orders.getByTableId(tableId).map(o => ({
      id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty
    }));

    const now = new Date();
    const archiveEntry = {
      tableId: table.id,
      table: table.name,
      total: tt,
      paid: table.paid || 0,
      remaining: Math.max(0, tt - (table.paid || 0)),
      status,
      payMethod: table.payMethod || 'cash',
      openedAt: table.at,
      closedAt: now.toLocaleString(),
      timestamp: now.getTime(),
      items,
      owner: table.owner || DEFAULT_OWNER
    };

    this._archive.add(this._isoDay(now), archiveEntry);
    this._orders.deleteByTableId(tableId);
    this._tables.update(tableId, { open: false });

    this._logs.add({
      time: now.toISOString(),
      action: 'TABLE_CLOSE',
      user: user || 'system',
      data: {
        day: this._isoDay(now),
        tableId: table.id,
        tableName: table.name,
        total: tt,
        paid: table.paid || 0,
        remaining: archiveEntry.remaining
      }
    });

    return archiveEntry;
  }

  closeTableUnpaid(tableId, description, user) {
    const table = this._tables.getById(tableId);
    if (!table) return null;
    const tt = this.tableTotal(tableId);
    const items = this._orders.getByTableId(tableId).map(o => ({
      id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty
    }));

    const now = new Date();
    const unpaidEntry = {
      id: now.getTime(),
      tableId: table.id,
      table: table.name,
      description,
      total: tt,
      paid: table.paid || 0,
      remaining: Math.max(0, tt - (table.paid || 0)),
      openedAt: table.at,
      closedAt: now.toLocaleString(),
      timestamp: now.getTime(),
      items,
      resolved: false
    };
    this._unpaid.add(unpaidEntry);

    // Also archive
    this._archive.add(this._isoDay(now), {
      tableId: table.id,
      table: table.name,
      total: tt,
      paid: table.paid || 0,
      remaining: unpaidEntry.remaining,
      status: this.tableStatus(tableId),
      payMethod: table.payMethod || 'cash',
      openedAt: table.at,
      closedAt: now.toLocaleString(),
      timestamp: now.getTime(),
      items,
      owner: table.owner || DEFAULT_OWNER
    });

    this._orders.deleteByTableId(tableId);
    this._tables.update(tableId, { open: false });

    this._logs.add({
      time: now.toISOString(),
      action: 'TABLE_CLOSE_UNPAID',
      user: user || 'system',
      data: {
        day: this._isoDay(now),
        tableId: table.id,
        tableName: table.name,
        description,
        total: tt,
        paid: table.paid || 0,
        remaining: unpaidEntry.remaining
      }
    });

    return unpaidEntry;
  }

  /* ── End of Day ───────────────────────────────────────────────── */

  endOfDay(user) {
    const openTables = this._tables.getOpen();
    const day = this._isoDay();
    const results = [];

    for (const t of openTables) {
      const tt = this.tableTotal(t.id);
      const status = this.tableStatus(t.id);
      const items = this._orders.getByTableId(t.id).map(o => ({
        id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty
      }));

      // Archive
      this._archive.add(day, {
        tableId: t.id,
        table: t.name,
        total: tt,
        paid: t.paid || 0,
        remaining: Math.max(0, tt - (t.paid || 0)),
        status,
        payMethod: t.payMethod || 'cash',
        openedAt: t.at,
        closedAt: new Date().toLocaleString(),
        timestamp: Date.now(),
        items,
        owner: t.owner || DEFAULT_OWNER
      });

      // If unpaid, add to unpaid list
      if ((status === 'unpaid' && tt > 0) || status === 'partial') {
        this._unpaid.add({
          id: Date.now() + t.id,
          tableId: t.id,
          table: t.name,
          description: 'Mbyllje ditore automatike',
          total: tt,
          paid: t.paid || 0,
          remaining: Math.max(0, tt - (t.paid || 0)),
          openedAt: t.at,
          closedAt: new Date().toLocaleString(),
          timestamp: Date.now(),
          items,
          resolved: false
        });
      }

      this._logs.add({
        time: new Date().toISOString(),
        action: 'TABLE_CLOSE_EOD',
        user: user || 'system',
        data: {
          day,
          tableId: t.id,
          tableName: t.name,
          total: tt,
          paid: t.paid || 0,
          remaining: Math.max(0, tt - (t.paid || 0))
        }
      });

      this._orders.deleteByTableId(t.id);
      this._tables.update(t.id, { open: false });
      results.push({ table: t.name, total: tt, status });
    }

    this._logs.add({
      time: new Date().toISOString(),
      action: 'END_OF_DAY',
      user: user || 'system',
      data: { day, tablesClosed: openTables.length }
    });

    return results;
  }

  /* ── Unpaid ───────────────────────────────────────────────────── */

  getUnpaid() { return this._unpaid.getAll(); }
  getUnresolvedUnpaid() { return this._unpaid.getUnresolved(); }

  resolveUnpaid(id, user) {
    const entry = this._unpaid.resolve(id, new Date().toLocaleString());
    if (entry) {
      this._logs.add({
        time: new Date().toISOString(),
        action: 'UNPAID_RESOLVED',
        user: user || 'system',
        data: {
          day: this._isoDay(),
          table: entry.table,
          description: entry.description,
          amount: entry.remaining
        }
      });
    }
    return entry;
  }

  /* ── Archive ──────────────────────────────────────────────────── */

  getArchive() { return this._archive.getAll(); }
  getArchiveDays() { return this._archive.getDays(); }
  getArchiveByDay(day) { return this._archive.getByDay(day); }

  /* ── Daily Stats ──────────────────────────────────────────────── */

  todayClosedTables() {
    return this._archive.getByDay(this._isoDay());
  }

  dailyRevenue() {
    return this.todayClosedTables().reduce((s, t) => s + (t.total || 0), 0);
  }

  dailyClosedCount() {
    return this.todayClosedTables().length;
  }

  dailyItemsSold() {
    return this.todayClosedTables().reduce((s, t) =>
      s + (t.items || []).reduce((n, i) => n + (i.qty || 0), 0), 0);
  }

  /* ── Full Reset ───────────────────────────────────────────────── */

  fullReset(user) {
    this._tables.setAll([]);
    this._orders.setAll([]);
    this._archive.setAll({});
    this._logs.add({
      time: new Date().toISOString(),
      action: 'FULL_RESET',
      user: user || 'system',
      data: {}
    });
    this._unpaid.setAll([]);
  }

  /* ── Helpers ──────────────────────────────────────────────────── */

  _isoDay(d) {
    const x = d || new Date();
    return x.getFullYear() + '-' +
      String(x.getMonth() + 1).padStart(2, '0') + '-' +
      String(x.getDate()).padStart(2, '0');
  }
}

module.exports = TableService;
