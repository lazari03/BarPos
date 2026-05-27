(function () {
  function num(v) { return Number(v || 0); }

  function createArchiveService() {
    function tableOutstanding(table) {
      if (!table) return 0;
      if (table.remaining != null && table.remaining !== '') return Math.max(0, num(table.remaining));
      return Math.max(0, num(table.total) - num(table.paid));
    }

    function summarizeTables(tables) {
      var grossRevenue = 0;
      var paidRevenue = 0;
      var outstandingAmount = 0;
      var itemsSold = 0;

      (tables || []).forEach(function (table) {
        grossRevenue += num(table.total);
        paidRevenue += num(table.paid);
        outstandingAmount += tableOutstanding(table);
        (table.items || []).forEach(function (item) {
          itemsSold += num(item.qty);
        });
      });

      return {
        grossRevenue: grossRevenue,
        paidRevenue: paidRevenue,
        outstandingAmount: outstandingAmount,
        itemsSold: itemsSold
      };
    }

    function buildArchiveDays(archive) {
      return Object.keys(archive || {}).sort().reverse();
    }

    function filterDays(allDays, from, to) {
      return (allDays || []).filter(function (d) {
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
    }

    function getArchiveDayEntries(archive, day) {
      var list = (archive && archive[day]) || [];
      return list.slice().sort(function (a, b) {
        return num(b.timestamp) - num(a.timestamp);
      });
    }

    function calculateArchiveStats(archive, days) {
      var totalTables = 0;
      var grossRevenue = 0;
      var paidRevenue = 0;
      var outstandingAmount = 0;
      var totalItems = 0;

      (days || []).forEach(function (d) {
        var list = (archive && archive[d]) || [];
        var summary = summarizeTables(list);
        totalTables += list.length;
        grossRevenue += summary.grossRevenue;
        paidRevenue += summary.paidRevenue;
        outstandingAmount += summary.outstandingAmount;
        totalItems += summary.itemsSold;
      });

      return {
        daysCount: (days || []).length,
        totalTables: totalTables,
        grossRevenue: grossRevenue,
        paidRevenue: paidRevenue,
        outstandingAmount: outstandingAmount,
        totalItems: totalItems
      };
    }

    function collectSessions(archive, days) {
      var sessions = [];
      (days || []).forEach(function (day) {
        ((archive && archive[day]) || []).forEach(function (t) {
          sessions.push({ day: day, t: t });
        });
      });
      sessions.sort(function (a, b) { return num(b.t && b.t.timestamp) - num(a.t && a.t.timestamp); });
      return sessions;
    }

    function buildSummaryRows(archive, days) {
      return (days || []).map(function (day) {
        var tables = (archive && archive[day]) || [];
        var summary = summarizeTables(tables);
        return {
          Data: day,
          TavolinaTeMbyllura: tables.length,
          TotaliFaturuar: summary.grossRevenue,
          TeArketuara: summary.paidRevenue,
          NeBorxh: summary.outstandingAmount,
          ArtikujTeShitur: summary.itemsSold
        };
      });
    }

    return {
      buildArchiveDays: buildArchiveDays,
      filterDays: filterDays,
      getArchiveDayEntries: getArchiveDayEntries,
      calculateArchiveStats: calculateArchiveStats,
      collectSessions: collectSessions,
      buildSummaryRows: buildSummaryRows
    };
  }

  window.createArchiveService = createArchiveService;
})();
