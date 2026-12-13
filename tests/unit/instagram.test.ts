import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: () => { throw new Error("no db in unit tests"); } }));

beforeAll(() => {
  process.env.DATABASE_URL ??= "postgres://x@localhost/x";
  process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 1).toString("base64");
});

const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id, media_type: "IMAGE", permalink: `https://www.instagram.com/p/C16Lj-AhIlm${id}/`, timestamp: "2024-01-05T08:30:00+0000",
  media_url: "https://scontent.cdninstagram.com/v/a.jpg", caption: "Chicken chop!", like_count: 42, comments_count: 3, ...extra,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("parseMedia / shortcodeFrom", () => {
  it("parses a post, uses the thumbnail for videos and keeps real counts only", async () => {
    const { parseMedia, shortcodeFrom } = await import("@/lib/instagram");
    expect(shortcodeFrom("https://www.instagram.com/p/C16Lj-AhIlm/")).toBe("C16Lj-AhIlm");
    expect(shortcodeFrom("https://www.instagram.com/reel/ABCDE123/")).toBe("ABCDE123");
    expect(shortcodeFrom("https://example.com/p/ABCDE123/")).toBeNull();
    const img = parseMedia(post("1"))!;
    expect(img).toMatchObject({ id: "1", mediaType: "IMAGE", likeCount: 42, commentsCount: 3, caption: "Chicken chop!", postedAt: "2024-01-05T08:30:00.000Z" });
    const vid = parseMedia(post("2", { media_type: "VIDEO", media_url: "https://x.cdninstagram.com/v.mp4", thumbnail_url: "https://x.cdninstagram.com/t.jpg", like_count: undefined }))!;
    expect(vid.imageUrl).toBe("https://x.cdninstagram.com/t.jpg");
    expect(vid.likeCount).toBeNull(); // not reported → not invented
    expect(parseMedia(post("abc"))).toBeNull(); // non-numeric id
    expect(parseMedia(post("3", { permalink: "https://evil.example/p/x/" }))).toBeNull();
    expect(parseMedia(post("4", { media_type: "STORY" }))).toBeNull();
  });
});

describe("classifyError / isInstagramCdn", () => {
  it("maps Graph errors and only trusts Instagram's CDN hosts", async () => {
    const { classifyError, isInstagramCdn } = await import("@/lib/instagram");
    expect(classifyError(400, { error: { code: 190 } })).toBe("token_expired");
    expect(classifyError(400, { error: { code: 4 } })).toBe("rate_limited");
    expect(classifyError(429, null)).toBe("rate_limited");
    expect(classifyError(400, { error: { code: 10 } })).toBe("permission");
    expect(classifyError(500, null)).toBe("bad_response");
    expect(isInstagramCdn("https://scontent-sin6-1.cdninstagram.com/a.jpg")).toBe(true);
    expect(isInstagramCdn("https://scontent.xx.fbcdn.net/a.jpg")).toBe(true);
    expect(isInstagramCdn("https://cdninstagram.com.evil.example/a.jpg")).toBe(false);
    expect(isInstagramCdn("http://scontent.cdninstagram.com/a.jpg")).toBe(false);
    expect(isInstagramCdn("https://169.254.169.254/latest")).toBe(false);
  });
});

