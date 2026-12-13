import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const alt = "A1 Family Ayam Goreng & Western Food — A Taste of the Good Old Days. Made for Today.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const logo = await readFile(path.join(process.cwd(), "public/brand/a1-family-ayam-goreng-logo.png"));
  const src = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#1d1a16", padding: 70, gap: 60 }}>
        <img src={src} width={420} height={420} style={{ borderRadius: 40, border: "8px solid #ffd23f" }} alt="" />
        <div style={{ display: "flex", flexDirection: "column", color: "#fff8ea", flex: 1 }}>
          <div style={{ fontSize: 28, color: "#ffd23f", letterSpacing: 4, textTransform: "uppercase" }}>Old-School Western · Heart of Singapore</div>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, marginTop: 20 }}>A1 Family Ayam Goreng &amp; Western Food</div>
          <div style={{ fontSize: 36, marginTop: 28, fontStyle: "italic", color: "#fbecc9" }}>A Taste of the Good Old Days. Made for Today.</div>
        </div>
      </div>
    ),
    size,
  );
}
