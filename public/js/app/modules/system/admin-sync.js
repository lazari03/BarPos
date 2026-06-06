// ─── Keyboard Shortcuts ──────────────────────────────────────────────

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') mClose();
  if (e.key === 'Enter') {
    var tgt = e.target || null;
    var tag = tgt && tgt.tagName ? String(tgt.tagName).toLowerCase() : '';
    if (tgt && tgt.isContentEditable) return;
    if (tag === 'textarea' && !e.ctrlKey && !e.metaKey) return;
    if (tag === 'button') return;

    if (document.getElementById('login-screen').style.display !== 'none') {
      doLogin();
      return;
    }
    if (S.mod) {
      if (S.mod === 'tbl')   doSaveTable();
      else if (S.mod === 'prod')  doAddProd();
      else if (S.mod === 'part')  doPartial();
      else if (S.mod === 'split') applySplitSelectionToPartial();
      else if (S.mod === 'editp') doEditProd();
      else if (S.mod === 'waiter') doAddWaiter();
      else if (S.mod === 'confirm') doConfirmModal();
      else if (S.mod === 'note') saveOrderNote();
      else if (S.mod === 'transfer') submitTransferModal();
    }
  }
});


// ─── Waiter Management (Admin only) ─────────────────────────────

function rWaiters() {
  if (_waitersController) _waitersController.rWaiters();
}

async function doAddWaiter() {
  if (_waitersController) await _waitersController.doAddWaiter();
}

function delWaiter(username) {
  if (_waitersController) _waitersController.delWaiter(username);
}


// ─── Toast Notification ──────────────────────────────────────────────

function toast(msg, type) {
  if (_uiController) _uiController.toast(msg, type);
  else { var el = document.getElementById('toast'); el.textContent = msg; el.className = 'show' + (type ? ' ' + type : ''); setTimeout(function () { el.className = ''; }, 2500); }
}


// ─── Mobile Menu ─────────────────────────────────────────────────────

function toggleMobileMenu() {
  if (_uiController) _uiController.toggleMobileMenu();
}

function closeMobileMenu() {
  if (_uiController) _uiController.closeMobileMenu();
}


// ─── Order Notification Sound & Badge (Admin) ────────────────────────

function playNotifySound() {
  if (_uiController) _uiController.playNotifySound();
}

function checkNewOrders(newCount) {
  if (_uiController) _uiController.checkNewOrders(newCount);
}

function dismissNotify() {
  if (_uiController) _uiController.dismissNotify();
}

function requestNotifyPermission() {
  if (_uiController) _uiController.requestNotifyPermission();
}

if (_uiController) _uiController.setupMobileNavigation();


// ─── Full Reset (Admin) ──────────────────────────────────────────────

function doFullReset() {
  if (!can('FULL_RESET')) { toast('Vetëm admini!', 'er'); return; }
  openConfirmModal({
    title: 'Reset Total',
    text: 'Kjo do fshijë tavolinat, porositë, arkivën, regjistrin dhe faturat e papaguara.\n\nKy veprim nuk kthehet mbrapsht.',
    confirmLabel: 'Reset',
    danger: true,
    onConfirm: function () {
      _syncRecovering = true;
      _syncFetch('/full-reset', { method: 'POST' }, 9000)
        .then(function (resp) {
          if (resp.status === 401) throw { type: 'auth' };
          if (!resp.ok) {
            throw {
              type: 'reset',
              syncMessage: 'Reseti dështoi. Shtyp Riprovo ose provo përsëri.'
            };
          }
          return resp.json();
        })
        .then(function () {
          return _reloadLatestSyncState();
        })
        .then(function (ok) {
          if (!ok) {
            throw {
              type: 'reload',
              syncMessage: 'Reseti u krye, por gjendja nuk u rifreskua.'
            };
          }
          goDash();
          toast('Sistemi u resetua plotësisht', 'ok');
        })
        .catch(function (error) {
          if (error && error.type === 'auth') {
            toast('Seanca skadoi. Hyr përsëri.', 'er');
            doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
            return;
          }
          _markSyncWarn(_syncProblemMessage(
            error,
            'Reseti dështoi. Shtyp Riprovo ose provo përsëri.'
          ));
          toast('Reseti nuk u përfundua', 'er');
        })
        .finally(function () {
          _syncRecovering = false;
        });
    }
  });
}


// ─── DB Health Indicator ────────────────────────────────────────────
var _healthInterval = null;

