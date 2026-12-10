// Shared (client + server) password policy. The server re-validates every
// password; the client copy only drives the strength meter.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON = new Set([
  "password", "password1", "password123", "123456789012", "qwertyuiop", "iloveyou",
  "admin12345", "letmein12345", "welcome12345", "a1family", "ayamgoreng", "singapore",
]);

export interface StrengthResult {
  score: 0 | 1 | 2 | 3 | 4; // 0 very weak … 4 strong
  label: "Very weak" | "Weak" | "Fair" | "Good" | "Strong";
  problems: string[];
  acceptable: boolean;
}

export function checkPasswordStrength(pw: string, context: string[] = []): StrengthResult {
  const problems: string[] = [];
  if (pw.length < PASSWORD_MIN_LENGTH) problems.push(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
  if (pw.length > PASSWORD_MAX_LENGTH) problems.push(`Use at most ${PASSWORD_MAX_LENGTH} characters`);
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes < 3) problems.push("Mix upper- and lower-case letters, numbers and symbols (at least 3 kinds)");
  const lower = pw.toLowerCase();
  if (COMMON.has(lower) || [...COMMON].some((c) => c.length >= 8 && lower.includes(c))) problems.push("Avoid common passwords");
  for (const c of context) {
    const part = c.toLowerCase().split("@")[0].trim();
    if (part.length >= 4 && lower.includes(part)) {
      problems.push("Don't include your name or email");
      break;
    }
  }
  if (/(.)\1{3,}/.test(pw)) problems.push("Avoid repeating the same character");

  let score = 0;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (classes >= 3) score++;
  if (classes === 4 && pw.length >= 14) score++;
  if (problems.length) score = Math.min(score, 1);
  const s = Math.max(0, Math.min(4, score)) as StrengthResult["score"];
  const labels = ["Very weak", "Weak", "Fair", "Good", "Strong"] as const;
  return { score: s, label: labels[s], problems, acceptable: problems.length === 0 };
}
