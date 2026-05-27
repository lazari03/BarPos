(function () {
  var DEFAULT_CONFIG = Object.freeze({
    mode: 'manual', // manual | mock | api
    environment: 'test', // test | live
    endpoint: '/api/fiscalization/invoices',
    nipt: '',
    businessUnitCode: '',
    operatorCode: '',
    deviceCode: '',
    certificateAlias: ''
  });

  function nowIso() {
    return new Date().toISOString();
  }

  function toLekAmount(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  function normalizeText(value) {
    return String(value == null ? '' : value).trim();
  }

  function sanitizeNipt(value) {
    return normalizeText(value).replace(/\s+/g, '').toUpperCase();
  }

  function cloneConfig(config) {
    return {
      mode: normalizeText(config && config.mode) || DEFAULT_CONFIG.mode,
      environment: normalizeText(config && config.environment) || DEFAULT_CONFIG.environment,
      endpoint: normalizeText(config && config.endpoint) || DEFAULT_CONFIG.endpoint,
      nipt: sanitizeNipt(config && config.nipt),
      businessUnitCode: normalizeText(config && config.businessUnitCode),
      operatorCode: normalizeText(config && config.operatorCode),
      deviceCode: normalizeText(config && config.deviceCode),
      certificateAlias: normalizeText(config && config.certificateAlias)
    };
  }

  function ensureSettingsObject(rawSettings) {
    if (!rawSettings || typeof rawSettings !== 'object') return {};
    return rawSettings;
  }

  function createProductRows(items) {
    return (items || []).map(function (row) {
      var qty = Math.max(0, Number(row && row.qty || 0));
      var price = toLekAmount(row && row.price);
      return {
        name: normalizeText(row && row.name),
        qty: qty,
        unitPriceLek: price,
        lineTotalLek: toLekAmount(qty * price),
        vatRate: Number(row && row.vatRate != null ? row.vatRate : 20)
      };
    }).filter(function (row) {
      return row.name && row.qty > 0;
    });
  }

  function nextLocalReference() {
    return 'BARPOS-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
  }

  function createFiscalizationAdapter(deps) {
    function readSettings() {
      return ensureSettingsObject(deps.getSettingsData ? deps.getSettingsData() : {});
    }

    function writeSettings(nextSettings) {
      if (deps.setSettingsData) deps.setSettingsData(nextSettings);
      return nextSettings;
    }

    function getConfig() {
      var settings = readSettings();
      return cloneConfig(Object.assign({}, DEFAULT_CONFIG, settings.fiscalization || {}));
    }

    function setConfig(partialConfig) {
      var settings = readSettings();
      var current = getConfig();
      settings.fiscalization = cloneConfig(Object.assign({}, current, partialConfig || {}));
      writeSettings(settings);
      return settings.fiscalization;
    }

    function getQueue() {
      var settings = readSettings();
      return Array.isArray(settings.fiscalizationQueue) ? settings.fiscalizationQueue.slice() : [];
    }

    function setQueue(queue) {
      var settings = readSettings();
      settings.fiscalizationQueue = Array.isArray(queue) ? queue.slice() : [];
      writeSettings(settings);
      return settings.fiscalizationQueue;
    }

    function updateQueueEntry(localRef, updater) {
      var queue = getQueue();
      var index = queue.findIndex(function (x) { return x.localReference === localRef; });
      if (index < 0) return null;
      queue[index] = Object.assign({}, queue[index], updater(queue[index]) || {}, {
        updatedAt: nowIso()
      });
      setQueue(queue);
      return queue[index];
    }

    function validateConfig(config) {
      var missing = [];
      if (!config.nipt) missing.push('nipt');
      if (!config.businessUnitCode) missing.push('businessUnitCode');
      if (!config.operatorCode) missing.push('operatorCode');
      if (!config.deviceCode) missing.push('deviceCode');
      if (config.mode === 'api' && !config.endpoint) missing.push('endpoint');

      return {
        ok: missing.length === 0,
        missing: missing
      };
    }

    function buildInvoicePayload(invoice) {
      var cfg = getConfig();
      var rows = createProductRows(invoice && invoice.items);
      var total = toLekAmount(invoice && invoice.total);
      var paid = toLekAmount(invoice && invoice.paid);
      var due = Math.max(0, toLekAmount(total - paid));

      return {
        localReference: nextLocalReference(),
        createdAt: nowIso(),
        environment: cfg.environment,
        nipt: cfg.nipt,
        businessUnitCode: cfg.businessUnitCode,
        operatorCode: cfg.operatorCode,
        deviceCode: cfg.deviceCode,
        invoiceNumber: normalizeText(invoice && invoice.invoiceNumber),
        tableName: normalizeText(invoice && invoice.tableName),
        paymentMethod: normalizeText(invoice && invoice.paymentMethod) || 'cash',
        currency: 'ALL',
        totals: {
          totalLek: total,
          paidLek: paid,
          dueLek: due
        },
        items: rows,
        meta: {
          source: 'BarPOS',
          issuedAt: normalizeText(invoice && invoice.issuedAt) || nowIso(),
          waiter: normalizeText(invoice && invoice.waiter)
        }
      };
    }

    function enqueueInvoice(payload) {
      var queue = getQueue();
      var row = {
        localReference: payload.localReference,
        payload: payload,
        status: 'queued',
        attempts: 0,
        fiscalizationCode: '',
        error: '',
        createdAt: nowIso(),
        updatedAt: nowIso()
      };
      queue.push(row);
      setQueue(queue);
      return row;
    }

    function markBlocked(localRef, reason) {
      return updateQueueEntry(localRef, function (row) {
        return {
          status: 'blocked',
          attempts: Number(row.attempts || 0),
          error: normalizeText(reason)
        };
      });
    }

    function markSuccess(localRef, fiscalizationCode) {
      return updateQueueEntry(localRef, function (row) {
        return {
          status: 'fiscalized',
          attempts: Number(row.attempts || 0) + 1,
          fiscalizationCode: normalizeText(fiscalizationCode),
          error: ''
        };
      });
    }

    function markFailure(localRef, reason) {
      return updateQueueEntry(localRef, function (row) {
        return {
          status: 'failed',
          attempts: Number(row.attempts || 0) + 1,
          error: normalizeText(reason)
        };
      });
    }

    async function submitQueued(localRef) {
      var cfg = getConfig();
      var validation = validateConfig(cfg);
      if (!validation.ok) {
        return markBlocked(localRef, 'Missing config: ' + validation.missing.join(', '));
      }

      var row = getQueue().find(function (x) { return x.localReference === localRef; });
      if (!row) return null;

      if (cfg.mode === 'manual') {
        return markBlocked(localRef, 'Manual mode active: submit to SelfCare manually.');
      }

      if (cfg.mode === 'mock') {
        return markSuccess(localRef, 'MOCK-' + Date.now());
      }

      if (cfg.mode !== 'api') {
        return markFailure(localRef, 'Unsupported mode: ' + cfg.mode);
      }

      try {
        var response = await fetch(cfg.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            config: cfg,
            invoice: row.payload
          })
        });

        if (!response.ok) {
          return markFailure(localRef, 'HTTP ' + response.status);
        }

        var data = {};
        try {
          data = await response.json();
        } catch (e) {}

        if (!data || !data.fiscalizationCode) {
          return markFailure(localRef, 'Missing fiscalizationCode in response');
        }

        return markSuccess(localRef, data.fiscalizationCode);
      } catch (err) {
        return markFailure(localRef, err && err.message ? err.message : 'Network error');
      }
    }

    async function fiscalizeInvoice(invoice) {
      var payload = buildInvoicePayload(invoice || {});
      var queued = enqueueInvoice(payload);
      return submitQueued(queued.localReference);
    }

    async function retryPending(limit) {
      var rows = getQueue().filter(function (row) {
        return row.status === 'failed' || row.status === 'blocked' || row.status === 'queued';
      });
      var max = Math.max(1, Number(limit || rows.length || 1));
      var picked = rows.slice(0, max);
      var result = [];
      for (var i = 0; i < picked.length; i++) {
        var updated = await submitQueued(picked[i].localReference);
        if (updated) result.push(updated);
      }
      return result;
    }

    function getStatusSummary() {
      var queue = getQueue();
      return queue.reduce(function (acc, row) {
        var key = row && row.status ? row.status : 'unknown';
        if (!acc[key]) acc[key] = 0;
        acc[key] += 1;
        return acc;
      }, { total: queue.length });
    }

    return {
      getConfig: getConfig,
      setConfig: setConfig,
      validateConfig: function () { return validateConfig(getConfig()); },
      buildInvoicePayload: buildInvoicePayload,
      fiscalizeInvoice: fiscalizeInvoice,
      submitQueued: submitQueued,
      retryPending: retryPending,
      getQueue: getQueue,
      getStatusSummary: getStatusSummary
    };
  }

  window.createFiscalizationAdapter = createFiscalizationAdapter;
})();
