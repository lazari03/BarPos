// ─── Shift Management ────────────────────────────────────────────────────────
// Handles opening/closing shifts, shift summary, shift history

var _activeShift = null;
var _shiftList = [];

var SHIFT_NAMES = [
  { value: 'Mëngjes',  label: 'Mëngjes    (06:00 – 12:00)' },
  { value: 'Paradite', label: 'Paradite   (08:00 – 16:00)' },
  { value: 'Mesdita',  label: 'Mesdita    (12:00 – 17:00)' },
  { value: 'Mbrëmje',  label: 'Mbrëmje    (17:00 – 22:00)' },
  { value: 'Natë',     label: 'Natë       (22:00 – 06:00)' },
];

// ── State helpers ─────────────────────────────────────────────────────────────

function getActiveShift()    { return _activeShift; }
function setActiveShift(v)   { _activeShift = v || null; }

// ── Topbar button state ───────────────────────────────────────────────────────

function rShiftBtn() {
  var wrap      = document.getElementById('tb-ops-wrap');
  var opsBtn    = document.getElementById('tb-ops-btn');
  var opsLabel  = document.getElementById('tb-ops-label');
  var eodItem   = document.getElementById('tbop-eod');
  var sepItem   = document.getElementById('tbop-sep');
  var openItem  = document.getElementById('tbop-shift-open');
  var closeItem = document.getElementById('tbop-shift-close');

  var hasPerm = typeof can === 'function' && can('MANAGE_SHIFT');
  var hasEod  = typeof can === 'function' && can('END_OF_DAY');

  // Show/hide the whole wrapper based on whether user has any action
  if (wrap) wrap.style.display = (hasPerm || hasEod) ? '' : 'none';

  // EOD item and separator
  if (eodItem) eodItem.style.display = hasEod ? '' : 'none';
  if (sepItem) sepItem.style.display = (hasEod && hasPerm) ? '' : 'none';

  if (!hasPerm) {
    if (openItem)  openItem.style.display  = 'none';
    if (closeItem) closeItem.style.display = 'none';
    if (opsLabel)  opsLabel.textContent    = 'Veprime';
    if (opsBtn)    opsBtn.classList.remove('shift-active');
    return;
  }

  if (_activeShift && _activeShift.status === 'open') {
    if (openItem)  openItem.style.display  = 'none';
    if (closeItem) closeItem.style.display = '';
    if (opsLabel)  opsLabel.textContent    = _activeShift.name || 'Turn';
    if (opsBtn)    opsBtn.classList.add('shift-active');
  } else {
    if (openItem)  openItem.style.display  = '';
    if (closeItem) closeItem.style.display = 'none';
    if (opsLabel)  opsLabel.textContent    = 'Veprime';
    if (opsBtn)    opsBtn.classList.remove('shift-active');
  }
}

// ── Fetch active shift from server ────────────────────────────────────────────

function loadActiveShift(callback) {
  fetch('/api/shifts/active')
    .then(function (r) { return r.json(); })
    .then(function (shift) {
      _activeShift = shift || null;
      rShiftBtn();
      if (typeof callback === 'function') callback(_activeShift);
    })
    .catch(function () {
      _activeShift = null;
      rShiftBtn();
    });
}

// ── Open Shift ────────────────────────────────────────────────────────────────

function mOpenShift() {
  var selEl = document.getElementById('in-shift-name');
  if (selEl) {
    var h = new Date().getHours();
    var best;
    if (h >= 8 && h < 16)       best = 'Paradite'; // 08:00–16:00
    else if (h >= 6 && h < 12)  best = 'Mëngjes';  // 06:00–12:00
    else if (h >= 12 && h < 17) best = 'Mesdita';  // 12:00–17:00
    else if (h >= 17 && h < 22) best = 'Mbrëmje';  // 17:00–22:00
    else                         best = 'Natë';      // 22:00–06:00
    selEl.value = best;
  }
  var noteEl = document.getElementById('in-shift-note');
  if (noteEl) noteEl.value = '';
  mOpen('shift-open');
}

