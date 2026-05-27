function _setupExportFilename(resp) {
  var header = resp.headers.get('Content-Disposition') || '';
  var match = header.match(/filename="([^"]+)"/i);
  return match && match[1] ? match[1] : ('Bar_POS_Setup_' + isoDay() + '.json');
}

function triggerFullSetupImport() {
  var input;
  if (!isAdminUser()) {
    toast('Vetëm admini mund të importojë setup-in e plotë.', 'er');
    return;
  }
  input = document.getElementById('setup-import-file');
  if (!input) return;
  input.value = '';
  input.click();
}

function _readSetupImportFile(file) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      resolve(String(reader.result || ''));
    };
    reader.onerror = function () {
      reject(new Error('Leximi i skedarit dështoi'));
    };
    reader.readAsText(file);
  });
}

function importFullSetupFile(input) {
  var file = input && input.files && input.files[0];
  if (!file) return;

  _readSetupImportFile(file)
    .then(function (raw) {
      var payload;
      try {
        payload = JSON.parse(raw);
      } catch (err) {
        throw new Error('Skedari JSON nuk lexohet');
      }
      payload.meta = payload.meta || {};
      payload.meta.filename = file.name;

      openConfirmModal({
        title: 'Importo Setup-in e Plotë',
        text: file.name + '\n\nKjo do zëvendësojë të gjitha të dhënat aktuale. Gjendja aktuale do ruhet automatikisht si kopje sigurie.',
        confirmLabel: 'Importo',
        danger: true,
        onConfirm: function () {
          fetch('/setup-import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })
            .then(function (resp) {
              return resp.json().then(function (data) {
                return { ok: resp.ok, data: data };
              });
            })
            .then(function (result) {
              var msg;
              if (!result.ok) {
                throw new Error(
                  result.data && result.data.error
                    ? result.data.error
                    : 'Importi i setup-it dështoi'
                );
              }

              // Restore map layout to localStorage — must happen before reload
              if (payload.mapSlots && Array.isArray(payload.mapSlots.slots)) {
                try {
                  localStorage.setItem('barpos_map_v1', JSON.stringify(payload.mapSlots));
                } catch (e) {}
              }

              msg = 'Setup-i u importua';
              if (result.data && result.data.safetyBackup) {
                msg += '. Gjendja aktuale u ruajt si ' + result.data.safetyBackup;
              }
              toast(msg, 'ok');
              loadFromFile(function (ok) {
                if (!ok) {
                  location.reload();
                  return;
                }
                ld();
                goSettings();
              });
            })
            .catch(function (err) {
              toast(
                err && err.message
                  ? err.message
                  : 'Importi i setup-it dështoi',
                'er'
              );
            });
        }
      });
    })
    .catch(function (err) {
      toast(
        err && err.message
          ? err.message
          : 'Importi i setup-it dështoi',
        'er'
      );
    })
    .finally(function () {
      if (input) input.value = '';
    });
}

function exportFullSetup() {
  if (!isAdminUser()) {
    toast('Vetëm admini mund të eksportojë setup-in e plotë.', 'er');
    return;
  }

  // Flush current in-memory state to DB first, then export from DB
  var btn = document.getElementById('tb-save-btn');
  if (btn) btn.classList.add('saving');

  var flushPromise;
  if (typeof saveToFile === 'function') {
    saveToFile();
    // Wait briefly for the POST to complete before fetching the export
    flushPromise = new Promise(function (resolve) { setTimeout(resolve, 800); });
  } else {
    flushPromise = Promise.resolve();
  }

  flushPromise.then(function () {
    return fetch('/setup-export');
  })
    .then(function (resp) {
      if (!resp.ok) throw new Error('Eksporti i setup-it dështoi');
      return Promise.all([resp.json(), Promise.resolve(_setupExportFilename(resp))]);
    })
    .then(function (result) {
      var payload  = result[0];
      var filename = result[1];

      // Embed the local map layout so it survives cross-machine migration
      var localSlots = loadSlotsLocal();
      if (localSlots) payload.mapSlots = localSlots;

      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url  = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href     = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      logAction('SETUP_EXPORT', { filename: filename });
      toast('Setup-i u eksportua', 'ok');
    })
    .catch(function (err) {
      toast(err && err.message ? err.message : 'Eksporti i setup-it dështoi', 'er');
    })
    .finally(function () {
      var btn = document.getElementById('tb-save-btn');
      if (btn) btn.classList.remove('saving');
    });
}
