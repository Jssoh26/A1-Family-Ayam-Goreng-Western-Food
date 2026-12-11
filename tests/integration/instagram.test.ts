// Instagram sync against the local test database, with Instagram itself faked.
// Checks deduplication, image copying, removal handling and that errors keep data.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { deleteObject, getObject } from "@/lib/storage";
import { syncInstagramAccount } from "@/lib/instagram";

const ownerUrl = process.env.MIGRATION_DATABASE_URL!;
if (!ownerUrl || /supabase\.co/.test(ownerUrl) || /supabase\.co/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Integration tests must run against a local test database");
}
const owner = postgres(ownerUrl, { max: 2, onnotice: () => {} });
const tag = Math.random().toString(36).slice(2, 8);
const base = 9_000_000_000 + Math.floor(Math.random() * 1_000_000) * 10;
const ids = [base + 1, base + 2, base + 3].map(String);
let accountId: string;

const media = (id: string, likes: number, extra: Record<string, unknown> = {}) => ({
  id, media_type: "IMAGE", permalink: `https://www.instagram.com/p/IT${id}/`, timestamp: `2026-12-0${ids.indexOf(id) + 1}T04:00:00+0000`,
  media_url: `https://scontent.cdninstagram.com/${id}.jpg`, caption: `Test post ${id}`, like_count: likes, comments_count: 1, ...extra,
});
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);

function fakeInstagram(list: unknown[] | { error: number }) {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith("https://graph.instagram.com/me/media")) {
      if (!Array.isArray(list)) return new Response(JSON.stringify({ error: { code: list.error, message: "x" } }), { status: 400 });
      return new Response(JSON.stringify({ data: list, paging: {} }), { status: 200 });
    }
    if (url.startsWith("https://scontent.cdninstagram.com/")) return new Response(new Uint8Array(jpeg), { status: 200 });
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;
}

beforeAll(async () => {
  [{ id: accountId }] = await owner`insert into app.instagram_accounts (username, token_ciphertext, token_refreshed_at, is_active)
                                     values (${`it_${tag}`}, ${encrypt("t".repeat(40))}, now(), false) returning id`;
});
afterAll(async () => {
  for (const id of ids) await deleteObject(`public/instagram/${id}.jpg`);
  await owner`delete from app.instagram_accounts where id = ${accountId}`;
  await owner.end();
  await db().end();
});

describe("Instagram sync", () => {
  it("stores posts once, copies their images and records success", async () => {
    const r = await syncInstagramAccount(accountId, fakeInstagram([media(ids[0], 10), media(ids[1], 5),
      media(ids[2], 7, { media_type: "VIDEO", media_url: "https://scontent.cdninstagram.com/v.mp4", thumbnail_url: `https://scontent.cdninstagram.com/${ids[2]}.jpg` })]));
    expect(r).toMatchObject({ ok: true, data: { fetched: 3, added: 3, updated: 0, removed: 0, images: 3 } });
    const rows = await owner`select ig_media_id, image_path, like_count, shortcode from app.instagram_posts where account_id = ${accountId} order by ig_media_id`;
    expect(rows.map((x) => x.image_path)).toEqual(ids.map((id) => `public/instagram/${id}.jpg`));
    expect(rows[0].shortcode).toBe(`IT${ids[0]}`);
    expect(await getObject(`public/instagram/${ids[0]}.jpg`)).not.toBeNull();
    const [a] = await owner`select last_success_at, last_error from app.instagram_accounts where id = ${accountId}`;
    expect(a.last_success_at).not.toBeNull();
    expect(a.last_error).toBeNull();
  });

  it("updates counts without duplicating, and marks a deleted post as removed and deletes its image", async () => {
    const r = await syncInstagramAccount(accountId, fakeInstagram([media(ids[0], 99), media(ids[2], 7, { media_type: "VIDEO", thumbnail_url: `https://scontent.cdninstagram.com/${ids[2]}.jpg` })]));
    expect(r).toMatchObject({ ok: true, data: { added: 0, updated: 2, removed: 1 } });
    const rows = await owner`select ig_media_id, like_count, removed_at, image_path from app.instagram_posts where account_id = ${accountId} order by ig_media_id`;
    expect(rows).toHaveLength(3);
    expect(rows[0].like_count).toBe(99);
    expect(rows[1].removed_at).not.toBeNull();
    expect(rows[1].image_path).toBeNull();
    expect(await getObject(`public/instagram/${ids[1]}.jpg`)).toBeNull();
  });

  it("keeps existing posts when the token has expired, and records the error", async () => {
    const r = await syncInstagramAccount(accountId, fakeInstagram({ error: 190 }));
    expect(r).toMatchObject({ ok: false, code: "token_expired" });
    const [{ n }] = await owner`select count(*)::int as n from app.instagram_posts where account_id = ${accountId} and removed_at is null`;
    expect(n).toBe(2);
    const [a] = await owner`select last_error_code from app.instagram_accounts where id = ${accountId}`;
    expect(a.last_error_code).toBe("token_expired");
  });

  it("never treats an empty response as 'everything was deleted'", async () => {
    const r = await syncInstagramAccount(accountId, fakeInstagram([]));
    expect(r).toMatchObject({ ok: true, data: { removed: 0 } });
    const [{ n }] = await owner`select count(*)::int as n from app.instagram_posts where account_id = ${accountId} and removed_at is null`;
    expect(n).toBe(2);
  });
});