function doOpenShift() {
  if (!can('MANAGE_SHIFT')) { toast('Nuk ke leje për të hapur turnin!', 'er'); return; }

  var nameEl = document.getElementById('in-shift-name');
  var noteEl = document.getElementById('in-shift-note');
  var name  = nameEl ? nameEl.value.trim() : 'Turn';
  var note  = noteEl ? noteEl.value.trim() : '';

  if (!name) { toast('Zgjidh emrin e turnit!', 'er'); return; }

  var day = typeof shiftLabel === 'function' ? shiftLabel() : isoDay();
  var now = typeof dtStamp  === 'function' ? dtStamp()   : new Date().toLocaleString('sq-AL');

  fetch('/api/shifts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name, day: day, openedAt: now, note: note })
  })
    .then(function (r) { return r.json(); })
    .then(function (shift) {
      if (shift && shift.id) {
        _activeShift = shift;
        rShiftBtn();
        mClose();
        toast('Turni "' + esc(shift.name) + '" u hap!', 'ok');
        if (typeof logAction === 'function') logAction('SHIFT_OPEN', { name: shift.name, day: shift.day });
      } else {
        toast('Gabim gjatë hapjes së turnit', 'er');
      }
    })
    .catch(function () { toast('Gabim lidhje me serverin', 'er'); });
}

// ── Close Shift ───────────────────────────────────────────────────────────────

function mOpenShiftClose() {
  if (!_activeShift) {
    toast('Nuk ka turn aktiv për t\'u mbyllur.', 'er');
    return;
  }
  var summaryEl = document.getElementById('shift-close-summary');
  if (summaryEl) summaryEl.innerHTML = _buildShiftSummaryHtml();
  mOpen('shift-close');
}

function _buildShiftSummaryHtml() {
  var actor       = typeof _currentUser !== 'undefined' && _currentUser ? _currentUser.username : '';
  var openTables  = typeof openT === 'function' ? openT() : [];
  var f2          = typeof f === 'function' ? f : function (v) { return v; };

  // Already-closed tables by this waiter since last EOD
  var closedInShift = (typeof closedTablesSinceLastEod === 'function')
    ? closedTablesSinceLastEod().filter(function (ct) { return !actor || ct.owner === actor; })
    : [];

  var openGross    = openTables.reduce(function (s, t) { return s + (typeof tot  === 'function' ? tot(t.id) : 0); }, 0);
  var openPaid     = openTables.reduce(function (s, t) { return s + (typeof paid === 'function' ? paid(t)   : 0); }, 0);
  var closedGross  = closedInShift.reduce(function (s, t) { return s + Number(t.total || 0); }, 0);
  var closedPaid   = closedInShift.reduce(function (s, t) { return s + Number(t.paid  || 0); }, 0);

  var totalGross   = openGross + closedGross;
  var totalPaid    = openPaid  + closedPaid;
  var outstanding  = Math.max(0, totalGross - totalPaid);

  var shiftOpenedAt = _activeShift ? esc(_activeShift.openedAt || '') : '';
  var shiftName     = _activeShift ? esc(_activeShift.name || 'Turn') : '';

  var html = '<div class="shift-summary">';
  html += '<div class="shift-summary-header">';
  html += '<span class="shift-summary-name">' + shiftName + '</span>';
  html += '<span class="shift-summary-since">Hapur: ' + shiftOpenedAt + '</span>';
  html += '</div>';
  html += '<div class="shift-kpis">';
  html += '<div class="shift-kpi"><div class="shift-kpi-val">' + closedInShift.length + '</div><div class="shift-kpi-lbl">Mbyllura gjatë turnit</div></div>';
  html += '<div class="shift-kpi"><div class="shift-kpi-val">' + openTables.length + '</div><div class="shift-kpi-lbl">Hapur tani</div></div>';
  html += '<div class="shift-kpi"><div class="shift-kpi-val">' + f2(totalGross) + '</div><div class="shift-kpi-lbl">Totali Faturuar</div></div>';
  html += '<div class="shift-kpi"><div class="shift-kpi-val">' + f2(totalPaid) + '</div><div class="shift-kpi-lbl">Të Arkëtuara</div></div>';
  if (outstanding > 0) {
    html += '<div class="shift-kpi shift-kpi-warn"><div class="shift-kpi-val">' + f2(outstanding) + '</div><div class="shift-kpi-lbl">Borxh</div></div>';
  }
  html += '</div>';
  if (openTables.length > 0) {
    html += '<div class="shift-open-tables-note">Tavolinat e hapura do arkivohen automatikisht gjatë mbylljes.</div>';
  }
  html += '</div>';
  return html;
}

