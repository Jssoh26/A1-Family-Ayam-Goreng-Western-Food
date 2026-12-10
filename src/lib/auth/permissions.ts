// Permission identifiers. The authoritative role→permission mapping lives
// in the database (app.role_permissions); this list only gives type safety.
export const PERMISSIONS = [
  "dashboard.view", "finance.view", "sales.view", "sales.create", "sales.adjust",
  "expenses.view", "expenses.create", "expenses.manage", "documents.upload", "documents.view",
  "documents.approve", "menu.view", "menu.manage", "menu.costs", "outlets.manage",
  "promotions.view", "promotions.manage", "promotions.redeem", "content.manage", "reviews.manage",
  "enquiries.view", "enquiries.manage", "analytics.view", "users.manage", "audit.view",
  "settings.manage", "data.export",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = ["admin", "staff", "user"] as const;
export type RoleId = (typeof ROLES)[number];