describe("fetchRecentMedia", () => {
  it("follows API pagination, stops at the cap and marks a complete fetch", async () => {
    const { fetchRecentMedia, IG_BASE, MAX_POSTS_PER_ACCOUNT } = await import("@/lib/instagram");
    const page = (from: number, n: number, next?: string) => json({ data: Array.from({ length: n }, (_, i) => post(String(from + i))), paging: next ? { next } : {} });
    const calls: string[] = [];
    const f = vi.fn(async (url: string) => {
      calls.push(url);
      return calls.length === 1 ? page(1, 25, `${IG_BASE}/me/media?after=a`) : calls.length === 2 ? page(26, 25, `${IG_BASE}/me/media?after=b`) : page(51, 25);
    }) as unknown as typeof fetch;
    const r = await fetchRecentMedia("tok-123456789012345678901", f);
    expect(r.ok && r.data.media.length).toBe(MAX_POSTS_PER_ACCOUNT);
    expect(r.ok && r.data.complete).toBe(false);
    expect(calls).toHaveLength(2);

    const short = vi.fn(async () => page(1, 3)) as unknown as typeof fetch;
    const r2 = await fetchRecentMedia("tok-123456789012345678901", short);
    expect(r2.ok && r2.data).toMatchObject({ complete: true });
  });

  it("never follows a pagination link to another host", async () => {
    const { fetchRecentMedia } = await import("@/lib/instagram");
    const f = vi.fn(async () => json({ data: [post("1")], paging: { next: "https://evil.example/steal" } })) as unknown as typeof fetch;
    const r = await fetchRecentMedia("tok-123456789012345678901", f);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.ok && r.data.media).toHaveLength(1);
  });

  it("returns an error code (keeping existing data is the caller's job) on expiry, rate limit and network failure", async () => {
    const { fetchRecentMedia } = await import("@/lib/instagram");
    const expired = await fetchRecentMedia("t".repeat(30), (async () => json({ error: { code: 190, message: "expired" } }, 400)) as unknown as typeof fetch);
    expect(expired).toMatchObject({ ok: false, code: "token_expired" });
    const limited = await fetchRecentMedia("t".repeat(30), (async () => json({ error: { code: 4 } }, 400)) as unknown as typeof fetch);
    expect(limited).toMatchObject({ ok: false, code: "rate_limited" });
    const net = await fetchRecentMedia("t".repeat(30), (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch);
    expect(net).toMatchObject({ ok: false, code: "network" });
    expect(JSON.stringify(net)).not.toContain("t".repeat(30)); // the token never appears in results
  });
});

describe("whoAmI", () => {
  it("returns the lower-cased username for token checks", async () => {
    const { whoAmI } = await import("@/lib/instagram");
    const r = await whoAmI("t".repeat(30), (async () => json({ user_id: "1784", username: "A1FamilyBistro" })) as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, data: { userId: "1784", username: "a1familybistro" } });
  });
});

describe("video playback data", () => {
  const raw = { id: "17900000000000001", media_type: "VIDEO", media_product_type: "REELS", permalink: "https://www.instagram.com/reel/ABCDEFG/",
    timestamp: "2026-12-01T10:00:00+0000", thumbnail_url: "https://scontent-sin6-1.cdninstagram.com/t.jpg", media_url: "https://scontent-sin6-1.cdninstagram.com/v.mp4?oe=6B201939" };

  it("keeps the video file only for videos, and only from Instagram's CDN", async () => {
    const { parseMedia } = await import("@/lib/instagram");
    const m = parseMedia(raw)!;
    expect(m.videoUrl).toBe(raw.media_url);
    expect(m.productType).toBe("REELS");
    expect(m.imageUrl).toBe(raw.thumbnail_url);
    expect(parseMedia({ ...raw, media_url: "https://evil.example.com/v.mp4" })!.videoUrl).toBeNull();
    expect(parseMedia({ ...raw, media_type: "IMAGE", media_url: "https://scontent-sin6-1.cdninstagram.com/i.jpg" })!.videoUrl).toBeNull();
  });

  it("treats a signed link as usable only until shortly before it expires", async () => {
    const { videoUrlUsable } = await import("@/lib/instagram");
    const expiry = new Date(0x6b201939 * 1000);
    const url = raw.media_url;
    expect(videoUrlUsable(url, null, new Date(expiry.getTime() - 3 * 3600_000))).toBe(true);
    expect(videoUrlUsable(url, null, new Date(expiry.getTime() - 3600_000))).toBe(false); // inside the 2-hour margin
    expect(videoUrlUsable("https://scontent-sin6-1.cdninstagram.com/v.mp4", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-01T10:00:00Z"))).toBe(true);
    expect(videoUrlUsable("https://scontent-sin6-1.cdninstagram.com/v.mp4", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-02T10:00:00Z"))).toBe(false);
    expect(videoUrlUsable("https://evil.example.com/v.mp4?oe=FFFFFFFF", null)).toBe(false);
    expect(videoUrlUsable(null, null)).toBe(false);
  });

  it("reads the featured-posts setting safely", async () => {
    const { featuredCodes } = await import("@/lib/instagram");
    expect(featuredCodes(["C16Lj-AhIlm", "C16Lj-AhIlm", "bad code!", 5, "DAbc123"])).toEqual(["C16Lj-AhIlm", "DAbc123"]);
    expect(featuredCodes("nope")).toEqual([]);
    expect(featuredCodes(Array.from({ length: 10 }, (_, i) => `CODE${i}xx`))).toHaveLength(6);
  });
});
