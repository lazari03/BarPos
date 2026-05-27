// ─── EOD Reports Storage ─────────────────────────────────────────────

function getEodReports() { return _eodReports; }
function setEodReports(v) { _eodReports = Array.isArray(v) ? v : []; }

function csvEscape(value) {
  if (value == null) return '';
  var str = String(value);
  if (/[",\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
  return str;
}

function rowsToCsv(rows) {
  var list = Array.isArray(rows) ? rows : [];
  if (!list.length) return '';
  var headers = [];
  list.forEach(function (row) {
    Object.keys(row || {}).forEach(function (key) {
      if (headers.indexOf(key) === -1) headers.push(key);
    });
  });
  var lines = [headers.map(csvEscape).join(',')];
  list.forEach(function (row) {
    lines.push(headers.map(function (key) {
      return csvEscape(row && row[key] != null ? row[key] : '');
    }).join(','));
  });
  return lines.join('\n');
}

function downloadTextFile(filename, content, mimeType) {
  var blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function exportWorkbookCompat(filename, sheets) {
  if (typeof XLSX !== 'undefined') {
    var wb = XLSX.utils.book_new();
    (sheets || []).forEach(function (sheet) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet.rows || []), sheet.name || 'Sheet1');
    });
    XLSX.writeFile(wb, filename);
    return true;
  }

  var csvParts = [];
  (sheets || []).forEach(function (sheet, idx) {
    if (idx > 0) csvParts.push('');
    csvParts.push('# ' + (sheet.name || ('Sheet ' + (idx + 1))));
    csvParts.push(rowsToCsv(sheet.rows || []));
  });
  downloadTextFile(String(filename || 'export.xlsx').replace(/\.xlsx$/i, '.csv'), csvParts.join('\n'), 'text/csv;charset=utf-8');
  return false;
}

function tableRemainingAmount(table) {
  if (!table) return 0;
  if (table.remaining != null && table.remaining !== '') return Math.max(0, Number(table.remaining || 0));
  return Math.max(0, Number(table.total || 0) - Number(table.paid || 0));
}

function eodCollectedRevenue(report) {
  if (report && report.paidRevenue != null) return Number(report.paidRevenue || 0);
  if (report && report.tables && report.tables.length) {
    return report.tables.reduce(function (sum, table) {
      return sum + Number(table.paid || 0);
    }, 0);
  }
  return Number((report && report.revenue) || 0);
}

function eodGrossRevenue(report) {
  if (report && report.grossRevenue != null) return Number(report.grossRevenue || 0);
  if (report && report.tables && report.tables.length) {
    return report.tables.reduce(function (sum, table) {
      return sum + Number(table.total || 0);
    }, 0);
  }
  return eodCollectedRevenue(report);
}

function eodOutstandingAmount(report) {
  if (report && report.outstandingAmount != null) return Number(report.outstandingAmount || 0);
  if (report && report.tables && report.tables.length) {
    return report.tables.reduce(function (sum, table) {
      return sum + tableRemainingAmount(table);
    }, 0);
  }
  return Math.max(0, eodGrossRevenue(report) - eodCollectedRevenue(report));
}

function buildEodProductSummary(tables) {
  var grouped = {};
  (tables || []).forEach(function (table) {
    (table.items || []).forEach(function (item) {
      var key = String(item.pid != null ? item.pid : item.name || '');
      if (!grouped[key]) {
        grouped[key] = {
          productId: item.pid != null ? item.pid : '',
          productName: item.name || 'Artikull',
          qty: 0,
          revenue: 0,
          unitPrice: Number(item.price || 0)
        };
      }
      grouped[key].qty += Number(item.qty || 0);
      grouped[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
    });
  });
  return Object.keys(grouped).map(function (key) { return grouped[key]; }).sort(function (a, b) {
    if (b.qty !== a.qty) return b.qty - a.qty;
    if (b.revenue !== a.revenue) return b.revenue - a.revenue;
    return String(a.productName || '').localeCompare(String(b.productName || ''), 'sq', { sensitivity: 'base' });
  });
}

function fetchEodReport(reportId) {
  return fetch('/eod-reports/' + encodeURIComponent(reportId))
    .then(function (resp) {
      if (!resp.ok) throw new Error('Raporti nuk u gjet');
      return resp.json();
    });
}

function saveEodReport(day, data) {
  var paidRevenue = data.paidRevenue != null ? Number(data.paidRevenue || 0) : Number(data.revenue || 0);
  var grossRevenue = data.grossRevenue != null ? Number(data.grossRevenue || 0) : paidRevenue;
  var outstandingAmount = data.outstandingAmount != null ? Number(data.outstandingAmount || 0) : Math.max(0, grossRevenue - paidRevenue);
  var payload = {
    id: Date.now(),
    day: day,
    createdAt: dtStamp(),
    tablesClosed: data.tablesClosed,
    revenue: paidRevenue,
    paidRevenue: paidRevenue,
    grossRevenue: grossRevenue,
    outstandingAmount: outstandingAmount,
    itemsSold: data.itemsSold,
    cancels: data.cancels,
    unpaidCount: data.unpaidCount,
    tables: data.tables,
    products: data.products
  };
  return fetch('/eod-reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(function (resp) {
      if (!resp.ok) throw new Error('Ruajtja e raportit dështoi');
      return resp.json();
    })
    .then(function (saved) {
      var reports = getEodReports().filter(function (report) { return String(report.id) !== String(saved.id); });
      reports.unshift(saved);
      setEodReports(reports);
      return saved;
    });
}

