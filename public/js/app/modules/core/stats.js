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
      saveToFile: saveToFile,
      logAction: logAction
    })
  : null;

var _productService = (typeof window.createProductService === 'function')
  ? window.createProductService({
      getProducts: function () { return S.products; },
      setProducts: function (products) { S.products = products; },
      nextProductId: function () { return S.npid++; },
      ensureInventoryRows: ensureInventoryRows,
      saveToFile: saveToFile,
      logAction: logAction
    })
  : null;

var _fiscalizationAdapter = (typeof window.createFiscalizationAdapter === 'function')
  ? window.createFiscalizationAdapter({
      getSettingsData: getSettingsData,
      setSettingsData: setSettingsData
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
      dailyCollectedRevenue: dailyCollectedRevenue,
      dailyOutstandingAmount: dailyOutstandingAmount,
      dailyItemsSold: dailyItemsSold,
      dailyCancels: dailyCancels,
      esc: esc,
      f: f,
      mOpen: function (n) { mOpen(n); }
    })
  : null;

var _waitersController = (typeof window.createWaitersController === 'function')
  ? window.createWaitersController({
      getWaiters: getWaiters,
      setWaiters: setWaiters,
      can: can,
      roles: Roles,
      roleLabels: RoleLabels,
      esc: esc,
      logAction: logAction,
      toast: function (m, t) { toast(m, t); },
      mClose: function () { mClose(); }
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
  var now = new Date();
  if (now.getHours() < 6) return isoDay(new Date(now.getTime() - 24 * 3600 * 1000));
  return isoDay(now);
}

function todayClosedTables() {
  return closedTablesSinceLastEod();
}

function myTodayClosedTables() {
  return myClosedTablesSinceLastEod();
}

function dailyRevenue()    { return _sessionStats ? _sessionStats.dailyRevenue() : closedTablesSinceLastEod().reduce(function (s, t) { return s + (t.total || 0); }, 0); }
function dailyCollectedRevenue() { return _sessionStats ? _sessionStats.dailyCollectedRevenue() : closedTablesSinceLastEod().reduce(function (s, t) { return s + Number(t.paid || 0); }, 0); }
function dailyOutstandingAmount() {
  return _sessionStats
    ? _sessionStats.dailyOutstandingAmount()
    : closedTablesSinceLastEod().reduce(function (s, t) {
        if (t.remaining != null && t.remaining !== '') return s + Number(t.remaining || 0);
        return s + Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
      }, 0);
}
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
