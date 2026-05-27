/* ===================================================================
   Health Check Modal
   =================================================================== */

var _healthCheckRunning = false;

async function openHealthCheck() {
  mOpen('health');
  await runHealthCheck();
}

async function runHealthCheck() {
  if (_healthCheckRunning) return;
  _healthCheckRunning = true;

  var checksEl = document.getElementById('hc-checks');
  var overallEl = document.getElementById('hc-overall');
  var tsEl = document.getElementById('hc-timestamp');

  if (checksEl) checksEl.innerHTML = '<div class="hc-loading"><span class="hc-spin">&#9696;</span> Duke kontrolluar...</div>';
  if (overallEl) overallEl.innerHTML = '';
  if (tsEl) tsEl.textContent = '';

  var checks = [];
  var allOk = true;

  // 1. API reachability
  try {
    var t0 = Date.now();
    var r = await fetch('/api/health', { cache: 'no-store' });
    var ping = Date.now() - t0;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var data = await r.json();

    checks.push({
      label: 'API Server',
      ok: true,
      detail: 'Online · ' + ping + 'ms'
    });

    checks.push({
      label: 'Database Connection',
      ok: data.db === 'connected',
      detail: data.db === 'connected' ? 'PostgreSQL i lidhur' : 'Lidhja dështoi'
    });

    checks.push({
      label: 'Products',
      ok: true,
      detail: data.products + ' produkte në DB'
    });

    checks.push({
      label: 'Open Tables',
      ok: true,
      detail: data.openTables + ' tavolina hapur'
    });

    checks.push({
      label: 'Archive Entries',
      ok: true,
      detail: data.archiveEntries + ' regjistrime'
    });

    checks.push({
      label: 'EOD Reports',
      ok: true,
      detail: data.eodReports + ' raporte EOD'
    });

    if (data.db !== 'connected') allOk = false;

  } catch (e) {
    checks.push({ label: 'API Server', ok: false, detail: 'I paarritshëm: ' + (e.message || 'Gabim rrjeti') });
    checks.push({ label: 'Database Connection', ok: false, detail: 'Nuk u arrit të kontrollohej' });
    allOk = false;
  }

  // 2. Data sync endpoint
  try {
    var t1 = Date.now();
    var sr = await fetch('/api/data', { cache: 'no-store' });
    var syncPing = Date.now() - t1;
    checks.push({
      label: 'Data Sync (/api/data)',
      ok: sr.ok,
      detail: sr.ok ? 'OK · ' + syncPing + 'ms' : 'HTTP ' + sr.status
    });
    if (!sr.ok) allOk = false;
  } catch (e) {
    checks.push({ label: 'Data Sync (/api/data)', ok: false, detail: e.message || 'Gabim' });
    allOk = false;
  }

  // 3. Auth session
  try {
    var ar = await fetch('/auth/session', { cache: 'no-store' });
    var ad = await ar.json();
    checks.push({
      label: 'Session Auth',
      ok: ar.ok && !!ad.role,
      detail: ar.ok && ad.role ? 'Aktiv · ' + (ad.role || '') : 'Sesioni skadoi'
    });
    if (!ar.ok || !ad.role) allOk = false;
  } catch (e) {
    checks.push({ label: 'Session Auth', ok: false, detail: e.message || 'Gabim' });
    allOk = false;
  }

  // 4. In-memory state
  var hasProducts = Array.isArray(S.products) && S.products.length > 0;
  checks.push({
    label: 'Client State (Products)',
    ok: hasProducts,
    detail: hasProducts ? S.products.length + ' produkte të ngarkuara' : 'Asnjë produkt i ngarkuar'
  });
  if (!hasProducts) allOk = false;

  var hasSlots = Array.isArray(S.slots);
  checks.push({
    label: 'Client State (Slots/Map)',
    ok: true,
    detail: S.slots.length + ' slots · ' + S.tables.filter(function(t){return t.open;}).length + ' tavolina hapur'
  });

  // 5. Party mode status
  var partyOn = typeof isPartyMode === 'function' && isPartyMode();
  checks.push({
    label: 'Party Mode',
    ok: true,
    detail: partyOn ? ('ON · x' + (typeof getPartyMultiplier === 'function' ? getPartyMultiplier() : '?')) : 'OFF',
    info: true
  });

  // Render
  _renderHealthChecks(checks, allOk);
  _healthCheckRunning = false;

  // Update topbar dot
  _updateHealthDot(allOk);
}

function _renderHealthChecks(checks, allOk) {
  var checksEl = document.getElementById('hc-checks');
  var overallEl = document.getElementById('hc-overall');
  var tsEl = document.getElementById('hc-timestamp');

  if (!checksEl) return;

  var html = '';
  checks.forEach(function(c) {
    var icon = c.info ? '&#9432;' : (c.ok ? '&#10003;' : '&#10007;');
    var cls = c.info ? 'hc-row-info' : (c.ok ? 'hc-row-ok' : 'hc-row-fail');
    html += '<div class="hc-row ' + cls + '">' +
      '<span class="hc-icon">' + icon + '</span>' +
      '<div class="hc-row-body">' +
        '<span class="hc-row-label">' + esc(c.label) + '</span>' +
        '<span class="hc-row-detail">' + esc(c.detail) + '</span>' +
      '</div>' +
    '</div>';
  });
  checksEl.innerHTML = html;

  if (overallEl) {
    overallEl.innerHTML = allOk
      ? '<span class="hc-badge hc-badge-ok">&#10003; Gjithçka OK</span>'
      : '<span class="hc-badge hc-badge-fail">&#9888; Ka Probleme</span>';
  }

  if (tsEl) {
    tsEl.textContent = 'Kontrolluar: ' + new Date().toLocaleTimeString();
  }
}

function _updateHealthDot(ok) {
  var dot = document.getElementById('tb-health-dot');
  if (!dot) return;
  dot.className = 'tb-health-dot ' + (ok ? 'dot-ok' : 'dot-fail');
}
