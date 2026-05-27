# BarPOS — Backup Import Guide

## Requirements

- Node.js installed
- PostgreSQL running and accessible
- `.env` file in project root with correct credentials

### `.env` format
```
DB_NAME=barpos
DB_USER=postgres
DB_PASSWORD=yourpassword
DB_HOST=localhost
DB_DIALECT=postgres
```

---

## Steps

### 1. Install dependencies
```bash
npm install
```

### 2. Create database tables
```bash
node src/database/sync.js
```

### 3. Preview the backup (no changes written)
```bash
node scripts/import-backup.js path/to/BarPOS_Backup_2026-05-16.json --dry-run
```

### 4. Run the import
```bash
node scripts/import-backup.js path/to/BarPOS_Backup_2026-05-16.json
```
Imports: archive entries, EOD reports, products, logs, settings.  
**Does NOT overwrite live tables or open orders.**

### 5. Also replace tables and orders (optional)
```bash
node scripts/import-backup.js path/to/BarPOS_Backup_2026-05-16.json --force
```

### 6. Start the server
```bash
npm start
```

---

## Windows

Replace forward slashes with backslashes:
```bat
node scripts\import-backup.js C:\Users\you\Downloads\BarPOS_Backup_2026-05-16.json --dry-run
node scripts\import-backup.js C:\Users\you\Downloads\BarPOS_Backup_2026-05-16.json
npm start
```
