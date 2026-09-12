(function () {
  var Roles = Object.freeze({
    ADMIN: 'admin', MANAGER: 'manager', BARTENDER: 'bartender',
    WAITER: 'waiter', CASHIER: 'cashier', KITCHEN: 'kitchen'
  });
  var RoleLabels = Object.freeze({
    admin: 'Admin', manager: 'Menaxher', bartender: 'Barmen',
    waiter: 'Kamarier', cashier: 'Arkëtar', kitchen: 'Kuzhinier'
  });
  var STAFF_ROLES = Object.freeze(['manager', 'bartender', 'waiter', 'cashier', 'kitchen']);
  var DEFAULT_OWNER = Roles.ADMIN;

  // Shorthand
  var A = 'admin', M = 'manager', B = 'bartender', W = 'waiter', C = 'cashier', K = 'kitchen';

  var Permissions = Object.freeze({
    VIEW_ALL_TABLES:       { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    VIEW_OWN_TABLES:       { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
    CREATE_TABLE:          { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },
    CLOSE_TABLE:           { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },
    ADD_ITEM:              { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: false, [K]: false },
    CANCEL_ITEM:           { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    DECREASE_QTY:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    PAY_FULL:              { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
    PAY_PARTIAL:           { [A]: true, [M]: true, [B]: true,  [W]: true,  [C]: true,  [K]: false },
    RESET_PAYMENT:         { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    VIEW_REVENUE:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    VIEW_TABLE_TOTALS:     { [A]: true, [M]: true, [B]: true,  [W]: false, [C]: true,  [K]: false },
    VIEW_DEBT_INFO:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    MANAGE_PRODUCTS:       { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    MANAGE_WAITERS:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    VIEW_ARCHIVE:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    VIEW_LOG:              { [A]: true, [M]: true, [B]: false, [W]: false, [C]: false, [K]: false },
    EXPORT_EXCEL:          { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    RESOLVE_UNPAID:        { [A]: true, [M]: true, [B]: false, [W]: false, [C]: true,  [K]: false },
    END_OF_DAY:            { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
    FULL_RESET:            { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
    RECEIVE_NOTIFICATIONS: { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },
    TRANSFER_TABLE:        { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
    VIEW_SETTINGS:         { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },
    CHANGE_PASSWORD:       { [A]: true, [M]: false, [B]: false, [W]: false, [C]: false, [K]: false },
    EXPORT_PRODUCTS:       { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: false, [K]: false },
    VIEW_ANALYTICS:        { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: true,  [K]: false },
    VIEW_DAILY_REPORT:     { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: true,  [K]: false },
    MANAGE_SHIFT:          { [A]: true, [M]: true,  [B]: false, [W]: true,  [C]: false, [K]: false }
  });

  window.AppConfig = Object.freeze({
    Roles: Roles,
    RoleLabels: RoleLabels,
    STAFF_ROLES: STAFF_ROLES,
    DEFAULT_OWNER: DEFAULT_OWNER,
    Permissions: Permissions
  });
})();
