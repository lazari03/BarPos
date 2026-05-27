# BarPOS — Setup & Deployment Guide

## Requirements

| Requirement | Version |
|------------|---------|
| Node.js | ≥ 18.0 |
| PostgreSQL | ≥ 14 |
| PM2 (optional, recommended) | latest |

---

## 1. Install Node.js

### macOS
```bash
# Using Homebrew
brew install node
node --version   # must be 18+
```

### Ubuntu / Debian
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node --version
```

### Windows
Download the LTS installer from https://nodejs.org and run it.

---

## 2. Install PostgreSQL

### macOS
```bash
brew install postgresql@16
brew services start postgresql@16
```

### Ubuntu / Debian
```bash
sudo apt-get install -y postgresql postgresql-contrib
sudo systemctl enable postgresql
sudo systemctl start postgresql
```

### Windows
Download from https://www.postgresql.org/download/windows/ and run the installer.

---

## 3. Create the Database

```bash
# Open the PostgreSQL prompt
psql -U postgres

# Inside psql:
CREATE USER barpos_user WITH PASSWORD 'choose_a_strong_password';
CREATE DATABASE barpos OWNER barpos_user;
\q
```

---

## 4. Configure Environment

Copy the example env file and fill in your values:

```bash
cp .env.example .env
```

Edit `.env`:

```env
# PostgreSQL connection
DB_HOST=localhost
DB_PORT=5432
DB_NAME=barpos
DB_USER=barpos_user
DB_PASS=choose_a_strong_password

# Session secret — generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
BARPOS_SESSION_SECRET=your_long_random_secret_here

# Optional: set to 1 to auto-kill process if port is already in use
BARPOS_AUTO_KILL_PORT=0

# Optional: enable secure cookie flag when behind HTTPS reverse proxy
BARPOS_SECURE_COOKIE=1

# Optional: auto-save checkpoint interval in milliseconds (default: 300000 = 5 min)
BARPOS_AUTOSAVE_INTERVAL_MS=300000
```

---

## 5. Install Dependencies

```bash
cd /path/to/BarPOS
npm install
```

---

## 6. First Run (creates DB tables automatically)

```bash
node src/server.js
```

Open http://localhost:3000 in your browser.  
Login with: **username** `admin` / **password** `admin` (change immediately after first login).

---

## 7. Production — Run with PM2 (auto-restart on crash)

### Install PM2 globally
```bash
npm install -g pm2
```

### Start BarPOS
```bash
pm2 start ecosystem.config.js
```

### Persist across reboots
```bash
pm2 save
pm2 startup    # follow the printed command, paste it into your terminal
```

### Useful PM2 commands
```bash
pm2 status              # see if barpos is running
pm2 logs barpos         # live logs
pm2 restart barpos      # restart after config change
pm2 stop barpos         # stop the server
pm2 delete barpos       # remove from PM2 list
```

---

## 8. HTTPS with Nginx (recommended for production)

Install nginx:
```bash
# Ubuntu
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

Create `/etc/nginx/sites-available/barpos`:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        keep-alive;
        proxy_read_timeout 60s;
    }
}
```

Enable and get SSL:
```bash
sudo ln -s /etc/nginx/sites-available/barpos /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

Set `BARPOS_SECURE_COOKIE=1` in `.env` when HTTPS is active.

---

## 9. Auto-Save Checkpoints

BarPOS automatically saves a full system checkpoint to the database every **5 minutes** (configurable via `BARPOS_AUTOSAVE_INTERVAL_MS`).

The checkpoint is only committed if it passes validation — the previous checkpoint is never overwritten with a corrupt or incomplete save.

### Export a checkpoint (for migration / full backup)
In the admin panel → Settings → **Export Checkpoint** button, or directly:
```
GET /api/checkpoint/export     (admin session required)
```

### Check checkpoint status
```
GET /api/checkpoint/status
```

### Force an immediate checkpoint save
```
POST /api/checkpoint/save
```

### Restore from a checkpoint
Use the **Setup Import** feature in admin Settings, importing the downloaded checkpoint JSON file.

---

## 10. Migrating to a New Machine

1. On the old machine: export checkpoint from admin Settings → Export Checkpoint
2. On the new machine: complete steps 1–6 above (first run creates the DB schema)
3. In the new machine's admin panel: Settings → Import Setup → upload the checkpoint file
4. All data (products, archive, reports, staff, settings) is restored

---

## 11. Backups

Automatic backups are saved to `data/backups/` on every significant operation (import, restore).

For additional off-site backups, schedule a PostgreSQL dump:
```bash
# Add to crontab (crontab -e) — runs daily at 3:00 AM
0 3 * * * pg_dump -U barpos_user barpos > /backups/barpos-$(date +\%Y-\%m-\%d).sql
```

---

## 12. Troubleshooting

| Problem | Solution |
|---------|----------|
| `port 3000 already in use` | Set `BARPOS_AUTO_KILL_PORT=1` or run `lsof -ti:3000 \| xargs kill -9` |
| `Database connection failed` | Check `.env` DB credentials and that PostgreSQL is running |
| White screen after login | Open browser console — usually a JS error; check `pm2 logs barpos` |
| Session keeps expiring | Set a stable `BARPOS_SESSION_SECRET` in `.env` (not auto-generated) |
| Checkpoint not saving | Check `pm2 logs barpos` for `[AutoSave]` lines |
