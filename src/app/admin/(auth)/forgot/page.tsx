import Link from "next/link";
import { ActionForm } from "@/components/ui/ActionForm";
import { Field } from "@/components/ui/Field";
import { emailConfigured } from "@/lib/email";
import { forgotAction } from "../actions";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Reset your password</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        {emailConfigured()
          ? "Enter your staff email. If the account exists, we'll email a link that expires in 30 minutes."
          : "Email sending isn't set up yet, so please ask an administrator to generate a reset link for you from the Users page."}
      </p>
      {emailConfigured() && (
        <ActionForm action={forgotAction} submitLabel="Send reset link" resetOnSuccess>
          <Field label="Email" name="email" type="email" autoComplete="username" required maxLength={254} />
        </ActionForm>
      )}
      <p className="mt-5 text-center text-sm"><Link href="/admin/login" className="font-semibold text-leaf-deep hover:underline">Back to sign in</Link></p>
    </>
  );
}
