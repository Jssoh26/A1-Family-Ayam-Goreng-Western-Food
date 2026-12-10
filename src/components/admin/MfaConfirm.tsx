"use client";
import Link from "next/link";
import { useActionState } from "react";
import { confirmMfaAction } from "@/app/admin/(auth)/actions";
import { FormMessage, SubmitButton } from "@/components/ui/ActionForm";
import { button, input, label } from "@/components/ui/styles";

export function MfaConfirm({ enabled = false }: { enabled?: boolean }) {
  const [state, action] = useActionState(confirmMfaAction, null);
  const codes = state?.ok ? (state.data?.recoveryCodes as string[] | undefined) : undefined;
  if (codes) {
    return (
      <div className="space-y-4">
        <FormMessage state={state} />
        <div className="rounded-xl border-2 border-dashed border-yolk-deep bg-yolk/15 p-4">
          <p className="text-sm font-semibold text-ink">Save these recovery codes now. Each works once if you lose your phone. They won&apos;t be shown again.</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">
            {codes.map((c) => <li key={c} className="rounded bg-white px-2 py-1 text-center select-all">{c}</li>)}
          </ul>
        </div>
        <Link href="/admin/dashboard" className={button("primary", "md", "w-full")}>I&apos;ve saved them — continue</Link>
      </div>
    );
  }
  if (enabled) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">Two-factor authentication is on for this account.</p>
        <Link href="/admin/account" className={button("primary", "md", "w-full")}>Back to my account</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="mfa-code" className={label}>6-digit code</label>
        <input id="mfa-code" name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" required className={input} />
      </div>
      <FormMessage state={state} />
      <SubmitButton label="Turn on two-factor" />
    </form>
  );
}
