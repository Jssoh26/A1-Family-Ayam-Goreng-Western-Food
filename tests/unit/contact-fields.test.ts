import { describe, expect, it } from "vitest";
import { CONTACT_FIELDS, formatPhone, isAccepted, isContactField, type ContactField } from "@/lib/contact-fields";
import { EnquirySchema } from "@/lib/validation/enquiry";

const GOOD = { name: "Mei Ling", email: "mei@example.com", phone: "", topic: "general", outletId: "", message: "Do you use egg in the batter?", consent: "on" };
/** What the server says about one field, all others being fine. */
const server = (field: ContactField, value: string) => {
  const fd: Record<string, string> = { ...GOOD, [field]: value };
  if (field === "consent" && !value) delete fd.consent; // an unticked box is not sent at all
  return EnquirySchema.safeParse(fd).success;
};

describe("contact form: the help beside the fields agrees with the server", () => {
  const samples: Record<ContactField, string[]> = {
    name: ["", "   ", "A", "陈美玲", "Muhammad bin Abdullah", "அருண்"],
    email: ["", "mei", "mei@", "@example.com", "mei@example", "mei@example.com", "mei.ling+a1@example.com.sg", "mei..ling@example.com", ".mei@example.com", "mei@example..com", "mei ling@example.com", "o'neil@example.co", "mei@-example.com", "mei@example.c"],
    phone: ["", "91234567", "9123 4567", "+65 9123 4567", "(65) 6123-4567", "call me", "9123 4567 ext 2", "+44 20 7946 0958", "９１２３"],
    message: ["", "Hi", "123456789", "1234567890", "         x", "你们的炸鸡有放蛋吗？请告诉我"],
    consent: ["on", ""],
  };
  for (const field of CONTACT_FIELDS) {
    it(field, () => {
      for (const value of samples[field]) expect(isAccepted(field, value), `${field}: "${value}"`).toBe(server(field, value));
    });
  }

  it("knows its own fields only", () => {
    expect(CONTACT_FIELDS.every(isContactField)).toBe(true);
    for (const other of ["topic", "outletId", "website", "ft", ""]) expect(isContactField(other)).toBe(false);
  });
});

describe("contact form: Singapore phone numbers are grouped while typing", () => {
  /** Types a number key by key, the way the form applies the function. */
  const typed = (keys: string) => [...keys].reduce((value, key) => formatPhone(value + key), "");

  it("puts the gap where people write it", () => {
    expect(typed("91234567")).toBe("9123 4567");
    expect(typed("6123")).toBe("6123");
    expect(typed("61234")).toBe("6123 4");
    expect(typed("+6591234567")).toBe("+65 9123 4567");
    expect(formatPhone("+65 9123-4567")).toBe("+65 9123 4567");
    expect(typed("9123 4567"), "a gap typed by hand is not doubled").toBe("9123 4567");
  });

  it("never touches a number it does not know, and never adds, drops or changes a digit", () => {
    for (const other of ["+44 20 7946 0958", "1800 123 4567", "0123-456 789", "+60 12-345 6789", "call me", "", "+65"]) expect(formatPhone(other)).toBe(other);
    expect(typed("91234567890"), "too long for Singapore: its own gap is taken out again").toBe("91234567890");
    for (const n of ["91234567", "+6581234567", "912345678901", "6591234567", "+6512345678"]) expect(typed(n).replace(/\s/g, "")).toBe(n);
  });

  it("gives the same answer twice, and one the server accepts", () => {
    for (const n of ["91234567", "+6591234567", "912345678", "+44 20 7946 0958"]) {
      const once = formatPhone(n);
      expect(formatPhone(once)).toBe(once);
      expect(isAccepted("phone", once)).toBe(true);
    }
  });
});
