#!/bin/bash
# ============================================================
#  Bar POS — macOS / Linux Launcher
#  Just double-click or run:  bash start.sh
#  Everything is automatic. Data is never overwritten.
# ============================================================

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

RUNTIME_DIR="$ROOT/runtime"
LOG_DIR="$RUNTIME_DIR/logs"
STOP_FILE="$RUNTIME_DIR/supervisor.stop"
PID_FILE="$RUNTIME_DIR/barpos-server.pid"
SUP_PID_FILE="$RUNTIME_DIR/supervisor.pid"
# Logs append forever — never rotated or deleted
SERVER_LOG="$LOG_DIR/server.log"
INSTALL_LOG="$LOG_DIR/install.log"

mkdir -p "$LOG_DIR"
echo $$ > "$SUP_PID_FILE"

# ── Helpers ─────────────────────────────────────────────────
_ts()   { date '+%Y-%m-%d %H:%M:%S'; }
log()   { echo "[$(_ts)] $*" | tee -a "$SERVER_LOG"; }
pause() { echo ""; read -rp "  Shtyp Enter per te vazhduar..." _; }

echo ""
echo "  ╔══════════════════════════════════════╗"
echo "  ║       Bar POS — Duke u hapur...      ║"
echo "  ╚══════════════════════════════════════╝"
echo ""

# ── Step 1: Node.js ─────────────────────────────────────────
if ! command -v node >/dev/null 2>&1; then
  echo "  Node.js nuk eshte instaluar."

  if [ "$(uname)" = "Darwin" ]; then
    echo "  Duke shkarkuar Node.js automatikisht..."
    NODE_PKG="/tmp/nodejs-install.pkg"
    # LTS download — macOS universal
    curl -L --progress-bar \
      "https://nodejs.org/dist/v20.18.0/node-v20.18.0.pkg" \
      -o "$NODE_PKG" 2>&1 | tee -a "$INSTALL_LOG"
    if [ -f "$NODE_PKG" ]; then
      echo "  Duke instaluar Node.js (kjo kerkon fjalëkalimin e Mac-ut)..."
      sudo installer -pkg "$NODE_PKG" -target / >> "$INSTALL_LOG" 2>&1
      rm -f "$NODE_PKG"
      # Reload PATH
      export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"
    fi
  fi

  # Final check
  if ! command -v node >/dev/null 2>&1; then
    echo ""
    echo "  ╔════════════════════════════════════════════════╗"
    echo "  ║  INSTALIMI MANUAL I NEVOJSHEM                  ║"
    echo "  ║  1. Shko te: https://nodejs.org               ║"
    echo "  ║  2. Kliko \"Download LTS\"                       ║"
    echo "  ║  3. Hap instaluesin dhe ndiq hapat             ║"
    echo "  ║  4. Mbyll kete dritare dhe hap perseri start   ║"
    echo "  ╚════════════════════════════════════════════════╝"
    pause
    exit 1
  fi
  echo "  Node.js u instalua: $(node --version)"
fi

# Node version check — warn but do not exit
NODE_MAJOR=$(node -e "console.log(parseInt(process.version.slice(1)))" 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 18 ] 2>/dev/null; then
  echo ""
  echo "  KUJDES: Node.js $(node --version) eshte e vjeter (duhet >= 18)."
  echo "  Shko te https://nodejs.org dhe instalo versionin LTS."
  pause
fi

# ── Step 2: Project files check ─────────────────────────────
if [ ! -f "src/server.js" ] || [ ! -f "public/index.html" ]; then
  echo ""
  echo "  ╔════════════════════════════════════════════════╗"
  echo "  ║  GABIM: Folderi i gabuar!                      ║"
  echo "  ║  Sigurohu qe po hap start.sh nga folderi       ║"
  echo "  ║  kryesor i BarPOS (ku gjendet package.json).   ║"
  echo "  ╚════════════════════════════════════════════════╝"
  pause
  exit 1
fi

