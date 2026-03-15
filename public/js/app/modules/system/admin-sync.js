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
  if (_waitersController) _waitersController.rWaiters();
}

async function doAddWaiter() {
  if (_waitersController) await _waitersController.doAddWaiter();
}

function delWaiter(username) {
  if (_waitersController) _waitersController.delWaiter(username);
}


// ─── Toast Notification ──────────────────────────────────────────────

function toast(msg, type) {
  if (_uiController) _uiController.toast(msg, type);
  else { var el = document.getElementById('toast'); el.textContent = msg; el.className = 'show' + (type ? ' ' + type : ''); setTimeout(function () { el.className = ''; }, 2500); }
}


// ─── Mobile Menu ─────────────────────────────────────────────────────

function toggleMobileMenu() {
  if (_uiController) _uiController.toggleMobileMenu();
}

function closeMobileMenu() {
  if (_uiController) _uiController.closeMobileMenu();
}


// ─── Order Notification Sound & Badge (Admin) ────────────────────────

function playNotifySound() {
  if (_uiController) _uiController.playNotifySound();
}

function checkNewOrders(newCount) {
  if (_uiController) _uiController.checkNewOrders(newCount);
}

function dismissNotify() {
  if (_uiController) _uiController.dismissNotify();
}

function requestNotifyPermission() {
  if (_uiController) _uiController.requestNotifyPermission();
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
