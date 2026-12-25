import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Folio — Free Private PDF to Kindle EPUB Converter";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          backgroundColor: "#FAF7F2",
          color: "#1C1917",
          fontFamily: "Georgia, serif",
          border: "12px solid #EFE8DC",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "14px",
                backgroundColor: "#9A3412",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FAF7F2",
                fontSize: "28px",
                fontWeight: 700,
              }}
            >
              F
            </div>
            <div
              style={{
                fontSize: "40px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#1C1917",
              }}
            >
              Folio
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 22px",
              borderRadius: "999px",
              backgroundColor: "#ECFDF5",
              border: "2px solid #A7F3D0",
              color: "#065F46",
              fontSize: "22px",
              fontFamily: "sans-serif",
              fontWeight: 600,
            }}
          >
            100% Private · Runs in Browser
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "68px",
              lineHeight: 1.12,
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: "#1C1917",
              maxWidth: "920px",
            }}
          >
            Turn any PDF into a clean Kindle book.
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              fontFamily: "sans-serif",
              color: "#57534E",
              maxWidth: "900px",
            }}
          >
            Free EPUB 3 converter for Amazon Send to Kindle and KDP — zero uploads, zero ads.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "18px",
            fontFamily: "sans-serif",
            fontSize: "22px",
            fontWeight: 600,
            color: "#9A3412",
          }}
        >
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "10px",
              backgroundColor: "#FBF1EA",
              border: "1px solid #F3D3BF",
            }}
          >
            Arabic (RTL) & English
          </div>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "10px",
              backgroundColor: "#FBF1EA",
              border: "1px solid #F3D3BF",
            }}
          >
            High-DPI Parallel OCR
          </div>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "10px",
              backgroundColor: "#FBF1EA",
              border: "1px solid #F3D3BF",
            }}
          >
            Batch & ZIP Support
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
