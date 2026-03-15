# Bar POS — Production Point of Sale

A zero-dependency Node.js Bar POS application following SOLID principles and clean architecture.

## Architecture

```
Controller → Service → Repository → Database (JSON file)
```

| Layer        | Location              | Responsibility                        |
|--------------|-----------------------|---------------------------------------|
| Database     | `src/database/`       | Atomic JSON read/write (tmp+rename)   |
| Repository   | `src/repositories/`   | Raw CRUD per collection               |
| Service      | `src/services/`       | Business logic, validation, logging   |
| Controller   | `src/controllers/`    | HTTP request/response, route handlers |
| Server       | `src/server.js`       | DI composition root, routing, static  |
| Frontend     | `public/`             | HTML, CSS (theme + components), JS    |

## Quick Start

```bash
# Requires Node.js 14+
npm start
# → Opens on http://localhost:3000
```

### Requirements

- Node.js 14+ installed
- Grok installed (if your deployment workflow depends on Grok-based tooling)

Or use the launch scripts:
- **macOS / Linux:** `./start.sh`
- **Windows:** `start.bat`

## Default Login

| Role   | Username | Password |
|--------|----------|----------|
| Admin  | admin    | admin    |

Waiters are created by the admin from the "Kamarieret" panel.

## API Endpoints

### Sync (backward-compatible)
| Method | Endpoint       | Description                    |
|--------|----------------|--------------------------------|
| GET    | `/api/version` | Current data version counter   |
| GET    | `/api/data`    | Full state snapshot            |
| POST   | `/api/data`    | Replace full state             |

### Products
| Method | Endpoint            | Description              |
|--------|---------------------|--------------------------|
| GET    | `/products`         | List all products        |
| POST   | `/products`         | Create product           |
| PUT    | `/products/:id`     | Update product           |
| DELETE | `/products/:id`     | Delete product           |
| POST   | `/products/import`  | Upsert import (array)    |
| DELETE | `/products/bulk`    | Bulk delete `{ids:[…]}`  |

### Tables & Orders
| Method | Endpoint               | Description                  |
|--------|------------------------|------------------------------|
| POST   | `/tables`              | Open new table               |
| PUT    | `/tables/:id`          | Update table                 |
| POST   | `/orders`              | Add item to table            |
| PUT    | `/orders/:id`          | Update order quantity        |
| DELETE | `/orders/:id`          | Remove order                 |
| POST   | `/tables/:id/pay`      | Record payment               |
| POST   | `/tables/:id/close`    | Close and archive table      |

### Archive, Logs, Unpaid
| Method | Endpoint                  | Description              |
|--------|---------------------------|--------------------------|
| GET    | `/archive`                | All archived data        |
| GET    | `/archive/:day`           | Archive for specific day |
| GET    | `/unpaid`                 | All unpaid bills         |
| POST   | `/unpaid/:id/resolve`     | Mark unpaid as resolved |
| GET    | `/logs`                   | Activity log             |
| GET    | `/stats/daily`            | Today's revenue stats    |

### Auth & Waiters
| Method | Endpoint        | Description            |
|--------|-----------------|------------------------|
| POST   | `/auth/login`   | Authenticate user      |
| GET    | `/waiters`      | List all waiters       |
| POST   | `/waiters`      | Create waiter          |
| DELETE | `/waiters/:id`  | Delete waiter          |

### Operations
| Method | Endpoint      | Description                              |
|--------|---------------|------------------------------------------|
| POST   | `/end-of-day` | Close all tables, archive, create unpaid |
| POST   | `/full-reset` | Wipe all data (irreversible)             |

## Project Structure

```
BarPOS/
├── package.json
├── README.md
├── start.sh / start.bat
├── data/
│   └── database.json          # Auto-created, atomic writes
├── src/
│   ├── server.js              # HTTP server + DI root
│   ├── database/
│   │   └── JsonDatabase.js    # Persistence layer
│   ├── repositories/          # Data access (7 repos)
│   │   ├── ProductRepository.js
│   │   ├── TableRepository.js
│   │   ├── OrderRepository.js
│   │   ├── ArchiveRepository.js
│   │   ├── LogRepository.js
│   │   ├── UnpaidRepository.js
│   │   └── WaiterRepository.js
│   ├── services/              # Business logic (4 services)
│   │   ├── ProductService.js
│   │   ├── TableService.js
│   │   ├── AuthService.js
│   │   └── SyncService.js
│   ├── controllers/           # HTTP handlers (4 controllers)
│   │   ├── ProductController.js
│   │   ├── TableController.js
│   │   ├── AuthController.js
│   │   └── SyncController.js
│   └── utils/
│       └── Router.js          # Lightweight URL router
└── public/
    ├── index.html
    ├── css/
    │   ├── theme.css          # ⚠️ ONLY place to define colors
    │   └── styles.css         # Component styles (uses var() only)
    └── js/
        └── app.js             # Client-side application
```

## Theme Policy

> **Do NOT define color values outside `public/css/theme.css`.**

All colors are centralized as CSS custom properties in `theme.css`. Every other file — `styles.css`, `index.html`, `app.js` — must reference colors exclusively via `var(--color-xxx)`.

### Available CSS Variables

| Variable              | Default     | Usage                    |
|-----------------------|-------------|--------------------------|
| `--color-primary`     | `#ff4d2e`   | Primary accent (red)     |
| `--color-secondary`   | `#ffb020`   | Secondary accent (amber) |
| `--color-bg`          | `#0c0c10`   | Page background          |
| `--color-surface-1`   | `#13131a`   | Sidebar, cards           |
| `--color-surface-2`   | `#1a1a24`   | Table cards, inputs      |
| `--color-surface-3`   | `#22222f`   | Hover states             |
| `--color-border`      | `#2e2e42`   | Borders                  |
| `--color-text`        | `#f0f0f8`   | Primary text             |
| `--color-text-muted`  | `#8888aa`   | Secondary text           |
| `--color-text-dim`    | `#44445a`   | Disabled text            |
| `--color-success`     | `#22c55e`   | Success states           |
| `--color-warning`     | `#f59e0b`   | Warning states           |
| `--color-danger`      | `#ef4444`   | Error / danger states    |

## Data Safety

- **Atomic writes:** Database writes use tmp file + rename to prevent corruption on crash.
- **Migration:** On first start, the server auto-migrates from the legacy `data.json` format.
- **Backup:** The original `data.json` is preserved as `data.json.backup` during migration.

## License

Private — All rights reserved.
