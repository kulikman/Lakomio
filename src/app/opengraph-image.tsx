import { ImageResponse } from "next/og";

import { siteConfig } from "@/config/site";

import { BRAND_COLORS } from "@/config/brand";
export const runtime = "nodejs";
export const alt = siteConfig.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage(): Promise<ImageResponse> {
  return Promise.resolve(
    new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 82,
          background: BRAND_COLORS.vanilla,
          color: BRAND_COLORS.espresso,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{ color: BRAND_COLORS.cherry, fontSize: 34, fontWeight: 800, marginBottom: 30 }}
        >
          lakomio
        </div>
        <div
          style={{
            fontSize: 76,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: "-0.04em",
            maxWidth: 930,
          }}
        >
          Лучшие десерты рядом
        </div>
        <div style={{ color: BRAND_COLORS.cocoa, fontSize: 28, marginTop: 28 }}>
          От проверенных локальных кондитеров
        </div>
      </div>,
      { ...size }
    )
  );
}