function doShiftClose() {
  if (!can('MANAGE_SHIFT')) { toast('Nuk ke leje për të mbyllur turnin!', 'er'); return; }
  if (!_activeShift) { toast('Nuk ka turn aktiv!', 'er'); mClose(); return; }

  var shiftId   = _activeShift.id;
  var actor     = typeof _currentUser !== 'undefined' && _currentUser ? _currentUser.username : '';
  var openTbls  = typeof openT === 'function' ? openT() : [];
  var day       = typeof shiftLabel === 'function' ? shiftLabel() : isoDay();
  var closedAt  = typeof dtStamp === 'function' ? dtStamp() : new Date().toLocaleString('sq-AL');
  var shiftTables = [];

  // Include tables already archived since the last EOD that belong to this waiter
  // (tables closed by the waiter before shift-close was triggered)
  if (typeof closedTablesSinceLastEod === 'function') {
    var alreadyClosed = closedTablesSinceLastEod().filter(function (ct) {
      return !actor || ct.owner === actor;
    });
    alreadyClosed.forEach(function (ct) {
      shiftTables.push({
        table: ct.table, total: ct.total, paid: ct.paid,
        remaining: Math.max(0, Number(ct.total || 0) - Number(ct.paid || 0)),
        status: ct.status, payMethod: ct.payMethod || 'cash',
        openedAt: ct.openedAt, closedAt: ct.closedAt,
        owner: ct.owner || actor,
        items: ct.items || []
      });
    });
  }

  // Archive all currently open tables and add them to the report
  openTbls.forEach(function (t) {
    var tt = typeof tot  === 'function' ? tot(t.id)  : 0;
    var pa = typeof paid === 'function' ? paid(t)    : 0;
    var s  = typeof stat === 'function' ? stat(t)    : 'paid';
    var items = typeof paymentRows === 'function'
      ? paymentRows(S.orders.filter(function (o) { return o.tid === t.id; }), pa).map(function (o) {
          return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty, note: o.note || '', paidAmount: Math.max(0, Number(o.paidAmount || 0)) };
        })
      : [];

    shiftTables.push({
      table: t.name, total: tt, paid: pa,
      remaining: Math.max(0, tt - pa), status: s,
      payMethod: t.payMethod || 'cash',
      openedAt: t.at, closedAt: closedAt,
      owner: t.owner || (typeof DEFAULT_OWNER !== 'undefined' ? DEFAULT_OWNER : 'admin'),
      items: items
    });

    if (typeof archiveTable === 'function') {
      archiveTable(t, { day: day, timestamp: Date.now() + t.id, status: s, closedAt: closedAt });
    }

    if ((s === 'unpaid' && tt > 0) || s === 'partial') {
      var list = typeof getUnpaid === 'function' ? getUnpaid() : [];
      var ts = Date.now() + t.id;
      list.unshift({
        id: ts, tableId: t.id, table: t.name,
        description: 'Mbyllje turni: ' + (_activeShift.name || 'Turn'),
        total: tt, paid: pa, remaining: Math.max(0, tt - pa),
        openedAt: t.at, closedAt: closedAt, timestamp: ts,
        items: items, owner: t.owner || 'admin', status: s,
        archiveDay: day, archiveTimestamp: ts, resolved: false
      });
      if (typeof setUnpaid === 'function') setUnpaid(list);
    }

    if (typeof logAction === 'function') {
      logAction('TABLE_CLOSE_SHIFT', { shiftId: shiftId, tableId: t.id, tableName: t.name, total: tt, paid: pa });
    }
    t.open = false;
  });

  // Clean up orders for closed tables
  if (typeof S !== 'undefined') {
    S.orders = S.orders.filter(function (o) {
      return S.tables.some(function (t) { return t.id === o.tid && t.open; });
    });
  }

  var productSummary = typeof buildEodProductSummary === 'function' ? buildEodProductSummary(shiftTables) : [];
  var grossRev = shiftTables.reduce(function (s, t) { return s + Number(t.total || 0); }, 0);
  var paidRev  = shiftTables.reduce(function (s, t) { return s + Number(t.paid  || 0); }, 0);
  var outstanding = Math.max(0, grossRev - paidRev);
  var itemsSold = shiftTables.reduce(function (s, t) { return s + (t.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0); }, 0);

  // POST close to server
  fetch('/api/shifts/' + encodeURIComponent(shiftId) + '/close', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      closedAt: closedAt,
      tablesClosed: shiftTables.length,
      grossRevenue: grossRev,
      paidRevenue: paidRev,
      outstandingAmount: outstanding,
      itemsSold: itemsSold,
      cancels: typeof dailyCancels === 'function' ? dailyCancels() : 0,
      unpaidCount: typeof getUnpaid === 'function' ? getUnpaid().filter(function (u) { return !u.resolved; }).length : 0,
      tables: shiftTables,
      products: productSummary
    })
  })
    .then(function (r) { return r.json(); })
    .then(function (closed) {
      _activeShift = null;
      rShiftBtn();
      if (typeof sv         === 'function') sv();
      if (typeof mClose     === 'function') mClose();
      if (typeof rSB        === 'function') rSB();
      if (typeof goDash     === 'function') goDash();
      if (typeof rShiftList === 'function') rShiftList();
      toast('Turni u mbyll! ' + shiftTables.length + ' tavolina u arkivuan.', 'ok');
    })
    .catch(function () { toast('Gabim gjatë mbylljes së turnit', 'er'); });
}

