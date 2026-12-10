"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { button } from "@/components/ui/styles";

export function ReExtractButton({ id, label = "Read again with AI" }: { id: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" disabled={busy} className={button("light", "sm")}
        onClick={async () => {
          setBusy(true); setMsg(null);
          const res = await fetch(`/api/admin/documents/${id}/extract`, { method: "POST" }).catch(() => null);
          const body = res ? await res.json().catch(() => ({})) : {};
          setBusy(false);
          if (!res?.ok) setMsg(body.error ?? "Failed — please retry.");
          router.refresh();
        }}>
        {busy ? "Reading… (up to a minute)" : label}
      </button>
      {msg && <span role="alert" className="text-xs text-danger">{msg}</span>}
    </span>
  );
}
