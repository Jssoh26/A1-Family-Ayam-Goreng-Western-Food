import { ActionForm } from "@/components/ui/ActionForm";
import { PasswordFields } from "@/components/admin/PasswordFields";
import { findAuthToken } from "@/lib/auth/tokens";
import { acceptInviteAction } from "../../actions";

export const metadata = { title: "Accept invitation" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await findAuthToken(token, "invite");
  if (!t || t.status === "disabled") {
    return (
      <>
        <h1 className="font-display text-2xl font-bold text-charcoal">Invitation not valid</h1>
        <p className="mt-2 text-sm text-muted">This invitation is invalid, already used or expired. Ask an administrator to send a new one.</p>
      </>
    );
  }
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Welcome, {t.fullName}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Set a password for {t.email} to activate your staff account.</p>
      <ActionForm action={acceptInviteAction.bind(null, token)} submitLabel="Activate account">
        <PasswordFields context={[t.email, t.fullName]} />
      </ActionForm>
    </>
  );
}
