import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePage } from "@/lib/auth/guard";
import { otpauthUrl } from "@/lib/auth/totp";
import { MfaConfirm } from "@/components/admin/MfaConfirm";
import { logoutAction, startMfaEnrollment } from "../../actions";

export const metadata = { title: "Set up two-factor authentication" };

// Confirming the code rotates the session cookie, which makes Next re-render
// this page. The page must therefore keep rendering <MfaConfirm> in the same
// position once MFA is on (and accept the next stage, password_change), so
// the client component keeps the one-time recovery codes on screen.
export default async function MfaSetupPage() {
  const s = await requirePage(undefined, { allowStage: ["mfa_enroll", "password_change"] });
  const enabled = s.user.mfaEnabled;
  if (!enabled && s.stage === "password_change") redirect("/admin/account/password?required=1");
  const r = enabled ? null : await startMfaEnrollment();
  if (r && "error" in r) return <p role="alert" className="text-sm text-danger">{r.error}</p>;
  return (
    <>
      <h1 className="font-display text-2xl font-bold text-charcoal">Set up two-factor authentication</h1>
      <p className="mt-1 text-sm text-muted">
        {s.stage === "mfa_enroll" ? "Administrator accounts must use two-factor authentication. " : ""}
        Use an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.
      </p>
      {r ? (
        <ol className="mt-5 list-decimal space-y-3 pl-5 text-sm">
          <li>
            On your phone, <a className="font-semibold text-leaf-deep underline" href={otpauthUrl(r.secret, s.user.email)}>tap here to add the account</a>,
            or add it manually with this setup key (time-based):
            <code className="mt-2 block rounded-lg bg-cream-deep/60 px-3 py-2 font-mono text-base tracking-wider break-all select-all">{r.secret.match(/.{1,4}/g)!.join(" ")}</code>
          </li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
      ) : null}
      <div className="mt-5"><MfaConfirm enabled={enabled} /></div>
      {s.stage === "mfa_enroll" ? (
        <form action={logoutAction} className="mt-4 text-center"><button className="text-sm text-muted hover:underline">Sign out</button></form>
      ) : enabled ? null : (
        <p className="mt-4 text-center text-sm"><Link href="/admin/account" className="text-muted hover:underline">Cancel</Link></p>
      )}
    </>
  );
}
