#!/usr/bin/env node
/* ================================================================
   Bar POS — Cross-platform supervisor (no extra installs required)
   - Auto-installs npm dependencies on first run
   - Auto-restarts the server if it crashes
   - Opens the browser once the server is ready
   - Writes PID files so stop-pos.js can cleanly shut it down
   ================================================================ */

'use strict';

const fs           = require('fs');
const path         = require('path');
const http         = require('http');
const { spawn, execFileSync } = require('child_process');

const ROOT         = path.resolve(__dirname, '..');
const SERVER_FILE  = path.join(ROOT, 'src', 'server.js');
const APP_URL      = 'http://localhost:3000';
const RUNTIME_DIR  = path.join(ROOT, 'runtime');
const LOG_DIR      = path.join(RUNTIME_DIR, 'logs');
const PID_FILE     = path.join(RUNTIME_DIR, 'barpos-server.pid');
const SUP_PID_FILE = path.join(RUNTIME_DIR, 'supervisor.pid');
const STOP_FILE    = path.join(RUNTIME_DIR, 'supervisor.stop');
// Single combined log — appended forever, never truncated
const SERVER_LOG   = path.join(LOG_DIR, 'server.log');

const RESTART_DELAY_MS  = 3000;
const BROWSER_POLL_MS   = 1000;
const BROWSER_MAX_TRIES = 25;

// ── Helpers ──────────────────────────────────────────────────

function ensureDirs() {
  [RUNTIME_DIR, LOG_DIR].forEach(function (d) {
    try { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); } catch (_) {}
  });
}

function writePid(file, pid) {
  try { fs.writeFileSync(file, String(pid), 'utf8'); } catch (_) {}
}

function clearPid(file) {
  try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (_) {}
}

function log(msg)  { process.stdout.write('[BarPOS] ' + msg + '\n'); }
function warn(msg) { process.stdout.write('[BarPOS] WARN: ' + msg + '\n'); }
function err(msg)  { process.stderr.write('[BarPOS] ERROR: ' + msg + '\n'); }

// ── Sanity checks ────────────────────────────────────────────

function assertProjectShape() {
  if (!fs.existsSync(SERVER_FILE)) {
    err('Missing src/server.js — wrong folder?');
    process.exit(1);
  }
  if (!fs.existsSync(path.join(ROOT, 'public', 'index.html'))) {
    err('Missing public/index.html — incomplete installation?');
    process.exit(1);
  }
}

// ── npm install (once) ───────────────────────────────────────

function ensureDependencies() {
  const marker = path.join(ROOT, 'node_modules', '.installed');
  if (fs.existsSync(marker)) return;
  log('Installing dependencies (first run — this takes ~30 seconds)...');
  try {
    execFileSync(
      process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['install', '--loglevel=error'],
      { cwd: ROOT, stdio: 'inherit' }
    );
    try { fs.writeFileSync(marker, '1', 'utf8'); } catch (_) {}
    log('Dependencies installed.');
  } catch (e) {
    err('npm install failed: ' + e.message);
    err('Check your internet connection and try again.');
    process.exit(1);
  }
}

// ── Browser open ─────────────────────────────────────────────

function openBrowser(url) {
  var cmd, args;
  if (process.platform === 'win32')  { cmd = 'cmd';      args = ['/c', 'start', '', url]; }
  else if (process.platform === 'darwin') { cmd = 'open'; args = [url]; }
  else                               { cmd = 'xdg-open'; args = [url]; }
  try {
    var p = spawn(cmd, args, { cwd: ROOT, stdio: 'ignore', detached: true });
    p.unref();
  } catch (_) {}
}

function pollUntilReady(url, tries, callback) {
  if (tries <= 0) { callback(false); return; }
  http.get(url, function (res) {
    res.resume();
    if (res.statusCode >= 200 && res.statusCode < 500) { callback(true); }
    else { setTimeout(function () { pollUntilReady(url, tries - 1, callback); }, BROWSER_POLL_MS); }
  }).on('error', function () {
    setTimeout(function () { pollUntilReady(url, tries - 1, callback); }, BROWSER_POLL_MS);
  });
}

// ── Server process management ────────────────────────────────

var _child   = null;
var _stopped = false;

function cleanup() {
  _stopped = true;
  if (_child) { try { _child.kill('SIGTERM'); } catch (_) {} }
  clearPid(PID_FILE);
  clearPid(SUP_PID_FILE);
  try { if (fs.existsSync(STOP_FILE)) fs.unlinkSync(STOP_FILE); } catch (_) {}
}

process.on('SIGINT',  function () { log('Stopping...'); cleanup(); process.exit(0); });
process.on('SIGTERM', function () { log('Stopping...'); cleanup(); process.exit(0); });

function startOnce(onExit) {
  // Always append — old log data is never lost
  var logStream = fs.createWriteStream(SERVER_LOG, { flags: 'a' });
  var ts = new Date().toISOString();
  logStream.write('\n=== Bar POS started at ' + ts + ' ===\n');

  _child = spawn(process.execPath, [SERVER_FILE], {
    cwd:   ROOT,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  writePid(PID_FILE, _child.pid);

  _child.stdout.pipe(logStream, { end: false });
  _child.stderr.pipe(logStream, { end: false });
  // Mirror to terminal
  _child.stdout.pipe(process.stdout);
  _child.stderr.pipe(process.stderr);

  _child.on('exit', function (code, signal) {
    var ts2 = new Date().toISOString();
    logStream.write('=== Bar POS exited at ' + ts2 + ' code=' + code + ' signal=' + signal + ' ===\n');
    logStream.end();
    clearPid(PID_FILE);
    onExit(code, signal);
  });

  return _child;
}

function supervisorLoop(isFirstStart) {
  if (_stopped || fs.existsSync(STOP_FILE)) return;

  startOnce(function (code, signal) {
    if (_stopped || fs.existsSync(STOP_FILE)) return;
    warn('Server exited (code=' + code + ' signal=' + signal + '). Restarting in ' + (RESTART_DELAY_MS / 1000) + 's...');
    setTimeout(function () { supervisorLoop(false); }, RESTART_DELAY_MS);
  });

  if (isFirstStart) {
    log('Server starting... opening ' + APP_URL);
    pollUntilReady(APP_URL, BROWSER_MAX_TRIES, function (ready) {
      if (ready) {
        log('Server is ready. Opening browser.');
        openBrowser(APP_URL);
      } else {
        log('Server took too long. Open ' + APP_URL + ' manually.');
      }
    });
  }
}

// ── Entry ─────────────────────────────────────────────────────

console.log('');
console.log('  ===================================');
console.log('       Bar POS — Duke u hapur...');
console.log('  ===================================');
console.log('');

ensureDirs();
assertProjectShape();
ensureDependencies();

// Remove any leftover stop signal
try { if (fs.existsSync(STOP_FILE)) fs.unlinkSync(STOP_FILE); } catch (_) {}

writePid(SUP_PID_FILE, process.pid);

supervisorLoop(true);

