// ─── Archive Page (Full View) ────────────────────────────────────────

var _archiveSelectedDay = '';
var _archiveSelectedEodId = null;
var _archiveViewMode = 'products';
var _archivePreset = null;

var _ALB_MONTHS = ['Jan','Feb','Mar','Pri','Maj','Qer','Kor','Gus','Sht','Tet','Nën','Dhj'];

function _fmtArchDay(d) {
  var p = d.split('-');
  if (p.length !== 3) return d;
  var m = parseInt(p[1], 10) - 1;
  return parseInt(p[2], 10) + ' ' + (_ALB_MONTHS[m] || p[1]);
}

function setArchivePreset(days) {
  _archivePreset = days;
  document.querySelectorAll('.arch-preset').forEach(function (b) {
    b.classList.toggle('active', parseInt(b.dataset.days, 10) === days);
  });
  var now = new Date();
  var fromDate = new Date(now.getTime() - (days - 1) * 86400000);
  var fromEl = document.getElementById('arch-date-from');
  var toEl   = document.getElementById('arch-date-to');
  if (fromEl) fromEl.value = isoDay(fromDate);
  if (toEl)   toEl.value   = isoDay(now);
  rArchivePage();
}

function _archPresetClear() {
  _archivePreset = null;
  document.querySelectorAll('.arch-preset').forEach(function (b) {
    b.classList.remove('active');
  });
}

function _buildArchiveDayProductSummary(list) {
  var grouped = {};
  (list || []).forEach(function (table) {
    (table.items || []).forEach(function (item) {
      var key = String(item.pid != null ? item.pid : item.name || '');
      if (!grouped[key]) {
        grouped[key] = {
          name: item.name || 'Artikull',
          qty: 0,
          revenue: 0
        };
      }
      grouped[key].qty += Number(item.qty || 0);
      grouped[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
    });
  });
  return Object.keys(grouped).map(function (key) { return grouped[key]; }).sort(function (a, b) {
    if (b.qty !== a.qty) return b.qty - a.qty;
    if (b.revenue !== a.revenue) return b.revenue - a.revenue;
    return String(a.name || '').localeCompare(String(b.name || ''), 'sq', { sensitivity: 'base' });
  });
}

function setArchiveViewMode(mode) {
  _archiveViewMode = mode === 'products' ? 'products' : 'bills';
  var tabs = document.querySelectorAll('#arch-view-tabs .arch-view-tab');
  tabs.forEach(function (tab) {
    tab.classList.toggle('active', tab.getAttribute('data-view') === _archiveViewMode);
  });
  rArchivePage();
}

function _renderArchiveProductView(day, list) {
  var summary = _buildArchiveDayProductSummary(list);
  if (!summary.length) {
    return '<div class="arch-empty">Asnjë produkt i shitur për këtë ditë.</div>';
  }
  var totalQty = summary.reduce(function (sum, row) { return sum + Number(row.qty || 0); }, 0);
  var totalRevenue = summary.reduce(function (sum, row) { return sum + Number(row.revenue || 0); }, 0);
  return '<div class="arch-card arch-products-card">' +
    '<div class="arch-top"><div>' +
      '<div class="arch-name">Raporti Ditor i Produkteve</div>' +
      '<div class="arch-meta">Data ' + esc(day) + ' · ' + summary.length + ' produkte unike</div>' +
    '</div><div class="arch-total">' + f(totalRevenue) + '</div></div>' +
    '<div class="arch-product-summary-head">' +
      '<span>Totali i artikujve të shitur: <strong>' + totalQty + '</strong></span>' +
      '<span>Vlera totale: <strong>' + f(totalRevenue) + '</strong></span>' +
    '</div>' +
    '<div class="arch-product-table">' +
      '<div class="arch-product-table-head"><span>Produkti</span><span>Sasia e shitur</span><span>Vlera</span></div>' +
      summary.map(function (row) {
        return '<div class="arch-product-row">' +
          '<span class="arch-product-name">' + esc(row.name) + '</span>' +
          '<span class="arch-product-qty">' + row.qty + 'x</span>' +
          '<span class="arch-product-revenue">' + f(row.revenue) + '</span>' +
        '</div>';
      }).join('') +
    '</div></div>';
}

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
        var grossRevenue = 0, paidRevenue = 0, outstandingAmount = 0, totalTables = 0, totalItems = 0;
        filteredDays.forEach(function (d) {
          var list = archive[d] || [];
          totalTables += list.length;
          list.forEach(function (t) {
            grossRevenue += Number(t.total || 0);
            paidRevenue += Number(t.paid || 0);
            if (t.remaining != null && t.remaining !== '') {
              outstandingAmount += Number(t.remaining || 0);
            } else {
              outstandingAmount += Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
            }
            (t.items || []).forEach(function (i) { totalItems += i.qty || 0; });
          });
        });
        return {
          grossRevenue: grossRevenue,
          paidRevenue: paidRevenue,
          outstandingAmount: outstandingAmount,
          totalTables: totalTables,
          totalItems: totalItems,
          daysCount: filteredDays.length
        };
      })();

  // Render stats bar
  var statsEl = document.getElementById('arch-stats');
  statsEl.innerHTML =
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.daysCount + '</div><div class="arch-stat-lbl">Ditë</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.totalTables + '</div><div class="arch-stat-lbl">Tavolina</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + f(stats.grossRevenue) + '</div><div class="arch-stat-lbl">Totali i Faturuar</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + f(stats.paidRevenue) + '</div><div class="arch-stat-lbl">Të Arkëtuara</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + f(stats.outstandingAmount) + '</div><div class="arch-stat-lbl">Në Borxh</div></div>' +
    '<div class="arch-stat-card"><div class="arch-stat-val">' + stats.totalItems + '</div><div class="arch-stat-lbl">Artikuj</div></div>';

  var tabsEl = document.getElementById('arch-day-tabs');
  var viewTabsEl = document.getElementById('arch-view-tabs');

  if (viewTabsEl) {
    viewTabsEl.innerHTML = '';
  }

  // Always show EOD/shift mode only
  tabsEl.innerHTML = '';
  _renderShiftMode(from, to, tabsEl);
  return;

  tabsEl.innerHTML = filteredDays.map(function (d, idx) {
    return '<button class="arch-day' + (idx === 0 ? ' active' : '') + '" onclick="rArchiveDay(\'' + d + '\', this)" title="' + d + '">' + _fmtArchDay(d) + '</button>';
  }).join('');

  rArchiveDay(filteredDays[0]);
}

