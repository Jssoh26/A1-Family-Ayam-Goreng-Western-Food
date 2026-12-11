"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { FormSuccessContext } from "@/components/ui/ActionForm";
import { useToast } from "@/components/ui/Toast";
import { button, cx } from "@/components/ui/styles";
import type { ActionResult } from "@/lib/action-result";
import { ListNavProvider } from "./ListNav";

export interface CreateConfig {
  /** Button text, e.g. "New menu item". */
  label: string;
  /** Heading shown above the form. */
  title: string;
  form: React.ReactNode;
  /** Keep the form open after saving (e.g. to show a one-time password). */
  keepOpen?: boolean;
}

/**
 * Layout for an admin list page: the toolbar (search and filters) with a "Create new" button.
 * Opening the create form hides the list; saving closes it, refreshes the list and shows a toast.
 */
export function AdminList({ toolbar, create, children }: { toolbar?: React.ReactNode; create?: CreateConfig; children: React.ReactNode }) {
  return (
    <ListNavProvider>
      <AdminListInner toolbar={toolbar} create={create}>{children}</AdminListInner>
    </ListNavProvider>
  );
}

function AdminListInner({ toolbar, create, children }: { toolbar?: React.ReactNode; create?: CreateConfig; children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const sp = useSearchParams();
  const [open, setOpen] = useState(() => Boolean(create) && sp.get("create") === "1");
  const [formKey, setFormKey] = useState(0);
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const keepOpen = create?.keepOpen;
  const close = useCallback(() => {
    setOpen(false);
    setFormKey((k) => k + 1); // fresh, empty form next time
    requestAnimationFrame(() => toggleRef.current?.focus());
  }, []);
  const onSaved = useCallback((r: ActionResult) => {
    const href = typeof r.data?.href === "string" ? r.data.href : undefined;
    toast({ message: r.message, tone: "success", href, hrefLabel: typeof r.data?.hrefLabel === "string" ? r.data.hrefLabel : undefined });
    router.refresh();
    if (!keepOpen) close();
  }, [toast, router, keepOpen, close]);

  return (
    <section className="rounded-2xl border border-line/70 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {!open && toolbar}
        {create && (
          <button ref={toggleRef} type="button" aria-expanded={open} aria-controls={panelId}
            onClick={() => (open ? close() : setOpen(true))}
            className={cx(button(open ? "light" : "primary", "md"), "ml-auto")}>
            {open ? "Back to list" : <><span aria-hidden className="text-lg leading-none">+</span>{create.label}</>}
          </button>
        )}
      </div>
      {create && open && (
        <div id={panelId} className="reveal-quick rounded-xl border border-dashed border-line bg-cream/40 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-charcoal">{create.title}</h2>
            <button type="button" onClick={close} className={button("ghost", "sm")}>Cancel</button>
          </div>
          <FormSuccessContext.Provider value={onSaved}>
            <div key={formKey}>{create.form}</div>
          </FormSuccessContext.Provider>
        </div>
      )}
      <div hidden={open}>{children}</div>
    </section>
  );
}
