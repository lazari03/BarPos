# Database Setup & Migration Guide

This guide covers how to create, configure, and maintain the PostgreSQL database for BarPOS.

---

## Prerequisites

- PostgreSQL 13+ installed and running  
- Node.js 18+ installed  
- A `.env` file in the project root (see [SETUP.md](SETUP.md) for environment variables)

---

## 1. Create the Database

Connect to PostgreSQL as a superuser or privileged role, then run:

```sql
-- Create a dedicated role (replace password)
CREATE ROLE barpos_user WITH LOGIN PASSWORD 'change_me_secure';

-- Create the database
CREATE DATABASE barpos OWNER barpos_user;

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE barpos TO barpos_user;
```

---

## 2. Configure the `.env` File

Create or update `.env` in the project root:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=barpos
DB_USER=barpos_user
DB_PASS=change_me_secure
DB_DIALECT=postgres

# Optional: set an initial admin password (min 8 chars)
# If omitted a random password is generated and written to data/admin-bootstrap-password.txt
BARPOS_INITIAL_ADMIN_PASSWORD=your_secure_admin_pass
```

---

## 3. Sync / Create All Tables

The server automatically runs `sequelize.sync({ alter: true })` on startup, which creates or migrates all tables.  
You can also run it standalone:

```bash
node src/database/sync.js
```

Expected output:
```
Database connection established.
All models synchronized successfully.
```

This creates the following tables if they do not exist:

| Table              | Description                              |
|--------------------|------------------------------------------|
| `products`         | Menu items                               |
| `tables`           | Physical tables / seats                  |
| `orders`           | Line items per open table                |
| `archive_entries`  | Closed-table history                     |
| `logs`             | Audit trail for all actions              |
| `unpaid_entries`   | Unpaid / debt records                    |
| `eod_reports`      | End-of-day summary reports               |
| `settings`         | Single-row application settings          |
| `users`            | Admin + waiter accounts                  |
| `system_checkpoints` | Periodic full-state snapshots          |
| `inventory`        | Product stock levels                     |

---

## 4. Bootstrap Admin Password

On first startup, if no `settings` row exists, BarPOS will:

1. Generate a secure random admin password (or use `BARPOS_INITIAL_ADMIN_PASSWORD` from `.env`)  
2. Write it to `data/admin-bootstrap-password.txt`  
3. Log a warning to the console: `[SECURITY] Settings row bootstrapped. Rotate admin password immediately.`

**Read and rotate the password immediately:**

```bash
cat data/admin-bootstrap-password.txt
```

Then log in and change the admin password from the Settings page.

---

## 5. Import Existing Data (Optional)

If you have an existing BarPOS JSON backup (`.json` export), you can import it:

```bash
# Dry-run first to preview what will be imported
node scripts/import-backup.js path/to/backup.json --dry-run

# Import for real
node scripts/import-backup.js path/to/backup.json

# Force-overwrite tables/orders/products as well
node scripts/import-backup.js path/to/backup.json --force
```

See [IMPORT_GUIDE.md](IMPORT_GUIDE.md) for full instructions.

---

## 6. Start the Server

```bash
npm start
```

The server listens on port 3000 by default (`PORT` env var overrides this).

---

## 7. Reset the Database (Destructive)

To completely wipe and recreate the schema:

```sql
-- Drop and recreate (run as superuser)
DROP DATABASE barpos;
CREATE DATABASE barpos OWNER barpos_user;
```

Then re-run `node src/database/sync.js` to recreate all tables.

---

## 8. Backup & Restore via the App

BarPOS has a built-in backup system accessible via the admin UI (Cilësimet → Backup):

- **Export full backup** — Downloads a JSON file with all data including hashed passwords  
- **Import full backup** — Restores from a previously exported JSON via `/setup-import`  
- **Auto-checkpoint** — The server saves a checkpoint to the `system_checkpoints` table every 5 minutes

You can also download the latest checkpoint via:

```bash
curl -b "session=..." http://localhost:3000/api/checkpoint/export -o checkpoint.json
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `ECONNREFUSED` on startup | PostgreSQL not running — `pg_ctl start` or `brew services start postgresql` |
| `relation "X" does not exist` | Run `node src/database/sync.js` to create missing tables |
| `password authentication failed` | Check `DB_USER`/`DB_PASS` in `.env` |
| Admin password unknown | Check `data/admin-bootstrap-password.txt`; if missing, set `BARPOS_INITIAL_ADMIN_PASSWORD` in `.env` and restart |
| `Inventory table not synced` | Fixed in current version — `sync.js` now imports the Inventory model |
