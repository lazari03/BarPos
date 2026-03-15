(function () {
  function isoDay(d) {
    var x = d || new Date();
    return x.getFullYear() + '-' +
      String(x.getMonth() + 1).padStart(2, '0') + '-' +
      String(x.getDate()).padStart(2, '0');
  }

  function dtStamp(d) {
    var x = d || new Date();
    return x.toLocaleString();
  }

  function money(v) {
    return (v || 0).toFixed(2);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  window.AppUtils = {
    isoDay: isoDay,
    dtStamp: dtStamp,
    money: money,
    escapeHtml: escapeHtml
  };
})();
