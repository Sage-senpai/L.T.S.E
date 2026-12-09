import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 28,
          padding: "80px",
          background: "#09090b",
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          fontFamily: "monospace",
        }}
      >
        <div style={{ display: "flex", fontSize: 26, color: "#71717a" }}>
          // solana · read-only · no signature required
        </div>
        <div style={{ display: "flex", fontSize: 72, color: "#fafafa", letterSpacing: -2 }}>
          <span style={{ color: "#71717a" }}>$&nbsp;</span>
          scan&nbsp;
          <span style={{ color: "#34d399" }}>--wallet</span>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#a1a1aa", maxWidth: 820, lineHeight: 1.5 }}>
          LTSE reads every token&apos;s on-chain security and liquidity signals,
          live, and tells you what&apos;s actually worth a second look.
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 22, marginTop: 12 }}>
          <span style={{ color: "#34d399" }}>[OK]</span>
          <span style={{ color: "#f59e0b" }}>[WARN]</span>
          <span style={{ color: "#ef4444" }}>[CRIT]</span>
          <span style={{ color: "#71717a" }}>[N/A]</span>
        </div>
      </div>
    ),
    size
  );
}