# ── Step 3: npm install (once, or if package.json changed) ──
PKG_HASH_FILE="$RUNTIME_DIR/.pkg_hash"
CURRENT_HASH=$(md5 -q package.json 2>/dev/null || md5sum package.json 2>/dev/null | cut -d' ' -f1)
SAVED_HASH=$(cat "$PKG_HASH_FILE" 2>/dev/null || echo "")

if [ ! -d "node_modules" ] || [ "$CURRENT_HASH" != "$SAVED_HASH" ]; then
  echo "  Duke instaluar varësite..."
  if node "$(which npm 2>/dev/null || echo npm)" install --loglevel=error >> "$INSTALL_LOG" 2>&1; then
    echo "$CURRENT_HASH" > "$PKG_HASH_FILE"
    echo "  Varësite u instaluan."
  else
    echo ""
    echo "  KUJDES: npm install deshtoi. Shiko $INSTALL_LOG per detaje."
    echo "  Provoj perseri pasi te lidhesh me internetin."
    # Do not exit — try to run anyway if node_modules already exist
    if [ ! -d "node_modules" ]; then
      pause
      exit 1
    fi
  fi
fi

# ── Step 4: Free port 3000 if something else is using it ────
rm -f "$STOP_FILE"
EXISTING_PID=$(lsof -ti tcp:3000 2>/dev/null || true)
if [ -n "$EXISTING_PID" ]; then
  echo "  Port 3000 eshte ne perdorim (PID $EXISTING_PID). Duke e mbyllur..."
  kill $EXISTING_PID 2>/dev/null || true
  sleep 1
fi

# ── Step 5: Open browser when server becomes ready ──────────
_open_browser_when_ready() {
  local tries=0
  while [ $tries -lt 30 ]; do
    if curl -sf --max-time 1 http://localhost:3000/ >/dev/null 2>&1; then
      if command -v open >/dev/null 2>&1; then
        open http://localhost:3000
      elif command -v xdg-open >/dev/null 2>&1; then
        xdg-open http://localhost:3000 >/dev/null 2>&1
      fi
      return
    fi
    sleep 1
    tries=$((tries + 1))
  done
}

# ── Cleanup on exit ──────────────────────────────────────────
_cleanup() {
  touch "$STOP_FILE" 2>/dev/null
  if [ -f "$PID_FILE" ]; then
    _pid=$(cat "$PID_FILE" 2>/dev/null)
    [ -n "$_pid" ] && kill "$_pid" 2>/dev/null
    rm -f "$PID_FILE"
  fi
  rm -f "$SUP_PID_FILE"
  log "Bar POS u ndal."
}
trap _cleanup EXIT INT TERM

echo ""
echo "  Serveri po starton..."
echo "  Hap shfletuesin te: http://localhost:3000"
echo "  (Dritarja hapet automatikisht)"
echo ""
echo "  Shtyp Ctrl+C per te ndalar."
echo ""

log "=== Bar POS nisur ==="
_open_browser_when_ready &

# ── Step 6: Auto-restart supervisor loop ────────────────────
RESTART_DELAY=3
while true; do
  [ -f "$STOP_FILE" ] && break

  # Append logs — never overwrite old data
  node src/server.js >> "$SERVER_LOG" 2>&1 &
  SERVER_PID=$!
  echo $SERVER_PID > "$PID_FILE"

  # Mirror log to terminal in real time
  tail -n 0 -f "$SERVER_LOG" 2>/dev/null &
  TAIL_PID=$!

  wait $SERVER_PID 2>/dev/null
  EXIT_CODE=$?

  kill $TAIL_PID 2>/dev/null
  wait $TAIL_PID 2>/dev/null

  [ -f "$STOP_FILE" ] && break

  log "Serveri u ndal me kod $EXIT_CODE. Rifillo pas ${RESTART_DELAY}s..."
  sleep $RESTART_DELAY
done

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

RUNTIME_DIR="$ROOT/runtime"
LOG_DIR="$RUNTIME_DIR/logs"
STOP_FILE="$RUNTIME_DIR/supervisor.stop"
PID_FILE="$RUNTIME_DIR/barpos-server.pid"
SUPERVISOR_PID_FILE="$RUNTIME_DIR/supervisor.pid"
SERVER_OUT="$LOG_DIR/server.out.log"
SERVER_ERR="$LOG_DIR/server.err.log"