// ── Shift history list ────────────────────────────────────────────────────────

function rShiftList() {
  var el = document.getElementById('shift-history-list');
  if (!el) return;
  el.innerHTML = '<div style="padding:12px;color:var(--color-text-dim);font-size:12px">Duke ngarkuar...</div>';
  fetch('/api/shifts')
    .then(function (r) { return r.json(); })
    .then(function (list) {
      _shiftList = list || [];
      if (!_shiftList.length) {
        el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë turn i regjistruar ende.</div>';
        return;
      }
      var f2 = typeof f === 'function' ? f : function (v) { return v; };
      el.innerHTML = _shiftList.map(function (s) {
        var isOpen    = s.status === 'open';
        var badgeCls  = isOpen ? 'badge-open' : 'badge-closed';
        var badgeLbl  = isOpen ? 'Hapur' : 'Mbyllur';
        var meta = esc(s.openedAt || '') + (s.closedAt ? ' → ' + esc(s.closedAt) : '');
        var stats = s.tablesClosed + ' tavolina · Arkëtuar ' + f2(s.paidRevenue) + ' · Faturuar ' + f2(s.grossRevenue);
        if (s.outstandingAmount > 0) stats += ' · Borxh ' + f2(s.outstandingAmount);
        return '<div class="shift-row">' +
          '<div class="shift-row-info">' +
            '<div class="shift-row-name">' + esc(s.name || 'Turn') +
              ' <span class="badge ' + badgeCls + '" style="font-size:9px;padding:2px 6px">' + badgeLbl + '</span>' +
            '</div>' +
            '<div class="shift-row-meta">' + esc(s.day) + ' · ' + meta + '</div>' +
            (s.status === 'closed' ? '<div class="shift-row-stats">' + stats + '</div>' : '') +
          '</div>' +
          (s.status === 'closed' ? '<button class="toolbtn" onclick="printShiftReport(\'' + s.id + '\')">🖨️</button>' : '') +
        '</div>';
      }).join('');
    })
    .catch(function () {
      el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-danger);font-size:12px">Ngarkimi dështoi.</div>';
    });
}

// ── Print shift report ────────────────────────────────────────────────────────