function rArchiveDay(day, btn) {
  _archiveSelectedDay = day;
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

  el.innerHTML = '<div class="arch-day-actions" style="display:flex;justify-content:flex-end;margin-bottom:10px">' +
    '<button class="toolbtn" onclick="printArchiveDay(\'' + day + '\')">🖨️ Printo Ditën</button>' +
    '</div>' +
    list.map(function (t) {
    var rows = paymentRows(t.items || [], t.paid || 0);
    var sums = paymentSummary(t.items || [], t.paid || 0);
    var items = rows.map(function (i) {
      var parts = [];
      if (i.paidAmount > 0 && i.unpaidAmount > 0) {
        parts.push('<span class="payment-breakdown-paid">Paguar ' + f(i.paidAmount) + '</span>');
      }
      if (i.unpaidAmount > 0) {
        parts.push('<span class="payment-breakdown-unpaid">Pa paguar ' + f(i.unpaidAmount) + '</span>');
      }
      var breakdown = parts.length
        ? '<div class="payment-breakdown">' + parts.join('') + '</div>'
        : '';
      var stateClass = i.paymentState !== 'paid'
        ? ' payline-state-' + i.paymentState
        : '';
      return '<li class="payline' + stateClass + '">' +
        '<div class="payline-main">' + i.qty + ' x ' + esc(i.name) + ' — ' + f(i.lineTotal) + '</div>' +
        breakdown + '</li>';
    }).join('');
    var remaining = sums.total > 0
      ? sums.unpaid
      : ((t.remaining != null && t.remaining !== '')
        ? Number(t.remaining || 0)
        : Math.max(0, Number(t.total || 0) - Number(t.paid || 0)));
    var paidValue = sums.total > 0 ? sums.paid : Number(t.paid || 0);
    var statusMeta = archiveStatusMeta(t.status);
    return '<div class="arch-card"><div class="arch-top"><div>' +
      '<div class="arch-name">' + esc(t.table) + ' <span class="badge ' + statusMeta.className + '" style="font-size:9px;padding:2px 6px">' + statusMeta.label + '</span></div>' +
      '<div class="arch-meta">Hapur ' + esc(t.openedAt || '-') + ' · Mbyllur ' + esc(t.closedAt || '-') +
      (t.owner ? ' · ' + esc(t.owner) : '') + '</div>' +
      '<div class="arch-meta">Paguar ' + f(paidValue) + ' · Mbetja ' + f(remaining) + '</div>' +
      '</div><div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">' +
      '<div class="arch-total">' + f(t.total) + '</div>' +
      '<button class="toolbtn" onclick="printArchiveBill(\'' + day + '\', ' + Number(t.timestamp || 0) + ')">🖨️ Printo</button>' +
      '</div></div>' +
      '<div class="arch-accounting">' +
        '<div class="arch-account-row"><span>Fatura</span><strong>#' + esc(String(t.billNo || '-')) + '</strong></div>' +
        '<div class="arch-account-row"><span>Paguar</span><strong>' + f(paidValue) + '</strong></div>' +
        '<div class="arch-account-row"><span>Mbetja</span><strong>' + f(remaining) + '</strong></div>' +
        '<div class="arch-account-row"><span>Pagesa</span><strong>' + esc(String(t.payMethod || 'cash').toUpperCase()) + '</strong></div>' +
        '<div class="arch-account-row"><span>Stafi</span><strong>' + esc(t.owner || '-') + '</strong></div>' +
      '</div>' +
      '<ul class="arch-items">' + items + '</ul></div>';
  }).join('');
}

