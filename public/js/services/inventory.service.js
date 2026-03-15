(function () {
  function num(v) { return Number(v || 0); }

  function createInventoryService(deps) {
    function ensureRows() {
      var inventory = deps.getInventory();
      var products = deps.getProducts();
      var changed = false;
      var beforeLen = inventory.length;

      products.forEach(function (p) {
        var row = inventory.find(function (r) { return r.pid === p.id; });
        if (!row) {
          inventory.push({ pid: p.id, qty: 0, minQty: 0, updatedAt: deps.dtStamp() });
          changed = true;
        } else if (typeof row.minQty === 'undefined' || row.minQty === null) {
          row.minQty = 0;
          changed = true;
        }
      });

      inventory = inventory.filter(function (r) {
        return products.some(function (p) { return p.id === r.pid; });
      });

      if (inventory.length !== beforeLen) changed = true;
      if (changed) deps.setInventory(inventory);
      return changed;
    }

    function getStockQty(pid) {
      var row = deps.getInventory().find(function (r) { return r.pid === pid; });
      return row ? num(row.qty) : 0;
    }

    function getStockMinQty(pid) {
      var row = deps.getInventory().find(function (r) { return r.pid === pid; });
      return row ? num(row.minQty) : 0;
    }

    function toggleEnabled() {
      var settings = deps.getSettingsData();
      settings.inventoryEnabled = !settings.inventoryEnabled;
      ensureRows();
      deps.saveToFile();
      return !!settings.inventoryEnabled;
    }

    function updateQty(pid, value) {
      var qty = parseFloat(value);
      if (isNaN(qty) || qty < 0) qty = 0;
      var inventory = deps.getInventory();
      var row = inventory.find(function (r) { return r.pid === pid; });
      if (!row) {
        row = { pid: pid, qty: qty, minQty: 0, updatedAt: deps.dtStamp() };
        inventory.push(row);
      } else {
        row.qty = qty;
        row.updatedAt = deps.dtStamp();
      }
      deps.setInventory(inventory);
      return qty;
    }

    function updateMinQty(pid, value) {
      var minQty = parseFloat(value);
      if (isNaN(minQty) || minQty < 0) minQty = 0;
      var inventory = deps.getInventory();
      var row = inventory.find(function (r) { return r.pid === pid; });
      if (!row) {
        row = { pid: pid, qty: 0, minQty: minQty, updatedAt: deps.dtStamp() };
        inventory.push(row);
      } else {
        row.minQty = minQty;
        row.updatedAt = deps.dtStamp();
      }
      deps.setInventory(inventory);
      return minQty;
    }

    function applyQtyDelta(pid, delta) {
      var inventory = deps.getInventory();
      var row = inventory.find(function (r) { return r.pid === pid; });
      if (!row) return false;

      var current = num(row.qty);
      if (delta > 0) {
        row.qty = Math.max(0, current - delta);
      } else if (delta < 0) {
        row.qty = Math.max(0, current + Math.abs(delta));
      }
      row.updatedAt = deps.dtStamp();
      deps.setInventory(inventory);
      return true;
    }

    function restoreQty(pid, qty) {
      var inventory = deps.getInventory();
      var row = inventory.find(function (r) { return r.pid === pid; });
      if (!row) return false;
      row.qty = Math.max(0, num(row.qty) + num(qty));
      row.updatedAt = deps.dtStamp();
      deps.setInventory(inventory);
      return true;
    }

    return {
      ensureRows: ensureRows,
      getStockQty: getStockQty,
      getStockMinQty: getStockMinQty,
      toggleEnabled: toggleEnabled,
      updateQty: updateQty,
      updateMinQty: updateMinQty,
      applyQtyDelta: applyQtyDelta,
      restoreQty: restoreQty
    };
  }

  window.createInventoryService = createInventoryService;
})();
