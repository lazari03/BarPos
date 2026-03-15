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
  var area = document.getElementById('in-tarea').value || 'inside';
  S.tables.push({ id: S.ntid++, name: nm, open: true, paid: 0, at: at, owner: _currentUser ? _currentUser.username : DEFAULT_OWNER, area: area, capacity: 4 });
  document.getElementById('in-tn').value = '';
  document.getElementById('in-tarea').value = 'inside';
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
    var noteLine = o.note ? '<br><span style="font-size:11px;color:#888;font-style:italic">&nbsp;&nbsp;» ' + esc(o.note) + '</span>' : '';
    html += '<tr><td>' + o.qty + ' x ' + esc(o.name) + noteLine + '</td><td>' + f(o.qty * o.price) + '</td></tr>';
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


