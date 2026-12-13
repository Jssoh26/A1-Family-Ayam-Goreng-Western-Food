"use client";
import { useI18n } from "@/i18n/client";

export default function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[100dvh] items-start justify-center pt-[30dvh]" role="status" aria-label={t.common.loading}>
      <span className="size-10 animate-spin rounded-full border-4 border-yolk border-t-charcoal" />
    </div>
  );
}
