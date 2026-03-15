(function () {
  function num(v) { return Number(v || 0); }

  function createArchiveService() {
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
      var totalRev = 0;
      var totalTables = 0;
      var totalItems = 0;

      (days || []).forEach(function (d) {
        var list = (archive && archive[d]) || [];
        totalTables += list.length;
        list.forEach(function (t) {
          totalRev += num(t.total);
          (t.items || []).forEach(function (i) { totalItems += num(i.qty); });
        });
      });

      return {
        daysCount: (days || []).length,
        totalTables: totalTables,
        totalRev: totalRev,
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
        var rev = 0;
        var items = 0;
        tables.forEach(function (t) {
          rev += num(t.total);
          (t.items || []).forEach(function (i) { items += num(i.qty); });
        });
        return {
          Data: day,
          TavolinaTeMbyllura: tables.length,
          TeArdhura: rev,
          ArtikujTeShitur: items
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