function _updateHealthDot(ok, title) {
  var dot = document.getElementById('db-health');
  if (!dot) return;
  dot.className = 'db-health ' + (ok ? 'ok' : 'error');
  dot.title = title || (ok ? 'Database: connected' : 'Database: error');
}

function _pollDbHealth() {
  fetch('/api/health', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      _updateHealthDot(d.ok, d.ok
        ? 'DB: ' + d.products + ' products, ' + d.openTables + ' open tables, ' + d.archiveEntries + ' archive entries'
        : 'DB error: ' + d.error);
    })
    .catch(function () { _updateHealthDot(false, 'DB: cannot reach server'); });
}

function startHealthPolling() {
  if (_healthInterval) return;
  _pollDbHealth();
  _healthInterval = setInterval(_pollDbHealth, 30000);
}

function stopHealthPolling() {
  if (_healthInterval) { clearInterval(_healthInterval); _healthInterval = null; }
  var dot = document.getElementById('db-health');
  if (dot) dot.className = 'db-health';
}

// ─── Sync & Bootstrap ────────────────────────────────────────────────

var _syncVersion = 0;
var _syncInterval = null;
var _iAmSaving = false;
var _syncRecovering = false;
var _syncMergeService = (typeof window.createSyncMergeService === 'function')
  ? window.createSyncMergeService()
  : null;

function waitForPendingSync(timeoutMs) {
  var timeout = typeof timeoutMs === 'number' ? timeoutMs : 5000;
  var startedAt = Date.now();
  return new Promise(function (resolve) {
    (function poll() {
      if (!_saving && !_dirty && !_iAmSaving) {
        resolve(true);
        return;
      }
      if (Date.now() - startedAt >= timeout) {
        resolve(false);
        return;
      }
      setTimeout(poll, 80);
    })();
  });
}

function _refreshCurrentViewAfterSync() {
  ld();
  rSB();
  rTop();
  if (typeof rPartyModeUI === 'function') rPartyModeUI();
  var curView = document.querySelector('.view.act');
  if (!curView) return;
  var id = curView.id;
  if (id === 'v-dash') {
    // Don't re-render during an active chip drag
    if (typeof _mapDragState !== 'undefined' && _mapDragState) return;
    rDash();
  }
  else if (id === 'v-table') {
    if (S.cur && gT(S.cur)) { rBill(); rGrid(); }
    else goDash();
  }
  else if (id === 'v-unpaid') rUnpaid();
  else if (id === 'v-settings') { rBarNameSettings(); rSlotsSettings(); rEodReports(); rInventorySettings(); rTopProducts(); rAnalyticsSection(); rBackups(); rPartyModeUI(); }
  else if (id === 'v-inventory') rInventoryPage();
  else if (id === 'v-archive') rArchivePage();
  else if (id === 'v-waiters') rWaiters();
  else if (id === 'v-prods') rProds();
}

function _reloadLatestSyncState() {
  return new Promise(function (resolve) {
    loadFromFile(function (ok) {
      _refreshCurrentViewAfterSync();
      resolve(ok !== false);
    });
  });
}

function _captureSyncPayload() {
  if (typeof captureClientSyncSnapshot === 'function') {
    return captureClientSyncSnapshot();
  }
  return {
    state: {
      tables: S.tables,
      orders: S.orders,
      products: S.products,
      ntid: S.ntid,
      noid: S.noid,
      npid: S.npid,
      nbid: S.nbid,
      cur: S.cur,
      mod: S.mod,
      epid: S.epid
    },
    archive: _archive,
    log: _log,
    unpaid: _unpaid,
    waiters: _waiters,
    eodReports: _eodReports,
    inventory: _inventory,
    settings: _settings
  };
}

function _syncFetch(url, options, timeoutMs) {
  if (typeof syncHealthFetch === 'function') {
    return syncHealthFetch(url, options, timeoutMs);
  }
  return fetch(url, options || {});
}

function _syncProblemMessage(error, fallback) {
  if (error && error.syncMessage) return error.syncMessage;
  return fallback || 'Lidhja me serverin u ndërpre. Shtyp Riprovo.';
}

function _markSyncHealthy() {
  if (typeof clearSyncHealth === 'function') clearSyncHealth();
}

function _markSyncWarn(message) {
  if (typeof setSyncHealth === 'function') {
    setSyncHealth('warn', message);
  }
}

