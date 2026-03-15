(function () {
  function num(v) { return Number(v || 0); }

  function createReportingService(deps) {
    function getDaysByPeriod(allDays, period) {
      var days = allDays || [];
      var now = new Date();
      var today = deps.isoDay(now);
      if (period === 'today') return [today];
      if (period === 'week') {
        var weekAgo = new Date(now.getTime() - 7 * 86400000);
        var weekStr = deps.isoDay(weekAgo);
        return days.filter(function (d) { return d >= weekStr; });
      }
      if (period === 'month') {
        var monthAgo = new Date(now.getTime() - 30 * 86400000);
        var monthStr = deps.isoDay(monthAgo);
        return days.filter(function (d) { return d >= monthStr; });
      }
      return days;
    }

    function buildTopProducts(archive, filteredDays, openOrders) {
      var prodMap = {};

      (filteredDays || []).forEach(function (day) {
        ((archive && archive[day]) || []).forEach(function (t) {
          (t.items || []).forEach(function (i) {
            var key = i.name || 'Unknown';
            if (!prodMap[key]) prodMap[key] = { name: key, qty: 0, revenue: 0, pid: i.pid };
            prodMap[key].qty += num(i.qty);
            prodMap[key].revenue += num(i.qty) * num(i.price);
          });
        });
      });

      (openOrders || []).forEach(function (o) {
        var key = o.name || 'Unknown';
        if (!prodMap[key]) prodMap[key] = { name: key, qty: 0, revenue: 0, pid: o.pid };
        prodMap[key].qty += num(o.qty);
        prodMap[key].revenue += num(o.qty) * num(o.price);
      });

      return Object.values(prodMap).sort(function (a, b) {
        if (b.qty !== a.qty) return b.qty - a.qty;
        if (b.revenue !== a.revenue) return b.revenue - a.revenue;
        return a.name.localeCompare(b.name);
      });
    }

    function buildExcelModel(archive) {
      var allDays = Object.keys(archive || {}).sort();
      var sessions = [];

      allDays.forEach(function (day) {
        ((archive && archive[day]) || []).forEach(function (t) {
          sessions.push({ day: day, t: t });
        });
      });

      var byTable = {};
      sessions.forEach(function (s) {
        var name = (s.t && s.t.table) || 'Pa Emër';
        if (!byTable[name]) byTable[name] = [];
        byTable[name].push(s);
      });

      var summaryRows = allDays.map(function (day) {
        var tables = (archive && archive[day]) || [];
        var rev = 0;
        var items = 0;
        tables.forEach(function (t) {
          rev += num(t.total);
          (t.items || []).forEach(function (i) { items += num(i.qty); });
        });
        return {
          Data: day,
          TeArdhura: rev,
          TavolinaTeMbyllura: tables.length,
          ArtikujTeShitur: items
        };
      });

      return {
        allDays: allDays,
        sessions: sessions,
        byTable: byTable,
        summaryRows: summaryRows,
        tableNames: Object.keys(byTable).sort()
      };
    }

    return {
      getDaysByPeriod: getDaysByPeriod,
      buildTopProducts: buildTopProducts,
      buildExcelModel: buildExcelModel
    };
  }

  window.createReportingService = createReportingService;
})();