function _renderShiftMode(from, to, tabsEl) {
  var el = document.getElementById('arch-content');
  var eodReports = typeof getEodReports === 'function' ? getEodReports() : (_eodReports || []);

  function doRender(reports) {
    var filtered = reports.filter(function (r) {
      if (!r || !r.day) return false;
      if (from && r.day < from) return false;
      if (to && r.day > to) return false;
      return true;
    });

    if (!filtered.length) {
      tabsEl.innerHTML = '';
      el.innerHTML = '<div class="arch-empty">Asnjë mbyllje ditore për këtë periudhë. Bëj "Mbyllje Ditore" për të gjeneruar raportin e parë.</div>';
      return;
    }

    tabsEl.innerHTML = filtered.map(function (r, idx) {
      var timeStr = r.createdAt ? String(r.createdAt).replace(/^(\d{1,2}[\/\.].*?)[\s,]+(\d{2}:\d{2}).*$/, '$2') : '';
      var label = _fmtArchDay(r.day) + (timeStr ? ' <small>' + esc(timeStr) + '</small>' : '');
      return '<button class="arch-day' + (idx === 0 ? ' active' : '') + '" onclick="rArchiveEodShift(' + r.id + ', this)" title="' + esc(r.day) + '">' + label + '</button>';
    }).join('');

    _archiveSelectedEodId = filtered[0].id;
    el.innerHTML = _renderEodShiftContent(filtered[0]);
  }

  if (eodReports && eodReports.length) {
    doRender(eodReports);
    return;
  }

  el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Duke ngarkuar...</div>';
  fetch('/eod-reports')
    .then(function (r) { return r.json(); })
    .then(function (reports) {
      if (typeof setEodReports === 'function') setEodReports(reports || []);
      doRender(reports || []);
    })
    .catch(function () {
      el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-danger);font-size:12px">Gabim gjatë ngarkimit të raporteve.</div>';
    });
}

function rArchiveEodShift(reportId, btn) {
  _archiveSelectedEodId = reportId;
  if (btn) {
    document.querySelectorAll('#arch-day-tabs .arch-day').forEach(function (b) { b.classList.remove('active'); });
    btn.classList.add('active');
  }
  var eodReports = typeof getEodReports === 'function' ? getEodReports() : (_eodReports || []);
  var report = eodReports.find(function (r) { return String(r.id) === String(reportId); });
  var el = document.getElementById('arch-content');
  if (!report) {
    fetch('/eod-reports/' + encodeURIComponent(reportId))
      .then(function (r) { return r.json(); })
      .then(function (r) { el.innerHTML = _renderEodShiftContent(r); })
      .catch(function () { el.innerHTML = '<div class="arch-empty">Raporti nuk u gjet.</div>'; });
    return;
  }
  el.innerHTML = _renderEodShiftContent(report);
}

