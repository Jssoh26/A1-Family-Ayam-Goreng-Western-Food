"use client";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/messages";
import { cx } from "../ui/styles";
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
      className={cx("group flex w-full items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 font-mono text-lg font-bold tracking-widest text-charcoal transition-[border-color,background-color,transform] duration-(--dur-base) ease-(--ease-std) active:scale-[0.98]",
        copied ? "border-leaf bg-leaf/10" : "border-charcoal/60 bg-white hover:border-leaf")}
      aria-label={fmt(t.promos.copyAria, { code })}
    >
      <span>{code}</span>
      <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold tracking-normal text-leaf-deep" aria-live="polite">
        {copied && <svg viewBox="0 0 24 24" className="check-pop size-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>}
        {copied ? t.promos.copied : t.promos.tapToCopy}
      </span>
    </button>
  );
}
