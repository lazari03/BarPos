(function () {
  function createWaitersController(deps) {
    function rWaiters() {
      var waiters = deps.getWaiters();
      var el = document.getElementById('wlist');
      if (!waiters.length) {
        el.innerHTML = '<div style="padding:30px;text-align:center;color:var(--color-text-dim)">Asnjë staf ende.</div>';
        return;
      }
      var labels = deps.roleLabels;
      el.innerHTML = waiters.map(function (w) {
        var roleLabel = labels[w.role] || labels.waiter || w.role || 'Kamarier';
        return '<div class="pt-r">' +
          '<span class="nm">' + deps.esc(w.username) + '</span>' +
          '<span class="ct">' + deps.esc(w.name) + ' <small style="opacity:.6">(' + deps.esc(roleLabel) + ')</small></span>' +
          '<span class="pr">' + deps.esc(w.createdAt || '-') + '</span>' +
          '<span class="ac">' +
            '<button class="ib dl" onclick="delWaiter(\'' + deps.esc(w.username) + '\')">Fshi</button>' +
            '<button class="ib" onclick="openResetWaiterPass(\'' + deps.esc(w.username) + '\', \'" + deps.esc(w.name) + "\')">Ndrysho Fjalëkalimin</button>' +
          '</span></div>';
        // Open admin reset waiter password modal
        window.openResetWaiterPass = function(username, name) {
          window._resetWaiterUser = username;
          document.getElementById('resetwaiterpass-name').textContent = name + ' (' + username + ')';
          document.getElementById('resetwaiter-new-pass').value = '';
          document.getElementById('resetwaiter-conf-pass').value = '';
          document.getElementById('resetwaiterpass-err').textContent = '';
          document.getElementById('m-resetwaiterpass').style.display = 'block';
          document.getElementById('mo').classList.add('open');
        };

        // Admin resets waiter password
        window.doAdminResetWaiterPass = async function() {
          var newPass = document.getElementById('resetwaiter-new-pass').value;
          var confPass = document.getElementById('resetwaiter-conf-pass').value;
          var errEl = document.getElementById('resetwaiterpass-err');
          errEl.textContent = '';
          if (!newPass || newPass.length < 4) {
            errEl.textContent = 'Fjalëkalimi duhet të ketë së paku 4 shkronja!';
            return;
          }
          if (newPass !== confPass) {
            errEl.textContent = 'Fjalëkalimet nuk përputhen!';
            return;
          }
          try {
              var resp = await fetch('/auth/admin-reset-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: window._resetWaiterUser, newPassword: newPass })
            });
            var data = await resp.json();
            if (!resp.ok) {
              errEl.textContent = data && data.error ? data.error : 'Gabim gjatë ndryshimit!';
              return;
            }
            document.getElementById('m-resetwaiterpass').style.display = 'none';
            document.getElementById('mo').classList.remove('open');
            deps.toast('Fjalëkalimi u ndryshua!', 'ok');
          } catch (e) {
            errEl.textContent = 'Gabim rrjeti!';
          }
        };
      }).join('');
    }

    async function doAddWaiter() {
      if (!deps.can('MANAGE_WAITERS')) return;
      var name = document.getElementById('in-wname').value.trim();
      var user = document.getElementById('in-wuser').value.trim().toLowerCase();
      var pass = document.getElementById('in-wpass').value;
      if (!name) { deps.toast('Shkruaj emrin!', 'er'); return; }
      if (!user) { deps.toast('Shkruaj përdoruesin!', 'er'); return; }
      if (user === deps.roles.ADMIN) { deps.toast('Nuk mund të përdoret "admin"!', 'er'); return; }
      if (!pass || pass.length < 4) { deps.toast('Fjalëkalimi duhet të ketë së paku 4 shkronja!', 'er'); return; }

      var role = document.getElementById('in-wrole') ? document.getElementById('in-wrole').value : 'waiter';
      var roleLabel = deps.roleLabels[role] || role;
      // Send to backend
      try {
        var resp = await fetch('/waiters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: user, name: name, password: pass, role: role })
        });
        if (!resp.ok) {
          var err = await resp.json();
          deps.toast(err && err.error ? err.error : 'Gabim gjatë shtimit!', 'er');
          return;
        }
        // Success: reload staff list
        var waiters = await (await fetch('/waiters')).json();
        deps.setWaiters(waiters);
        document.getElementById('in-wname').value = '';
        document.getElementById('in-wuser').value = '';
        document.getElementById('in-wpass').value = '';
        if (document.getElementById('in-wrole')) document.getElementById('in-wrole').value = 'waiter';
        deps.mClose();
        rWaiters();
        deps.toast(name + ' u shtua si ' + roleLabel, 'ok');
      } catch (e) {
        deps.toast('Gabim rrjeti!', 'er');
      }
    }

    function delWaiter(username) {
      if (!deps.can('MANAGE_WAITERS')) return;
      var waiters = deps.getWaiters();
      var waiter = waiters.find(function (x) { return x.username === username; });
      if (!waiter) return;
      if (confirm('Fshi kamarierin "' + waiter.name + '"?')) {
        deps.setWaiters(waiters.filter(function (x) { return x.username !== username; }));
        rWaiters();
        deps.toast(waiter.name + ' u fshi');
      }
    }

    return {
      rWaiters: rWaiters,
      doAddWaiter: doAddWaiter,
      delWaiter: delWaiter
    };
  }

  window.createWaitersController = createWaitersController;
})();
