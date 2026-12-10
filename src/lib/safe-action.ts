import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { fail, zodFail, type ActionResult } from "./action-result";
import { AuthError } from "./auth/guard";
import { logError } from "./log";

/** Raised for expected, user-facing business-rule failures. */
export class UserError extends Error {}

/**
 * Wraps a Server Action: converts auth failures, validation errors and
 * known database constraint violations into friendly messages, and never
 * leaks stack traces or SQL to the browser.
 */
export function safeAction(name: string, fn: (formData: FormData) => Promise<ActionResult>) {
  return async (_prev: ActionResult | null, formData: FormData): Promise<ActionResult> => {
    try {
      return await fn(formData);
    } catch (err) {
      unstable_rethrow(err); // let redirect()/notFound() through
      if (err instanceof AuthError) return fail(err.message);
      if (err instanceof UserError) return fail(err.message);
      if (err instanceof z.ZodError) return zodFail(err);
      const pg = err as { code?: string; constraint_name?: string };
      if (pg?.code === "23505") return fail("That already exists (duplicate). Please use a different value.");
      if (pg?.code === "23514" || pg?.code === "23503" || pg?.code === "22P02") {
        logError(`action.${name}.constraint`, err);
        return fail("Some values aren't valid for this record. Please review and try again.");
      }
      logError(`action.${name}`, err);
      return fail("Something went wrong. Nothing was saved. Please try again.");
    }
  };
}

/** FormData helpers */
export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
export const optStr = (fd: FormData, k: string) => str(fd, k) || null;
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
