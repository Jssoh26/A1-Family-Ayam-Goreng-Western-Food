"use client";
import { useEffect, useId, useRef, useState } from "react";
import { button, cx, input } from "./styles";

export interface ConfirmOptions {
  title: string;
  /** What will happen, in plain words. */
  description?: React.ReactNode;
  /** The records affected, e.g. ["Chicken chop", "Fish & chips"] — the first few are listed. */
  items?: string[];
  /** Total records affected when larger than items.length (e.g. "all matching"). */
  count?: number;
  confirmLabel?: string;
  tone?: "danger" | "default";
  /** Ask for a reason (required), e.g. when voiding financial records. */
  reason?: { label: string; placeholder?: string; minLength?: number };
}

/**
 * Accessible confirmation dialog built on the native <dialog> element (focus trap and Escape for free).
 * onConfirm may be async; the dialog shows progress, blocks double submits and displays errors it returns.
 */
export function ConfirmDialog({ open, options, onConfirm, onClose }: {
  open: boolean;
  options: ConfirmOptions | null;
  onConfirm: (reason: string) => Promise<string | void> | string | void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setError(null);
      setReason("");
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  if (!options) return <dialog ref={ref} className="hidden" />;
  const { title, description, items = [], count, confirmLabel = "Confirm", tone = "default", reason: reasonOpt } = options;
  const total = count ?? items.length;
  const reasonOk = !reasonOpt || reason.trim().length >= (reasonOpt.minLength ?? 3);

  async function go() {
    if (pending || !reasonOk) return;
    setPending(true);
    setError(null);
    try {
      const err = await onConfirm(reason.trim());
      if (typeof err === "string" && err) setError(err);
    } catch {
      setError("Something went wrong. Nothing was changed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => { if (pending) e.preventDefault(); else onClose(); }}
      onClose={() => { if (open) onClose(); }}
      className="dialog-pop m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-charcoal/50 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-5 sm:p-6">
        <h2 id={titleId} className="font-display text-xl font-bold text-charcoal">{title}</h2>
        <div id={descId} className="mt-2 space-y-3 text-sm text-muted">
          {description && <div>{description}</div>}
          {total > 0 && (
            <div className="rounded-xl bg-cream px-3 py-2 text-ink">
              <p className="font-semibold">{total} record{total === 1 ? "" : "s"} affected</p>
              {items.length > 0 && (
                <ul className="mt-1 list-inside list-disc text-xs text-muted">
                  {items.slice(0, 5).map((i, n) => <li key={n} className="truncate">{i}</li>)}
                  {total > Math.min(items.length, 5) && <li>…and {total - Math.min(items.length, 5)} more</li>}
                </ul>
              )}
            </div>
          )}
          {reasonOpt && (
            <label className="block text-sm font-semibold text-ink">{reasonOpt.label}
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} required
                placeholder={reasonOpt.placeholder} className={input + " mt-1 font-normal"} disabled={pending} />
            </label>
          )}
          {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 font-semibold text-danger">{error}</p>}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={button("light", "md")} onClick={onClose} disabled={pending} autoFocus={tone === "danger"}>Cancel</button>
          <button type="button" className={cx(button(tone === "danger" ? "danger" : "primary", "md"))} onClick={go} disabled={pending || !reasonOk} aria-busy={pending}>
            {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
            {pending ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