function exportEodReport(reportId) {
  fetchEodReport(reportId)
    .then(function (report) {
      var collectedRevenue = eodCollectedRevenue(report);
      var grossRevenue = eodGrossRevenue(report);
      var outstandingAmount = eodOutstandingAmount(report);
      var summary = [{
        Dita: report.day,
        TotaliFaturuar: grossRevenue,
        TeArketuara: collectedRevenue,
        NeBorxh: outstandingAmount,
        TavolinaTeMbyllura: report.tablesClosed,
        ArtikujTeShitur: report.itemsSold,
        Anulime: report.cancels,
        PaPaguar: report.unpaidCount,
        KrijuarNe: report.createdAt
      }];
      var rows = [];
      var products = Array.isArray(report.products) && report.products.length
        ? report.products
        : buildEodProductSummary(report.tables || []);
      (report.tables || []).forEach(function (t) {
        rows.push({
          Tavolina: t.table || t.name,
          Totali: t.total,
          Paguar: t.paid,
          Mbetja: t.remaining,
          Statusi: archiveStatusMeta(t.status).label,
          Metoda: t.payMethod || '-',
          HapurNe: t.openedAt || '-',
          MbyllurNe: t.closedAt || '-',
          Pronari: t.owner || '-'
        });
        (t.items || []).forEach(function (i) {
          rows.push({
            Tavolina: '',
            Totali: '',
            Paguar: '',
            Mbetja: '',
            Statusi: '  ' + i.qty + ' x ' + i.name,
            Metoda: '',
            HapurNe: '',
            MbyllurNe: '',
            Pronari: f((i.qty || 0) * (i.price || 0))
          });
        });
      });
      var productRows = products.map(function (row) {
        return {
          Produkti: row.productName || '-',
          Sasia: row.qty || 0,
          Cmimi: row.unitPrice || 0,
          VleraTotale: row.revenue || 0
        };
      });

      logAction('EXPORT_EOD_REPORT', {
        day: report.day,
        tables: (report.tables || []).length,
        revenue: collectedRevenue,
        paidRevenue: collectedRevenue,
        grossRevenue: grossRevenue,
        outstandingAmount: outstandingAmount
      });
      exportWorkbookCompat('Mbyllje_Ditore_' + report.day + '.xlsx', [
        { name: 'Përmbledhje', rows: summary },
        { name: 'Detajet', rows: rows },
        { name: 'Produktet', rows: productRows }
      ]);
      toast(typeof XLSX !== 'undefined' ? 'Raporti u shkarkua' : 'Raporti u eksportua si CSV', 'ok');
    })
    .catch(function (err) {
      toast(err && err.message ? err.message : 'Raporti nuk u gjet', 'er');
    });
}

