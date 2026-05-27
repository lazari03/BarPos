// ─── Fiscalization Settings UI ────────────────────────────────────────

function _fiscalStatusEl() {
  return document.getElementById('fiscal-config-status');
}

function _setFiscalStatus(msg, isError) {
  var el = _fiscalStatusEl();
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? 'var(--color-danger)' : 'var(--color-success, #2ecc71)';
}

// Load current URL from server (auth string is write-only — never fetched)
function loadFiscalConfig() {
  fetch('/api/fiscalization/config', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
      if (!data) return;
      var urlEl  = document.getElementById('set-fiscal-url');
      var authEl = document.getElementById('set-fiscal-auth');
      var saveBtn = document.querySelector('[onclick="saveFiscalConfig()"]');
      if (urlEl && data.url) urlEl.value = data.url;

      if (data.source === 'env') {
        // Configured via .env — lock the fields, user edits .env directly
        if (urlEl)   { urlEl.disabled  = true; }
        if (authEl)  { authEl.disabled = true; authEl.placeholder = '(set via EASYPOS_AUTH in .env)'; }
        if (saveBtn) { saveBtn.disabled = true; }
        _setFiscalStatus('✓ Konfiguruar nga .env (EASYPOS_URL / EASYPOS_AUTH) · ' + (data.url || ''), false);
      } else if (data.configured) {
        _setFiscalStatus('✓ Konfigurimi është aktiv · ' + (data.url || '') + ' · Lëreni Authorization bosh për ta mbajtur.', false);
      }
    })
    .catch(function() {});
}

function saveFiscalConfig() {
  var urlEl  = document.getElementById('set-fiscal-url');
  var authEl = document.getElementById('set-fiscal-auth');
  var url    = urlEl  ? urlEl.value.trim()  : '';
  var auth   = authEl ? authEl.value.trim() : '';

  if (!url) { _setFiscalStatus('URL-ja nuk mund të jetë bosh.', true); return; }

  fetch('/api/fiscalization/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ url: url, auth: auth || undefined })
  })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data && data.ok) {
        _setFiscalStatus('Ruajtur me sukses!', false);
        if (authEl) authEl.value = '';
      } else {
        _setFiscalStatus('Gabim: ' + (data && data.error ? data.error : 'unknown'), true);
      }
    })
    .catch(function(err) {
      _setFiscalStatus('Gabim rrjeti: ' + err.message, true);
    });
}

function testFiscalConnection() {
  _setFiscalStatus('Duke testuar lidhjen...', false);
  fetch('/api/fiscalization/test', { credentials: 'include' })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data && data.ok) {
        _setFiscalStatus('✓ Lidhja me easyPos funksionon!', false);
      } else {
        _setFiscalStatus('✗ Lidhja dështoi: ' + (data && data.error ? data.error : 'unknown'), true);
      }
    })
    .catch(function(err) {
      _setFiscalStatus('✗ Gabim rrjeti: ' + err.message, true);
    });
}

// Auto-load config when settings view is opened
(function () {
  var orig = window.goSettings;
  window.goSettings = function () {
    if (typeof orig === 'function') orig.apply(this, arguments);
    loadFiscalConfig();
  };
})();
