import Link from "next/link";
import { ActionForm } from "@/components/ui/ActionForm";
import { Field } from "@/components/ui/Field";
import { PasswordFields } from "@/components/admin/PasswordFields";
import { requirePage } from "@/lib/auth/guard";
import { changePasswordAction } from "../../actions";

export const metadata = { title: "Change password" };

export default async function ChangePasswordPage({ searchParams }: { searchParams: Promise<{ required?: string }> }) {
  const s = await requirePage(undefined, { allowStage: "password_change" });
  const forced = s.stage === "password_change" || (await searchParams).required === "1";
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">{forced ? "Set your own password" : "Change password"}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        {forced ? "You signed in with a temporary password. Choose a new one to continue." : "Other devices will be signed out."}
      </p>
      <ActionForm action={changePasswordAction} submitLabel="Change password" resetOnSuccess>
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required maxLength={256} />
        <PasswordFields context={[s.user.email, s.user.fullName]} />
      </ActionForm>
      {!forced && <p className="mt-5 text-center text-sm"><Link href="/admin/account" className="font-semibold text-leaf-deep hover:underline">Back to my account</Link></p>}
    </>
  );
}
