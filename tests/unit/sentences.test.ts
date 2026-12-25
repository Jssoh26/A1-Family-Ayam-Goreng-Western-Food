import { describe, expect, it } from "vitest";
import { splitSentences } from "@/components/site/Sentences";

describe("splitSentences", () => {
  it("splits a motto into its sentences and keeps the quote marks where they belong", () => {
    expect(splitSentences("“A Taste of the Good Old Days. Made for Today.”")).toEqual(["“A Taste of the Good Old Days.", "Made for Today.”"]);
    expect(splitSentences("Old-School Western. Heart of Singapore.")).toEqual(["Old-School Western.", "Heart of Singapore."]);
  });
  it("knows Chinese sentence marks", () => {
    expect(splitSentences("“旧日好滋味。为今天而做。”")).toEqual(["“旧日好滋味。", "为今天而做。”"]);
  });
  it("leaves one sentence, or text without any mark, in one piece", () => {
    expect(splitSentences("Made for Today")).toEqual(["Made for Today"]);
    expect(splitSentences("Really?!")).toEqual(["Really?!"]);
    expect(splitSentences("")).toEqual([]);
  });
  it("never loses a character", () => {
    for (const t of ["© 2026 A1 Family Ayam Goreng & Western Food. All rights reserved.", "One. Two! Three? Four", "“a.” “b.”"])
      expect(splitSentences(t).join("").replace(/\s/g, "")).toBe(t.replace(/\s/g, ""));
  });
});
