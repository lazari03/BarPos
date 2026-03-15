/* ===================================================================
   Bar POS — Client Application Logic
   ===================================================================
   This is the UI rendering layer. All business logic lives on the
   server side (services/controllers). The client fetches data via
   the /api/data sync endpoint and renders the UI.
   =================================================================== */

// ─── State ───────────────────────────────────────────────────────────

// ─── Roles Enum & Permissions (mirrors src/models/Roles.js) ──────────
var AppConfig = window.AppConfig || {};
var Roles = AppConfig.Roles || Object.freeze({ ADMIN: 'admin', MANAGER: 'manager', BARTENDER: 'bartender', WAITER: 'waiter', CASHIER: 'cashier', KITCHEN: 'kitchen' });
var RoleLabels = AppConfig.RoleLabels || Object.freeze({ admin: 'Admin', manager: 'Menaxher', bartender: 'Barmen', waiter: 'Kamarier', cashier: 'Arkëtar', kitchen: 'Kuzhinier' });
var STAFF_ROLES = AppConfig.STAFF_ROLES || ['manager', 'bartender', 'waiter', 'cashier', 'kitchen'];
var DEFAULT_OWNER = AppConfig.DEFAULT_OWNER || Roles.ADMIN;
var Permissions = AppConfig.Permissions || Object.freeze({});

function can(permission) {
  var perm = Permissions[permission];
  return perm ? perm[_role] === true : false;
}

/** Check if current user owns the table (or is admin/manager) */
function isOwner(t) {
  if (!t) return false;
  if (can('VIEW_ALL_TABLES')) return true;
  return t.owner === (_currentUser ? _currentUser.username : '');
}

var S = {
  tables: [],
  orders: [],
  products: [],
  ntid: 1,
  noid: 1,
  npid: 30,
  nbid: 1,
  cur: null,
  mod: null,
  epid: null
};

// ─── Default Products ────────────────────────────────────────────────
var DP = (AppConfig.DP || []).map(function (p) { return Object.assign({}, p); });


// ─── Storage Helpers (file-backed via server API) ────────────────────

var _archive = {};
var _eodReports = [];
var _log = [];
var _unpaid = [];
var _waiters = [];
var _inventory = [];
var _settings = { inventoryEnabled: false };
var _productSelectMode = false;
var _selectedProductIds = [];
var _saving = false;
var _dirty = false;
var _role = null;
var _currentUser = null;

function loadFromFile(callback) {
  fetch('/api/data')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data.state) {
        Object.assign(S, data.state);
      }
      _archive = data.archive || {};
      _log = data.log || [];
      _unpaid = data.unpaid || [];
      _waiters = data.waiters || [];
      _eodReports = data.eodReports || [];
      _inventory = data.inventory || [];
      _settings = data.settings || { inventoryEnabled: false };
      ensureInventoryRows();
      if (callback) callback();
    })
    .catch(function (e) {
      console.warn('Could not load data, using defaults:', e);
      if (callback) callback();
    });
}

function saveToFile() {
  _dirty = true;
  if (_saving) return;
  _saving = true;
  _dirty = false;
  var payload = JSON.stringify({
    state: {
      tables: S.tables, orders: S.orders, products: S.products,
      ntid: S.ntid, noid: S.noid, npid: S.npid, nbid: S.nbid,
      cur: S.cur, mod: S.mod, epid: S.epid
    },
    archive: _archive,
    log: _log,
    unpaid: _unpaid,
    waiters: _waiters,
    eodReports: _eodReports,
    inventory: _inventory,
    settings: _settings
  }, null, 2);
  fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload })
    .catch(function (e) { console.warn('Save failed:', e); })
    .finally(function () {
      _saving = false;
      if (_dirty) saveToFile();
    });
}

function getArchive() { return _archive; }
function setArchive(v) { _archive = v; saveToFile(); }

function getLog() { return _log; }
function setLog(v) { _log = v; saveToFile(); }

function getUnpaid() { return _unpaid; }
function setUnpaid(v) { _unpaid = v; saveToFile(); }

function getWaiters() { return _waiters; }
function setWaiters(v) { _waiters = v; saveToFile(); }

