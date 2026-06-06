class ShiftService {
  constructor(shiftRepo, logRepo) {
    this._shifts = shiftRepo;
    this._logs = logRepo;
  }

  async listAll() {
    const shifts = await this._shifts.getAll();
    return shifts.map(s => ({
      id: String(s.id), name: s.name, day: s.day, status: s.status,
      openedAt: s.openedAt, closedAt: s.closedAt,
      openedBy: s.openedBy, closedBy: s.closedBy,
      tablesClosed: s.tablesClosed, grossRevenue: Number(s.grossRevenue || 0),
      paidRevenue: Number(s.paidRevenue || 0),
      outstandingAmount: Number(s.outstandingAmount || 0),
      itemsSold: s.itemsSold, cancels: s.cancels, unpaidCount: s.unpaidCount,
      note: s.note || ''
    }));
  }

  async getById(id) {
    const s = await this._shifts.getById(id);
    if (!s) return null;
    return { ...s.toJSON(), id: String(s.id) };
  }

  async getActive() {
    const s = await this._shifts.getActive();
    if (!s) return null;
    return { ...s.toJSON(), id: String(s.id) };
  }

  async open(data, user) {
    // Close any previously open shift before opening a new one
    await this._shifts.closeAll();

    const id = Date.now();
    const shift = await this._shifts.create({
      id,
      name: data.name || 'Turn',
      day: data.day,
      status: 'open',
      openedAt: data.openedAt || new Date().toISOString(),
      openedBy: user || 'admin',
      tablesClosed: 0, grossRevenue: 0, paidRevenue: 0,
      outstandingAmount: 0, itemsSold: 0, cancels: 0, unpaidCount: 0,
      tables: [], products: [], note: data.note || ''
    });
    await this._logs.add({
      time: new Date().toISOString(),
      action: 'SHIFT_OPEN',
      user: user || 'admin',
      data: { shiftId: String(id), name: shift.name, day: shift.day }
    });
    return { ...shift.toJSON(), id: String(shift.id) };
  }

  async close(id, data, user) {
    const shift = await this._shifts.update(id, {
      status: 'closed',
      closedAt: data.closedAt || new Date().toISOString(),
      closedBy: user || 'admin',
      tablesClosed: data.tablesClosed || 0,
      grossRevenue: data.grossRevenue || 0,
      paidRevenue: data.paidRevenue || 0,
      outstandingAmount: data.outstandingAmount || 0,
      itemsSold: data.itemsSold || 0,
      cancels: data.cancels || 0,
      unpaidCount: data.unpaidCount || 0,
      tables: data.tables || [],
      products: data.products || [],
      note: data.note || ''
    });
    if (!shift) return null;
    await this._logs.add({
      time: new Date().toISOString(),
      action: 'SHIFT_CLOSE',
      user: user || 'admin',
      data: {
        shiftId: String(id),
        day: shift.day,
        tablesClosed: shift.tablesClosed,
        grossRevenue: Number(shift.grossRevenue || 0),
        paidRevenue: Number(shift.paidRevenue || 0)
      }
    });
    return { ...shift.toJSON(), id: String(shift.id) };
  }
}

module.exports = ShiftService;
