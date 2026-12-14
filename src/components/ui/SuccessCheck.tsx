/**
 * A check mark that draws itself (a ring, then the tick). Decorative: the success message beside it says the same in words.
 * The drawing is pure CSS (globals.css, .check-ring / .check-tick) and is instant for visitors who prefer reduced motion.
 */
export function SuccessCheck({ className = "size-14 text-leaf" }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 52" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle className="check-ring" cx="26" cy="26" r="24" />
      <path className="check-tick" d="M15 27l8 8 14-16" />
    </svg>
  );
}
