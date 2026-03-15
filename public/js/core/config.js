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
    VIEW_DAILY_REPORT:     { [A]: true, [M]: true,  [B]: false, [W]: false, [C]: true,  [K]: false }
  });

  var DP = [
    { id: 1,  name: 'Birrë Fuçie 0.5L',       cat: 'Birrë',           price: 3.50 },
    { id: 2,  name: 'Birrë Fuçie 0.3L',       cat: 'Birrë',           price: 2.50 },
    { id: 3,  name: 'Birrë Shishe',            cat: 'Birrë',           price: 3.00 },
    { id: 4,  name: 'Craft IPA',               cat: 'Birrë',           price: 4.50 },
    { id: 5,  name: 'Corona',                  cat: 'Birrë',           price: 4.00 },
    { id: 6,  name: 'Verë e Kuqe',              cat: 'Verë',            price: 5.00 },
    { id: 7,  name: 'Verë e Bardhë',            cat: 'Verë',            price: 5.00 },
    { id: 8,  name: 'Verë Rozë',                cat: 'Verë',            price: 5.00 },
    { id: 9,  name: 'Prosecco',                cat: 'Verë',            price: 6.00 },
    { id: 10, name: 'Shampanjë',               cat: 'Verë',            price: 12.00 },
    { id: 11, name: 'Whisky',                  cat: 'Pije Spiriti',    price: 6.00 },
    { id: 12, name: 'Vodka',                   cat: 'Pije Spiriti',    price: 5.00 },
    { id: 13, name: 'Gin',                     cat: 'Pije Spiriti',    price: 5.50 },
    { id: 14, name: 'Rum',                     cat: 'Pije Spiriti',    price: 5.00 },
    { id: 15, name: 'Tequila',                 cat: 'Pije Spiriti',    price: 5.50 },
    { id: 16, name: 'Mojito',                  cat: 'Koktej',          price: 9.00 },
    { id: 17, name: 'Margarita',               cat: 'Koktej',          price: 9.50 },
    { id: 18, name: 'Aperol Spritz',           cat: 'Koktej',          price: 8.50 },
    { id: 19, name: 'Long Island Iced Tea',    cat: 'Koktej',          price: 12.00 },
    { id: 20, name: 'Cosmopolitan',            cat: 'Koktej',          price: 9.00 },
    { id: 21, name: 'Coca-Cola',               cat: 'Pije Freskuese',  price: 2.50 },
    { id: 22, name: 'Ujë me Gaz',               cat: 'Pije Freskuese',  price: 2.00 },
    { id: 23, name: 'Ujë pa Gaz',               cat: 'Pije Freskuese',  price: 1.50 },
    { id: 24, name: 'Lëng Portokalli',           cat: 'Pije Freskuese',  price: 3.00 },
    { id: 25, name: 'Energjike',               cat: 'Pije Freskuese',  price: 4.00 },
    { id: 26, name: 'Fruta të Thata',            cat: 'Snack',           price: 3.50 },
    { id: 27, name: 'Chips',                   cat: 'Snack',           price: 2.50 },
    { id: 28, name: 'Ullinj',                  cat: 'Snack',           price: 4.00 },
    { id: 29, name: 'Pjatë Djathi',             cat: 'Snack',           price: 12.00 }
  ];

  window.AppConfig = Object.freeze({
    Roles: Roles,
    RoleLabels: RoleLabels,
    STAFF_ROLES: STAFF_ROLES,
    DEFAULT_OWNER: DEFAULT_OWNER,
    Permissions: Permissions,
    DP: DP
  });
})();
