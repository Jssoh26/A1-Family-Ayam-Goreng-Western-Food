import type { NavIcon } from "./nav";

const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const PATHS: Record<NavIcon, React.ReactNode> = {
  overview: <><rect x="3.5" y="3.5" width="7" height="8" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.5" /></>,
  money: <><ellipse cx="12" cy="6.5" rx="7" ry="3" /><path d="M5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /></>,
  menu: <><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2.5 1.5-3.5 4.5-3.5 8H17" /></>,
  business: <><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" /></>,
  website: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.100 6-3.500 8.500c-2.400-2.500-3.500-5.300-3.500-8.500S9.600 6 12 3.500z" /></>,
  system: <path d="M12 3.2 5 6v5.5c0 4.3 2.900 7.500 7 9.300 4.100-1.800 7-5 7-9.300V6l-7-2.800zM9.200 12.200l2 2 3.600-4" />,
};

export function NavGlyph({ name, className = "size-5" }: { name: NavIcon; className?: string }) {
  return <svg {...base} className={className}>{PATHS[name]}</svg>;
}

export const ChevronIcon = ({ className = "size-4" }: { className?: string }) => (
  <svg {...base} className={className}><path d="m7 9.500 5 5 5-5" /></svg>
);
/** A panel with its left column, and an arrow saying what pressing it does: open (pointing out) or collapse (pointing in). */
export const SidebarToggleIcon = ({ open, className = "size-5" }: { open: boolean; className?: string }) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9 4.500v15" />
    <path d={open ? "m15.500 9.500-2.500 2.500 2.500 2.500" : "m13 9.500 2.500 2.500-2.500 2.500"} />
  </svg>
);
export const SignOutIcon = ({ className = "size-4" }: { className?: string }) => (
  <svg {...base} className={className}><path d="M9 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h3M16 8l4 4-4 4M20 12H10" /></svg>
);
