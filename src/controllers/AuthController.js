const { Roles, RoleLabels, STAFF_ROLES, hasPermission } = require('../models/Roles');

class AuthController {
  constructor(service, sessionAuth) {
    this._service = service;
    this._sessionAuth = sessionAuth;
  }

  _isAdmin(req) {
    return !!(req && req.auth && req.auth.role === Roles.ADMIN);
  }

  _getAuthUsername(req) {
    return req && req.auth && req.auth.username ? req.auth.username : '';
  }

  _requireAdmin(req, res) {
    if (this._isAdmin(req)) return true;
    res.status(403).json({ error: 'Vetëm admini lejohet.' });
    return false;
  }

  _requirePermission(req, res, permission, errorMessage) {
    if (req && req.auth && hasPermission(req.auth.role, permission)) return true;
    res.status(403).json({ error: errorMessage || 'Nuk ke leje për këtë veprim.' });
    return false;
  }

  _cookieOptions(req) {
    const forwarded = req && req.headers ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : '';
    const host = req && req.headers ? String(req.headers.host || '') : '';
    const secureHost = /\.ngrok(?:-free)?\.app$/i.test(host) || /\.ngrok\.io$/i.test(host) || host === 'boracic-eve-bonded.ngrok-free.dev';
    return {
      secure: !!(process.env.BARPOS_SECURE_COOKIE === '1' || forwarded === 'https' || secureHost || (req && req.socket && req.socket.encrypted))
    };
  }

  _setSession(res, payload, req) {
    if (this._sessionAuth) {
      res.setHeader('Set-Cookie', this._sessionAuth.buildSetCookie(payload, this._cookieOptions(req)));
    }
  }

  async login(req, res) {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'username and password required' });
    const user = username.toLowerCase().trim();

    if (user === Roles.ADMIN) {
      if (await this._service.verifyAdmin(password)) {
        const sessionUser = { name: RoleLabels[Roles.ADMIN], username: Roles.ADMIN, role: Roles.ADMIN };
        this._setSession(res, sessionUser, req);
        return res.json({ role: Roles.ADMIN, user: { name: sessionUser.name, username: sessionUser.username }, name: sessionUser.name, username: sessionUser.username });
      }
      return res.status(401).json({ error: 'Fjalëkalimi i gabuar!' });
    }

    const waiter = await this._service.verifyWaiter(user, password);
    if (waiter) {
      const role = waiter.role || Roles.WAITER;
      const sessionUser = { name: waiter.name, username: waiter.username, role };
      this._setSession(res, sessionUser, req);
      return res.json({ role, user: { name: waiter.name, username: waiter.username }, name: waiter.name, username: waiter.username, mustChangePassword: !!waiter.mustChangePassword });
    }
    return res.status(401).json({ error: 'Përdoruesi ose fjalëkalimi i gabuar!' });
  }

  async getSession(req, res) {
    if (!req.auth || !req.auth.username || !req.auth.role) {
      return res.status(401).json({ error: 'No active session' });
    }
    if (req.auth.role === Roles.ADMIN) {
      return res.json({ role: Roles.ADMIN, user: { name: RoleLabels[Roles.ADMIN], username: Roles.ADMIN }, name: RoleLabels[Roles.ADMIN], username: Roles.ADMIN, mustChangePassword: false });
    }
    const waiter = await this._service.getWaiterByUsername(req.auth.username);
    if (!waiter) {
      if (this._sessionAuth) res.setHeader('Set-Cookie', this._sessionAuth.buildClearCookie(this._cookieOptions(req)));
      return res.status(401).json({ error: 'Session expired' });
    }
    res.json({ role: waiter.role || Roles.WAITER, user: { name: waiter.name, username: waiter.username }, name: waiter.name, username: waiter.username, mustChangePassword: !!waiter.mustChangePassword });
  }

  logout(req, res) {
    if (this._sessionAuth) res.setHeader('Set-Cookie', this._sessionAuth.buildClearCookie(this._cookieOptions(req)));
    res.json({ ok: true });
  }

  async getWaiters(req, res) {
    if (!this._requirePermission(req, res, 'MANAGE_WAITERS', 'Nuk ke leje për stafin.')) return;
    const waiters = (await this._service.getAllWaiters()).map(w => ({
      username: w.username, name: w.name, role: w.role || Roles.WAITER,
      mustChangePassword: !!w.mustChangePassword, createdAt: w.createdAt
    }));
    res.json(waiters);
  }

  async createWaiter(req, res) {
    if (!this._requirePermission(req, res, 'MANAGE_WAITERS', 'Nuk ke leje për stafin.')) return;
    const { username, name, password, role } = req.body;
    if (!username || !name || !password) return res.status(400).json({ error: 'All fields required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password too short (min 8)' });
    const safeRole = STAFF_ROLES.includes(role) ? role : Roles.WAITER;
    const waiter = await this._service.createWaiter({ username: username.toLowerCase().trim(), name, password, role: safeRole });
    if (!waiter) return res.status(409).json({ error: 'Ky përdorues ekziston!' });
    res.status(201).json({ username: waiter.username, name: waiter.name, role: waiter.role || Roles.WAITER, mustChangePassword: !!waiter.mustChangePassword, createdAt: waiter.createdAt });
  }

  async deleteWaiter(req, res) {
    if (!this._requirePermission(req, res, 'MANAGE_WAITERS', 'Nuk ke leje për stafin.')) return;
    const ok = await this._service.deleteWaiter(req.params.username);
    if (!ok) return res.status(404).json({ error: 'Waiter not found' });
    res.json({ ok: true });
  }

  async changePassword(req, res) {
    if (!req.auth || !req.auth.username || !req.auth.role) {
      return res.status(401).json({ error: 'Duhet të identifikohesh përsëri.' });
    }
    if (req.body && req.body.currentPassword) {
      return this.changeAdminPassword(req, res);
    }
    const { newPassword } = req.body || {};
    const actor = this._getAuthUsername(req);
    if (!actor || actor === Roles.ADMIN) {
      return res.status(400).json({ error: 'Ky operacion nuk lejohet për adminin pa fjalëkalimin aktual.' });
    }
    const result = await this._service.changeWaiterPassword(actor, newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  }

  async changeAdminPassword(req, res) {
    if (!this._requireAdmin(req, res)) return;
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword required' });
    const result = await this._service.changeAdminPassword(currentPassword, newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  }

  async adminResetWaiterPassword(req, res) {
    if (!this._requirePermission(req, res, 'MANAGE_WAITERS', 'Nuk ke leje për stafin.')) return;
    const username = String((req.body && req.body.username) || '').trim().toLowerCase();
    const newPassword = req.body ? req.body.newPassword : '';
    if (!username || !newPassword) return res.status(400).json({ error: 'username and newPassword required' });
    const result = await this._service.adminSetWaiterPassword(username, newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  }
}

module.exports = AuthController;
