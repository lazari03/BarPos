function _supportExportFilename(resp) {
  var header = resp.headers.get('Content-Disposition') || '';
  var match = header.match(/filename="([^"]+)"/i);
  return match && match[1]
    ? match[1]
    : ('Bar_POS_Diagnostics_' + isoDay() + '.json');
}

function exportSupportDiagnostics() {
  if (!isAdminUser()) {
    toast('Vetëm admini mund të eksportojë diagnostikën.', 'er');
    return;
  }

  fetch('/support-export')
    .then(function (resp) {
      if (!resp.ok) throw new Error('Eksporti i diagnostikës dështoi');
      return Promise.all([
        resp.blob(),
        Promise.resolve(_supportExportFilename(resp))
      ]);
    })
    .then(function (result) {
      var blob = result[0];
      var filename = result[1];
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      logAction('SUPPORT_EXPORT', { filename: filename });
      toast('Diagnostika u eksportua', 'ok');
    })
    .catch(function (err) {
      toast(
        err && err.message
          ? err.message
          : 'Eksporti i diagnostikës dështoi',
        'er'
      );
    });
}
