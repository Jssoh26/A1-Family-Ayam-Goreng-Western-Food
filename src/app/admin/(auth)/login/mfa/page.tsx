import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ui/ActionForm";
import { Field } from "@/components/ui/Field";
import { getSession } from "@/lib/auth/session";
import { logoutAction, mfaAction } from "../../actions";

export const metadata = { title: "Two-factor check" };

export default async function MfaPage() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.stage !== "mfa_challenge") redirect("/admin/dashboard");
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Two-factor check</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Enter the 6-digit code from your authenticator app, or one of your recovery codes.</p>
      <ActionForm action={mfaAction} submitLabel="Verify">
        <Field label="Code" name="code" inputMode="text" autoComplete="one-time-code" required maxLength={20} autoFocus />
      </ActionForm>
      <form action={logoutAction} className="mt-4 text-center">
        <button className="text-sm text-muted underline-offset-4 hover:underline">Cancel and sign out</button>
      </form>
    </>
  );
}
