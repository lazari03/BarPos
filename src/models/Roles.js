/* ===================================================================
   Roles — Centralized role definitions and permission map
   ===================================================================
   RULE: Never hardcode role strings ('admin', 'waiter') anywhere.
   Always import and reference these constants.

   Bar-oriented roles for bars, pubs, restaurants & bistros.
   =================================================================== */

/** Role enum — the ONLY place role identifiers are defined */
const Roles = Object.freeze({
  ADMIN:     'admin',
  MANAGER:   'manager',
  BARTENDER: 'bartender',
  WAITER:    'waiter',
  CASHIER:   'cashier',
  KITCHEN:   'kitchen'
});

/** Human-readable labels (Albanian) */
const RoleLabels = Object.freeze({
  [Roles.ADMIN]:     'Admin',
  [Roles.MANAGER]:   'Menaxher',
  [Roles.BARTENDER]: 'Barmen',
  [Roles.WAITER]:    'Kamarier',
  [Roles.CASHIER]:   'Arkëtar',
  [Roles.KITCHEN]:   'Kuzhinier'
});

/** Roles available when creating staff (excludes admin) */
const STAFF_ROLES = Object.freeze([
  Roles.MANAGER,
  Roles.BARTENDER,
  Roles.WAITER,
  Roles.CASHIER,
  Roles.KITCHEN
]);

/** Default owner when none specified */
const DEFAULT_OWNER = Roles.ADMIN;

// Shorthand for the permission matrix
const A = Roles.ADMIN, M = Roles.MANAGER, B = Roles.BARTENDER,
      W = Roles.WAITER, C = Roles.CASHIER, K = Roles.KITCHEN;

/**
 * Permission map — defines what each role can do.
 * true = allowed, missing/false = denied.
 *
 * Legend:  A=Admin  M=Manager  B=Bartender  W=Waiter  C=Cashier  K=Kitchen
 */
const Permissions = Object.freeze({
  // ── Table operations ──────────────────────────────────────────
  VIEW_ALL_TABLES:       { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
  VIEW_OWN_TABLES:       { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
  CREATE_TABLE:          { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },
  CLOSE_TABLE:           { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },

  // ── Order operations ──────────────────────────────────────────
  ADD_ITEM:              { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },
  CANCEL_ITEM:           { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
  DECREASE_QTY:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },

  // ── Payment ───────────────────────────────────────────────────
  PAY_FULL:              { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
  PAY_PARTIAL:           { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
  RESET_PAYMENT:         { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },

  // ── Financial visibility ──────────────────────────────────────
  VIEW_REVENUE:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
  VIEW_TABLE_TOTALS:     { [A]: true, [M]: true, [B]: true,  [W]: false, [C]: true,  [K]: false },
  VIEW_DEBT_INFO:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },

  // ── Pages & features ──────────────────────────────────────────
  MANAGE_PRODUCTS:       { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
  MANAGE_WAITERS:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
  VIEW_ARCHIVE:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
  VIEW_LOG:              { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
  EXPORT_EXCEL:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
  RESOLVE_UNPAID:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },

  // ── System operations ─────────────────────────────────────────
  END_OF_DAY:            { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
  FULL_RESET:            { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
  RECEIVE_NOTIFICATIONS: { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },

  // ── Table management ──────────────────────────────────────────
  TRANSFER_TABLE:        { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },

  // ── Premium features ──────────────────────────────────────────
  VIEW_SETTINGS:         { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },
  CHANGE_PASSWORD:       { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
  EXPORT_PRODUCTS:       { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },
  VIEW_ANALYTICS:        { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: true,  [K]: false },
  VIEW_DAILY_REPORT:     { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: true,  [K]: false },

  // ── Shift management — open/close a work shift ────────────────
  MANAGE_SHIFT:          { [A]: true, [M]: true,  [B]: false, [W]: true,  [C]: false, [K]: false },
});

/**
 * Check if a role has a specific permission
 * @param {string} role - One of Roles.*
 * @param {string} permission - Key from Permissions
 * @returns {boolean}
 */
function hasPermission(role, permission) {
  const perm = Permissions[permission];
  if (!perm) return false;
  return perm[role] === true;
}

module.exports = { Roles, RoleLabels, STAFF_ROLES, DEFAULT_OWNER, Permissions, hasPermission };
