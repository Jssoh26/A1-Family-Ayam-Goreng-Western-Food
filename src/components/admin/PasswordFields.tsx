"use client";
import { useState } from "react";
import { checkPasswordStrength } from "@/lib/auth/password-policy";
import { cx, input, label } from "@/components/ui/styles";

const COLORS = ["bg-danger", "bg-danger", "bg-beak", "bg-yolk-deep", "bg-leaf"];

/** New-password + confirm fields with a live strength meter (server re-validates). */
export function PasswordFields({ context = [] }: { context?: string[] }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const r = checkPasswordStrength(pw, context);
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="new-password" className={label}>New password</label>
        <input id="new-password" name="password" type={show ? "text" : "password"} autoComplete="new-password" required minLength={12} maxLength={128}
          value={pw} onChange={(e) => setPw(e.target.value)} className={input} aria-describedby="pw-strength" />
        <div id="pw-strength" className="mt-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx("h-1.5 flex-1 rounded-full", pw && i < Math.max(1, r.score) ? COLORS[r.score] : "bg-line")} />
            ))}
          </div>
          {pw && (
            <p className="mt-1 text-xs text-muted">
              Strength: <strong className="text-ink">{r.label}</strong>
              {r.problems.length > 0 && <> — {r.problems.join("; ")}</>}
            </p>
          )}
          {!pw && <p className="mt-1 text-xs text-muted">At least 12 characters, mixing 3 of: lower-case, upper-case, numbers, symbols. A long passphrase works well.</p>}
        </div>
      </div>
      <div>
        <label htmlFor="confirm-password" className={label}>Confirm new password</label>
        <input id="confirm-password" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required
          value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input}
          aria-invalid={confirm.length > 0 && confirm !== pw} />
        {confirm.length > 0 && confirm !== pw && <p className="mt-1 text-xs text-danger">Passwords don&apos;t match yet.</p>}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-leaf" /> Show passwords
      </label>
    </div>
  );
}
