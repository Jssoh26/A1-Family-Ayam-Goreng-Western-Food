"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ConfirmDialog, type ConfirmOptions } from "./ConfirmDialog";
import { button, cx, type ButtonVariant } from "./styles";
import type { ActionResult } from "@/lib/action-result";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

/**
 * Lets a surrounding component (e.g. the "Create new" panel on a list page) react when a form
 * inside it saves successfully, without the form needing to know where it is used.
 */
export const FormSuccessContext = createContext<((r: ActionResult) => void) | null>(null);

/** Form wired to a Server Action with pending state and accessible feedback. */
export function ActionForm({
  action, children, submitLabel = "Save", submitVariant = "primary", className, resetOnSuccess = false, confirm, hideSubmit = false,
}: {
  action: Action; children: React.ReactNode; submitLabel?: string; submitVariant?: ButtonVariant; className?: string;
  resetOnSuccess?: boolean;
  /** Ask before submitting. A string is used as the dialog title. */
  confirm?: string | ConfirmOptions;
  hideSubmit?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  const onSuccess = useContext(FormSuccessContext);
  useEffect(() => {
    if (!state?.ok) return;
    if (resetOnSuccess) ref.current?.reset();
    onSuccess?.(state);
  }, [state, resetOnSuccess, onSuccess]);
  const opts: ConfirmOptions | null = !confirm ? null : typeof confirm === "string"
    ? { title: confirm, confirmLabel: hideSubmit ? "Yes, continue" : submitLabel, tone: submitVariant === "danger" ? "danger" : "default" }
    : confirm;
  return (
    <form
      ref={ref}
      action={formAction}
      className={cx("space-y-4", className)}
      onSubmit={(e) => {
        if (!opts || confirmed.current) { confirmed.current = false; return; }
        e.preventDefault();
        if (ref.current?.reportValidity()) setAsking(true);
      }}
    >
      {onSuccess && <input type="hidden" name="_from" value="list" />}
      {children}
      <FormMessage state={state} />
      {!hideSubmit && <SubmitButton label={submitLabel} variant={submitVariant} />}
      {opts && (
        <ConfirmDialog open={asking} options={opts} onClose={() => setAsking(false)}
          onConfirm={() => { setAsking(false); confirmed.current = true; ref.current?.requestSubmit(); }} />
      )}
    </form>
  );
}

export function SubmitButton({ label, variant = "primary", className }: { label: string; variant?: ButtonVariant; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={button(variant, "md", className)} aria-busy={pending}>
      {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {pending ? "Working…" : label}
    </button>
  );
}

export function FormMessage({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={cx("rounded-xl px-4 py-3 text-sm", state.ok ? "bg-leaf/10 text-leaf-deep" : "bg-danger/10 text-danger")}
    >
      <p className="font-semibold">{state.message}</p>
      {state.errors && state.errors.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {state.errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
