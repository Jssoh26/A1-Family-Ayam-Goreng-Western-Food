"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { button, cx, type ButtonVariant } from "./styles";
import type { ActionResult } from "@/lib/action-result";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

/** Form wired to a Server Action with pending state and accessible feedback. */
export function ActionForm({
  action, children, submitLabel = "Save", submitVariant = "primary", className, resetOnSuccess = false, confirm, hideSubmit = false,
}: {
  action: Action; children: React.ReactNode; submitLabel?: string; submitVariant?: ButtonVariant; className?: string;
  resetOnSuccess?: boolean; confirm?: string; hideSubmit?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={cx("space-y-4", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      noValidate={false}
    >
      {children}
      <FormMessage state={state} />
      {!hideSubmit && <SubmitButton label={submitLabel} variant={submitVariant} />}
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
