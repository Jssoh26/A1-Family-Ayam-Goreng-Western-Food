"use client";
import { usePathname } from "next/navigation";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { useI18n } from "@/i18n/client";
import { splitLocale } from "@/i18n/config";

export default function Loading() {
  const { t } = useI18n();
  return <PageSkeleton path={splitLocale(usePathname()).path} label={t.common.loading} />;
}