function _loadSyncVersion() {
  return _syncFetch('/api/version', null, 5000)
    .then(function (resp) {
      if (resp.status === 401) throw { type: 'auth' };
      if (!resp.ok) throw { type: 'version' };
      return resp.json();
    })
    .then(function (data) {
      if (data.version) _syncVersion = data.version;
      _markSyncHealthy();
      return data;
    })
    .catch(function (error) {
      if (error && error.type === 'auth') throw error;
      _markSyncWarn(_syncProblemMessage(
        error,
        'Serveri nuk po përgjigjet. Shtyp Riprovo.'
      ));
      throw error;
    });
}

function _drainPendingSaveForRetry() {
  if (!_dirty && !_saving && !_iAmSaving) return Promise.resolve(true);
  if (!_saving && !_iAmSaving) saveToFile();
  return waitForPendingSync(7000).then(function (done) {
    if (!done && (_dirty || _saving || _iAmSaving)) {
      throw {
        type: 'save-timeout',
        syncMessage: 'Ruajtja mbeti pezull. Shtyp Riprovo përsëri.'
      };
    }
    return true;
  });
}

function retrySyncConnection() {
  if (!_currentUser || !_currentUser.username) return Promise.resolve(false);
  return _loadSyncVersion()
    .then(function () {
      return _drainPendingSaveForRetry();
    })
    .then(function () {
      _syncRecovering = true;
      return _reloadLatestSyncState();
    })
    .then(function (ok) {
      if (!ok) {
        throw {
          type: 'reload',
          syncMessage: 'Gjendja nuk u rifreskua. Shtyp Riprovo përsëri.'
        };
      }
      _markSyncHealthy();
      toast('Aplikacioni u rilidh.', 'ok');
      return true;
    })
    .catch(function (error) {
      if (error && error.type === 'auth') {
        doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
        return false;
      }
      throw error;
    })
    .finally(function () {
      _syncRecovering = false;
    });
}

function doManualSave() {
  var btn = document.getElementById('tb-save-btn');
  if (btn) {
    btn.classList.add('saving');
    btn.disabled = true;
  }

  // Build a summary of what's being saved
  var openCount   = S.tables.filter(function (t) { return t.open; }).length;
  var orderCount  = S.orders.length;
  var prodCount   = S.products.length;
  var archiveDays = Object.keys(_archive || {}).length;

  saveToFile();

  var waitMs = _saving ? 1800 : 900;
  setTimeout(function () {
    if (btn) {
      btn.classList.remove('saving');
      btn.disabled = false;
    }
    if (!_dirty && !_saving) {
      var parts = [];
      if (openCount  > 0) parts.push(openCount  + ' tavolina');
      if (orderCount > 0) parts.push(orderCount + ' porosi');
      if (prodCount  > 0) parts.push(prodCount  + ' produkte');
      if (archiveDays > 0) parts.push(archiveDays + ' ditë arkivë');
      toast('Ruajtur: ' + (parts.length ? parts.join(' · ') : 'Gjithçka'), 'ok');
    } else if (_dirty) {
      toast('Ruajtja ende në progres...', 'ok');
    }
  }, waitMs);
}

function startSync() {
  if (_syncInterval) return;
  startHealthPolling();
  if (typeof setSyncRetryHandler === 'function') {
    setSyncRetryHandler(retrySyncConnection);
  }
  if (_currentUser && _currentUser.username) {
    _loadSyncVersion().catch(function (error) {
      if (error && error.type === 'auth') {
        doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
      }
    });
  }

  _syncInterval = setInterval(function () {
    if (!_currentUser || !_currentUser.username) return;
    if (_iAmSaving) return;
    if (_syncRecovering) return;
    var prevVersion = _syncVersion;
    _loadSyncVersion().then(function (d) {
      // Always keep _syncVersion current so saves don't hit a stale baseVersion
      if (d.version && d.version !== prevVersion) {
        loadFromFile(function () {
          var newOrderCount = S.orders.reduce(function (s, o) { return s + o.qty; }, 0);
          checkNewOrders(newOrderCount);
          _refreshCurrentViewAfterSync();
        });
      }
    }).catch(function (error) {
      if (error && error.type === 'auth') {
        doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
      }
    });
  }, 2000);
}

