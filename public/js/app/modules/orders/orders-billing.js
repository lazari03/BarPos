// ─── Render: Product Grid (Table View) ──────────────────────────────

var _pCat = null;

function setPCat(cat) {
  _pCat = cat;
  rGrid();
}

function rGrid() {
  var q = searchText(document.getElementById('psearch').value);

  // Gather unique categories from all products
  var allCats = [];
  S.products.forEach(function (p) {
    var c = (p && p.cat) || 'Tjetër';
    if (allCats.indexOf(c) === -1) allCats.push(c);
  });
  allCats.sort(function (a, b) { return a.localeCompare(b, 'sq', { sensitivity: 'base' }); });

  // Render category chips
  var catsEl = document.getElementById('pcats');
  if (catsEl) {
    if (allCats.length > 1) {
      catsEl.innerHTML =
        '<button class="pcat-chip' + (_pCat === null ? ' active' : '') + '" onclick="setPCat(null)">Të gjitha</button>' +
        allCats.map(function (c) {
          return '<button class="pcat-chip' + (_pCat === c ? ' active' : '') + '" onclick="setPCat(' + JSON.stringify(c).replace(/"/g, '&quot;') + ')">' + esc(c) + '</button>';
        }).join('');
      catsEl.style.display = '';
    } else {
      catsEl.innerHTML = '';
      catsEl.style.display = 'none';
    }
  }

  var ps = S.products.filter(function (p) {
    var hay = searchText((p && p.name) || '') + ' ' + searchText((p && p.cat) || '');
    if (q && hay.indexOf(q) < 0) return false;
    if (_pCat !== null && ((p && p.cat) || 'Tjetër') !== _pCat) return false;
    return true;
  }).slice().sort(function (a, b) {
    return String(a && a.name || '').localeCompare(
      String(b && b.name || ''),
      'sq',
      { sensitivity: 'base' }
    );
  });
  var el = document.getElementById('pgrid');
  if (ps.length === 0) {
    el.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:var(--color-text-dim);font-size:12px">Asnjë produkt nuk u gjet</div>';
    return;
  }
  el.innerHTML = ps.map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var tracked = productTracksInventory(p);
    var out = isInventoryEnabled() && tracked && stock <= 0;
    var low = isInventoryEnabled() && tracked && stock > 0 && min > 0 && stock <= min;
    return '<button class="pb' + (out ? ' out-stock' : '') + (low ? ' low-stock' : '') + '" ' + (out ? 'disabled' : '') + ' onclick="addItem(' + p.id + ')">' +
      '<div class="pn">' + esc(p.name) + '</div>' +
      '<div class="pc">' + esc(p.cat) + (tracked ? (out ? ' · Pa stok' : (low ? ' · Stok i ulët' : '')) : ' · Pa inventar') + '</div>' +
      '<div class="pp">' + f(p.price) + '</div></button>';
  }).join('');
}

// ─── Order Management ────────────────────────────────────────────────

