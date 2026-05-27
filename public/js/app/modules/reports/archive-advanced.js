// ─── Advanced Archive Features (Print, Export, Professional UI) ────────────────────

/**
 * Print all archived bills for the selected date range
 */
function printAllArchive() {
  var archive = getArchive();
  var allDays = Object.keys(archive).sort().reverse();
  
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';
  
  var filteredDays = allDays.filter(function (d) {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
  
  if (!filteredDays.length) {
    alert('Asnjë arkivë për këtë periudhë.');
    return;
  }
  
  var printWindow = window.open('', '_blank');
  var html = buildPrintDocument(archive, filteredDays);
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(function () { printWindow.print(); }, 500);
}

/**
 * Print a single archived bill
 */
function printArchiveBill(day, timestamp) {
  var archive = getArchive();
  var list = archive[day] || [];
  var bill = list.find(function (t) { return Number(t.timestamp) === Number(timestamp); });
  
  if (!bill) {
    alert('Fatura nuk u gjet.');
    return;
  }
  
  var printWindow = window.open('', '_blank');
  var html = buildBillPrintTemplate(bill, day);
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(function () { printWindow.print(); }, 500);
}

/**
 * Print EOD (End of Day) report
 */
function printEodReport(reportId) {
  var eodReports = typeof getEodReports === 'function' ? getEodReports() : (_eodReports || []);
  var report = eodReports.find(function (r) { return String(r.id) === String(reportId); });
  
  if (!report) {
    alert('Raporti nuk u gjet.');
    return;
  }
  
  var printWindow = window.open('', '_blank');
  var html = buildEodPrintTemplate(report);
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(function () { printWindow.print(); }, 500);
}

/**
 * Export archive data to Excel with professional formatting
 */
function exportArchiveFiltered() {
  var archive = getArchive();
  var allDays = Object.keys(archive).sort().reverse();
  
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var from = fromEl ? fromEl.value : '';
  var to = toEl ? toEl.value : '';
  
  var filteredDays = allDays.filter(function (d) {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
  
  if (!filteredDays.length) {
    alert('Asnjë arkivë për këtë periudhë.');
    return;
  }
  
  var workbook = XLSX.utils.book_new();
  
  // Sheet 1: Summary
  var summaryData = buildSummaryData(archive, filteredDays);
  var ws1 = XLSX.utils.aoa_to_sheet(summaryData.data);
  ws1['!cols'] = summaryData.cols;
  XLSX.utils.book_append_sheet(workbook, ws1, 'Përmbyllje');
  
  // Sheet 2: Daily Details
  var detailsData = buildDetailsData(archive, filteredDays);
  var ws2 = XLSX.utils.aoa_to_sheet(detailsData.data);
  ws2['!cols'] = detailsData.cols;
  XLSX.utils.book_append_sheet(workbook, ws2, 'Detajet Ditore');
  
  // Sheet 3: Product Analysis
  var productsData = buildProductsData(archive, filteredDays);
  var ws3 = XLSX.utils.aoa_to_sheet(productsData.data);
  ws3['!cols'] = productsData.cols;
  XLSX.utils.book_append_sheet(workbook, ws3, 'Analiza Produkteve');
  
  // Generate file name with date range
  var fileName = 'Arkiva_' + (from || 'fillim') + '_deri_' + (to || 'sot') + '.xlsx';
  XLSX.writeFile(workbook, fileName);
}

/**
 * Export EOD report to Excel
 */
function exportEodReport(reportId) {
  var eodReports = typeof getEodReports === 'function' ? getEodReports() : (_eodReports || []);
  var report = eodReports.find(function (r) { return String(r.id) === String(reportId); });
  
  if (!report) {
    alert('Raporti nuk u gjet.');
    return;
  }
  
  var workbook = XLSX.utils.book_new();
  
  // Sheet 1: Report Summary
  var summaryData = buildEodSummaryData(report);
  var ws1 = XLSX.utils.aoa_to_sheet(summaryData.data);
  ws1['!cols'] = summaryData.cols;
  XLSX.utils.book_append_sheet(workbook, ws1, 'Përmbyllje');
  
  // Sheet 2: Bills
  var billsData = buildEodBillsData(report);
  var ws2 = XLSX.utils.aoa_to_sheet(billsData.data);
  ws2['!cols'] = billsData.cols;
  XLSX.utils.book_append_sheet(workbook, ws2, 'Faturat');
  
  // Sheet 3: Products
  var productsData = buildEodProductsData(report);
  var ws3 = XLSX.utils.aoa_to_sheet(productsData.data);
  ws3['!cols'] = productsData.cols;
  XLSX.utils.book_append_sheet(workbook, ws3, 'Produktet');
  
  var fileName = 'Raport_EOD_' + (report.day || 'Shifti') + '.xlsx';
  XLSX.writeFile(workbook, fileName);
}

// ─── Data Building Functions ───────────────────────────────────────────

/**
 * Build summary data for Excel export
 */
function buildSummaryData(archive, days) {
  var rows = [
    ['ARKIVA - PËRMBYLLJE GJENERAL'],
    [],
    ['Data', 'Tavolinat e Mbyllura', 'Faturimi Total', 'Te Arketuara', 'Ne Borxh', 'Artikuj']
  ];
  
  var totals = {
    tables: 0,
    gross: 0,
    paid: 0,
    outstanding: 0,
    items: 0
  };
  
  days.forEach(function (day) {
    var list = archive[day] || [];
    var summary = summarizeArchiveDay(list);
    
    rows.push([
      day,
      list.length,
      summary.grossRevenue,
      summary.paidRevenue,
      summary.outstandingAmount,
      summary.itemsSold
    ]);
    
    totals.tables += list.length;
    totals.gross += summary.grossRevenue;
    totals.paid += summary.paidRevenue;
    totals.outstanding += summary.outstandingAmount;
    totals.items += summary.itemsSold;
  });
  
  rows.push([]);
  rows.push(['TOTAL', totals.tables, totals.gross, totals.paid, totals.outstanding, totals.items]);
  
  return {
    data: rows,
    cols: [{ wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }]
  };
}

/**
 * Build detailed daily data for Excel export
 */
function buildDetailsData(archive, days) {
  var rows = [
    ['ARKIVA - DETAJET DITORE'],
    [],
    ['Data', 'Tavolina', 'Orari i Mbylljes', 'Faturimi', 'Paguar', 'Mbetja', 'Metoda e Pageses', 'Stafi']
  ];
  
  days.forEach(function (day) {
    var list = archive[day] || [];
    list.forEach(function (table) {
      var remaining = table.remaining != null ? Number(table.remaining || 0) : Math.max(0, Number(table.total || 0) - Number(table.paid || 0));
      rows.push([
        day,
        table.table || '-',
        table.closedAt || '-',
        Number(table.total || 0),
        Number(table.paid || 0),
        remaining,
        (table.payMethod || 'cash').toUpperCase(),
        table.owner || '-'
      ]);
    });
  });
  
  return {
    data: rows,
    cols: [{ wch: 12 }, { wch: 15 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }]
  };
}

/**
 * Build product analysis data for Excel export
 */
function buildProductsData(archive, days) {
  var productMap = {};
  
  days.forEach(function (day) {
    var list = archive[day] || [];
    list.forEach(function (table) {
      (table.items || []).forEach(function (item) {
        var key = String(item.name || item.pid || 'Artikull');
        if (!productMap[key]) {
          productMap[key] = { name: item.name || 'Artikull', qty: 0, revenue: 0 };
        }
        productMap[key].qty += Number(item.qty || 0);
        productMap[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
      });
    });
  });
  
  var rows = [
    ['ARKIVA - ANALIZA PRODUKTEVE'],
    [],
    ['Produkti', 'Sasia e Shitur', 'Çmimi per Njesi', 'Vlera Totale']
  ];
  
  var sortedProducts = Object.values(productMap).sort(function (a, b) {
    return b.revenue - a.revenue;
  });
  
  var totalQty = 0;
  var totalRevenue = 0;
  
  sortedProducts.forEach(function (p) {
    var unitPrice = p.qty > 0 ? p.revenue / p.qty : 0;
    rows.push([p.name, p.qty, unitPrice.toFixed(2), p.revenue]);
    totalQty += p.qty;
    totalRevenue += p.revenue;
  });
  
  rows.push([]);
  rows.push(['TOTAL', totalQty, '', totalRevenue]);
  
  return {
    data: rows,
    cols: [{ wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 15 }]
  };
}

/**
 * Build EOD summary data for Excel
 */
function buildEodSummaryData(report) {
  var collectedRevenue = typeof eodCollectedRevenue === 'function' ? eodCollectedRevenue(report) : Number(report.paidRevenue || report.revenue || 0);
  var grossRevenue = typeof eodGrossRevenue === 'function' ? eodGrossRevenue(report) : Number(report.grossRevenue || collectedRevenue);
  var outstanding = typeof eodOutstandingAmount === 'function' ? eodOutstandingAmount(report) : Math.max(0, grossRevenue - collectedRevenue);
  
  var rows = [
    ['RAPORT MBYLLJEJE DITORE'],
    [],
    ['Shifti / Dita', report.day || '-'],
    ['Data e Krijesës', report.createdAt || '-'],
    ['Tavolinat e Mbyllura', report.tablesClosed || 0],
    ['Artikuj të Shitur', report.itemsSold || 0],
    [],
    ['FINANCIARE'],
    ['Faturimi Total', grossRevenue],
    ['Te Arkëtuara', collectedRevenue],
    ['Në Borxh', outstanding],
    [],
    ['% Arkëtim', collectedRevenue > 0 ? ((collectedRevenue / grossRevenue) * 100).toFixed(1) + '%' : '0%']
  ];
  
  return {
    data: rows,
    cols: [{ wch: 20 }, { wch: 20 }]
  };
}

/**
 * Build EOD bills data for Excel
 */
function buildEodBillsData(report) {
  var rows = [
    ['FATURAT E RAPORTIT'],
    [],
    ['Tavolina', 'Ora e Mbylljes', 'Faturimi', 'Paguar', 'Mbetja', 'Stafi']
  ];
  
  (report.tables || []).forEach(function (table) {
    var remaining = table.remaining != null ? Number(table.remaining || 0) : Math.max(0, Number(table.total || 0) - Number(table.paid || 0));
    rows.push([
      table.table || '-',
      table.closedAt || '-',
      Number(table.total || 0),
      Number(table.paid || 0),
      remaining,
      table.owner || '-'
    ]);
  });
  
  return {
    data: rows,
    cols: [{ wch: 15 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }]
  };
}

/**
 * Build EOD products data for Excel
 */
function buildEodProductsData(report) {
  var products = Array.isArray(report.products) && report.products.length
    ? report.products
    : (typeof buildEodProductSummary === 'function' ? buildEodProductSummary(report.tables || []) : []);
  
  var rows = [
    ['PRODUKTET E RAPORTIT'],
    [],
    ['Produkti', 'Sasia', 'Çmimi per Njesi', 'Vlera Totale']
  ];
  
  var totalQty = 0;
  var totalRevenue = 0;
  
  products.forEach(function (p) {
    var unitPrice = p.qty > 0 ? p.revenue / p.qty : 0;
    rows.push([p.name, p.qty, unitPrice.toFixed(2), p.revenue]);
    totalQty += p.qty;
    totalRevenue += p.revenue;
  });
  
  rows.push([]);
  rows.push(['TOTAL', totalQty, '', totalRevenue]);
  
  return {
    data: rows,
    cols: [{ wch: 20 }, { wch: 12 }, { wch: 15 }, { wch: 15 }]
  };
}

// ─── Print Templates ───────────────────────────────────────────

/**
 * Build complete print document for archive bills
 */
function buildPrintDocument(archive, days) {
  var barName = getBarName ? getBarName() : 'Bari';
  var html = buildPrintHeader(barName);
  html += '<div class="print-content">';
  
  days.forEach(function (day) {
    var list = archive[day] || [];
    var summary = summarizeArchiveDay(list);
    
    html += '<div class="print-section">';
    html += '<div class="print-day-header">';
    html += '<h2>RAPORTI DITOR</h2>';
    html += '<p>Data: ' + escapeHtml(day) + '</p>';
    html += '</div>';
    
    html += '<table class="print-stats-table">';
    html += '<tr><td>Tavolina të Mbyllura:</td><td><strong>' + list.length + '</strong></td></tr>';
    html += '<tr><td>Faturimi Total:</td><td><strong>' + formatCurrency(summary.grossRevenue) + '</strong></td></tr>';
    html += '<tr><td>Te Arketuara:</td><td><strong>' + formatCurrency(summary.paidRevenue) + '</strong></td></tr>';
    html += '<tr><td>Në Borxh:</td><td><strong>' + formatCurrency(summary.outstandingAmount) + '</strong></td></tr>';
    html += '<tr><td>Artikuj:</td><td><strong>' + summary.itemsSold + '</strong></td></tr>';
    html += '</table>';
    
    html += '<table class="print-bills-table">';
    html += '<thead><tr><th>Tavolina</th><th>Orari</th><th>Faturimi</th><th>Paguar</th><th>Mbetja</th><th>Stafi</th></tr></thead>';
    html += '<tbody>';
    
    list.forEach(function (table) {
      var remaining = table.remaining != null ? Number(table.remaining || 0) : Math.max(0, Number(table.total || 0) - Number(table.paid || 0));
      html += '<tr>';
      html += '<td>' + escapeHtml(table.table || '-') + '</td>';
      html += '<td>' + escapeHtml(table.closedAt || '-') + '</td>';
      html += '<td class="text-right">' + formatCurrency(table.total || 0) + '</td>';
      html += '<td class="text-right">' + formatCurrency(table.paid || 0) + '</td>';
      html += '<td class="text-right ' + (remaining > 0 ? 'text-danger' : '') + '">' + formatCurrency(remaining) + '</td>';
      html += '<td>' + escapeHtml(table.owner || '-') + '</td>';
      html += '</tr>';
    });
    
    html += '</tbody>';
    html += '</table>';
    html += '</div>';
  });
  
  html += '</div>';
  html += buildPrintFooter();
  return html;
}

/**
 * Build print template for single bill
 */
function buildBillPrintTemplate(bill, day) {
  var barName = getBarName ? getBarName() : 'Bari';
  var html = buildPrintHeader(barName);
  html += '<div class="print-content">';
  html += '<div class="print-section bill-print">';
  
  html += '<div class="bill-header">';
  html += '<h1>' + escapeHtml(barName) + '</h1>';
  html += '<p class="bill-date">Data: ' + escapeHtml(day) + '</p>';
  html += '<p class="bill-time">Ora: ' + escapeHtml(bill.closedAt || '-') + '</p>';
  html += '</div>';
  
  html += '<table class="bill-info-table">';
  html += '<tr><td>Tavolina:</td><td><strong>' + escapeHtml(bill.table || '-') + '</strong></td></tr>';
  html += '<tr><td>Stafi:</td><td><strong>' + escapeHtml(bill.owner || '-') + '</strong></td></tr>';
  html += '<tr><td>Fatura Nr.:</td><td><strong>#' + escapeHtml(String(bill.billNo || '-')) + '</strong></td></tr>';
  html += '</table>';
  
  html += '<table class="bill-items-table">';
  html += '<thead><tr><th colspan="2">Artikulli</th><th class="text-right">Çmimi</th><th class="text-right">Sasia</th><th class="text-right">Totali</th></tr></thead>';
  html += '<tbody>';
  
  (bill.items || []).forEach(function (item) {
    var itemTotal = Number(item.price || 0) * Number(item.qty || 0);
    html += '<tr>';
    html += '<td colspan="2">' + escapeHtml(item.name || '-') + '</td>';
    html += '<td class="text-right">' + formatCurrency(item.price || 0) + '</td>';
    html += '<td class="text-right">' + (item.qty || 0) + '</td>';
    html += '<td class="text-right"><strong>' + formatCurrency(itemTotal) + '</strong></td>';
    html += '</tr>';
  });
  
  html += '</tbody>';
  html += '</table>';
  
  var remaining = bill.remaining != null ? Number(bill.remaining || 0) : Math.max(0, Number(bill.total || 0) - Number(bill.paid || 0));
  
  html += '<div class="bill-totals">';
  html += '<div class="bill-total-row"><span>Faturimi Total:</span><span class="amount">' + formatCurrency(bill.total || 0) + '</span></div>';
  html += '<div class="bill-total-row"><span>Te Arkëtuara:</span><span class="amount">' + formatCurrency(bill.paid || 0) + '</span></div>';
  html += '<div class="bill-total-row ' + (remaining > 0 ? 'unpaid' : '') + '"><span>Mbetja:</span><span class="amount">' + formatCurrency(remaining) + '</span></div>';
  html += '</div>';
  
  html += '<div class="bill-footer">';
  html += '<p>Metoda e Pageses: ' + escapeHtml(String(bill.payMethod || 'cash').toUpperCase()) + '</p>';
  html += '<p>Statusi: ' + escapeHtml(bill.status || 'paid') + '</p>';
  html += '</div>';
  
  html += '</div>';
  html += '</div>';
  html += buildPrintFooter();
  return html;
}

/**
 * Build print template for EOD report
 */
function buildEodPrintTemplate(report) {
  var barName = getBarName ? getBarName() : 'Bari';
  var collectedRevenue = typeof eodCollectedRevenue === 'function' ? eodCollectedRevenue(report) : Number(report.paidRevenue || report.revenue || 0);
  var grossRevenue = typeof eodGrossRevenue === 'function' ? eodGrossRevenue(report) : Number(report.grossRevenue || collectedRevenue);
  var outstanding = typeof eodOutstandingAmount === 'function' ? eodOutstandingAmount(report) : Math.max(0, grossRevenue - collectedRevenue);
  
  var html = buildPrintHeader(barName);
  html += '<div class="print-content">';
  html += '<div class="print-section">';
  
  html += '<div class="bill-header">';
  html += '<h1>' + escapeHtml(barName) + '</h1>';
  html += '<h2>RAPORT MBYLLJEJE DITORE</h2>';
  html += '<p class="bill-date">Shifti: ' + escapeHtml(report.day || '-') + '</p>';
  html += '<p class="bill-time">Kryer: ' + escapeHtml(report.createdAt || '-') + '</p>';
  html += '</div>';
  
  html += '<table class="bill-info-table">';
  html += '<tr><td>Tavolinat e Mbyllura:</td><td><strong>' + (report.tablesClosed || 0) + '</strong></td></tr>';
  html += '<tr><td>Artikuj të Shitur:</td><td><strong>' + (report.itemsSold || 0) + '</strong></td></tr>';
  html += '</table>';
  
  html += '<div class="bill-totals">';
  html += '<div class="bill-total-row"><span>Faturimi Total:</span><span class="amount">' + formatCurrency(grossRevenue) + '</span></div>';
  html += '<div class="bill-total-row"><span>Te Arkëtuara:</span><span class="amount">' + formatCurrency(collectedRevenue) + '</span></div>';
  html += '<div class="bill-total-row ' + (outstanding > 0 ? 'unpaid' : '') + '"><span>Në Borxh:</span><span class="amount">' + formatCurrency(outstanding) + '</span></div>';
  html += '</div>';
  
  var products = Array.isArray(report.products) && report.products.length
    ? report.products
    : (typeof buildEodProductSummary === 'function' ? buildEodProductSummary(report.tables || []) : []);
  
  if (products.length) {
    html += '<div style="margin-top: 30px;">';
    html += '<h3>PRODUKTET</h3>';
    html += '<table class="bill-items-table">';
    html += '<thead><tr><th>Produkti</th><th class="text-right">Sasia</th><th class="text-right">Vlera</th></tr></thead>';
    html += '<tbody>';
    
    products.forEach(function (p) {
      html += '<tr>';
      html += '<td>' + escapeHtml(p.name || '-') + '</td>';
      html += '<td class="text-right">' + (p.qty || 0) + '</td>';
      html += '<td class="text-right"><strong>' + formatCurrency(p.revenue || 0) + '</strong></td>';
      html += '</tr>';
    });
    
    html += '</tbody>';
    html += '</table>';
    html += '</div>';
  }
  
  html += '</div>';
  html += '</div>';
  html += buildPrintFooter();
  return html;
}

// ─── Print HTML Helpers ───────────────────────────────────────────

function buildPrintHeader(barName) {
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Arkiva</title><style>' +
    buildPrintStyles() +
    '</style></head><body>';
}

function buildPrintFooter() {
  return '</body></html>';
}

function buildPrintStyles() {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #333; line-height: 1.4; }
    .print-content { width: 100%; max-width: 210mm; margin: 0 auto; }
    .print-section { page-break-after: always; page-break-inside: avoid; padding: 20px; }
    .print-section:last-child { page-break-after: avoid; }
    .bill-print { padding-bottom: 40px; }
    .print-day-header { margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
    .print-day-header h2 { font-size: 18px; font-weight: bold; margin-bottom: 5px; }
    .print-day-header p { font-size: 11px; color: #666; }
    .bill-header { text-align: center; margin-bottom: 20px; }
    .bill-header h1 { font-size: 20px; font-weight: bold; margin-bottom: 5px; }
    .bill-header h2 { font-size: 14px; font-weight: bold; margin: 10px 0 5px; }
    .bill-header p { font-size: 10px; color: #666; margin: 2px 0; }
    .bill-date, .bill-time { font-size: 10px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
    .print-stats-table td, .bill-info-table td { padding: 6px; border-bottom: 1px solid #ddd; }
    .print-stats-table td:first-child, .bill-info-table td:first-child { width: 40%; }
    .print-stats-table td:last-child, .bill-info-table td:last-child { width: 60%; font-weight: bold; text-align: right; }
    .print-bills-table thead, .bill-items-table thead { background: #f5f5f5; border-bottom: 2px solid #000; }
    .print-bills-table th, .bill-items-table th { padding: 8px; text-align: left; font-weight: bold; font-size: 10px; }
    .print-bills-table td, .bill-items-table td { padding: 6px; border-bottom: 1px solid #ddd; }
    .text-right { text-align: right; }
    .text-danger { color: #e74c3c; font-weight: bold; }
    .bill-totals { margin: 20px 0; padding: 15px; border: 2px solid #000; background: #f9f9f9; }
    .bill-total-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #ddd; font-weight: bold; }
    .bill-total-row:last-child { border-bottom: none; }
    .bill-total-row.unpaid { color: #e74c3c; }
    .bill-total-row .amount { font-family: 'Courier New', monospace; font-size: 12px; }
    .bill-footer { margin-top: 15px; text-align: center; font-size: 9px; color: #666; }
    .bill-footer p { margin: 3px 0; }
    h3 { font-size: 12px; margin: 10px 0 8px; font-weight: bold; }
    @media print {
      body { margin: 0; padding: 0; }
      .print-section { page-break-after: always; padding: 15px; }
      .print-section:last-child { page-break-after: avoid; }
    }
  `;
}

// ─── Utility Functions ───────────────────────────────────────────

function summarizeArchiveDay(list) {
  var grossRevenue = 0;
  var paidRevenue = 0;
  var outstandingAmount = 0;
  var itemsSold = 0;
  
  (list || []).forEach(function (table) {
    grossRevenue += Number(table.total || 0);
    paidRevenue += Number(table.paid || 0);
    var remaining = table.remaining != null ? Number(table.remaining || 0) : Math.max(0, Number(table.total || 0) - Number(table.paid || 0));
    outstandingAmount += remaining;
    (table.items || []).forEach(function (item) {
      itemsSold += Number(item.qty || 0);
    });
  });
  
  return {
    grossRevenue: grossRevenue,
    paidRevenue: paidRevenue,
    outstandingAmount: outstandingAmount,
    itemsSold: itemsSold
  };
}

function formatCurrency(value) {
  var num = Number(value || 0);
  return num.toLocaleString('sq-AL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' LEK';
}

function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Toggle advanced search panel
 */
function toggleArchiveAdvancedSearch() {
  var container = document.querySelector('.arch-search-container');
  if (container) {
    container.style.display = container.style.display === 'none' ? 'flex' : 'none';
  }
}

/**
 * Clear all archive filters and refresh
 */
function clearArchiveFilter() {
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  var periodEl = document.getElementById('arch-period');
  var searchEl = document.getElementById('arch-search-text');
  var sortEl = document.getElementById('arch-sort');
  
  if (fromEl) fromEl.value = '';
  if (toEl) toEl.value = '';
  if (periodEl) periodEl.value = '';
  if (searchEl) searchEl.value = '';
  if (sortEl) sortEl.value = 'newest';
  
  rArchivePage();
}

/**
 * Apply quick period filter
 */
function applyArchivePeriod() {
  var periodEl = document.getElementById('arch-period');
  var days = parseInt(periodEl.value || 0, 10);
  
  if (!days) return;
  
  var today = new Date();
  var from = new Date(today);
  from.setDate(from.getDate() - days);
  
  var fromEl = document.getElementById('arch-date-from');
  var toEl = document.getElementById('arch-date-to');
  
  fromEl.value = formatDateForInput(from);
  toEl.value = formatDateForInput(today);
  
  rArchivePage();
}

function formatDateForInput(date) {
  var year = date.getFullYear();
  var month = String(date.getMonth() + 1).padStart(2, '0');
  var day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}
