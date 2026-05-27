(function () {
  function createUiController(deps) {
    var toastTimeout = null;
    var audioCtx = null;
    var notifyTimeout = null;

    function toast(msg, type) {
      var el = document.getElementById('toast');
      el.textContent = msg;
      el.className = 'show' + (type ? ' ' + type : '');
      clearTimeout(toastTimeout);
      var duration = (type === 'er') ? 5000 : 2500;
      toastTimeout = setTimeout(function () { el.className = ''; }, duration);
    }

    function toggleMobileMenu() {
      var sb = document.getElementById('sb');
      var overlay = document.getElementById('sb-overlay');
      sb.classList.toggle('open');
      overlay.classList.toggle('show');
    }

    function closeMobileMenu() {
      var sb = document.getElementById('sb');
      var overlay = document.getElementById('sb-overlay');
      sb.classList.remove('open');
      overlay.classList.remove('show');
    }

    function setupMobileNavigation() {
      var originalGoDash = window.goDash;
      window.goDash = function () { closeMobileMenu(); originalGoDash(); };
      var originalGoUnpaid = window.goUnpaid;
      window.goUnpaid = function () { closeMobileMenu(); originalGoUnpaid(); };
      var originalGoProds = window.goProds;
      window.goProds = function () { closeMobileMenu(); originalGoProds(); };
      var originalGoInventory = window.goInventory;
      if (originalGoInventory) {
        window.goInventory = function () { closeMobileMenu(); originalGoInventory(); };
      }
      var originalGoWaiters = window.goWaiters;
      if (originalGoWaiters) {
        window.goWaiters = function () { closeMobileMenu(); originalGoWaiters(); };
      }
      var originalGoTable = window.goTable;
      window.goTable = function (id) { closeMobileMenu(); originalGoTable(id); };
      var originalGoArchive = window.goArchive;
      window.goArchive = function () { closeMobileMenu(); originalGoArchive(); };
      var originalGoSettings = window.goSettings;
      window.goSettings = function () { closeMobileMenu(); originalGoSettings(); };
    }

    function playNotifySound() {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.18].forEach(function (delay) {
          var osc = audioCtx.createOscillator();
          var gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.type = 'sine';
          osc.frequency.value = 880;
          gain.gain.value = 0.3;
          osc.start(audioCtx.currentTime + delay);
          osc.stop(audioCtx.currentTime + delay + 0.12);
        });
      } catch (e) {}
    }

    function checkNewOrders(newCount) {
      var lastOrderCount = deps.getLastOrderCount();
      if (lastOrderCount === -1) {
        deps.setLastOrderCount(newCount);
        return;
      }
      if (newCount > lastOrderCount && deps.can('RECEIVE_NOTIFICATIONS')) {
        var badge = document.getElementById('notify-badge');
        var diff = newCount - lastOrderCount;
        badge.textContent = '🔔 ' + diff + ' porosi të reja!';
        badge.classList.add('show');
        clearTimeout(notifyTimeout);
        notifyTimeout = setTimeout(function () {
          badge.classList.remove('show');
        }, 5000);

        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Bar POS — Porosi e Re', {
            body: diff + ' porosi të reja u shtuan!',
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🍺</text></svg>'
          });
        }
      }
      deps.setLastOrderCount(newCount);
    }

    function dismissNotify() {
      document.getElementById('notify-badge').classList.remove('show');
    }

    function requestNotifyPermission() {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }

    return {
      toast: toast,
      toggleMobileMenu: toggleMobileMenu,
      closeMobileMenu: closeMobileMenu,
      setupMobileNavigation: setupMobileNavigation,
      playNotifySound: playNotifySound,
      checkNewOrders: checkNewOrders,
      dismissNotify: dismissNotify,
      requestNotifyPermission: requestNotifyPermission
    };
  }

  window.createUiController = createUiController;
})();
