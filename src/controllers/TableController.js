/* ===================================================================
   TableController — HTTP handler for /tables endpoints
   =================================================================== */

const { Roles, hasPermission } = require('../models/Roles');

class TableController {
  constructor(service) {
    this._service = service;
  }

  _actor(req) {
    if (req && req.auth && req.auth.username) return req.auth.username;
    return req && req.body && req.body.user ? req.body.user : '';
  }

  _role(req) {
    if (req && req.auth && req.auth.role) return req.auth.role;
    return '';
  }

  _requirePermission(req, res, permission, message) {
    const role = this._role(req);
    if (role && hasPermission(role, permission)) return true;
    res.status(403).json({ error: message || 'Nuk ke leje për këtë veprim.' });
    return false;
  }

  _canViewTable(req, table) {
    if (!table) return false;
    const role = this._role(req);
    if (role && hasPermission(role, 'VIEW_ALL_TABLES')) return true;
    if (!(role && hasPermission(role, 'VIEW_OWN_TABLES'))) return false;
    const actor = this._actor(req);
    return !!actor && table.owner === actor;
  }

  _visibleTables(req, tables) {
    const role = this._role(req);
    if (role && hasPermission(role, 'VIEW_ALL_TABLES')) return tables;
    if (!(role && hasPermission(role, 'VIEW_OWN_TABLES'))) return [];
    const actor = this._actor(req);
    if (!actor) return [];
    return (tables || []).filter((table) => table.owner === actor);
  }

  async getAll(req, res) {
    res.json(this._visibleTables(req, await this._service.getAllTables()));
  }

  async getOpen(req, res) {
    res.json(this._visibleTables(req, await this._service.getOpenTables()));
  }

  async getById(req, res) {
    const t = await this._service.getTable(parseInt(req.params.id));
    if (!t) return res.status(404).json({ error: 'Table not found' });
    if (!this._canViewTable(req, t)) return res.status(403).json({ error: 'Nuk ke leje për këtë tavolinë.' });
    res.json(t);
  }

  async create(req, res) {
    const { name, owner, area, capacity } = req.body;
    if (!name) return res.status(400).json({ error: 'name required' });
    if (!this._requirePermission(req, res, 'CREATE_TABLE', 'Nuk ke leje të hapësh tavolina.')) return;
    res.status(201).json(await this._service.createTable({ name, owner: owner || this._actor(req), area, capacity }));
  }

  async update(req, res) {
    const tableId = parseInt(req.params.id);
    const current = await this._service.getTable(tableId);
    if (!current) return res.status(404).json({ error: 'Table not found' });
    if (!this._service.canManageTable(current, this._actor(req))) {
      return res.status(403).json({ error: 'Vetëm pronari i tavolinës ose admini mund ta ndryshojë.' });
    }
    const t = await this._service.updateTable(tableId, req.body, this._actor(req));
    if (!t) return res.status(404).json({ error: 'Table not found' });
    res.json(t);
  }

  async addItem(req, res) {
    const { product } = req.body;
    if (!product || !product.id) return res.status(400).json({ error: 'product required' });
    if (!this._requirePermission(req, res, 'ADD_ITEM', 'Nuk ke leje të shtosh artikuj.')) return;
    const order = await this._service.addItem(parseInt(req.params.id), product, this._actor(req));
    res.status(201).json(order);
  }

  async getOrders(req, res) {
    const table = await this._service.getTable(parseInt(req.params.id));
    if (!table) return res.status(404).json({ error: 'Table not found' });
    if (!this._canViewTable(req, table)) return res.status(403).json({ error: 'Nuk ke leje për këtë tavolinë.' });
    res.json(await this._service.getOrders(parseInt(req.params.id)));
  }

  async changeQty(req, res) {
    const { delta } = req.body;
    if (typeof delta !== 'number') return res.status(400).json({ error: 'delta required' });
    const permission = delta < 0 ? 'DECREASE_QTY' : 'ADD_ITEM';
    const message = delta < 0 ? 'Nuk ke leje të ulësh sasinë.' : 'Nuk ke leje të shtosh artikuj.';
    if (!this._requirePermission(req, res, permission, message)) return;
    const result = await this._service.changeQty(parseInt(req.params.id), delta, this._actor(req));
    res.json({ ok: true, order: result });
  }

  async removeItem(req, res) {
    if (!this._requirePermission(req, res, 'CANCEL_ITEM', 'Nuk ke leje të anulosh artikuj.')) return;
    const ok = await this._service.removeItem(parseInt(req.params.id), this._actor(req));
    res.json({ ok });
  }

  async pay(req, res) {
    const { method, amount } = req.body;
    const tid = parseInt(req.params.id);
    const permission = amount !== undefined ? 'PAY_PARTIAL' : 'PAY_FULL';
    const message = amount !== undefined ? 'Nuk ke leje për pagesë të pjesshme.' : 'Nuk ke leje për pagesë.';
    if (!this._requirePermission(req, res, permission, message)) return;
    const actor = this._actor(req);
    const result = amount !== undefined
      ? await this._service.payPartial(tid, parseFloat(amount), actor)
      : await this._service.payFull(tid, method, actor);
    if (!result) return res.status(404).json({ error: 'Table not found' });
    res.json(result);
  }

  async resetPayment(req, res) {
    if (!this._requirePermission(req, res, 'RESET_PAYMENT', 'Nuk ke leje të rivendosësh pagesën.')) return;
    const t = await this._service.resetPayment(parseInt(req.params.id), this._actor(req));
    if (!t) return res.status(404).json({ error: 'Table not found' });
    res.json(t);
  }

