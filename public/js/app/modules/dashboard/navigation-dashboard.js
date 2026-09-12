// ─── Navigation ──────────────────────────────────────────────────────
var _dashMode    = localStorage.getItem('dashMode')    || 'list';
var _mapArea     = localStorage.getItem('mapArea')     || 'inside';
var _mapDragState = null;
var _mapDragLockUntil = 0; // timestamp — suppress sync re-renders after drag

// ─── Dynamic Areas ───────────────────────────────────────────────────
var DEFAULT_AREAS = [
  { key: 'inside',  label: 'Brenda' },
  { key: 'outside', label: 'Jashtë' }
];

function getConfiguredAreas() {
  return (_settings && Array.isArray(_settings.areas) && _settings.areas.length)
    ? _settings.areas
    : DEFAULT_AREAS;
}

function getAreaLabel(key) {
  var found = getConfiguredAreas().find(function(a) { return a.key === key; });
  return found ? found.label : key;
}

function getAreaKeys() {
  return getConfiguredAreas().map(function(a) { return a.key; });
}

function setDashMode(mode) {
  _dashMode = mode;
  localStorage.setItem('dashMode', mode);
  rDash();
}

function setMapArea(area) {
  _mapArea = area;
  localStorage.setItem('mapArea', area);
  rDash();
}

function _ensureValidMapArea() {
  var keys = getAreaKeys();
  if (keys.indexOf(_mapArea) === -1) {
    _mapArea = keys[0] || 'inside';
    localStorage.setItem('mapArea', _mapArea);
  }
}

function goDash() {
  sv2('v-dash');
  sn('nav-dash');
  document.getElementById('tb-ttl').textContent = 'Paneli';
  S.cur = null;
  var uw = document.getElementById('dash-unpaid-wrap');
  if (uw) uw.remove();
  var cw = document.getElementById('dash-closed-wrap');
  if (cw) cw.remove();
  rSB();
  rDash();
  if (typeof rRestoreCurrentDayAction === 'function') rRestoreCurrentDayAction();
}

function _hideDashTopBtns() {
  _setTopbarDashBtns(false);
}

function goProds() {
  _hideDashTopBtns();
  sv2('v-prods');
  sn('nav-prods');
  document.getElementById('tb-ttl').textContent = 'Produktet';
  S.cur = null;
  rSB();
  rProds();
  setTimeout(function () {
    var searchInput = document.getElementById('prod-search');
    if (searchInput) searchInput.focus();
  }, 40);
}

function goInventory() {
  if (!can('VIEW_SETTINGS')) { toast('Vetëm admini!', 'er'); return; }
  _hideDashTopBtns();
  sv2('v-inventory');
  sn('nav-inventory');
  document.getElementById('tb-ttl').textContent = 'Inventari';
  S.cur = null;
  rSB();
  rInventoryPage();
}

function goUnpaid() {
  _hideDashTopBtns();
  sv2('v-unpaid');
  sn('nav-unpaid');
  document.getElementById('tb-ttl').textContent = 'Pa Paguar';
  S.cur = null;
  rSB();
  rUnpaid();
}

function goWaiters() {
  if (!can('MANAGE_WAITERS')) { toast('Vetëm admini!', 'er'); return; }
  _hideDashTopBtns();
  sv2('v-waiters');
  sn('nav-waiters');
  document.getElementById('tb-ttl').textContent = 'Stafi';
  S.cur = null;
  rSB();
  rWaiters();
}

function goArchive() {
  if (!can('VIEW_ARCHIVE')) { toast('Vetëm admini!', 'er'); return; }
  _hideDashTopBtns();
  sv2('v-archive');
  sn('nav-archive');
  document.getElementById('tb-ttl').textContent = 'Arkiva';
  S.cur = null;
  rSB();
  rArchivePage();
}

function openStab(btn) {
  var tabId = btn.getAttribute('data-tab');
  document.querySelectorAll('.stab-bar .stab').forEach(function (b) { b.classList.remove('active'); });
  document.querySelectorAll('#v-settings .stab-panel').forEach(function (p) { p.style.display = 'none'; });
  btn.classList.add('active');
  var panel = document.getElementById(tabId);
  if (panel) panel.style.display = '';
  // Stop live bills refresh when leaving analytics tab
  if (tabId !== 'stab-analytics' && typeof stopLiveBillsRefresh === 'function') stopLiveBillsRefresh();
}

