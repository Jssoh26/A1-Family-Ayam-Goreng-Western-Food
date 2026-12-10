import { describe, expect, it } from "vitest";
import { checkPasswordStrength } from "@/lib/auth/password-policy";
import { base32Decode, base32Encode, generateRecoveryCodes, hotp, totp, verifyTotp } from "@/lib/auth/totp";
import { sanitizeMetadata } from "@/lib/audit";
import { neutralize, toCsv } from "@/lib/export";

describe("password policy", () => {
  it.each(["short1A!", "alllowercaseletters", "password1234567", "aaaaaaaaaaaaA1!"])("rejects %j", (pw) => {
    expect(checkPasswordStrength(pw).acceptable).toBe(false);
  });
  it("rejects passwords containing the user's name/email", () => {
    expect(checkPasswordStrength("Sabrina-Kopi-2026!", ["sabrina@example.com"]).acceptable).toBe(false);
  });
  it("accepts a long mixed passphrase", () => {
    const r = checkPasswordStrength("Teh-Tarik-Kaya-Toast-42");
    expect(r.acceptable).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(3);
  });
});

describe("TOTP (RFC 6238 test vector, SHA-1)", () => {
  // RFC 6238 Appendix B secret "12345678901234567890" (ASCII), 8-digit 94287082 at T=59 → 6-digit 287082.
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC vector", () => {
    expect(hotp(secret, 1)).toBe("287082");
    expect(totp(secret, 59_000)).toBe("287082");
  });
  it("base32 round-trips", () => {
    const b = Buffer.from([0, 1, 2, 250, 255, 7]);
    expect(base32Decode(base32Encode(b)).equals(b)).toBe(true);
  });
  it("accepts ±1 step for clock drift, rejects older codes and junk", () => {
    const t = 1_800_000_000_000;
    const step = Math.floor(t / 30_000);
    expect(verifyTotp(secret, totp(secret, t), t)).toBe(step);
    expect(verifyTotp(secret, totp(secret, t - 30_000), t)).toBe(step - 1);
    expect(verifyTotp(secret, totp(secret, t + 30_000), t)).toBe(step + 1);
    expect(verifyTotp(secret, totp(secret, t - 90_000), t)).toBeNull();
    expect(verifyTotp(secret, "12345", t)).toBeNull();
    expect(verifyTotp(secret, "abcdef", t)).toBeNull();
  });
  it("recovery codes are unique and well-formed", () => {
    const codes = generateRecoveryCodes(8);
    expect(new Set(codes).size).toBe(8);
    for (const c of codes) expect(c).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
  });
});

describe("audit metadata sanitising", () => {
  it("redacts credential-like keys at any depth and truncates long strings", () => {
    const out = sanitizeMetadata({
      password: "x", newPassword: "y", token: "t", api_key: "k", nested: { authorization: "Bearer z", ok: 1, otp: "123456" },
      list: [{ secret: "s" }], long: "a".repeat(600),
    }) as Record<string, unknown>;
    expect(out.password).toBe("[redacted]");
    expect(out.newPassword).toBe("[redacted]");
    expect(out.token).toBe("[redacted]");
    expect(out.api_key).toBe("[redacted]");
    expect(out.nested).toEqual({ authorization: "[redacted]", ok: 1, otp: "[redacted]" });
    expect(out.list).toEqual([{ secret: "[redacted]" }]);
    expect((out.long as string).length).toBeLessThan(510);
  });
});

describe("CSV export", () => {
  it("neutralises formula injection", () => {
    for (const v of ["=HYPERLINK(\"x\")", "+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"]) expect(String(neutralize(v)).startsWith("'")).toBe(true);
    expect(neutralize("Chicken Chop")).toBe("Chicken Chop");
    expect(neutralize(-5)).toBe(-5); // numbers are not strings, left alone
  });
  it("quotes commas, quotes and newlines, uses CRLF and a BOM", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", null]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toBe('﻿a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",\r\n');
  });
});