function printEodReport(reportId) {
  fetchEodReport(reportId)
    .then(function (report) {
      var barName = typeof getBarName === 'function' ? getBarName() : 'Bar';
      var collectedRevenue = eodCollectedRevenue(report);
      var grossRevenue = eodGrossRevenue(report);
      var outstandingAmount = eodOutstandingAmount(report);
      var products = Array.isArray(report.products) && report.products.length
        ? report.products
        : buildEodProductSummary(report.tables || []);

      var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Mbyllje Ditore ' + report.day + '</title>' +
        '<style>' +
        '@page{size:A4;margin:12mm 15mm}' +
        'body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:0}' +
        'h1{font-size:18px;margin:0 0 3px;font-weight:900}' +
        '.header{margin-bottom:12px;border-bottom:2px solid #111;padding-bottom:8px;display:flex;justify-content:space-between;align-items:flex-end}' +
        '.summary{display:flex;gap:0;margin-bottom:14px}' +
        '.sum-item{flex:1;text-align:center;padding:8px 4px;background:#f5f5f5;border-right:1px solid #ddd}' +
        '.sum-item:last-child{border-right:none}' +
        '.sum-val{font-size:15px;font-weight:bold;display:block}' +
        '.sum-lbl{font-size:9px;color:#666;display:block;text-transform:uppercase;letter-spacing:.05em}' +
        '.section-title{font-size:12px;font-weight:bold;margin:14px 0 6px;text-transform:uppercase;letter-spacing:.05em;color:#444;border-bottom:1px solid #ddd;padding-bottom:4px}' +
        'table{width:100%;border-collapse:collapse;margin-bottom:8px;font-size:10px}' +
        'th{background:#111;color:#fff;padding:5px 6px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.05em}' +
        'td{padding:4px 6px;border-bottom:1px solid #e8e8e8}' +
        'tr:nth-child(even) td{background:#fafafa}' +
        '.badge{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9px;font-weight:bold}' +
        '.badge-paid{background:#d4edda;color:#155724}' +
        '.badge-unpaid{background:#f8d7da;color:#721c24}' +
        '.badge-partial{background:#fff3cd;color:#856404}' +
        '.total-row td{font-weight:bold;background:#eee;border-top:2px solid #999}' +
        '</style></head><body>';

      html += '<div class="header"><div><h1>' + esc(barName) + '</h1><div>Mbyllje Ditore</div></div>';
      html += '<div style="text-align:right;font-size:11px;color:#444"><strong>Shifti: ' + esc(report.day) + '</strong><br>' + esc(report.createdAt || '') + '</div></div>';

      html += '<div class="summary">';
      html += '<div class="sum-item"><span class="sum-val">' + (report.tablesClosed || 0) + '</span><span class="sum-lbl">Tavolina</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + (report.itemsSold || 0) + '</span><span class="sum-lbl">Artikuj</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f(grossRevenue) + '</span><span class="sum-lbl">Totali Faturuar</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f(collectedRevenue) + '</span><span class="sum-lbl">Të Arkëtuara</span></div>';
      html += '<div class="sum-item"><span class="sum-val">' + f(outstandingAmount) + '</span><span class="sum-lbl">Në Borxh</span></div>';
      html += '</div>';

      if (products.length) {
        html += '<div class="section-title">Produktet e shitura</div>';
        html += '<table><thead><tr><th>Produkti</th><th>Sasia</th><th>Çmimi</th><th>Vlera</th></tr></thead><tbody>';
        products.forEach(function (p) {
          html += '<tr><td>' + esc(p.productName || p.name || '-') + '</td><td>' + (p.qty || 0) + 'x</td><td>' + f(p.unitPrice || 0) + '</td><td>' + f(p.revenue || 0) + '</td></tr>';
        });
        html += '</tbody></table>';
      }

      if ((report.tables || []).length) {
        html += '<div class="section-title">Tavolinat</div>';
        html += '<table><thead><tr><th>Tavolina</th><th>Hapur</th><th>Mbyllur</th><th>Kamarieri</th><th>Totali</th><th>Paguar</th><th>Mbetja</th><th>Statusi</th></tr></thead><tbody>';
        var totalGross = 0, totalPaid = 0, totalRem = 0;
        report.tables.forEach(function (t) {
          var rem = tableRemainingAmount(t);
          totalGross += Number(t.total || 0);
          totalPaid += Number(t.paid || 0);
          totalRem += rem;
          var statusMeta = typeof archiveStatusMeta === 'function' ? archiveStatusMeta(t.status) : { label: t.status || '-' };
          var badgeClass = t.status === 'paid' ? 'badge-paid' : t.status === 'unpaid' ? 'badge-unpaid' : 'badge-partial';
          html += '<tr><td><strong>' + esc(t.table || '-') + '</strong></td>';
          html += '<td>' + esc(t.openedAt || '-') + '</td><td>' + esc(t.closedAt || '-') + '</td>';
          html += '<td>' + esc(t.owner || '-') + '</td>';
          html += '<td>' + f(t.total || 0) + '</td><td>' + f(t.paid || 0) + '</td><td>' + f(rem) + '</td>';
          html += '<td><span class="badge ' + badgeClass + '">' + esc(statusMeta.label) + '</span></td></tr>';
        });
        html += '<tr class="total-row"><td colspan="4">TOTALI</td><td>' + f(totalGross) + '</td><td>' + f(totalPaid) + '</td><td>' + f(totalRem) + '</td><td></td></tr>';
        html += '</tbody></table>';
      }

      html += '</body></html>';
      _printA4Html(html);
    })
    .catch(function (err) {
      toast(err && err.message ? err.message : 'Raporti nuk u gjet', 'er');
    });
}

