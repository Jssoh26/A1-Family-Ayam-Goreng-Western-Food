"use client";
import { createContext, useActionState, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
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

/** Pending state of the surrounding form, for submit buttons (see useSubmitKeepingValues). */
export const FormPendingContext = createContext<boolean | null>(null);

/**
 * Submits a form to its action inside a transition instead of through the form's
 * `action` prop. React 19 resets every field of a form submitted via `action` once
 * the action finishes, even when the server rejected the input, which wipes what
 * the person typed. Call `submit` from onSubmit after `preventDefault()`. Keep
 * `action={formAction}` on the form too, so it still works without JavaScript.
 */
export function useSubmitKeepingValues(formAction: (fd: FormData) => void) {
  const [pending, start] = useTransition();
  const submit = useCallback((form: HTMLFormElement, submitter?: HTMLElement | null) => {
    const fd = new FormData(form, submitter ?? null);
    start(() => formAction(fd));
  }, [formAction]);
  return { pending, submit };
}

/** Form wired to a Server Action with pending state and accessible feedback. Fields keep their values when the server rejects them. */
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
  const { pending, submit } = useSubmitKeepingValues(formAction);
  const ref = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  const onSuccess = useContext(FormSuccessContext);
  useEffect(() => {
    if (!state?.ok) return;
    // A saved upload shouldn't be sent again by the next save. The change event
    // lets file pickers with a preview clear it too.
    const files = [...(ref.current?.querySelectorAll<HTMLInputElement>('input[type="file"]') ?? [])].filter((f) => f.value);
    if (resetOnSuccess) ref.current?.reset();
    files.forEach((f) => {
      f.value = "";
      f.dispatchEvent(new Event("change", { bubbles: true }));
    });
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
        e.preventDefault();
        if (opts && !confirmed.current) {
          if (ref.current?.reportValidity()) setAsking(true);
          return;
        }
        confirmed.current = false;
        submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      }}
    >
      <FormPendingContext.Provider value={pending}>
      {onSuccess && <input type="hidden" name="_from" value="list" />}
      {children}
      <FormMessage state={state} />
      {!hideSubmit && <SubmitButton label={submitLabel} variant={submitVariant} />}
      {opts && (
        <ConfirmDialog open={asking} options={opts} onClose={() => setAsking(false)}
          onConfirm={() => { setAsking(false); confirmed.current = true; ref.current?.requestSubmit(); }} />
      )}
      </FormPendingContext.Provider>
    </form>
  );
}

export function SubmitButton({ label, pendingLabel = "Working…", variant = "primary", className, name, value }: { label: string; pendingLabel?: string; variant?: ButtonVariant; className?: string; name?: string; value?: string }) {
  const status = useFormStatus();
  const pending = useContext(FormPendingContext) ?? status.pending;
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={button(variant, "md", className)} aria-busy={pending}>
      {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {pending ? pendingLabel : label}
    </button>
  );
}

export function FormMessage({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={cx("msg-in rounded-xl px-4 py-3 text-sm", state.ok ? "bg-leaf/10 text-leaf-deep" : "bg-danger/10 text-danger")}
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
