"use client";
import { useActionState, useContext, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { FormMessage, FormPendingContext, FormSuccessContext, SubmitButton, useSubmitKeepingValues } from "@/components/ui/ActionForm";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { ButtonVariant } from "@/components/ui/styles";

/** Like ActionForm, but displays a one-time secret (temp password / link) returned by the action. */
export function SecretResultForm({ action, children, submitLabel, variant = "primary", confirm }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; children: React.ReactNode; submitLabel: string; variant?: ButtonVariant; confirm?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const { pending, submit } = useSubmitKeepingValues(formAction);
  const secret = state?.ok ? (state.data?.secret as string | undefined) : undefined;
  const ref = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  const onSuccess = useContext(FormSuccessContext);
  useEffect(() => { if (state?.ok) onSuccess?.(state); }, [state, onSuccess]);
  return (
    <form ref={ref} action={formAction} className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !confirmed.current) {
        if (ref.current?.reportValidity()) setAsking(true);
        return;
      }
      confirmed.current = false;
      submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    }}>
      <FormPendingContext.Provider value={pending}>
      {children}
      <FormMessage state={state} />
      {secret && (
        <div className="rounded-xl border-2 border-dashed border-yolk-deep bg-yolk/15 p-3 text-sm">
          <p className="font-semibold">{String(state?.data?.secretLabel ?? "")}</p>
          <code className="mt-2 block rounded bg-white px-2 py-1.5 font-mono text-sm break-all select-all">{secret}</code>
        </div>
      )}
      <SubmitButton label={submitLabel} variant={variant} />
      {confirm && (
        <ConfirmDialog open={asking} options={{ title: confirm, confirmLabel: submitLabel, tone: variant === "danger" ? "danger" : "default" }}
          onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); confirmed.current = true; ref.current?.requestSubmit(); }} />
      )}
      </FormPendingContext.Provider>
    </form>
  );
}
