import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ui/ActionForm";
import { Field } from "@/components/ui/Field";
import { getSession } from "@/lib/auth/session";
import { loginAction } from "../actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await getSession();
  if (s?.stage === "full") redirect("/admin/dashboard");
  const sp = await searchParams;
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Staff sign in</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Accounts are created by an administrator. There is no public sign-up.</p>
      {sp.reset && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">Password set. Please sign in.</p>}
      {sp.signed_out && <p role="status" className="mb-4 rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">You&apos;ve been signed out of all devices.</p>}
      <ActionForm action={loginAction} submitLabel="Sign in">
        <Field label="Email" name="email" type="email" autoComplete="username" required maxLength={254} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </ActionForm>
      <p className="mt-5 text-center text-sm">
        <Link href="/admin/forgot" className="font-semibold text-leaf-deep underline-offset-4 hover:underline">Forgot password?</Link>
      </p>
    </>
  );
}
