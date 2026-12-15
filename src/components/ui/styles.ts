// Shared class recipes (keeps buttons/inputs consistent across site & admin).
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const base =
  "btn group/btn inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background,box-shadow,transform,scale,color] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none";
const sizes = { sm: "h-9 pointer-coarse:h-11 px-4 text-sm", md: "h-11 px-5 text-[0.95rem]", lg: "h-13 px-7 text-base" } as const;
const variants = {
  primary: "bg-charcoal text-cream hover:bg-ink shadow-[var(--shadow-card)]",
  yolk: "bg-yolk text-charcoal hover:bg-yolk-deep shadow-[var(--shadow-card)]",
  leaf: "bg-leaf text-white hover:bg-leaf-deep",
  outline: "border-2 border-charcoal/80 text-charcoal hover:bg-charcoal hover:text-cream",
  ghost: "text-ink hover:bg-charcoal/5",
  danger: "bg-danger text-white hover:brightness-110",
  light: "bg-white/95 text-charcoal hover:bg-white border border-line",
} as const;

export type ButtonVariant = keyof typeof variants;
export const button = (variant: ButtonVariant = "primary", size: keyof typeof sizes = "md", extra?: string) =>
  cx(base, sizes[size], variants[variant], extra);

export const input =
  "block w-full min-w-0 text-ellipsis rounded-xl border border-line bg-white px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-muted/70 shadow-sm transition-[border-color,box-shadow] duration-200 focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/30 disabled:bg-cream-deep/40 aria-[invalid=true]:border-danger";
export const label = "block text-sm font-semibold text-ink mb-1.5 transition-colors duration-150";
export const card = "rounded-[var(--radius-card)] bg-paper border border-line/70 shadow-[var(--shadow-card)]";