function _renderEodList(el, reports) {
  if (!reports || !reports.length) {
    el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Asnjë raport mbylljeje ende. Bëj "Mbyllje Ditore" për të gjeneruar raportin e parë.</div>';
    return;
  }
  el.innerHTML = reports.map(function (r) {
    var collectedRevenue = eodCollectedRevenue(r);
    var grossRevenue = eodGrossRevenue(r);
    var outstandingAmount = eodOutstandingAmount(r);
    var meta = esc(r.createdAt) + ' · ' + r.tablesClosed + ' tavolina · Arkëtuar ' + f(collectedRevenue) + ' · Faturuar ' + f(grossRevenue);
    if (outstandingAmount > 0) meta += ' · Borxh ' + f(outstandingAmount);
    meta += ' · ' + r.itemsSold + ' artikuj';
    return '<div class="eod-report-row">' +
      '<div class="eod-report-info">' +
        '<div class="eod-report-day">' + esc(r.day) + '</div>' +
        '<div class="eod-report-meta">' + meta + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:6px">' +
        '<button class="toolbtn" onclick="printEodReport(' + r.id + ')">🖨️ Printo</button>' +
        '<button class="toolbtn" onclick="exportEodReport(' + r.id + ')">📥 Shkarko XLSX</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function rEodReports() {
  var el = document.getElementById('eod-reports-list');
  if (!el) return;
  // If we already have reports in memory, render immediately without flicker
  var cached = getEodReports ? getEodReports() : (_eodReports || []);
  if (cached && cached.length) {
    _renderEodList(el, cached);
    return;
  }
  // First load: show loading state and fetch
  el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-text-dim);font-size:12px">Duke ngarkuar raportet...</div>';
  fetch('/eod-reports')
    .then(function (resp) { return resp.json(); })
    .then(function (reports) {
      setEodReports(reports || []);
      _renderEodList(el, reports || []);
    })
    .catch(function () {
      el.innerHTML = '<div style="padding:16px;text-align:center;color:var(--color-danger);font-size:12px">Ngarkimi i raporteve dështoi.</div>';
    });
}


// ─── End of Day (Mbyllje Ditore) ────────────────────────────────────

function doEndOfDay() {
  if (!can('END_OF_DAY')) { toast('Vetëm admini!', 'er'); return; }

  var openTables = openT();
  var day = shiftLabel();
  var eodTables = [];

  openTables.forEach(function (t) {
    var tt = tot(t.id), s = stat(t);
    var closedAt = dtStamp();
    var archiveTimestamp = Date.now() + t.id;
    var paidAmount = paid(t);
    var items = paymentRows(
      S.orders.filter(function (o) { return o.tid === t.id; }),
      paidAmount
    ).map(function (o) {
      return {
        id: o.id,
        pid: o.pid,
        name: o.name,
        price: o.price,
        qty: o.qty,
        note: o.note || '',
        paidAmount: Math.max(0, Number(o.paidAmount || 0))
      };
    });

    // Collect table data for EOD report
    eodTables.push({
      table: t.name,
      total: tt,
      paid: paidAmount,
      remaining: Math.max(0, tt - paidAmount),
      status: s,
      payMethod: t.payMethod || 'cash',
      openedAt: t.at,
      closedAt: closedAt,
      owner: t.owner || DEFAULT_OWNER,
      items: items
    });

    archiveTable(t, {
      day: day,
      timestamp: archiveTimestamp,
      status: s,
      closedAt: closedAt
    });

    if ((s === 'unpaid' && tt > 0) || s === 'partial') {
      var list = getUnpaid();
      list.unshift({
        id: archiveTimestamp,
        tableId: t.id,
        table: t.name,
        description: 'Mbyllje ditore automatike',
        total: tt,
        paid: paidAmount,
        remaining: Math.max(0, tt - paidAmount),
        openedAt: t.at,
        closedAt: closedAt,
        timestamp: archiveTimestamp,
        items: items,
        owner: t.owner || DEFAULT_OWNER,
        status: s,
        archiveDay: shiftDay(),
        archiveTimestamp: archiveTimestamp,
        resolved: false
      });
      setUnpaid(list);
    }

    logAction('TABLE_CLOSE_EOD', {
      day: day, tableId: t.id, tableName: t.name,
      total: tt, paid: paidAmount, remaining: Math.max(0, tt - paidAmount)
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

  var totalGrossRevenue = allEodTables.reduce(function (s, t) { return s + Number(t.total || 0); }, 0);
  var totalPaidRevenue = allEodTables.reduce(function (s, t) { return s + Number(t.paid || 0); }, 0);
  var totalOutstandingAmount = allEodTables.reduce(function (s, t) { return s + tableRemainingAmount(t); }, 0);
  var totalItems = allEodTables.reduce(function (s, t) {
    return s + (t.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0);
  }, 0);
  var productSummary = buildEodProductSummary(allEodTables);

  // Save EOD report for download from Settings
  saveEodReport(day, {
    tablesClosed: allEodTables.length,
    revenue: totalPaidRevenue,
    paidRevenue: totalPaidRevenue,
    grossRevenue: totalGrossRevenue,
    outstandingAmount: totalOutstandingAmount,
    itemsSold: totalItems,
    cancels: dailyCancels(),
    unpaidCount: getUnpaid().filter(function (u) { return !u.resolved; }).length,
    tables: allEodTables,
    products: productSummary
  }).catch(function (err) {
    console.warn('EOD report save failed:', err);
    toast('GABIM: Raporti i mbylljes ditore nuk u ruajt! Provo përsëri ose eksporto manualisht.', 'er');
  });

  logAction('END_OF_DAY', {
    day: day,
    tablesClosed: allEodTables.length,
    revenue: totalPaidRevenue,
    paidRevenue: totalPaidRevenue,
    grossRevenue: totalGrossRevenue,
    outstandingAmount: totalOutstandingAmount,
    itemsSold: totalItems
  });

  _settings.lastEodAt = Date.now();

  S.cur = null;
  sv();
  mClose();
  rSB();
  goDash();
  rEodReports();
  toast('Dita u mbyll! Raporti gjendet te Cilësimet → Raportet.', 'ok');
}


// ─── Excel Export ────────────────────────────────────────────────────

function exportExcel() {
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

  var summaryRows = model ? model.summaryRows : allDays.map(function (day) {
    var tables = archive[day] || [];
    var grossRevenue = 0, paidRevenue = 0, outstandingAmount = 0, items = 0;
    tables.forEach(function (t) {
      grossRevenue += Number(t.total || 0);
      paidRevenue += Number(t.paid || 0);
      outstandingAmount += tableRemainingAmount(t);
      (t.items || []).forEach(function (i) { items += i.qty || 0; });
    });
    return {
      Data: day,
      TotaliFaturuar: grossRevenue,
      TeArketuara: paidRevenue,
      NeBorxh: outstandingAmount,
      TavolinaTeMbyllura: tables.length,
      ArtikujTeShitur: items
    };
  });
  var tableNames = model ? model.tableNames : Object.keys(byTable).sort();
  var usedNames = {};
  var sheets = [{ name: 'PërmbledhjeDitore', rows: summaryRows }];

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
    sheets.push({ name: sheetName, rows: rows });
  });

  logAction('EXPORT_EXCEL', { days: allDays.length, sessions: allSessions.length, tables: tableNames.length });
  exportWorkbookCompat('Bar_POS_Raport_' + isoDay() + '.xlsx', sheets);
  toast(typeof XLSX !== 'undefined' ? 'Excel u eksportua' : 'Raporti u eksportua si CSV', 'ok');
}


// ─── Export Products ─────────────────────────────────────────────────

function exportProducts() {
  if (!S.products.length) { toast('Asnjë produkt për eksportim', 'er'); return; }

  var rows = S.products.map(function (p) {
    return { Emri: p.name, Kategoria: p.cat, Cmimi: p.price, Inventar: productTracksInventory(p) ? 'Po' : 'Jo' };
  });

  logAction('EXPORT_PRODUCTS', { count: rows.length });
  exportWorkbookCompat('Produktet_' + isoDay() + '.xlsx', [{ name: 'Produktet', rows: rows }]);
  toast(typeof XLSX !== 'undefined' ? 'Produktet u eksportuan' : 'Produktet u eksportuan si CSV', 'ok');
}


// ─── Backups ─────────────────────────────────────────────────────────

var _latestSafetyBackup = null;
var _backupList = [];

// Legacy stubs so old references don't crash
var _backupSelectMode = false;
var _selectedBackupNames = [];
function updateBackupSelectionUi() {}
function toggleBackupSelectMode() {}
function toggleBackupSelection() {}
function deleteSelectedBackups() {}

function isSafetyBackupName(name) {
  return /--before-restore\.json$/.test(name || '');
}

function afterBackupDeletion() {
  rRestoreCurrentDayAction();
  rBackups();
}

function _formatBackupLabel(b) {
  var d = new Date(b.date);
  var dateStr = d.toLocaleDateString('sq-AL');
  var timeStr = d.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
  if (isSafetyBackupName(b.name)) return '\u26a0\ufe0f ' + dateStr + ' ' + timeStr + '  (para rikthimit)';
  return dateStr + '  ' + timeStr;
}

function rBackups() {
  var dd = document.getElementById('backup-dropdown');
  var meta = document.getElementById('backup-picker-meta');
  if (!dd) return;
  dd.innerHTML = '<option value="">\u2014 Duke ngarkuar... \u2014</option>';
  fetch('/backups')
    .then(function (r) { return r.json(); })
    .then(function (list) {
      _backupList = list || [];
      dd.innerHTML = _backupList.length
        ? '<option value="">\u2014 Zgjidh kopje rezerv\u00eb \u2014</option>' +
          _backupList.map(function (b) {
            return '<option value="' + b.name + '">' + _formatBackupLabel(b) + '</option>';
          }).join('')
        : '<option value="">Asnjë kopje rezervë</option>';
      if (meta) meta.textContent = _backupList.length
        ? _backupList.length + ' kopje \u00b7 zgjidhni nj\u00eb dhe klikoni Rikthe'
        : '';
      dd.onchange = function () {
        var b = _backupList.find(function (x) { return x.name === dd.value; });
        if (!b || !meta) return;
        var d = new Date(b.date);
        var kb = Math.round((b.size || 0) / 1024);
        meta.textContent = d.toLocaleDateString('sq-AL') + ' ' + d.toLocaleTimeString('sq-AL') + '  \u00b7  ' + kb + ' KB  \u00b7  ' + b.name;
      };
    })
    .catch(function () {
      dd.innerHTML = '<option value="">Gabim gjat\u00eb ngarkimit</option>';
    });
}

function doCreateBackupNow() {
  fetch('/backups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'manual' })
  })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      if (res.name) {
        logAction && logAction('BACKUP_CREATE', { name: res.name });
        toast('Kopja u krijua', 'ok');
        rBackups();
      } else {
        toast('Gabim: ' + (res.error || 'D\u00ebshtoi'), 'er');
      }
    })
    .catch(function () { toast('Gabim gjat\u00eb krijimit', 'er'); });
}

