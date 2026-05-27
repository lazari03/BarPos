/* ===================================================================
   AuthService — Authentication business logic (Sequelize version)
   =================================================================== */

const { Roles } = require('../models/Roles');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  hashPassword,
  verifyPassword,
  needsRehash,
  sha256
} = require('../utils/PasswordCrypto');

const MIN_PASSWORD_LEN = 8;
const ADMIN_BOOTSTRAP_FILE = path.join(__dirname, '../../data/admin-bootstrap-password.txt');

class AuthService {
  /**
   * @param {import('../repositories/WaiterRepository')} waiterRepo
   * @param {import('../repositories/LogRepository')} [logRepo]
   * @param {import('../repositories/SettingsRepository')} [settingsRepo]
   */
  constructor(waiterRepo, logRepo, settingsRepo) {
    this._waiters      = waiterRepo;
    this._logs         = logRepo      || null;
    this._settingsRepo = settingsRepo || null;
  }

  _isLegacyDefaultHash(value) {
    return String(value || '') === sha256('admin');
  }

  _buildBootstrapPassword() {
    const envPass = String(process.env.BARPOS_INITIAL_ADMIN_PASSWORD || '').trim();
    if (envPass.length >= MIN_PASSWORD_LEN) return envPass;
    return crypto.randomBytes(12).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  }

  _writeBootstrapPassword(password, reason) {
    try {
      const text = [
        'BarPOS admin bootstrap password',
        'reason=' + reason,
        'createdAt=' + new Date().toISOString(),
        'username=admin',
        'password=' + password,
        ''
      ].join('\n');
      fs.writeFileSync(ADMIN_BOOTSTRAP_FILE, text, { encoding: 'utf8', mode: 0o600 });
      console.warn('[SECURITY] Admin password was bootstrapped. Check data/admin-bootstrap-password.txt and rotate it immediately.');
    } catch (err) {
      console.warn('[SECURITY] Failed to persist bootstrap admin password file:', err.message);
    }
  }

  async _ensureSecureAdminHash() {
    if (this._settingsRepo) {
      const row = await this._settingsRepo.get();
      if (!row) {
        await this._settingsRepo.ensureRow();
        const bootstrapPass = this._buildBootstrapPassword();
        await this._settingsRepo.setAdminPassHash(hashPassword(bootstrapPass));
        this._writeBootstrapPassword(bootstrapPass, 'settings_missing');
        return await this._settingsRepo.get();
      }
      if (this._isLegacyDefaultHash(row.adminPassHash)) {
        const bootstrapPass = this._buildBootstrapPassword();
        await this._settingsRepo.setAdminPassHash(hashPassword(bootstrapPass));
        this._writeBootstrapPassword(bootstrapPass, 'legacy_default_hash');
      }
      return await this._settingsRepo.get();
    }
    // Fallback: direct model access (when settingsRepo not injected)
    const Settings = require('../models/Settings');
    let settings = await Settings.findOne({ where: { id: 1 } });
    if (!settings) {
      const bootstrapPass = this._buildBootstrapPassword();
      settings = await Settings.create({ id: 1, adminPassHash: hashPassword(bootstrapPass) });
      this._writeBootstrapPassword(bootstrapPass, 'settings_missing');
      return settings;
    }
    if (this._isLegacyDefaultHash(settings.adminPassHash)) {
      const bootstrapPass = this._buildBootstrapPassword();
      await settings.update({ adminPassHash: hashPassword(bootstrapPass) });
      this._writeBootstrapPassword(bootstrapPass, 'legacy_default_hash');
    }
    return settings;
  }

  // Admin password hash in settings table
  async _getAdminHash() {
    if (this._settingsRepo) {
      await this._ensureSecureAdminHash();
      return await this._settingsRepo.getAdminPassHash();
    }
    const settings = await this._ensureSecureAdminHash();
    return settings.adminPassHash;
  }

  async _setAdminHash(nextHash) {
    if (this._settingsRepo) {
      await this._settingsRepo.setAdminPassHash(nextHash);
      return;
    }
    const settings = await this._ensureSecureAdminHash();
    await settings.update({ adminPassHash: nextHash });
  }

