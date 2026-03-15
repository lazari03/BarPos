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


// ─── Backups ─────────────────────────────────────────────────────────

function rBackups() {
  var el = document.getElementById('backup-list');
  if (!el) return;
  el.innerHTML = '<div style="padding:12px;color:var(--color-text-dim);font-size:11px">Duke ngarkuar...</div>';
  fetch('/backups')
    .then(function (r) { return r.json(); })
    .then(function (list) {
      if (!list.length) {
        el.innerHTML = '<div style="padding:12px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë kopje rezervë ende.</div>';
        return;
      }
      el.innerHTML = list.map(function (b) {
        var d = new Date(b.date);
        var label = d.toLocaleDateString('sq-AL') + ' ' + d.toLocaleTimeString('sq-AL');
        var kb = Math.round(b.size / 1024);
        return '<div class="eod-report-row">' +
          '<div class="eod-report-info">' +
            '<div class="eod-report-day">' + label + '</div>' +
            '<div class="eod-report-meta">' + b.name + ' · ' + kb + ' KB</div>' +
          '</div>' +
          '<button class="toolbtn" onclick="doRestoreBackup(\'' + b.name + '\')">↩ Rikthe</button>' +
        '</div>';
      }).join('');
    })
    .catch(function () {
      el.innerHTML = '<div style="padding:12px;color:var(--color-danger);font-size:12px">Gabim gjatë ngarkimit.</div>';
    });
}

function doRestoreBackup(name) {
  if (!confirm('Rikthe kopjen rezervë?\n\n' + name + '\n\nKjo do zëvendësojë të gjitha të dhënat aktuale!')) return;
  fetch('/backups/' + encodeURIComponent(name) + '/restore', { method: 'POST' })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      if (res.ok) {
        toast('Kopja u rikthye! Duke ringarkuar...', 'ok');
        setTimeout(function () { location.reload(); }, 1000);
      } else {
        toast('Gabim: ' + (res.error || 'Dështoi'), 'er');
      }
    })
    .catch(function () { toast('Gabim gjatë rikthimit', 'er'); });
}


