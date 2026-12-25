import { describe, expect, it } from "vitest";
import { resolveRegionalSupportMessage } from "../regionalSupport";

describe("resolveRegionalSupportMessage", () => {
  it("returns Egyptian Arabic for Africa/Cairo even with an English browser", () => {
    const msg = resolveRegionalSupportMessage({
      browserLanguages: ["en-US", "en"],
      timeZone: "Africa/Cairo",
    });
    expect(msg.code).toBe("ar-EG");
    expect(msg.dir).toBe("rtl");
  });

  it("returns Modern Standard Arabic for Asia/Riyadh", () => {
    const msg = resolveRegionalSupportMessage({
      browserLanguages: ["en-US"],
      timeZone: "Asia/Riyadh",
    });
    expect(msg.code).toBe("ar");
    expect(msg.dir).toBe("rtl");
  });

  it("matches browser languages across supported locales", () => {
    const cases: Array<[string, string, "ltr" | "rtl"]> = [
      ["fr-FR", "fr", "ltr"],
      ["de-DE", "de", "ltr"],
      ["es-MX", "es", "ltr"],
      ["pt-BR", "pt", "ltr"],
      ["tr-TR", "tr", "ltr"],
      ["ja-JP", "ja", "ltr"],
      ["zh-CN", "zh", "ltr"],
      ["hi-IN", "hi", "ltr"],
      ["ur-PK", "ur", "rtl"],
      ["fa-IR", "fa", "rtl"],
    ];

    for (const [browserLang, expectedCode, expectedDir] of cases) {
      const msg = resolveRegionalSupportMessage({
        browserLanguages: [browserLang],
        timeZone: "UTC",
      });
      expect(msg.code).toBe(expectedCode);
      expect(msg.dir).toBe(expectedDir);
    }
  });

  it("defaults to English for US timezone and en-US browser", () => {
    const msg = resolveRegionalSupportMessage({
      browserLanguages: ["en-US"],
      timeZone: "America/New_York",
    });
    expect(msg.code).toBe("en");
    expect(msg.dir).toBe("ltr");
  });

  it("respects explicit manual locale toggle over timezone", () => {
    const forcedEn = resolveRegionalSupportMessage({
      uiLocale: "en",
      userPickedLocale: true,
      browserLanguages: ["en-US"],
      timeZone: "Africa/Cairo",
    });
    expect(forcedEn.code).toBe("en");

    const forcedArEgypt = resolveRegionalSupportMessage({
      uiLocale: "ar",
      userPickedLocale: true,
      browserLanguages: ["en-US"],
      timeZone: "Africa/Cairo",
    });
    expect(forcedArEgypt.code).toBe("ar-EG");
    expect(forcedArEgypt.dir).toBe("rtl");
  });
});
