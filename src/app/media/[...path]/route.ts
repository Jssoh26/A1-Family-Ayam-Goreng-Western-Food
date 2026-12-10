import { getObject } from "@/lib/storage";

// Serves PUBLIC media only (menu photos, social images). Financial documents
// live under "private/" and are never reachable through this route.
const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const p = path.join("/");
  if (!/^public\/[a-z0-9/_-]+\.(jpg|jpeg|png|webp)$/.test(p) || p.includes("..")) return new Response("Not found", { status: 404 });
  const body = await getObject(p).catch(() => null);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": TYPES[p.split(".").pop()!] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable", // paths are content-addressed
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