  // Verify admin credentials
  async verifyAdmin(password) {
    const stored = await this._getAdminHash();
    const ok = verifyPassword(password, stored);
    if (ok && needsRehash(stored)) {
      await this._setAdminHash(hashPassword(password));
    }
    return ok;
  }

  // Change admin password
  async changeAdminPassword(currentPassword, newPassword) {
    const valid = await this.verifyAdmin(currentPassword);
    if (!valid) {
      return { ok: false, error: 'Fjalëkalimi aktual është i gabuar!' };
    }
    if (!newPassword || newPassword.length < MIN_PASSWORD_LEN) {
      return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 8 shkronja!' };
    }
    await this._setAdminHash(hashPassword(newPassword));
    if (this._logs) {
      await this._logs.add({ time: new Date().toISOString(), action: 'ADMIN_PASSWORD_CHANGE', user: 'admin', data: {} });
    }
    return { ok: true };
  }

  // Verify waiter credentials; returns waiter object or null
  async verifyWaiter(username, password) {
    const waiter = await this._waiters.getByUsername(username);
    if (!waiter) return null;
    if (verifyPassword(password, waiter.passHash)) {
      if (needsRehash(waiter.passHash)) {
        await this._waiters.update(username, {
          passHash: hashPassword(password)
        });
        return await this._waiters.getByUsername(username);
      }
      return waiter;
    }
    return null;
  }

  async changeWaiterPassword(username, newPassword, force = false) {
    if (!newPassword || newPassword.length < MIN_PASSWORD_LEN) return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 8 shkronja!' };
    const waiter = await this._waiters.getByUsername(username);
    if (!waiter) return { ok: false, error: 'Waiter not found' };
    await this._waiters.update(username, {
      passHash: hashPassword(newPassword),
      mustChangePassword: false
    });
    if (this._logs) {
      await this._logs.add({ time: new Date().toISOString(), action: 'WAITER_PASSWORD_CHANGE', user: username, data: { username } });
    }
    return { ok: true };
  }

  async adminSetWaiterPassword(username, newPassword) {
    if (!newPassword || newPassword.length < MIN_PASSWORD_LEN) return { ok: false, error: 'Fjalëkalimi i ri duhet të ketë së paku 8 shkronja!' };
    const waiter = await this._waiters.getByUsername(username);
    if (!waiter) return { ok: false, error: 'Waiter not found' };
    await this._waiters.update(username, {
      passHash: hashPassword(newPassword),
      mustChangePassword: true
    });
    if (this._logs) {
      await this._logs.add({ time: new Date().toISOString(), action: 'ADMIN_SET_WAITER_PASSWORD', user: 'admin', data: { username } });
    }
    return { ok: true };
  }

  // Waiter CRUD
  async getAllWaiters() {
    return await this._waiters.getAll();
  }

  async getWaiterByUsername(username) {
    return await this._waiters.getByUsername(String(username || '').toLowerCase());
  }

  async createWaiter(data) {
    if (!data.username || !data.password) return null;
    if (data.username === Roles.ADMIN) return null;
    if (await this._waiters.getByUsername(data.username)) return null;
    const waiter = await this._waiters.create({
      username: data.username.toLowerCase(),
      name: data.name || data.username,
      passHash: hashPassword(data.password),
      role: data.role || Roles.WAITER,
      createdAt: new Date()
    });
    if (waiter && this._logs) {
      await this._logs.add({ time: new Date().toISOString(), action: 'WAITER_CREATE', user: 'admin', data: { username: data.username, role: data.role || Roles.WAITER } });
    }
    return waiter;
  }

  async deleteWaiter(username) {
    const deleted = await this._waiters.delete(username);
    if (deleted && this._logs) {
      await this._logs.add({ time: new Date().toISOString(), action: 'WAITER_DELETE', user: 'admin', data: { username } });
    }
    return deleted;
  }
}

module.exports = AuthService;
