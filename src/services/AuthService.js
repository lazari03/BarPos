/* ===================================================================
   AuthService — Authentication business logic
   Depends on: WaiterRepository, Roles, JsonDatabase
   =================================================================== */

const crypto = require('crypto');
const { Roles } = require('../models/Roles');

class AuthService {
  /**
   * @param {import('../repositories/WaiterRepository')} waiterRepo
   * @param {import('../database/JsonDatabase')} db
   */
  constructor(waiterRepo, db) {
    this._waiters = waiterRepo;
    this._db = db;
    this._defaultAdminHash = AuthService.hashPassword('admin');
  }

  /** SHA-256 hash (server-side, sync) */
  static hashPassword(pw) {
    return crypto.createHash('sha256').update(pw, 'utf8').digest('hex');
  }

  /** Get stored admin password hash, or default */
  _getAdminHash() {
    const settings = this._db.getCollection('settings') || {};
    return settings.adminPassHash || this._defaultAdminHash;
  }

  /** Verify admin credentials */
  verifyAdmin(password) {
    const hash = AuthService.hashPassword(password);
    return hash === this._getAdminHash();
  }

  /** Change admin password */
  changeAdminPassword(currentPassword, newPassword) {
    if (!this.verifyAdmin(currentPassword)) {
      return { ok: false, error: 'Fjalëkalimi aktual është i gabuar!' };
    }
    if (!newPassword || newPassword.length < 4) {
      return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 4 shkronja!' };
    }
    const settings = this._db.getCollection('settings') || {};
    settings.adminPassHash = AuthService.hashPassword(newPassword);
    this._db.setCollection('settings', settings);
    return { ok: true };
  }

  /** Verify waiter credentials; returns waiter object or null */

  verifyWaiter(username, password) {
    const waiter = this._waiters.getByUsername(username);
    if (!waiter) return null;
    const hash = AuthService.hashPassword(password);
    if (hash === waiter.passHash) {
      return waiter;
    }
    return null;
  }

  changeWaiterPassword(username, newPassword, force = false) {
    if (!newPassword || newPassword.length < 4) return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 4 shkronja!' };
    const waiter = this._waiters.getByUsername(username);
    if (!waiter) return { ok: false, error: 'Waiter not found' };
    this._waiters.update(username, {
      passHash: AuthService.hashPassword(newPassword),
      mustChangePassword: false
    });
    return { ok: true };
  }

  adminSetWaiterPassword(username, newPassword) {
    if (!newPassword || newPassword.length < 4) return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 4 shkronja!' };
    const waiter = this._waiters.getByUsername(username);
    if (!waiter) return { ok: false, error: 'Waiter not found' };
    this._waiters.update(username, {
      passHash: AuthService.hashPassword(newPassword),
      mustChangePassword: true
    });
    return { ok: true };
  }

  /* ── Waiter CRUD ──────────────────────────────────────────────── */

  getAllWaiters() {
    return this._waiters.getAll();
  }

  createWaiter(data) {
    if (!data.username || !data.name || !data.password) return null;
    if (data.username === Roles.ADMIN) return null;
    if (this._waiters.getByUsername(data.username)) return null;
    return this._waiters.create({
      username: data.username.toLowerCase(),
      name: data.name,
      role: data.role || Roles.WAITER,
      passHash: AuthService.hashPassword(data.password),
      createdAt: new Date().toLocaleString()
    });
  }

  deleteWaiter(username) {
    return this._waiters.delete(username);
  }
}

module.exports = AuthService;
