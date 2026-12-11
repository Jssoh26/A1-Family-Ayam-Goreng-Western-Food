import "server-only";
import { randomUUID } from "node:crypto";
import { putObject, validateUpload } from "./storage";
import { UserError } from "./safe-action";

/** Max size for website photos and logos. Vercel caps a request body at 4.5 MB. */
export const PUBLIC_IMAGE_MAX = 4 * 1048576;

/**
 * Validates an optional uploaded image (magic bytes, size) and stores it under
 * public/<folder>/ with a random name. Returns null when no file was chosen.
 */
export async function storePublicImage(file: FormDataEntryValue | null, folder: "journey" | "press"): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type, PUBLIC_IMAGE_MAX, true);
  if ("error" in v) throw new UserError(v.error);
  if (v.mime === "application/pdf") throw new UserError("Upload a JPG, PNG or WebP image.");
  const ext = v.mime === "image/png" ? "png" : v.mime === "image/webp" ? "webp" : "jpg";
  const path = `public/${folder}/${randomUUID()}.${ext}`;
  await putObject(path, buf, v.mime);
  return path;
}
