// ─── Navigation ──────────────────────────────────────────────────────

function goDash() {
  sv2('v-dash');
  sn('nav-dash');
  document.getElementById('tb-ttl').textContent = 'Paneli';
  S.cur = null;
  rSB();
  rDash();
}

function goProds() {
  sv2('v-prods');
  sn('nav-prods');
  document.getElementById('tb-ttl').textContent = 'Produktet';
  S.cur = null;
  rSB();
  rProds();
}

function goUnpaid() {
  sv2('v-unpaid');
  sn('nav-unpaid');
  document.getElementById('tb-ttl').textContent = 'Pa Paguar';
  S.cur = null;
  rSB();
  rUnpaid();
}

function goWaiters() {
  if (!can('MANAGE_WAITERS')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-waiters');
  sn('nav-waiters');
  document.getElementById('tb-ttl').textContent = 'Stafi';
  S.cur = null;
  rSB();
  rWaiters();
}

function goArchive() {
  if (!can('VIEW_ARCHIVE')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-archive');
  sn('nav-archive');
  document.getElementById('tb-ttl').textContent = 'Arkiva';
  S.cur = null;
  rSB();
  rArchivePage();
}

function goSettings() {
  if (!can('VIEW_SETTINGS')) { toast('Vetëm admini!', 'er'); return; }
  sv2('v-settings');
  sn('nav-settings');
  document.getElementById('tb-ttl').textContent = 'Cilësimet';
  S.cur = null;
  rSB();
  rEodReports();
  rInventorySettings();
  rTopProducts();
  rBackups();
}

function goTable(id) {
  var t = gT(id);
  if (!t) return;
  S.cur = id;
  sv2('v-table');
  sn(null);
  var areaLabels = { inside: 'Brenda', outside: 'Jashtë', terrace: 'Tarracë', vip: 'VIP', bar: 'Bar' };
  var areaLabel = areaLabels[t.area] || t.area || 'Brenda';
  document.getElementById('tb-ttl').textContent = t.name;
  document.getElementById('cur-tn').textContent = t.name + ' — ' + areaLabel;
  document.getElementById('cur-ts').textContent = 'Hapur në orën ' + t.at;
  document.getElementById('psearch').value = '';  // Ownership-based UI: hide product grid + close btn for non-owners
  var owns = isOwner(t);
  document.getElementById('prod-p').style.display = owns ? '' : 'none';
  var clsBtn = document.querySelector('.py-cls');
  if (clsBtn) clsBtn.style.display = owns ? '' : 'none';
  var tfBtn = document.querySelector('.py-transfer');
  if (tfBtn) tfBtn.style.display = can('TRANSFER_TABLE') ? '' : 'none';  rSB();
  rGrid();
  rBill();
}


// ─── Render: Top Bar ─────────────────────────────────────────────────

function rTop() {
  var op = myOpenT(), unp = 0;
  op.forEach(function (t) {
    var s = stat(t);
    if (s === 'unpaid' || s === 'partial') unp++;
  });
  var closedUnpaid = getUnpaid().filter(function (u) { return !u.resolved; }).length;
  document.getElementById('ts-r').textContent = f(shiftPaidRevenue());
  document.getElementById('ts-o').textContent = op.length;
  document.getElementById('ts-u').textContent = unp + closedUnpaid;
}


// ─── Render: Sidebar ─────────────────────────────────────────────────

function rSB() {
  rTop();
  var el = document.getElementById('sb-tlist'), op = myOpenT();
  if (op.length === 0) {
    el.innerHTML = '<div style="padding:8px 16px;font-size:11px;color:var(--color-text-dim)">Asnjë tavolinë e hapur</div>';
    return;
  }

  el.innerHTML = op.map(function (t) {
    var s = stat(t), sel = S.cur === t.id ? ' sel' : '';
    var area = t.area || 'inside';
    return '<div class="tchip tchip-area-' + area + sel + '" onclick="goTable(' + t.id + ')">' +
      '<span class="tn">' + esc(t.name) + '</span>' +
      '<span class="dot d-' + s + '"></span></div>';
  }).join('');
}


// ─── Render: Daily Widgets ───────────────────────────────────────────

function rDailyWidgets() {
  document.getElementById('daily-grid').innerHTML =
    '<div class="repc"><div class="rv">' + f(shiftClosedRevenue()) + '</div><div class="rl">Të Ardhura të Mbyllura</div></div>' +
    '<div class="repc"><div class="rv">' + shiftClosedCount() + '</div><div class="rl">Tavolina të Mbyllura</div></div>' +
    '<div class="repc"><div class="rv">' + shiftItemsSold() + '</div><div class="rl">Artikuj të Shitur</div></div>';
  document.getElementById('daily-note').textContent = 'Shifti: ' + shiftLabel() + ' · Të Ardhura në Shift: ' + f(dailyRevenue()) + ' · Artikuj të anuluar: ' + dailyCancels();
}


// ─── Render: Dashboard ──────────────────────────────────────────────

function _renderTableCard(t) {
  var s = stat(t), tt = tot(t.id), d = debt(t);
  var items = S.orders.filter(function (o) { return o.tid === t.id; }).length;
  var area = t.area || 'inside';
  var bg = '<span class="badge b' + s[0] + '">' + s.toUpperCase() + '</span>';
  if ((s === 'unpaid' && tt > 0) || s === 'partial') bg += ' <span class="badge bd">BORXH</span>';
  var dl = '';
  if (can('VIEW_DEBT_INFO')) {
    dl = (s === 'unpaid' && tt > 0)
      ? '<div class="tc-debt">Detyron ' + f(tt) + '</div>'
      : (s === 'partial')
        ? '<div class="tc-debt">Ende detyron ' + f(d) + '</div>'
        : '';
  }
  var wObj = _waiters && _waiters.find ? _waiters.find(function (w) { return w.username === t.owner; }) : null;
    var ownerLabel = '';
    if (wObj && wObj.name) {
      ownerLabel = wObj.name;
    } else if (t.owner === Roles.ADMIN) {
      ownerLabel = (typeof RoleLabels !== 'undefined' && RoleLabels[Roles.ADMIN]) ? RoleLabels[Roles.ADMIN] : 'Admin';
    } else if (t.owner && typeof RoleLabels !== 'undefined' && RoleLabels[t.owner]) {
      ownerLabel = RoleLabels[t.owner];
    } else if (t.owner) {
      ownerLabel = t.owner;
    } else {
      ownerLabel = '';
    }
  return '<div class="tcard tcard-status-' + s + ' tcard-area-' + area + '" onclick="goTable(' + t.id + ')">' +
    '<div class="tc-n">' + esc(t.name) + '</div>' +
    '<div class="tc-owner">' + esc(ownerLabel) + '</div>' +
    (can('VIEW_TABLE_TOTALS') ? '<div class="tc-tot">' + f(tt) + '</div>' : '') +
    '<div class="tc-bgs">' + bg + '</div>' + dl +
    '<div class="tc-items">' + items + ' artikuj</div></div>';
}

function rDash() {
  rTop();
  rDailyWidgets();

  var op = myOpenT(), rev = 0, dbt = 0, unp = 0;
  op.forEach(function (t) {
    var s = stat(t), tt = tot(t.id);
    if (s === 'paid') rev += tt;
    if (s === 'unpaid' || s === 'partial') { unp++; dbt += debt(t); }
  });

  document.getElementById('srow').innerHTML =
    '<div class="sc ca"><div class="sv">' + op.length + '</div><div class="sl">Tavolina të Hapura</div></div>' +
    '<div class="sc cg"><div class="sv">' + f(shiftPaidRevenue()) + '</div><div class="sl">Të Ardhura të Paguara</div></div>' +
    '<div class="sc cy"><div class="sv">' + f(dbt) + '</div><div class="sl">Pa Shlyer</div></div>' +
    '<div class="sc"><div class="sv">' + S.products.length + '</div><div class="sl">Produkte</div></div>';

  var tg = document.getElementById('tgrid');
  if (op.length === 0) {
    tg.innerHTML = '<div class="empty-s"><div style="font-size:36px;margin-bottom:10px">Tavolinë</div><p>Asnjë tavolinë e hapur. Kliko + Tavolinë e Re për të filluar.</p></div>';
    return;
  }

  // Only admin/manager sees all tables grouped by owner; others see only their own
  var html = '';
  var openTables = op.filter(function (t) { return stat(t) !== 'paid'; });
  var paidTables = op.filter(function (t) { return stat(t) === 'paid'; });
  html += '<div class="tgroup">' +
    '<div class="tgroup-hdr"><span class="tgroup-name">Hapur</span><span class="tgroup-cnt">' + openTables.length + ' hapur</span></div>';
  html += '<div class="trow">';
  html += openTables.map(function (t) { return _renderTableCard(t); }).join('');
  html += '<div class="tcard add-card" style="border-style: dashed;" onclick="mOpen(\'tbl\')">' +
      '<div class="add-card-icon">+</div>' +
      '<div class="add-card-text">Tavolinë e Re</div></div>';
  html += '</div></div>';
  if (paidTables.length > 0) {
    html += '<div class="tgroup closed-tables-group">' +
      '<div class="tgroup-hdr"><span class="tgroup-name">Mbyllur</span><span class="tgroup-cnt">' + paidTables.length + ' mbyllur</span></div>';
    html += '<div class="trow">';
    html += paidTables.map(function (t) { return _renderTableCard(t); }).join('');
    html += '</div></div>';
  }

  // Use tgrid as a wrapper for tgroup(s)
  tg.innerHTML = html;

  // Show closed unpaid bills on dashboard (admin only)
  var unpaidList = getUnpaid().filter(function (u) { return !u.resolved; });
  var upEl = document.getElementById('dash-unpaid');
  if (!upEl) {
    var sec = document.createElement('div');
    sec.style.marginTop = '18px';
    sec.id = 'dash-unpaid-wrap';
    sec.innerHTML = '<div class="sec-t" style="color:var(--color-danger)">Fatura Pa Paguar</div><div id="dash-unpaid" class="unpaid-list"></div>';
    document.getElementById('v-dash').appendChild(sec);
    upEl = document.getElementById('dash-unpaid');
  }

  var wrap = document.getElementById('dash-unpaid-wrap');
  if (!can('VIEW_DEBT_INFO')) {
    wrap.style.display = 'none';
  } else if (unpaidList.length === 0) {
    wrap.style.display = 'none';
  } else {
    wrap.style.display = '';
    upEl.innerHTML = unpaidList.map(function (u) {
      return '<div class="unpaid-card">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + '</div>' +
        '<button class="unpaid-resolve" onclick="resolveUnpaid(' + u.id + ')">Shëno Paguar</button>' +
      '</div>';
    }).join('');
  }

  // Show closed tables since last End-of-Day (shift window)
  var closedEl = document.getElementById('dash-closed-wrap');
  if (!closedEl) {
    var sec2 = document.createElement('div');
    sec2.style.marginTop = '18px';
    sec2.id = 'dash-closed-wrap';
    sec2.innerHTML = '<div class="sec-t">Tavolina të Mbyllura (Që nga Mbyllja e Fundit)</div><div id="dash-closed" class="tgrid"></div>';
    document.getElementById('v-dash').appendChild(sec2);
    closedEl = document.getElementById('dash-closed-wrap');
  }
  var closedGrid = document.getElementById('dash-closed');
  var recentClosed = myClosedTablesSinceLastEod();
  if (recentClosed.length === 0) {
    closedEl.style.display = 'none';
  } else {
    closedEl.style.display = '';
    closedGrid.innerHTML = recentClosed.map(function (ct) {
      var statusLabel = ct.status === 'paid' ? 'PAGUAR' : 'PA PAGUAR';
      var statusClass = ct.status === 'paid' ? 'bp' : 'bu';
      return '<div class="tcard closed-card">' +
        '<div class="tc-n">' + esc(ct.table) + '</div>' +
        (can('VIEW_TABLE_TOTALS') ? '<div class="tc-tot">' + f(ct.total) + '</div>' : '') +
        '<div class="tc-bgs"><span class="badge ' + statusClass + '">' + statusLabel + '</span></div>' +
        '<div class="tc-items">' + esc(ct.closedAt || '-') + '</div></div>';
    }).join('');
  }
}


// ─── Render: Unpaid Page ─────────────────────────────────────────────

function rUnpaid() {
  var list = getUnpaid();
  var el = document.getElementById('unpaid-list');
  if (!list.length) {
    el.innerHTML = '<div class="empty-s"><div style="font-size:36px;margin-bottom:10px">✓</div><p>Asnjë faturë e pa paguar.</p></div>';
    return;
  }

  var unresolved = list.filter(function (u) { return !u.resolved; });
  var resolved = list.filter(function (u) { return u.resolved; });

  var html = '';
  if (unresolved.length) {
    html += '<div class="sec-t" style="color:var(--color-danger);margin-bottom:10px">Pa Paguar (' + unresolved.length + ')</div>';
    html += unresolved.map(function (u) {
      var items = (u.items || []).map(function (i) {
        return '<li>' + i.qty + ' x ' + esc(i.name) + ' — ' + f(i.price * i.qty) + '</li>';
      }).join('');
      return '<div class="unpaid-card">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + '</div>' +
        '<ul class="unpaid-items">' + items + '</ul>' +
        '<div class="unpaid-totals">Totali: ' + f(u.total) + ' · Paguar: ' + f(u.paid) + ' · Mbetja: ' + f(u.remaining) + '</div>' +
        (can('RESOLVE_UNPAID') ? '<button class="unpaid-resolve" onclick="resolveUnpaid(' + u.id + ')">Shëno Paguar</button>' : '') +
      '</div>';
    }).join('');
  }
  if (resolved.length) {
    html += '<div class="sec-t" style="color:var(--color-success);margin-top:20px;margin-bottom:10px">Të Shlyer (' + resolved.length + ')</div>';
    html += resolved.map(function (u) {
      return '<div class="unpaid-card resolved">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount" style="color:var(--color-success)">' + f(u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + ' · Shlyer: ' + esc(u.resolvedAt || '-') + '</div>' +
      '</div>';
    }).join('');
  }
  el.innerHTML = html;
}