function printShiftReport(shiftId) {
  fetch('/api/shifts/' + encodeURIComponent(shiftId))
    .then(function (r) { return r.json(); })
    .then(function (shift) {
      if (!shift || !shift.id) { toast('Turni nuk u gjet', 'er'); return; }
      var barName  = typeof getBarName === 'function' ? getBarName() : 'Bar';
      var f2       = typeof f === 'function' ? f : function (v) { return v; };
      var esc2     = typeof esc === 'function' ? esc : function (v) { return String(v || ''); };
      var products = Array.isArray(shift.products) ? shift.products : [];
      var tables   = Array.isArray(shift.tables)   ? shift.tables   : [];
      var totalGross = tables.reduce(function (s, t) { return s + Number(t.total || 0); }, 0);
      var totalPaid  = tables.reduce(function (s, t) { return s + Number(t.paid  || 0); }, 0);
      var totalRem   = Math.max(0, totalGross - totalPaid);

      var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Raport Turni</title>' +
        '<style>@page{size:A4;margin:12mm 15mm}body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:0}' +
        'h1{font-size:18px;margin:0 0 3px;font-weight:900}.header{margin-bottom:12px;border-bottom:2px solid #111;padding-bottom:8px;display:flex;justify-content:space-between;align-items:flex-end}' +
        '.summary{display:flex;gap:0;margin-bottom:14px}.sum-item{flex:1;text-align:center;padding:8px 4px;background:#f5f5f5;border-right:1px solid #ddd}.sum-item:last-child{border-right:none}' +
        '.sum-val{font-size:15px;font-weight:bold;display:block}.sum-lbl{font-size:9px;color:#666;display:block;text-transform:uppercase;letter-spacing:.05em}' +
        '.section-title{font-size:12px;font-weight:bold;margin:14px 0 6px;text-transform:uppercase;letter-spacing:.05em;color:#444;border-bottom:1px solid #ddd;padding-bottom:4px}' +
        'table{width:100%;border-collapse:collapse;margin-bottom:8px;font-size:10px}th{background:#111;color:#fff;padding:5px 6px;text-align:left;font-size:9px;text-transform:uppercase}' +
        'td{padding:4px 6px;border-bottom:1px solid #e8e8e8}tr:nth-child(even) td{background:#fafafa}' +
        '.total-row td{font-weight:bold;background:#eee;border-top:2px solid #999}</style></head><body>';

      html += '<div class="header"><div><h1>' + esc2(barName) + '</h1><div>Raport Turni — ' + esc2(shift.name || 'Turn') + '</div></div>';
      html += '<div style="text-align:right;font-size:11px;color:#444"><strong>' + esc2(shift.day) + '</strong><br>' + esc2(shift.openedAt || '') + (shift.closedAt ? ' → ' + esc2(shift.closedAt) : '') + '</div></div>';

      html += '<div class="summary">';
      html += '<div class="sum-item"><span class="sum-val">' + (shift.tablesClosed || 0) + '</span><span class="sum-lbl">Tavolina</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + (shift.itemsSold || 0) + '</span><span class="sum-lbl">Artikuj</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f2(totalGross) + '</span><span class="sum-lbl">Totali Faturuar</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f2(totalPaid) + '</span><span class="sum-lbl">Të Arkëtuara</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f2(totalRem) + '</span><span class="sum-lbl">Në Borxh</span></div>';
      html += '</div>';

      if (products.length) {
        html += '<div class="section-title">Produktet e shitura</div>';
        html += '<table><thead><tr><th>Produkti</th><th>Sasia</th><th>Çmimi</th><th>Vlera</th></tr></thead><tbody>';
        products.forEach(function (p) {
          html += '<tr><td>' + esc2(p.productName || p.name || '-') + '</td><td>' + (p.qty || 0) + 'x</td><td>' + f2(p.unitPrice || 0) + '</td><td>' + f2(p.revenue || 0) + '</td></tr>';
        });
        html += '</tbody></table>';
      }

      if (tables.length) {
        html += '<div class="section-title">Tavolinat</div>';
        html += '<table><thead><tr><th>Tavolina</th><th>Hapur</th><th>Mbyllur</th><th>Stafi</th><th>Totali</th><th>Paguar</th><th>Mbetja</th></tr></thead><tbody>';
        tables.forEach(function (t) {
          var rem = Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
          html += '<tr><td><strong>' + esc2(t.table || '-') + '</strong></td>';
          html += '<td>' + esc2(t.openedAt || '-') + '</td><td>' + esc2(t.closedAt || '-') + '</td>';
          html += '<td>' + esc2(t.owner || '-') + '</td>';
          html += '<td>' + f2(t.total || 0) + '</td><td>' + f2(t.paid || 0) + '</td><td>' + f2(rem) + '</td></tr>';
        });
        html += '<tr class="total-row"><td colspan="4">TOTALI</td><td>' + f2(totalGross) + '</td><td>' + f2(totalPaid) + '</td><td>' + f2(totalRem) + '</td></tr>';
        html += '</tbody></table>';
      }
      html += '</body></html>';
      if (typeof _printA4Html === 'function') _printA4Html(html);
    })
    .catch(function () { toast('Raporti nuk u gjet', 'er'); });
}

// ── Schema synchronization ────────────────────────────────────────────────────

