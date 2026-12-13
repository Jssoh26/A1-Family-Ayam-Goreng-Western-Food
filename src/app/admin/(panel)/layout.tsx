import { cookies } from "next/headers";
import { AdminShell } from "@/components/admin/AdminShell";
import { NAV, NAV_PIN_COOKIE } from "@/components/admin/nav";
import { requirePage } from "@/lib/auth/guard";
import { logoutAction } from "../(auth)/actions";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requirePage();
  const pinned = (await cookies()).get(NAV_PIN_COOKIE)?.value === "pinned";
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => s.permissions.has(i.perm)) })).filter((g) => g.items.length);
  return (
    <AdminShell nav={nav} user={{ name: s.user.fullName, email: s.user.email, role: s.user.roleId }} logout={logoutAction} initialPinned={pinned}>
      {children}
    </AdminShell>
  );
}