function _renderEodShiftContent(report) {
  var collectedRevenue = typeof eodCollectedRevenue === 'function' ? eodCollectedRevenue(report) : Number(report.paidRevenue || report.revenue || 0);
  var grossRevenue = typeof eodGrossRevenue === 'function' ? eodGrossRevenue(report) : Number(report.grossRevenue || collectedRevenue);
  var outstanding = typeof eodOutstandingAmount === 'function' ? eodOutstandingAmount(report) : Math.max(0, grossRevenue - collectedRevenue);
  var products = Array.isArray(report.products) && report.products.length
    ? report.products
    : (typeof buildEodProductSummary === 'function' ? buildEodProductSummary(report.tables || []) : []);

  var html = '<div class="arch-card arch-products-card">';
  html += '<div class="arch-top"><div>';
  html += '<div class="arch-name">Shifti: ' + esc(report.day) + '</div>';
  html += '<div class="arch-meta">' + esc(report.createdAt || '') + ' · ' + (report.tablesClosed || 0) + ' tavolina · ' + (report.itemsSold || 0) + ' artikuj</div>';
  html += '</div>';
  html += '<div style="display:flex;gap:8px;align-items:center">';
  html += '<button class="toolbtn" onclick="printEodReport(' + report.id + ')">🖨️ Printo</button>';
  html += '<button class="toolbtn" onclick="exportEodReport(' + report.id + ')">📥 XLSX</button>';
  html += '<div class="arch-total">' + f(collectedRevenue) + '</div>';
  html += '</div></div>';

  html += '<div class="arch-product-summary-head" style="display:flex;gap:20px;flex-wrap:wrap;padding:10px 0">';
  html += '<span>Arkëtuar: <strong>' + f(collectedRevenue) + '</strong></span>';
  html += '<span>Faturuar: <strong>' + f(grossRevenue) + '</strong></span>';
  if (outstanding > 0) html += '<span>Borxh: <strong style="color:var(--color-danger)">' + f(outstanding) + '</strong></span>';
  if (report.unpaidCount) html += '<span>Pa paguar: <strong>' + report.unpaidCount + '</strong></span>';
  html += '</div>';

  if (products.length) {
    html += '<div class="arch-product-table">';
    html += '<div class="arch-product-table-head"><span>Produkti</span><span>Sasia</span><span>Vlera</span></div>';
    html += products.map(function (row) {
      return '<div class="arch-product-row">' +
        '<span class="arch-product-name">' + esc(row.productName || row.name || '-') + '</span>' +
        '<span class="arch-product-qty">' + (row.qty || 0) + 'x</span>' +
        '<span class="arch-product-revenue">' + f(row.revenue || 0) + '</span>' +
        '</div>';
    }).join('');
    html += '</div>';
  } else {
    html += '<div class="arch-empty" style="padding:12px 0">Asnjë produkt i gjetur.</div>';
  }

  html += '</div>';
  return html;
}

