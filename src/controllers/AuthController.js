const { Roles, RoleLabels } = require('../models/Roles');

class AuthController {
  /** @param {import('../services/AuthService')} service */
  constructor(service) {
    this._service = service;
  }

  /** POST /auth/login */
  login(req, res) {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'username and password required' });

    const user = username.toLowerCase().trim();

    // Admin login
    if (user === Roles.ADMIN) {
      if (this._service.verifyAdmin(password)) {
        return res.json({ role: Roles.ADMIN, user: { name: RoleLabels[Roles.ADMIN], username: Roles.ADMIN } });
      }
      return res.status(401).json({ error: 'Fjalëkalimi i gabuar!' });
    }

    // Staff login (waiter, manager, bartender, cashier, kitchen)
    const waiter = this._service.verifyWaiter(user, password);
    if (waiter) {
      const role = waiter.role || Roles.WAITER;
      return res.json({ role: role, user: { name: waiter.name, username: waiter.username }, mustChangePassword: !!waiter.mustChangePassword });
    }
    return res.status(401).json({ error: 'Përdoruesi ose fjalëkalimi i gabuar!' });
  }

  /** GET /waiters */
  getWaiters(req, res) {
    const waiters = this._service.getAllWaiters().map(w => ({
      username: w.username,
      name: w.name,
      createdAt: w.createdAt
    }));
    res.json(waiters);
  }

  /** POST /waiters */
  createWaiter(req, res) {
    const { username, name, password } = req.body;
    if (!username || !name || !password) return res.status(400).json({ error: 'All fields required' });
    if (password.length < 4) return res.status(400).json({ error: 'Password too short (min 4)' });
    const waiter = this._service.createWaiter({ username: username.toLowerCase().trim(), name, password });
    if (!waiter) return res.status(409).json({ error: 'Ky përdorues ekziston!' });
    res.status(201).json({ username: waiter.username, name: waiter.name, createdAt: waiter.createdAt });
  }

  /** DELETE /waiters/:username */
  deleteWaiter(req, res) {
    const ok = this._service.deleteWaiter(req.params.username);
    if (!ok) return res.status(404).json({ error: 'Waiter not found' });
    res.json({ ok: true });
  }

  /** POST /auth/change-password (admin changes own password) */
  changeAdminPassword(req, res) {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'currentPassword and newPassword required' });
    }
    const result = this._service.changeAdminPassword(currentPassword, newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  }
}

module.exports = AuthController;
