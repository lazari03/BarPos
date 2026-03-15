/* ===================================================================
   SyncController — HTTP handler for /api/data and /api/version
   Provides backward-compatible client sync endpoints
   =================================================================== */

class SyncController {
  /**
   * @param {import('../services/SyncService')} syncService
   * @param {import('../database/JsonDatabase')} db
   */
  constructor(syncService, db) {
    this._sync = syncService;
    this._db = db;
  }

  /** GET /api/version */
  getVersion(req, res) {
    res.json({ version: this._sync.getVersion() });
  }

  /** GET /api/data — full snapshot for client */
  getData(req, res) {
    const data = this._sync.getFullSnapshot();
    // Transform to legacy client format
    const clientData = {
      state: {
        tables: data.tables || [],
        orders: data.orders || [],
        products: data.products || [],
        ntid: (data.counters || {}).nextTableId || 1,
        noid: (data.counters || {}).nextOrderId || 1,
        npid: (data.counters || {}).nextProductId || 30,
        nbid: (data.counters || {}).nextBillId || 1,
        cur: null,
        mod: null,
        epid: null
      },
      archive: data.archive || {},
      log: data.logs || [],
      unpaid: data.unpaid || [],
      waiters: data.waiters || [],
      inventory: data.inventory || [],
      settings: data.settings || { inventoryEnabled: false },
      eodReports: data.eodReports || []
    };
    res.json(clientData);
  }

  /** POST /api/data — accept full client snapshot (backward compat) */
  setData(req, res) {
    const body = req.body;
    if (!body) return res.status(400).json({ error: 'Invalid data' });

    // Transform from legacy client format to database format
    const dbData = {
      products: body.state ? body.state.products || [] : body.products || [],
      tables: body.state ? body.state.tables || [] : body.tables || [],
      orders: body.state ? body.state.orders || [] : body.orders || [],
      archive: body.archive || {},
      logs: body.log || body.logs || [],
      unpaid: body.unpaid || [],
      waiters: body.waiters || [],
      inventory: body.inventory || [],
      settings: body.settings || { inventoryEnabled: false },
      eodReports: body.eodReports || [],
      counters: body.state ? {
        nextTableId: body.state.ntid || 1,
        nextOrderId: body.state.noid || 1,
        nextProductId: body.state.npid || 30,
        nextBillId: body.state.nbid || 1
      } : (body.counters || {})
    };

    this._db.replaceAll(dbData);
    res.json({ ok: true });
  }
}

module.exports = SyncController;