function doRestoreSelected() {
  var dd = document.getElementById('backup-dropdown');
  var name = dd && dd.value;
  if (!name) { toast('Zgjidh nj\u00eb kopje rezerv\u00eb', 'er'); return; }
  doRestoreBackup(name);
}

function doDeleteSelected() {
  var dd = document.getElementById('backup-dropdown');
  var name = dd && dd.value;
  if (!name) { toast('Zgjidh nj\u00eb kopje rezerv\u00eb', 'er'); return; }
  doDeleteBackup(name);
}

function doDeleteBackup(name) {
  var warning = isSafetyBackupName(name)
    ? '\n\nKjo kopje sigurie mund t\u00eb p\u00ebrdoret p\u00ebr "Rikthe Dit\u00ebn Aktuale".'
    : '';
  openConfirmModal({
    title: 'Fshi Kopjen Rezerv\u00eb',
    text: name + warning,
    confirmLabel: 'Fshi',
    danger: true,
    onConfirm: function () {
      fetch('/backups/' + encodeURIComponent(name), { method: 'DELETE' })
        .then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
        .then(function (result) {
          if (!result.ok) { toast('Gabim: ' + ((result.data && result.data.error) || 'D\u00ebshtoi'), 'er'); return; }
          logAction && logAction('BACKUP_DELETE', { name: name });
          toast('Kopja u fshi', 'ok');
          afterBackupDeletion();
        })
        .catch(function () { toast('Gabim gjat\u00eb fshirjes', 'er'); });
    }
  });
}

