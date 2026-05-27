(function () {
  var state = {
    mode: 'ok',
    text: '',
    retrying: false
  };
  var retryHandler = null;

  function el(id) {
    return document.getElementById(id);
  }

  function render() {
    var box = el('sync-health');
    var text = el('sync-health-text');
    var button = el('sync-health-retry');
    if (!box || !text || !button) return;
    text.textContent = state.text || 'Lidhja me serverin u ndërpre.';
    button.disabled = state.retrying;
    button.textContent = state.retrying ? 'Po provoj...' : 'Riprovo';
    box.className = '';
    if (state.mode !== 'ok') box.classList.add('show');
    if (state.mode === 'warn') box.classList.add('is-warn');
    if (state.mode === 'retrying') box.classList.add('is-retrying');
    box.style.display = state.mode === 'ok' ? 'none' : 'block';
  }

  function setSyncHealth(mode, text) {
    state.mode = mode || 'warn';
    state.text = text || '';
    state.retrying = mode === 'retrying';
    render();
  }

  function clearSyncHealth() {
    state.mode = 'ok';
    state.text = '';
    state.retrying = false;
    render();
  }

  function syncHealthFetch(url, options, timeoutMs) {
    var request = Object.assign({}, options || {});
    var controller = typeof AbortController === 'function'
      ? new AbortController()
      : null;
    var timer = null;
    if (controller) request.signal = controller.signal;
    if (controller && timeoutMs) {
      timer = setTimeout(function () {
        controller.abort();
      }, timeoutMs);
    }
    return fetch(url, request).catch(function (error) {
      var err = error || new Error('Request failed');
      if (err.name === 'AbortError') {
        err.syncMessage = 'Serveri nuk u përgjigj. Shtyp Riprovo.';
      } else {
        err.syncMessage = 'Lidhja me serverin u ndërpre. Shtyp Riprovo.';
      }
      throw err;
    }).finally(function () {
      if (timer) clearTimeout(timer);
    });
  }

  function setSyncRetryHandler(fn) {
    retryHandler = typeof fn === 'function' ? fn : null;
  }

  function retryAppConnection() {
    if (state.retrying || typeof retryHandler !== 'function') return;
    setSyncHealth('retrying', 'Po rilidhem me serverin...');
    Promise.resolve(retryHandler())
      .then(function (ok) {
        if (ok === false) {
          setSyncHealth('warn', 'Riprovo përsëri pas pak.');
          return;
        }
        clearSyncHealth();
      })
      .catch(function (error) {
        setSyncHealth('warn', error && error.syncMessage
          ? error.syncMessage
          : 'Lidhja nuk u rikthye. Provo përsëri.');
      });
  }

  window.addEventListener('offline', function () {
    setSyncHealth('warn', 'Lidhja e pajisjes ra. Shtyp Riprovo pasi të kthehet.');
  });

  window.addEventListener('online', function () {
    if (state.mode !== 'ok') {
      setSyncHealth('warn', 'Lidhja u kthye. Shtyp Riprovo për rifreskim.');
    }
  });

  window.setSyncHealth = setSyncHealth;
  window.clearSyncHealth = clearSyncHealth;
  window.syncHealthFetch = syncHealthFetch;
  window.setSyncRetryHandler = setSyncRetryHandler;
  window.retryAppConnection = retryAppConnection;
})();