function printArchiveDay(day) {
  var archive = getArchive();
  var list = (archive && archive[day]) || [];
  if (!list.length) { toast('Asnjë faturë për këtë ditë', 'er'); return; }
  var barName = typeof getBarName === 'function' ? getBarName() : 'Bar';
  var totalGross = list.reduce(function (s, t) { return s + Number(t.total || 0); }, 0);
  var totalPaid = list.reduce(function (s, t) { return s + Number(t.paid || 0); }, 0);
  var totalRemaining = list.reduce(function (s, t) {
    return s + (t.remaining != null ? Number(t.remaining || 0) : Math.max(0, Number(t.total || 0) - Number(t.paid || 0)));
  }, 0);

  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Raporti Ditor ' + day + '</title>' +
    '<style>' +
    '@page{size:A4;margin:12mm 15mm}' +
    'body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:0}' +
    'h1{font-size:18px;margin:0 0 3px;font-weight:900}' +
    '.header{margin-bottom:12px;border-bottom:2px solid #111;padding-bottom:8px;display:flex;justify-content:space-between;align-items:flex-end}' +
    '.header-left{}' +
    '.header-right{font-size:11px;text-align:right;color:#444}' +
    '.summary{display:flex;gap:0;margin-bottom:14px}' +
    '.sum-item{flex:1;text-align:center;padding:8px 4px;background:#f5f5f5;border-right:1px solid #ddd}' +
    '.sum-item:last-child{border-right:none}' +
    '.sum-val{font-size:15px;font-weight:bold;display:block}' +
    '.sum-lbl{font-size:9px;color:#666;display:block;text-transform:uppercase;letter-spacing:.05em}' +
    'table{width:100%;border-collapse:collapse;margin-bottom:0;font-size:10px}' +
    'th{background:#111;color:#fff;padding:5px 6px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.05em}' +
    'td{padding:4px 6px;border-bottom:1px solid #e8e8e8;vertical-align:top}' +
    'tr:nth-child(even) td{background:#fafafa}' +
    '.item-row td{background:#f7f7f7;color:#555;font-size:10px;padding:3px 6px 3px 20px;border-bottom:1px solid #eee}' +
    '.badge{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9px;font-weight:bold}' +
    '.badge-paid{background:#d4edda;color:#155724}' +
    '.badge-unpaid{background:#f8d7da;color:#721c24}' +
    '.badge-partial{background:#fff3cd;color:#856404}' +
    '.total-row td{font-weight:bold;background:#eee;border-top:2px solid #999}' +
    '</style></head><body>';

  html += '<div class="header"><div class="header-left"><h1>' + esc(barName) + '</h1><div>Raporti Ditor</div></div>';
  html += '<div class="header-right"><strong>Data: ' + esc(day) + '</strong><br>' + list.length + ' tavolina</div></div>';

  html += '<div class="summary">';
  html += '<div class="sum-item"><span class="sum-val">' + list.length + '</span><span class="sum-lbl">Tavolina</span></div>';
  html += '<div class="sum-item"><span class="sum-val">' + f(totalGross) + '</span><span class="sum-lbl">Totali Faturuar</span></div>';
  html += '<div class="sum-item"><span class="sum-val">' + f(totalPaid) + '</span><span class="sum-lbl">Të Arkëtuara</span></div>';
  html += '<div class="sum-item"><span class="sum-val">' + f(totalRemaining) + '</span><span class="sum-lbl">Në Borxh</span></div>';
  html += '</div>';

  html += '<table><thead><tr>';
  html += '<th>Tavolina</th><th>Hapur</th><th>Mbyllur</th><th>Kamarieri</th><th>Totali</th><th>Paguar</th><th>Mbetja</th><th>Statusi</th><th>Pagesa</th>';
  html += '</tr></thead><tbody>';

  list.forEach(function (t) {
    var rem = t.remaining != null ? Number(t.remaining || 0) : Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
    var statusMeta = typeof archiveStatusMeta === 'function' ? archiveStatusMeta(t.status) : { label: t.status || '-', className: '' };
    var badgeClass = t.status === 'paid' ? 'badge-paid' : t.status === 'unpaid' ? 'badge-unpaid' : 'badge-partial';
    html += '<tr>';
    html += '<td><strong>' + esc(t.table || '-') + '</strong></td>';
    html += '<td>' + esc(t.openedAt || '-') + '</td>';
    html += '<td>' + esc(t.closedAt || '-') + '</td>';
    html += '<td>' + esc(t.owner || '-') + '</td>';
    html += '<td>' + f(t.total || 0) + '</td>';
    html += '<td>' + f(t.paid || 0) + '</td>';
    html += '<td>' + f(rem) + '</td>';
    html += '<td><span class="badge ' + badgeClass + '">' + esc(statusMeta.label) + '</span></td>';
    html += '<td>' + esc(String(t.payMethod || 'cash').toUpperCase()) + '</td>';
    html += '</tr>';
    (t.items || []).forEach(function (i) {
      html += '<tr class="item-row"><td colspan="4">↳ ' + esc((i.qty || 0) + 'x ' + (i.name || '')) + '</td>';
      html += '<td colspan="5">' + f((i.qty || 0) * (i.price || 0)) + '</td></tr>';
    });
  });

  html += '<tr class="total-row"><td colspan="4">TOTALI</td>';
  html += '<td>' + f(totalGross) + '</td><td>' + f(totalPaid) + '</td><td>' + f(totalRemaining) + '</td><td colspan="2"></td></tr>';
  html += '</tbody></table></body></html>';

  _printA4Html(html);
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

  var summaryRows = _archiveService ? _archiveService.buildSummaryRows(archive, filteredDays) : filteredDays.map(function (day) {
    var tables = archive[day] || [];
    var grossRevenue = 0, paidRevenue = 0, outstandingAmount = 0, items = 0;
    tables.forEach(function (t) {
      grossRevenue += Number(t.total || 0);
      paidRevenue += Number(t.paid || 0);
      if (t.remaining != null && t.remaining !== '') {
        outstandingAmount += Number(t.remaining || 0);
      } else {
        outstandingAmount += Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
      }
      (t.items || []).forEach(function (i) { items += i.qty || 0; });
    });
    return {
      Data: day,
      TavolinaTeMbyllura: tables.length,
      TotaliFaturuar: grossRevenue,
      TeArketuara: paidRevenue,
      NeBorxh: outstandingAmount,
      ArtikujTeShitur: items
    };
  });
  var detailRows = [];
  if (!_archiveService) sessions.sort(function (a, b) { return (b.t.timestamp || 0) - (a.t.timestamp || 0); });
  sessions.forEach(function (s) {
    var t = s.t;
    detailRows.push({
      Data: s.day,
      Fatura: t.billNo || '-',
      Tavolina: t.table || '-',
      Statusi: archiveStatusMeta(t.status).label,
      Metoda: t.payMethod || '-',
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
        Fatura: t.billNo || '-',
        Tavolina: t.table || '-',
        Statusi: '',
        Metoda: '',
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
  var fileRange = (from || 'fillimi') + '_deri_' + (to || 'sot');
  logAction('ARCHIVE_EXPORT', { from: from || '', to: to || '', sessions: sessions.length, days: filteredDays.length });
  exportWorkbookCompat('Arkiva_Raport_' + fileRange + '.xlsx', [
    { name: 'Përmbledhje', rows: summaryRows },
    { name: 'Detaje', rows: detailRows }
  ]);
  toast(typeof XLSX !== 'undefined' ? 'Raporti i arkivës u eksportua' : 'Raporti i arkivës u eksportua si CSV', 'ok');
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
    document.getElementById('set-cur-pass').value = '';
    document.getElementById('set-new-pass').value = '';
    document.getElementById('set-conf-pass').value = '';
    logAction('PASSWORD_CHANGE', { scope: 'admin_self' });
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
  var top = _reportingService ? _reportingService.buildTopProducts(archive, filteredDays) : [];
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

function _analyticsOwnerLabel(username) {
  var user = String(username || '').trim();
  if (!user) return 'Pa caktuar';
  var waiter = (_waiters || []).find(function (w) { return w.username === user; });
  if (waiter && waiter.name) return waiter.name;
  if (user === Roles.ADMIN) return RoleLabels[Roles.ADMIN] || 'Admin';
  if (RoleLabels[user]) return RoleLabels[user];
  return user;
}

function _analyticsHourLabel(hour) {
  return String(hour).padStart(2, '0') + ':00';
}

function _renderAnalyticsSummary(overview) {
  var el = document.getElementById('analytics-summary');
  if (!el) return;

  var peakHour = overview && overview.peakHour && overview.peakHour.grossRevenue > 0
    ? _analyticsHourLabel(overview.peakHour.hour)
    : '-';
  var bestDay = overview && overview.bestDay && overview.bestDay.grossRevenue > 0
    ? overview.bestDay.day
    : '-';
  var topOwner = overview && overview.topOwner && overview.topOwner.grossRevenue > 0
    ? _analyticsOwnerLabel(overview.topOwner.owner)
    : '-';

  el.innerHTML =
    '<div class="analytics-kpi">' +
      '<div class="analytics-kpi-value">' + (overview && overview.totals ? overview.totals.tables : 0) + '</div>' +
      '<div class="analytics-kpi-label">Tavolina me shitje</div>' +
    '</div>' +
    '<div class="analytics-kpi">' +
      '<div class="analytics-kpi-value">' + f(overview ? overview.averageTicket : 0) + '</div>' +
      '<div class="analytics-kpi-label">Fatura mesatare</div>' +
    '</div>' +
    '<div class="analytics-kpi">' +
      '<div class="analytics-kpi-value">' + esc(peakHour) + '</div>' +
      '<div class="analytics-kpi-label">Ora kulmore</div>' +
    '</div>' +
    '<div class="analytics-kpi">' +
      '<div class="analytics-kpi-value">' + esc(bestDay) + '</div>' +
      '<div class="analytics-kpi-label">Dita më e fortë</div>' +
    '</div>' +
    '<div class="analytics-kpi">' +
      '<div class="analytics-kpi-value">' + esc(topOwner) + '</div>' +
      '<div class="analytics-kpi-label">Më i forti</div>' +
    '</div>';
}

function _renderAnalyticsStaff(staffRows) {
  var el = document.getElementById('analytics-staff-list');
  if (!el) return;
  if (!staffRows.length) {
    el.innerHTML = '<div class="inventory-empty">Asnjë shitje ende për këtë periudhë.</div>';
    return;
  }

  var maxRevenue = staffRows[0].grossRevenue || 1;
  el.innerHTML = staffRows.map(function (row, idx) {
    var width = Math.max(8, Math.round((row.grossRevenue / maxRevenue) * 100));
    return '<div class="analytics-staff-row">' +
      '<div class="analytics-staff-rank">' + (idx + 1) + '</div>' +
      '<div class="analytics-staff-main">' +
        '<div class="analytics-staff-name">' + esc(_analyticsOwnerLabel(row.owner)) + '</div>' +
        '<div class="analytics-staff-meta">' + row.tables + ' tavolina · ' + row.itemsSold + ' artikuj · Arkëtuar ' + f(row.paidRevenue) + '</div>' +
      '</div>' +
      '<div class="analytics-staff-bar-wrap"><div class="analytics-staff-bar" style="width:' + width + '%"></div></div>' +
      '<div class="analytics-staff-revenue">' + f(row.grossRevenue) + '</div>' +
    '</div>';
  }).join('');
}

function _renderAnalyticsHourly(hourlyRows) {
  var el = document.getElementById('analytics-hourly-chart');
  if (!el) return;

  var activeRows = hourlyRows.filter(function (row) { return row.grossRevenue > 0; });
  if (!activeRows.length) {
    el.innerHTML = '<div class="inventory-empty">Asnjë shitje sipas orës ende për këtë periudhë.</div>';
    return;
  }
  var rows = activeRows;
  var maxRevenue = rows.reduce(function (max, row) {
    return Math.max(max, Number(row.grossRevenue || 0));
  }, 0) || 1;

  el.innerHTML =
    '<div class="analytics-hour-chart">' +
      rows.map(function (row) {
        var height = Math.max(10, Math.round((Number(row.grossRevenue || 0) / maxRevenue) * 100));
        return '<div class="analytics-hour-col">' +
          '<div class="analytics-hour-value">' + (row.grossRevenue > 0 ? f(row.grossRevenue) : '-') + '</div>' +
          '<div class="analytics-hour-bar-wrap"><div class="analytics-hour-bar" style="height:' + height + '%"></div></div>' +
          '<div class="analytics-hour-label">' + _analyticsHourLabel(row.hour) + '</div>' +
        '</div>';
      }).join('') +
    '</div>';
}

function _renderAnalyticsTrend(trendRows) {
  var el = document.getElementById('analytics-trend-chart');
  if (!el) return;
  var totalRevenue = trendRows.reduce(function (sum, row) { return sum + Number(row.grossRevenue || 0); }, 0);
  if (!trendRows.length || totalRevenue <= 0) {
    el.innerHTML = '<div class="inventory-empty">Asnjë trend ende për këtë periudhë.</div>';
    return;
  }

  var values = trendRows.map(function (row) { return Number(row.grossRevenue || 0); });
  var maxValue = values.reduce(function (max, value) { return Math.max(max, value); }, 0) || 1;
  var points = trendRows.map(function (row, idx) {
    var x = trendRows.length === 1 ? 50 : (idx / (trendRows.length - 1)) * 100;
    var y = 100 - ((Number(row.grossRevenue || 0) / maxValue) * 82 + 8);
    return { x: x, y: y, row: row };
  });
  var polyline = points.map(function (point) {
    return point.x.toFixed(2) + ',' + point.y.toFixed(2);
  }).join(' ');
  var area = '0,100 ' + polyline + ' 100,100';

  el.innerHTML =
    '<div class="analytics-trend-shell">' +
      '<div class="analytics-trend-graph">' +
        '<svg class="analytics-trend-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
          '<polyline class="analytics-trend-grid" points="0,84 100,84"></polyline>' +
          '<polyline class="analytics-trend-grid" points="0,54 100,54"></polyline>' +
          '<polyline class="analytics-trend-grid" points="0,24 100,24"></polyline>' +
          '<polygon class="analytics-trend-area" points="' + area + '"></polygon>' +
          '<polyline class="analytics-trend-line" points="' + polyline + '"></polyline>' +
          points.map(function (point) {
            return '<circle class="analytics-trend-dot" cx="' + point.x.toFixed(2) + '" cy="' + point.y.toFixed(2) + '" r="1.8"></circle>';
          }).join('') +
        '</svg>' +
      '</div>' +
      '<div class="analytics-trend-list">' +
        trendRows.slice().reverse().map(function (row) {
          return '<div class="analytics-trend-row">' +
            '<div class="analytics-trend-day">' + esc(row.day) + '</div>' +
            '<div class="analytics-trend-meta">' + row.tables + ' tavolina · ' + row.itemsSold + ' artikuj</div>' +
            '<div class="analytics-trend-value">' + f(row.grossRevenue) + '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';
}

function rAnalyticsSection() {
  var summaryEl = document.getElementById('analytics-summary');
  if (!summaryEl) return;

  var period = (document.getElementById('analytics-period') || {}).value || 'all';
  var archive = getArchive();
  var allDays = Object.keys(archive || {});
  var filteredDays = _reportingService ? _reportingService.getDaysByPeriod(allDays, period) : allDays;
  var overview = _reportingService ? _reportingService.buildAnalyticsOverview(archive, filteredDays) : null;
  var staffRows = _reportingService ? _reportingService.buildSalesByOwner(archive, filteredDays) : [];
  var hourlyRows = _reportingService ? _reportingService.buildHourlySales(archive, filteredDays) : [];
  var trendRows = _reportingService ? _reportingService.buildDailyTrend(archive, filteredDays) : [];

  _renderAnalyticsSummary(overview || { totals: { tables: 0 }, averageTicket: 0, peakHour: null, bestDay: null, topOwner: null });
  _renderAnalyticsStaff(staffRows);
  _renderAnalyticsHourly(hourlyRows);
  _renderAnalyticsTrend(trendRows);
}

// ─── Financial / Accounting Summary ──────────────────────────────────────

function rFinanceSummary() {
  var el = document.getElementById('finance-summary');
  if (!el) return;

  var period  = (document.getElementById('finance-period') || {}).value || 'month';
  var archive = getArchive();
  var allDays = Object.keys(archive || {});
  var filteredDays = _reportingService ? _reportingService.getDaysByPeriod(allDays, period) : allDays;

  var grossRevenue = 0, paidRevenue = 0, outstanding = 0;
  var totalTables = 0, totalItems = 0, paidCount = 0, unpaidCount = 0;
  var cashRevenue = 0, posRevenue = 0;

  filteredDays.forEach(function (d) {
    var list = archive[d] || [];
    totalTables += list.length;
    list.forEach(function (t) {
      var gross = Number(t.total || 0);
      var paidAmt = Number(t.paid || 0);
      var rem = t.remaining != null ? Number(t.remaining || 0) : Math.max(0, gross - paidAmt);
      grossRevenue += gross;
      paidRevenue  += paidAmt;
      outstanding  += rem;
      (t.items || []).forEach(function (i) { totalItems += i.qty || 0; });
      if (t.status === 'paid') paidCount++;
      else if (t.status === 'unpaid' || t.status === 'partial') unpaidCount++;
      if (t.payMethod === 'pos')  posRevenue  += paidAmt;
      else                         cashRevenue += paidAmt;
    });
  });

  var avgTicket = totalTables > 0 ? grossRevenue / totalTables : 0;
  var paidPct   = totalTables > 0 ? Math.round((paidCount / totalTables) * 100) : 0;
  var cashPct   = paidRevenue > 0 ? Math.round((cashRevenue / paidRevenue) * 100) : 0;
  var posPct    = paidRevenue > 0 ? Math.round((posRevenue  / paidRevenue) * 100) : 0;

  var f2  = typeof f   === 'function' ? f   : function (v) { return v; };
  var esc2 = typeof esc === 'function' ? esc : function (v) { return String(v || ''); };

  el.innerHTML =
    '<div class="finance-kpi"><div class="finance-kpi-val">' + f2(grossRevenue) + '</div><div class="finance-kpi-lbl">Totali Faturuar</div></div>' +
    '<div class="finance-kpi"><div class="finance-kpi-val">' + f2(paidRevenue)  + '</div><div class="finance-kpi-lbl">Të Arkëtuara</div></div>' +
    '<div class="finance-kpi ' + (outstanding > 0 ? 'finance-kpi-warn' : '') + '"><div class="finance-kpi-val ' + (outstanding > 0 ? 'text-danger' : '') + '">' + f2(outstanding) + '</div><div class="finance-kpi-lbl">Borxh i Hapur</div></div>' +
    '<div class="finance-kpi"><div class="finance-kpi-val">' + f2(avgTicket) + '</div><div class="finance-kpi-lbl">Fatura Mesatare</div></div>' +
    '<div class="finance-kpi"><div class="finance-kpi-val">' + totalTables + '</div><div class="finance-kpi-lbl">Tavolina</div></div>' +
    '<div class="finance-kpi"><div class="finance-kpi-val">' + totalItems + '</div><div class="finance-kpi-lbl">Artikuj Shitur</div></div>' +
    '<div class="finance-breakdown" style="grid-column:1/-1">' +
      '<div class="finance-breakdown-title">Metodat e Pagesës</div>' +
      '<div class="finance-breakdown-row"><span class="finance-breakdown-label">Cash</span><span class="finance-breakdown-value">' + f2(cashRevenue) + ' <small style="color:var(--color-text-dim)">(' + cashPct + '%)</small></span></div>' +
      '<div class="finance-breakdown-row"><span class="finance-breakdown-label">Kartë / POS</span><span class="finance-breakdown-value">' + f2(posRevenue) + ' <small style="color:var(--color-text-dim)">(' + posPct + '%)</small></span></div>' +
      '<div class="finance-breakdown-row"><span class="finance-breakdown-label">Paguar plotësisht</span><span class="finance-breakdown-value text-success">' + paidCount + ' tavolina (' + paidPct + '%)</span></div>' +
      '<div class="finance-breakdown-row"><span class="finance-breakdown-label">Pa paguar / Pjesërisht</span><span class="finance-breakdown-value ' + (unpaidCount > 0 ? 'text-danger' : '') + '">' + unpaidCount + ' tavolina</span></div>' +
    '</div>';
}

// ─── Active Shift UI ──────────────────────────────────────────────────────────

function rActiveShiftStatus() {
  var el = document.getElementById('active-shift-status');
  if (!el) return;
  var shift = typeof getActiveShift === 'function' ? getActiveShift() : null;
  if (!shift || shift.status !== 'open') {
    el.innerHTML = '<div class="shift-no-active">Asnjë turn aktiv. Hap një turn të ri nga topbar ose butoni poshtë.</div>';
    return;
  }
  var esc2 = typeof esc === 'function' ? esc : function (v) { return String(v || ''); };
  el.innerHTML = '<div class="active-shift-card">' +
    '<div class="active-shift-card-name">' +
      '<span class="active-shift-pulse"></span>' +
      esc2(shift.name || 'Turn') +
    '</div>' +
    '<div class="active-shift-meta">Hapur nga ' + esc2(shift.openedBy || '') + ' · ' + esc2(shift.openedAt || '') + '</div>' +
  '</div>';
}
