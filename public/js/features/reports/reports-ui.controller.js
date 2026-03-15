(function () {
  function createReportsUiController(deps) {
    function buildArchiveDays() {
      var archive = deps.getArchive();
      if (deps.archiveService) return deps.archiveService.buildArchiveDays(archive);
      return Object.keys(archive).sort().reverse();
    }

    function renderArchive(day) {
      var archive = deps.getArchive();
      var list = deps.archiveService ? deps.archiveService.getArchiveDayEntries(archive, day) : (archive[day] || []);
      var el = document.getElementById('archive-list');

      if (!list.length) {
        el.innerHTML = '<div class="arch-empty">Asnjë tavolinë e arkivuar për këtë ditë.</div>';
        return;
      }

      el.innerHTML = list.map(function (t) {
        var items = (t.items || []).map(function (i) {
          return '<li>' + i.qty + ' x ' + deps.esc(i.name) + '</li>';
        }).join('');
        return '<div class="arch-card"><div class="arch-top"><div>' +
          '<div class="arch-name">' + deps.esc(t.table) + '</div>' +
          '<div class="arch-meta">Hapur ' + deps.esc(t.openedAt || '-') + ' · Mbyllur ' + deps.esc(t.closedAt || '-') + '</div>' +
          '</div><div class="arch-total">' + deps.f(t.total) + '</div></div>' +
          '<ul class="arch-items">' + items + '</ul></div>';
      }).join('');
    }

    function showArchive() {
      var days = buildArchiveDays();
      var dEl = document.getElementById('archive-days');
      if (!days.length) {
        dEl.innerHTML = '';
        document.getElementById('archive-list').innerHTML = '<div class="arch-empty">Asnjë arkivë ende.</div>';
        deps.mOpen('archive');
        return;
      }
      dEl.innerHTML = days.map(function (d) {
        return '<button class="arch-day" onclick="renderArchive(\'' + d + '\')">' + d + '</button>';
      }).join('');
      renderArchive(days[0]);
      deps.mOpen('archive');
    }

    function showLog() {
      var log = deps.getLog();
      var el = document.getElementById('log-list');
      if (!log.length) {
        el.innerHTML = '<div class="arch-empty">Asnjë aktivitet ende.</div>';
        deps.mOpen('log');
        return;
      }
      var actionLabel = {
        ADD_ITEM: 'added item',
        CANCEL_ITEM: 'canceled item',
        TABLE_CLOSE: 'closed table',
        TABLE_CLOSE_UNPAID: 'closed table as unpaid',
        UNPAID_RESOLVED: 'resolved unpaid bill',
        TABLE_CLOSE_EOD: 'closed table in end-of-day',
        END_OF_DAY: 'performed end-of-day'
      };

      el.innerHTML = log.map(function (l) {
        var actor = l.actor || ((l.data && l.data.user) ? l.data.user : 'admin');
        var action = actionLabel[l.type] || l.type.toLowerCase().replace(/_/g, ' ');
        var sentence = deps.esc(actor) + ' did ' + deps.esc(action) + ' at ' + deps.esc(l.time);
        return '<div class="log-row">' +
          '<div class="lb">' + sentence + '</div>' +
        '</div>';
      }).join('');
      deps.mOpen('log');
    }

    function showDailyReport() {
      var day = deps.shiftLabel();
      var tables = deps.closedTablesSinceLastEod();
      var revenue = deps.dailyRevenue();
      var sold = deps.dailyItemsSold();
      var cancels = deps.dailyCancels();
      alert(
        'SHIFTI: ' + day + '\n\n' +
        'Të ardhura të mbyllura: ' + deps.f(revenue) + '\n' +
        'Tavolina të mbyllura: ' + tables.length + '\n' +
        'Artikuj të shitur: ' + sold + '\n' +
        'Artikuj të anuluar: ' + cancels
      );
    }

    return {
      buildArchiveDays: buildArchiveDays,
      renderArchive: renderArchive,
      showArchive: showArchive,
      showLog: showLog,
      showDailyReport: showDailyReport
    };
  }

  window.createReportsUiController = createReportsUiController;
})();
