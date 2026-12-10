import Link from "next/link";
import { ActionForm } from "@/components/ui/ActionForm";
import { PasswordFields } from "@/components/admin/PasswordFields";
import { findAuthToken } from "@/lib/auth/tokens";
import { resetPasswordAction } from "../../actions";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await findAuthToken(token, "password_reset");
  if (!t) {
    return (
      <>
        <h1 className="font-display text-2xl font-bold text-charcoal">Link expired</h1>
        <p className="mt-2 text-sm text-muted">This reset link is invalid, already used or expired.</p>
        <Link href="/admin/forgot" className="mt-4 inline-block font-semibold text-leaf-deep hover:underline">Request a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Choose a new password</h1>
      <p className="mt-1 mb-6 text-sm text-muted">For {t.email}. All existing sessions will be signed out.</p>
      <ActionForm action={resetPasswordAction.bind(null, token)} submitLabel="Set password">
        <PasswordFields context={[t.email, t.fullName]} />
      </ActionForm>
    </>
  );
}
