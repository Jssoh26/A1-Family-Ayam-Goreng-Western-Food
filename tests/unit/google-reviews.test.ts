import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: () => { throw new Error("no db in unit tests"); } }));

beforeAll(() => {
  process.env.DATABASE_URL ??= "postgres://x@localhost/x";
  process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 1).toString("base64");
  process.env.GOOGLE_PLACES_API_KEY = "test-key-not-real";
});

const sample = {
  rating: 4.4, userRatingCount: 321, googleMapsUri: "https://maps.google.com/?cid=1",
  reviews: [
    { name: "places/P1/reviews/R1", rating: 5, text: { text: "Great chicken chop!", languageCode: "en" }, relativePublishTimeDescription: "2 weeks ago",
      authorAttribution: { displayName: "Alex", uri: "https://www.google.com/maps/contrib/1" }, publishTime: "2026-11-20T10:00:00Z", googleMapsUri: "https://maps.google.com/r1" },
    { name: "places/P1/reviews/R2", rating: 2, originalText: { text: "Slow today." }, authorAttribution: {} },
    { name: "places/P1/reviews/R3", rating: 4, text: { text: "   " } }, // empty text: dropped
    { rating: 5, text: { text: "no name" } }, // no resource name: dropped
  ],
};

describe("parsePlace", () => {
  it("keeps well-formed reviews with attribution and drops malformed ones", async () => {
    const { parsePlace } = await import("@/lib/google-reviews");
    const p = parsePlace("P1", sample)!;
    expect(p.rating).toBe(4.4);
    expect(p.userRatingCount).toBe(321);
    expect(p.reviews.map((r) => r.name)).toEqual(["places/P1/reviews/R1", "places/P1/reviews/R2"]);
    expect(p.reviews[0].author).toEqual({ name: "Alex", uri: "https://www.google.com/maps/contrib/1", photoUri: null });
    expect(p.reviews[1].text).toBe("Slow today.");
    expect(p.reviews[1].author.name).toBe("Google user");
    expect(parsePlace("P1", null)).toBeNull();
  });
});

describe("fetchPlaceReviews", () => {
  it("sends the key in a header (never the URL) with a field mask", async () => {
    const { fetchPlaceReviews } = await import("@/lib/google-reviews");
    const f = vi.fn(async () => new Response(JSON.stringify(sample), { status: 200 }));
    const r = await fetchPlaceReviews("ChIJabcdefghij", f as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/places\.googleapis\.com\/v1\/places\/ChIJabcdefghij\?/);
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key-not-real");
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toContain("reviews");
  });
  it("maps HTTP errors to codes", async () => {
    const { fetchPlaceReviews } = await import("@/lib/google-reviews");
    const call = (status: number) => fetchPlaceReviews("ChIJabcdefghij", (async () => new Response("{}", { status })) as unknown as typeof fetch);
    expect(await call(403)).toMatchObject({ ok: false, code: "auth" });
    expect(await call(429)).toMatchObject({ ok: false, code: "quota" });
    expect(await call(404)).toMatchObject({ ok: false, code: "not_found" });
    expect(await call(500)).toMatchObject({ ok: false, code: "bad_response" });
    expect(await fetchPlaceReviews(null)).toMatchObject({ ok: false, code: "no_place_id" });
    expect(await fetchPlaceReviews("bad id!")).toMatchObject({ ok: false, code: "not_found" });
  });
});
