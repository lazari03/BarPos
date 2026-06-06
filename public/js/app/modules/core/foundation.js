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

function isAdminUser() {
  return _role === Roles.ADMIN || (_currentUser && _currentUser.username === Roles.ADMIN);
}

/** Check if current user owns the table, or is the admin override */
function isOwner(t) {
  if (!t) return false;
  var actor = _currentUser ? _currentUser.username : '';
  return isAdminUser() || t.owner === actor;
}

function canViewTable(t) {
  if (!t) return false;
  if (can('VIEW_ALL_TABLES')) return true;
  if (!can('VIEW_OWN_TABLES')) return false;
  var actor = _currentUser ? _currentUser.username : '';
  return !!actor && t.owner === actor;
}

function archiveStatusMeta(status) {
  switch (status) {
    case 'paid':
      return { label: 'PAGUAR', className: 'bp' };
    case 'partial':
      return { label: 'PJESERISHT', className: 'bpa' };
    case 'resolved':
      return { label: 'SHLYER', className: 'bp' };
    case 'empty':
      return { label: 'BOSH', className: 'bu' };
    default:
      return { label: 'PA PAGUAR', className: 'bu' };
  }
}

var S = {
  tables: [],
  orders: [],
  products: [],
  slots: [],
  ntid: 1,
  noid: 1,
  npid: 1,
  nbid: 1,
  nslid: 1,
  cur: null,
  mod: null,
  epid: null
};

// ─── Storage Helpers (file-backed via server API) ────────────────────

var _archive = {};
var _eodReports = [];
var _log = [];
var _unpaid = [];
var _waiters = [];
var _inventory = [];
var DEFAULT_BAR_NAME = 'Bar';
var _settings = {
  inventoryEnabled: false,
  restoreContext: null,
  waiterStoreMigrated: false,
  barName: DEFAULT_BAR_NAME
};
var _productSelectMode = false;
var _selectedProductIds = [];
var _saving = false;
var _dirty = false;
var _role = null;
var _currentUser = null;
var _syncBaseSnapshot = null;
var LAST_VIEW_STORAGE_KEY = 'barpos:last-view';
var _SLOTS_LOCAL_KEY = 'barpos_map_v1';

// Slots are local-only — never overwritten by server sync
function saveSlotsLocal() {
  try {
    localStorage.setItem(_SLOTS_LOCAL_KEY, JSON.stringify({ slots: S.slots, nslid: S.nslid }));
  } catch (e) {}
}

