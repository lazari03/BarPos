# Bar POS

Local-first bar and restaurant POS built with Node.js and JSON storage.
It runs on the shop PC, works on the local network, and can also be
reached remotely through `ngrok` when needed.

This copy is prepared to run without `npm install` on the customer PC.

## What It Does

- Table management with open, rename, transfer, close, and archive flow
- Waiter and admin accounts with role-based actions
- Item ordering, notes, quantity changes, and live bill updates
- Split bill by item in a dedicated modal
- Partial payment and `Pa Paguar` debt handling
- Inventory page with low-stock list and quick restock
- Product-level option to disable inventory while keeping sales active
- Daily reports, archive reports, and analytics
- Backups, restore, and `Rikthe Diten Aktuale`
- Activity log for admin actions
- Full setup export and support diagnostics export
- Mobile-friendly layout for waiter use on phone

## Requirements

- Windows 10 or newer recommended
- Node.js `18+`
- `ngrok` only if you want remote access outside the local network

## Quick Start (Recommended)

Use the same command on Windows, macOS, and Linux:

```bash
npm run app
```

This starts the server and opens:

`http://localhost:3000`

To stop:

```bash
npm run app:stop
```

You can still use `start.bat` and `stop.bat` on Windows if you prefer supervisor mode with auto-restart + ngrok integration.

## Installation On Windows

### 1. Install Node.js

Install the LTS version of Node.js from:

`https://nodejs.org`

After install, open `Command Prompt` and verify:

```bat
node --version
```

You should see version `18` or newer.

### 2. Install ngrok (optional, for remote access)

If you want to open the POS from a phone outside the local network,
install `ngrok`.

Download from:

`https://ngrok.com/download`

Then do one of these:

- Put `ngrok.exe` in your system `PATH`
- Or copy `ngrok.exe` into the Bar POS main folder

Recommended first-time setup:

```bat
ngrok config add-authtoken YOUR_TOKEN_HERE
```

If `ngrok` is not installed, the POS still works locally on the shop PC.

### 3. Copy The Project Folder

Copy the full `BarPOS` folder to the target PC.

Important:

- Keep the full folder structure
- Do not remove `src/`, `public/`, `data/`, or `scripts/`
- Do not rename files like `start.bat` or `stop.bat`

### 4. No npm install needed

This project is prepared to run directly.

You do **not** need:

```bat
npm install
```

### 5. Start The App

Double-click:

`start.bat`

Or run:

```bat
start.bat
```

The app opens at:

`http://localhost:3000`

If `ngrok` is available, the public URL is written to:

`runtime/ngrok-url.txt`

### 6. Stop The App

To stop everything cleanly, use:

`stop.bat`

This stops:

- the Bar POS server
- the background supervisor
- `ngrok`

## Windows Launch Behavior

On Windows, `start.bat` launches a hidden supervisor process.

This means:

- closing the visible CMD window does not stop the app
- if `node` stops, it is started again
- if `ngrok` stops, it is started again
- the local app keeps running in the background

Runtime files:

- `runtime/barpos-server.pid`
- `runtime/ngrok.pid`
- `runtime/supervisor.pid`
- `runtime/ngrok-url.txt`

Logs:

- `runtime/logs/supervisor.log`
- `runtime/logs/server.out.log`
- `runtime/logs/server.err.log`
- `runtime/logs/ngrok.out.log`
- `runtime/logs/ngrok.err.log`

## First Login

Default admin account:

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin` |

After first login:

1. Change the admin password
2. Add waiter accounts from `Kamarieret`
3. Add your products
4. Check inventory settings
5. Create a backup after initial setup

## Daily Use

### Open And Manage Tables

From `Paneli`:

- open a new table
- tap a table to enter the bill
- use the pencil icon to rename the table
- the waiter who opened the table can manage it
- admin can also manage and close it

### Add Products

Inside the table screen:

- tap products to add them
- change quantities
- add notes
- remove items if needed

### Split Bill

Use `Nda Faturen` to open the split modal.

You can:

- choose exact item quantities
- see how much belongs to the split part
- move that amount into partial payment flow

### Payments

Supported flow:

- full payment
- partial payment
- unpaid closing with description
- later unpaid resolution by admin

### Inventory

Inventory has its own page.

You can:

- activate or deactivate inventory globally
- keep products active for sale even when inventory is off
- disable inventory for a single product
- see low-stock items
- restock quickly from the side panel

Important:

- if inventory is disabled for a product, it still sells normally
- that product does not count as low stock
- that product does not appear in quick restock warnings

### Reports And Analytics

Inside `Cilesimet`, admin can access:

- end-of-day reports
- archive reports
- analytics by staff
- hourly sales analytics
- daily trend analytics
- activity log

### Backups And Restore

Inside `Cilesimet`, admin can:

- create backups
- restore a previous backup
- delete one or many restore points
- return to the current day with `Rikthe Diten Aktuale`

Important:

- the `Rikthe Diten Aktuale` button appears only after restoring
  a past state
- before restore, the app creates a safety backup of the current state

### Exports

Admin can export:

- reports
- full setup
- support diagnostics

Excel export uses a bundled local XLSX file, so it does not depend
on a CDN.

## Admin-Only Tools

Admin has access to:

- waiter management
- password reset for staff
- reports and analytics
- inventory management
- backup and restore
- full setup export
- support diagnostics export
- full reset

## Full Setup Export

`Eksporto Setup-in e Plote` creates a JSON package containing the
current business setup and report data.

Use it when:

- moving to another PC
- creating a safe migration copy
- preparing a clean deployment transfer

## Support Diagnostics Export

`Eksporto Diagnostiken` creates a support package with:

- app version
- sync version
- data summary
- backup list
- log tails
- runtime state

Use it when a customer reports a problem and you need support data
without manually browsing the files.

## Data And Safety

Main data locations:

- `data/database.json`
- `data/backups/`
- `data/eod-reports/`
- `runtime/logs/`

Safety features:

- atomic JSON writes
- temp-file recovery
- backup restore with safety snapshot
- current-day return after restore
- generated session secret
- generated waiter encryption secret
- password hashes upgraded to salted `scrypt`

## Local And Remote Access

### Local

Open on the same PC:

`http://localhost:3000`

### Same Wi-Fi / Local Network

Open from another device on the same network with the PC IP:

`http://YOUR-PC-IP:3000`

### Remote Through ngrok

If `ngrok` is installed and running, read the public URL from:

`runtime/ngrok-url.txt`

Open that URL from the remote phone or another PC.

## Troubleshooting

### App does not open

Check:

- Node.js is installed
- `node --version` works
- `src/server.js` exists
- port `3000` is free

### Local works but ngrok does not

Check:

- `ngrok.exe` is in PATH or in the project root
- `ngrok config add-authtoken ...` was done once
- `runtime/ngrok-url.txt` exists
- `runtime/logs/ngrok.err.log` for errors

### App looks frozen

Use the in-app retry button first.

If needed, check:

- `runtime/logs/server.err.log`
- `runtime/logs/ngrok.err.log`
- `runtime/logs/supervisor.log`

### Restore or sync issue

Use support export from `Cilesimet` and inspect:

- current backup list
- runtime logs
- recent activity log

## Other Ways To Start

### macOS / Linux

```bash
./start.sh
```

### Manual start

```bash
node src/server.js
```

## Technical Notes

- Backend: Node.js HTTP server
- Frontend: HTML, CSS, vanilla JavaScript
- Storage: JSON files on disk
- Sync: versioned snapshot sync with merge support
- Security: signed session cookies and local password hashing

## License

Private. All rights reserved.
