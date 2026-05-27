(function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value == null ? null : value));
  }

  function same(a, b) {
    return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  }

  function plainObject(value) {
    return !!value && Object.prototype.toString.call(value) === '[object Object]';
  }

  function mergeObject(base, local, remote) {
    var result = {};
    var keys = {};

    Object.keys(base || {}).forEach(function (key) { keys[key] = true; });
    Object.keys(local || {}).forEach(function (key) { keys[key] = true; });
    Object.keys(remote || {}).forEach(function (key) { keys[key] = true; });

    Object.keys(keys).forEach(function (key) {
      var baseValue = base ? base[key] : undefined;
      var localValue = local ? local[key] : undefined;
      var remoteValue = remote ? remote[key] : undefined;
      var localChanged = !same(localValue, baseValue);
      var remoteChanged = !same(remoteValue, baseValue);

      if (localChanged && !remoteChanged) {
        result[key] = clone(localValue);
        return;
      }
      if (!localChanged && remoteChanged) {
        result[key] = clone(remoteValue);
        return;
      }
      if (!localChanged && !remoteChanged) {
        result[key] = clone(remoteValue);
        return;
      }
      if (same(localValue, remoteValue)) {
        result[key] = clone(remoteValue);
        return;
      }
      if (plainObject(baseValue) || plainObject(localValue) || plainObject(remoteValue)) {
        result[key] = mergeObject(baseValue || {}, localValue || {}, remoteValue || {});
        return;
      }
      result[key] = clone(localValue);
    });

    return result;
  }

  function mergeEntityList(base, local, remote, keyFn, sortFn) {
    var keys = {};
    var baseMap = {};
    var localMap = {};
    var remoteMap = {};

    (base || []).forEach(function (item) {
      var key = keyFn(item);
      keys[key] = true;
      baseMap[key] = item;
    });
    (local || []).forEach(function (item) {
      var key = keyFn(item);
      keys[key] = true;
      localMap[key] = item;
    });
    (remote || []).forEach(function (item) {
      var key = keyFn(item);
      keys[key] = true;
      remoteMap[key] = item;
    });

    var merged = Object.keys(keys).map(function (key) {
      var baseItem = baseMap[key];
      var localItem = localMap[key];
      var remoteItem = remoteMap[key];

      if (!baseItem) {
        if (localItem && remoteItem) return mergeObject({}, localItem, remoteItem);
        return clone(localItem || remoteItem);
      }
      if (!localItem && !remoteItem) return null;
      if (!localItem && remoteItem) {
        return same(remoteItem, baseItem) ? null : clone(remoteItem);
      }
      if (localItem && !remoteItem) {
        return same(localItem, baseItem) ? null : clone(localItem);
      }

      var localChanged = !same(localItem, baseItem);
      var remoteChanged = !same(remoteItem, baseItem);

      if (localChanged && !remoteChanged) return clone(localItem);
      if (!localChanged && remoteChanged) return clone(remoteItem);
      if (!localChanged && !remoteChanged) return clone(remoteItem);
      return mergeObject(baseItem, localItem, remoteItem);
    }).filter(Boolean);

    if (typeof sortFn === 'function') merged.sort(sortFn);
    return merged;
  }

  function mergeByTimestamp(base, local, remote) {
    return mergeEntityList(
      base,
      local,
      remote,
      function (item) {
        return String(
          (item && item.timestamp) ||
          ((item && item.tableId) || '') + '|' +
          ((item && item.closedAt) || '')
        );
      },
      function (a, b) {
        return Number(b.timestamp || 0) - Number(a.timestamp || 0);
      }
    );
  }

  function mergeLogs(base, local, remote) {
    var seen = {};
    var list = []
      .concat(remote || [])
      .concat(local || []);

    list.forEach(function (entry) {
      var key = [
        entry && entry.timestamp,
        entry && entry.type,
        entry && entry.actor,
        JSON.stringify((entry && entry.data) || {})
      ].join('|');
      if (seen[key]) return;
      seen[key] = true;
    });

    return Object.keys(seen).map(function (key) {
      return list.find(function (entry) {
        return [
          entry && entry.timestamp,
          entry && entry.type,
          entry && entry.actor,
          JSON.stringify((entry && entry.data) || {})
        ].join('|') === key;
      });
    }).sort(function (a, b) {
      return Number(b.timestamp || 0) - Number(a.timestamp || 0);
    });
  }

  function mergeArchive(base, local, remote) {
    var days = {};
    var merged = {};

    Object.keys(base || {}).forEach(function (day) { days[day] = true; });
    Object.keys(local || {}).forEach(function (day) { days[day] = true; });
    Object.keys(remote || {}).forEach(function (day) { days[day] = true; });

    Object.keys(days).forEach(function (day) {
      merged[day] = mergeByTimestamp(
        (base || {})[day] || [],
        (local || {})[day] || [],
        (remote || {})[day] || []
      );
      if (!merged[day].length) delete merged[day];
    });

    return merged;
  }

  function mergeCounters(base, local, remote) {
    return {
      nextTableId: Math.max(Number((base || {}).nextTableId || 1), Number((local || {}).nextTableId || 1), Number((remote || {}).nextTableId || 1)),
      nextOrderId: Math.max(Number((base || {}).nextOrderId || 1), Number((local || {}).nextOrderId || 1), Number((remote || {}).nextOrderId || 1)),
      nextProductId: Math.max(Number((base || {}).nextProductId || 1), Number((local || {}).nextProductId || 1), Number((remote || {}).nextProductId || 1)),
      nextBillId: Math.max(Number((base || {}).nextBillId || 1), Number((local || {}).nextBillId || 1), Number((remote || {}).nextBillId || 1))
    };
  }

  function createSyncMergeService() {
    function mergeSnapshots(base, local, remote) {
      var baseState = ((base || {}).state) || {};
      var localState = ((local || {}).state) || {};
      var remoteState = ((remote || {}).state) || {};

      var mergedState = {
        tables: mergeEntityList(baseState.tables || [], localState.tables || [], remoteState.tables || [], function (item) { return String(item && item.id); }),
        orders: mergeEntityList(baseState.orders || [], localState.orders || [], remoteState.orders || [], function (item) { return String(item && item.id); }),
        products: mergeEntityList(baseState.products || [], localState.products || [], remoteState.products || [], function (item) { return String(item && item.id); }),
        ntid: mergeCounters(
          { nextTableId: baseState.ntid },
          { nextTableId: localState.ntid },
          { nextTableId: remoteState.ntid }
        ).nextTableId,
        noid: mergeCounters(
          { nextOrderId: baseState.noid },
          { nextOrderId: localState.noid },
          { nextOrderId: remoteState.noid }
        ).nextOrderId,
        npid: mergeCounters(
          { nextProductId: baseState.npid },
          { nextProductId: localState.npid },
          { nextProductId: remoteState.npid }
        ).nextProductId,
        nbid: mergeCounters(
          { nextBillId: baseState.nbid },
          { nextBillId: localState.nbid },
          { nextBillId: remoteState.nbid }
        ).nextBillId,
        cur: localState.cur || null,
        mod: localState.mod || null,
        epid: localState.epid || null
      };

      return {
        state: mergedState,
        archive: mergeArchive(base.archive || {}, local.archive || {}, remote.archive || {}),
        log: mergeLogs(base.log || [], local.log || [], remote.log || []),
        unpaid: mergeEntityList(base.unpaid || [], local.unpaid || [], remote.unpaid || [], function (item) { return String(item && item.id); }),
        waiters: clone(remote.waiters || []),
        eodReports: clone(remote.eodReports || []),
        inventory: mergeEntityList(base.inventory || [], local.inventory || [], remote.inventory || [], function (item) { return String(item && item.pid); }),
        settings: mergeObject(base.settings || {}, local.settings || {}, remote.settings || {})
      };
    }

    return {
      mergeSnapshots: mergeSnapshots
    };
  }

  window.createSyncMergeService = createSyncMergeService;
})();