function loadSlotsLocal() {
  try {
    var raw = localStorage.getItem(_SLOTS_LOCAL_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function cloneSyncData(data) {
  return JSON.parse(JSON.stringify(data || {}));
}

function normalizeBarName(value) {
  var name = String(value == null ? '' : value).trim();
  return name || DEFAULT_BAR_NAME;
}

function normalizeSettings(settings) {
  var next = settings && typeof settings === 'object'
    ? cloneSyncData(settings)
    : {};
  next.inventoryEnabled = !!next.inventoryEnabled;
  next.restoreContext = next.restoreContext == null
    ? null
    : cloneSyncData(next.restoreContext);
  next.waiterStoreMigrated = !!next.waiterStoreMigrated;
  next.barName = normalizeBarName(next.barName);
  next.mapLocked = !!next.mapLocked;
  next.areas = Array.isArray(next.areas) ? next.areas : null;
  next.lastEodAt = Number(next.lastEodAt) > 0 ? Number(next.lastEodAt) : 0;
  if (next.partyMode && typeof next.partyMode === 'object') {
    next.partyMode.enabled = !!next.partyMode.enabled;
    next.partyMode.multiplier = Number(next.partyMode.multiplier) > 0 ? Number(next.partyMode.multiplier) : 1.5;
  } else {
    next.partyMode = { enabled: false, multiplier: 1.5 };
  }
  return next;
}

function isPartyMode() {
  return !!(_settings && _settings.partyMode && _settings.partyMode.enabled);
}

function getPartyMultiplier() {
  var m = _settings && _settings.partyMode && Number(_settings.partyMode.multiplier);
  return (m && m > 1) ? m : 1.5;
}

function setPartyMode(enabled, multiplier) {
  if (!_settings.partyMode) _settings.partyMode = { enabled: false, multiplier: 1.5 };
  _settings.partyMode.enabled = !!enabled;
  if (multiplier != null && Number(multiplier) > 0) {
    _settings.partyMode.multiplier = Number(multiplier);
  }
  sv();
  if (enabled && typeof setDashMode === 'function') {
    setDashMode('list');
  } else if (typeof rDash === 'function') {
    rDash();
  }
  if (typeof rPartyModeUI === 'function') rPartyModeUI();
}

function isMapLocked() { return !!(_settings && _settings.mapLocked); }

function setMapLocked(locked) {
  _settings = normalizeSettings(_settings);
  _settings.mapLocked = !!locked;
  saveToFile();
}

function normalizeClientSyncSnapshot(data) {
  var next = cloneSyncData(data);
  next.state = next.state || {};
  next.archive = next.archive || {};
  next.log = next.log || [];
  next.unpaid = next.unpaid || [];
  next.waiters = next.waiters || [];
  next.eodReports = next.eodReports || [];
  next.inventory = next.inventory || [];
  next.settings = normalizeSettings(next.settings);
  next.state.tables = next.state.tables || [];
  next.state.orders = next.state.orders || [];
  next.state.products = next.state.products || [];
  next.state.slots = next.state.slots || [];
  next.state.ntid = next.state.ntid || 1;
  next.state.noid = next.state.noid || 1;
  next.state.npid = next.state.npid || 1;
  next.state.nbid = next.state.nbid || 1;
  next.state.nslid = next.state.nslid || 1;
  next.state.cur = next.state.cur || null;
  next.state.mod = next.state.mod || null;
  next.state.epid = next.state.epid || null;
  return next;
}

function applyClientSyncSnapshot(data) {
  var next = normalizeClientSyncSnapshot(data);
  // cur, mod, epid are client-only navigation state — the server always
  // returns null for these. Preserve whatever the client currently has.
  var keepCur  = S.cur;
  var keepMod  = S.mod;
  var keepEpid = S.epid;
  Object.assign(S, next.state);
  if (keepCur  != null) S.cur  = keepCur;
  if (keepMod  != null) S.mod  = keepMod;
  if (keepEpid != null) S.epid = keepEpid;
  _archive = next.archive;
  _log = next.log;
  _unpaid = next.unpaid;
  _waiters = next.waiters;
  _eodReports = next.eodReports;
  _inventory = next.inventory;
  _settings = normalizeSettings(next.settings);
  ensureInventoryRows();
  // Map slots are local-only — localStorage always wins over the server copy
  var localSlots = loadSlotsLocal();
  if (localSlots && Array.isArray(localSlots.slots)) {
    S.slots = localSlots.slots;
    if (localSlots.nslid) S.nslid = localSlots.nslid;
  }
}

function captureClientSyncSnapshot() {
  return {
    state: {
      tables: S.tables,
      orders: S.orders,
      products: S.products,
      slots: S.slots,
      ntid: S.ntid,
      noid: S.noid,
      npid: S.npid,
      nbid: S.nbid,
      nslid: S.nslid,
      cur: S.cur,
      mod: S.mod,
      epid: S.epid
    },
    archive: _archive,
    log: _log,
    unpaid: _unpaid,
    waiters: _waiters,
    eodReports: _eodReports,
    inventory: _inventory,
    settings: _settings
  };
}

function setSyncBaseSnapshot(data) {
  _syncBaseSnapshot = normalizeClientSyncSnapshot(data);
}

function getSyncBaseSnapshot() {
  return _syncBaseSnapshot ? cloneSyncData(_syncBaseSnapshot) : null;
}

function loadFromFile(callback) {
  var request = typeof syncHealthFetch === 'function'
    ? syncHealthFetch('/api/data', null, 7000)
    : fetch('/api/data');
  request
    .then(function (r) {
      if (!r.ok) throw new Error('Load failed');
      return r.json();
    })
    .then(function (data) {
      if (typeof _syncVersion !== 'undefined' && data && data.version) _syncVersion = data.version;
      applyClientSyncSnapshot(data);
      setSyncBaseSnapshot(data);
      if (typeof clearSyncHealth === 'function') clearSyncHealth();
      if (callback) callback(true);
    })
    .catch(function (e) {
      if (typeof setSyncHealth === 'function') {
        setSyncHealth(
          'warn',
          e && e.syncMessage
            ? e.syncMessage
            : 'Gjendja nuk u rifreskua. Shtyp Riprovo.'
        );
      }
      if (callback) callback(false);
    });
}

function saveToFile() {
  _dirty = true;
  if (_saving) return;
  _saving = true;
  _dirty = false;
  var payloadData = captureClientSyncSnapshot();
  if (typeof _syncVersion !== 'undefined' && _syncVersion) payloadData.baseVersion = _syncVersion;
  var payload = JSON.stringify(payloadData, null, 2);
  fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload })
    .then(function (resp) {
      if (!resp.ok) throw new Error('Save failed');
      return resp.json();
    })
    .then(function (result) {
      if (result && result.version && typeof _syncVersion !== 'undefined') {
        _syncVersion = result.version;
      }
      setSyncBaseSnapshot(payloadData);
    })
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
function setSettingsData(v) { _settings = normalizeSettings(v); saveToFile(); }

function getBarName() {
  return normalizeBarName(_settings && _settings.barName);
}

function applyBarName(name) {
  var el = document.getElementById('sidebar-bar-name');
  if (el) el.textContent = name;
}

function rBarNameSettings() {
  var input = document.getElementById('set-bar-name');
  var name = getBarName();
  if (input) input.value = name;
  applyBarName(name);
}

function saveBarNameSettings() {
  var input = document.getElementById('set-bar-name');
  var nextName;
  if (!input) return;
  nextName = normalizeBarName(input.value);
  if (nextName === getBarName()) {
    input.value = nextName;
    toast('Asgjë për të ruajtur', 'er');
    return;
  }
  _settings = normalizeSettings(_settings);
  _settings.barName = nextName;
  saveToFile();
  if (typeof logAction === 'function') {
    logAction('BAR_NAME_UPDATE', { barName: nextName });
  }
  input.value = nextName;
  applyBarName(nextName);
  toast('Emri i barit u ruajt', 'ok');
}

function isInventoryEnabled() {
  return !!(_settings && _settings.inventoryEnabled);
}

function productTracksInventory(product) {
  if (!product) return false;
  return product.trackInventory !== false;
}

function ensureInventoryRows() {
  if (_inventoryService) return _inventoryService.ensureRows();
  var changed = false;
  var beforeLen = _inventory.length;
  S.products.forEach(function (p) {
    if (!productTracksInventory(p)) return;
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
    return S.products.some(function (p) { return p.id === r.pid && productTracksInventory(p); });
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

// ─── Authentication ─────────────────────────────────────────────────

var ADMIN_USER = Roles.ADMIN;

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
    var serverUser = data.user || { name: data.name, username: data.username };
    // If mustChangePassword, show force password modal
    if (data.mustChangePassword) {
      window._pendingUser = (serverUser && serverUser.username) ? serverUser.username : user;
      document.getElementById('login-screen').style.display = 'none';
      document.getElementById('force-new-pass').value = '';
      document.getElementById('force-conf-pass').value = '';
      document.getElementById('forcepass-err').textContent = '';
      document.getElementById('m-forcepass').style.display = 'block';
      document.getElementById('mo').classList.add('open');
      return;
    }
    // Success: set user/role, load server state, then show app
    _role = data.role;
    _currentUser = {
      name: serverUser && serverUser.name ? serverUser.name : '',
      username: serverUser && serverUser.username ? serverUser.username : user
    };
    loadFromFile(function () {
      logAction('LOGIN', { role: data.role });
      ld();
      showApp();
    });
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

async function doLogout(options) {
  var opts = options || {};
  if (_currentUser && !opts.skipAudit) {
    logAction('LOGOUT', { role: _role });
  }
  if (!opts.immediate && typeof waitForPendingSync === 'function') {
    await waitForPendingSync(typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 5000);
  }
  if (!opts.skipServerLogout) {
    fetch('/auth/logout', { method: 'POST' }).catch(function () {});
  }
  _role = null;
  _currentUser = null;
  // Reset in-memory state so the next login always loads fresh from the server
  S.tables = []; S.orders = []; S.products = []; S.slots = [];
  S.cur = null; S.mod = null; S.epid = null;
  _archive = {}; _log = []; _unpaid = []; _waiters = []; _eodReports = []; _inventory = [];
  try { sessionStorage.removeItem('pos_session'); } catch (e) {}
  try { sessionStorage.removeItem(LAST_VIEW_STORAGE_KEY); } catch (e) {}
  if (typeof clearSyncHealth === 'function') clearSyncHealth();
  if (typeof stopHealthPolling === 'function') stopHealthPolling();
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

  _lastOrderCount = S.orders.reduce(function (s, o) { return s + o.qty; }, 0);

  applyBarName(getBarName());

  if (can('RECEIVE_NOTIFICATIONS')) requestNotifyPermission();

  // Load active shift state on login
  if (typeof loadActiveShift === 'function') loadActiveShift();

  restoreLastView();
}

async function restoreServerSession() {
  try {
    var resp = await fetch('/auth/session');
    if (!resp.ok) return false;
    var data = await resp.json();
    var serverUser = data.user || { name: data.name, username: data.username };
    _role = data.role;
    _currentUser = {
      name: serverUser && serverUser.name ? serverUser.name : '',
      username: serverUser && serverUser.username ? serverUser.username : ''
    };
    if (data.mustChangePassword) {
      window._pendingUser = _currentUser.username;
      document.getElementById('login-screen').style.display = 'none';
      document.getElementById('force-new-pass').value = '';
      document.getElementById('force-conf-pass').value = '';
      document.getElementById('forcepass-err').textContent = '';
      document.getElementById('m-forcepass').style.display = 'block';
      document.getElementById('mo').classList.add('open');
      return true;
    }
    await new Promise(function (resolve) {
      loadFromFile(function () {
        ld();
        resolve();
      });
    });
    showApp();
    return true;
  } catch (e) {
    return false;
  }
}


// ─── Utility ─────────────────────────────────────────────────────────

var AppUtils = window.AppUtils || {};

function isoDay(d) {
  if (AppUtils.isoDay) return AppUtils.isoDay(d);
  var x = d || new Date();
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

function shiftDay(d) {
  if (AppUtils.shiftDay) return AppUtils.shiftDay(d);
  var x = d || new Date();
  if (x.getHours() < 6) {
    var prev = new Date(x.getTime() - 24 * 60 * 60 * 1000);
    return isoDay(prev);
  }
  return isoDay(x);
}

function dtStamp(d) {
  if (AppUtils.dtStamp) return AppUtils.dtStamp(d);
  var x = d || new Date();
  return x.toLocaleString();
}

function sv() { saveToFile(); }

function ld() {}

function f(v)    {
  if (AppUtils.money) return AppUtils.money(v);
  var n = Number(v);
  if (!isFinite(n)) n = 0;
  n = Math.round(n);
  try {
    return n.toLocaleString('sq-AL') + ' LEK';
  } catch (e) {
    return String(n) + ' LEK';
  }
}
function tot(id) { return S.orders.filter(function (o) { return o.tid === id; }).reduce(function (s, o) { return s + o.price * o.qty; }, 0); }
function paid(t) {
  var rows;
  var storedCount;
  if (!t) return 0;
  rows = S.orders.filter(function (o) { return o.tid === t.id; });
  storedCount = rows.filter(function (o) {
    return o && o.paidAmount != null && o.paidAmount !== '';
  }).length;
  if (rows.length && storedCount === rows.length) {
    return Math.min(tot(t.id), rows.reduce(function (sum, o) {
      var total = Math.max(0, Number(o && o.qty || 0)) *
        Math.max(0, Number(o && o.price || 0));
      return sum + Math.max(0, Math.min(total, Number(o && o.paidAmount || 0)));
    }, 0));
  }
  return Math.min(tot(t.id), Math.max(0, Number(t.paid || 0)));
}
function debt(t) { return Math.max(0, tot(t.id) - paid(t)); }

function paymentRows(items, paidAmount) {
  if (window.PaymentBreakdown &&
      typeof window.PaymentBreakdown.buildRows === 'function') {
    return window.PaymentBreakdown.buildRows(items || [], paidAmount);
  }

  var paidLeft = Math.max(0, Number(paidAmount || 0));
  return (items || []).map(function (item) {
    var total = Math.max(0, Number(item && item.qty || 0)) *
      Math.max(0, Number(item && item.price || 0));
    var paidValue = item && item.paidAmount != null && item.paidAmount !== ''
      ? Math.max(0, Math.min(total, Number(item.paidAmount || 0)))
      : Math.min(total, paidLeft);
    var unpaidValue = Math.max(0, total - paidValue);
    paidLeft = Math.max(0, paidLeft - paidValue);
    return Object.assign({}, item, {
      lineTotal: total,
      paidAmount: paidValue,
      unpaidAmount: unpaidValue,
      paymentState: unpaidValue <= 0
        ? 'paid'
        : (paidValue > 0 ? 'partial' : 'unpaid')
    });
  });
}

function paymentSummary(items, paidAmount) {
  if (window.PaymentBreakdown &&
      typeof window.PaymentBreakdown.summarizeRows === 'function') {
    return window.PaymentBreakdown.summarizeRows(
      paymentRows(items, paidAmount)
    );
  }

  return paymentRows(items, paidAmount).reduce(function (sum, row) {
    sum.total += Number(row.lineTotal || 0);
    sum.paid += Number(row.paidAmount || 0);
    sum.unpaid += Number(row.unpaidAmount || 0);
    return sum;
  }, { total: 0, paid: 0, unpaid: 0 });
}

function stat(t) {
  var tt = tot(t.id), p = paid(t);
  if (tt === 0) return 'empty';
  if (p >= tt)  return 'paid';
  if (p > 0)    return 'partial';
  return 'unpaid';
}

function gT(id)  { return S.tables.find(function (t) { return t.id === id; }); }
function openT() { return S.tables.filter(function (t) { return t.open; }); }
function getSlot(id) { return S.slots.find(function (sl) { return sl.id === id; }); }
function getSlotSession(slotId) { return S.tables.find(function (t) { return t.open && t.slotId === slotId; }); }

function myOpenT() {
  return openT().filter(function (t) {
    return canViewTable(t);
  });
}

function esc(s) {
  return AppUtils.escapeHtml
    ? AppUtils.escapeHtml(s)
    : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function searchText(value) {
  var text = String(value || '').toLocaleLowerCase('sq');
  if (typeof text.normalize === 'function') {
    text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  return text.trim();
}

function rememberLastView(viewId) {
  try {
    sessionStorage.setItem(LAST_VIEW_STORAGE_KEY, JSON.stringify({
      viewId: viewId || 'v-dash',
      tableId: viewId === 'v-table' ? S.cur : null
    }));
  } catch (e) {}
}

function getRememberedView() {
  try {
    var raw = sessionStorage.getItem(LAST_VIEW_STORAGE_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    return parsed && parsed.viewId ? parsed : null;
  } catch (e) {
    return null;
  }
}

function restoreLastView() {
  var saved = getRememberedView();
  if (!saved || !saved.viewId) {
    goDash();
    return;
  }

  if (saved.viewId === 'v-table') {
    if (saved.tableId && canViewTable(gT(saved.tableId))) {
      goTable(saved.tableId);
      return;
    }
    goDash();
    return;
  }

  if (saved.viewId === 'v-unpaid') {
    goUnpaid();
    return;
  }
  if (saved.viewId === 'v-prods') {
    if (can('MANAGE_PRODUCTS')) goProds();
    else goDash();
    return;
  }
  if (saved.viewId === 'v-inventory') {
    if (can('VIEW_SETTINGS')) goInventory();
    else goDash();
    return;
  }
  if (saved.viewId === 'v-waiters') {
    if (can('MANAGE_WAITERS')) goWaiters();
    else goDash();
    return;
  }
  if (saved.viewId === 'v-archive') {
    if (can('VIEW_ARCHIVE')) goArchive();
    else goDash();
    return;
  }
  if (saved.viewId === 'v-settings') {
    if (can('VIEW_SETTINGS')) goSettings();
    else goDash();
    return;
  }

  goDash();
}


// ─── View Switching ──────────────────────────────────────────────────

function sv2(id) {
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('act'); });
  document.getElementById(id).classList.add('act');
  rememberLastView(id);
}

function sn(id) {
  document.querySelectorAll('.sb-btn').forEach(function (b) { b.classList.remove('act'); });
  document.querySelectorAll('.mnav-btn').forEach(function (b) { b.classList.remove('act'); });
  if (id) {
    var e = document.getElementById(id);
    if (e) e.classList.add('act');
    var mobileMap = {
      'nav-dash': 'mnav-dash',
      'nav-unpaid': 'mnav-unpaid',
      'nav-inventory': 'mnav-inventory',
      'nav-settings': 'mnav-settings'
    };
    var mobileId = mobileMap[id];
    if (mobileId) {
      var mobileBtn = document.getElementById(mobileId);
      if (mobileBtn) mobileBtn.classList.add('act');
    }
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
