import { describe, expect, it } from "vitest";
import { pageWindow, pluralNoun } from "@/components/admin/list/Pagination";
import { BulkInput, likePattern, listState, pageInfo, spFromQs } from "@/lib/list";

describe("pageInfo", () => {
  it("numbers rows across pages (11–20 of 45 on page 2)", () => {
    expect(pageInfo(45, 2)).toMatchObject({ page: 2, pages: 5, from: 11, to: 20, total: 45 });
  });
  it("clamps the last page and handles empty lists", () => {
    expect(pageInfo(45, 5)).toMatchObject({ from: 41, to: 45 });
    expect(pageInfo(45, 99).page).toBe(5);
    expect(pageInfo(0, 1)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0 });
    expect(pageInfo(10, 1).pages).toBe(1); // 10 or fewer rows: one page, pagination hidden
  });
});

describe("listState", () => {
  it("accepts only whitelisted sort keys and sane pages", () => {
    expect(listState({ sort: "name", dir: "asc", page: "3", q: "  chop " }, ["name"])).toEqual({ page: 3, q: "chop", sort: "name", dir: "asc" });
    expect(listState({ sort: "drop table", page: "-1" }, ["name"])).toMatchObject({ page: 1, sort: null, dir: "desc" });
    expect(listState({ page: "1e9" }).page).toBe(1);
    expect(listState({ q: "x".repeat(200) }).q).toHaveLength(80);
  });
});

describe("likePattern", () => {
  it("escapes LIKE wildcards so search text is matched literally", () => {
    expect(likePattern("50%_off\\")).toBe("%50\\%\\_off\\\\%");
  });
});

describe("spFromQs / BulkInput", () => {
  it("parses the list query string back into params", () => {
    expect(spFromQs("q=chicken&status=draft")).toEqual({ q: "chicken", status: "draft" });
    expect(spFromQs(undefined)).toEqual({});
  });
  it("rejects malformed ids and oversized selections", () => {
    expect(() => BulkInput.parse({ op: "archive", ids: ["1; drop table"] })).toThrow();
    expect(() => BulkInput.parse({ op: "archive", ids: Array(501).fill("2b0d8d4e-8f0e-4f7a-9f2a-1c2d3e4f5a6b") })).toThrow();
    expect(BulkInput.parse({ op: "archive", all: true, qs: "q=a" }).all).toBe(true);
  });
});

describe("pageWindow", () => {
  it("shows first, last and neighbours with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 5)).toEqual([1, 2, "gap", 5]);
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("pluralises nouns", () => {
    expect(pluralNoun("entry", 2)).toBe("entries");
    expect(pluralNoun("day", 2)).toBe("days");
    expect(pluralNoun("sale", 1)).toBe("sale");
  });
});
