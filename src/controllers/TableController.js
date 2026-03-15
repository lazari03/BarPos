/* ===================================================================
   TableController — HTTP handler for /tables endpoints
   =================================================================== */

class TableController {
  /** @param {import('../services/TableService')} service */
  constructor(service) {
    this._service = service;
  }

  /** GET /tables */
  getAll(req, res) { res.json(this._service.getAllTables()); }

  /** GET /tables/open */
  getOpen(req, res) { res.json(this._service.getOpenTables()); }

  /** GET /tables/:id */
  getById(req, res) {
    const t = this._service.getTable(parseInt(req.params.id));
    if (!t) return res.status(404).json({ error: 'Table not found' });
    res.json(t);
  }

  /** POST /tables */
  create(req, res) {
    const { name, owner, area, capacity } = req.body;
    if (!name) return res.status(400).json({ error: 'name required' });
    res.status(201).json(this._service.createTable({ name, owner, area, capacity }));
  }

  /** PUT /tables/:id */
  update(req, res) {
    const t = this._service.updateTable(parseInt(req.params.id), req.body);
    if (!t) return res.status(404).json({ error: 'Table not found' });
    res.json(t);
  }

  /** POST /tables/:id/items */
  addItem(req, res) {
    const { product, user } = req.body;
    if (!product || !product.id) return res.status(400).json({ error: 'product required' });
    const order = this._service.addItem(parseInt(req.params.id), product, user);
    res.status(201).json(order);
  }

  /** GET /tables/:id/orders */
  getOrders(req, res) {
    res.json(this._service.getOrders(parseInt(req.params.id)));
  }

  /** PUT /orders/:id/qty */
  changeQty(req, res) {
    const { delta, user } = req.body;
    const result = this._service.changeQty(parseInt(req.params.id), delta, user);
    res.json({ ok: true, order: result });
  }

  /** DELETE /orders/:id */
  removeItem(req, res) {
    const ok = this._service.removeItem(parseInt(req.params.id), req.body.user);
    res.json({ ok });
  }

  /** POST /tables/:id/pay */
  pay(req, res) {
    const { method, amount } = req.body;
    const tid = parseInt(req.params.id);
    let result;
    if (amount !== undefined) {
      result = this._service.payPartial(tid, parseFloat(amount));
    } else {
      result = this._service.payFull(tid, method);
    }
    if (!result) return res.status(404).json({ error: 'Table not found' });
    res.json(result);
  }

  /** POST /tables/:id/reset-payment */
  resetPayment(req, res) {
    const t = this._service.resetPayment(parseInt(req.params.id));
    if (!t) return res.status(404).json({ error: 'Table not found' });
    res.json(t);
  }

  /** POST /tables/:id/transfer */
  transfer(req, res) {
    const { newOwner, user } = req.body;
    if (!newOwner) return res.status(400).json({ error: 'newOwner required' });
    const t = this._service.transferTable(parseInt(req.params.id), newOwner, user);
    if (!t) return res.status(404).json({ error: 'Table not found or not open' });
    res.json(t);
  }

  /** POST /tables/:id/close */
  close(req, res) {
    const { user } = req.body;
    const entry = this._service.closeTable(parseInt(req.params.id), user);
    if (!entry) return res.status(404).json({ error: 'Table not found' });
    res.json(entry);
  }

  /** POST /tables/:id/close-unpaid */
  closeUnpaid(req, res) {
    const { description, user } = req.body;
    if (!description) return res.status(400).json({ error: 'description required' });
    const entry = this._service.closeTableUnpaid(parseInt(req.params.id), description, user);
    if (!entry) return res.status(404).json({ error: 'Table not found' });
    res.json(entry);
  }

  /** GET /tables/:id/total */
  getTotal(req, res) {
    const tid = parseInt(req.params.id);
    res.json({ total: this._service.tableTotal(tid), status: this._service.tableStatus(tid) });
  }

  /** POST /end-of-day */
  endOfDay(req, res) {
    const { user } = req.body;
    const results = this._service.endOfDay(user);
    res.json({ ok: true, closed: results });
  }

  /** POST /full-reset */
  fullReset(req, res) {
    const { user } = req.body;
    this._service.fullReset(user);
    res.json({ ok: true });
  }

  /* ── Archive / Unpaid / Stats ─────────────────────────────────── */

  getArchive(req, res) { res.json(this._service.getArchive()); }
  getArchiveDays(req, res) { res.json(this._service.getArchiveDays()); }
  getArchiveByDay(req, res) { res.json(this._service.getArchiveByDay(req.params.day)); }

  getUnpaid(req, res) { res.json(this._service.getUnpaid()); }
  resolveUnpaid(req, res) {
    const { user } = req.body;
    const entry = this._service.resolveUnpaid(parseInt(req.params.id), user);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    res.json(entry);
  }

  getDailyStats(req, res) {
    res.json({
      revenue: this._service.dailyRevenue(),
      closedCount: this._service.dailyClosedCount(),
      itemsSold: this._service.dailyItemsSold(),
      closedTables: this._service.todayClosedTables()
    });
  }

  getLogs(req, res) {
    const logRepo = this._service._logs; // accessible through service
    res.json(logRepo.getAll());
  }
}

module.exports = TableController;
