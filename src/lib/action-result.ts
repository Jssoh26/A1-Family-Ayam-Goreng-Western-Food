import { z } from "zod";

export interface ActionResult {
  ok: boolean;
  message: string;
  errors?: string[];
  data?: Record<string, unknown>;
}

export const ok = (message: string, data?: Record<string, unknown>): ActionResult => ({ ok: true, message, data });
export const fail = (message: string, errors?: string[]): ActionResult => ({ ok: false, message, errors });

export function zodFail(err: z.ZodError): ActionResult {
  return fail(
    "Please check the highlighted details.",
    err.issues.map((i) => (i.path.length ? `${String(i.path[0]).replace(/_/g, " ")}: ${i.message}` : i.message)),
  );
}
