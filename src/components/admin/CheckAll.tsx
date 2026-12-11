"use client";

/** Ticks or clears every checkbox with data-group={group} inside the same form. */
export function CheckAll({ group, label = "Select all" }: { group: string; label?: string }) {
  return (
    <span className="flex gap-2 text-xs">
      {[true, false].map((on) => (
        <button key={String(on)} type="button" className="font-semibold text-leaf-deep underline"
          onClick={(e) => e.currentTarget.closest("form")?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][data-group="${group}"]`).forEach((c) => { c.checked = on; })}>
          {on ? label : "Clear"}
        </button>
      ))}
    </span>
  );
}
