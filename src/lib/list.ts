import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "./action-result";
import { fail } from "./action-result";
import { one, type SP } from "./admin-query";
import { AuthError } from "./auth/guard";
import { logError } from "./log";
import { UserError } from "./safe-action";

/** Rows per page on every admin list. */
export const PAGE_SIZE = 10;
/** Upper bound for "all matching" bulk actions, so one click can't touch an unbounded number of rows. */
export const BULK_MAX = 500;

export interface ListState {
  page: number;
  q: string;
  sort: string | null;
  dir: "asc" | "desc";
}

/** Reads ?page=&q=&sort=&dir= safely. `sorts` is the whitelist of sortable column keys. */
export function listState(sp: SP, sorts: readonly string[] = []): ListState {
  const p = Number(one(sp, "page"));
  const sort = one(sp, "sort");
  return {
    page: Number.isInteger(p) && p > 0 && p < 100_000 ? p : 1,
    q: (one(sp, "q") ?? "").trim().slice(0, 80),
    sort: sort && sorts.includes(sort) ? sort : null,
    dir: one(sp, "dir") === "asc" ? "asc" : "desc",
  };
}

/** LIKE pattern for a user search string, with wildcards escaped. */
export const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;

export interface PageInfo { page: number; pages: number; total: number; from: number; to: number; pageSize: number }

export function pageInfo(total: number, page: number, pageSize = PAGE_SIZE): PageInfo {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, page), pages);
  return { page: p, pages, total, pageSize, from: total === 0 ? 0 : (p - 1) * pageSize + 1, to: Math.min(total, p * pageSize) };
}

/** If someone asks for a page past the end (e.g. after deleting the last rows), send them to the last real page. */
export function redirectIfPastEnd(info: PageInfo, requested: number, sp: SP, basePath: string) {
  if (requested <= info.pages) return;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") qs.set(k, v);
  if (info.pages > 1) qs.set("page", String(info.pages));
  redirect(`${basePath}${qs.size ? "?" + qs.toString() : ""}`);
}

/** Converts a list's query string (as sent by the bulk toolbar) back into searchParams. */
export function spFromQs(qs: string | undefined): SP {
  const out: SP = {};
  if (!qs) return out;
  for (const [k, v] of new URLSearchParams(qs.slice(0, 2000))) out[k] = v;
  return out;
}

export const BulkInput = z.object({
  op: z.string().min(1).max(40),
  ids: z.array(z.uuid()).max(BULK_MAX).optional(),
  all: z.boolean().optional(),
  qs: z.string().max(2000).optional(),
  reason: z.string().trim().max(300).optional(),
});
export type BulkInput = z.infer<typeof BulkInput>;
export type BulkHandler = (input: BulkInput) => Promise<ActionResult>;

/**
 * Wraps a bulk/row server action used by DataTable. Like safeAction, it converts auth and
 * validation failures into friendly messages and never leaks internals to the browser.
 */
export function safeBulk(name: string, fn: (input: BulkInput) => Promise<ActionResult>): BulkHandler {
  return async (raw) => {
    try {
      const input = BulkInput.parse(raw);
      if (!input.all && (!input.ids || input.ids.length === 0)) return fail("Select at least one record first.");
      return await fn(input);
    } catch (err) {
      if (err instanceof AuthError) return fail(err.message);
      if (err instanceof UserError) return fail(err.message);
      if (err instanceof z.ZodError) return fail("That request wasn't valid. Please reload the page and try again.");
      const pg = err as { code?: string };
      if (pg?.code === "23503") return fail("Some of these records are still used elsewhere, so they can't be removed. Archive or hide them instead.");
      if (pg?.code === "23514") return fail("That change isn't allowed for some of the selected records.");
      logError(`bulk.${name}`, err);
      return fail("Something went wrong. Nothing was changed. Please try again.");
    }
  };
}

/**
 * The record ids a bulk action applies to: the selected ids, or every record matching the
 * list's current filters (re-evaluated on the server, capped at BULK_MAX).
 */
export async function resolveIds(input: BulkInput, matching: (sp: SP, limit: number) => Promise<readonly { id: unknown }[]>): Promise<string[]> {
  if (!input.all) return input.ids ?? [];
  const rows = await matching(spFromQs(input.qs), BULK_MAX + 1);
  if (rows.length > BULK_MAX) throw new UserError(`That would change more than ${BULK_MAX} records at once. Narrow the search or filters first.`);
  if (rows.length === 0) throw new UserError("No records match the current filters.");
  return rows.map((r) => String(r.id));
}

/** "3 records" / "1 record" */
export const plural = (n: number, word = "record") => `${n} ${word}${n === 1 ? "" : "s"}`;
