(function () {
  function num(value) {
    return Number(value || 0);
  }

  function lineTotal(item) {
    return Math.max(0, num(item && item.qty)) *
      Math.max(0, num(item && item.price));
  }

  function storedPaid(item, total) {
    if (!item || item.paidAmount == null || item.paidAmount === '') return null;
    return Math.max(0, Math.min(total, num(item.paidAmount)));
  }

  function buildRows(items, paidAmount) {
    var paidLeft = Math.max(0, num(paidAmount));

    return (items || []).map(function (item) {
      var total = lineTotal(item);
      var paid = storedPaid(item, total);
      if (paid == null) paid = Math.min(total, paidLeft);
      var unpaid = Math.max(0, total - paid);

      paidLeft = Math.max(0, paidLeft - paid);

      return Object.assign({}, item, {
        lineTotal: total,
        paidAmount: paid,
        unpaidAmount: unpaid,
        paymentState: unpaid <= 0
          ? 'paid'
          : (paid > 0 ? 'partial' : 'unpaid')
      });
    });
  }

  function summarizeRows(rows) {
    return (rows || []).reduce(function (sum, row) {
      sum.total += num(row && row.lineTotal);
      sum.paid += num(row && row.paidAmount);
      sum.unpaid += num(row && row.unpaidAmount);
      return sum;
    }, { total: 0, paid: 0, unpaid: 0 });
  }

  window.PaymentBreakdown = {
    buildRows: buildRows,
    summarizeRows: summarizeRows
  };
})();