function goSettings() {
  if (!can('VIEW_SETTINGS')) { toast('Vetëm admini!', 'er'); return; }
  _hideDashTopBtns();
  sv2('v-settings');
  sn('nav-settings');
  document.getElementById('tb-ttl').textContent = 'Cilësimet';
  S.cur = null;
  // Reset to first tab
  var firstBtn = document.querySelector('.stab-bar .stab');
  if (firstBtn) openStab(firstBtn);
  rSB();
  rBarNameSettings();
  rAreasSettings();
  rSlotsSettings();
  rEodReports();
  rInventorySettings();
  rTopProducts();
  rAnalyticsSection();
  rBackups();
  if (typeof rFinanceSummary === 'function') rFinanceSummary();
  if (typeof rActiveShiftStatus === 'function') rActiveShiftStatus();
}

function goTable(id) {
  var t = gT(id);
  if (!t) return;
  if (!canViewTable(t)) {
    toast('Nuk mund të hapësh tavolinat e stafit tjetër.', 'er');
    goDash();
    return;
  }
  _hideDashTopBtns();
  S.cur = id;
  sv2('v-table');
  sn(null);
  var areaLabel = getAreaLabel(t.area || 'inside');
  document.getElementById('tb-ttl').textContent = t.name;
  document.getElementById('cur-tn').textContent = t.name + ' — ' + areaLabel;
  document.getElementById('cur-ts').textContent = 'Hapur në orën ' + t.at;
  document.getElementById('psearch').value = '';  // Ownership-based UI: hide product grid + close btn for non-owners
  if (typeof _pCat !== 'undefined') _pCat = null;
  var owns = isOwner(t);
  document.getElementById('prod-p').style.display = owns ? '' : 'none';
  var clsBtn = document.querySelector('.py-cls');
  if (clsBtn) clsBtn.style.display = owns ? '' : 'none';
  var rnBtn = document.getElementById('cur-tn-edit');
  if (rnBtn) rnBtn.style.display = owns ? '' : 'none';
  var tfBtn = document.querySelector('.py-transfer');
  if (tfBtn) tfBtn.style.display = can('TRANSFER_TABLE') ? '' : 'none';
  var mgBtn = document.querySelector('.py-merge');
  if (mgBtn) mgBtn.style.display = can('TRANSFER_TABLE') ? '' : 'none';  rSB();
  rGrid();
  rBill();
  setTimeout(function () {
    var psearch = document.getElementById('psearch');
    if (psearch && isOwner(t)) psearch.focus();
  }, 40);
}

function currentCollectedRevenue() {
  var openCollected = myOpenT().reduce(function (sum, table) {
    return sum + Number(table.paid || 0);
  }, 0);
  return shiftPaidRevenue() + openCollected;
}

function currentOutstandingAmount() {
  var openOutstanding = myOpenT().reduce(function (sum, table) {
    return sum + debt(table);
  }, 0);
  var closedOutstanding = getUnpaid().filter(function (entry) {
    return !entry.resolved;
  }).reduce(function (sum, entry) {
    if (entry.remaining != null && entry.remaining !== '') return sum + Number(entry.remaining || 0);
    return sum + Math.max(0, Number(entry.total || 0) - Number(entry.paid || 0));
  }, 0);
  return openOutstanding + closedOutstanding;
}


// ─── Render: Top Bar ─────────────────────────────────────────────────

function rTop() {
  var op = myOpenT(), unp = 0;
  op.forEach(function (t) {
    var s = stat(t);
    if (s === 'unpaid' || s === 'partial') unp++;
  });
  var closedUnpaid = getUnpaid().filter(function (u) { return !u.resolved; }).length;
  document.getElementById('ts-r').textContent = f(currentCollectedRevenue());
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
  var dg = document.getElementById('daily-grid');
  var dn = document.getElementById('daily-note');
  if (!dg || !dn) return;
  dg.innerHTML =
    '<div class="repc"><div class="rv">' + f(dailyCollectedRevenue()) + '</div><div class="rl">Të Arkëtuara</div></div>' +
    '<div class="repc"><div class="rv">' + f(dailyRevenue()) + '</div><div class="rl">Totali i Faturuar</div></div>' +
    '<div class="repc"><div class="rv">' + f(dailyOutstandingAmount()) + '</div><div class="rl">Në Borxh</div></div>' +
    '<div class="repc"><div class="rv">' + dailyItemsSold() + '</div><div class="rl">Artikuj të Shitur</div></div>';
  dn.textContent = 'Shifti: ' + shiftLabel() + ' · Vetëm tavolinat e mbyllura · Tavolina: ' + dailyClosedCount() + ' · Artikuj të anuluar: ' + dailyCancels();
}