function _postSyncPayload(payloadData) {
  var requestData = JSON.parse(JSON.stringify(payloadData || {}));
  if (_syncVersion) requestData.baseVersion = _syncVersion;
  if (typeof getSyncBaseSnapshot === 'function') {
    var baseSnapshot = getSyncBaseSnapshot();
    if (baseSnapshot) requestData.syncBase = baseSnapshot;
  }
  return _syncFetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestData, null, 2)
  }, 9000).then(function (resp) {
    if (resp.status === 401) throw { type: 'auth' };
    if (resp.status === 409) {
      _markSyncHealthy();
      return resp.json().then(function (data) {
        throw { type: 'conflict', data: data };
      });
    }
    if (!resp.ok) {
      throw {
        type: 'save',
        syncMessage: 'Serveri nuk e ruajti gjendjen. Shtyp Riprovo.'
      };
    }
    return resp.json();
  }).then(function (resp) {
    var data = resp;
    if (data.version) _syncVersion = data.version;
    if (data.snapshot && typeof applyClientSyncSnapshot === 'function') {
      applyClientSyncSnapshot(data.snapshot);
      if (typeof setSyncBaseSnapshot === 'function') {
        setSyncBaseSnapshot(data.snapshot);
      }
      _refreshCurrentViewAfterSync();
      if (data.merged) toast('Ndryshimet u bashkuan në server.', 'ok');
    } else if (typeof setSyncBaseSnapshot === 'function') {
      setSyncBaseSnapshot(payloadData);
    }
    _markSyncHealthy();
    return data;
  }).catch(function (error) {
    if (error && (error.type === 'auth' || error.type === 'conflict')) {
      throw error;
    }
    _markSyncWarn(_syncProblemMessage(
      error,
      'Ruajtja dështoi. Shtyp Riprovo.'
    ));
    throw error;
  });
}

function _recoverSyncConflict(localPayload, conflictData) {
  if (!_syncMergeService || typeof getSyncBaseSnapshot !== 'function') {
    throw new Error('Merge service missing');
  }
  if (conflictData && conflictData.latestVersion) {
    _syncVersion = conflictData.latestVersion;
  }
  _syncRecovering = true;
  return _syncFetch('/api/data', null, 7000)
    .then(function (resp) {
      if (resp.status === 401) throw { type: 'auth' };
      if (!resp.ok) throw new Error('Latest sync state unavailable');
      return resp.json();
    })
    .then(function (latestData) {
      var baseSnapshot = getSyncBaseSnapshot();
      if (!baseSnapshot) throw new Error('Base snapshot missing');
      var merged = _syncMergeService.mergeSnapshots(
        baseSnapshot,
        localPayload,
        latestData
      );
      if (typeof applyClientSyncSnapshot === 'function') {
        applyClientSyncSnapshot(merged);
      }
      if (latestData.version) _syncVersion = latestData.version;
      return _postSyncPayload(_captureSyncPayload());
    })
    .then(function (result) {
      _markSyncHealthy();
      _refreshCurrentViewAfterSync();
      toast('Ndryshimet u bashkuan dhe u ruajtën.', 'ok');
      return result;
    })
    .catch(function (error) {
      if (error && error.type === 'auth') throw error;
      _markSyncWarn(_syncProblemMessage(
        error,
        'Konflikti nuk u rikuperua. Shtyp Riprovo.'
      ));
      throw error;
    })
    .finally(function () {
      _syncRecovering = false;
    });
}

saveToFile = function () {
  if (!_currentUser || !_currentUser.username) return;
  _dirty = true;
  if (_saving || _syncRecovering) return;
  _iAmSaving = true;
  _saving = true;
  _dirty = false;
  var payloadData = _captureSyncPayload();
  _postSyncPayload(payloadData)
    .catch(function (e) {
      if (e && e.type === 'auth') {
        toast('Seanca skadoi. Hyr përsëri.', 'er');
        doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
        return;
      }
      if (e && e.type === 'conflict') {
        toast('Ndryshim nga pajisje tjetër. Po bashkoj gjendjen.', 'er');
        return _recoverSyncConflict(payloadData, e.data).catch(function (error) {
          if (error && error.type === 'auth') {
            toast('Seanca skadoi. Hyr përsëri.', 'er');
            doLogout({ skipAudit: true, skipServerLogout: true, immediate: true });
            return;
          }
          toast('Konflikt sinkronizimi. Po rifreskoj gjendjen.', 'er');
          return _reloadLatestSyncState();
        });
      }
      // Mark dirty so the payload is retried on the next sv() call
      _dirty = true;
      toast('GABIM: Fatura/raporti nuk u ruajt! Kontrollo lidhjen me serverin dhe provo përsëri.', 'er');
    })
    .finally(function () {
      _saving = false;
      _iAmSaving = false;
      if (_dirty) saveToFile();
    });
};

Promise.resolve(typeof restoreServerSession === 'function' ? restoreServerSession() : false)
  .then(function (restored) {
    if (!restored) document.getElementById('login-screen').style.display = 'flex';
    startSync();
  })
  .catch(function () {
    document.getElementById('login-screen').style.display = 'flex';
    startSync();
  });
