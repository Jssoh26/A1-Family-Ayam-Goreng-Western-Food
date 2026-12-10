"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { button, cx, input } from "@/components/ui/styles";

type Item = { name: string; state: "uploading" | "reading" | "done" | "error"; message?: string; id?: string };

/** Drag-and-drop upload → store → (optional) AI read. Results always go to human review. */
export function DocumentUploader({ outlets, aiReady }: { outlets: { id: string; name: string }[]; aiReady: boolean }) {
  const router = useRouter();
  const [drag, setDrag] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [hint, setHint] = useState("");
  const [outlet, setOutlet] = useState("");
  const [autoRead, setAutoRead] = useState(aiReady);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (i: number, patch: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 10);
    const base = items.length;
    setItems((xs) => [...xs, ...list.map((f) => ({ name: f.name, state: "uploading" as const }))]);
    await Promise.all(list.map(async (file, k) => {
      const i = base + k;
      if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return set(i, { state: "error", message: "Only PDF, JPG or PNG." });
      const fd = new FormData();
      fd.append("file", file);
      if (hint) fd.append("hint", hint);
      if (outlet) fd.append("outlet_id", outlet);
      try {
        const res = await fetch("/api/admin/documents", { method: "POST", body: fd });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) return set(i, { state: "error", message: body.error ?? `Upload failed (${res.status})`, id: body.duplicateId });
        if (!autoRead) return set(i, { state: "done", id: body.id, message: `Stored as ${body.docNo}` });
        set(i, { state: "reading", id: body.id, message: `Stored as ${body.docNo}. Reading with AI…` });
        const ex = await fetch(`/api/admin/documents/${body.id}/extract`, { method: "POST" });
        const exBody = await ex.json().catch(() => ({}));
        set(i, ex.ok
          ? { state: "done", message: exBody.status === "refused" ? `${body.docNo}: the AI declined — enter details manually.` : `${body.docNo}: ready for your review.` }
          : { state: "error", message: `${body.docNo} stored, but ${exBody.error ?? "AI reading failed"}` });
      } catch {
        set(i, { state: "error", message: "Network error — please retry." });
      }
    }));
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-semibold text-muted">Document type (optional)
          <select value={hint} onChange={(e) => setHint(e.target.value)} className={input + " mt-1 py-2"}>
            <option value="">Let the AI decide</option>
            <option value="sales_receipt">Sales receipt</option><option value="sales_report">Daily sales report</option>
            <option value="supplier_invoice">Supplier invoice</option><option value="expense_receipt">Expense receipt</option><option value="other">Other</option>
          </select></label>
        <label className="text-xs font-semibold text-muted">Outlet (optional)
          <select value={outlet} onChange={(e) => setOutlet(e.target.value)} className={input + " mt-1 py-2"}>
            <option value="">Not sure</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select></label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={autoRead} disabled={!aiReady} onChange={(e) => setAutoRead(e.target.checked)} className="accent-leaf" />
          Read with AI after upload{!aiReady && " (not configured)"}
        </label>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }}
        className={cx("flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors", drag ? "border-leaf bg-leaf/5" : "border-line bg-cream/50")}
      >
        <p className="font-semibold text-ink">Drag receipts, invoices or sales reports here</p>
        <p className="mt-1 text-sm text-muted">PDF, JPG or PNG · up to 10 files at once · nothing is saved to your accounts until you approve it</p>
        <button type="button" onClick={() => fileRef.current?.click()} className={button("primary", "sm", "mt-4")}>Choose files</button>
        <input ref={fileRef} type="file" multiple accept="application/pdf,image/jpeg,image/png" capture="environment" className="sr-only"
          onChange={(e) => { handle(e.target.files); e.target.value = ""; }} aria-label="Choose files to upload" />
      </div>
      {items.length > 0 && (
        <ul className="mt-4 space-y-2" aria-live="polite">
          {items.map((it, i) => (
            <li key={i} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2 text-sm">
              <span className="truncate"><strong>{it.name}</strong> — {it.state === "uploading" ? "Uploading…" : it.message}</span>
              {it.state === "uploading" || it.state === "reading" ? <span className="size-4 animate-spin rounded-full border-2 border-leaf border-t-transparent" aria-hidden />
                : it.id ? <a className="shrink-0 font-semibold text-leaf-deep underline" href={`/admin/receipts/${it.id}`}>{it.state === "error" ? "View" : "Review"}</a> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