function getInventory() { return _inventory; }
function setInventory(v) { _inventory = v; saveToFile(); }

function getSettingsData() { return _settings; }
function setSettingsData(v) { _settings = v; saveToFile(); }

function isInventoryEnabled() {
  return !!(_settings && _settings.inventoryEnabled);
}

function ensureInventoryRows() {
  if (_inventoryService) return _inventoryService.ensureRows();
  var changed = false;
  var beforeLen = _inventory.length;
  S.products.forEach(function (p) {
    var row = _inventory.find(function (r) { return r.pid === p.id; });
    if (!row) {
      _inventory.push({ pid: p.id, qty: 0, minQty: 0, updatedAt: dtStamp() });
      changed = true;
    } else if (typeof row.minQty === 'undefined' || row.minQty === null) {
      row.minQty = 0;
      changed = true;
    }
  });
  _inventory = _inventory.filter(function (r) {
    return S.products.some(function (p) { return p.id === r.pid; });
  });
  if (_inventory.length !== beforeLen) changed = true;
  if (changed) saveToFile();
}

function getStockQty(pid) {
  if (_inventoryService) return _inventoryService.getStockQty(pid);
  var row = _inventory.find(function (r) { return r.pid === pid; });
  return row ? Number(row.qty || 0) : 0;
}

function getStockMinQty(pid) {
  if (_inventoryService) return _inventoryService.getStockMinQty(pid);
  var row = _inventory.find(function (r) { return r.pid === pid; });
  return row ? Number(row.minQty || 0) : 0;
}


// ─── Password Hashing (SHA-256 via Web Crypto) ───────────────────

async function hashPassword(pw) {
  var enc = new TextEncoder().encode(pw);
  var buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}


// ─── Authentication ─────────────────────────────────────────────────

var ADMIN_USER = Roles.ADMIN;
var ADMIN_PASS_HASH = null;

function isAdmin() { return _role === Roles.ADMIN; }
function isManager() { return _role === Roles.MANAGER; }
function isBartender() { return _role === Roles.BARTENDER; }
function isWaiter() { return _role === Roles.WAITER; }
function isCashier() { return _role === Roles.CASHIER; }
function isKitchen() { return _role === Roles.KITCHEN; }

async function doLogin() {
  var user = document.getElementById('login-user').value.trim().toLowerCase();
  var pass = document.getElementById('login-pass').value;
  var errEl = document.getElementById('login-err');
  errEl.textContent = '';

  if (!user || !pass) {
    errEl.textContent = 'Plotso të gjitha fushat!';
    return;
  }

  // Use backend for login
  try {
    var resp = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user, password: pass })
    });
    var data = await resp.json();
    if (!resp.ok) {
      errEl.textContent = data && data.error ? data.error : 'Gabim gjatë hyrjes!';
      return;
    }
    // If mustChangePassword, show force password modal
    if (data.mustChangePassword) {
      window._pendingUser = user;
      document.getElementById('login-screen').style.display = 'none';
      document.getElementById('force-new-pass').value = '';
      document.getElementById('force-conf-pass').value = '';
      document.getElementById('forcepass-err').textContent = '';
      document.getElementById('m-forcepass').style.display = 'block';
      document.getElementById('mo').classList.add('open');
      return;
    }
    // Success: set user/role and show app
    _role = data.role;
    _currentUser = { name: data.name, username: data.username };
    showApp();
  } catch (e) {
    errEl.textContent = 'Gabim rrjeti!';
  }
}
// Forced password change for waiter
async function doForcePasswordChange() {
  var newPass = document.getElementById('force-new-pass').value;
  var confPass = document.getElementById('force-conf-pass').value;
  var errEl = document.getElementById('forcepass-err');
  errEl.textContent = '';
  if (!newPass || newPass.length < 4) {
    errEl.textContent = 'Fjalëkalimi duhet të ketë së paku 4 shkronja!';
    return;
  }
  if (newPass !== confPass) {
    errEl.textContent = 'Fjalëkalimet nuk përputhen!';
    return;
  }
  try {
    var resp = await fetch('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: window._pendingUser, newPassword: newPass })
    });
    var data = await resp.json();
    if (!resp.ok) {
      errEl.textContent = data && data.error ? data.error : 'Gabim gjatë ndryshimit!';
      return;
    }
    // Success: close modal, log in user
    document.getElementById('m-forcepass').style.display = 'none';
    document.getElementById('mo').classList.remove('open');
    // Now log in with new password
    document.getElementById('login-user').value = window._pendingUser;
    document.getElementById('login-pass').value = newPass;
    window._pendingUser = null;
    await doLogin();
  } catch (e) {
    errEl.textContent = 'Gabim rrjeti!';
  }
}