mkdir -p "$LOG_DIR"
echo $$ > "$SUPERVISOR_PID_FILE"

# ── Colour helpers ──────────────────────────────────────────
G='\033[0;32m'; Y='\033[1;33m'; R='\033[0;31m'; N='\033[0m'
log()  { echo -e "${G}[BarPOS]${N} $*"; }
warn() { echo -e "${Y}[BarPOS]${N} $*"; }
err()  { echo -e "${R}[BarPOS]${N} $*"; }

echo ""
echo "  ======================================"
echo "         Bar POS — Duke u hapur..."
echo "  ======================================"
echo ""

# ── Sanity checks ───────────────────────────────────────────
if ! command -v node &>/dev/null; then
  err "Node.js nuk u gjet! Shkarko nga https://nodejs.org (LTS)"
  read -rp "Shtyp Enter per te dale..." _
  exit 1
fi

NODE_VER=$(node -e "process.exit(Number(process.version.match(/^v(\d+)/)[1]) < 18 ? 1 : 0)" 2>/dev/null; echo $?)
if [ "$NODE_VER" = "1" ]; then
  err "Node.js version $(node --version) eshte shume e vjeter. Duhet >= 18."
  read -rp "Shtyp Enter per te dale..." _
  exit 1
fi

if [ ! -f "src/server.js" ] || [ ! -f "public/index.html" ]; then
  err "Folderi i gabuar! Sigurohu qe hap start.sh nga folderi i BarPOS."
  read -rp "Shtyp Enter per te dale..." _
  exit 1
fi

# ── Install dependencies if missing ────────────────────────
if [ ! -d "node_modules" ] || [ ! -f "node_modules/.installed" ]; then
  log "Duke instaluar varësite (nje here e vetme)..."
  if npm install --loglevel=error; then
    touch node_modules/.installed
    log "Varësite u instaluan me sukses."
  else
    err "npm install deshtoi. Kontrollo lidhjen me internetin."
    read -rp "Shtyp Enter per te dale..." _
    exit 1
  fi
fi

# ── Remove stop signal from previous session ────────────────
rm -f "$STOP_FILE"

# ── Open browser once server is ready ──────────────────────
_open_browser() {
  local attempts=0
  while [ $attempts -lt 20 ]; do
    if curl -sf http://localhost:3000/ >/dev/null 2>&1; then
      if command -v open &>/dev/null; then
        open http://localhost:3000
      elif command -v xdg-open &>/dev/null; then
        xdg-open http://localhost:3000
      fi
      return
    fi
    sleep 1
    attempts=$((attempts+1))
  done
}

# ── Cleanup on exit ─────────────────────────────────────────
_cleanup() {
  touch "$STOP_FILE"
  if [ -f "$PID_FILE" ]; then
    local pid
    pid=$(cat "$PID_FILE" 2>/dev/null || true)
    [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
    rm -f "$PID_FILE"
  fi
  rm -f "$SUPERVISOR_PID_FILE"
  log "Bar POS u ndal."
}
trap _cleanup EXIT INT TERM

log "Serveri po starton... Hap http://localhost:3000"
echo ""

_open_browser &

# ── Auto-restart loop ────────────────────────────────────────
RESTART_DELAY=3
while [ ! -f "$STOP_FILE" ]; do
  node src/server.js \
    >> "$SERVER_OUT" 2>> "$SERVER_ERR" &
  SERVER_PID=$!
  echo $SERVER_PID > "$PID_FILE"

  # Also stream to terminal so admin can see logs in real time
  tail -f "$SERVER_OUT" "$SERVER_ERR" 2>/dev/null &
  TAIL_PID=$!

  wait $SERVER_PID
  EXIT_CODE=$?
  kill $TAIL_PID 2>/dev/null || true

  [ -f "$STOP_FILE" ] && break

  warn "Serveri u ndal (code $EXIT_CODE). Rifillo pas ${RESTART_DELAY}s..."
  sleep $RESTART_DELAY
done
