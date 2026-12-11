import { cx } from "./styles";

const tones = {
  neutral: "bg-charcoal/8 text-ink",
  green: "bg-leaf/12 text-leaf-deep",
  yellow: "bg-yolk/35 text-charcoal",
  red: "bg-danger/12 text-danger",
  blue: "bg-info/12 text-info",
  orange: "bg-beak/15 text-[#9a4d0b]",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

const STATUS_TONES: Record<string, Tone> = {
  active: "green", published: "green", applied: "green", completed: "green", approved: "green", recorded: "green", confirmed: "green", running: "green", closed: "neutral",
  draft: "yellow", pending: "yellow", pending_verification: "yellow", needs_review: "yellow", paused: "yellow", new: "blue", in_progress: "blue", processing: "blue", uploaded: "blue",
  disabled: "red", voided: "red", rejected: "red", failed: "red", archived: "neutral", inactive: "neutral", ended: "neutral", reversed: "red", spam: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? "neutral"}>{status.replace(/_/g, " ")}</Badge>;
}