function doSyncSchema() {
  if (!can('END_OF_DAY') && !isAdmin()) { toast('Vetëm admini!', 'er'); return; }
  var btn = document.getElementById('btn-sync-schema');
  if (btn) { btn.disabled = true; btn.textContent = 'Duke sinkronizuar...'; }
  fetch('/api/sync-schema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      if (btn) { btn.disabled = false; btn.textContent = '↻ Sinkronizo Skemën'; }
      if (res.ok) {
        toast('Skema u sinkronizua me sukses!', 'ok');
        if (typeof logAction === 'function') logAction('SCHEMA_SYNC', {});
      } else {
        toast('Gabim: ' + (res.error || 'Dështoi'), 'er');
      }
    })
    .catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = '↻ Sinkronizo Skemën'; }
      toast('Gabim lidhje me serverin', 'er');
    });
}

// ── Live bills for analytics ──────────────────────────────────────────────────

function loadLiveBills(callback) {
  fetch('/api/live-bills')
    .then(function (r) { return r.json(); })
    .then(function (bills) {
      if (typeof callback === 'function') callback(null, bills || []);
    })
    .catch(function (err) {
      if (typeof callback === 'function') callback(err, []);
    });
}

function rLiveBillsPanel() {
  var el = document.getElementById('live-bills-panel');
  if (!el) return;
  el.innerHTML = '<div style="padding:12px;color:var(--color-text-dim);font-size:12px">Duke ngarkuar faturat aktive...</div>';

  loadLiveBills(function (err, bills) {
    if (err || !bills.length) {
      el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë tavolinë e hapur tani.</div>';
      return;
    }
    var f2  = typeof f   === 'function' ? f   : function (v) { return v; };
    var esc2 = typeof esc === 'function' ? esc : function (v) { return String(v || ''); };
    var totalGross = bills.reduce(function (s, b) { return s + b.total; }, 0);
    var totalPaid  = bills.reduce(function (s, b) { return s + b.paid;  }, 0);
    var totalRem   = bills.reduce(function (s, b) { return s + b.remaining; }, 0);

    var html = '<div class="live-bills-summary">';
    html += '<div class="live-bill-kpi"><div class="live-kpi-val">' + bills.length + '</div><div class="live-kpi-lbl">Hapur</div></div>';
    html += '<div class="live-bill-kpi"><div class="live-kpi-val">' + f2(totalGross) + '</div><div class="live-kpi-lbl">Total Aktual</div></div>';
    html += '<div class="live-bill-kpi"><div class="live-kpi-val">' + f2(totalPaid) + '</div><div class="live-kpi-lbl">Paguar Aq</div></div>';
    if (totalRem > 0) {
      html += '<div class="live-bill-kpi live-bill-kpi-warn"><div class="live-kpi-val">' + f2(totalRem) + '</div><div class="live-kpi-lbl">Mbetja</div></div>';
    }
    html += '</div>';

    html += '<div class="live-bills-list">';
    bills.forEach(function (b) {
      var pct = b.total > 0 ? Math.round((b.paid / b.total) * 100) : 0;
      html += '<div class="live-bill-row">';
      html += '<div class="live-bill-main">';
      html += '<div class="live-bill-name">' + esc2(b.name) + '</div>';
      html += '<div class="live-bill-meta">' + esc2(b.owner) + ' · ' + esc2(b.at) + ' · ' + b.items.length + ' artikuj</div>';
      html += '</div>';
      html += '<div class="live-bill-amounts">';
      html += '<div class="live-bill-total">' + f2(b.total) + '</div>';
      if (b.paid > 0 && b.remaining > 0) {
        html += '<div class="live-bill-paid">Paguar ' + f2(b.paid) + '</div>';
        html += '<div class="live-bill-rem">Mbetja ' + f2(b.remaining) + '</div>';
      } else if (b.paid >= b.total && b.total > 0) {
        html += '<div class="live-bill-done">✓ Paguar</div>';
      }
      html += '</div>';
      if (b.total > 0) {
        html += '<div class="live-bill-bar"><div class="live-bill-bar-fill" style="width:' + Math.min(100, pct) + '%"></div></div>';
      }
      html += '</div>';
    });
    html += '</div>';
    el.innerHTML = html;
  });
}

// Auto-refresh live bills every 15s when analytics tab is open
var _liveBillsInterval = null;

function startLiveBillsRefresh() {
  stopLiveBillsRefresh();
  rLiveBillsPanel();
  _liveBillsInterval = setInterval(rLiveBillsPanel, 15000);
}

function stopLiveBillsRefresh() {
  if (_liveBillsInterval) { clearInterval(_liveBillsInterval); _liveBillsInterval = null; }
}
