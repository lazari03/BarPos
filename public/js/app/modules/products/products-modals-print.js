// ─── CSV Import ──────────────────────────────────────────────────────

function toLekAmount(value) {
  var n = Number(value);
  if (!isFinite(n)) return 0;
  return Math.round(n);
}

function parseLekInput(rawValue) {
  var raw = String(rawValue == null ? '' : rawValue).trim();
  if (!raw) return NaN;

  raw = raw
    .replace(/\s+/g, '')
    .replace(/[a-zA-Z]/g, '')
    .replace(/[^\d,.-]/g, '');
  if (!raw) return NaN;

  var negative = raw.charAt(0) === '-';
  raw = raw.replace(/-/g, '');

  var hasComma = raw.indexOf(',') >= 0;
  var hasDot = raw.indexOf('.') >= 0;

  if (hasComma && hasDot) {
    if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
      raw = raw.replace(/\./g, '').replace(',', '.');
    } else {
      raw = raw.replace(/,/g, '');
    }
  } else if (hasComma) {
    var commaParts = raw.split(',');
    if (commaParts.length > 2) {
      raw = commaParts.join('');
    } else if (commaParts[1] && commaParts[1].length === 3) {
      raw = commaParts[0] + commaParts[1];
    } else {
      raw = commaParts[0] + '.' + (commaParts[1] || '');
    }
  } else if (hasDot) {
    var dotParts = raw.split('.');
    if (dotParts.length > 2) {
      raw = dotParts.join('');
    } else if (dotParts[1] && dotParts[1].length === 3) {
      raw = dotParts[0] + dotParts[1];
    }
  }

  var parsed = Number(raw);
  if (!isFinite(parsed)) return NaN;
  if (negative) parsed = -Math.abs(parsed);
  return toLekAmount(parsed);
}

function normalizeLekInputValue(inputId) {
  var input = document.getElementById(inputId);
  if (!input) return;
  var parsed = parseLekInput(input.value);
  if (!isNaN(parsed) && parsed > 0) input.value = String(parsed);
}

function clearProductSearch() {
  var searchInput = document.getElementById('prod-search');
  if (!searchInput) return;
  if (!searchInput.value) {
    searchInput.focus();
    return;
  }
  searchInput.value = '';
  searchInput.focus();
  rProds();
}

