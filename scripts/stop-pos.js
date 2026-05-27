#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT     = path.resolve(__dirname, '..');
const PID_FILE = path.join(ROOT, 'runtime', 'barpos-server.pid');
const SUP_FILE = path.join(ROOT, 'runtime', 'supervisor.pid');
const STOP_FILE = path.join(ROOT, 'runtime', 'supervisor.stop');

function stopWindows() {
  spawnSync('cmd', ['/c', 'stop.bat'], { cwd: ROOT, stdio: 'inherit' });
}

function killPid(pid) {
  try {
    process.kill(pid, 'SIGTERM');
    return true;
  } catch (e) {
    return false;
  }
}

function stopUnixLike() {
  var stopped = false;

  // Signal the supervisor loop to stop (prevents auto-restart)
  try { fs.writeFileSync(STOP_FILE, '1', 'utf8'); } catch (_) {}

  // Kill the supervisor process first
  if (fs.existsSync(SUP_FILE)) {
    var supRaw = String(fs.readFileSync(SUP_FILE, 'utf8') || '').trim();
    var supPid = Number(supRaw);
    if (supPid > 0) { killPid(supPid); stopped = true; }
    try { fs.unlinkSync(SUP_FILE); } catch (_) {}
  }

  // Kill the server process
  if (fs.existsSync(PID_FILE)) {
    var raw = String(fs.readFileSync(PID_FILE, 'utf8') || '').trim();
    var pid = Number(raw);
    if (pid > 0) stopped = killPid(pid) || stopped;
    try { fs.unlinkSync(PID_FILE); } catch (e) {}
  }

  if (!stopped) {
    var out = spawnSync('lsof', ['-ti', 'tcp:3000'], { cwd: ROOT, encoding: 'utf8' });
    var list = String((out && out.stdout) || '').trim().split(/\s+/).filter(Boolean);
    list.forEach(function (idText) {
      var pid = Number(idText);
      if (pid > 0) stopped = killPid(pid) || stopped;
    });
  }

  if (stopped) {
    console.log('Bar POS u ndal.');
  } else {
    console.log('Bar POS nuk ishte duke punuar.');
  }
}

if (process.platform === 'win32') {
  stopWindows();
} else {
  stopUnixLike();
}
