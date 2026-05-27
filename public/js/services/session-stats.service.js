(function () {
  function number(v) {
    return Number(v || 0);
  }

  function createSessionStatsService(deps) {
    function tableOutstanding(table) {
      if (!table) return 0;
      if (table.remaining != null && table.remaining !== '') return Math.max(0, number(table.remaining));
      return Math.max(0, number(table.total) - number(table.paid));
    }

    function getLastEodAt() {
      var settings = deps.getSettingsData();
      if (settings && settings.lastEodAt) return Number(settings.lastEodAt) || 0;
      return 0;
    }

    function shiftLabel() {
      var now = new Date();
      if (now.getHours() < 6) return deps.isoDay(new Date(now.getTime() - 24 * 3600 * 1000));
      return deps.isoDay(now);
    }

    function closedTablesSinceLastEod() {
      var archive = deps.getArchive();
      var lastEodAt = getLastEodAt();
      var all = [];
      Object.keys(archive || {}).forEach(function (day) {
        var rows = archive[day] || [];
        rows.forEach(function (row) {
          var ts = number(row.timestamp);
          if (!lastEodAt || ts > lastEodAt) all.push(row);
        });
      });
      all.sort(function (a, b) {
        return number(b.timestamp) - number(a.timestamp);
      });
      return all;
    }

    function myClosedTablesSinceLastEod() {
      var all = closedTablesSinceLastEod();
      if (deps.can('VIEW_ALL_TABLES')) return all;
      var user = deps.getCurrentUsername();
      return all.filter(function (t) { return t.owner === user; });
    }

    function dailyRevenue() {
      return closedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + number(t.total);
      }, 0);
    }

    function dailyCollectedRevenue() {
      return closedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + number(t.paid);
      }, 0);
    }

    function dailyOutstandingAmount() {
      return closedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + tableOutstanding(t);
      }, 0);
    }

    function dailyClosedCount() {
      return closedTablesSinceLastEod().length;
    }

    function dailyItemsSold() {
      return closedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + (t.items || []).reduce(function (n, i) { return n + number(i.qty); }, 0);
      }, 0);
    }

    function dailyCancels() {
      var lastEodAt = getLastEodAt();
      var day = shiftLabel();
      return deps.getLog().filter(function (x) {
        if (x.type !== 'CANCEL_ITEM') return false;
        var ts = number(x.timestamp);
        if (ts) return !lastEodAt || ts > lastEodAt;
        return x.data && x.data.day === day;
      }).length;
    }

    function shiftPaidRevenue() {
      return myClosedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + number(t.paid);
      }, 0);
    }

    function shiftClosedRevenue() {
      return myClosedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + number(t.total);
      }, 0);
    }

    function shiftClosedCount() {
      return myClosedTablesSinceLastEod().length;
    }

    function shiftItemsSold() {
      return myClosedTablesSinceLastEod().reduce(function (sum, t) {
        return sum + (t.items || []).reduce(function (n, i) { return n + number(i.qty); }, 0);
      }, 0);
    }

    return {
      getLastEodAt: getLastEodAt,
      shiftLabel: shiftLabel,
      closedTablesSinceLastEod: closedTablesSinceLastEod,
      myClosedTablesSinceLastEod: myClosedTablesSinceLastEod,
      dailyRevenue: dailyRevenue,
      dailyCollectedRevenue: dailyCollectedRevenue,
      dailyOutstandingAmount: dailyOutstandingAmount,
      dailyClosedCount: dailyClosedCount,
      dailyItemsSold: dailyItemsSold,
      dailyCancels: dailyCancels,
      shiftPaidRevenue: shiftPaidRevenue,
      shiftClosedRevenue: shiftClosedRevenue,
      shiftClosedCount: shiftClosedCount,
      shiftItemsSold: shiftItemsSold
    };
  }

  window.createSessionStatsService = createSessionStatsService;
})();
