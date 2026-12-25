/**
 * Help while the contact form is being filled in: a slip is pointed out beside its field instead of after sending. This is a courtesy, not the
 * gate. The server checks everything again (lib/validation/enquiry.ts) and is the only one that decides; tests/unit/contact-fields.test.ts
 * keeps the two in agreement.
 */
export const CONTACT_FIELDS = ["name", "email", "phone", "message", "consent"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

export const isContactField = (name: string): name is ContactField => (CONTACT_FIELDS as readonly string[]).includes(name);

/** The pattern the server uses (Zod's), written out so that a visitor's phone need not download Zod for it. */
const EMAIL = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
const PHONE = /^[+\d\s()-]*$/;

/** Would the server accept this? `value` is what the form would send ("on" for a ticked box, "" for an empty one). */
export function isAccepted(field: ContactField, value: string): boolean {
  const v = value.trim();
  switch (field) {
    case "name": return v.length > 0;
    case "email": return EMAIL.test(v);
    case "phone": return PHONE.test(v);
    case "message": return v.length >= 10;
    case "consent": return v === "on";
  }
}

/**
 * Groups a Singapore number the way it is usually written, also while it is still being typed: 9123 4567, +65 9123 4567. Any other number is
 * the visitor's to write as they like; only a gap this function made itself is taken out again when the number turns out to be longer.
 */
export function formatPhone(raw: string): string {
  const compact = raw.replace(/[\s-]/g, "");
  const m = /^(\+65)?([3689]\d{0,7})$/.exec(compact);
  if (m) {
    const local = m[2].length > 4 ? `${m[2].slice(0, 4)} ${m[2].slice(4)}` : m[2];
    return m[1] ? `${m[1]} ${local}` : local;
  }
  return /^[3689]\d{3} \d{5,}$/.test(raw) ? compact : raw;
}
