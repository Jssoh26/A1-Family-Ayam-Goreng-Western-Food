import type { Permission } from "@/lib/auth/permissions";

export interface NavItem { href: string; label: string; perm: Permission }
export interface NavGroup { title: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { title: "Overview", items: [
    { href: "/admin/dashboard", label: "Dashboard", perm: "dashboard.view" },
    { href: "/admin/analytics", label: "Customer analytics", perm: "analytics.view" },
  ] },
  { title: "Money", items: [
    { href: "/admin/sales", label: "Sales", perm: "sales.view" },
    { href: "/admin/expenses", label: "Expenses", perm: "expenses.view" },
    { href: "/admin/receipts", label: "Receipts & AI import", perm: "documents.view" },
  ] },
  { title: "Business", items: [
    { href: "/admin/menu", label: "Menu", perm: "menu.view" },
    { href: "/admin/outlets", label: "Outlets", perm: "outlets.manage" },
    { href: "/admin/promotions", label: "Promotions", perm: "promotions.view" },
    { href: "/admin/enquiries", label: "Enquiries", perm: "enquiries.view" },
  ] },
  { title: "Website", items: [
    { href: "/admin/content", label: "Content & story", perm: "content.manage" },
    { href: "/admin/reviews", label: "Reviews", perm: "reviews.manage" },
    { href: "/admin/reviews/google", label: "Google reviews", perm: "reviews.manage" },
    { href: "/admin/instagram", label: "Instagram", perm: "content.manage" },
  ] },
  { title: "Administration", items: [
    { href: "/admin/users", label: "Users & roles", perm: "users.manage" },
    { href: "/admin/audit-logs", label: "Audit log", perm: "audit.view" },
    { href: "/admin/security", label: "Security overview", perm: "audit.view" },
    { href: "/admin/settings", label: "Settings", perm: "settings.manage" },
  ] },
];
