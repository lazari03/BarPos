(function () {
  function createWaitersController(deps) {
    function escapeJsString(value) {
      return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    }

    async function readJsonSafe(resp) {
      try {
        return await resp.json();
      } catch (err) {
        return null;
      }
    }

    async function refreshWaiters() {
      var resp = await fetch('/waiters', {
        credentials: 'same-origin'
      });
      var data = await readJsonSafe(resp);
      if (!resp.ok || !Array.isArray(data)) {
        throw new Error(
          data && data.error
            ? data.error
            : 'Lista e stafit nuk u rifreskua.'
        );
      }
      deps.setWaiters(data);
      return data;
    }

    function upsertWaiter(waiter) {
      var current = (deps.getWaiters() || []).slice();
      var key = waiter && waiter.username ? waiter.username : '';
      var index = current.findIndex(function (item) {
        return item.username === key;
      });
      if (index >= 0) current[index] = waiter;
      else current.push(waiter);
      deps.setWaiters(current);
      return current;
    }

    window.openResetWaiterPass = function (username, name) {
      window._resetWaiterUser = username;
      document.getElementById('resetwaiterpass-name').textContent = name + ' (' + username + ')';
      document.getElementById('resetwaiter-new-pass').value = '';
      document.getElementById('resetwaiter-conf-pass').value = '';
      document.getElementById('resetwaiterpass-err').textContent = '';
      document.getElementById('m-resetwaiterpass').style.display = 'block';
      document.getElementById('mo').classList.add('open');
    };

    window.doAdminResetWaiterPass = async function () {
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
          credentials: 'same-origin',
          body: JSON.stringify({ username: window._resetWaiterUser, newPassword: newPass })
        });
        var data = await readJsonSafe(resp);
        if (!resp.ok) {
          errEl.textContent = data && data.error ? data.error : 'Gabim gjatë ndryshimit!';
          return;
        }
        if (deps.logAction) {
          deps.logAction('WAITER_PASSWORD_RESET', {
            username: window._resetWaiterUser
          });
        }
        deps.mClose();
        deps.toast('Fjalëkalimi u ndryshua!', 'ok');
      } catch (e) {
        errEl.textContent = 'Gabim rrjeti!';
      }
    };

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
        var safeUser = escapeJsString(w.username);
        var safeName = escapeJsString(w.name);
        return '<div class="pt-r">' +
          '<span class="nm">' + deps.esc(w.username) + '</span>' +
          '<span class="ct">' + deps.esc(w.name) + ' <small style="opacity:.6">(' + deps.esc(roleLabel) + ')</small></span>' +
          '<span class="pr">' + deps.esc(w.createdAt || '-') + '</span>' +
          '<span class="ac">' +
            '<button class="ib dl" onclick="delWaiter(\'' + safeUser + '\')">Fshi</button>' +
            '<button class="ib" onclick="openResetWaiterPass(\'' + safeUser + '\', \'' + safeName + '\')">Ndrysho Fjalëkalimin</button>' +
          '</span></div>';
      }).join('');
    }

    async function doAddWaiter() {
      if (!deps.can('MANAGE_WAITERS')) {
        deps.toast('Nuk ke leje për stafin.', 'er');
        return;
      }
      var name = document.getElementById('in-wname').value.trim();
      var user = document.getElementById('in-wuser').value.trim().toLowerCase();
      var pass = document.getElementById('in-wpass').value;

      if (!name) { deps.toast('Shkruaj emrin!', 'er'); return; }
      if (!user) { deps.toast('Shkruaj përdoruesin!', 'er'); return; }
      if (user === deps.roles.ADMIN) { deps.toast('Nuk mund të përdoret "admin"!', 'er'); return; }
      if (!pass || pass.length < 4) { deps.toast('Fjalëkalimi duhet të ketë së paku 4 shkronja!', 'er'); return; }

      var role = document.getElementById('in-wrole') ? document.getElementById('in-wrole').value : 'waiter';
      var roleLabel = deps.roleLabels[role] || role;

      try {
        var resp = await fetch('/waiters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username: user, name: name, password: pass, role: role })
        });
        var created = await readJsonSafe(resp);
        if (!resp.ok) {
          deps.toast(created && created.error ? created.error : 'Gabim gjatë shtimit!', 'er');
          return;
        }

        upsertWaiter(created || {
          username: user,
          name: name,
          role: role,
          mustChangePassword: false
        });
        document.getElementById('in-wname').value = '';
        document.getElementById('in-wuser').value = '';
        document.getElementById('in-wpass').value = '';
        if (document.getElementById('in-wrole')) document.getElementById('in-wrole').value = 'waiter';
        deps.mClose();
        if (deps.logAction) {
          deps.logAction('WAITER_CREATE', {
            username: user,
            name: name,
            role: role
          });
        }
        rWaiters();
        deps.toast(name + ' u shtua si ' + roleLabel, 'ok');
        refreshWaiters().then(rWaiters).catch(function () {});
      } catch (e) {
        deps.toast('Gabim rrjeti!', 'er');
      }
    }

    function delWaiter(username) {
      if (!deps.can('MANAGE_WAITERS')) return;
      var waiters = deps.getWaiters();
      var waiter = waiters.find(function (x) { return x.username === username; });
      if (!waiter) return;
      openConfirmModal({
        title: 'Fshi Stafin',
        text: 'Llogaria "' + waiter.name + '" do të hiqet nga sistemi.',
        confirmLabel: 'Fshi',
        danger: true,
        onConfirm: function () {
          fetch('/waiters/' + encodeURIComponent(username), {
            method: 'DELETE',
            credentials: 'same-origin'
          })
            .then(function (resp) {
              if (!resp.ok) {
                return readJsonSafe(resp).then(function (data) {
                  throw new Error((data && data.error) ? data.error : 'Gabim gjatë fshirjes');
                });
              }
              var updated = (deps.getWaiters() || []).filter(function (item) {
                return item.username !== username;
              });
              deps.setWaiters(updated);
              rWaiters();
              return refreshWaiters().catch(function () {
                return updated;
              });
            })
            .then(function (updatedWaiters) {
              deps.setWaiters(updatedWaiters);
              if (deps.logAction) {
                deps.logAction('WAITER_DELETE', {
                  username: waiter.username,
                  name: waiter.name
                });
              }
              rWaiters();
              deps.toast(waiter.name + ' u fshi', 'ok');
            })
            .catch(function (err) {
              deps.toast(err && err.message ? err.message : 'Gabim gjatë fshirjes!', 'er');
            });
        }
      });
    }

    return {
      rWaiters: rWaiters,
      doAddWaiter: doAddWaiter,
      delWaiter: delWaiter
    };
  }

  window.createWaitersController = createWaitersController;
})();
