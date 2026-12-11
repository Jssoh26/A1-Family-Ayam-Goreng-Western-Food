import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

// File storage abstraction.
//  - local:    files under LOCAL_STORAGE_DIR (development / single server)
//  - supabase: a PRIVATE Supabase Storage bucket, accessed only from the
//              server with the service-role key (never sent to browsers).
// All files are served through app routes that enforce access control:
//   public menu images → /media/<path>   (only paths under "public/")
//   financial documents → /api/admin/documents/<id>/file (auth + permission)

const SAFE = /^(public|private)\/[a-z0-9/_-]+\.(jpg|jpeg|png|webp|pdf)$/;

export function assertSafePath(p: string) {
  if (!SAFE.test(p) || p.includes("..")) throw new Error("Unsafe storage path");
}

export async function putObject(p: string, body: Buffer, contentType: string): Promise<void> {
  assertSafePath(p);
  const e = env();
  if (e.STORAGE_DRIVER === "supabase") {
    const res = await fetch(`${e.SUPABASE_URL}/storage/v1/object/${e.SUPABASE_STORAGE_BUCKET}/${p}`, {
      method: "POST",
      headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${e.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": contentType, "x-upsert": "false" },
      body: new Uint8Array(body),
    });
    if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
    return;
  }
  const full = path.resolve(e.LOCAL_STORAGE_DIR, p);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body, { mode: 0o600 });
}

export async function getObject(p: string): Promise<Buffer | null> {
  assertSafePath(p);
  const e = env();
  if (e.STORAGE_DRIVER === "supabase") {
    const res = await fetch(`${e.SUPABASE_URL}/storage/v1/object/${e.SUPABASE_STORAGE_BUCKET}/${p}`, {
      headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${e.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw new Error(`Storage download failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  try {
    return await readFile(path.resolve(e.LOCAL_STORAGE_DIR, p));
  } catch {
    return null;
  }
}

export async function deleteObject(p: string): Promise<void> {
  assertSafePath(p);
  const e = env();
  if (e.STORAGE_DRIVER === "supabase") {
    await fetch(`${e.SUPABASE_URL}/storage/v1/object/${e.SUPABASE_STORAGE_BUCKET}`, {
      method: "DELETE",
      headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${e.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [p] }),
    });
    return;
  }
  await unlink(path.resolve(e.LOCAL_STORAGE_DIR, p)).catch(() => {});
}

// ---- Upload validation (magic bytes, not just the browser's MIME claim) ----
export const ALLOWED_UPLOADS = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
} as const;
export type AllowedMime = keyof typeof ALLOWED_UPLOADS;

export function sniffMime(buf: Buffer): AllowedMime | "image/webp" | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Returns the accepted MIME type, or an error message. */
export function validateUpload(buf: Buffer, declared: string, maxBytes: number, allowWebp = false): { mime: string } | { error: string } {
  if (buf.length === 0) return { error: "The file is empty." };
  if (buf.length > maxBytes) return { error: `The file is larger than ${Math.round(maxBytes / 1048576)} MB.` };
  const sniffed = sniffMime(buf);
  if (!sniffed || (sniffed === "image/webp" && !allowWebp)) return { error: "Only PDF, JPG and PNG files are accepted." };
  const normalizedDeclared = declared === "image/jpg" ? "image/jpeg" : declared;
  if (normalizedDeclared && normalizedDeclared !== "application/octet-stream" && normalizedDeclared !== sniffed) {
    return { error: "The file's contents don't match its type." };
  }
  if (sniffed === "application/pdf" && /\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(buf.toString("latin1"))) {
    return { error: "PDFs containing scripts or embedded files are not accepted." };
  }
  return { mime: sniffed };
}
