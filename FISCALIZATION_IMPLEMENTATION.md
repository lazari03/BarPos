# Fiscalization Integration (SelfCare) - Where It Was Implemented

## Do you need NIPT?

Short answer:

- You can implement the integration **now** without NIPT (development/scaffold phase).
- You **cannot** send valid live fiscalized invoices without taxpayer setup (NIPT + required fiscalization setup/certificate context).

In this implementation, if required config is missing, invoices are kept in a local queue with `blocked` status instead of being sent.

## What was added

1. New adapter service:

- `public/js/services/fiscalization-adapter.service.js`

2. Script registration in HTML:

- `public/index.html`
  - Added: `<script src="js/services/fiscalization-adapter.service.js"></script>`

3. Adapter bootstrap instance:

- `public/js/app/modules/core/stats.js`
  - Added global instance: `_fiscalizationAdapter`

## How it works

The adapter supports 3 modes:

- `manual`: queue only, does not send (default)
- `mock`: simulates successful fiscalization (`MOCK-...`)
- `api`: sends `POST` to configured endpoint

Config + queue are persisted in app settings:

- `settings.fiscalization`
- `settings.fiscalizationQueue`

## Required config fields for real send

- `nipt`
- `businessUnitCode`
- `operatorCode`
- `deviceCode`
- `endpoint` (only when mode = `api`)

If these are missing, queue entries are marked `blocked`.

## Quick usage (browser console)

```js
// View config
_fiscalizationAdapter.getConfig();

// Configure in mock mode (no NIPT needed for simulation)
_fiscalizationAdapter.setConfig({
  mode: 'mock',
  environment: 'test'
});

// Fiscalize one invoice payload (simulation in mock mode)
_fiscalizationAdapter.fiscalizeInvoice({
  invoiceNumber: '2026-1',
  tableName: 'T1',
  paymentMethod: 'cash',
  total: 1200,
  paid: 1200,
  waiter: 'admin',
  items: [{ name: 'Espresso', qty: 2, price: 600 }]
});

// Check queue and summary
_fiscalizationAdapter.getQueue();
_fiscalizationAdapter.getStatusSummary();
```

## Next step to go live

Switch to `api` mode and point to your backend fiscalization endpoint after you have:

1. NIPT and fiscalization profile setup.
2. Operator, business unit, and device codes.
3. Certificate/signing flow on backend.
