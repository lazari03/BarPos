# UI Audit + Storage Decision

## UI audit (current risks)

1. Payment area had too many similar actions with weak visual hierarchy.
2. Product workflow required extra clicks (search reset, edit access).
3. Startup flow was split by OS (`.bat`/`.sh`) and not obvious for staff.

## What was implemented

1. Cleaner payment action labels and stronger hierarchy:
- `public/index.html` (table payment buttons copy)
- `public/css/styles.css` (`#paybtns`, `.py-full`, `.py-pos`, `.py-cls`)

2. Compact/slick shell adjustments:
- `public/css/styles.css` (`#sb` narrower, sticky `#topbar`, wider billing panel)

3. Existing UX improvements kept (already in code):
- Product search clear button
- Clickable product rows to edit
- LEK input normalization hints
- Payment double-submit guard

4. One-command startup (cross-platform):
- `scripts/start-pos.js`
- `scripts/stop-pos.js`
- `package.json` scripts:
  - `npm run app`
  - `npm run app:stop`

## JSON vs SQL (decision)

Keep JSON for now if:
- Single location
- Low/moderate concurrent users
- Simplicity is more important than advanced querying

Move to SQL if you need:
- Higher write concurrency reliability
- Rich reporting/queries
- Better long-term scalability and operational controls
- Safer fiscalization queue + retries + reconciliation at scale

## Recommended path

1. Keep JSON short-term while stabilizing UX and fiscalization integration.
2. Plan SQL migration as a phased backend change behind repository interfaces (no big-bang rewrite).
3. Start with SQLite/PostgreSQL for `tables`, `orders`, `archive`, `logs`, `fiscalization queue`.