function parseCsvLine(line, delimiter) {
  var out = [];
  var cur = '';
  var inQuotes = false;

  for (var i = 0; i < line.length; i++) {
    var ch = line.charAt(i);
    if (ch === '"') {
      if (inQuotes && line.charAt(i + 1) === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && ch === delimiter) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out.map(function (cell) {
    return cell.replace(/^"|"$/g, '').trim();
  });
}

function detectCsvDelimiter(headerLine) {
  var delimiters = [';', ',', '\t'];
  var best = ',';
  var bestCount = 0;
  delimiters.forEach(function (delimiter) {
    var count = parseCsvLine(headerLine || '', delimiter).length;
    if (count > bestCount) {
      bestCount = count;
      best = delimiter;
    }
  });
  return best;
}

function normalizeCsvHeader(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ');
}

function importCSV(input) {
  var file = input.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onerror = function () {
    toast('Nuk u lexua skedari CSV', 'er');
  };
  reader.onload = function (e) {
    var text = String(e.target.result || '').replace(/^\uFEFF/, '').trim();
    var lines = text.split(/\r?\n/);
    if (lines.length < 2) { toast('CSV bosh ose pa rreshta', 'er'); return; }

    var delimiter = detectCsvDelimiter(lines[0]);
    var hdr = parseCsvLine(lines[0], delimiter).map(normalizeCsvHeader);
    var iName = -1, iCat = -1, iPrice = -1;
    hdr.forEach(function (h, idx) {
      if (h === 'emri' || h === 'name' || h === 'produkti' || h === 'product') iName = idx;
      if (h === 'kategoria' || h === 'category' || h === 'cat') iCat = idx;
      if (
        h === 'cmimi' ||
        h === 'çmimi' ||
        h === 'price' ||
        h === 'cmimi (lek)' ||
        h === 'çmimi (lek)' ||
        h === 'price (lek)' ||
        h === 'cmimi (eur)' ||
        h === 'çmimi (eur)' ||
        h === 'price (eur)'
      ) {
        iPrice = idx;
      }
    });

    if (iName === -1) iName = 0;
    if (iCat === -1) iCat = hdr.length > 1 ? 1 : -1;
    if (iPrice === -1) iPrice = hdr.length > 2 ? 2 : -1;

    var added = 0, skipped = 0;
    for (var i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      var cols = parseCsvLine(lines[i], delimiter);
      var nm = cols[iName] || '';
      var ct = iCat >= 0 ? (cols[iCat] || 'Tjetër') : 'Tjetër';
      var pr = iPrice >= 0 ? parseLekInput(cols[iPrice]) : 0;
      if (!nm || isNaN(pr) || pr <= 0) { skipped++; continue; }
      S.products.push({
        id: S.npid++,
        name: nm,
        cat: ct,
        price: pr,
        trackInventory: true
      });
      added++;
    }
    ensureInventoryRows();
    sv(); rProds();
    if (S.cur) rGrid();
    logAction('PRODUCT_IMPORT', { added: added, skipped: skipped });
    toast(added + ' produkte u importuan' + (skipped ? ' (' + skipped + ' u anashkaluan)' : ''), 'ok');
  };
  reader.readAsText(file);
  input.value = '';
}


// ─── Render: Products Page ───────────────────────────────────────────

function rProds() {
  var el = document.getElementById('plist');
  if (!el) return;
  var selState = _productService ? _productService.getSelectionState() : {
    selectMode: _productSelectMode,
    selectedProductIds: _selectedProductIds
  };
  updateProductSelectionUi();
  var search = '';
  var searchInput = document.getElementById('prod-search');
  if (searchInput) search = searchText(searchInput.value);

  var filtered = S.products.filter(function(p) {
    var hay = searchText((p && p.name) || '') + ' ' + searchText((p && p.cat) || '');
    return !search || hay.indexOf(search) >= 0;
  }).slice();
  filtered.sort(function(a, b) {
    return String(a && a.name || '').localeCompare(
      String(b && b.name || ''),
      'sq',
      { sensitivity: 'base' }
    );
  });

  if (filtered.length === 0) {
    el.innerHTML = '<div style="padding:30px;text-align:center;color:var(--color-text-dim)">' +
      (search
        ? 'Asnjë produkt nuk përputhet me kërkimin.'
        : 'Asnjë produkt ende.<div style="margin-top:12px"><button class="btn-add" onclick="mOpen(\'prod\')">Shto Produktin e Parë</button></div>') +
      '</div>';
    return;
  }
  el.innerHTML = filtered.map(function (p) {
    var checked = selState.selectedProductIds.indexOf(p.id) >= 0 ? ' checked' : '';
    var categoryLabel = esc(p.cat) + (productTracksInventory(p) ? '' : ' · Pa inventar');
    var partyVal = p.partyPrice > 0 ? p.partyPrice : '';
    var partyPlaceholder = Math.round(p.price * (typeof getPartyMultiplier === 'function' ? getPartyMultiplier() : 1.5));
    var actions = selState.selectMode
      ? '<label class="prod-select"><input type="checkbox" onchange="toggleProductSelection(' + p.id + ', this.checked)"' + checked + '> Zgjidh</label>'
      : '<button class="ib" onclick="openEP(' + p.id + ')">Ndrysho</button>' +
        '<button class="ib dl" onclick="delP(' + p.id + ')">Fshi</button>';
    var rowAttrs = selState.selectMode
      ? ''
      : ' tabindex="0" role="button" aria-label="Hap ndryshimin e produktit"' +
        ' onclick="if(event.target.closest(\'button\')||event.target.closest(\'label\')||event.target.tagName===\'INPUT\'){return;}openEP(' + p.id + ');"' +
        ' onkeydown="if((event.key===\'Enter\'||event.key===\' \')&&event.target===this){event.preventDefault();openEP(' + p.id + ');}"';
    var rowClass = selState.selectMode ? 'pt-r' : 'pt-r pt-r-clickable';
    return '<div class="' + rowClass + '"' + rowAttrs + '>' +
      '<span class="nm">' + esc(p.name) + '</span>' +
      '<span class="ct">' + categoryLabel + '</span>' +
      '<span class="pr">' + f(p.price) + '</span>' +
      '<span class="pp2"><input type="number" min="0" step="1" value="' + partyVal + '" placeholder="' + partyPlaceholder + '" title="Çmimi Party (lër bosh për të llogaritur automatikisht)" onclick="event.stopPropagation()" onkeydown="if(event.key===\'Enter\'){savePartyPrice(' + p.id + ',this.value);this.blur();}" onblur="savePartyPrice(' + p.id + ',this.value)"></span>' +
      '<span class="ac">' +
        actions +
      '</span></div>';
  }).join('');
}

function savePartyPrice(pid, rawVal) {
  var p = _productService ? _productService.getById(pid) : S.products.find(function (x) { return x.id === pid; });
  if (!p) return;
  var val = parseInt(rawVal, 10);
  if (isNaN(val) || val <= 0) {
    delete p.partyPrice;
    if (_productService) _productService.editProduct(p.id, p.name, p.cat, p.price, p.trackInventory, 0);
    else { sv(); }
  } else {
    p.partyPrice = val;
    if (_productService) _productService.editProduct(p.id, p.name, p.cat, p.price, p.trackInventory, val);
    else { sv(); }
  }
  if (S.cur) rGrid();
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
  openConfirmModal({
    title: 'Fshi Produktet e Zgjedhura',
    text: 'Do të fshihen ' + selState.selectedProductIds.length + ' produkte nga katalogu.',
    confirmLabel: 'Fshi',
    danger: true,
    onConfirm: function () {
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
      logAction('PRODUCT_BULK_DELETE', { removed: removed });
      rProds();
      rInventorySettings();
      if (S.cur) rGrid();
      toast(removed + ' produkte u fshinë', 'ok');
    }
  });
}

function openEP(id) {
  var p = _productService ? _productService.getById(id) : S.products.find(function (x) { return x.id === id; });
  if (!p) return;
  S.epid = id;
  document.getElementById('ep-s').textContent = 'Duke ndryshuar: ' + p.name;
  document.getElementById('ep-n').value = p.name;
  document.getElementById('ep-c').value = p.cat;
  document.getElementById('ep-p').value = p.price;
  document.getElementById('ep-pp').value = p.partyPrice > 0 ? p.partyPrice : '';
  document.getElementById('ep-track').checked = productTracksInventory(p);
  mOpen('editp');
}

function doEditProd() {
  var nm = document.getElementById('ep-n').value.trim();
  var ct = document.getElementById('ep-c').value.trim() || 'Tjetër';
  var pr = parseLekInput(document.getElementById('ep-p').value);
  var ppRaw = document.getElementById('ep-pp').value;
  var pp = ppRaw ? parseLekInput(ppRaw) : 0;
  var trackInventory = !!document.getElementById('ep-track').checked;
  if (!nm) { toast('Shkruaj emrin', 'er'); return; }
  if (!pr || pr <= 0) { toast('Shkruaj një çmim të vlefshëm', 'er'); return; }
  var savedByService = false;
  var didUpdate = false;
  if (_productService) {
    var updated = _productService.editProduct(S.epid, nm, ct, pr, trackInventory, pp > 0 ? pp : 0);
    if (!updated) {
      toast('Produkti nuk u gjet', 'er');
      return;
    }
    savedByService = true;
    didUpdate = true;
  } else {
    var p = S.products.find(function (x) { return x.id === S.epid; });
    if (p) {
      p.name = nm;
      p.cat = ct;
      p.price = pr;
      p.trackInventory = trackInventory;
      if (pp > 0) { p.partyPrice = pp; } else { delete p.partyPrice; }
      ensureInventoryRows();
      logAction('PRODUCT_UPDATE', { productId: p.id, productName: p.name, category: p.cat, price: p.price, trackInventory: p.trackInventory });
      didUpdate = true;
    }
  }
  if (!didUpdate) {
    toast('Produkti nuk u gjet', 'er');
    return;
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
  openConfirmModal({
    title: 'Fshi Produktin',
    text: 'Produkti "' + p.name + '" do të hiqet nga katalogu.',
    confirmLabel: 'Fshi',
    danger: true,
    onConfirm: function () {
      if (_productService) _productService.deleteProduct(id);
      else {
        S.products = S.products.filter(function (x) { return x.id !== id; });
        _selectedProductIds = _selectedProductIds.filter(function (x) { return x !== id; });
        ensureInventoryRows();
        sv();
        logAction('PRODUCT_DELETE', { productId: id, productName: p.name });
      }
      rProds();
      rInventorySettings();
      if (S.cur) rGrid();
      toast(p.name + ' u fshi');
    }
  });
}


// ─── Modal Management ────────────────────────────────────────────────

var _confirmModalState = null;
var _noteModalOrderId = null;
var _transferModalState = null;
var _mergeModalState = null;

function openConfirmModal(options) {
  _confirmModalState = options || {};
  mOpen('confirm');
}

function doConfirmModal() {
  var state = _confirmModalState;
  mClose();
  if (!state || typeof state.onConfirm !== 'function') return;
  state.onConfirm();
}

function openNoteModal(orderId) {
  _noteModalOrderId = orderId;
  mOpen('note');
}

function saveOrderNote() {
  var o = S.orders.find(function (x) { return x.id === _noteModalOrderId; });
  if (!o) { mClose(); return; }
  o.note = document.getElementById('note-input').value.trim();
  sv();
  mClose();
  rBill();
}

function openTransferModal(cfg) {
  _transferModalState = cfg || {};
  mOpen('transfer');
}

function submitTransferModal() {
  if (!_transferModalState) { mClose(); return; }
  var select = document.getElementById('transfer-owner');
  var value = select ? select.value : '';
  if (!value) { toast('Bëj një zgjedhje', 'er'); return; }
  var tableId = _transferModalState.tableId;
  var mode = _transferModalState.mode || 'owner';
  mClose();
  if (mode === 'table') {
    if (value.charAt(0) === 's') {
      moveTableToSlot(tableId, parseInt(value.slice(1), 10));
    } else {
      moveTableToEmpty(tableId, parseInt(value.slice(1), 10));
    }
  } else {
    changeTableOwner(tableId, value);
  }
}

function openMergeModal(fromTableId, fromTableName, openTables) {
  _mergeModalState = { fromTableId: fromTableId, fromTableName: fromTableName, openTables: openTables.slice() };
  mOpen('merge');
}

function submitMergeModal() {
  if (!_mergeModalState) { mClose(); return; }
  var select = document.getElementById('merge-target');
  var toTableId = select ? parseInt(select.value) : 0;
  if (!toTableId) { toast('Zgjidh tavolinën e synuar', 'er'); return; }
  var fromId = _mergeModalState.fromTableId;
  mClose();
  mergeTable(fromId, toTableId);
}

function mOpen(name) {
  S.mod = name;
  document.querySelectorAll('#mo .modal').forEach(function (m) { m.style.display = 'none'; });
  var target = document.getElementById('m-' + name);
  if (!target) return;
  target.style.display = 'block';
  document.getElementById('mo').classList.add('open');

  if (name === 'tbl') {
    var editId = arguments[1] && arguments[1].editId ? arguments[1].editId : null;
    var editTable = editId ? gT(editId) : null;
    var titleEl = document.getElementById('tbl-modal-title');
    var subEl = document.getElementById('tbl-modal-sub');
    var submitEl = document.getElementById('tbl-modal-submit');
    var nameInput = document.getElementById('in-tn');
    var areaInput = document.getElementById('in-tarea');

    S.tableEditId = editTable ? editTable.id : null;
    titleEl.textContent = editTable ? 'Riemërto Tavolinën' : 'Hap Tavolinë të Re';
    subEl.textContent = editTable
      ? 'Përditëso emrin dhe zonën e tavolinës aktuale.'
      : 'Krijo një tavolinë të re dhe cakto zonën e saj.';
    submitEl.textContent = editTable ? 'Ruaj Tavolinën' : 'Hap Tavolinën';
    nameInput.value = editTable ? (editTable.name || '') : '';
    areaInput.value = editTable ? (editTable.area || 'inside') : 'inside';
  }

  if (name === 'prod') {
    document.getElementById('in-pn').value = '';
    document.getElementById('in-pc').value = '';
    document.getElementById('in-pp').value = '';
    document.getElementById('in-ptrack').checked = true;
  }

  if (name === 'part') {
    var t = gT(S.cur);
    if (t) {
      var tt = tot(t.id), p = paid(t), d = debt(t);
      document.getElementById('piw').innerHTML =
        '<div class="pir"><span>Totali i faturës</span><span>' + f(tt) + '</span></div>' +
        '<div class="pir"><span>Tashmë e paguar</span><span>' + f(p) + '</span></div>' +
        '<div class="pir"><span>Mbetja</span><span>' + f(d) + '</span></div>';
      document.getElementById('in-pa').value = String(toLekAmount(d));
    }
  }

  if (name === 'split') {
    if (typeof prepareSplitByItemsModal === 'function') prepareSplitByItemsModal();
  }

  if (name === 'eod') {
    var op = openT();
    var closedToday = closedTablesSinceLastEod();
    var grossRevenue = dailyRevenue();
    var collectedRevenue = dailyCollectedRevenue();
    var outstandingAmount = dailyOutstandingAmount();
    var productMix = {};
    var openTotal = 0;
    op.forEach(function (t) { openTotal += tot(t.id); });
    closedToday.forEach(function (table) {
      (table.items || []).forEach(function (item) {
        var key = String(item.pid != null ? item.pid : item.name || '');
        if (!productMix[key]) productMix[key] = { name: item.name || 'Artikull', qty: 0, revenue: 0 };
        productMix[key].qty += Number(item.qty || 0);
        productMix[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
      });
    });
    op.forEach(function (table) {
      S.orders.filter(function (order) { return order.tid === table.id; }).forEach(function (item) {
        var key = String(item.pid != null ? item.pid : item.name || '');
        if (!productMix[key]) productMix[key] = { name: item.name || 'Artikull', qty: 0, revenue: 0 };
        productMix[key].qty += Number(item.qty || 0);
        productMix[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
      });
    });
    var productRows = Object.keys(productMix).map(function (key) { return productMix[key]; }).sort(function (a, b) {
      if (b.qty !== a.qty) return b.qty - a.qty;
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return String(a.name || '').localeCompare(String(b.name || ''), 'sq', { sensitivity: 'base' });
    });
    var unpaidCount = getUnpaid().filter(function (u) { return !u.resolved; }).length;
    document.getElementById('eod-summary').innerHTML =
      '<div class="pir"><span>Shifti</span><span>' + shiftLabel() + '</span></div>' +
      '<div class="pir"><span>Tavolina të hapura</span><span>' + op.length + '</span></div>' +
      '<div class="pir"><span>Totali i tavolinave të hapura</span><span>' + f(openTotal) + '</span></div>' +
      '<div class="pir"><span>Tavolina të mbyllura në shift</span><span>' + closedToday.length + '</span></div>' +
      '<div class="pir"><span>Totali i faturuar në shift</span><span>' + f(grossRevenue) + '</span></div>' +
      '<div class="pir"><span>Të arkëtuara në shift</span><span style="color:var(--color-success);font-weight:700">' + f(collectedRevenue) + '</span></div>' +
      '<div class="pir"><span>Në borxh nga tavolinat e mbyllura</span><span style="color:var(--color-danger);font-weight:700">' + f(outstandingAmount) + '</span></div>' +
      '<div class="pir"><span>Fatura pa paguar</span><span style="color:var(--color-danger)">' + unpaidCount + '</span></div>' +
      (productRows.length ? '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--color-border)"><div style="font-size:12px;font-weight:800;margin-bottom:8px">Produktet e shitura ne kete mbyllje</div>' + productRows.map(function (row) {
        return '<div class="pir"><span>' + esc(row.name) + '</span><span>' + row.qty + 'x · ' + f(row.revenue) + '</span></div>';
      }).join('') + '</div>' : '') +
      (op.length > 0 ? '<div style="margin-top:10px;color:var(--color-danger);font-size:12px">Kujdes: ' + op.length + ' tavolina të hapura do mbyllen automatikisht!</div>' : '');
  }

  if (name === 'shift-close') {
    var op = openT();
    var closedToday = closedTablesSinceLastEod();
    var grossRevenue = dailyRevenue();
    var collectedRevenue = dailyCollectedRevenue();
    var outstandingAmount = dailyOutstandingAmount();
    var productMix = {};
    var openTotal = 0;
    op.forEach(function (t) { openTotal += tot(t.id); });
    closedToday.forEach(function (table) {
      (table.items || []).forEach(function (item) {
        var key = String(item.pid != null ? item.pid : item.name || '');
        if (!productMix[key]) productMix[key] = { name: item.name || 'Artikull', qty: 0, revenue: 0 };
        productMix[key].qty += Number(item.qty || 0);
        productMix[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
      });
    });
    op.forEach(function (table) {
      S.orders.filter(function (order) { return order.tid === table.id; }).forEach(function (item) {
        var key = String(item.pid != null ? item.pid : item.name || '');
        if (!productMix[key]) productMix[key] = { name: item.name || 'Artikull', qty: 0, revenue: 0 };
        productMix[key].qty += Number(item.qty || 0);
        productMix[key].revenue += Number(item.qty || 0) * Number(item.price || 0);
      });
    });
    var productRows = Object.keys(productMix).map(function (key) { return productMix[key]; }).sort(function (a, b) {
      if (b.qty !== a.qty) return b.qty - a.qty;
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return String(a.name || '').localeCompare(String(b.name || ''), 'sq', { sensitivity: 'base' });
    });
    var unpaidCount = getUnpaid().filter(function (u) { return !u.resolved; }).length;
    document.getElementById('shift-close-summary').innerHTML =
      '<div class="pir"><span>Turni</span><span>' + shiftLabel() + '</span></div>' +
      '<div class="pir"><span>Tavolina t\u00eb hapura</span><span>' + op.length + '</span></div>' +
      '<div class="pir"><span>Totali i tavolinave t\u00eb hapura</span><span>' + f(openTotal) + '</span></div>' +
      '<div class="pir"><span>Tavolina t\u00eb mbyllura n\u00eb shift</span><span>' + closedToday.length + '</span></div>' +
      '<div class="pir"><span>Totali i faturuar n\u00eb shift</span><span>' + f(grossRevenue) + '</span></div>' +
      '<div class="pir"><span>T\u00eb ark\u00ebtuara n\u00eb shift</span><span style="color:var(--color-success);font-weight:700">' + f(collectedRevenue) + '</span></div>' +
      '<div class="pir"><span>N\u00eb borxh nga tavolinat e mbyllura</span><span style="color:var(--color-danger);font-weight:700">' + f(outstandingAmount) + '</span></div>' +
      '<div class="pir"><span>Fatura pa paguar</span><span style="color:var(--color-danger)">' + unpaidCount + '</span></div>' +
      (productRows.length ? '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--color-border)"><div style="font-size:12px;font-weight:800;margin-bottom:8px">Produktet e shitura ne kete mbyllje</div>' + productRows.map(function (row) {
        return '<div class="pir"><span>' + esc(row.name) + '</span><span>' + row.qty + 'x \u00b7 ' + f(row.revenue) + '</span></div>';
      }).join('') + '</div>' : '') +
      (op.length > 0 ? '<div style="margin-top:10px;color:var(--color-danger);font-size:12px">Kujdes: ' + op.length + ' tavolina t\u00eb hapura do mbyllen automatikisht!</div>' : '');
  }

  if (name === 'confirm') {
    var confirmTitle = document.getElementById('confirm-title');
    var confirmSub = document.getElementById('confirm-sub');
    var confirmCopy = document.getElementById('confirm-copy');
    var confirmCancel = document.getElementById('confirm-cancel');
    var confirmSubmit = document.getElementById('confirm-submit');
    var cfg = _confirmModalState || {};
    confirmTitle.textContent = cfg.title || 'Konfirmo Veprimin';
    confirmSub.textContent = cfg.sub || 'Kontrollo veprimin para se të vazhdosh.';
    confirmCopy.textContent = cfg.text || '';
    confirmCancel.style.display = cfg.hideCancel ? 'none' : '';
    confirmSubmit.textContent = cfg.confirmLabel || 'Vazhdo';
    confirmSubmit.className = cfg.danger ? 'bc bc-danger' : 'bc';
  }

  if (name === 'note') {
    var noteOrder = S.orders.find(function (x) { return x.id === _noteModalOrderId; });
    if (!noteOrder) {
      mClose();
      return;
    }
    document.getElementById('note-sub').textContent = 'Artikulli: ' + noteOrder.name;
    document.getElementById('note-input').value = noteOrder.note || '';
  }

  if (name === 'party') {
    var sel = document.getElementById('party-multiplier-select');
    if (sel && _settings && _settings.partyMode) {
      var cur = String(_settings.partyMode.multiplier || 1.5);
      var opt = sel.querySelector('option[value="' + cur + '"]');
      if (opt) sel.value = cur;
    }
    if (typeof rPartyModeUI === 'function') rPartyModeUI();
  }

  if (name === 'transfer') {
    var transferSelect = document.getElementById('transfer-owner');
    var transferSub = document.getElementById('transfer-sub');
    var transferTitle = document.getElementById('transfer-title');
    var transferLabel = document.getElementById('transfer-select-label');
    var transferBtn = document.getElementById('transfer-submit-btn');
    var transferCfg = _transferModalState || {};
    var transferMode = transferCfg.mode || 'owner';

    if (transferMode === 'table') {
      if (transferTitle) transferTitle.textContent = 'Transfero Tavolinën';
      transferSub.textContent = 'Tavolina "' + (transferCfg.tableName || '') + '" do kalojë tek:';
      if (transferLabel) transferLabel.textContent = 'Destinacioni';
      if (transferBtn) transferBtn.textContent = 'Transfero';
      transferSelect.innerHTML = (transferCfg.tables || []).map(function (t) {
        var areaLabel = (typeof getAreaLabel === 'function') ? getAreaLabel(t.area || 'inside') : (t.area || 'Brenda');
        return '<option value="' + t.id + '">' + esc(areaLabel + ' · ' + t.name) + '</option>';
      }).join('');
    } else {
      if (transferTitle) transferTitle.textContent = 'Ndrysho Kamarierin';
      transferSub.textContent = 'Kamarieri aktual: ' + (transferCfg.currentOwner || DEFAULT_OWNER);
      if (transferLabel) transferLabel.textContent = 'Kamarieri i Ri';
      if (transferBtn) transferBtn.textContent = 'Ndrysho';
      transferSelect.innerHTML = (transferCfg.staff || []).map(function (w) {
        var label = w.name || w.username;
        return '<option value="' + esc(w.username) + '">' + esc(label) + '</option>';
      }).join('');
    }
  }

  if (name === 'merge') {
    var mergeSelect = document.getElementById('merge-target');
    var mergeSub = document.getElementById('merge-sub');
    var mergeCfg = _mergeModalState || { fromTableName: '', openTables: [] };
    mergeSub.textContent = 'Tavolinën “' + (mergeCfg.fromTableName || '') + '” do ta bashkosh me:';
    mergeSelect.innerHTML = (mergeCfg.openTables || []).map(function (t) {
      var areaLabel = (typeof getAreaLabel === 'function') ? getAreaLabel(t.area || 'inside') : (t.area || 'Brenda');
      return '<option value="' + t.id + '">' + esc(areaLabel + ' · ' + t.name) + '</option>';
    }).join('');
  }

  setTimeout(function () {
    var inp = target.querySelector('input, textarea, select, .bc');
    if (inp) inp.focus();
  }, 60);
}

function mClose() {
  document.getElementById('mo').classList.remove('open');
  document.querySelectorAll('#mo .modal').forEach(function (m) { m.style.display = 'none'; });
  S.tableEditId = null;
  S.mod = null;
  _confirmModalState = null;
  _noteModalOrderId = null;
  _transferModalState = null;
  _mergeModalState = null;
}

document.getElementById('mo').addEventListener('click', function (e) {
  if (e.target === this) mClose();
});


// ─── Table & Product Creation ────────────────────────────────────────

function doSaveTable() {
  if (S.tableEditId) {
    doRenameTable();
    return;
  }
  doAddTable();
}

function doAddTable() {
  var nm = document.getElementById('in-tn').value.trim();
  if (!nm) { toast('Shkruaj emrin e tavolinës', 'er'); return; }
  var now = new Date();
  var at = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
  var area = document.getElementById('in-tarea').value || 'inside';
  S.tables.push({ id: S.ntid++, name: nm, open: true, paid: 0, at: at, owner: _currentUser ? _currentUser.username : DEFAULT_OWNER, area: area, capacity: 4 });
  logAction('TABLE_OPEN', { tableId: S.tables[S.tables.length - 1].id, tableName: nm, area: area, owner: _currentUser ? _currentUser.username : DEFAULT_OWNER });
  document.getElementById('in-tn').value = '';
  document.getElementById('in-tarea').value = 'inside';
  sv(); mClose(); rSB(); rDash();
  goTable(S.tables[S.tables.length - 1].id);
  toast(nm + ' u hap', 'ok');
}

function doRenameTable() {
  var t = gT(S.tableEditId);
  if (!t) { mClose(); return; }
  if (!isOwner(t)) { toast('Vetëm pronari ose admini mund ta riemërtojë tavolinën!', 'er'); return; }

  var nm = document.getElementById('in-tn').value.trim();
  var area = document.getElementById('in-tarea').value || 'inside';
  if (!nm) { toast('Shkruaj emrin e tavolinës', 'er'); return; }

  var oldName = t.name;
  var oldArea = t.area || 'inside';
  if (oldName === nm && oldArea === area) {
    toast('Asgjë për të ruajtur', 'er');
    return;
  }

  t.name = nm;
  t.area = area;
  // Sync linked slot name so the map reflects the rename
  if (t.slotId != null && Array.isArray(S.slots)) {
    var sl = S.slots.find(function(s) { return s.id === t.slotId; });
    if (sl) { sl.name = nm; saveSlotsLocal(); }
  }
  logAction('TABLE_RENAME', {
    day: isoDay(),
    tableId: t.id,
    from: oldName,
    to: nm,
    fromArea: oldArea,
    toArea: area,
    owner: t.owner || DEFAULT_OWNER
  });
  sv();
  mClose();
  goTable(t.id);
  toast(oldName !== nm ? ('"' + oldName + '" u bë "' + nm + '"') : 'Tavolina u përditësua', 'ok');
}

function doAddProd() {
  var nm = document.getElementById('in-pn').value.trim();
  var ct = document.getElementById('in-pc').value.trim() || 'Tjetër';
  var pr = parseLekInput(document.getElementById('in-pp').value);
  var ppRaw = document.getElementById('in-ppp').value;
  var pp = ppRaw ? parseLekInput(ppRaw) : 0;
  var trackInventory = !!document.getElementById('in-ptrack').checked;
  if (!nm) { toast('Shkruaj emrin e produktit', 'er'); return; }
  if (!pr || pr <= 0) { toast('Shkruaj një çmim të vlefshëm', 'er'); return; }
  if (_productService) {
    var created = _productService.addProduct(nm, ct, pr, trackInventory, pp > 0 ? pp : 0);
    if (!created) {
      toast('Produkti nuk u krijua', 'er');
      return;
    }
  } else {
    var prod = { id: S.npid++, name: nm, cat: ct, price: pr, trackInventory: trackInventory };
    if (pp > 0) prod.partyPrice = pp;
    S.products.push(prod);
    ensureInventoryRows();
    sv();
    logAction('PRODUCT_CREATE', { productId: S.products[S.products.length - 1].id, productName: nm, category: ct, price: pr, trackInventory: trackInventory });
  }
  document.getElementById('in-pn').value = '';
  document.getElementById('in-pc').value = '';
  document.getElementById('in-pp').value = '';
  document.getElementById('in-ppp').value = '';
  document.getElementById('in-ptrack').checked = true;
  mClose(); rProds();
  rInventorySettings();
  if (S.cur) rGrid();
  toast(nm + ' u shtua', 'ok');
}


// ─── Print Bill ──────────────────────────────────────────────────────

var _dailyBillQuotes = [
  'Faleminderit qe na zgjodhet sot.',
  'Shije e mire, humor i mire, dite e mire.',
  'Cdo filxhan ka historine e vet.',
  'Miqte dhe kafja gjithmone shkojne bashke.',
  'Ju urojme nje dite te embel dhe te qete.',
  'Kthehuni perseri per nje shije edhe me te mire.',
  'Cilesia ndihet ne cdo gllenjke.'
];

function _billQuoteForDay(day) {
  var key = String(day || isoDay(new Date()));
  var seed = 0;
  for (var i = 0; i < key.length; i++) seed += key.charCodeAt(i) * (i + 3);
  return _dailyBillQuotes[seed % _dailyBillQuotes.length];
}

function _billAmount(value) {
  var n = Math.round(Number(value || 0));
  try { return n.toLocaleString('sq-AL'); }
  catch (e) { return String(n); }
}

function _billPaymentLabel(value) {
  var method = String(value || 'cash').toLowerCase();
  if (method === 'pos' || method === 'card') return 'CARD';
  if (method === 'account') return 'ACCOUNT';
  if (method === 'check') return 'CHECK';
  if (method === 'other') return 'OTHER';
  return 'CASH';
}

function _billWaiterName(waiterUser) {
  var user = waiterUser || (_currentUser ? _currentUser.username : Roles.ADMIN);
  var waiterObj = _waiters.find(function (w) { return w.username === user; });
  return waiterObj ? (waiterObj.name || waiterObj.username) : (_currentUser ? _currentUser.name : 'Admin');
}

function _ensureTableBillNumber(table) {
  if (!table) return S.nbid++;
  if (!table.billNo) {
    table.billNo = S.nbid++;
    sv();
  }
  return table.billNo;
}

function _buildPrintableBillHtml(model) {
  var quote = _billQuoteForDay(model.day);
  var html = '<!DOCTYPE html><html><head><title>Fatura #' + model.billNo + '</title>' +
    '<style>' +
    '@page{size:72mm auto;margin:0 !important}' +
    'html,body{width:72mm;max-width:72mm;margin:0 auto;padding:0;background:#fff;color:#141414;font-family:"Avenir Next","Segoe UI",Arial,sans-serif;font-size:13px}' +
    'body{print-color-adjust:exact;-webkit-print-color-adjust:exact}' +
    '.sheet{width:72mm;max-width:72mm;margin:0 auto;padding:8px 6px 10px;box-sizing:border-box}' +
    '.bill-chip{display:inline-block;padding:4px 10px;border-radius:999px;background:#111;color:#fff;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}' +
    '.bar-name{font-size:22px;line-height:1.05;font-weight:900;letter-spacing:.02em;text-align:center;margin:0 0 4px}' +
    '.bill-sub{font-size:11px;color:#5f5f5f;text-align:center;margin:0 0 10px}' +
    '.meta{display:grid;grid-template-columns:1fr 1fr;gap:7px 10px;margin-bottom:12px;font-size:12px}' +
    '.meta-box{border:1px solid #e7e2d8;border-radius:12px;padding:7px 8px;background:linear-gradient(180deg,#fbfaf7 0%,#f4efe8 100%)}' +
    '.meta-label{display:block;color:#7a746c;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin-bottom:3px}' +
    '.meta-value{display:block;font-size:12px;font-weight:700;color:#111}' +
    '.bill-table{width:100%;border-collapse:collapse;margin:8px 0 12px;table-layout:fixed}' +
    '.bill-table th{padding:0 0 8px;border-bottom:2px solid #161616;font-size:10px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#525252}' +
    '.bill-table td{padding:7px 0;border-bottom:1px solid #ece7df;font-size:13px;vertical-align:top}' +
    '.bill-col-item{width:52%;text-align:left;padding-right:6px;word-break:break-word;font-weight:800}' +
    '.bill-col-price{width:18%;text-align:right;white-space:nowrap}' +
    '.bill-col-total{width:30%;text-align:right;font-weight:900;white-space:nowrap}' +
    '.bill-note{display:block;margin-top:3px;font-size:10px;color:#7a746c;font-style:italic;font-weight:500}' +
    '.totals{border:1px solid #e7e2d8;border-radius:14px;padding:8px 10px;background:linear-gradient(180deg,#fbfaf7 0%,#f4efe8 100%)}' +
    '.total-row{display:flex;justify-content:space-between;gap:10px;padding:4px 0;font-size:13px}' +
    '.total-row strong{font-size:17px;letter-spacing:.01em}' +
    '.total-row.muted{color:#666;font-size:12px}' +
    '.quote{margin-top:12px;padding-top:10px;border-top:1px dashed #cfc7bc;text-align:center;font-size:11px;color:#5f574d;line-height:1.45}' +
    '@media print{html,body{width:72mm !important;max-width:72mm !important} .sheet{width:72mm !important;max-width:72mm !important}}' +
    '</style></head><body><div class="sheet">';
  if (model.reprintLabel) html += '<div class="bill-chip">' + esc(model.reprintLabel) + '</div>';
  html += '<div class="bar-name">' + esc(model.barName) + '</div>';
  html += '<div class="bill-sub">Fatura #' + esc(String(model.billNo)) + '</div>';
  html += '<div class="meta">' +
    '<div class="meta-box"><span class="meta-label">Data</span><span class="meta-value">' + esc(model.timestampText) + '</span></div>' +
    '<div class="meta-box"><span class="meta-label">Tavolina</span><span class="meta-value">' + esc(model.tableName) + '</span></div>' +
    '<div class="meta-box"><span class="meta-label">Kamarieri</span><span class="meta-value">' + esc(model.waiterName) + '</span></div>' +
    '<div class="meta-box"><span class="meta-label">Pagesa</span><span class="meta-value">' + esc(model.methodLabel) + '</span></div>' +
    '</div>';
  html += '<table class="bill-table"><thead><tr>' +
    '<th class="bill-col-item">Produkti</th>' +
    '<th class="bill-col-price">Cmimi</th>' +
    '<th class="bill-col-total">Totali</th>' +
    '</tr></thead><tbody>';
  (model.items || []).forEach(function (item) {
    var lineTotal = Math.round(Number(item.lineTotal != null ? item.lineTotal : ((item.qty || 0) * (item.price || item.unitPriceLek || 0))));
    var unitPrice = Math.round(Number(item.price != null ? item.price : item.unitPriceLek || 0));
    html += '<tr>' +
      '<td class="bill-col-item">' + esc(String(item.qty || 0) + 'x ' + (item.name || '-')) +
        (item.note ? '<span class="bill-note">' + esc(item.note) + '</span>' : '') +
      '</td>' +
      '<td class="bill-col-price">' + _billAmount(unitPrice) + '</td>' +
      '<td class="bill-col-total">' + _billAmount(lineTotal) + '</td>' +
      '</tr>';
  });
  html += '</tbody></table>';
  html += '<div class="totals">' +
    '<div class="total-row"><span>Totali per pagese</span><strong>' + _billAmount(model.total) + ' LEK</strong></div>' +
    '<div class="total-row muted"><span>Paguar</span><span>' + _billAmount(model.paid) + ' LEK</span></div>' +
    '<div class="total-row muted"><span>Mbetja</span><span>' + _billAmount(model.remaining) + ' LEK</span></div>' +
    '</div>';
  html += '<div class="quote">' + esc(quote) + '<br>' + esc(model.barName) + '</div>';
  html += '</div></body></html>';
  return html;
}

function _printA4Html(html) {
  var existingFrame = document.getElementById('_print-frame');
  if (existingFrame) existingFrame.parentNode.removeChild(existingFrame);
  var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var iframe = document.createElement('iframe');
  iframe.id = '_print-frame';
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:800px;height:1px;border:none;visibility:hidden';
  document.body.appendChild(iframe);
  iframe.onload = function () {
    try {
      iframe.style.visibility = 'visible';
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      toast('Gabim gjatë printimit', 'er');
    }
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 2000);
  };
  iframe.src = url;
}

function _printBillHtml(html) {
  var existingFrame = document.getElementById('_print-frame');
  if (existingFrame) existingFrame.parentNode.removeChild(existingFrame);
  var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var iframe = document.createElement('iframe');
  iframe.id = '_print-frame';
  // Use real 72mm width so scrollHeight measurement is accurate, keep off-screen
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:272px;height:1px;border:none;visibility:hidden';
  document.body.appendChild(iframe);
  iframe.onload = function () {
    try {
      var doc = iframe.contentDocument;
      // Measure real rendered height at 72mm (≈272px) width
      var sheet = doc.querySelector('.sheet') || doc.body;
      var contentH = sheet.scrollHeight || doc.body.scrollHeight;
      var sizeStyle = doc.createElement('style');
      sizeStyle.textContent = '@page{size:72mm ' + (contentH + 4) + 'px !important;margin:0 !important}';
      doc.head.appendChild(sizeStyle);
      doc.title = '';
      iframe.style.visibility = 'visible';
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      toast('Gabim gjatë printimit të faturës', 'er');
    }
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 2000);
  };
  iframe.src = url;
}

function _buildCurrentBillPrintModel(table) {
  var now = new Date();
  var paidAmount = paid(table);
  var totalAmount = tot(table.id);
  return {
    billNo: _ensureTableBillNumber(table),
    day: isoDay(now),
    barName: typeof getBarName === 'function' ? getBarName() : 'RED CORNER',
    tableName: table.name,
    timestampText: now.toLocaleString(),
    waiterName: _billWaiterName(table.owner),
    methodLabel: _billPaymentLabel(table.payMethod),
    total: totalAmount,
    paid: paidAmount,
    remaining: Math.max(0, totalAmount - paidAmount),
    items: S.orders.filter(function (o) { return o.tid === table.id; }).map(function (o) {
      return {
        name: o.name,
        qty: o.qty,
        price: o.price,
        lineTotal: (o.qty || 0) * (o.price || 0),
        note: o.note || ''
      };
    })
  };
}

function _findArchiveBill(day, timestamp) {
  var archive = getArchive();
  var list = (archive && archive[day]) || [];
  return list.find(function (entry) {
    return Number(entry.timestamp || 0) === Number(timestamp || 0);
  }) || null;
}

function printArchiveBill(day, timestamp) {
  var entry = _findArchiveBill(day, timestamp);
  if (!entry) {
    toast('Fatura nuk u gjet në arkivë', 'er');
    return;
  }
  var totalAmount = Number(entry.total || 0);
  var paidAmount = Number(entry.paid || 0);
  var remainingAmount = entry.remaining != null ? Number(entry.remaining || 0) : Math.max(0, totalAmount - paidAmount);
  var html = _buildPrintableBillHtml({
    billNo: entry.billNo || ('A-' + String(entry.timestamp || '')),
    day: day,
    reprintLabel: 'Kopje nga Arkiva',
    barName: typeof getBarName === 'function' ? getBarName() : 'RED CORNER',
    tableName: entry.table || '-',
    timestampText: entry.closedAt || day,
    waiterName: _billWaiterName(entry.owner),
    methodLabel: _billPaymentLabel(entry.payMethod),
    total: totalAmount,
    paid: paidAmount,
    remaining: remainingAmount,
    items: (entry.items || []).map(function (item) {
      return {
        name: item.name,
        qty: item.qty,
        price: item.price,
        lineTotal: (item.qty || 0) * (item.price || 0),
        note: item.note || ''
      };
    })
  });
  _printBillHtml(html);
}

function _doPrintBill(sendToPortal) {
  var t = gT(S.cur);
  if (!t) return;
  var html = _buildPrintableBillHtml(_buildCurrentBillPrintModel(t));
  _printBillHtml(html);

  if (sendToPortal) {
    // TODO: implement self-care portal send
    // sendBillToPortal({ billNo: t.billNo, table: t, items: S.orders.filter(function (o) { return o.tid === t.id; }), barName: getBarName() });
    toast('Fatura u dërgua në portal (ardhshëm)', 'ok');
  }
}

function printBill()         { _doPrintBill(false); }
function printBillPortal()   { _doPrintBill(true);  }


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