function rRestoreCurrentDayAction() {
  var btn = document.getElementById('tb-restore-btn');
  if (!btn) return;
  var restoreContext = _settings && _settings.restoreContext;
  var returnBackup = restoreContext && restoreContext.active ? restoreContext.returnBackup : null;
  btn.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Rikthe Dit\u00ebn Aktuale';
  btn.title = '';
  _latestSafetyBackup = null;

  if (!returnBackup) return;

  fetch('/backups')
    .then(function (r) { return r.json(); })
    .then(function (list) {
      var safety = (list || []).find(function (b) { return b.name === returnBackup; }) || null;
      _latestSafetyBackup = safety ? safety.name : null;
      if (!safety) return;
      var d = new Date(safety.date);
      var label = d.toLocaleDateString('sq-AL') + ' ' + d.toLocaleTimeString('sq-AL');
      btn.style.display = '';
      btn.disabled = false;
      btn.textContent = 'Rikthe Dit\u00ebn Aktuale';
      btn.title = 'Rikthe gjendjen q\u00eb ishte aktive para restore: ' + label;
    })
    .catch(function () {
      _latestSafetyBackup = null;
    });
}

function doRestoreBackup(name) {
  openConfirmModal({
    title: 'Rikthe Kopjen Rezervë',
    text: name + '\n\nGjendja aktuale do ruhet automatikisht si kopje sigurie para rikthimit.',
    confirmLabel: 'Rikthe',
    danger: true,
    onConfirm: function () {
      fetch('/backups/' + encodeURIComponent(name) + '/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: _currentUser ? _currentUser.username : Roles.ADMIN })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.ok) {
            var msg = 'Kopja u rikthye!';
            if (res.safetyBackup) msg += ' Gjendja aktuale u ruajt si ' + res.safetyBackup;
            toast(msg, 'ok');
            setTimeout(function () { location.reload(); }, 1000);
          } else {
            toast('Gabim: ' + (res.error || 'Dështoi'), 'er');
          }
        })
        .catch(function () { toast('Gabim gjatë rikthimit', 'er'); });
    }
  });
}

