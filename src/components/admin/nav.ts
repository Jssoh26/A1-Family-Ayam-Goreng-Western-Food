import type { Permission } from "@/lib/auth/permissions";

/** Cookie that remembers the sidebar is pinned open (the value is only "pinned"). */
export const NAV_PIN_COOKIE = "a1_admin_nav";

export type NavIcon = "overview" | "money" | "menu" | "business" | "website" | "system";
export interface NavItem { href: string; label: string; perm: Permission }
export interface NavGroup { title: string; icon: NavIcon; items: NavItem[] }

/**
 * The admin navigation, grouped. Every page that existed before is still here; the grouping is
 * only for the menu. Items are filtered by permission in the layout (hiding a link is a convenience:
 * each page and action still checks the permission on the server).
 * There are no Inventory or Customers pages yet, so there is no such group.
 */
export const NAV: NavGroup[] = [
  { title: "Overview", icon: "overview", items: [
    { href: "/admin/dashboard", label: "Dashboard", perm: "dashboard.view" },
    { href: "/admin/analytics", label: "Customer analytics", perm: "analytics.view" },
  ] },
  { title: "Money", icon: "money", items: [
    { href: "/admin/sales", label: "Sales", perm: "sales.view" },
    { href: "/admin/expenses", label: "Expenses", perm: "expenses.view" },
    { href: "/admin/receipts", label: "Receipts & AI import", perm: "documents.view" },
  ] },
  { title: "Menu & food", icon: "menu", items: [
    { href: "/admin/menu", label: "Dishes & popularity", perm: "menu.view" },
    { href: "/admin/menu/categories", label: "Categories", perm: "menu.manage" },
    { href: "/admin/menu/photos", label: "Photo library", perm: "menu.view" },
    { href: "/admin/menu/import", label: "Import from Google", perm: "menu.manage" },
    { href: "/admin/promotions", label: "Promotions & vouchers", perm: "promotions.view" },
  ] },
  { title: "Business", icon: "business", items: [
    { href: "/admin/outlets", label: "Outlets", perm: "outlets.manage" },
    { href: "/admin/outlets/holidays", label: "Public holidays", perm: "outlets.manage" },
    { href: "/admin/enquiries", label: "Enquiries", perm: "enquiries.view" },
    { href: "/admin/reviews", label: "Reviews", perm: "reviews.manage" },
    { href: "/admin/reviews/google", label: "Google reviews", perm: "reviews.manage" },
  ] },
  { title: "Website", icon: "website", items: [
    { href: "/admin/content", label: "Content & story", perm: "content.manage" },
    { href: "/admin/content/translations", label: "Translations", perm: "content.manage" },
    { href: "/admin/instagram", label: "Instagram", perm: "content.manage" },
  ] },
  { title: "System", icon: "system", items: [
    { href: "/admin/users", label: "Users & roles", perm: "users.manage" },
    { href: "/admin/audit-logs", label: "Audit log", perm: "audit.view" },
    { href: "/admin/security", label: "Security overview", perm: "audit.view" },
    { href: "/admin/settings", label: "Settings", perm: "settings.manage" },
  ] },
];

/** The nav item for a path: the most specific match wins (so /admin/reviews/google doesn't also light up "Reviews"). */
export function activeHref(groups: NavGroup[], path: string): string | null {
  let best: string | null = null;
  for (const g of groups) for (const i of g.items) {
    if ((path === i.href || path.startsWith(i.href + "/")) && (!best || i.href.length > best.length)) best = i.href;
  }
  return best;
}
