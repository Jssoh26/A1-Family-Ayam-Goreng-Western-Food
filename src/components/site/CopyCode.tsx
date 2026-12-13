"use client";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/messages";
import { track } from "./analytics";

export function CopyCode({ code, promotionId }: { code: string; promotionId: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          track("promotion_code_copy", { promotionId });
          setTimeout(() => setCopied(false), 2500);
        } catch {
          setCopied(false);
        }
      }}
      className="group flex w-full items-center justify-between gap-3 rounded-xl border-2 border-dashed border-charcoal/60 bg-white px-4 py-3 font-mono text-lg font-bold tracking-widest text-charcoal transition hover:border-leaf"
      aria-label={fmt(t.promos.copyAria, { code })}
    >
      <span>{code}</span>
      <span className="font-sans text-xs font-semibold tracking-normal text-leaf-deep" aria-live="polite">{copied ? t.promos.copied : t.promos.tapToCopy}</span>
    </button>
  );
}