function doRestoreCurrentDayState() {
  if (!_latestSafetyBackup) {
    toast('Nuk ka snapshot të ditës aktuale për rikthim', 'er');
    rRestoreCurrentDayAction();
    return;
  }
  doRestoreBackup(_latestSafetyBackup);
}


// ─── Party Mode ───────────────────────────────────────────────────────

function rPartyModeUI() {
  var on = isPartyMode();
  var tog = document.getElementById('party-global-toggle');
  if (tog) tog.checked = on;
  var lbl = document.getElementById('tb-party-lbl');
  if (lbl) lbl.textContent = on ? 'Party ON' : 'Party OFF';
  var wrap = document.getElementById('tb-party-toggle');
  if (wrap) wrap.classList.toggle('active', on);
  var tg = document.getElementById('tgrid');
  if (tg) tg.classList.toggle('party-on', on);
  if (typeof rGrid === 'function') rGrid();
}

function togglePartyMode(checked) {
  setPartyMode(!!checked, getPartyMultiplier());
  var on = isPartyMode();
  toast(on ? '🎉 Party Mode ON — çmimet +' + Math.round((getPartyMultiplier() - 1) * 100) + '%' : 'Party Mode OFF — çmime normale.', 'ok');
}

function updatePartyMultiplier(value) {
  var multiplier = parseFloat(value);
  if (multiplier > 0) {
    setPartyMode(true, multiplier);
    toast('Koeficienti Party: ×' + getPartyMultiplier(), 'ok');
    // Reprice current table with new multiplier
    if (typeof repriceTableOrders === 'function' && S.cur) repriceTableOrders(S.cur);
  }
}
