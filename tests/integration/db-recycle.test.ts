// db() replaces a client that has sat idle longer than DB_IDLE_RECYCLE_MS
// (dead sockets after a serverless pause), and keeps it otherwise.
import { afterEach, describe, expect, it, vi } from "vitest";
import { db, DB_IDLE_RECYCLE_MS } from "@/lib/db";

afterEach(() => vi.restoreAllMocks());

describe("db() idle recycling", () => {
  it("reuses the client while in use and replaces it after an idle gap", async () => {
    const first = db();
    await first`select 1`;
    expect(db()).toBe(first);

    const later = Date.now() + DB_IDLE_RECYCLE_MS + 1_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    const second = db();
    expect(second).not.toBe(first);
    const [row] = await second`select 2 as n`;
    expect(Number(row.n)).toBe(2);
    expect(db()).toBe(second);
  });

  it("lets a query already running on the old client finish", async () => {
    const old = db();
    const running = old`select pg_sleep(0.3), 'done' as s`;
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + DB_IDLE_RECYCLE_MS + 1_000);
    const fresh = db();
    expect(fresh).not.toBe(old);
    const [row] = await running;
    expect(row.s).toBe("done");
  });
});
