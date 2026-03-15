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