function doLogout() {
  _role = null;
  _currentUser = null;
  try { sessionStorage.removeItem('pos_session'); } catch (e) {}
  document.getElementById('app').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('login-user').value = '';
  document.getElementById('login-pass').value = '';
  document.getElementById('login-err').textContent = '';
  Object.keys(Roles).forEach(function (k) { document.body.classList.remove('role-' + Roles[k]); });
}

function showApp() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').style.display = 'flex';

  Object.keys(Roles).forEach(function (k) { document.body.classList.remove('role-' + Roles[k]); });
  document.body.classList.add('role-' + _role);

  var label = _currentUser.name + ' (' + RoleLabels[_role] + ')';
  document.getElementById('sb-user').textContent = label;

  try {
    sessionStorage.setItem('pos_session', JSON.stringify({ role: _role, user: _currentUser }));
  } catch (e) {}

  _lastOrderCount = S.orders.reduce(function (s, o) { return s + o.qty; }, 0);

  if (can('RECEIVE_NOTIFICATIONS')) requestNotifyPermission();

  goDash();
}


// ─── Utility ─────────────────────────────────────────────────────────

var AppUtils = window.AppUtils || {};

function isoDay(d) {
  if (AppUtils.isoDay) return AppUtils.isoDay(d);
  var x = d || new Date();
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

function dtStamp(d) {
  if (AppUtils.dtStamp) return AppUtils.dtStamp(d);
  var x = d || new Date();
  return x.toLocaleString();
}

function sv() { saveToFile(); }

function ld() {
  if (!S.products || S.products.length === 0) {
    S.products = DP.map(function (p) { return Object.assign({}, p); });
  }
}

function f(v)    { return AppUtils.money ? AppUtils.money(v) : (v || 0).toFixed(2); }
function tot(id) { return S.orders.filter(function (o) { return o.tid === id; }).reduce(function (s, o) { return s + o.price * o.qty; }, 0); }
function paid(t) { return t.paid || 0; }
function debt(t) { return Math.max(0, tot(t.id) - paid(t)); }

function stat(t) {
  var tt = tot(t.id), p = paid(t);
  if (tt === 0) return 'empty';
  if (p >= tt)  return 'paid';
  if (p > 0)    return 'partial';
  return 'unpaid';
}

function gT(id)  { return S.tables.find(function (t) { return t.id === id; }); }
function openT() { return S.tables.filter(function (t) { return t.open; }); }

function myOpenT() {
  if (can('VIEW_ALL_TABLES') || can('VIEW_OWN_TABLES')) return openT();
  return [];
}

function esc(s) {
  return AppUtils.escapeHtml
    ? AppUtils.escapeHtml(s)
    : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}


// ─── View Switching ──────────────────────────────────────────────────

function sv2(id) {
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('act'); });
  document.getElementById(id).classList.add('act');
}

function sn(id) {
  document.querySelectorAll('.sb-btn').forEach(function (b) { b.classList.remove('act'); });
  if (id) {
    var e = document.getElementById(id);
    if (e) e.classList.add('act');
  }
}


// ─── Logging ─────────────────────────────────────────────────────────

function logAction(type, data) {
  var log = getLog();
  var actor = (_currentUser && _currentUser.username) ? _currentUser.username : Roles.ADMIN;
  log.unshift({
    timestamp: Date.now(),
    time: dtStamp(),
    type: type,
    actor: actor,
    data: data || {}
  });
  setLog(log);
}


