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
var Roles = AppConfig.Roles || Object.freeze({ ADMIN: 'admin', WAITER: 'waiter' });
var RoleLabels = AppConfig.RoleLabels || Object.freeze({ admin: 'Admin', waiter: 'Kamarier' });
var DEFAULT_OWNER = AppConfig.DEFAULT_OWNER || Roles.ADMIN;
var Permissions = AppConfig.Permissions || Object.freeze({});

function can(permission) {
  var perm = Permissions[permission];
  return perm ? perm[_role] === true : false;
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
function isWaiter() { return _role === Roles.WAITER; }

async function doLogin() {
  var user = document.getElementById('login-user').value.trim().toLowerCase();
  var pass = document.getElementById('login-pass').value;
  var errEl = document.getElementById('login-err');
  errEl.textContent = '';

  if (!user || !pass) {
    errEl.textContent = 'Plotso të gjitha fushat!';
    return;
  }

  var passHash = await hashPassword(pass);

  if (user === ADMIN_USER) {
    if (!ADMIN_PASS_HASH) ADMIN_PASS_HASH = await hashPassword(Roles.ADMIN);
    if (passHash === ADMIN_PASS_HASH) {
      _role = Roles.ADMIN;
      _currentUser = { name: RoleLabels[Roles.ADMIN], username: Roles.ADMIN };
      showApp();
      return;
    }
    errEl.textContent = 'Fjalëkalimi i gabuar!';
    return;
  }

  var waiter = _waiters.find(function (w) { return w.username === user; });
  if (waiter && waiter.passHash === passHash) {
    _role = Roles.WAITER;
    _currentUser = { name: waiter.name, username: waiter.username };
    showApp();
    return;
  }

  errEl.textContent = 'Përdoruesi ose fjalëkalimi i gabuar!';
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
  document.body.classList.remove('role-' + Roles.ADMIN, 'role-' + Roles.WAITER);
}

function showApp() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').style.display = 'flex';

  document.body.classList.remove('role-' + Roles.ADMIN, 'role-' + Roles.WAITER);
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
  if (can('VIEW_ALL_TABLES')) return openT();
  var user = _currentUser ? _currentUser.username : '';
  return S.tables.filter(function (t) { return t.open && t.owner === user; });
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


// ─── Daily Stats ─────────────────────────────────────────────────────

var _sessionStats = (typeof window.createSessionStatsService === 'function')
  ? window.createSessionStatsService({
      getSettingsData: getSettingsData,
      getArchive: getArchive,
      getLog: getLog,
      getCurrentUsername: function () { return _currentUser ? _currentUser.username : ''; },
      can: can,
      isoDay: isoDay
    })
  : null;

var _archiveService = (typeof window.createArchiveService === 'function')
  ? window.createArchiveService()
  : null;

var _reportingService = (typeof window.createReportingService === 'function')
  ? window.createReportingService({ isoDay: isoDay })
  : null;

var _inventoryService = (typeof window.createInventoryService === 'function')
  ? window.createInventoryService({
      getInventory: getInventory,
      setInventory: setInventory,
      getProducts: function () { return S.products; },
      getSettingsData: getSettingsData,
      dtStamp: dtStamp,
      saveToFile: saveToFile
    })
  : null;

var _productService = (typeof window.createProductService === 'function')
  ? window.createProductService({
      getProducts: function () { return S.products; },
      setProducts: function (products) { S.products = products; },
      nextProductId: function () { return S.npid++; },
      ensureInventoryRows: ensureInventoryRows,
      saveToFile: saveToFile
    })
  : null;

var _reportsUiController = (typeof window.createReportsUiController === 'function')
  ? window.createReportsUiController({
      getArchive: getArchive,
      archiveService: _archiveService,
      getLog: getLog,
      shiftLabel: shiftLabel,
      closedTablesSinceLastEod: closedTablesSinceLastEod,
      dailyRevenue: dailyRevenue,
      dailyItemsSold: dailyItemsSold,
      dailyCancels: dailyCancels,
      esc: esc,
      f: f,
      mOpen: mOpen
    })
  : null;

var _waitersController = (typeof window.createWaitersController === 'function')
  ? window.createWaitersController({
      getWaiters: getWaiters,
      setWaiters: setWaiters,
      can: can,
      roles: Roles,
      hashPassword: hashPassword,
      dtStamp: dtStamp,
      esc: esc,
      toast: toast,
      mClose: mClose
    })
  : null;

var _lastOrderCount = -1;
var _uiController = (typeof window.createUiController === 'function')
  ? window.createUiController({
      can: can,
      getLastOrderCount: function () { return _lastOrderCount; },
      setLastOrderCount: function (value) { _lastOrderCount = value; }
    })
  : null;

function getLastEodAt() {
  if (_sessionStats) return _sessionStats.getLastEodAt();
  if (_settings && _settings.lastEodAt) return Number(_settings.lastEodAt) || 0;
  return 0;
}

function shiftLabel() {
  if (_sessionStats) return _sessionStats.shiftLabel();
  var lastEodAt = getLastEodAt();
  return isoDay(lastEodAt ? new Date(lastEodAt) : new Date());
}

function todayClosedTables() {
  return closedTablesSinceLastEod();
}

function myTodayClosedTables() {
  return myClosedTablesSinceLastEod();
}

function dailyRevenue()    { return _sessionStats ? _sessionStats.dailyRevenue() : closedTablesSinceLastEod().reduce(function (s, t) { return s + (t.total || 0); }, 0); }
function dailyClosedCount(){ return _sessionStats ? _sessionStats.dailyClosedCount() : closedTablesSinceLastEod().length; }
function dailyItemsSold()  { return _sessionStats ? _sessionStats.dailyItemsSold() : closedTablesSinceLastEod().reduce(function (s, t) { return s + (t.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0); }, 0); }

function dailyCancels() {
  if (_sessionStats) return _sessionStats.dailyCancels();
  var lastEodAt = getLastEodAt();
  var day = shiftLabel();
  return getLog().filter(function (x) {
    if (x.type !== 'CANCEL_ITEM') return false;
    var ts = Number(x.timestamp || 0);
    if (ts) return !lastEodAt || ts > lastEodAt;
    return x.data && x.data.day === day;
  }).length;
}

function closedTablesSinceLastEod() {
  if (_sessionStats) return _sessionStats.closedTablesSinceLastEod();
  var archive = getArchive();
  var lastEodAt = getLastEodAt();
  var all = [];
  Object.keys(archive || {}).forEach(function (day) {
    var rows = archive[day] || [];
    rows.forEach(function (row) {
      var ts = Number(row.timestamp || 0);
      if (!lastEodAt || ts > lastEodAt) all.push(row);
    });
  });
  all.sort(function (a, b) {
    return Number(b.timestamp || 0) - Number(a.timestamp || 0);
  });
  return all;
}

function myClosedTablesSinceLastEod() {
  if (_sessionStats) return _sessionStats.myClosedTablesSinceLastEod();
  var all = closedTablesSinceLastEod();
  if (can('VIEW_ALL_TABLES')) return all;
  var user = _currentUser ? _currentUser.username : '';
  return all.filter(function (t) { return t.owner === user; });
}

function shiftPaidRevenue() {
  if (_sessionStats) return _sessionStats.shiftPaidRevenue();
  return myClosedTablesSinceLastEod().reduce(function (s, t) {
    return s + Number(t.paid || 0);
  }, 0);
}

function shiftClosedRevenue() {
  if (_sessionStats) return _sessionStats.shiftClosedRevenue();
  return myClosedTablesSinceLastEod().reduce(function (s, t) {
    return s + Number(t.total || 0);
  }, 0);
}

function shiftClosedCount() {
  if (_sessionStats) return _sessionStats.shiftClosedCount();
  return myClosedTablesSinceLastEod().length;
}

function shiftItemsSold() {
  if (_sessionStats) return _sessionStats.shiftItemsSold();
  return myClosedTablesSinceLastEod().reduce(function (s, t) {
    return s + (t.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0);
  }, 0);
}


// ─── Navigation ──────────────────────────────────────────────────────

function goDash() {
  sv2('v-dash');
  sn('nav-dash');
  document.getElementById('tb-ttl').textContent = 'Paneli';
  S.cur = null;
  rSB();
  rDash();
}

function goProds() {
  sv2('v-prods');
  sn('nav-prods');
  document.getElementById('tb-ttl').textContent = 'Produktet';
  S.cur = null;
  rSB();
  rProds();
}

function goUnpaid() {
  sv2('v-unpaid');
  sn('nav-unpaid');
  document.getElementById('tb-ttl').textContent = 'Pa Paguar';
  S.cur = null;
  rSB();
  rUnpaid();
}

function goWaiters() {
  if (!can('MANAGE_WAITERS')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-waiters');
  sn('nav-waiters');
  document.getElementById('tb-ttl').textContent = 'Kamarieret';
  S.cur = null;
  rSB();
  rWaiters();
}

function goArchive() {
  if (!can('VIEW_ARCHIVE')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-archive');
  sn('nav-archive');
  document.getElementById('tb-ttl').textContent = 'Arkiva';
  S.cur = null;
  rSB();
  rArchivePage();
}

function goSettings() {
  if (!can('VIEW_SETTINGS')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-settings');
  sn('nav-settings');
  document.getElementById('tb-ttl').textContent = 'Cilësimet';
  S.cur = null;
  rSB();
  rEodReports();
  rInventorySettings();
  rTopProducts();
}

function goTable(id) {
  var t = gT(id);
  if (!t) return;
  if (!can('VIEW_ALL_TABLES') && t.owner !== (_currentUser ? _currentUser.username : '')) {
    toast('Kjo tavolinë nuk është e jotja', 'er');
    return;
  }
  S.cur = id;
  sv2('v-table');
  sn(null);
  document.getElementById('tb-ttl').textContent = t.name;
  document.getElementById('cur-tn').textContent = t.name;
  document.getElementById('cur-ts').textContent = 'Hapur në orën ' + t.at;
  document.getElementById('psearch').value = '';
  rSB();
  rGrid();
  rBill();
}


// ─── Render: Top Bar ─────────────────────────────────────────────────

function rTop() {
  var op = myOpenT(), unp = 0;
  op.forEach(function (t) {
    var s = stat(t);
    if (s === 'unpaid' || s === 'partial') unp++;
  });
  var closedUnpaid = getUnpaid().filter(function (u) { return !u.resolved; }).length;
  document.getElementById('ts-r').textContent = f(shiftPaidRevenue());
  document.getElementById('ts-o').textContent = op.length;
  document.getElementById('ts-u').textContent = unp + closedUnpaid;
}


// ─── Render: Sidebar ─────────────────────────────────────────────────

function rSB() {
  rTop();
  var el = document.getElementById('sb-tlist'), op = myOpenT();
  if (op.length === 0) {
    el.innerHTML = '<div style="padding:8px 16px;font-size:11px;color:var(--color-text-dim)">Asnjë tavolinë e hapur</div>';
    return;
  }

  el.innerHTML = op.map(function (t) {
    var s = stat(t), sel = S.cur === t.id ? ' sel' : '';
    return '<div class="tchip' + sel + '" onclick="goTable(' + t.id + ')">' +
      '<span class="tn">' + esc(t.name) + '</span>' +
      '<span class="dot d-' + s + '"></span></div>';
  }).join('');
}


// ─── Render: Daily Widgets ───────────────────────────────────────────

function rDailyWidgets() {
  document.getElementById('daily-grid').innerHTML =
    '<div class="repc"><div class="rv">' + f(shiftClosedRevenue()) + '</div><div class="rl">Të Ardhura të Mbyllura</div></div>' +
    '<div class="repc"><div class="rv">' + shiftClosedCount() + '</div><div class="rl">Tavolina të Mbyllura</div></div>' +
    '<div class="repc"><div class="rv">' + shiftItemsSold() + '</div><div class="rl">Artikuj të Shitur</div></div>';
  document.getElementById('daily-note').textContent = 'Shifti: ' + shiftLabel() + ' · Të Ardhura në Shift: ' + f(dailyRevenue()) + ' · Artikuj të anuluar: ' + dailyCancels();
}


// ─── Render: Dashboard ──────────────────────────────────────────────

function rDash() {
  rTop();
  rDailyWidgets();

  var op = myOpenT(), rev = 0, dbt = 0, unp = 0;
  op.forEach(function (t) {
    var s = stat(t), tt = tot(t.id);
    if (s === 'paid') rev += tt;
    if (s === 'unpaid' || s === 'partial') { unp++; dbt += debt(t); }
  });

  document.getElementById('srow').innerHTML =
    '<div class="sc ca"><div class="sv">' + op.length + '</div><div class="sl">Tavolina të Hapura</div></div>' +
    '<div class="sc cg"><div class="sv">' + f(shiftPaidRevenue()) + '</div><div class="sl">Të Ardhura të Paguara</div></div>' +
    '<div class="sc cy"><div class="sv">' + f(dbt) + '</div><div class="sl">Pa Shlyer</div></div>' +
    '<div class="sc"><div class="sv">' + S.products.length + '</div><div class="sl">Produkte</div></div>';

  var tg = document.getElementById('tgrid');
  if (op.length === 0) {
    tg.innerHTML = '<div class="empty-s"><div style="font-size:36px;margin-bottom:10px">Tavolinë</div><p>Asnjë tavolinë e hapur. Kliko + Tavolinë e Re për të filluar.</p></div>';
    return;
  }

  tg.innerHTML = op.map(function (t) {
    var s = stat(t), tt = tot(t.id), d = debt(t);
    var items = S.orders.filter(function (o) { return o.tid === t.id; }).length;
    var bg = '<span class="badge b' + s[0] + '">' + s.toUpperCase() + '</span>';
    if ((s === 'unpaid' && tt > 0) || s === 'partial') bg += ' <span class="badge bd">BORXH</span>';
    var dl = '';
    if (can('VIEW_DEBT_INFO')) {
      dl = (s === 'unpaid' && tt > 0)
        ? '<div class="tc-debt">Detyron ' + f(tt) + '</div>'
        : (s === 'partial')
          ? '<div class="tc-debt">Ende detyron ' + f(d) + '</div>'
          : '';
    }
    return '<div class="tcard ' + s + '" onclick="goTable(' + t.id + ')">' +
      '<div class="tc-n">' + esc(t.name) + '</div>' +
      (can('VIEW_TABLE_TOTALS') ? '<div class="tc-tot">' + f(tt) + '</div>' : '') +
      '<div class="tc-bgs">' + bg + '</div>' + dl +
      '<div class="tc-items">' + items + ' artikuj</div></div>';
  }).join('') +
  '<div class="tcard add-card" onclick="mOpen(\'tbl\')">' +
    '<div class="add-card-icon">+</div>' +
    '<div class="add-card-text">Tavollinë e Re</div></div>';

  // Show closed unpaid bills on dashboard (admin only)
  var unpaidList = getUnpaid().filter(function (u) { return !u.resolved; });
  var upEl = document.getElementById('dash-unpaid');
  if (!upEl) {
    var sec = document.createElement('div');
    sec.style.marginTop = '18px';
    sec.id = 'dash-unpaid-wrap';
    sec.innerHTML = '<div class="sec-t" style="color:var(--color-danger)">Fatura Pa Paguar</div><div id="dash-unpaid" class="unpaid-list"></div>';
    document.getElementById('v-dash').appendChild(sec);
    upEl = document.getElementById('dash-unpaid');
  }

  var wrap = document.getElementById('dash-unpaid-wrap');
  if (!can('VIEW_DEBT_INFO')) {
    wrap.style.display = 'none';
  } else if (unpaidList.length === 0) {
    wrap.style.display = 'none';
  } else {
    wrap.style.display = '';
    upEl.innerHTML = unpaidList.map(function (u) {
      return '<div class="unpaid-card">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + '</div>' +
        '<button class="unpaid-resolve" onclick="resolveUnpaid(' + u.id + ')">Shëno Paguar</button>' +
      '</div>';
    }).join('');
  }

  // Show closed tables since last End-of-Day (shift window)
  var closedEl = document.getElementById('dash-closed-wrap');
  if (!closedEl) {
    var sec2 = document.createElement('div');
    sec2.style.marginTop = '18px';
    sec2.id = 'dash-closed-wrap';
    sec2.innerHTML = '<div class="sec-t">Tavolina të Mbyllura (Që nga Mbyllja e Fundit)</div><div id="dash-closed" class="tgrid"></div>';
    document.getElementById('v-dash').appendChild(sec2);
    closedEl = document.getElementById('dash-closed-wrap');
  }
  var closedGrid = document.getElementById('dash-closed');
  var recentClosed = myClosedTablesSinceLastEod();
  if (recentClosed.length === 0) {
    closedEl.style.display = 'none';
  } else {
    closedEl.style.display = '';
    closedGrid.innerHTML = recentClosed.map(function (ct) {
      var statusLabel = ct.status === 'paid' ? 'PAGUAR' : 'PA PAGUAR';
      var statusClass = ct.status === 'paid' ? 'bp' : 'bu';
      return '<div class="tcard closed-card">' +
        '<div class="tc-n">' + esc(ct.table) + '</div>' +
        (can('VIEW_TABLE_TOTALS') ? '<div class="tc-tot">' + f(ct.total) + '</div>' : '') +
        '<div class="tc-bgs"><span class="badge ' + statusClass + '">' + statusLabel + '</span></div>' +
        '<div class="tc-items">' + esc(ct.closedAt || '-') + '</div></div>';
    }).join('');
  }
}


// ─── Render: Unpaid Page ─────────────────────────────────────────────

function rUnpaid() {
  var list = getUnpaid();
  var el = document.getElementById('unpaid-list');
  if (!list.length) {
    el.innerHTML = '<div class="empty-s"><div style="font-size:36px;margin-bottom:10px">✓</div><p>Asnjë faturë e pa paguar.</p></div>';
    return;
  }

  var unresolved = list.filter(function (u) { return !u.resolved; });
  var resolved = list.filter(function (u) { return u.resolved; });

  var html = '';
  if (unresolved.length) {
    html += '<div class="sec-t" style="color:var(--color-danger);margin-bottom:10px">Pa Paguar (' + unresolved.length + ')</div>';
    html += unresolved.map(function (u) {
      var items = (u.items || []).map(function (i) {
        return '<li>' + i.qty + ' x ' + esc(i.name) + ' — ' + f(i.price * i.qty) + '</li>';
      }).join('');
      return '<div class="unpaid-card">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + '</div>' +
        '<ul class="unpaid-items">' + items + '</ul>' +
        '<div class="unpaid-totals">Totali: ' + f(u.total) + ' · Paguar: ' + f(u.paid) + ' · Mbetja: ' + f(u.remaining) + '</div>' +
        (can('RESOLVE_UNPAID') ? '<button class="unpaid-resolve" onclick="resolveUnpaid(' + u.id + ')">Shëno Paguar</button>' : '') +
      '</div>';
    }).join('');
  }
  if (resolved.length) {
    html += '<div class="sec-t" style="color:var(--color-success);margin-top:20px;margin-bottom:10px">Të Shlyer (' + resolved.length + ')</div>';
    html += resolved.map(function (u) {
      return '<div class="unpaid-card resolved">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount" style="color:var(--color-success)">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + ' · Shlyer: ' + esc(u.resolvedAt || '-') + '</div>' +
      '</div>';
    }).join('');
  }
  el.innerHTML = html;
}


// ─── Render: Product Grid (Table View) ──────────────────────────────

function rGrid() {
  var q = document.getElementById('psearch').value.toLowerCase();
  var ps = S.products.filter(function (p) {
    return p.name.toLowerCase().indexOf(q) >= 0 || p.cat.toLowerCase().indexOf(q) >= 0;
  });
  var el = document.getElementById('pgrid');
  if (ps.length === 0) {
    el.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:var(--color-text-dim);font-size:12px">Asnjë produkt nuk u gjet</div>';
    return;
  }
  el.innerHTML = ps.map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var out = isInventoryEnabled() && stock <= 0;
    var low = isInventoryEnabled() && stock > 0 && min > 0 && stock <= min;
    return '<button class="pb' + (out ? ' out-stock' : '') + (low ? ' low-stock' : '') + '" ' + (out ? 'disabled' : '') + ' onclick="addItem(' + p.id + ')">' +
      '<div class="pn">' + esc(p.name) + '</div>' +
      '<div class="pc">' + esc(p.cat) + (out ? ' · Pa stok' : (low ? ' · Stok i ulët' : '')) + '</div>' +
      '<div class="pp">' + f(p.price) + '</div></button>';
  }).join('');
}


// ─── Order Management ────────────────────────────────────────────────

function addItem(pid) {
  if (!S.cur) return;
  var p = S.products.find(function (x) { return x.id === pid; });
  if (!p) return;
  if (isInventoryEnabled() && getStockQty(pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  var ex = S.orders.find(function (o) { return o.tid === S.cur && o.pid === pid; });
  if (ex) {
    ex.qty++;
  } else {
    S.orders.push({ id: S.noid++, tid: S.cur, pid: pid, name: p.name, price: p.price, qty: 1 });
  }
  var t = gT(S.cur);
  logAction('ADD_ITEM', { day: isoDay(), tableId: S.cur, tableName: t ? t.name : '', product: p.name, qty: 1, price: p.price });

  if (isInventoryEnabled()) {
    if (_inventoryService) _inventoryService.applyQtyDelta(pid, 1);
    else {
      var inv = getInventory();
      var row = inv.find(function (r) { return r.pid === pid; });
      if (row) {
        row.qty = Math.max(0, Number(row.qty || 0) - 1);
        row.updatedAt = dtStamp();
        setInventory(inv);
      }
    }
  }

  sv();
  rBill();
  rSB();
  rGrid();
  toast(p.name + ' u shtua', 'ok');
}

function toggleInventoryEnabled() {
  if (_inventoryService) {
    var enabled = _inventoryService.toggleEnabled();
    rInventorySettings();
    if (S.cur) rGrid();
    toast(enabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua', 'ok');
    return;
  }
  _settings.inventoryEnabled = !_settings.inventoryEnabled;
  ensureInventoryRows();
  saveToFile();
  rInventorySettings();
  if (S.cur) rGrid();
  toast(_settings.inventoryEnabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua', 'ok');
}

function updateInventoryQty(pid, value) {
  if (_inventoryService) {
    _inventoryService.updateQty(pid, value);
    if (S.cur) rGrid();
    rInventorySettings();
    return;
  }
  var qty = parseFloat(value);
  if (isNaN(qty) || qty < 0) qty = 0;
  var inv = getInventory();
  var row = inv.find(function (r) { return r.pid === pid; });
  if (!row) {
    row = { pid: pid, qty: qty, minQty: 0, updatedAt: dtStamp() };
    inv.push(row);
  } else {
    row.qty = qty;
    row.updatedAt = dtStamp();
  }
  setInventory(inv);
  if (S.cur) rGrid();
  rInventorySettings();
}

function updateInventoryMinQty(pid, value) {
  if (_inventoryService) {
    _inventoryService.updateMinQty(pid, value);
    if (S.cur) rGrid();
    rInventorySettings();
    return;
  }
  var minQty = parseFloat(value);
  if (isNaN(minQty) || minQty < 0) minQty = 0;
  var inv = getInventory();
  var row = inv.find(function (r) { return r.pid === pid; });
  if (!row) {
    row = { pid: pid, qty: 0, minQty: minQty, updatedAt: dtStamp() };
    inv.push(row);
  } else {
    row.minQty = minQty;
    row.updatedAt = dtStamp();
  }
  setInventory(inv);
  if (S.cur) rGrid();
  rInventorySettings();
}

function rInventorySettings() {
  var btn = document.getElementById('inv-toggle-btn');
  var note = document.getElementById('inventory-note');
  var list = document.getElementById('inventory-list');
  if (!btn || !note || !list) return;

  ensureInventoryRows();
  var enabled = isInventoryEnabled();
  btn.textContent = enabled ? 'Çaktivizo Inventarin' : 'Aktivizo Inventarin';
  note.textContent = enabled
    ? 'Inventari aktiv: produktet pa stok shfaqen me të kuqe dhe nuk mund të shtohen në porosi.'
    : 'Inventari joaktiv: vendos stoket këtu, pastaj aktivizo kur të duash.';

  list.innerHTML = S.products.map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var status = stock <= 0 ? 'Pa stok' : ((min > 0 && stock <= min) ? 'Stok i ulët' : 'Në rregull');
    return '<div class="eod-report-row">' +
      '<div class="eod-report-info">' +
        '<div class="eod-report-day">' + esc(p.name) + '</div>' +
        '<div class="eod-report-meta">' + esc(p.cat) + ' · Stok: ' + stock + ' · Min: ' + min + ' · ' + status + '</div>' +
      '</div>' +
      '<div class="settings-actions" style="gap:6px;flex-wrap:nowrap">' +
        '<input type="number" min="0" step="1" value="' + stock + '" onchange="updateInventoryQty(' + p.id + ', this.value)" style="width:88px;background:var(--color-surface-2);border:1px solid var(--color-border);color:var(--color-text);border-radius:6px;padding:6px">' +
        '<input type="number" min="0" step="1" value="' + min + '" onchange="updateInventoryMinQty(' + p.id + ', this.value)" style="width:88px;background:var(--color-surface-2);border:1px solid var(--color-border);color:var(--color-text);border-radius:6px;padding:6px" title="Pragu i stokut të ulët">' +
      '</div>' +
    '</div>';
  }).join('');
}

function chQty(oid, d) {
  if (d < 0 && !can('DECREASE_QTY')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (!o) return;
  if (d > 0 && isInventoryEnabled() && getStockQty(o.pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  var t = gT(o.tid);
  if (d < 0) {
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: 1, price: o.price, mode: 'decrease' });
  }

  if (isInventoryEnabled()) {
    if (_inventoryService) _inventoryService.applyQtyDelta(o.pid, d);
    else {
      var inv = getInventory();
      var row = inv.find(function (r) { return r.pid === o.pid; });
      if (row) {
        if (d > 0) row.qty = Math.max(0, Number(row.qty || 0) - 1);
        if (d < 0) row.qty = Math.max(0, Number(row.qty || 0) + 1);
        row.updatedAt = dtStamp();
        setInventory(inv);
      }
    }
  }

  o.qty += d;
  if (o.qty <= 0) S.orders = S.orders.filter(function (x) { return x.id !== oid; });
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}

function rmItem(oid) {
  if (!can('CANCEL_ITEM')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (o) {
    var t = gT(o.tid);
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: o.qty, price: o.price, mode: 'remove' });

    if (isInventoryEnabled()) {
      if (_inventoryService) _inventoryService.restoreQty(o.pid, o.qty);
      else {
        var inv = getInventory();
        var row = inv.find(function (r) { return r.pid === o.pid; });
        if (row) {
          row.qty = Math.max(0, Number(row.qty || 0) + Number(o.qty || 0));
          row.updatedAt = dtStamp();
          setInventory(inv);
        }
      }
    }
  }
  S.orders = S.orders.filter(function (x) { return x.id !== oid; });
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}


// ─── Render: Bill ────────────────────────────────────────────────────

function rBill() {
  var tid = S.cur;
  if (!tid) return;
  var t = gT(tid);
  if (!t) return;

  var items = S.orders.filter(function (o) { return o.tid === tid; });
  var ol = document.getElementById('olist');

  if (items.length === 0) {
    ol.innerHTML = '<div class="oi-empty">Asnjë artikull ende.<br>Kliko një produkt për ta shtuar.</div>';
  } else {
    ol.innerHTML = items.map(function (o) {
      var qtyControls, rmBtn;
      if (can('CANCEL_ITEM')) {
        qtyControls = '<button class="qb" onclick="chQty(' + o.id + ',-1)">-</button>' +
          '<span class="qn">' + o.qty + '</span>' +
          '<button class="qb" onclick="chQty(' + o.id + ',1)">+</button>';
        rmBtn = '<button class="oi-rm" onclick="rmItem(' + o.id + ')">x</button>';
      } else {
        qtyControls = '<span class="qn">' + o.qty + '</span>' +
          '<button class="qb" onclick="chQty(' + o.id + ',1)">+</button>';
        rmBtn = '';
      }
      return '<div class="oi">' +
        '<div class="oi-n">' + esc(o.name) + '</div>' +
        '<div class="qw">' + qtyControls + '</div>' +
        '<div class="oi-p">' + f(o.price * o.qty) + '</div>' + rmBtn + '</div>';
    }).join('');
  }

  var tt = tot(tid), p = paid(t), d = debt(t);
  var h = '';

  if (p > 0) {
    h += '<div class="pi-box">' +
      '<div class="pi-r"><span style="color:var(--color-text-muted)">Paguar</span><span style="color:var(--color-success);font-weight:700">' + f(p) + '</span></div>' +
      (d > 0
        ? '<div class="pi-r"><span style="color:var(--color-text-muted)">Ende detyron</span><span style="color:var(--color-danger);font-weight:700">' + f(d) + '</span></div>'
        : '<div style="color:var(--color-success);font-size:11px;font-weight:700">Paguar plotësisht</div>') +
      '</div>';
  }

  h += '<div class="tr"><span>Nëntotali</span><span>' + f(tt) + '</span></div>' +
    '<div class="tr grand"><span>TOTALI</span><span class="v">' + f(tt) + '</span></div>';

  document.getElementById('btots').innerHTML = h;
}


// ─── Payment Actions ─────────────────────────────────────────────────

function doPaidFull() {
  var t = gT(S.cur);
  if (!t) return;
  t.paid = tot(t.id);
  t.payMethod = 'cash';
  sv(); rBill(); rSB(); rDash();
  toast('Paguar cash', 'ok');
}

function doPaidPOS() {
  var t = gT(S.cur);
  if (!t) return;
  t.paid = tot(t.id);
  t.payMethod = 'pos';
  sv(); rBill(); rSB(); rDash();
  toast('Paguar me POS', 'ok');
}

function doReset() {
  var t = gT(S.cur);
  if (!t) return;
  t.paid = 0;
  sv(); rBill(); rSB(); rDash();
  toast('Rikthyer pa paguar');
}

function doPartial() {
  var amt = parseFloat(document.getElementById('in-pa').value);
  if (!amt || amt <= 0) { toast('Shkruaj një shumë të vlefshme', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  t.paid = Math.min(tot(t.id), (t.paid || 0) + amt);
  sv(); mClose(); rBill(); rSB(); rDash();
  toast(f(amt) + ' u regjistrua', 'ok');
}


// ─── Split Bill ──────────────────────────────────────────────────────

function doSplitCalc() {
  var t = gT(S.cur);
  if (!t) return;
  var n = parseInt(document.getElementById('in-sp').value);
  if (!n || n < 2) { toast('Shkruaj numrin e personave (min 2)', 'er'); return; }
  var tt = tot(t.id);
  var each = tt / n;
  var el = document.getElementById('split-result');
  el.innerHTML = '<div class="split-res">' +
    '<div class="split-total">Totali: <strong>' + f(tt) + '</strong></div>' +
    '<div class="split-per">Secili person: <strong>' + f(each) + '</strong> (' + n + ' persona)</div>' +
    '</div>';
}


// ─── Archive & Close ─────────────────────────────────────────────────

function archiveTable(t) {
  var now = new Date();
  var day = isoDay(now);
  var archive = getArchive();
  if (!archive[day]) archive[day] = [];

  var items = S.orders.filter(function (o) { return o.tid === t.id; }).map(function (o) {
    return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty };
  });

  archive[day].push({
    tableId: t.id,
    table: t.name,
    total: tot(t.id),
    paid: t.paid || 0,
    remaining: Math.max(0, tot(t.id) - (t.paid || 0)),
    status: stat(t),
    payMethod: t.payMethod || 'cash',
    openedAt: t.at,
    closedAt: dtStamp(now),
    timestamp: now.getTime(),
    items: items,
    owner: t.owner || DEFAULT_OWNER
  });

  setArchive(archive);
}

function doClose() {
  var t = gT(S.cur);
  if (!t) return;
  var tt = tot(t.id), s = stat(t);

  if ((s === 'unpaid' && tt > 0) || s === 'partial') {
    document.getElementById('unpaid-desc-info').innerHTML =
      '<div class="pir"><span>Tavolina</span><span>' + esc(t.name) + '</span></div>' +
      '<div class="pir"><span>Totali</span><span>' + f(tt) + '</span></div>' +
      '<div class="pir"><span>Paguar</span><span>' + f(paid(t)) + '</span></div>' +
      '<div class="pir"><span style="color:var(--color-danger)">Pa paguar</span><span style="color:var(--color-danger);font-weight:700">' + f(debt(t)) + '</span></div>';
    document.getElementById('in-unpaid-desc').value = '';
    mOpen('unpaid-desc');
    return;
  }

  var msg = 'Mbyll "' + t.name + '"?';
  if (confirm(msg)) {
    archiveTable(t);
    logAction('TABLE_CLOSE', {
      day: isoDay(), tableId: t.id, tableName: t.name,
      total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0))
    });
    t.open = false;
    S.cur = null;
    sv(); rSB(); goDash();
    toast('Tavolina u mbyll dhe u arkivua');
  }
}

function doCloseUnpaid() {
  var desc = document.getElementById('in-unpaid-desc').value.trim();
  if (!desc) { toast('Përshkrimi është i detyrueshëm!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  var tt = tot(t.id);
  var items = S.orders.filter(function (o) { return o.tid === t.id; }).map(function (o) {
    return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty };
  });

  var unpaidEntry = {
    id: Date.now(),
    tableId: t.id,
    table: t.name,
    description: desc,
    total: tt,
    paid: t.paid || 0,
    remaining: Math.max(0, tt - (t.paid || 0)),
    openedAt: t.at,
    closedAt: dtStamp(),
    timestamp: Date.now(),
    items: items,
    resolved: false
  };

  var list = getUnpaid();
  list.unshift(unpaidEntry);
  setUnpaid(list);

  archiveTable(t);
  logAction('TABLE_CLOSE_UNPAID', {
    day: isoDay(), tableId: t.id, tableName: t.name,
    description: desc, total: tt, paid: t.paid || 0,
    remaining: Math.max(0, tt - (t.paid || 0))
  });
  t.open = false;
  S.cur = null;
  mClose(); sv(); rSB(); goDash();
  toast('Mbyllur si pa paguar: ' + desc);
}

function resolveUnpaid(uid) {
  var list = getUnpaid();
  var entry = list.find(function (u) { return u.id === uid; });
  if (!entry) return;
  if (confirm('Shëno si të paguar?\n\n' + entry.description + ' - ' + f(entry.remaining) + '?')) {
    entry.resolved = true;
    entry.resolvedAt = dtStamp();
    setUnpaid(list);
    logAction('UNPAID_RESOLVED', {
      day: isoDay(), table: entry.table, description: entry.description,
      amount: entry.remaining
    });
    rUnpaid(); rDash();
    toast('U shënua si e paguar', 'ok');
  }
}


// ─── CSV Import ──────────────────────────────────────────────────────

function importCSV(input) {
  var file = input.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    var text = e.target.result.trim();
    var lines = text.split(/\r?\n/);
    if (lines.length < 2) { toast('CSV bosh ose pa rreshta', 'er'); return; }

    var hdr = lines[0].split(/[;,]/).map(function (h) { return h.trim().toLowerCase().replace(/["']/g, ''); });
    var iName = -1, iCat = -1, iPrice = -1;
    hdr.forEach(function (h, idx) {
      if (h === 'emri' || h === 'name' || h === 'produkti' || h === 'product') iName = idx;
      if (h === 'kategoria' || h === 'category' || h === 'cat') iCat = idx;
      if (h === 'cmimi' || h === 'çmimi' || h === 'price' || h === 'cmimi (eur)' || h === 'çmimi (eur)') iPrice = idx;
    });

    if (iName === -1) iName = 0;
    if (iCat === -1) iCat = hdr.length > 1 ? 1 : -1;
    if (iPrice === -1) iPrice = hdr.length > 2 ? 2 : -1;

    var added = 0, skipped = 0;
    for (var i = 1; i < lines.length; i++) {
      var cols = lines[i].split(/[;,]/).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
      var nm = cols[iName] || '';
      var ct = iCat >= 0 ? (cols[iCat] || 'Tjetër') : 'Tjetër';
      var pr = iPrice >= 0 ? parseFloat(cols[iPrice]) : 0;
      if (!nm || isNaN(pr) || pr <= 0) { skipped++; continue; }
      S.products.push({ id: S.npid++, name: nm, cat: ct, price: pr });
      added++;
    }
    ensureInventoryRows();
    sv(); rProds();
    if (S.cur) rGrid();
    toast(added + ' produkte u importuan' + (skipped ? ' (' + skipped + ' u anashkaluan)' : ''), 'ok');
  };
  reader.readAsText(file);
  input.value = '';
}


// ─── Render: Products Page ───────────────────────────────────────────

function rProds() {
  var el = document.getElementById('plist');
  var selState = _productService ? _productService.getSelectionState() : {
    selectMode: _productSelectMode,
    selectedProductIds: _selectedProductIds
  };
  updateProductSelectionUi();
  if (S.products.length === 0) {
    el.innerHTML = '<div style="padding:30px;text-align:center;color:var(--color-text-dim)">Asnjë produkt ende.</div>';
    return;
  }
  el.innerHTML = S.products.map(function (p) {
    var checked = selState.selectedProductIds.indexOf(p.id) >= 0 ? ' checked' : '';
    var actions = selState.selectMode
      ? '<label class="prod-select"><input type="checkbox" onchange="toggleProductSelection(' + p.id + ', this.checked)"' + checked + '> Zgjidh</label>'
      : '<button class="ib" onclick="openEP(' + p.id + ')">Ndrysho</button>' +
        '<button class="ib dl" onclick="delP(' + p.id + ')">Fshi</button>';
    return '<div class="pt-r">' +
      '<span class="nm">' + esc(p.name) + '</span>' +
      '<span class="ct">' + esc(p.cat) + '</span>' +
      '<span class="pr">' + f(p.price) + '</span>' +
      '<span class="ac">' +
        actions +
      '</span></div>';
  }).join('');
}

function updateProductSelectionUi() {
  var btnSelect = document.getElementById('btn-prod-select');
  var btnDelete = document.getElementById('btn-prod-del-sel');
  if (!btnSelect || !btnDelete) return;

  var selState = _productService ? _productService.getSelectionState() : {
    selectMode: _productSelectMode,
    selectedProductIds: _selectedProductIds
  };

  if (selState.selectMode) {
    btnSelect.textContent = 'Anulo Zgjedhjen';
    btnDelete.style.display = '';
  } else {
    btnSelect.textContent = 'Zgjidh';
    btnDelete.style.display = 'none';
  }
  btnDelete.textContent = 'Fshi të Zgjedhurat (' + selState.selectedProductIds.length + ')';
}

function toggleProductSelectMode() {
  if (_productService) {
    _productService.toggleSelectMode();
    rProds();
    return;
  }
  _productSelectMode = !_productSelectMode;
  if (!_productSelectMode) {
    _selectedProductIds = [];
  }
  rProds();
}

function toggleProductSelection(id, checked) {
  if (_productService) {
    _productService.toggleSelection(id, checked);
    updateProductSelectionUi();
    return;
  }
  if (checked) {
    if (_selectedProductIds.indexOf(id) === -1) _selectedProductIds.push(id);
  } else {
    _selectedProductIds = _selectedProductIds.filter(function (x) { return x !== id; });
  }
  updateProductSelectionUi();
}

function deleteSelectedProducts() {
  var selState = _productService ? _productService.getSelectionState() : {
    selectMode: _productSelectMode,
    selectedProductIds: _selectedProductIds
  };

  if (!selState.selectMode || selState.selectedProductIds.length === 0) {
    toast('Zgjidh produkte për t\'i fshirë', 'er');
    return;
  }

  if (!confirm('Fshi ' + selState.selectedProductIds.length + ' produkte të zgjedhura?')) return;

  if (_productService) {
    var removedByService = _productService.deleteSelectedProducts();
    rProds();
    rInventorySettings();
    if (S.cur) rGrid();
    toast(removedByService + ' produkte u fshinë', 'ok');
    return;
  }

  var before = S.products.length;
  S.products = S.products.filter(function (p) {
    return _selectedProductIds.indexOf(p.id) === -1;
  });
  var removed = before - S.products.length;

  _selectedProductIds = [];
  _productSelectMode = false;
  ensureInventoryRows();
  sv();
  rProds();
  rInventorySettings();
  if (S.cur) rGrid();
  toast(removed + ' produkte u fshinë', 'ok');
}

function openEP(id) {
  var p = _productService ? _productService.getById(id) : S.products.find(function (x) { return x.id === id; });
  if (!p) return;
  S.epid = id;
  document.getElementById('ep-s').textContent = 'Duke ndryshuar: ' + p.name;
  document.getElementById('ep-n').value = p.name;
  document.getElementById('ep-c').value = p.cat;
  document.getElementById('ep-p').value = p.price;
  mOpen('editp');
}

function doEditProd() {
  var nm = document.getElementById('ep-n').value.trim();
  var ct = document.getElementById('ep-c').value.trim() || 'Tjetër';
  var pr = parseFloat(document.getElementById('ep-p').value);
  if (!nm) { toast('Shkruaj emrin', 'er'); return; }
  if (!pr || pr <= 0) { toast('Shkruaj një çmim të vlefshëm', 'er'); return; }
  var savedByService = false;
  if (_productService) {
    _productService.editProduct(S.epid, nm, ct, pr);
    savedByService = true;
  } else {
    var p = S.products.find(function (x) { return x.id === S.epid; });
    if (p) { p.name = nm; p.cat = ct; p.price = pr; }
  }
  if (!savedByService) sv();
  mClose(); rProds();
  rInventorySettings();
  if (S.cur) rGrid();
  toast('U përditësua', 'ok');
}

function delP(id) {
  var p = _productService ? _productService.getById(id) : S.products.find(function (x) { return x.id === id; });
  if (!p) return;
  if (confirm('Fshi "' + p.name + '"?')) {
    if (_productService) _productService.deleteProduct(id);
    else {
      S.products = S.products.filter(function (x) { return x.id !== id; });
      _selectedProductIds = _selectedProductIds.filter(function (x) { return x !== id; });
      ensureInventoryRows();
      sv();
    }
    rProds();
    rInventorySettings();
    if (S.cur) rGrid();
    toast(p.name + ' u fshi');
  }
}


// ─── Modal Management ────────────────────────────────────────────────

function mOpen(name) {
  S.mod = name;
  document.querySelectorAll('#mo .modal').forEach(function (m) { m.style.display = 'none'; });
  var target = document.getElementById('m-' + name);
  if (!target) return;
  target.style.display = 'block';
  document.getElementById('mo').classList.add('open');

  if (name === 'part') {
    var t = gT(S.cur);
    if (t) {
      var tt = tot(t.id), p = paid(t), d = debt(t);
      document.getElementById('piw').innerHTML =
        '<div class="pir"><span>Totali i faturës</span><span>' + f(tt) + '</span></div>' +
        '<div class="pir"><span>Tashmë e paguar</span><span>' + f(p) + '</span></div>' +
        '<div class="pir"><span>Mbetja</span><span>' + f(d) + '</span></div>';
      document.getElementById('in-pa').value = d.toFixed(2);
    }
  }

  if (name === 'split') {
    var t2 = gT(S.cur);
    if (t2) {
      var tt2 = tot(t2.id);
      document.getElementById('split-info').innerHTML =
        '<div class="pir"><span>Totali i faturës</span><span>' + f(tt2) + '</span></div>';
      document.getElementById('in-sp').value = '2';
      document.getElementById('split-result').innerHTML = '';
    }
  }

  if (name === 'eod') {
    var op = openT();
    var closedToday = closedTablesSinceLastEod();
    var rev = dailyRevenue();
    var openTotal = 0;
    op.forEach(function (t) { openTotal += tot(t.id); });
    var unpaidCount = getUnpaid().filter(function (u) { return !u.resolved; }).length;
    document.getElementById('eod-summary').innerHTML =
      '<div class="pir"><span>Shifti</span><span>' + shiftLabel() + '</span></div>' +
      '<div class="pir"><span>Tavolina të hapura</span><span>' + op.length + '</span></div>' +
      '<div class="pir"><span>Totali i tavolinave të hapura</span><span>' + f(openTotal) + '</span></div>' +
      '<div class="pir"><span>Tavolina të mbyllura në shift</span><span>' + closedToday.length + '</span></div>' +
      '<div class="pir"><span>Të ardhura në shift</span><span style="color:var(--color-success);font-weight:700">' + f(rev) + '</span></div>' +
      '<div class="pir"><span>Fatura pa paguar</span><span style="color:var(--color-danger)">' + unpaidCount + '</span></div>' +
      (op.length > 0 ? '<div style="margin-top:10px;color:var(--color-danger);font-size:12px">Kujdes: ' + op.length + ' tavolina të hapura do mbyllen automatikisht!</div>' : '');
  }

  setTimeout(function () {
    var inp = target.querySelector('input');
    if (inp) inp.focus();
  }, 60);
}

function mClose() {
  document.getElementById('mo').classList.remove('open');
  document.querySelectorAll('#mo .modal').forEach(function (m) { m.style.display = 'none'; });
  S.mod = null;
}

document.getElementById('mo').addEventListener('click', function (e) {
  if (e.target === this) mClose();
});


// ─── Table & Product Creation ────────────────────────────────────────

function doAddTable() {
  var nm = document.getElementById('in-tn').value.trim();
  if (!nm) { toast('Shkruaj emrin e tavolinës', 'er'); return; }
  var now = new Date();
  var at = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
  S.tables.push({ id: S.ntid++, name: nm, open: true, paid: 0, at: at, owner: _currentUser ? _currentUser.username : DEFAULT_OWNER });
  document.getElementById('in-tn').value = '';
  sv(); mClose(); rSB(); rDash();
  goTable(S.tables[S.tables.length - 1].id);
  toast(nm + ' u hap', 'ok');
}

function doAddProd() {
  var nm = document.getElementById('in-pn').value.trim();
  var ct = document.getElementById('in-pc').value.trim() || 'Tjetër';
  var pr = parseFloat(document.getElementById('in-pp').value);
  if (!nm) { toast('Shkruaj emrin e produktit', 'er'); return; }
  if (!pr || pr <= 0) { toast('Shkruaj një çmim të vlefshëm', 'er'); return; }
  if (_productService) _productService.addProduct(nm, ct, pr);
  else {
    S.products.push({ id: S.npid++, name: nm, cat: ct, price: pr });
    ensureInventoryRows();
    sv();
  }
  document.getElementById('in-pn').value = '';
  document.getElementById('in-pc').value = '';
  document.getElementById('in-pp').value = '';
  mClose(); rProds();
  rInventorySettings();
  if (S.cur) rGrid();
  toast(nm + ' u shtua', 'ok');
}


// ─── Print Bill ──────────────────────────────────────────────────────

function printBill() {
  var t = gT(S.cur);
  if (!t) return;
  var items = S.orders.filter(function (o) { return o.tid === t.id; });
  var billNo = S.nbid++;
  sv();
  var now = new Date();
  var ts = now.toLocaleString();
  var method = t.payMethod === 'pos' ? 'POS' : 'Cash';
  var waiterUser = t.owner || (_currentUser ? _currentUser.username : Roles.ADMIN);
  var waiterObj = _waiters.find(function (w) { return w.username === waiterUser; });
  var waiterName = waiterObj ? waiterObj.name : (_currentUser ? _currentUser.name : 'Admin');
  var win = window.open('', '', 'width=360,height=700');
  var html = '<!DOCTYPE html><html><head><title>Fatura #' + billNo + '</title>' +
    '<style>body{font-family:Arial,sans-serif;padding:20px;color:#000;text-align:center}' +
    '.bar-name{font-size:22px;font-weight:bold;letter-spacing:2px;margin-bottom:4px}' +
    '.bill-meta{font-size:12px;color:#555;margin-bottom:2px}' +
    'h3,p{margin:0 0 6px}table{width:100%;border-collapse:collapse;margin-top:12px;text-align:left}' +
    'td{padding:6px 0;border-bottom:1px solid #ddd;font-size:13px}td:last-child{text-align:right}' +
    'hr{margin:12px 0}.totals{text-align:left}</style></head><body>';
  html += '<div class="bar-name">RED CORNER</div>';
  html += '<div class="bill-meta">Fatura Nr: ' + billNo + '</div>';
  html += '<div class="bill-meta">' + ts + '</div>';
  html += '<div class="bill-meta">Kamarieri: ' + esc(waiterName) + '</div>';
  html += '<hr><table>';
  items.forEach(function (o) {
    html += '<tr><td>' + o.qty + ' x ' + esc(o.name) + '</td><td>' + f(o.qty * o.price) + '</td></tr>';
  });
  html += '</table><hr><div class="totals">';
  html += '<h3>Totali: ' + f(tot(t.id)) + '</h3>';
  html += '<p>Paguar: ' + f(paid(t)) + ' (' + method + ')</p>';
  html += '<p>Mbetja: ' + f(debt(t)) + '</p>';
  html += '</div>';
  html += '<hr><p style="font-size:11px;color:#888">Faleminderit! - RED CORNER</p>';
  html += '</body></html>';
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}


// ─── Archive Viewer ──────────────────────────────────────────────────

function buildArchiveDays() {
  return _reportsUiController.buildArchiveDays();
}

function renderArchive(day) {
  _reportsUiController.renderArchive(day);
}

function showArchive() {
  _reportsUiController.showArchive();
}


// ─── Activity Log Viewer ─────────────────────────────────────────────

function showLog() {
  _reportsUiController.showLog();
}


// ─── Daily Report ────────────────────────────────────────────────────

function showDailyReport() {
  _reportsUiController.showDailyReport();
}


// ─── EOD Reports Storage ─────────────────────────────────────────────

function getEodReports() { return _eodReports; }
function setEodReports(v) { _eodReports = v; saveToFile(); }

function saveEodReport(day, data) {
  var reports = getEodReports();
  reports.unshift({
    id: Date.now(),
    day: day,
    createdAt: dtStamp(),
    tablesClosed: data.tablesClosed,
    revenue: data.revenue,
    itemsSold: data.itemsSold,
    cancels: data.cancels,
    unpaidCount: data.unpaidCount,
    tables: data.tables
  });
  setEodReports(reports);
}

function exportEodReport(reportId) {
  if (typeof XLSX === 'undefined') { toast('Libraria Excel nuk u ngarkua', 'er'); return; }
  var report = getEodReports().find(function (r) { return r.id === reportId; });
  if (!report) { toast('Raporti nuk u gjet', 'er'); return; }

  var wb = XLSX.utils.book_new();

  // Summary sheet
  var summary = [{
    Dita: report.day,
    TeArdhura: report.revenue,
    TavolinaTeMbyllura: report.tablesClosed,
    ArtikujTeShitur: report.itemsSold,
    Anulime: report.cancels,
    PaPaguar: report.unpaidCount,
    KrijuarNe: report.createdAt
  }];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'Përmbledhje');

  // Detail sheet with all tables
  var rows = [];
  (report.tables || []).forEach(function (t) {
    rows.push({
      Tavolina: t.table || t.name,
      Totali: t.total,
      Paguar: t.paid,
      Mbetja: t.remaining,
      Statusi: t.status,
      Metoda: t.payMethod || '-',
      HapurNe: t.openedAt || '-',
      MbyllurNe: t.closedAt || '-',
      Pronari: t.owner || '-'
    });
    (t.items || []).forEach(function (i) {
      rows.push({
        Tavolina: '', Totali: '', Paguar: '', Mbetja: '',
        Statusi: '  ' + i.qty + ' x ' + i.name,
        Metoda: '', HapurNe: '', MbyllurNe: '',
        Pronari: f((i.qty || 0) * (i.price || 0))
      });
    });
  });
  if (rows.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Detajet');

  XLSX.writeFile(wb, 'Mbyllje_Ditore_' + report.day + '.xlsx');
  toast('Raporti u shkarkua', 'ok');
}

function rEodReports() {
  var el = document.getElementById('eod-reports-list');
  if (!el) return;
  var reports = getEodReports();
  if (!reports.length) {
    el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë raport mbylljeje ende. Bëj "Mbyllje Ditore" për të gjeneruar raportin e parë.</div>';
    return;
  }
  el.innerHTML = reports.map(function (r) {
    return '<div class="eod-report-row">' +
      '<div class="eod-report-info">' +
        '<div class="eod-report-day">' + esc(r.day) + '</div>' +
        '<div class="eod-report-meta">' + esc(r.createdAt) + ' · ' + r.tablesClosed + ' tavolina · ' + f(r.revenue) + ' të ardhura · ' + r.itemsSold + ' artikuj</div>' +
      '</div>' +
      '<button class="toolbtn" onclick="exportEodReport(' + r.id + ')">📥 Shkarko XLSX</button>' +
    '</div>';
  }).join('');
}


// ─── End of Day (Mbyllje Ditore) ────────────────────────────────────

function doEndOfDay() {
  if (!can('END_OF_DAY')) { toast('Vetëm admini!', 'er'); return; }
  if (!confirm('Je i sigurt? Kjo do mbyllë të gjitha tavolinat dhe do pastroj ditën.')) return;

  var openTables = openT();
  var day = shiftLabel();
  var eodTables = [];

  openTables.forEach(function (t) {
    var tt = tot(t.id), s = stat(t);
    var items = S.orders.filter(function (o) { return o.tid === t.id; }).map(function (o) {
      return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty };
    });

    // Collect table data for EOD report
    eodTables.push({
      table: t.name,
      total: tt,
      paid: t.paid || 0,
      remaining: Math.max(0, tt - (t.paid || 0)),
      status: s,
      payMethod: t.payMethod || 'cash',
      openedAt: t.at,
      closedAt: dtStamp(),
      owner: t.owner || DEFAULT_OWNER,
      items: items
    });

    archiveTable(t);

    if ((s === 'unpaid' && tt > 0) || s === 'partial') {
      var list = getUnpaid();
      list.unshift({
        id: Date.now() + t.id,
        tableId: t.id,
        table: t.name,
        description: 'Mbyllje ditore automatike',
        total: tt,
        paid: t.paid || 0,
        remaining: Math.max(0, tt - (t.paid || 0)),
        openedAt: t.at,
        closedAt: dtStamp(),
        timestamp: Date.now(),
        items: items,
        resolved: false
      });
      setUnpaid(list);
    }

    logAction('TABLE_CLOSE_EOD', {
      day: day, tableId: t.id, tableName: t.name,
      total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0))
    });

    t.open = false;
  });

  S.orders = S.orders.filter(function (o) {
    return openT().some(function (t) { return t.id === o.tid; });
  });

  // Also include already-closed tables since the last EOD in this report
  var alreadyClosed = closedTablesSinceLastEod().filter(function (ct) {
    return !eodTables.some(function (et) { return et.table === ct.table && et.openedAt === ct.openedAt; });
  });
  var allEodTables = alreadyClosed.concat(eodTables);

  var totalRevenue = allEodTables.reduce(function (s, t) { return s + (t.total || 0); }, 0);
  var totalItems = allEodTables.reduce(function (s, t) {
    return s + (t.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0);
  }, 0);

  // Save EOD report for download from Settings
  saveEodReport(day, {
    tablesClosed: allEodTables.length,
    revenue: totalRevenue,
    itemsSold: totalItems,
    cancels: dailyCancels(),
    unpaidCount: getUnpaid().filter(function (u) { return !u.resolved; }).length,
    tables: allEodTables
  });

  logAction('END_OF_DAY', {
    day: day,
    tablesClosed: allEodTables.length,
    revenue: totalRevenue
  });

  _settings.lastEodAt = Date.now();

  S.cur = null;
  sv();
  mClose();
  rSB();
  goDash();
  toast('Dita u mbyll! Raporti gjendet te Cilësimet → Raportet.', 'ok');
}


// ─── Excel Export ────────────────────────────────────────────────────

function exportExcel() {
  if (typeof XLSX === 'undefined') { toast('Libraria Excel nuk u ngarkua', 'er'); return; }

  var archive = getArchive();
  var model = _reportingService ? _reportingService.buildExcelModel(archive) : null;
  var allDays = model ? model.allDays : Object.keys(archive).sort();
  var allSessions = model ? model.sessions : [];
  if (!model) {
    allDays.forEach(function (day) {
      (archive[day] || []).forEach(function (t) {
        allSessions.push({ day: day, t: t });
      });
    });
  }

  if (!allSessions.length) {
    toast('Asnjë të dhënë arkive për eksportim', 'er');
    return;
  }

  var byTable = model ? model.byTable : {};
  if (!model) {
    allSessions.forEach(function (s) {
      var name = s.t.table || 'Pa Emër';
      if (!byTable[name]) byTable[name] = [];
      byTable[name].push(s);
    });
  }

  var wb = XLSX.utils.book_new();

  var summaryRows = model ? model.summaryRows : allDays.map(function (day) {
    var tables = archive[day] || [];
    var rev = 0, items = 0;
    tables.forEach(function (t) {
      rev += t.total || 0;
      (t.items || []).forEach(function (i) { items += i.qty || 0; });
    });
    return { Data: day, TeArdhura: rev, TavolinaTeMbyllura: tables.length, ArtikujTeShitur: items };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'PërmbledhjeDitore');

  var tableNames = model ? model.tableNames : Object.keys(byTable).sort();
  var usedNames = {};

  tableNames.forEach(function (tableName) {
    var sessions = byTable[tableName].sort(function (a, b) {
      return (a.t.timestamp || 0) - (b.t.timestamp || 0);
    });
    var rows = [];

    sessions.forEach(function (s, idx) {
      var t = s.t;
      rows.push({
        '#': 'Sesioni ' + (idx + 1),
        Produkti: '', Sasia: '', Çmimi: '', Totali: '',
        HapurNë: t.openedAt || '-', MbyllurNë: t.closedAt || '-',
        Statusi: t.status || '', Paguar: t.paid || 0, Mbetja: t.remaining || 0
      });

      (t.items || []).forEach(function (i) {
        rows.push({
          '#': '', Produkti: i.name, Sasia: i.qty, Çmimi: i.price,
          Totali: (i.qty || 0) * (i.price || 0),
          HapurNë: '', MbyllurNë: '', Statusi: '', Paguar: '', Mbetja: ''
        });
      });

      rows.push({
        '#': '', Produkti: '── TOTALI ──', Sasia: '', Çmimi: '',
        Totali: t.total || 0,
        HapurNë: '', MbyllurNë: '', Statusi: '', Paguar: '', Mbetja: ''
      });

      if (idx < sessions.length - 1) {
        rows.push({ '#': '', Produkti: '', Sasia: '', Çmimi: '', Totali: '', HapurNë: '', MbyllurNë: '', Statusi: '', Paguar: '', Mbetja: '' });
      }
    });

    var sheetName = tableName.replace(/[:\\/?*\[\]]/g, '').substring(0, 31);
    if (usedNames[sheetName]) {
      var c = 2;
      while (usedNames[sheetName + ' ' + c]) c++;
      sheetName = (sheetName + ' ' + c).substring(0, 31);
    }
    usedNames[sheetName] = true;

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
  });

  XLSX.writeFile(wb, 'Bar_POS_Raport_' + isoDay() + '.xlsx');
  toast('Excel u eksportua', 'ok');
}


// ─── Export Products ─────────────────────────────────────────────────

function exportProducts() {
  if (typeof XLSX === 'undefined') { toast('Libraria Excel nuk u ngarkua', 'er'); return; }
  if (!S.products.length) { toast('Asnjë produkt për eksportim', 'er'); return; }

  var rows = S.products.map(function (p) {
    return { Emri: p.name, Kategoria: p.cat, Cmimi: p.price };
  });

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Produktet');
  XLSX.writeFile(wb, 'Produktet_' + isoDay() + '.xlsx');
  toast('Produktet u eksportuan', 'ok');
}


// ─── Archive Page (Full View) ────────────────────────────────────────

function rArchivePage() {
  var archive = getArchive();
  var allDays = _archiveService ? _archiveService.buildArchiveDays(archive) : Object.keys(archive).sort().reverse();

  // Apply date filter
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';

  var filteredDays = _archiveService ? _archiveService.filterDays(allDays, from, to) : allDays.filter(function (d) {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  // Calculate stats for filtered days
  var stats = _archiveService
    ? _archiveService.calculateArchiveStats(archive, filteredDays)
    : (function () {
        var totalRev = 0, totalTables = 0, totalItems = 0;
        filteredDays.forEach(function (d) {
          var list = archive[d] || [];
          totalTables += list.length;
          list.forEach(function (t) {
            totalRev += t.total || 0;
            (t.items || []).forEach(function (i) { totalItems += i.qty || 0; });
          });
        });
        return { totalRev: totalRev, totalTables: totalTables, totalItems: totalItems, daysCount: filteredDays.length };
      })();

  // Render stats bar
  var statsEl = document.getElementById('arch-stats');
  statsEl.innerHTML =
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.daysCount + '</div><div class="arch-stat-lbl">Ditë</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.totalTables + '</div><div class="arch-stat-lbl">Tavolina</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + f(stats.totalRev) + '</div><div class="arch-stat-lbl">Të Ardhura</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.totalItems + '</div><div class="arch-stat-lbl">Artikuj</div></div>';

  // Render day tabs
  var tabsEl = document.getElementById('arch-day-tabs');
  if (!filteredDays.length) {
    tabsEl.innerHTML = '';
    document.getElementById('arch-content').innerHTML = '<div class="arch-empty">Asnjë arkivë për këtë periudhë.</div>';
    return;
  }

  tabsEl.innerHTML = filteredDays.map(function (d, idx) {
    return '<button class="arch-day' + (idx === 0 ? ' active' : '') + '" onclick="rArchiveDay(\'' + d + '\', this)">' + d + '</button>';
  }).join('');

  // Render first day
  rArchiveDay(filteredDays[0]);
}

function rArchiveDay(day, btn) {
  // Highlight active tab
  if (btn) {
    document.querySelectorAll('#arch-day-tabs .arch-day').forEach(function (b) { b.classList.remove('active'); });
    btn.classList.add('active');
  } else {
    var tabs = document.querySelectorAll('#arch-day-tabs .arch-day');
    tabs.forEach(function (b) { b.classList.remove('active'); if (b.textContent === day) b.classList.add('active'); });
  }

  var archive = getArchive();
  var list = _archiveService ? _archiveService.getArchiveDayEntries(archive, day) : (archive[day] || []);
  var el = document.getElementById('arch-content');

  if (!list.length) {
    el.innerHTML = '<div class="arch-empty">Asnjë tavolinë e arkivuar për këtë ditë.</div>';
    return;
  }

  el.innerHTML = list.map(function (t) {
    var items = (t.items || []).map(function (i) {
      return '<li>' + i.qty + ' x ' + esc(i.name) + ' — ' + f((i.qty || 0) * (i.price || 0)) + '</li>';
    }).join('');
    var statusLabel = t.status === 'paid' ? 'PAGUAR' : 'PA PAGUAR';
    var statusClass = t.status === 'paid' ? 'bp' : 'bu';
    return '<div class="arch-card"><div class="arch-top"><div>' +
      '<div class="arch-name">' + esc(t.table) + ' <span class="badge ' + statusClass + '" style="font-size:9px;padding:2px 6px">' + statusLabel + '</span></div>' +
      '<div class="arch-meta">Hapur ' + esc(t.openedAt || '-') + ' · Mbyllur ' + esc(t.closedAt || '-') +
      (t.owner ? ' · ' + esc(t.owner) : '') + '</div>' +
      '</div><div class="arch-total">' + f(t.total) + '</div></div>' +
      '<ul class="arch-items">' + items + '</ul></div>';
  }).join('');
}

function applyArchivePeriod() {
  var periodEl = document.getElementById('arch-period');
  if (!periodEl) return;
  var days = parseInt(periodEl.value, 10);
  if (!days) {
    rArchivePage();
    return;
  }

  var now = new Date();
  var fromDate = new Date(now.getTime() - (days - 1) * 86400000);
  var from = isoDay(fromDate);
  var to = isoDay(now);

  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  if (fromEl) fromEl.value = from;
  if (toEl) toEl.value = to;

  rArchivePage();
}

function exportArchiveFiltered() {
  if (typeof XLSX === 'undefined') { toast('Libraria Excel nuk u ngarkua', 'er'); return; }

  var archive = getArchive();
  var allDays = _archiveService ? _archiveService.buildArchiveDays(archive) : Object.keys(archive).sort().reverse();
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';

  var filteredDays = _archiveService ? _archiveService.filterDays(allDays, from, to) : allDays.filter(function (d) {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  var sessions = _archiveService ? _archiveService.collectSessions(archive, filteredDays) : (function () {
    var result = [];
    filteredDays.forEach(function (day) {
      (archive[day] || []).forEach(function (t) {
        result.push({ day: day, t: t });
      });
    });
    return result;
  })();

  if (!sessions.length) {
    toast('Asnjë raport për eksport në këtë periudhë', 'er');
    return;
  }

  var wb = XLSX.utils.book_new();

  var summaryRows = _archiveService ? _archiveService.buildSummaryRows(archive, filteredDays) : filteredDays.map(function (day) {
    var tables = archive[day] || [];
    var rev = 0, items = 0;
    tables.forEach(function (t) {
      rev += t.total || 0;
      (t.items || []).forEach(function (i) { items += i.qty || 0; });
    });
    return {
      Data: day,
      TavolinaTeMbyllura: tables.length,
      TeArdhura: rev,
      ArtikujTeShitur: items
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Përmbledhje');

  var detailRows = [];
  if (!_archiveService) sessions.sort(function (a, b) { return (b.t.timestamp || 0) - (a.t.timestamp || 0); });
  sessions.forEach(function (s) {
    var t = s.t;
    detailRows.push({
      Data: s.day,
      Tavolina: t.table || '-',
      Statusi: t.status || '-',
      HapurNe: t.openedAt || '-',
      MbyllurNe: t.closedAt || '-',
      Pronari: t.owner || '-',
      Totali: t.total || 0,
      Paguar: t.paid || 0,
      Mbetja: t.remaining || 0,
      Artikull: '',
      Sasia: '',
      Cmimi: '',
      Vlera: ''
    });
    (t.items || []).forEach(function (i) {
      detailRows.push({
        Data: s.day,
        Tavolina: t.table || '-',
        Statusi: '',
        HapurNe: '',
        MbyllurNe: '',
        Pronari: '',
        Totali: '',
        Paguar: '',
        Mbetja: '',
        Artikull: i.name || '',
        Sasia: i.qty || 0,
        Cmimi: i.price || 0,
        Vlera: (i.qty || 0) * (i.price || 0)
      });
    });
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Detaje');

  var fileRange = (from || 'fillimi') + '_deri_' + (to || 'sot');
  XLSX.writeFile(wb, 'Arkiva_Raport_' + fileRange + '.xlsx');
  toast('Raporti i arkivës u eksportua', 'ok');
}

function clearArchiveFilter() {
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var periodEl = document.getElementById('arch-period');
  if (fromEl) fromEl.value = '';
  if (toEl) toEl.value = '';
  if (periodEl) periodEl.value = '';
  rArchivePage();
}


// ─── Change Password ─────────────────────────────────────────────────

async function doChangePassword() {
  if (!can('CHANGE_PASSWORD')) { toast('Vetëm admini!', 'er'); return; }
  var cur = document.getElementById('set-cur-pass').value;
  var np = document.getElementById('set-new-pass').value;
  var conf = document.getElementById('set-conf-pass').value;

  if (!cur) { toast('Shkruaj fjalëkalimin aktual!', 'er'); return; }
  if (!np || np.length < 4) { toast('Fjalëkalimi i ri duhet të ketë së paku 4 shkronja!', 'er'); return; }
  if (np !== conf) { toast('Fjalëkalimet nuk përputhen!', 'er'); return; }

  try {
    var res = await fetch('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: cur, newPassword: np })
    });
    var data = await res.json();
    if (!res.ok) {
      toast(data.error || 'Gabim!', 'er');
      return;
    }
    // Update local hash so login works without refresh
    ADMIN_PASS_HASH = await hashPassword(np);
    document.getElementById('set-cur-pass').value = '';
    document.getElementById('set-new-pass').value = '';
    document.getElementById('set-conf-pass').value = '';
    toast('Fjalëkalimi u ndryshua me sukses!', 'ok');
  } catch (e) {
    toast('Gabim lidhje me serverin', 'er');
  }
}


// ─── Top Products Analytics ──────────────────────────────────────────

function rTopProducts() {
  var el = document.getElementById('top-products-list');
  if (!el) return;

  var period = (document.getElementById('top-prod-period') || {}).value || 'all';
  var archive = getArchive();
  var allDays = Object.keys(archive);

  var filteredDays = _reportingService ? _reportingService.getDaysByPeriod(allDays, period) : allDays;
  var top = _reportingService ? _reportingService.buildTopProducts(archive, filteredDays, S.orders) : [];
  if (!_reportingService) {
    var prodMap = {};
    filteredDays.forEach(function (day) {
      (archive[day] || []).forEach(function (t) {
        (t.items || []).forEach(function (i) {
          var key = i.name || 'Unknown';
          if (!prodMap[key]) prodMap[key] = { name: key, qty: 0, revenue: 0, pid: i.pid };
          prodMap[key].qty += (i.qty || 0);
          prodMap[key].revenue += (i.qty || 0) * (i.price || 0);
        });
      });
    });
    S.orders.forEach(function (o) {
      var key = o.name || 'Unknown';
      if (!prodMap[key]) prodMap[key] = { name: key, qty: 0, revenue: 0, pid: o.pid };
      prodMap[key].qty += (o.qty || 0);
      prodMap[key].revenue += (o.qty || 0) * (o.price || 0);
    });
    top = Object.values(prodMap).sort(function (a, b) {
      if (b.qty !== a.qty) return b.qty - a.qty;
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return a.name.localeCompare(b.name);
    });
  }

  if (!top.length) {
    el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë të dhënë ende për këtë periudhë.</div>';
    return;
  }

  var maxQty = top[0].qty || 1;

  // Find product category from S.products
  el.innerHTML = top.map(function (p, idx) {
    var prod = S.products.find(function (x) { return x.id === p.pid || x.name === p.name; });
    var cat = prod ? prod.cat : '';
    var pct = Math.round((p.qty / maxQty) * 100);
    return '<div class="top-prod-row">' +
      '<div class="top-prod-rank">' + (idx + 1) + '</div>' +
      '<div class="top-prod-info">' +
        '<div class="top-prod-name">' + esc(p.name) + '</div>' +
        '<div class="top-prod-cat">' + esc(cat) + '</div>' +
      '</div>' +
      '<div class="top-prod-bar-wrap"><div class="top-prod-bar" style="width:' + pct + '%"></div></div>' +
      '<div class="top-prod-qty">' + p.qty + ' copë</div>' +
      '<div class="top-prod-rev">' + f(p.revenue) + '</div>' +
    '</div>';
  }).join('');
}


// ─── Keyboard Shortcuts ──────────────────────────────────────────────

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') mClose();
  if (e.key === 'Enter') {
    if (document.getElementById('login-screen').style.display !== 'none') {
      doLogin();
      return;
    }
    if (S.mod) {
      if (S.mod === 'tbl')   doAddTable();
      else if (S.mod === 'prod')  doAddProd();
      else if (S.mod === 'part')  doPartial();
      else if (S.mod === 'editp') doEditProd();
      else if (S.mod === 'waiter') doAddWaiter();
    }
  }
});


// ─── Waiter Management (Admin only) ─────────────────────────────

function rWaiters() {
  _waitersController.rWaiters();
}

async function doAddWaiter() {
  await _waitersController.doAddWaiter();
}

function delWaiter(username) {
  _waitersController.delWaiter(username);
}


// ─── Toast Notification ──────────────────────────────────────────────

function toast(msg, type) {
  _uiController.toast(msg, type);
}


// ─── Mobile Menu ─────────────────────────────────────────────────────

function toggleMobileMenu() {
  _uiController.toggleMobileMenu();
}

function closeMobileMenu() {
  _uiController.closeMobileMenu();
}


// ─── Order Notification Sound & Badge (Admin) ────────────────────────

function playNotifySound() {
  _uiController.playNotifySound();
}

function checkNewOrders(newCount) {
  _uiController.checkNewOrders(newCount);
}

function dismissNotify() {
  _uiController.dismissNotify();
}

function requestNotifyPermission() {
  _uiController.requestNotifyPermission();
}

if (_uiController) _uiController.setupMobileNavigation();


// ─── Full Reset (Admin) ──────────────────────────────────────────────

function doFullReset() {
  if (!can('FULL_RESET')) { toast('Vetëm admini!', 'er'); return; }
  if (!confirm('KUJDES: Kjo do fshijë TË GJITHA të dhënat — tavolina, porosi, arkiven, regjistrin dhe faturat e papaguara.\n\nJe i sigurt?')) return;
  if (!confirm('KONFIRMO SËRISH: Nuk mund të rikthehet. Vazhdo?')) return;

  S.tables = [];
  S.orders = [];
  S.ntid = 1;
  S.noid = 1;
  S.nbid = 1;
  S.cur = null;
  S.mod = null;
  S.epid = null;

  _archive = {};
  _log = [];
  _unpaid = [];
  _eodReports = [];

  saveToFile();
  rSB(); goDash();
  toast('Sistemi u resetua plotësisht', 'ok');
}


// ─── Sync & Bootstrap ────────────────────────────────────────────────

var _syncVersion = 0;
var _syncInterval = null;
var _iAmSaving = false;

function startSync() {
  if (_syncInterval) return;
  fetch('/api/version').then(function (r) { return r.json(); }).then(function (d) {
    _syncVersion = d.version;
  }).catch(function () {});

  _syncInterval = setInterval(function () {
    if (_iAmSaving) return;
    fetch('/api/version').then(function (r) { return r.json(); }).then(function (d) {
      if (d.version && d.version !== _syncVersion) {
        _syncVersion = d.version;
        var prevOrderCount = S.orders.reduce(function (s, o) { return s + o.qty; }, 0);
        loadFromFile(function () {
          ld();
          var newOrderCount = S.orders.reduce(function (s, o) { return s + o.qty; }, 0);
          checkNewOrders(newOrderCount);
          rSB();
          rTop();
          var curView = document.querySelector('.view.act');
          if (curView) {
            var id = curView.id;
            if (id === 'v-dash') rDash();
            else if (id === 'v-table' && S.cur) { rBill(); rGrid(); }
            else if (id === 'v-unpaid') rUnpaid();
          }
        });
      }
    }).catch(function () {});
  }, 2000);
}

// Override saveToFile to track sync version
var _origSave = saveToFile;
saveToFile = function () {
  _iAmSaving = true;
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
    .then(function () {
      return fetch('/api/version');
    })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d.version) _syncVersion = d.version;
    })
    .catch(function (e) { console.warn('Save failed:', e); })
    .finally(function () {
      _saving = false;
      _iAmSaving = false;
      if (_dirty) saveToFile();
    });
};

loadFromFile(function () {
  ld();
  try {
    var session = JSON.parse(sessionStorage.getItem('pos_session'));
    if (session && session.role && session.user) {
      _role = session.role;
      _currentUser = session.user;
      showApp();
      startSync();
      return;
    }
  } catch (e) {}
  document.getElementById('login-screen').style.display = 'flex';
  startSync();
});
