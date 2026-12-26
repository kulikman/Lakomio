import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

import { BRAND_COLORS } from "@/config/brand";
export const runtime = "nodejs";
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default async function Icon(): Promise<ImageResponse> {
  const mark = await readFile(path.join(process.cwd(), "public/brand/lakomio-mark.svg"), "utf8");
  const source = `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 9,
        background: BRAND_COLORS.vanilla,
      }}
    >
      <img src={source} width={22} height={27} alt="Lakomio" />
    </div>,
    { ...size }
  );
}