// ─── Render: Dashboard ──────────────────────────────────────────────

function _renderTableCard(t) {
  var s = stat(t), tt = tot(t.id), d = debt(t);
  var items = S.orders.filter(function (o) { return o.tid === t.id; }).length;
  var area = t.area || 'inside';
  var statusMeta = archiveStatusMeta(s);
  var bg = '<span class="badge ' + statusMeta.className + '">' + statusMeta.label + '</span>';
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

function _renderDashExtraSections() {
  var unpaidList = getUnpaid().filter(function (u) {
    return !u.resolved;
  });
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
  if (!can('VIEW_DEBT_INFO') || unpaidList.length === 0) {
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
    closedGrid.innerHTML = '';
    return;
  }

  closedEl.style.display = '';
  closedGrid.innerHTML = recentClosed.map(function (ct) {
    var statusMeta = archiveStatusMeta(ct.status);
    return '<div class="tcard closed-card">' +
      '<div class="tc-n">' + esc(ct.table) + '</div>' +
      (can('VIEW_TABLE_TOTALS') ? '<div class="tc-tot">' + f(ct.total) + '</div>' : '') +
      '<div class="tc-bgs"><span class="badge ' + statusMeta.className + '">' + statusMeta.label + '</span></div>' +
      '<div class="tc-items">' + esc(ct.closedAt || '-') + '</div></div>';
  }).join('');
}

// ─── Operations Dropdown ─────────────────────────────────────────────

var _opsDropdownOutsideHandler = null;

function toggleOpsDropdown() {
  var dd = document.getElementById('tb-ops-dd');
  if (!dd) return;
  var isOpen = dd.style.display !== 'none';
  if (isOpen) {
    dd.style.display = 'none';
    if (_opsDropdownOutsideHandler) {
      document.removeEventListener('click', _opsDropdownOutsideHandler);
      _opsDropdownOutsideHandler = null;
    }
  } else {
    dd.style.display = '';
    _opsDropdownOutsideHandler = function (e) {
      var wrap = document.getElementById('tb-ops-wrap');
      if (!wrap || !wrap.contains(e.target)) closeOpsDropdown();
    };
    setTimeout(function () {
      document.addEventListener('click', _opsDropdownOutsideHandler);
    }, 0);
  }
}

function closeOpsDropdown() {
  var dd = document.getElementById('tb-ops-dd');
  if (dd) dd.style.display = 'none';
  if (_opsDropdownOutsideHandler) {
    document.removeEventListener('click', _opsDropdownOutsideHandler);
    _opsDropdownOutsideHandler = null;
  }
}

function _setTopbarDashBtns(visible) {
  var wrap       = document.getElementById('tb-ops-wrap');
  var restoreBtn = document.getElementById('tb-restore-btn');

  if (visible) {
    // Delegate to rShiftBtn — it sets wrapper visibility + all item states
    if (typeof rShiftBtn === 'function') rShiftBtn();
  } else {
    if (wrap) wrap.style.display = 'none';
    closeOpsDropdown();
  }

  if (restoreBtn) restoreBtn.style.display = 'none'; // shown only when needed via rRestoreCurrentDayAction
}

function rDash() {
  rTop();
  _ensureValidMapArea();
  _setTopbarDashBtns(true);

  var op = myOpenT();

  var hdr = document.getElementById('tgrid-hdr');
  if (hdr) {
    var areaTabs = getConfiguredAreas().map(function(o) {
      return '<button class="dash-area-tab' + (_mapArea === o.key ? ' active' : '') + '" onclick="setMapArea(\'' + o.key + '\')">' + o.label + '</button>';
    }).join('');

    hdr.innerHTML =
      '<span class="dash-hdr-controls">' +
        '<span class="dash-area-tabs">' + areaTabs + '</span>' +
        '<span class="dash-mode-btns">' +
          '<button class="dash-mode-btn' + (_dashMode === 'list' ? ' active' : '') + '" onclick="setDashMode(\'list\')">&#9776; Listë</button>' +
          '<button class="dash-mode-btn' + (_dashMode === 'map' ? ' active' : '') + '" onclick="setDashMode(\'map\')">&#9783; Hartë</button>' +
        '</span>' +
      '</span>';
  }

  var tg = document.getElementById('tgrid');
  if (tg) tg.classList.remove('party-on');

  if (_dashMode === 'map') {
    tg.style.display = 'flex';
    tg.style.flexDirection = 'column';
    tg.style.overflowY = 'hidden';
    tg.classList.remove('list-scroll');
    _renderMapView();
    return;
  }

  tg.style.display = '';
  tg.style.flexDirection = '';
  tg.style.overflowY = '';
  tg.classList.add('list-scroll');

  // Build area-grouped list using slots if registered, fallback to plain list
  var areaOrder = getAreaKeys();

  if (S.slots.length > 0) {
    var byArea = {};
    areaOrder.forEach(function (a) { byArea[a] = []; });
    op.forEach(function (t) {
      var area = t.area || 'inside';
      if (!byArea[area]) byArea[area] = [];
      byArea[area].push(t);
    });
    var areasToShow = [_mapArea];
    var html = '';
    areasToShow.forEach(function (area) {
      var group = byArea[area] || [];
      var slotsInArea = S.slots.filter(function (sl) { return (sl.area || 'inside') === area; });
      if (group.length === 0 && slotsInArea.length === 0) return;
      var openInArea = group.filter(function (t) { return stat(t) !== 'paid'; });
      var paidInArea = group.filter(function (t) { return stat(t) === 'paid'; });
      html += '<div class="tgroup">';
      html += '<div class="tgroup-hdr"><span class="tgroup-name">' + getAreaLabel(area) + '</span><span class="tgroup-cnt">' + openInArea.length + ' hapur</span></div>';
      html += '<div class="trow">';
      html += openInArea.map(function (t) { return _renderTableCard(t); }).join('');
      html += paidInArea.map(function (t) { return _renderTableCard(t); }).join('');
      slotsInArea.forEach(function (sl) {
        if (!getSlotSession(sl.id)) {
          html += '<div class="tcard tcard-area-' + area + ' tcard-status-empty" onclick="doOpenSlot(' + sl.id + ')" title="Hap ' + esc(sl.name) + '">' +
            '<div class="tc-n">' + esc(sl.name) + '</div>' +
            '<div class="tc-owner" style="color:var(--color-text-dim)">lirë</div>' +
            '</div>';
        }
      });
      html += '<div class="tcard add-card" style="border-style:dashed" onclick="mOpenSlotAdd()">' +
        '<div class="add-card-icon">+</div><div class="add-card-text">E Re</div></div>';
      html += '</div></div>';
    });
    if (!html) {
      html = '<div class="empty-s"><p>Asnjë tavolinë në këtë zonë.</p></div>';
    }
    tg.innerHTML = html;
    return;
  }

  // No slots — original flat list
  if (op.length === 0) {
    tg.innerHTML = '<div class="empty-s"><div style="font-size:36px;margin-bottom:10px">Tavolinë</div><p>Asnjë tavolinë e hapur. Kliko + Tavolinë e Re për të filluar.</p></div>';
    return;
  }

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

  tg.innerHTML = html;
}

// ─── Map View ────────────────────────────────────────────────────────

function _renderMapView() {
  var tg = document.getElementById('tgrid');
  var chipW = 78, chipH = 56, padX = 14, padY = 14, gapX = 12, gapY = 12, perRow = 7;
  var locked = isMapLocked();
  var isAdmin = typeof can === 'function' && can('VIEW_SETTINGS');

  var html = '<div id="tmap" class="' + (locked ? 'tmap-locked' : 'tmap-editing') + '">';

  // Top-right controls
  html += '<div class="tmap-controls">';
  if (isAdmin) {
    if (locked) {
      html += '<button class="tmap-ctrl-btn" onmousedown="event.stopPropagation()" onclick="event.stopPropagation();unlockMap()">&#128274; Ndrysho Hartën</button>';
    } else {
      html += '<button class="tmap-ctrl-btn tmap-ctrl-save" onmousedown="event.stopPropagation()" onclick="event.stopPropagation();saveAndLockMap()">&#128190; Ruaj & Blloko</button>';
    }
  }
  html += '</div>';

  var visibleSlots = S.slots.filter(function (sl) { return (sl.area || 'inside') === _mapArea; });

  if (S.slots.length === 0) {
    // No slots registered yet
    if (isAdmin) {
      html += '<div class="tmap-empty-state">' +
        '<div class="tmap-empty-icon">&#9783;</div>' +
        '<div class="tmap-empty-title">Harta është bosh</div>' +
        '<div class="tmap-empty-sub">Shkyç hartën dhe shto tavolinat fizike të barit tënd.</div>' +
        (locked ? '<button class="tmap-ctrl-btn" style="margin-top:14px" onclick="unlockMap()">&#128274; Ndrysho Hartën</button>' : '') +
        '</div>';
    } else {
      html += '<div class="tmap-empty-state">' +
        '<div class="tmap-empty-icon">&#9783;</div>' +
        '<div class="tmap-empty-sub">Harta nuk është konfiguruar ende.</div>' +
        '</div>';
    }
  } else if (visibleSlots.length === 0) {
    html += '<div class="tmap-empty-state">' +
      '<div class="tmap-empty-icon">&#9783;</div>' +
      '<div class="tmap-empty-sub">Asnjë tavolinë në këtë zonë.</div>' +
      '</div>';
  } else {
    visibleSlots.forEach(function (slot, i) {
      var area = slot.area || 'inside';
      var col = i % perRow, row = Math.floor(i / perRow);
      var defX = padX + col * (chipW + gapX);
      var defY = padY + row * (chipH + gapY);
      var x = (slot.mapX !== undefined && slot.mapX !== null) ? slot.mapX : defX;
      var y = (slot.mapY !== undefined && slot.mapY !== null) ? slot.mapY : defY;
      var session = getSlotSession(slot.id);
      var s = session ? stat(session) : 'empty';
      var dotClass = (s === 'empty') ? '' : (s === 'paid' ? ' d-paid' : ' d-open');
      var statusLabel = s === 'empty' ? 'lirë' : (s === 'paid' ? 'paguar' : 'hapur');
      var deleteBtn = (!locked && isAdmin)
        ? '<button class="tmap-chip-del" title="Fshi" onclick="event.stopPropagation();doDeleteSlot(' + slot.id + ')">✕</button>'
        : '';
      html += '<div class="tmap-chip tmap-chip-area-' + area + ' tmap-chip-status-' + s + '"' +
        ' data-chipid="slot-' + slot.id + '"' +
        ' style="left:' + x + 'px;top:' + y + 'px">' +
        '<span class="tmap-chip-name">' + esc(slot.name) + '</span>' +
        '<span class="tmap-chip-status-lbl tmap-lbl-' + s + '">' + statusLabel + '</span>' +
        '<span class="tmap-chip-dot' + dotClass + '"></span>' +
        deleteBtn +
        '</div>';
    });
  }

  if (!locked && isAdmin) {
    html += '<button class="tmap-add-btn" onmousedown="event.stopPropagation()" onclick="event.stopPropagation();mOpenSlotAdd()">+ Tavolinë</button>';
  } else if (locked && isAdmin) {
    html += '<button class="tmap-add-btn tmap-add-btn-locked" onmousedown="event.stopPropagation()" onclick="event.stopPropagation();unlockMap()">+ Tavolinë</button>';
  }
  html += '</div>';
  tg.innerHTML = html;

  var tmap = document.getElementById('tmap');
  _mapExpandForSlots();
  if (!locked && isAdmin) {
    tmap.addEventListener('mousedown', _mapMouseDown);
    tmap.addEventListener('touchstart', _mapTouchStart, { passive: false });
  } else {
    // Locked: clicks still navigate to a table
    tmap.addEventListener('click', _mapLockedClick);
  }
}

function _mapLockedClick(e) {
  var chip = _chipFromTarget(e.target);
  if (!chip) return;
  var chipId = chip.dataset.chipid || '';
  if (chipId.indexOf('slot-') === 0) doOpenSlot(parseInt(chipId.slice(5), 10));
}

function unlockMap() {
  setMapLocked(false);
  rDash();
  toast('Harta u shkyç — mund të rregullosh pozicionet', 'ok');
}

function saveAndLockMap() {
  setMapLocked(true);
  rDash();
  toast('Harta u ruajt dhe u bllokua', 'ok');
}

function _areaShort(area) { return getAreaLabel(area); }

function _chipFromTarget(el) {
  while (el && !el.classList.contains('tmap-chip')) el = el.parentElement;
  return el || null;
}

function _mapMouseDown(e) {
  // Don't start drag when clicking the delete button
  if (e.target && e.target.classList && e.target.classList.contains('tmap-chip-del')) return;
  var chip = _chipFromTarget(e.target);
  if (!chip) return;
  e.preventDefault();
  _mapDragState = {
    chip: chip,
    startX: e.clientX, startY: e.clientY,
    origLeft: parseInt(chip.style.left, 10) || 0,
    origTop:  parseInt(chip.style.top,  10) || 0,
    moved: false
  };
  document.addEventListener('mousemove', _mapMouseMove);
  document.addEventListener('mouseup', _mapMouseUp);
  _mapDragState.chip.classList.add('tmap-chip-dragging');
}

function _mapClampPos(chip, x, y) {
  var tmap = document.getElementById('tmap');
  if (!tmap) return { x: x, y: y };
  var mapW = tmap.clientWidth;
  var mapH = tmap.clientHeight;
  var chipW = chip.offsetWidth  || 90;
  var chipH = chip.offsetHeight || 68;
  // Only clamp if the map has real dimensions
  if (mapW > chipW) x = Math.min(x, mapW - chipW - 2);
  if (mapH > chipH) y = Math.min(y, mapH - chipH - 2);
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

function _mapMouseMove(e) {
  if (!_mapDragState) return;
  var dx = e.clientX - _mapDragState.startX;
  var dy = e.clientY - _mapDragState.startY;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) _mapDragState.moved = true;
  var pos = _mapClampPos(_mapDragState.chip, _mapDragState.origLeft + dx, _mapDragState.origTop + dy);
  _mapDragState.chip.style.left = pos.x + 'px';
  _mapDragState.chip.style.top  = pos.y + 'px';
}

function _mapMouseUp() {
  document.removeEventListener('mousemove', _mapMouseMove);
  document.removeEventListener('mouseup', _mapMouseUp);
  if (!_mapDragState) return;
  _mapDragState.chip.classList.remove('tmap-chip-dragging');
  var state = _mapDragState;
  _mapDragState = null;
  _mapHandleEnd(state);
}

function _mapHandleEnd(state) {
  var chipId = state.chip.dataset.chipid || '';
  var slotId = chipId.indexOf('slot-') === 0 ? parseInt(chipId.slice(5), 10) : null;
  if (!state.moved) {
    if (slotId !== null) doOpenSlot(slotId);
    return;
  }
  if (slotId !== null) {
    var sl = getSlot(slotId);
    if (sl) {
      sl.mapX = parseInt(state.chip.style.left, 10);
      sl.mapY = parseInt(state.chip.style.top, 10);
      // Lock sync re-renders for 2s so the save can complete first
      _mapDragLockUntil = Date.now() + 2000;
      saveSlotsLocal();
      _mapExpandForSlots();
      rDash();
      sv();
    }
  }
}

function _mapExpandForSlots() {
  // Map fills available height via flex — no forced minHeight needed
}

function _mapTouchStart(e) {
  // Don't start drag when touching the delete button
  var touchTarget = e.touches[0].target;
  if (touchTarget && touchTarget.classList && touchTarget.classList.contains('tmap-chip-del')) return;
  var chip = _chipFromTarget(touchTarget);
  if (!chip) return;
  e.preventDefault();
  _mapDragState = {
    chip: chip,
    startX: e.touches[0].clientX, startY: e.touches[0].clientY,
    origLeft: parseInt(chip.style.left, 10) || 0,
    origTop:  parseInt(chip.style.top,  10) || 0,
    moved: false
  };
  document.addEventListener('touchmove', _mapTouchMove, { passive: false });
  document.addEventListener('touchend', _mapTouchEnd);
}

function _mapTouchMove(e) {
  if (!_mapDragState) return;
  e.preventDefault();
  var dx = e.touches[0].clientX - _mapDragState.startX;
  var dy = e.touches[0].clientY - _mapDragState.startY;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) _mapDragState.moved = true;
  var pos = _mapClampPos(_mapDragState.chip, _mapDragState.origLeft + dx, _mapDragState.origTop + dy);
  _mapDragState.chip.style.left = pos.x + 'px';
  _mapDragState.chip.style.top  = pos.y + 'px';
}