function addItem(pid) {
  if (!S.cur) return;
  var t = gT(S.cur);
  if (!isOwner(t)) { toast('Vetëm pronari i tavolinës mund të shtojë artikuj!', 'er'); return; }
  var p = S.products.find(function (x) { return x.id === pid; });
  if (!p) return;
  if (isInventoryEnabled() && productTracksInventory(p) && getStockQty(pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  if (paid(t) > 0) _ensureExactPaymentMap(S.cur);
  _doAddItem(pid, p.price);
}

function _doAddItem(pid, chargedPrice) {
  if (!S.cur) return;
  var t = gT(S.cur);
  var p = S.products.find(function (x) { return x.id === pid; });
  if (!p) return;
  var ex = S.orders.find(function (o) { return o.tid === S.cur && o.pid === pid && !o.note && o.price === chargedPrice; });
  if (ex) {
    ex.qty++;
  } else {
    S.orders.push({
      id: S.noid++,
      tid: S.cur,
      pid: pid,
      name: p.name,
      price: chargedPrice,
      basePrice: p.price,
      qty: 1,
      note: '',
      paidAmount: 0
    });
  }
  var t = gT(S.cur);
  logAction('ADD_ITEM', { day: isoDay(), tableId: S.cur, tableName: t ? t.name : '', product: p.name, qty: 1, price: p.price });

  if (isInventoryEnabled() && productTracksInventory(p)) {
    if (_inventoryService) _inventoryService.applyQtyDelta(pid, 1);
    else {
      var inv = getInventory();
      var row = inv.find(function (r) { return r.pid === pid; });
      if (row) {
        row.qty = Math.max(0, Number(row.qty || 0) - 1);
        row.updatedAt = dtStamp();
        setInventory(inv);
      }
    }
  }

  _syncTablePaidFromItems(S.cur);
  _clearPendingSplitPayment();
  sv();
  rBill();
  rSB();
  rGrid();
  toast(p.name + ' u shtua', 'ok');
}

var _inventoryViewState = { query: '', filter: 'all' };
var _splitItemSelection = {};
var _pendingSplitPayment = null;

function _orderLineTotal(order) {
  return Math.max(0, Number(order && order.qty || 0)) *
    Math.max(0, Number(order && order.price || 0));
}

function _storedPaidAmount(order) {
  return Math.max(0, Math.min(
    _orderLineTotal(order),
    Number(order && order.paidAmount || 0)
  ));
}

function _setStoredPaidAmount(order, amount) {
  if (!order) return 0;
  order.paidAmount = Math.max(0, Math.min(
    _orderLineTotal(order),
    Number(amount || 0)
  ));
  return order.paidAmount;
}

function _tableOrders(tableId) {
  return S.orders.filter(function (o) { return o.tid === tableId; });
}

function _clearPendingSplitPayment() {
  _pendingSplitPayment = null;
}

function _ensureExactPaymentMap(tableId) {
  var table = gT(tableId);
  var orders = _tableOrders(tableId);
  var byId = {};
  if (!table) return orders;

  orders.forEach(function (order) {
    byId[String(order.id)] = order;
  });

  paymentRows(orders, paid(table)).forEach(function (row) {
    _setStoredPaidAmount(byId[String(row.id)], row.paidAmount);
  });

  return orders;
}

function _syncTablePaidFromItems(tableId) {
  var table = gT(tableId);
  if (!table) return 0;
  table.paid = Math.min(tot(tableId), _tableOrders(tableId).reduce(
    function (sum, order) {
      return sum + _storedPaidAmount(order);
    },
    0
  ));
  return table.paid;
}

function _allocatableSplitQty(orderId) {
  var table = gT(S.cur);
  var row;
  var price;
  if (!table) return 0;
  row = paymentRows(_tableOrders(table.id), paid(table)).find(function (item) {
    return item.id === orderId;
  });
  if (!row) return 0;
  price = Math.max(0, Number(row.price || 0));
  if (price <= 0) return Math.max(0, Number(row.qty || 0));
  return Math.max(0, Math.min(
    Number(row.qty || 0),
    Math.floor((Number(row.unpaidAmount || 0) / price) + 0.0001)
  ));
}

function _applyGreedyPaymentAmount(tableId, amount) {
  var left = Math.max(0, Number(amount || 0));

  _ensureExactPaymentMap(tableId).forEach(function (order) {
    var unpaid;
    var add;
    if (left <= 0) return;
    unpaid = Math.max(0, _orderLineTotal(order) - _storedPaidAmount(order));
    add = Math.min(unpaid, left);
    if (add <= 0) return;
    _setStoredPaidAmount(order, _storedPaidAmount(order) + add);
    left = Math.max(0, left - add);
  });

  return Math.max(0, Number(amount || 0) - left);
}

function _applySplitPaymentAmount(tableId, selection) {
  var orders = _ensureExactPaymentMap(tableId);
  var byId = {};
  var applied = 0;

  orders.forEach(function (order) {
    byId[String(order.id)] = order;
  });

  Object.keys(selection || {}).forEach(function (id) {
    var order = byId[String(id)];
    var price;
    var maxQty;
    var qty;
    var addAmount;
    if (!order) return;
    price = Math.max(0, Number(order.price || 0));
    if (price <= 0) return;
    maxQty = Math.max(0, Math.floor(
      (Math.max(0, _orderLineTotal(order) - _storedPaidAmount(order)) / price) +
      0.0001
    ));
    qty = Math.max(0, Math.min(maxQty, Number(selection[id] || 0)));
    addAmount = qty * price;
    if (addAmount <= 0) return;
    _setStoredPaidAmount(order, _storedPaidAmount(order) + addAmount);
    applied += addAmount;
  });

  return applied;
}

function _snapshotTableItems(tableId) {
  var table = gT(tableId);
  return paymentRows(_tableOrders(tableId), table ? paid(table) : 0).map(
    function (row) {
      return {
        id: row.id,
        pid: row.pid,
        name: row.name,
        price: row.price,
        qty: row.qty,
        note: row.note || '',
        paidAmount: Math.max(0, Number(row.paidAmount || 0))
      };
    }
  );
}

function toggleInventoryEnabled() {
  if (_inventoryService) {
    var enabled = _inventoryService.toggleEnabled();
    logAction('INVENTORY_TOGGLE', { enabled: enabled });
    rInventorySettings();
    if (S.cur) rGrid();
    toast(enabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua', 'ok');
    return;
  }
  _settings.inventoryEnabled = !_settings.inventoryEnabled;
  ensureInventoryRows();
  saveToFile();
  logAction('INVENTORY_TOGGLE', { enabled: _settings.inventoryEnabled });
  rInventorySettings();
  if (S.cur) rGrid();
  toast(_settings.inventoryEnabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua', 'ok');
}

function updateInventoryQty(pid, value) {
  _updateInvField(pid, 'qty', value);
}

function updateInventoryMinQty(pid, value) {
  _updateInvField(pid, 'minQty', value);
}

function setInventorySearch(value) {
  _inventoryViewState.query = String(value || '');
  rInventoryPage();
}

function setInventoryFilter(value) {
  _inventoryViewState.filter = value || 'all';
  rInventoryPage();
}

function clearInventoryFilters() {
  _inventoryViewState.query = '';
  _inventoryViewState.filter = 'all';
  var search = document.getElementById('inventory-search');
  var filter = document.getElementById('inventory-filter');
  if (search) search.value = '';
  if (filter) filter.value = 'all';
  rInventoryPage();
}

function adjustInventoryQty(pid, delta) {
  updateInventoryQty(pid, Math.max(0, getStockQty(pid) + Number(delta || 0)));
}

function quickSetInventoryQty(pid, value) {
  updateInventoryQty(pid, Math.max(0, Number(value || 0)));
}

function quickSetInventoryMinQty(pid, value) {
  updateInventoryMinQty(pid, Math.max(0, Number(value || 0)));
}

function _applyInventoryRestock(pid, amount) {
  var add = parseFloat(amount);
  if (!add || add <= 0) {
    toast('Shkruaj një sasi të vlefshme', 'er');
    return false;
  }
  var product = S.products.find(function (p) { return p.id === pid; });
  var nextQty = Math.max(0, getStockQty(pid) + add);
  updateInventoryQty(pid, nextQty);
  logAction('INVENTORY_RESTOCK', {
    productId: pid,
    productName: product ? product.name : '',
    added: add,
    newQty: nextQty
  });
  toast((product ? product.name : 'Produkti') + ' u rimbush', 'ok');
  return true;
}

function restockInventoryItem(pid) {
  var input = document.getElementById('inventory-restock-' + pid);
  if (!input) return;
  if (_applyInventoryRestock(pid, input.value)) input.value = '';
}

function quickRestockInventory(pid, amount) {
  _applyInventoryRestock(pid, amount);
}

function _updateInvField(pid, field, value) {
  if (_inventoryService) {
    field === 'qty' ? _inventoryService.updateQty(pid, value) : _inventoryService.updateMinQty(pid, value);
    if (S.cur) rGrid();
    rInventorySettings();
    return;
  }
  var v = parseFloat(value);
  if (isNaN(v) || v < 0) v = 0;
  var inv = getInventory();
  var row = inv.find(function (r) { return r.pid === pid; });
  if (!row) {
    row = { pid: pid, qty: 0, minQty: 0, updatedAt: dtStamp() };
    row[field] = v;
    inv.push(row);
  } else {
    row[field] = v;
    row.updatedAt = dtStamp();
  }
  setInventory(inv);
  var product = S.products.find(function (p) { return p.id === pid; });
  logAction('INVENTORY_UPDATE', {
    productId: pid,
    productName: product ? product.name : '',
    field: field,
    value: v
  });
  if (S.cur) rGrid();
  rInventorySettings();
}

function _inventoryStatusMeta(stock, min) {
  if (stock <= 0) return { key: 'out', label: 'Pa stok', className: 'inventory-status-out', rank: 0 };
  if (min > 0 && stock <= min) return { key: 'low', label: 'Stok i ulët', className: 'inventory-status-low', rank: 1 };
  return { key: 'ok', label: 'Në rregull', className: 'inventory-status-ok', rank: 2 };
}

function _inventorySkippedMeta() {
  return { key: 'skip', label: 'Pa inventar', className: 'inventory-status-skip', rank: 3 };
}

function _getInventoryOverviewStats() {
  ensureInventoryRows();
  var stats = { total: 0, skipped: 0, out: 0, low: 0, ok: 0 };
  S.products.forEach(function (p) {
    if (!productTracksInventory(p)) {
      stats.skipped++;
      return;
    }
    stats.total++;
    var meta = _inventoryStatusMeta(getStockQty(p.id), getStockMinQty(p.id));
    stats[meta.key]++;
  });
  return stats;
}

function _renderInventoryOverview(enabled) {
  var el = document.getElementById('inventory-overview');
  if (!el) return;
  var stats = _getInventoryOverviewStats();
  el.innerHTML =
    '<div class="inventory-stat">' +
      '<div class="inventory-stat-value">' + (enabled ? 'Aktiv' : 'Joaktiv') + '</div>' +
      '<div class="inventory-stat-label">Gjendja</div>' +
    '</div>' +
    '<div class="inventory-stat">' +
      '<div class="inventory-stat-value">' + stats.total + '</div>' +
      '<div class="inventory-stat-label">Me inventar</div>' +
    '</div>' +
    '<div class="inventory-stat warn">' +
      '<div class="inventory-stat-value">' + stats.low + '</div>' +
      '<div class="inventory-stat-label">Stok i ulët</div>' +
    '</div>' +
    '<div class="inventory-stat danger">' +
      '<div class="inventory-stat-value">' + stats.out + '</div>' +
      '<div class="inventory-stat-label">Pa stok</div>' +
    '</div>';
}

function _renderInventorySummary(enabled) {
  var pageBtn = document.getElementById('inv-page-toggle-btn');
  var note = document.getElementById('inventory-note');
  var statsEl = document.getElementById('inventory-summary-stats');

  if (pageBtn) pageBtn.textContent = enabled ? 'Çaktivizo Inventarin' : 'Aktivizo Inventarin';
  if (note) {
    note.textContent = enabled
      ? 'Inventari aktiv. Produktet me stok 0 bllokohen automatikisht.'
      : 'Inventari joaktiv. Hape faqen e inventarit për të përgatitur stokun.';
  }

  if (!statsEl) return;
  var stats = _getInventoryOverviewStats();
  statsEl.innerHTML =
    '<span class="inventory-summary-chip">' + stats.total + ' me inventar</span>' +
    '<span class="inventory-summary-chip">' + stats.skipped + ' pa inventar</span>' +
    '<span class="inventory-summary-chip warn">' + stats.low + ' stok i ulët</span>' +
    '<span class="inventory-summary-chip danger">' + stats.out + ' pa stok</span>';
}

function _getInventoryRows() {
  ensureInventoryRows();
  var query = searchText(_inventoryViewState.query);
  var filter = _inventoryViewState.filter || 'all';

  return S.products.map(function (p) {
    var tracked = productTracksInventory(p);
    var stock = tracked ? getStockQty(p.id) : null;
    var min = tracked ? getStockMinQty(p.id) : null;
    var row = tracked ? (getInventory().find(function (x) { return x.pid === p.id; }) || null) : null;
    var status = tracked ? _inventoryStatusMeta(stock, min) : _inventorySkippedMeta();
    return {
      product: p,
      tracked: tracked,
      stock: stock,
      min: min,
      status: status,
      updatedAt: row && row.updatedAt ? row.updatedAt : ''
    };
  }).filter(function (row) {
    if (query) {
      var hay = searchText(row.product.name) + ' ' + searchText(row.product.cat);
      if (hay.indexOf(query) === -1) return false;
    }
    if (filter === 'out') return row.status.key === 'out';
    if (filter === 'low') return row.status.key === 'low';
    if (filter === 'ok') return row.status.key === 'ok';
    return true;
  }).sort(function (a, b) {
    return a.product.name.localeCompare(
      b.product.name,
      'sq',
      { sensitivity: 'base' }
    );
  });
}

function _getLowInventoryRows() {
  ensureInventoryRows();
  return S.products.filter(function (p) {
    return productTracksInventory(p);
  }).map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var row = getInventory().find(function (x) { return x.pid === p.id; }) || null;
    return {
      product: p,
      stock: stock,
      min: min,
      status: _inventoryStatusMeta(stock, min),
      updatedAt: row && row.updatedAt ? row.updatedAt : ''
    };
  }).filter(function (row) {
    return row.status.key === 'out' || row.status.key === 'low';
  }).sort(function (a, b) {
    return a.product.name.localeCompare(
      b.product.name,
      'sq',
      { sensitivity: 'base' }
    );
  });
}

function _renderLowInventoryPanel(lowRows) {
  var el = document.getElementById('inventory-low-list');
  if (!el) return;
  if (!lowRows.length) {
    el.innerHTML = '<div class="inventory-empty">Asnjë produkt nuk ka stok të ulët.</div>';
    return;
  }

  el.innerHTML = lowRows.map(function (row) {
    var p = row.product;
    return '<div class="inventory-low-card ' + row.status.className + '">' +
      '<div class="inventory-low-top">' +
        '<div>' +
          '<div class="inventory-low-name">' + esc(p.name) + '</div>' +
          '<div class="inventory-low-meta">Stok ' + row.stock + ' · Min ' + row.min + '</div>' +
        '</div>' +
        '<span class="inventory-status-pill ' + row.status.className + '">' + row.status.label + '</span>' +
      '</div>' +
      '<div class="inventory-low-actions">' +
        '<input type="number" min="1" step="1" id="inventory-restock-' + p.id + '" placeholder="Sasia">' +
        '<button type="button" class="toolbtn" onclick="restockInventoryItem(' + p.id + ')">Rimbush</button>' +
      '</div>' +
      '<div class="inventory-chip-row">' +
        '<button type="button" class="inventory-chip" onclick="quickRestockInventory(' + p.id + ', 6)">+6</button>' +
        '<button type="button" class="inventory-chip" onclick="quickRestockInventory(' + p.id + ', 12)">+12</button>' +
        '<button type="button" class="inventory-chip" onclick="quickRestockInventory(' + p.id + ', 24)">+24</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function prepareSplitByItemsModal() {
  var t = gT(S.cur);
  if (!t) return;
  _ensureExactPaymentMap(t.id);
  _splitItemSelection = {};
  _clearPendingSplitPayment();
  _tableOrders(t.id).forEach(function (o) {
    _splitItemSelection[o.id] = 0;
  });
  rSplitByItems();
}

function setSplitItemQty(orderId, value) {
  var order = _tableOrders(S.cur).find(function (o) { return o.id === orderId; });
  var maxQty;
  if (!order) return;
  maxQty = _allocatableSplitQty(orderId);
  var next = parseInt(value, 10);
  if (isNaN(next)) next = 0;
  _splitItemSelection[orderId] = Math.max(0, Math.min(maxQty, next));
  rSplitByItems();
}

function adjustSplitItemQty(orderId, delta) {
  var current = Number(_splitItemSelection[orderId] || 0);
  setSplitItemQty(orderId, current + Number(delta || 0));
}

function clearSplitSelection() {
  Object.keys(_splitItemSelection).forEach(function (id) {
    _splitItemSelection[id] = 0;
  });
  rSplitByItems();
}

function _getSplitSelectionTotals() {
  var t = gT(S.cur);
  if (!t) return { selected: 0, remaining: 0, debtRemaining: 0, count: 0 };
  var selected = 0;
  var count = 0;
  S.orders.filter(function (o) { return o.tid === t.id; }).forEach(function (o) {
    var qty = Number(_splitItemSelection[o.id] || 0);
    if (qty > 0) {
      selected += qty * Number(o.price || 0);
      count += qty;
    }
  });
  var total = tot(t.id);
  return {
    selected: selected,
    remaining: Math.max(0, total - selected),
    debtRemaining: Math.max(0, debt(t) - selected),
    count: count
  };
}

function rSplitByItems() {
  var t = gT(S.cur);
  var infoEl = document.getElementById('split-info');
  var itemsEl = document.getElementById('split-items');
  var resultEl = document.getElementById('split-result');
  if (!t || !infoEl || !itemsEl || !resultEl) return;

  var total = tot(t.id);
  var currentPaid = paid(t);
  var currentDebt = debt(t);
  var items = paymentRows(_tableOrders(t.id), currentPaid);

  infoEl.innerHTML =
    '<div class="pir"><span>Totali i faturës</span><span>' + f(total) + '</span></div>' +
    '<div class="pir"><span>Paguar</span><span>' + f(currentPaid) + '</span></div>' +
    '<div class="pir"><span>Mbetja</span><span>' + f(currentDebt) + '</span></div>';

  if (!items.length) {
    itemsEl.innerHTML = '<div class="inventory-empty">Asnjë artikull për ndarje.</div>';
    resultEl.innerHTML = '';
    return;
  }

  itemsEl.innerHTML = items.map(function (o) {
    var maxQty = _allocatableSplitQty(o.id);
    var selectedQty = Math.max(0, Math.min(
      maxQty,
      Number(_splitItemSelection[o.id] || 0)
    ));
    var payMeta = '';
    var note = o.note ? '<div class="split-item-note">' + esc(o.note) + '</div>' : '';
    _splitItemSelection[o.id] = selectedQty;
    if (o.paidAmount > 0 || o.unpaidAmount > 0) {
      payMeta = '<div class="split-item-note">' +
        'Paguar ' + f(o.paidAmount || 0) +
        ' · Pa paguar ' + f(o.unpaidAmount || 0) +
        '</div>';
    }
    return '<div class="split-item-row">' +
      '<div class="split-item-main">' +
        '<div class="split-item-name">' + esc(o.name) + note + '</div>' +
        '<div class="split-item-meta">' +
          o.qty + ' x ' + f(o.price) +
          ' · Totali ' + f(o.qty * o.price) +
          ' · Zgjedh max ' + maxQty +
        '</div>' +
        payMeta +
      '</div>' +
      '<div class="split-item-controls">' +
        '<button type="button" class="inventory-chip" onclick="adjustSplitItemQty(' + o.id + ', -1)">-</button>' +
        '<input type="number" min="0" max="' + maxQty + '" value="' + selectedQty + '" onchange="setSplitItemQty(' + o.id + ', this.value)">' +
        '<button type="button" class="inventory-chip" onclick="adjustSplitItemQty(' + o.id + ', 1)">+</button>' +
      '</div>' +
    '</div>';
  }).join('');

  var totals = _getSplitSelectionTotals();
  resultEl.innerHTML = '<div class="split-res">' +
    '<div class="split-total">Kjo pjesë: <strong>' + f(totals.selected) + '</strong> · ' + totals.count + ' artikuj</div>' +
    '<div class="split-per">Mbetja e faturës: <strong>' + f(totals.remaining) + '</strong></div>' +
    '<div class="split-per">Mbetja pas pagesës: <strong>' + f(Math.max(0, totals.debtRemaining)) + '</strong></div>' +
    '</div>';
}

function applySplitSelectionToPartial() {
  var totals = _getSplitSelectionTotals();
  if (!totals.selected || totals.selected <= 0) {
    toast('Zgjidh artikujt që do të paguhen', 'er');
    return;
  }
  _pendingSplitPayment = {
    tableId: S.cur,
    amount: Math.min(totals.selected, debt(gT(S.cur))),
    selection: Object.assign({}, _splitItemSelection)
  };
  mClose();
  mOpen('part');
  document.getElementById('in-pa').value = _pendingSplitPayment.amount.toFixed(2);
  toast('Shuma u kalua te pagesa e pjesshme', 'ok');
}

function rInventoryPage() {
  var list = document.getElementById('inventory-page-list');
  var note = document.getElementById('inventory-page-note');
  var search = document.getElementById('inventory-search');
  var filter = document.getElementById('inventory-filter');
  if (!list || !note) return;

  var enabled = isInventoryEnabled();
  _renderInventorySummary(enabled);
  if (search && search.value !== _inventoryViewState.query) search.value = _inventoryViewState.query;
  if (filter && filter.value !== (_inventoryViewState.filter || 'all')) filter.value = _inventoryViewState.filter || 'all';

  _renderInventoryOverview(enabled);
  var lowRows = _getLowInventoryRows();
  _renderLowInventoryPanel(lowRows);

  var rows = _getInventoryRows();
  var skippedRows = rows.filter(function (row) { return !row.tracked; }).length;
  note.textContent = (enabled ? 'Aktiv' : 'Joaktiv') + ' · ' + rows.length + ' produkte të shfaqura · ' + lowRows.length + ' për rimbushje' + (skippedRows ? (' · ' + skippedRows + ' pa inventar') : '');
  if (!rows.length) {
    list.innerHTML = '<div class="inventory-empty">Asnjë produkt nuk përputhet me filtrat aktualë.</div>';
    return;
  }

  list.innerHTML = rows.map(function (row) {
    var p = row.product;
    var updated = row.tracked ? (row.updatedAt ? esc(row.updatedAt) : 'Pa ndryshim') : 'Pa ndjekje stoku';
    var stockField = row.tracked
      ? '<input type="number" min="0" step="1" value="' + row.stock + '" onchange="updateInventoryQty(' + p.id + ', this.value)">' +
        '<div class="inventory-chip-row">' +
          '<button type="button" class="inventory-chip" onclick="adjustInventoryQty(' + p.id + ', -1)">-1</button>' +
          '<button type="button" class="inventory-chip" onclick="adjustInventoryQty(' + p.id + ', 1)">+1</button>' +
          '<button type="button" class="inventory-chip" onclick="adjustInventoryQty(' + p.id + ', 5)">+5</button>' +
          '<button type="button" class="inventory-chip danger" onclick="quickSetInventoryQty(' + p.id + ', 0)">0</button>' +
        '</div>'
      : '<div class="inventory-field-value">-</div>';
    var minField = row.tracked
      ? '<input type="number" min="0" step="1" value="' + row.min + '" onchange="updateInventoryMinQty(' + p.id + ', this.value)">' +
        '<div class="inventory-chip-row">' +
          '<button type="button" class="inventory-chip" onclick="quickSetInventoryMinQty(' + p.id + ', 0)">0</button>' +
          '<button type="button" class="inventory-chip" onclick="quickSetInventoryMinQty(' + p.id + ', 5)">5</button>' +
          '<button type="button" class="inventory-chip" onclick="quickSetInventoryMinQty(' + p.id + ', 10)">10</button>' +
        '</div>'
      : '<div class="inventory-field-value">-</div>';
    return '<div class="inventory-card ' + row.status.className + '">' +
      '<div class="inventory-card-top">' +
        '<div class="inventory-card-main">' +
          '<div class="inventory-card-name">' + esc(p.name) + '</div>' +
          '<div class="inventory-card-meta">' + esc(p.cat) + ' · ' + f(p.price) + ' · ' + updated + '</div>' +
        '</div>' +
        '<span class="inventory-status-pill ' + row.status.className + '">' + row.status.label + '</span>' +
      '</div>' +
      '<div class="inventory-controls">' +
        '<div class="inventory-field">' +
          '<label>Stok</label>' +
          stockField +
        '</div>' +
        '<div class="inventory-field">' +
          '<label>Min</label>' +
          minField +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');
}

function rInventorySettings() {
  var enabled = isInventoryEnabled();
  _renderInventorySummary(enabled);
  rInventoryPage();
}

function chQty(oid, d) {
  if (d < 0 && !can('DECREASE_QTY')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  var nextTotal;
  if (!o) return;
  var tbl = gT(o.tid);
  if (d > 0 && !isOwner(tbl)) { toast('Vetëm pronari i tavolinës mund të shtojë!', 'er'); return; }
  if (paid(tbl) > 0) _ensureExactPaymentMap(o.tid);
  if (d > 0 && isInventoryEnabled() && productTracksInventory(S.products.find(function (x) { return x.id === o.pid; })) && getStockQty(o.pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  nextTotal = Math.max(0, Number(o.price || 0) * (Number(o.qty || 0) + Number(d || 0)));
  if (nextTotal < _storedPaidAmount(o)) {
    toast('Rikthe pagesën para heqjes së artikullit të paguar', 'er');
    return;
  }
  var t = gT(o.tid);
  if (d < 0) {
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: 1, price: o.price, mode: 'decrease' });
  }

  if (isInventoryEnabled() && productTracksInventory(S.products.find(function (x) { return x.id === o.pid; }))) {
    if (_inventoryService) _inventoryService.applyQtyDelta(o.pid, d);
    else {
      var inv = getInventory();
      var row = inv.find(function (r) { return r.pid === o.pid; });
      if (row) {
        if (d > 0) row.qty = Math.max(0, Number(row.qty || 0) - 1);
        if (d < 0) row.qty = Math.max(0, Number(row.qty || 0) + 1);
        row.updatedAt = dtStamp();
        setInventory(inv);
      }
    }
  }

  o.qty += d;
  if (o.qty <= 0) S.orders = S.orders.filter(function (x) { return x.id !== oid; });
  _syncTablePaidFromItems(o.tid);
  _clearPendingSplitPayment();
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}

function rmItem(oid) {
  if (!can('CANCEL_ITEM')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (o && paid(gT(o.tid)) > 0) _ensureExactPaymentMap(o.tid);
  if (o && _storedPaidAmount(o) > 0) {
    toast('Rikthe pagesën para heqjes së artikullit të paguar', 'er');
    return;
  }
  if (o) {
    var t = gT(o.tid);
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: o.qty, price: o.price, mode: 'remove' });

    if (isInventoryEnabled() && productTracksInventory(S.products.find(function (x) { return x.id === o.pid; }))) {
      if (_inventoryService) _inventoryService.restoreQty(o.pid, o.qty);
      else {
        var inv = getInventory();
        var row = inv.find(function (r) { return r.pid === o.pid; });
        if (row) {
          row.qty = Math.max(0, Number(row.qty || 0) + Number(o.qty || 0));
          row.updatedAt = dtStamp();
          setInventory(inv);
        }
      }
    }
  }
  S.orders = S.orders.filter(function (x) { return x.id !== oid; });
  if (o) _syncTablePaidFromItems(o.tid);
  _clearPendingSplitPayment();
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}

function addNote(oid) {
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (!o) return;
  openNoteModal(oid);
}

function _billPaymentMeta(row) {
  if (!row || row.unpaidAmount <= 0) return '';
  var parts = [];
  if (row.paidAmount > 0) {
    parts.push('<span class="payment-breakdown-paid">Paguar ' + f(row.paidAmount) + '</span>');
  }
  parts.push('<span class="payment-breakdown-unpaid">Pa paguar ' + f(row.unpaidAmount) + '</span>');
  return '<div class="payment-breakdown">' + parts.join('') + '</div>';
}

// ─── Render: Bill ────────────────────────────────────────────────────

function repriceTableOrders(tableId) {
  if (!tableId) return;
  var changed = false;
  S.orders.forEach(function (o) {
    if (o.tid !== tableId) return;
    // resolve base price: use stored basePrice, or fall back to product lookup
    var base = o.basePrice;
    if (!base || base <= 0) {
      var prod = S.products.find(function (p) { return p.id === o.pid; });
      base = prod ? prod.price : o.price;
      o.basePrice = base;
    }
    var newPrice = base;
    if (o.price !== newPrice) {
      o.price = newPrice;
      changed = true;
    }
  });
  if (changed) {
    _syncTablePaidFromItems(tableId);
    sv();
    rBill();
    rGrid();
  }
}

function rBill() {
  var tid = S.cur;
  if (!tid) return;
  var t = gT(tid);
  if (!t) return;

  var items = S.orders.filter(function (o) { return o.tid === tid; });
  var ol = document.getElementById('olist');

  if (items.length === 0) {
    ol.innerHTML = '<div class="oi-empty">Asnjë artikull ende.<br>Kliko një produkt për ta shtuar.</div>';
  } else {
    var owns = isOwner(t);
    var mixedPayment = paid(t) > 0 && debt(t) > 0;
    var rows = mixedPayment ? paymentRows(items, paid(t)) : items;
    ol.innerHTML = rows.map(function (o) {
      var qtyControls, rmBtn;
      if (can('CANCEL_ITEM') && owns) {
        qtyControls = '<button class="qb" onclick="chQty(' + o.id + ',-1)">-</button>' +
          '<span class="qn">' + o.qty + '</span>' +
          '<button class="qb" onclick="chQty(' + o.id + ',1)">+</button>';
        rmBtn = '<button class="oi-rm" onclick="rmItem(' + o.id + ')">x</button>';
      } else if (owns) {
        qtyControls = '<span class="qn">' + o.qty + '</span>' +
          '<button class="qb" onclick="chQty(' + o.id + ',1)">+</button>';
        rmBtn = '';
      } else {
        qtyControls = '<span class="qn">' + o.qty + '</span>';
        rmBtn = '';
      }
      var noteHtml = o.note ? '<div class="oi-note">' + esc(o.note) + '</div>' : '';
      var payHtml = mixedPayment ? _billPaymentMeta(o) : '';
      var noteBtn = owns ? '<button class="oi-nbtn" onclick="addNote(' + o.id + ')" title="Shënim">✎</button>' : '';
      var stateClass = mixedPayment && o.paymentState !== 'paid'
        ? ' oi-state-' + o.paymentState
        : '';
      return '<div class="oi' + stateClass + '">' +
        '<div class="oi-n">' + esc(o.name) + noteHtml + payHtml + '</div>' +
        noteBtn +
        '<div class="qw">' + qtyControls + '</div>' +
        '<div class="oi-p">' + f(o.price * o.qty) + '</div>' + rmBtn + '</div>';
    }).join('');
  }

  var tt = tot(tid), p = paid(t), d = debt(t);
  var h = '';

  if (p > 0) {
    h += '<div class="pi-box">' +
      '<div class="pi-r"><span style="color:var(--color-text-muted)">Paguar</span><span style="color:var(--color-success);font-weight:700">' + f(p) + '</span></div>' +
      (d > 0
        ? '<div class="pi-r"><span style="color:var(--color-text-muted)">Ende detyron</span><span style="color:var(--color-danger);font-weight:700">' + f(d) + '</span></div>'
        : '<div style="color:var(--color-success);font-size:11px;font-weight:700">Paguar plotësisht</div>') +
      '</div>';
  }

  h += '<div class="tr grand"><span>TOTALI</span><span class="v">' + f(tt) + '</span></div>';

  document.getElementById('btots').innerHTML = h;
}

// ─── Payment Actions ─────────────────────────────────────────────────

var _paymentActionBusy = false;

function _startPaymentAction() {
  if (_paymentActionBusy) {
    toast('Prit pak, veprimi i pagesës po përpunohet...', 'er');
    return false;
  }
  _paymentActionBusy = true;
  return true;
}

function _finishPaymentAction() {
  setTimeout(function () {
    _paymentActionBusy = false;
  }, 180);
}

function openPayModal() {
  var t = gT(S.cur);
  if (!t) return;
  var sub = document.getElementById('pay-modal-sub');
  if (sub) sub.textContent = esc(t.name) + ' · Total: ' + f(tot(t.id));
  mOpen('pay');
}

function doPayMethod(method) {
  var t = gT(S.cur);
  var amount;
  if (!t) return;
  if (!_startPaymentAction()) return;
  try {
    _ensureExactPaymentMap(t.id).forEach(function (order) {
      _setStoredPaidAmount(order, _orderLineTotal(order));
    });
    amount = _syncTablePaidFromItems(t.id);
    t.payMethod = method;
    _clearPendingSplitPayment();
    logAction('PAYMENT', { day: isoDay(), tableId: t.id, tableName: t.name, amount: amount, method: method, owner: t.owner || DEFAULT_OWNER });
    mClose();
    sv(); rBill(); rSB(); rDash();
    toast('Paguar ' + (method === 'cash' ? 'cash' : 'me kartë (POS)'), 'ok');
  } finally {
    _finishPaymentAction();
  }
}

function doPaidFull() {
  doPayMethod('cash');
}

function doPaidPOS() {
  doPayMethod('pos');
}


function doReset() {
  var t = gT(S.cur);
  if (!t) return;
  if (!_startPaymentAction()) return;
  try {
    var prevPaid = paid(t);
    _tableOrders(t.id).forEach(function (order) {
      _setStoredPaidAmount(order, 0);
    });
    _syncTablePaidFromItems(t.id);
    _clearPendingSplitPayment();
    logAction('PAYMENT_RESET', { day: isoDay(), tableId: t.id, tableName: t.name, amount: prevPaid, owner: t.owner || DEFAULT_OWNER });
    sv(); rBill(); rSB(); rDash();
    toast('Rikthyer pa paguar');
  } finally {
    _finishPaymentAction();
  }
}

function doPartial() {
  var rawAmt = document.getElementById('in-pa').value;
  var amt = (typeof parseLekInput === 'function') ? parseLekInput(rawAmt) : parseFloat(rawAmt);
  var t = gT(S.cur);
  var pending;
  var applied = 0;
  if (!amt || amt <= 0) { toast('Shkruaj një shumë të vlefshme', 'er'); return; }
  if (!t) return;
  if (!_startPaymentAction()) return;
  try {
    _ensureExactPaymentMap(t.id);
    pending = _pendingSplitPayment && _pendingSplitPayment.tableId === t.id
      ? _pendingSplitPayment
      : null;
    if (pending && Math.abs(Number(pending.amount || 0) - amt) < 0.005) {
      applied = _applySplitPaymentAmount(t.id, pending.selection);
    } else {
      applied = _applyGreedyPaymentAmount(t.id, amt);
    }
    _syncTablePaidFromItems(t.id);
    _clearPendingSplitPayment();
    if (applied <= 0) {
      toast('Nuk ka shumë të mbetur për pagesë', 'er');
      return;
    }
    t.payMethod = 'partial';
    logAction('PAYMENT', { day: isoDay(), tableId: t.id, tableName: t.name, amount: applied, method: 'partial', owner: t.owner || DEFAULT_OWNER });
    sv(); mClose(); rBill(); rSB(); rDash();
    toast(f(applied) + ' u regjistrua', 'ok');
  } finally {
    _finishPaymentAction();
  }
}

// ─── Table Transfer (admin-only) ──────────────────────────────────────

function doTransfer() {
  if (!can('TRANSFER_TABLE')) { toast('Vetëm admini mund të transferojë!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;

  var currentSlotId = t.slotId != null ? t.slotId : null;
  var destinations = [];

  // Only FREE slots (no active session) — exclude current table's slot
  (S.slots || []).forEach(function (sl) {
    if (sl.id === currentSlotId) return;
    if (getSlotSession(sl.id)) return; // occupied — skip
    destinations.push({
      id: 's' + sl.id,
      slotId: sl.id,
      name: sl.name,
      area: sl.area || 'inside',
      open: false
    });
  });

  // Legacy session tables without a slot that are currently closed
  S.tables.forEach(function (tb) {
    if (tb.id === t.id || tb.slotId != null || tb.open) return;
    destinations.push({
      id: 't' + tb.id,
      tableId: tb.id,
      name: tb.name,
      area: tb.area || 'inside',
      open: false
    });
  });

  if (destinations.length === 0) { toast('Nuk ka tavolina të lira!', 'er'); return; }

  // Sort by area then name
  destinations.sort(function (a, b) {
    if (a.area !== b.area) return a.area.localeCompare(b.area);
    return (a.name || '').localeCompare(b.name || '', 'sq');
  });

  openTransferModal({ mode: 'table', tableId: t.id, tableName: t.name, tables: destinations });
}

function doChangeWaiter() {
  if (!can('TRANSFER_TABLE')) { toast('Vetëm admini!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  var currentOwner = t.owner || DEFAULT_OWNER;
  var staff = _waiters.filter(function (w) { return w.username !== currentOwner; });
  if (currentOwner !== Roles.ADMIN) {
    staff = [{ username: Roles.ADMIN, name: RoleLabels[Roles.ADMIN] }].concat(staff);
  }
  if (staff.length === 0) { toast('Nuk ka staf të tjetër!', 'er'); return; }
  openTransferModal({ mode: 'owner', tableId: t.id, currentOwner: currentOwner, staff: staff });
}

function moveTableToSlot(fromId, toSlotId) {
  var fromT = gT(fromId);
  var sl = getSlot(toSlotId);
  if (!fromT || !sl) return;

  if (getSlotSession(toSlotId)) {
    toast(sl.name + ' është e zënë!', 'er');
    return;
  }

  // Open a new session on the target slot and move all orders there
  var now = new Date();
  var at = fromT.at || (now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0'));
  var newSession = {
    id: S.ntid++,
    name: sl.name,
    open: true,
    paid: fromT.paid || 0,
    at: at,
    owner: fromT.owner || DEFAULT_OWNER,
    area: sl.area || 'inside',
    capacity: fromT.capacity || 4,
    slotId: sl.id
  };
  S.tables.push(newSession);
  S.orders.forEach(function (o) { if (o.tid === fromId) o.tid = newSession.id; });
  if (S.cur === fromId) S.cur = newSession.id;

  fromT.open = false;
  fromT.paid = 0;
  fromT.owner = null;
  fromT.at = null;
  fromT.payMethod = null;

  logAction('TABLE_MOVE', { day: isoDay(), fromTableId: fromId, fromTableName: fromT.name, toTableId: toSlotId, toTableName: toName });
  fetch('/tables/' + fromId + '/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ toTableId: toSlotId, user: _currentUser ? _currentUser.username : 'admin' })
  }).catch(function (e) { console.warn('Move sync failed:', e); });

  sv(); rBill(); rSB(); rDash();
  toast(fromT.name + ' u transferua tek ' + toName, 'ok');
}

function moveTableToEmpty(fromId, toId) {
  var fromT = gT(fromId);
  var toT = gT(toId);
  if (!fromT || !toT) return;

  if (toT.open) {
    // Target already has a session — merge source orders into it
    var fromOrders = S.orders.filter(function (o) { return o.tid === fromId; });
    fromOrders.forEach(function (o) {
      var match = S.orders.find(function (x) { return x.tid === toId && x.pid === o.pid; });
      if (match) {
        match.qty += o.qty;
        S.orders = S.orders.filter(function (x) { return x.id !== o.id; });
      } else {
        o.tid = toId;
      }
    });
    toT.paid = (toT.paid || 0) + (fromT.paid || 0);
  } else {
    // Target is free — move entire session over
    S.orders.forEach(function (o) { if (o.tid === fromId) o.tid = toId; });
    toT.open = true;
    toT.owner = fromT.owner;
    toT.at = fromT.at;
    toT.paid = fromT.paid || 0;
    toT.payMethod = fromT.payMethod || null;
  }

  fromT.open = false;
  fromT.paid = 0;
  fromT.owner = null;
  fromT.at = null;
  fromT.payMethod = null;

  if (S.cur === fromId) S.cur = toId;

  logAction('TABLE_MOVE', { day: isoDay(), fromTableId: fromId, fromTableName: fromT.name, toTableId: toId, toTableName: toT.name });
  fetch('/tables/' + fromId + '/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ toTableId: toId, user: _currentUser ? _currentUser.username : 'admin' })
  }).catch(function (e) { console.warn('Move sync failed:', e); });

  sv(); rBill(); rSB(); rDash();
  toast(fromT.name + ' u transferua tek ' + toT.name, 'ok');
}

function openRenameTable() {
  var t = gT(S.cur);
  if (!t) return;
  if (!isOwner(t)) { toast('Vetëm pronari ose admini mund ta riemërtojë tavolinën!', 'er'); return; }
  mOpen('tbl', { editId: t.id });
}

function changeTableOwner(tableId, newOwner) {
  var t = gT(tableId);
  if (!t) return;
  var oldOwner = t.owner || DEFAULT_OWNER;
  t.owner = newOwner;
  logAction('TABLE_TRANSFER', { day: isoDay(), tableId: t.id, tableName: t.name, from: oldOwner, to: newOwner });
  fetch('/tables/' + tableId + '/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newOwner: newOwner, user: _currentUser ? _currentUser.username : 'admin' })
  }).catch(function (e) { console.warn('Transfer sync failed:', e); });
  sv(); rBill(); rSB(); rDash();
  var wObj = _waiters.find(function (w) { return w.username === newOwner; });
  toast(t.name + ': kamarieri ndryshoi tek ' + (wObj ? wObj.name : newOwner), 'ok');
}

// ─── Table Merge (admin-only) ─────────────────────────────────────────────────

function doMerge() {
  if (!can('TRANSFER_TABLE')) { toast('Vetëm admini mund të bashkojë tavolinat!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;

  var openTables = [];
  var seen = {};

  // Slot-based open sessions (source of truth for all physical tables)
  (S.slots || []).forEach(function (sl) {
    var sess = getSlotSession(sl.id);
    if (!sess || sess.id === t.id) return;
    seen[sess.id] = true;
    openTables.push({ id: sess.id, name: sl.name, area: sl.area || 'inside' });
  });

  // Legacy sessions without a slot
  S.tables.forEach(function (tb) {
    if (!tb.open || tb.id === t.id || seen[tb.id] || tb.slotId != null) return;
    openTables.push({ id: tb.id, name: tb.name, area: tb.area || 'inside' });
  });

  openTables.sort(function (a, b) {
    if (a.area !== b.area) return a.area.localeCompare(b.area);
    return a.name.localeCompare(b.name);
  });

  if (openTables.length === 0) { toast('Nuk ka tavolina të tjera të hapura!', 'er'); return; }
  openMergeModal(t.id, t.name, openTables);
}

function mergeTable(fromId, toId) {
  var fromT = gT(fromId);
  var toT   = gT(toId);
  if (!fromT || !toT) return;

  // Merge orders locally
  var fromOrders = S.orders.filter(function (o) { return o.tid === fromId; });
  fromOrders.forEach(function (o) {
    var match = S.orders.find(function (x) { return x.tid === toId && x.pid === o.pid; });
    if (match) {
      match.qty += o.qty;
      S.orders = S.orders.filter(function (x) { return x.id !== o.id; });
    } else {
      o.tid = toId;
    }
  });

  // Carry over partial payment
  toT.paid = (toT.paid || 0) + (fromT.paid || 0);
  fromT.paid = 0;
  fromT.open = false;

  // If currently viewing the source table, switch to target
  if (S.cur === fromId) S.cur = toId;

  logAction('TABLE_MERGE', { day: isoDay(), fromTableId: fromId, fromTableName: fromT.name, toTableId: toId, toTableName: toT.name });
  fetch('/tables/' + fromId + '/merge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ toTableId: toId, user: _currentUser ? _currentUser.username : 'admin' })
  }).catch(function (e) { console.warn('Merge sync failed:', e); });

  sv(); rBill(); rSB(); rDash();
  toast(fromT.name + ' u bashkua me ' + toT.name, 'ok');
}

// ─── Split Bill ──────────────────────────────────────────────────────

function doSplitCalc() {
  rSplitByItems();
}

// ─── Archive & Close ─────────────────────────────────────────────────

function archiveTable(t, opts) {
  var now = opts && opts.now ? opts.now : new Date();
  var day = opts && opts.day ? opts.day : shiftDay(now);
  var timestamp = opts && opts.timestamp != null ? opts.timestamp : now.getTime();
  var status = opts && opts.status ? opts.status : stat(t);
  var closedAt = opts && opts.closedAt ? opts.closedAt : dtStamp(now);
  var archive = getArchive();
  var total = tot(t.id);
  var paidAmount = paid(t);
  if (!archive[day]) archive[day] = [];

  var items = _snapshotTableItems(t.id);
  var billNo = t.billNo || (S.nbid++);
  t.billNo = billNo;

  var entry = {
    billNo: billNo,
    tableId: t.id,
    table: t.name,
    total: total,
    paid: paidAmount,
    remaining: Math.max(0, total - paidAmount),
    status: status,
    payMethod: t.payMethod || 'cash',
    openedAt: t.at,
    closedAt: closedAt,
    timestamp: timestamp,
    items: items,
    owner: t.owner || DEFAULT_OWNER
  };

  archive[day].push(entry);

  setArchive(archive);
  return { day: day, entry: entry };
}

function syncArchiveEntryFromUnpaid(entry) {
  if (!entry) return;
  var archive = getArchive();
  var days = entry.archiveDay && archive[entry.archiveDay] ? [entry.archiveDay] : Object.keys(archive || {});
  var updated = false;

  days.some(function (day) {
    var rows = archive[day] || [];
    var row = rows.find(function (item) {
      if (entry.archiveTimestamp && Number(item.timestamp || 0) === Number(entry.archiveTimestamp)) return true;
      if (entry.tableId && item.tableId === entry.tableId && item.closedAt === entry.closedAt) return true;
      return false;
    });
    if (!row) return false;
    row.status = entry.status || row.status;
    if (entry.paid != null) row.paid = entry.paid;
    if (entry.remaining != null) row.remaining = entry.remaining;
    if (entry.resolvedAt) row.resolvedAt = entry.resolvedAt;
    if (entry.items) row.items = entry.items.map(function (item) {
      return Object.assign({}, item);
    });
    updated = true;
    return true;
  });

  if (updated) setArchive(archive);
}

function refreshReportsAfterTableClose() {
  if (typeof rDailyWidgets === 'function') rDailyWidgets();
  if (typeof rArchivePage === 'function') rArchivePage();
  if (typeof rEodReports === 'function') rEodReports();

  var archiveModal = document.getElementById('m-archive');
  if (archiveModal && archiveModal.style.display === 'block' && typeof buildArchiveDays === 'function' && typeof renderArchive === 'function') {
    var days = buildArchiveDays();
    if (days && days.length) renderArchive(days[0]);
  }
}

function doClose() {
  var t = gT(S.cur);
  if (!t) return;
  if (!isOwner(t)) { toast('Vetëm pronari ose admini mund të mbyllë tavolinën!', 'er'); return; }
  var tt = tot(t.id), s = stat(t);

  if ((s === 'unpaid' && tt > 0) || s === 'partial') {
    document.getElementById('unpaid-desc-info').innerHTML =
      '<div class="pir"><span>Tavolina</span><span>' + esc(t.name) + '</span></div>' +
      '<div class="pir"><span>Totali</span><span>' + f(tt) + '</span></div>' +
      '<div class="pir"><span>Paguar</span><span>' + f(paid(t)) + '</span></div>' +
      '<div class="pir"><span style="color:var(--color-danger)">Pa paguar</span><span style="color:var(--color-danger);font-weight:700">' + f(debt(t)) + '</span></div>';
    document.getElementById('in-unpaid-desc').value = '';
    mOpen('unpaid-desc');
    return;
  }

  var msg = 'Mbyll "' + t.name + '"?';
  openConfirmModal({
    title: 'Mbyll Tavolinën',
    text: msg,
    confirmLabel: 'Mbyll',
    danger: true,
    onConfirm: function () {
      var paidAmount = paid(t);
      var fiscItems = (S.orders.filter(function(o) { return o.tid === t.id; })).map(function(o) {
        return { name: o.name, qty: o.qty, unitPriceLek: o.price, vatRate: 20 };
      });
      var fiscTotal = tt;
      var fiscMethod = t.payMethod || 'cash';
      archiveTable(t);
      logAction('TABLE_CLOSE', {
        day: shiftDay(), tableId: t.id, tableName: t.name,
        total: tt, paid: paidAmount, remaining: Math.max(0, tt - paidAmount),
        method: t.payMethod || 'cash', owner: t.owner || DEFAULT_OWNER
      });
      t.open = false;
      S.cur = null;
      sv(); rSB(); goDash();
      refreshReportsAfterTableClose();
      toast('Tavolina u mbyll dhe u arkivua');
      if (_fiscalizationAdapter && typeof _fiscalizationAdapter.fiscalizeInvoice === 'function' && fiscItems.length > 0) {
        _fiscalizationAdapter.fiscalizeInvoice({
          tableName:     t.name,
          total:         fiscTotal,
          paid:          paidAmount,
          paymentMethod: fiscMethod,
          items:         fiscItems,
          issuedAt:      new Date().toISOString(),
          waiter:        t.owner || ''
        }).then(function(result) {
          if (result && result.status === 0 && result.fiscalizationCode) {
            toast('✓ NSLF: ' + result.fiscalizationCode, 'ok');
          }
        }).catch(function() {});
      }
    }
  });
}

function doCloseUnpaid() {
  var desc = document.getElementById('in-unpaid-desc').value.trim();
  if (!desc) { toast('Përshkrimi është i detyrueshëm!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  if (!isOwner(t)) { toast('Vetëm pronari ose admini mund të mbyllë tavolinën!', 'er'); return; }
  var tt = tot(t.id);
  var paidAmount = paid(t);
  var closeStatus = stat(t);
  var now = new Date();
  var archiveDay = shiftDay(now);
  var archiveTimestamp = now.getTime();
  var closedAt = dtStamp(now);
  var items = _snapshotTableItems(t.id);

  archiveTable(t, {
    now: now,
    day: archiveDay,
    timestamp: archiveTimestamp,
    status: closeStatus,
    closedAt: closedAt
  });

  var unpaidEntry = {
    id: archiveTimestamp,
    tableId: t.id,
    table: t.name,
    description: desc,
    total: tt,
    paid: paidAmount,
    remaining: Math.max(0, tt - paidAmount),
    openedAt: t.at,
    closedAt: closedAt,
    timestamp: archiveTimestamp,
    items: items,
    owner: t.owner || DEFAULT_OWNER,
    status: closeStatus,
    archiveDay: archiveDay,
    archiveTimestamp: archiveTimestamp,
    resolved: false
  };

  var list = getUnpaid();
  list.unshift(unpaidEntry);
  setUnpaid(list);

  logAction('TABLE_CLOSE_UNPAID', {
    day: shiftDay(), tableId: t.id, tableName: t.name,
    description: desc, total: tt, paid: paidAmount,
    remaining: Math.max(0, tt - paidAmount),
    method: t.payMethod || 'cash', owner: t.owner || DEFAULT_OWNER
  });
  t.open = false;
  S.cur = null;
  mClose(); sv(); rSB(); goDash();
  refreshReportsAfterTableClose();
  toast('Mbyllur si pa paguar: ' + desc);
}

function resolveUnpaid(uid) {
  var list = getUnpaid();
  var entry = list.find(function (u) { return u.id === uid; });
  if (!entry) return;
  openConfirmModal({
    title: 'Shlyej Faturën',
    text: entry.description + ' · ' + f(entry.remaining),
    confirmLabel: 'Shlyej',
    onConfirm: function () {
      var resolvedAmount = entry.remaining;
      if (Array.isArray(entry.items)) {
        entry.items = entry.items.map(function (item) {
          return Object.assign({}, item, {
            paidAmount: Math.max(
              0,
              Number(item && item.qty || 0) * Number(item && item.price || 0)
            )
          });
        });
      }
      entry.resolved = true;
      entry.resolvedAt = dtStamp();
      entry.status = 'resolved';
      entry.paid = entry.total || entry.paid || 0;
      entry.remaining = 0;
      setUnpaid(list);
      syncArchiveEntryFromUnpaid(entry);
      logAction('UNPAID_RESOLVED', {
        day: isoDay(), table: entry.table, description: entry.description,
        amount: resolvedAmount
      });
      rUnpaid(); rDash();
      toast('U shënua si e paguar', 'ok');
    }
  });
}
