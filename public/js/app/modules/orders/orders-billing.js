// ─── Render: Product Grid (Table View) ──────────────────────────────

function rGrid() {
  var q = document.getElementById('psearch').value.toLowerCase();
  var ps = S.products.filter(function (p) {
    return p.name.toLowerCase().indexOf(q) >= 0 || p.cat.toLowerCase().indexOf(q) >= 0;
  });
  var el = document.getElementById('pgrid');
  if (ps.length === 0) {
    el.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:var(--color-text-dim);font-size:12px">Asnjë produkt nuk u gjet</div>';
    return;
  }
  el.innerHTML = ps.map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var out = isInventoryEnabled() && stock <= 0;
    var low = isInventoryEnabled() && stock > 0 && min > 0 && stock <= min;
    return '<button class="pb' + (out ? ' out-stock' : '') + (low ? ' low-stock' : '') + '" ' + (out ? 'disabled' : '') + ' onclick="addItem(' + p.id + ')">' +
      '<div class="pn">' + esc(p.name) + '</div>' +
      '<div class="pc">' + esc(p.cat) + (out ? ' · Pa stok' : (low ? ' · Stok i ulët' : '')) + '</div>' +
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
  if (isInventoryEnabled() && getStockQty(pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  var ex = S.orders.find(function (o) { return o.tid === S.cur && o.pid === pid && !o.note; });
  if (ex) {
    ex.qty++;
  } else {
    S.orders.push({ id: S.noid++, tid: S.cur, pid: pid, name: p.name, price: p.price, qty: 1, note: '' });
  }
  var t = gT(S.cur);
  logAction('ADD_ITEM', { day: isoDay(), tableId: S.cur, tableName: t ? t.name : '', product: p.name, qty: 1, price: p.price });

  if (isInventoryEnabled()) {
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

  sv();
  rBill();
  rSB();
  rGrid();
  toast(p.name + ' u shtua', 'ok');
}

function toggleInventoryEnabled() {
  if (_inventoryService) {
    var enabled = _inventoryService.toggleEnabled();
    rInventorySettings();
    if (S.cur) rGrid();
    toast(enabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua', 'ok');
    return;
  }
  _settings.inventoryEnabled = !_settings.inventoryEnabled;
  ensureInventoryRows();
  saveToFile();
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
  if (S.cur) rGrid();
  rInventorySettings();
}

function rInventorySettings() {
  var btn = document.getElementById('inv-toggle-btn');
  var note = document.getElementById('inventory-note');
  var list = document.getElementById('inventory-list');
  if (!btn || !note || !list) return;

  ensureInventoryRows();
  var enabled = isInventoryEnabled();
  btn.textContent = enabled ? 'Çaktivizo Inventarin' : 'Aktivizo Inventarin';
  note.textContent = enabled
    ? 'Inventari aktiv: produktet pa stok shfaqen me të kuqe dhe nuk mund të shtohen në porosi.'
    : 'Inventari joaktiv: vendos stoket këtu, pastaj aktivizo kur të duash.';

  list.innerHTML = S.products.map(function (p) {
    var stock = getStockQty(p.id);
    var min = getStockMinQty(p.id);
    var status = stock <= 0 ? 'Pa stok' : ((min > 0 && stock <= min) ? 'Stok i ulët' : 'Në rregull');
    return '<div class="eod-report-row">' +
      '<div class="eod-report-info">' +
        '<div class="eod-report-day">' + esc(p.name) + '</div>' +
        '<div class="eod-report-meta">' + esc(p.cat) + ' · Stok: ' + stock + ' · Min: ' + min + ' · ' + status + '</div>' +
      '</div>' +
      '<div class="settings-actions" style="gap:6px;flex-wrap:nowrap">' +
        '<input type="number" min="0" step="1" value="' + stock + '" onchange="updateInventoryQty(' + p.id + ', this.value)" style="width:88px;background:var(--color-surface-2);border:1px solid var(--color-border);color:var(--color-text);border-radius:6px;padding:6px">' +
        '<input type="number" min="0" step="1" value="' + min + '" onchange="updateInventoryMinQty(' + p.id + ', this.value)" style="width:88px;background:var(--color-surface-2);border:1px solid var(--color-border);color:var(--color-text);border-radius:6px;padding:6px" title="Pragu i stokut të ulët">' +
      '</div>' +
    '</div>';
  }).join('');
}

function chQty(oid, d) {
  if (d < 0 && !can('DECREASE_QTY')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (!o) return;
  var tbl = gT(o.tid);
  if (d > 0 && !isOwner(tbl)) { toast('Vetëm pronari i tavolinës mund të shtojë!', 'er'); return; }
  if (d > 0 && isInventoryEnabled() && getStockQty(o.pid) <= 0) {
    toast('Produkti është pa stok', 'er');
    return;
  }
  var t = gT(o.tid);
  if (d < 0) {
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: 1, price: o.price, mode: 'decrease' });
  }

  if (isInventoryEnabled()) {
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
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}

function rmItem(oid) {
  if (!can('CANCEL_ITEM')) { toast('Vetëm admini mund të anulojë!', 'er'); return; }
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (o) {
    var t = gT(o.tid);
    logAction('CANCEL_ITEM', { day: isoDay(), tableId: o.tid, tableName: t ? t.name : '', product: o.name, qty: o.qty, price: o.price, mode: 'remove' });

    if (isInventoryEnabled()) {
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
  sv();
  rBill();
  rSB();
  if (S.cur) rGrid();
}

function addNote(oid) {
  var o = S.orders.find(function (x) { return x.id === oid; });
  if (!o) return;
  var cur = o.note || '';
  var note = prompt('Shënim për ' + o.name + ':', cur);
  if (note === null) return;
  o.note = note.trim();
  sv();
  rBill();
}

// ─── Render: Bill ────────────────────────────────────────────────────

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
    ol.innerHTML = items.map(function (o) {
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
      var noteBtn = owns ? '<button class="oi-nbtn" onclick="addNote(' + o.id + ')" title="Shënim">✎</button>' : '';
      return '<div class="oi">' +
        '<div class="oi-n">' + esc(o.name) + noteHtml + '</div>' +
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

  h += '<div class="tr"><span>Nëntotali</span><span>' + f(tt) + '</span></div>' +
    '<div class="tr grand"><span>TOTALI</span><span class="v">' + f(tt) + '</span></div>';

  document.getElementById('btots').innerHTML = h;
}

// ─── Payment Actions ─────────────────────────────────────────────────

function doPaidFull() {
  var t = gT(S.cur);
  if (!t) return;
  var amount = tot(t.id);
  t.paid = amount;
  t.payMethod = 'cash';
  logAction('PAYMENT', { day: isoDay(), tableId: t.id, tableName: t.name, amount: amount, method: 'cash', owner: t.owner || DEFAULT_OWNER });
  sv(); rBill(); rSB(); rDash();
  toast('Paguar cash', 'ok');
}

function doPaidPOS() {
  var t = gT(S.cur);
  if (!t) return;
  var amount = tot(t.id);
  t.paid = amount;
  t.payMethod = 'pos';
  logAction('PAYMENT', { day: isoDay(), tableId: t.id, tableName: t.name, amount: amount, method: 'pos', owner: t.owner || DEFAULT_OWNER });
  sv(); rBill(); rSB(); rDash();
  toast('Paguar me POS', 'ok');
}

function doReset() {
  var t = gT(S.cur);
  if (!t) return;
  var prevPaid = t.paid || 0;
  t.paid = 0;
  logAction('PAYMENT_RESET', { day: isoDay(), tableId: t.id, tableName: t.name, amount: prevPaid, owner: t.owner || DEFAULT_OWNER });
  sv(); rBill(); rSB(); rDash();
  toast('Rikthyer pa paguar');
}

function doPartial() {
  var amt = parseFloat(document.getElementById('in-pa').value);
  if (!amt || amt <= 0) { toast('Shkruaj një shumë të vlefshme', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  t.paid = Math.min(tot(t.id), (t.paid || 0) + amt);
  logAction('PAYMENT', { day: isoDay(), tableId: t.id, tableName: t.name, amount: amt, method: 'partial', owner: t.owner || DEFAULT_OWNER });
  sv(); mClose(); rBill(); rSB(); rDash();
  toast(f(amt) + ' u regjistrua', 'ok');
}

// ─── Table Transfer (admin-only) ──────────────────────────────────────

function doTransfer() {
  if (!can('TRANSFER_TABLE')) { toast('Vetëm admini mund të transferojë!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  var currentOwner = t.owner || DEFAULT_OWNER;
  var staff = _waiters.filter(function (w) { return w.username !== currentOwner; });
  if (currentOwner !== Roles.ADMIN) {
    staff = [{ username: Roles.ADMIN, name: RoleLabels[Roles.ADMIN] }].concat(staff);
  }
  if (staff.length === 0) { toast('Nuk ka staf të tjeter!', 'er'); return; }
  var opts = staff.map(function (w, i) { return (i + 1) + '. ' + (w.name || w.username); }).join('\n');
  var choice = prompt('Transfero "' + t.name + '" nga ' + currentOwner + ' tek:\n\n' + opts + '\n\nShkruaj numrin:', '');
  if (!choice) return;
  var idx = parseInt(choice) - 1;
  if (isNaN(idx) || idx < 0 || idx >= staff.length) { toast('Zgjedhje e gabuar!', 'er'); return; }
  var newOwner = staff[idx].username;
  transferTable(t.id, newOwner);
}

function transferTable(tableId, newOwner) {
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
  toast(t.name + ' u transferua tek ' + (wObj ? wObj.name : newOwner), 'ok');
}

// ─── Split Bill ──────────────────────────────────────────────────────

function doSplitCalc() {
  var t = gT(S.cur);
  if (!t) return;
  var n = parseInt(document.getElementById('in-sp').value);
  if (!n || n < 2) { toast('Shkruaj numrin e personave (min 2)', 'er'); return; }
  var tt = tot(t.id);
  var each = tt / n;
  var el = document.getElementById('split-result');
  el.innerHTML = '<div class="split-res">' +
    '<div class="split-total">Totali: <strong>' + f(tt) + '</strong></div>' +
    '<div class="split-per">Secili person: <strong>' + f(each) + '</strong> (' + n + ' persona)</div>' +
    '</div>';
}

// ─── Archive & Close ─────────────────────────────────────────────────

function archiveTable(t) {
  var now = new Date();
  var day = isoDay(now);
  var archive = getArchive();
  if (!archive[day]) archive[day] = [];

  var items = S.orders.filter(function (o) { return o.tid === t.id; }).map(function (o) {
    return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty, note: o.note || '' };
  });

  archive[day].push({
    tableId: t.id,
    table: t.name,
    total: tot(t.id),
    paid: t.paid || 0,
    remaining: Math.max(0, tot(t.id) - (t.paid || 0)),
    status: stat(t),
    payMethod: t.payMethod || 'cash',
    openedAt: t.at,
    closedAt: dtStamp(now),
    timestamp: now.getTime(),
    items: items,
    owner: t.owner || DEFAULT_OWNER
  });

  setArchive(archive);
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
  if (confirm(msg)) {
    archiveTable(t);
    logAction('TABLE_CLOSE', {
      day: isoDay(), tableId: t.id, tableName: t.name,
      total: tt, paid: t.paid || 0, remaining: Math.max(0, tt - (t.paid || 0)),
      method: t.payMethod || 'cash', owner: t.owner || DEFAULT_OWNER
    });
    t.open = false;
    S.cur = null;
    sv(); rSB(); goDash();
    toast('Tavolina u mbyll dhe u arkivua');
  }
}

function doCloseUnpaid() {
  var desc = document.getElementById('in-unpaid-desc').value.trim();
  if (!desc) { toast('Përshkrimi është i detyrueshëm!', 'er'); return; }
  var t = gT(S.cur);
  if (!t) return;
  if (!isOwner(t)) { toast('Vetëm pronari ose admini mund të mbyllë tavolinën!', 'er'); return; }
  var tt = tot(t.id);
  var items = S.orders.filter(function (o) { return o.tid === t.id; }).map(function (o) {
    return { id: o.id, pid: o.pid, name: o.name, price: o.price, qty: o.qty, note: o.note || '' };
  });

  var unpaidEntry = {
    id: Date.now(),
    tableId: t.id,
    table: t.name,
    description: desc,
    total: tt,
    paid: t.paid || 0,
    remaining: Math.max(0, tt - (t.paid || 0)),
    openedAt: t.at,
    closedAt: dtStamp(),
    timestamp: Date.now(),
    items: items,
    resolved: false
  };

  var list = getUnpaid();
  list.unshift(unpaidEntry);
  setUnpaid(list);

  archiveTable(t);
  logAction('TABLE_CLOSE_UNPAID', {
    day: isoDay(), tableId: t.id, tableName: t.name,
    description: desc, total: tt, paid: t.paid || 0,
    remaining: Math.max(0, tt - (t.paid || 0)),
    method: t.payMethod || 'cash', owner: t.owner || DEFAULT_OWNER
  });
  t.open = false;
  S.cur = null;
  mClose(); sv(); rSB(); goDash();
  toast('Mbyllur si pa paguar: ' + desc);
}

function resolveUnpaid(uid) {
  var list = getUnpaid();
  var entry = list.find(function (u) { return u.id === uid; });
  if (!entry) return;
  if (confirm('Shëno si të paguar?\n\n' + entry.description + ' - ' + f(entry.remaining) + '?')) {
    entry.resolved = true;
    entry.resolvedAt = dtStamp();
    setUnpaid(list);
    logAction('UNPAID_RESOLVED', {
      day: isoDay(), table: entry.table, description: entry.description,
      amount: entry.remaining
    });
    rUnpaid(); rDash();
    toast('U shënua si e paguar', 'ok');
  }
}

