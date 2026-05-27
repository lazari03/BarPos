(function () {
  function num(v) { return Number(v || 0); }

  function createReportingService(deps) {
    function hasSales(table) {
      return num(table && table.total) > 0 || ((table && table.items) || []).some(function (item) { return num(item.qty) > 0; });
    }

    function collectSalesTables(archive, filteredDays) {
      var rows = [];
      (filteredDays || []).forEach(function (day) {
        ((archive && archive[day]) || []).forEach(function (table) {
          if (!hasSales(table)) return;
          rows.push(Object.assign({ day: day }, table));
        });
      });
      return rows;
    }

    function resolveTimestamp(table) {
      var timestamp = num(table && table.timestamp);
      if (timestamp) return timestamp;
      var parsed = Date.parse((table && table.closedAt) || '');
      return isNaN(parsed) ? 0 : parsed;
    }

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

    function buildTopProducts(archive, filteredDays) {
      var prodMap = {};

      collectSalesTables(archive, filteredDays).forEach(function (t) {
        (t.items || []).forEach(function (i) {
          var key = i.name || 'Unknown';
          if (!prodMap[key]) prodMap[key] = { name: key, qty: 0, revenue: 0, pid: i.pid };
          prodMap[key].qty += num(i.qty);
          prodMap[key].revenue += num(i.qty) * num(i.price);
        });
      });

      return Object.values(prodMap).sort(function (a, b) {
        if (b.qty !== a.qty) return b.qty - a.qty;
        if (b.revenue !== a.revenue) return b.revenue - a.revenue;
        return a.name.localeCompare(b.name);
      });
    }

    function buildSalesByOwner(archive, filteredDays) {
      var ownerMap = {};

      collectSalesTables(archive, filteredDays).forEach(function (table) {
        var owner = table.owner || 'admin';
        if (!ownerMap[owner]) {
          ownerMap[owner] = {
            owner: owner,
            tables: 0,
            itemsSold: 0,
            grossRevenue: 0,
            paidRevenue: 0,
            outstandingAmount: 0
          };
        }
        ownerMap[owner].tables += 1;
        ownerMap[owner].grossRevenue += num(table.total);
        ownerMap[owner].paidRevenue += num(table.paid);
        ownerMap[owner].outstandingAmount += tableOutstanding(table);
        (table.items || []).forEach(function (item) {
          ownerMap[owner].itemsSold += num(item.qty);
        });
      });

      return Object.values(ownerMap).sort(function (a, b) {
        if (b.grossRevenue !== a.grossRevenue) return b.grossRevenue - a.grossRevenue;
        if (b.tables !== a.tables) return b.tables - a.tables;
        return a.owner.localeCompare(b.owner);
      });
    }

    function buildHourlySales(archive, filteredDays) {
      var buckets = [];
      for (var hour = 0; hour < 24; hour++) {
        buckets.push({
          hour: hour,
          grossRevenue: 0,
          paidRevenue: 0,
          outstandingAmount: 0,
          tables: 0
        });
      }

      collectSalesTables(archive, filteredDays).forEach(function (table) {
        var timestamp = resolveTimestamp(table);
        if (!timestamp) return;
        var hour = new Date(timestamp).getHours();
        var bucket = buckets[hour];
        bucket.tables += 1;
        bucket.grossRevenue += num(table.total);
        bucket.paidRevenue += num(table.paid);
        bucket.outstandingAmount += tableOutstanding(table);
      });

      return buckets;
    }

    function buildDailyTrend(archive, filteredDays) {
      return (filteredDays || []).slice().sort().map(function (day) {
        var tables = collectSalesTables(archive, [day]);
        var summary = summarizeTables(tables);
        return {
          day: day,
          tables: tables.length,
          grossRevenue: summary.grossRevenue,
          paidRevenue: summary.paidRevenue,
          outstandingAmount: summary.outstandingAmount,
          itemsSold: summary.itemsSold
        };
      });
    }

    function buildAnalyticsOverview(archive, filteredDays) {
      var trend = buildDailyTrend(archive, filteredDays);
      var hourly = buildHourlySales(archive, filteredDays);
      var staff = buildSalesByOwner(archive, filteredDays);
      var totals = trend.reduce(function (acc, day) {
        acc.tables += day.tables;
        acc.grossRevenue += day.grossRevenue;
        acc.paidRevenue += day.paidRevenue;
        acc.outstandingAmount += day.outstandingAmount;
        acc.itemsSold += day.itemsSold;
        return acc;
      }, { tables: 0, grossRevenue: 0, paidRevenue: 0, outstandingAmount: 0, itemsSold: 0 });

      var peakHour = hourly.reduce(function (best, bucket) {
        if (!best || bucket.grossRevenue > best.grossRevenue) return bucket;
        return best;
      }, null);

      var bestDay = trend.reduce(function (best, day) {
        if (!best || day.grossRevenue > best.grossRevenue) return day;
        return best;
      }, null);

      return {
        totals: totals,
        averageTicket: totals.tables ? (totals.grossRevenue / totals.tables) : 0,
        peakHour: peakHour,
        bestDay: bestDay,
        topOwner: staff[0] || null
      };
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
        var summary = summarizeTables(tables);
        return {
          Data: day,
          TotaliFaturuar: summary.grossRevenue,
          TeArketuara: summary.paidRevenue,
          NeBorxh: summary.outstandingAmount,
          TavolinaTeMbyllura: tables.length,
          ArtikujTeShitur: summary.itemsSold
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
      buildSalesByOwner: buildSalesByOwner,
      buildHourlySales: buildHourlySales,
      buildDailyTrend: buildDailyTrend,
      buildAnalyticsOverview: buildAnalyticsOverview,
      buildExcelModel: buildExcelModel
    };
  }

  window.createReportingService = createReportingService;
})();
