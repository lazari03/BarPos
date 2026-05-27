(function () {
  function createReportsUiController(deps) {
    function reportCollectedAmount(data) {
      if (data && data.paidRevenue != null) return Number(data.paidRevenue || 0);
      return Number((data && data.revenue) || 0);
    }

    function reportGrossAmount(data) {
      if (data && data.grossRevenue != null) return Number(data.grossRevenue || 0);
      return reportCollectedAmount(data);
    }

    function reportOutstandingAmount(data) {
      if (data && data.outstandingAmount != null) return Number(data.outstandingAmount || 0);
      return Math.max(0, reportGrossAmount(data) - reportCollectedAmount(data));
    }

    function normalizeLogEntry(entry) {
      var type = entry.type || entry.action || 'UNKNOWN';
      var actor = entry.actor || entry.user || ((entry.data && entry.data.user) ? entry.data.user : 'system');
      var timestamp = Number(entry.timestamp || 0) || 0;
      if (!timestamp && entry.time) {
        var parsed = Date.parse(entry.time);
        timestamp = isNaN(parsed) ? 0 : parsed;
      }
      return {
        type: type,
        actor: actor,
        time: entry.time || (timestamp ? new Date(timestamp).toLocaleString() : '-'),
        timestamp: timestamp,
        data: entry.data || {}
      };
    }

    function describeLogEntry(entry) {
      var d = entry.data || {};
      switch (entry.type) {
        case 'LOGIN':
        case 'LOGOUT':
          return d.role ? 'Roli: ' + d.role : '';
        case 'TABLE_OPEN':
          return [d.tableName || d.table, d.area ? ('Zona: ' + d.area) : '', d.owner ? ('Pronari: ' + d.owner) : ''].filter(Boolean).join(' · ');
        case 'TABLE_RENAME':
          return ['Nga: ' + (d.from || '-'), 'Në: ' + (d.to || '-'), d.toArea ? ('Zona: ' + d.toArea) : ''].filter(Boolean).join(' · ');
        case 'TABLE_TRANSFER':
          return [d.tableName || d.table, d.from ? ('Nga: ' + d.from) : '', d.to ? ('Tek: ' + d.to) : ''].filter(Boolean).join(' · ');
        case 'TABLE_CLOSE':
        case 'TABLE_CLOSE_UNPAID':
        case 'TABLE_CLOSE_EOD':
          return [d.tableName || d.table, d.total != null ? ('Totali: ' + deps.f(d.total)) : '', d.remaining != null ? ('Mbetja: ' + deps.f(d.remaining)) : ''].filter(Boolean).join(' · ');
        case 'UNPAID_RESOLVED':
          return [d.table || d.tableName, d.description || ''].filter(Boolean).join(' · ');
        case 'PAYMENT':
          return [d.tableName || d.table, d.method ? ('Metoda: ' + String(d.method).toUpperCase()) : '', d.amount != null ? ('Shuma: ' + deps.f(d.amount)) : ''].filter(Boolean).join(' · ');
        case 'PAYMENT_RESET':
          return [d.tableName || d.table, d.amount != null ? ('Shuma: ' + deps.f(d.amount)) : ''].filter(Boolean).join(' · ');
        case 'ADD_ITEM':
        case 'CANCEL_ITEM':
          return [d.tableName || d.table, d.product || d.name, d.qty != null ? ('Sasia: ' + d.qty) : '', d.price != null ? ('Çmimi: ' + deps.f(d.price)) : ''].filter(Boolean).join(' · ');
        case 'PRODUCT_CREATE':
        case 'PRODUCT_UPDATE':
          return [d.productName || d.name, d.category ? ('Kategoria: ' + d.category) : '', d.price != null ? ('Çmimi: ' + deps.f(d.price)) : '', d.trackInventory === false ? 'Pa inventar' : 'Me inventar'].filter(Boolean).join(' · ');
        case 'PRODUCT_DELETE':
          return d.productName || d.name || '';
        case 'PRODUCT_IMPORT':
          return ['Shtuara: ' + (d.added || d.inserted || 0), 'Përditësuara: ' + (d.updated || 0), 'Anashkaluara: ' + (d.skipped || 0)].join(' · ');
        case 'PRODUCT_BULK_DELETE':
          return 'Të fshira: ' + (d.removed || 0);
        case 'WAITER_CREATE':
          return [d.name || '', d.username ? ('Përdoruesi: ' + d.username) : '', d.role ? ('Roli: ' + d.role) : ''].filter(Boolean).join(' · ');
        case 'WAITER_DELETE':
        case 'WAITER_PASSWORD_RESET':
          return [d.name || '', d.username ? ('Përdoruesi: ' + d.username) : ''].filter(Boolean).join(' · ');
        case 'PASSWORD_CHANGE':
          return d.scope === 'admin_self' ? 'Ndryshim i fjalëkalimit të adminit' : (d.scope || '');
        case 'ARCHIVE_EXPORT':
          return ['Nga: ' + (d.from || 'fillimi'), 'Deri: ' + (d.to || 'sot'), 'Sesione: ' + (d.sessions || 0)].join(' · ');
        case 'EXPORT_EXCEL':
          return ['Ditë: ' + (d.days || 0), 'Sesione: ' + (d.sessions || 0), 'Tavolina: ' + (d.tables || 0)].join(' · ');
        case 'EXPORT_EOD_REPORT':
          var hasExportFinancials = d.revenue != null || d.paidRevenue != null || d.grossRevenue != null || d.outstandingAmount != null;
          return [
            'Dita: ' + (d.day || '-'),
            'Tavolina: ' + (d.tables || 0),
            hasExportFinancials ? ('Arkëtuar: ' + deps.f(reportCollectedAmount(d))) : '',
            d.grossRevenue != null ? ('Faturuar: ' + deps.f(reportGrossAmount(d))) : '',
            reportOutstandingAmount(d) > 0 ? ('Borxh: ' + deps.f(reportOutstandingAmount(d))) : ''
          ].filter(Boolean).join(' · ');
        case 'EXPORT_PRODUCTS':
          return 'Produkte: ' + (d.count || 0);
        case 'SETUP_EXPORT':
          return d.filename ? ('Skedari: ' + d.filename) : 'Eksport setup-i';
        case 'SETUP_IMPORT':
          return [
            d.filename ? ('Skedari: ' + d.filename) : '',
            d.safetyBackup ? ('Siguria: ' + d.safetyBackup) : ''
          ].filter(Boolean).join(' · ');
        case 'SUPPORT_EXPORT':
          return d.filename ? ('Skedari: ' + d.filename) : 'Eksport diagnostike';
        case 'INVENTORY_UPDATE':
          return [d.productName || '', d.field === 'minQty' ? ('Minimumi: ' + d.value) : ('Stoku: ' + d.value)].filter(Boolean).join(' · ');
        case 'INVENTORY_RESTOCK':
          return [d.productName || '', d.added != null ? ('Shtuar: ' + d.added) : '', d.newQty != null ? ('Stoku i ri: ' + d.newQty) : ''].filter(Boolean).join(' · ');
        case 'INVENTORY_TOGGLE':
          return d.enabled ? 'Inventari u aktivizua' : 'Inventari u çaktivizua';
        case 'BACKUP_RESTORE':
          return [d.restoredBackup ? ('Backup: ' + d.restoredBackup) : '', d.mode === 'return_to_current_day' ? 'U rikthye dita aktuale' : 'U rikthye një gjendje e vjetër'].filter(Boolean).join(' · ');
        case 'BACKUP_DELETE':
          return d.name ? ('Backup: ' + d.name) : '';
        case 'BACKUP_BULK_DELETE':
          return ['Të fshira: ' + (d.count || 0), d.failed ? ('Dështuan: ' + d.failed) : ''].filter(Boolean).join(' · ');
        case 'END_OF_DAY':
          var hasEodFinancials = d.revenue != null || d.paidRevenue != null || d.grossRevenue != null || d.outstandingAmount != null;
          return [
            d.tablesClosed != null ? ('Tavolina: ' + d.tablesClosed) : '',
            hasEodFinancials ? ('Arkëtuar: ' + deps.f(reportCollectedAmount(d))) : '',
            d.grossRevenue != null ? ('Faturuar: ' + deps.f(reportGrossAmount(d))) : '',
            reportOutstandingAmount(d) > 0 ? ('Borxh: ' + deps.f(reportOutstandingAmount(d))) : '',
            d.itemsSold != null ? ('Artikuj: ' + d.itemsSold) : ''
          ].filter(Boolean).join(' · ');
        case 'FULL_RESET':
          return 'Sistemi u pastrua plotësisht';
        default:
          return Object.keys(d).slice(0, 3).map(function (key) {
            return key + ': ' + d[key];
          }).join(' · ');
      }
    }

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
          var lineTotal = Number(i.qty || 0) * Number(i.price || 0);
          return '<li class="arch-item-line">' +
            '<span>' + deps.esc(i.name) + '</span>' +
            '<span>' + Number(i.qty || 0) + ' x ' + deps.f(i.price || 0) + ' = ' + deps.f(lineTotal) + '</span>' +
          '</li>';
        }).join('');
        var remaining = t.remaining != null ? Number(t.remaining || 0) : Math.max(0, Number(t.total || 0) - Number(t.paid || 0));
        return '<div class="arch-card"><div class="arch-top"><div>' +
          '<div class="arch-name">' + deps.esc(t.table) + '</div>' +
          '<div class="arch-meta">Hapur ' + deps.esc(t.openedAt || '-') + ' · Mbyllur ' + deps.esc(t.closedAt || '-') + '</div>' +
          '</div><div class="arch-total">' + deps.f(t.total) + '</div></div>' +
          '<div class="arch-accounting">' +
            '<div class="arch-account-row"><span>Fatura</span><strong>#' + deps.esc(String(t.billNo || '-')) + '</strong></div>' +
            '<div class="arch-account-row"><span>Paguar</span><strong>' + deps.f(t.paid || 0) + '</strong></div>' +
            '<div class="arch-account-row"><span>Mbetja</span><strong>' + deps.f(remaining) + '</strong></div>' +
            '<div class="arch-account-row"><span>Pagesa</span><strong>' + deps.esc(String(t.payMethod || 'cash').toUpperCase()) + '</strong></div>' +
            '<div class="arch-account-row"><span>Stafi</span><strong>' + deps.esc(t.owner || '-') + '</strong></div>' +
          '</div>' +
          '<ul class="arch-items">' + items + '</ul>' +
          '<div class="arch-actions"><button class="toolbtn" onclick="printArchiveBill(\'' + day + '\', ' + Number(t.timestamp || 0) + ')">Printo Faturen</button></div></div>';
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
      var log = (deps.getLog() || []).map(normalizeLogEntry).sort(function (a, b) {
        return (b.timestamp || 0) - (a.timestamp || 0);
      });
      var el = document.getElementById('log-list');
      if (!log.length) {
        el.innerHTML = '<div class="arch-empty">Asnjë aktivitet ende.</div>';
        deps.mOpen('log');
        return;
      }
      var actionLabel = {
        LOGIN: 'Hyrje',
        LOGOUT: 'Dalje',
        TABLE_OPEN: 'Hapi tavolinë',
        ADD_ITEM: 'Shtoi artikull',
        CANCEL_ITEM: 'Anulloi artikull',
        PAYMENT: 'Regjistroi pagesë',
        PAYMENT_RESET: 'Riktheu pagesën',
        TABLE_TRANSFER: 'Transferoi tavolinën',
        TABLE_CLOSE: 'Mbylli tavolinën',
        TABLE_CLOSE_UNPAID: 'Mbylli tavolinën pa paguar',
        TABLE_RENAME: 'Riemërtoi tavolinën',
        UNPAID_RESOLVED: 'Shënoi faturën si të paguar',
        TABLE_CLOSE_EOD: 'Mbylli tavolinën në mbyllje ditore',
        END_OF_DAY: 'Bëri mbyllje ditore',
        PRODUCT_CREATE: 'Shtoi produkt',
        PRODUCT_UPDATE: 'Përditësoi produkt',
        PRODUCT_DELETE: 'Fshiu produkt',
        PRODUCT_IMPORT: 'Importoi produkte',
        PRODUCT_BULK_DELETE: 'Fshiu produkte me shumicë',
        WAITER_CREATE: 'Shtoi staf',
        WAITER_DELETE: 'Fshiu staf',
        WAITER_PASSWORD_RESET: 'Ndryshoi fjalëkalimin e stafit',
        PASSWORD_CHANGE: 'Ndryshoi fjalëkalimin',
        INVENTORY_UPDATE: 'Përditësoi inventarin',
        INVENTORY_RESTOCK: 'Rimbushi stokun',
        INVENTORY_TOGGLE: 'Ndryshoi inventarin',
        EXPORT_EXCEL: 'Eksportoi Excel',
        EXPORT_EOD_REPORT: 'Eksportoi raportin ditor',
        EXPORT_PRODUCTS: 'Eksportoi produktet',
        SETUP_EXPORT: 'Eksportoi setup-in e plotë',
        SETUP_IMPORT: 'Importoi setup-in e plotë',
        SUPPORT_EXPORT: 'Eksportoi diagnostikën',
        ARCHIVE_EXPORT: 'Eksportoi arkivën',
        BACKUP_RESTORE: 'Riktheu backup',
        BACKUP_DELETE: 'Fshiu backup',
        BACKUP_BULK_DELETE: 'Fshiu backup-e',
        FULL_RESET: 'Bëri reset total'
      };

      el.innerHTML = log.map(function (l) {
        var action = actionLabel[l.type] || String(l.type || 'unknown').toLowerCase().replace(/_/g, ' ');
        var sentence = deps.esc(l.actor || 'system') + ' · ' + deps.esc(action);
        var details = describeLogEntry(l);
        return '<div class="log-row">' +
          '<div class="lb">' + sentence + '</div>' +
          '<div class="lt">' + deps.esc(l.time || '-') + '</div>' +
          (details ? '<div class="ty">' + deps.esc(details) + '</div>' : '') +
        '</div>';
      }).join('');
      deps.mOpen('log');
    }

    function showDailyReport() {
      var day = deps.shiftLabel();
      var tables = deps.closedTablesSinceLastEod();
      var grossRevenue = deps.dailyRevenue();
      var collectedRevenue = deps.dailyCollectedRevenue ? deps.dailyCollectedRevenue() : grossRevenue;
      var outstandingAmount = deps.dailyOutstandingAmount ? deps.dailyOutstandingAmount() : Math.max(0, grossRevenue - collectedRevenue);
      var sold = deps.dailyItemsSold();
      var cancels = deps.dailyCancels();
      openConfirmModal({
        title: 'Raporti Ditor',
        sub: 'Përmbledhja e shpejtë e shiftit aktual.',
        text:
          'Shifti: ' + day + '\n\n' +
          'Totali i faturuar: ' + deps.f(grossRevenue) + '\n' +
          'Të arkëtuara: ' + deps.f(collectedRevenue) + '\n' +
          'Në borxh: ' + deps.f(outstandingAmount) + '\n' +
          'Tavolina të mbyllura: ' + tables.length + '\n' +
          'Artikuj të shitur: ' + sold + '\n' +
          'Artikuj të anuluar: ' + cancels,
        confirmLabel: 'Mbyll',
        hideCancel: true
      });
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
