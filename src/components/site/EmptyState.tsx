import Image from "next/image";
import { cx } from "../ui/styles";

/** What a list shows while it has nothing in it yet (no promotions, no reviews): one panel, the same everywhere. */
export function EmptyState({ title, children, actions, className }: { title?: string; children?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-5 rounded-[var(--radius-card)] bg-paper p-6 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:gap-7 sm:p-8", className)}>
      <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={88} height={88} className="size-16 shrink-0 rounded-full ring-4 ring-yolk/60 sm:size-22" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-display text-xl font-bold text-balance text-charcoal">{title}</p>}
        {children && <div className={cx("max-w-2xl space-y-1.5 text-pretty text-muted", title && "mt-1.5")}>{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