  async transfer(req, res) {
    const { newOwner } = req.body;
    if (!newOwner) return res.status(400).json({ error: 'newOwner required' });
    if (this._role(req) !== Roles.ADMIN) return res.status(403).json({ error: 'Vetëm admini mund ta transferojë tavolinën.' });
    const t = await this._service.transferTable(parseInt(req.params.id), newOwner, this._actor(req));
    if (!t) return res.status(404).json({ error: 'Table not found or not open' });
    res.json(t);
  }

  async merge(req, res) {
    const { toTableId } = req.body;
    if (!toTableId) return res.status(400).json({ error: 'toTableId required' });
    if (this._role(req) !== Roles.ADMIN) return res.status(403).json({ error: 'Vetëm admini mund të bashkojë tavolinat.' });
    const result = await this._service.mergeTables(parseInt(req.params.id), parseInt(toTableId), this._actor(req));
    if (!result) return res.status(400).json({ error: 'Bashkimi dështoi. Kontrollo që të dyja tavolinat janë të hapura dhe të ndryshme.' });
    res.json(result);
  }

  async move(req, res) {
    const { toTableId } = req.body;
    if (!toTableId) return res.status(400).json({ error: 'toTableId required' });
    if (this._role(req) !== Roles.ADMIN) return res.status(403).json({ error: 'Vetëm admini mund të transferojë tavolinën.' });
    const result = await this._service.moveTable(parseInt(req.params.id), parseInt(toTableId), this._actor(req));
    if (!result) return res.status(400).json({ error: 'Transferimi dështoi. Tavolina burimore duhet të jetë e hapur dhe ajo destinuese e lirë.' });
    res.json(result);
  }

  async close(req, res) {
    const tableId = parseInt(req.params.id);
    const current = await this._service.getTable(tableId);
    if (!current) return res.status(404).json({ error: 'Table not found' });
    const actor = this._actor(req);
    if (!this._service.canManageTable(current, actor)) return res.status(403).json({ error: 'Vetëm pronari i tavolinës ose admini mund ta mbyllë.' });
    const entry = await this._service.closeTable(tableId, actor);
    if (!entry) return res.status(404).json({ error: 'Table not found' });
    res.json(entry);
  }

  async closeUnpaid(req, res) {
    const { description } = req.body;
    if (!description) return res.status(400).json({ error: 'description required' });
    const tableId = parseInt(req.params.id);
    const current = await this._service.getTable(tableId);
    if (!current) return res.status(404).json({ error: 'Table not found' });
    const actor = this._actor(req);
    if (!this._service.canManageTable(current, actor)) return res.status(403).json({ error: 'Vetëm pronari i tavolinës ose admini mund ta mbyllë.' });
    const entry = await this._service.closeTableUnpaid(tableId, description, actor);
    if (!entry) return res.status(404).json({ error: 'Table not found' });
    res.json(entry);
  }

  async getTotal(req, res) {
    const tid = parseInt(req.params.id);
    const table = await this._service.getTable(tid);
    if (!table) return res.status(404).json({ error: 'Table not found' });
    if (!this._canViewTable(req, table)) return res.status(403).json({ error: 'Nuk ke leje për këtë tavolinë.' });
    res.json({ total: await this._service.tableTotal(tid), status: await this._service.tableStatus(tid) });
  }

  async endOfDay(req, res) {
    if (this._role(req) !== Roles.ADMIN) return res.status(403).json({ error: 'Vetëm admini lejohet.' });
    const results = await this._service.endOfDay(this._actor(req));
    res.json({ ok: true, closed: results });
  }

  async fullReset(req, res) {
    if (this._role(req) !== Roles.ADMIN) return res.status(403).json({ error: 'Vetëm admini lejohet.' });
    await this._service.fullReset(this._actor(req));
    res.json({ ok: true });
  }

  async getArchive(req, res) {
    if (!this._requirePermission(req, res, 'VIEW_ARCHIVE', 'Nuk ke leje për arkivën.')) return;
    res.json(await this._service.getArchive());
  }

  async getArchiveDays(req, res) {
    if (!this._requirePermission(req, res, 'VIEW_ARCHIVE', 'Nuk ke leje për arkivën.')) return;
    res.json(await this._service.getArchiveDays());
  }

  async getArchiveByDay(req, res) {
    if (!this._requirePermission(req, res, 'VIEW_ARCHIVE', 'Nuk ke leje për arkivën.')) return;
    res.json(await this._service.getArchiveByDay(req.params.day));
  }

  async getUnpaid(req, res) {
    if (!this._requirePermission(req, res, 'RESOLVE_UNPAID', 'Nuk ke leje për faturat e papaguara.')) return;
    res.json(await this._service.getUnpaid());
  }

  async resolveUnpaid(req, res) {
    if (!this._requirePermission(req, res, 'RESOLVE_UNPAID', 'Nuk ke leje të zgjidhësh faturat e papaguara.')) return;
    const entry = await this._service.resolveUnpaid(parseInt(req.params.id), this._actor(req));
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    res.json(entry);
  }

  async getDailyStats(req, res) {
    if (!this._requirePermission(req, res, 'VIEW_DAILY_REPORT', 'Nuk ke leje për raportin ditor.')) return;
    res.json({
      revenue: await this._service.dailyRevenue(),
      closedCount: await this._service.dailyClosedCount(),
      itemsSold: await this._service.dailyItemsSold(),
      closedTables: await this._service.todayClosedTables()
    });
  }

  async getLogs(req, res) {
    if (!this._requirePermission(req, res, 'VIEW_LOG', 'Nuk ke leje për regjistrin.')) return;
    res.json(await this._service.getLogs());
  }
}

module.exports = TableController;
