(function () {
  function isoDay(d) {
    var x = d || new Date();
    return x.getFullYear() + '-' +
      String(x.getMonth() + 1).padStart(2, '0') + '-' +
      String(x.getDate()).padStart(2, '0');
  }

  // Returns the shift date: if before 06:00, belongs to the previous day's shift
  function shiftDay(d) {
    var x = d || new Date();
    if (x.getHours() < 6) {
      var prev = new Date(x.getTime() - 24 * 60 * 60 * 1000);
      return isoDay(prev);
    }
    return isoDay(x);
  }

  function dtStamp(d) {
    var x = d || new Date();
    return x.toLocaleString();
  }

  function money(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    n = Math.round(n);
    try {
      return n.toLocaleString('sq-AL') + ' LEK';
    } catch (e) {
      return String(n) + ' LEK';
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  window.AppUtils = {
    isoDay: isoDay,
    shiftDay: shiftDay,
    dtStamp: dtStamp,
    money: money,
    escapeHtml: escapeHtml
  };
})();
