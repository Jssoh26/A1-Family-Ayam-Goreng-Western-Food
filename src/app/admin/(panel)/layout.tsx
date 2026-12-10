import { AdminShell } from "@/components/admin/AdminShell";
import { NAV } from "@/components/admin/nav";
import { requirePage } from "@/lib/auth/guard";
import { logoutAction } from "../(auth)/actions";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requirePage();
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => s.permissions.has(i.perm)) })).filter((g) => g.items.length);
  return (
    <AdminShell nav={nav} user={{ name: s.user.fullName, email: s.user.email, role: s.user.roleId }} logout={logoutAction}>
      {children}
    </AdminShell>
  );
}