function _mapTouchEnd() {
  document.removeEventListener('touchmove', _mapTouchMove);
  document.removeEventListener('touchend', _mapTouchEnd);
  if (!_mapDragState) return;
  var state = _mapDragState;
  _mapDragState = null;
  _mapHandleEnd(state);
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
      var rows = paymentRows(u.items || [], u.paid || 0);
      var sums = paymentSummary(u.items || [], u.paid || 0);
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
      return '<div class="unpaid-card">' +
        '<div class="unpaid-top">' +
          '<div class="unpaid-name">' + esc(u.description) + '</div>' +
          '<div class="unpaid-amount">' + f(sums.total > 0 ? sums.unpaid : u.remaining) + '</div>' +
        '</div>' +
        '<div class="unpaid-meta">' + esc(u.table) + ' · ' + esc(u.closedAt) + '</div>' +
        '<ul class="unpaid-items">' + items + '</ul>' +
        '<div class="unpaid-totals">Totali: ' + f(sums.total > 0 ? sums.total : u.total) + ' · Paguar: ' + f(sums.total > 0 ? sums.paid : u.paid) + ' · Mbetja: ' + f(sums.total > 0 ? sums.unpaid : u.remaining) + '</div>' +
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

// ─── Slot Management ─────────────────────────────────────────────────

var _slotEditId  = null;

function _renderSlotAreaSelect(selectedKey) {
  var areas = getConfiguredAreas();
  var sel = selectedKey || _mapArea || (areas[0] && areas[0].key) || 'inside';
  document.getElementById('in-sl-area').innerHTML = areas.map(function(a) {
    return '<option value="' + a.key + '"' + (a.key === sel ? ' selected' : '') + '>' + a.label + '</option>';
  }).join('');
}

function mOpenSlotAdd() {
  _slotEditId = null;
  document.getElementById('slot-modal-title').textContent = 'Regjistro Tavolinë';
  document.getElementById('slot-modal-submit').textContent = 'Regjistro';
  document.getElementById('in-sl-name').value = '';
  _renderSlotAreaSelect();
  mOpen('slot');
}

function mOpenSlotEdit(id) {
  var sl = getSlot(id);
  if (!sl) return;
  _slotEditId = id;
  document.getElementById('slot-modal-title').textContent = 'Ndrysho Tavolinën';
  document.getElementById('slot-modal-submit').textContent = 'Ruaj';
  document.getElementById('in-sl-name').value = sl.name;
  _renderSlotAreaSelect(sl.area || 'inside');
  mOpen('slot');
}

function doSaveSlot() {
  var nm = document.getElementById('in-sl-name').value.trim();
  if (!nm) { toast('Shkruaj emrin e tavolinës', 'er'); return; }
  var area = document.getElementById('in-sl-area').value || 'inside';
  if (_slotEditId !== null) {
    var sl = getSlot(_slotEditId);
    if (sl) { sl.name = nm; sl.area = area; }
  } else {
    S.slots.push({ id: S.nslid++, name: nm, area: area, mapX: null, mapY: null });
  }
  saveSlotsLocal();
  sv();
  mClose();
  rSlotsSettings();
  if (_dashMode === 'map') rDash();
  toast(nm + (_slotEditId !== null ? ' u ndryshua' : ' u regjistrua'), 'ok');
  _slotEditId = null;
}

function doDeleteSlot(id) {
  var sl = getSlot(id);
  if (!sl) return;
  if (getSlotSession(id)) { toast('Mbyll sesionin aktiv para fshirjes', 'er'); return; }
  openConfirmModal({
    title: 'Fshi Tavolinën',
    text: 'Fshi "' + sl.name + '" nga harta? Sesionet e kaluara ruhen në arkivë.',
    confirmLabel: 'Fshi',
    danger: true,
    onConfirm: function () {
      S.slots = S.slots.filter(function (s) { return s.id !== id; });
      saveSlotsLocal();
      sv();
      rSlotsSettings();
      if (_dashMode === 'map') rDash();
      toast('Tavolina u fshi', 'ok');
    }
  });
}

function doOpenSlot(slotId) {
  var sl = getSlot(slotId);
  if (!sl) return;
  var existing = getSlotSession(slotId);
  if (existing) { goTable(existing.id); return; }
  var now = new Date();
  var at = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
  var t = { id: S.ntid++, name: sl.name, open: true, paid: 0, at: at,
    owner: typeof _currentUser !== 'undefined' && _currentUser ? _currentUser.username : (typeof DEFAULT_OWNER !== 'undefined' ? DEFAULT_OWNER : ''),
    area: sl.area || 'inside', capacity: 4, slotId: sl.id };
  S.tables.push(t);
  if (typeof logAction === 'function') logAction('TABLE_OPEN', { tableId: t.id, tableName: t.name, area: t.area, owner: t.owner });
  sv(); rSB(); rDash();
  goTable(t.id);
  toast(t.name + ' u hap', 'ok');
}

function rSlotsSettings() {
  var el = document.getElementById('slots-grid');
  if (!el) return;
  if (S.slots.length === 0) {
    el.innerHTML = '<p style="font-size:12px;color:var(--color-text-muted);margin:0">Nuk ka tavolina të regjistruara. Shto nga harta ose butoni më poshtë.</p>';
    return;
  }
  var html = '';
  getAreaKeys().forEach(function (area) {
    var group = S.slots.filter(function (sl) { return (sl.area || 'inside') === area; });
    if (!group.length) return;
    html += '<div class="slots-area-group">';
    html += '<div class="slots-area-label slots-area-label-compact"><span>' + getAreaLabel(area) + '</span><strong>' + group.length + '</strong></div>';
    html += '<div class="slots-list slots-list-compact">';
    group.forEach(function (sl) {
      var active = !!getSlotSession(sl.id);
      html += '<div class="slot-row slot-row-compact">' +
        '<span class="slot-status-dot' + (active ? ' active' : '') + '"></span>' +
        '<span class="slot-name">' + esc(sl.name) + '</span>' +
        '<span class="slot-actions">' +
          '<button class="slot-action-btn" title="Ndrysho" onclick="mOpenSlotEdit(' + sl.id + ')">✎</button>' +
          '<button class="slot-action-btn slot-action-btn-danger" title="Fshi" onclick="doDeleteSlot(' + sl.id + ')">✕</button>' +
        '</span></div>';
    });
    html += '</div></div>';
  });
  el.innerHTML = html;
}

// ─── Area (Ambient) Management ───────────────────────────────────────

function rAreasSettings() {
  var el = document.getElementById('areas-grid');
  if (!el) return;
  var areas = getConfiguredAreas();
  var html = '<div class="slots-list">';
  areas.forEach(function(a, i) {
    var canDelete = !(a.key === 'inside' && areas.length === 1);
    html += '<div class="slot-row">' +
      '<span class="slot-name" style="font-weight:700">' + esc(a.label) + '</span>' +
      '<span style="font-size:10px;color:var(--color-text-dim);margin-left:6px">' + esc(a.key) + '</span>' +
      '<span class="slot-actions">';
    if (canDelete) {
      html += '<button class="toolbtn toolbtn-danger" style="min-height:26px;padding:0 8px;font-size:10px" onclick="doDeleteArea(\'' + a.key + '\')">Fshi</button>';
    }
    html += '</span></div>';
  });
  html += '</div>';
  el.innerHTML = html;
}

function doAddArea() {
  var labelEl = document.getElementById('in-area-label');
  var label = labelEl ? labelEl.value.trim() : '';
  if (!label) { toast('Shkruaj emrin e ambientit', 'er'); return; }
  var key = label.toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  if (!key) { toast('Emri i pavlefshëm', 'er'); return; }
  var areas = getConfiguredAreas();
  if (areas.find(function(a) { return a.key === key; })) {
    toast('Ky ambient ekziston tashmë', 'er'); return;
  }
  areas.push({ key: key, label: label });
  _settings = _settings || {};
  _settings.areas = areas;
  if (labelEl) labelEl.value = '';
  saveToFile();
  rAreasSettings();
  rDash();
  toast(label + ' u shtua', 'ok');
}

function doDeleteArea(key) {
  var areas = getConfiguredAreas();
  var area = areas.find(function(a) { return a.key === key; });
  if (!area) return;
  var hasTables = S.slots.some(function(sl) { return (sl.area || 'inside') === key; });
  if (hasTables) { toast('Fshi ose zhvendos tavolinat e këtij ambienti para fshirjes', 'er'); return; }
  openConfirmModal({
    title: 'Fshi Ambientin',
    text: 'Fshi "' + area.label + '"? Kjo nuk mund të kthehet.',
    confirmLabel: 'Fshi',
    danger: true,
    onConfirm: function() {
      var newAreas = areas.filter(function(a) { return a.key !== key; });
      _settings.areas = newAreas.length ? newAreas : null;
      if (_mapArea === key) {
        var remaining = getConfiguredAreas();
        _mapArea = remaining.length ? remaining[0].key : 'inside';
        localStorage.setItem('mapArea', _mapArea);
      }
      saveToFile();
      rAreasSettings();
      rDash();
      toast('Ambienti u fshi', 'ok');
    }
  });
}
