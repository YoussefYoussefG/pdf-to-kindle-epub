import { describe, expect, it } from "vitest";
import {
  analyzeTextQuality,
  binarizeImageDataPixels,
  buildKindleEpubZip,
  decodePdfGlyphName,
  detectLanguageAndDirection,
  escapeXml,
  inferFontStyles,
  isImageDataMostlyBlank,
  mergeAdjacentSpans,
  normalizeArabicText,
  parsePdfFontGlyphTables,
  processPdfToChapters,
  renderSpansToXhtml,
  splitPageIntoColumns,
  wrapArabicBidiSegments,
  type ConversionOptions,
  type ExtractedPage,
  type ExtractedPdfData,
  type RawTextItem,
} from "../pdfToKindleEpub";

const DEFAULT_OPTS: ConversionOptions = {
  stripHeadersFooters: true,
  smartReflow: true,
  autoChapters: true,
  includeCover: false,
};

function makeItem(overrides: Partial<RawTextItem> & { str: string }): RawTextItem {
  const fontSize = overrides.fontSize ?? 12;
  return {
    x: 72,
    y: 700,
    width: overrides.width ?? Math.max(12, overrides.str.length * fontSize * 0.5),
    height: overrides.height ?? fontSize,
    fontSize,
    fontName: "Helvetica",
    isBold: false,
    isItalic: false,
    isCode: false,
    hasEOL: true,
    dir: "ltr",
    ...overrides,
  };
}

function makeExtracted(
  pages: ExtractedPage[],
  overrides?: Partial<ExtractedPdfData>
): ExtractedPdfData {
  return {
    fileName: "test.pdf",
    fileSize: 4096,
    pageCount: pages.length,
    pages,
    suggestedTitle: "Test Book",
    suggestedAuthor: "Test Author",
    suggestedLanguage: "en",
    direction: "ltr",
    textQuality: {
      status: "ok",
      reasonCode: "ok",
      readableChars: 500,
      suspiciousRatio: 0,
      corruptedPages: [],
    },
    extractedCover: null,
    ...overrides,
  };
}

describe("cross-page header and footer detection", () => {
  it("strips repeated running headers/footers at the same rounded y across 3+ pages while preserving unique top lines", () => {
    const pages: ExtractedPage[] = [1, 2, 3].map((pageNumber) => ({
      pageNumber,
      width: 612,
      height: 792,
      items: [
        // Repeated header at y=755 (digit normalized)
        makeItem({ str: `Book Title — Chapter ${pageNumber}`, x: 72, y: 755, fontSize: 10 }),
        // Unique body line near the top (inside 8% margin!) on page 1 ONLY — MUST be preserved
        ...(pageNumber === 1
          ? [makeItem({ str: "Epigraph: First lines matter.", x: 72, y: 735, fontSize: 12 })]
          : []),
        makeItem({
          str:
            pageNumber === 1
              ? "Opening chapter introduces clean reflowable typography."
              : pageNumber === 2
              ? "Middle pages discuss semantic markup and reading order."
              : "Closing remarks summarize strict Amazon EPUB compliance.",
          x: 72,
          y: 660,
          fontSize: 12,
        }),
        // Repeated footer pattern "Page X" at y=36
        makeItem({ str: `Page ${pageNumber}`, x: 280, y: 36, fontSize: 10 }),
      ],
    }));

    const book = processPdfToChapters(makeExtracted(pages), DEFAULT_OPTS);
    const allText = book.chapters
      .flatMap((c) => c.blocks.map((b) => b.text))
      .join("\n");

    expect(book.stats.strippedLinesCount).toBe(6); // 3 headers + 3 footers
    expect(allText).not.toContain("Book Title — Chapter");
    expect(allText).not.toMatch(/Page\s+[123]/);
    expect(allText).toContain("Epigraph: First lines matter.");
    expect(allText).toContain("Middle pages discuss semantic markup");
  });

  it("keeps standalone page numbers stripped at top/bottom even on a 2-page PDF", () => {
    const pages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "Opening paragraph on page one.", x: 72, y: 650 }),
          makeItem({ str: "- 1 -", x: 290, y: 40, fontSize: 10 }),
        ],
      },
      {
        pageNumber: 2,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "2", x: 300, y: 760, fontSize: 10 }),
          makeItem({ str: "Closing paragraph on page two.", x: 72, y: 650 }),
        ],
      },
    ];

    const book = processPdfToChapters(makeExtracted(pages), DEFAULT_OPTS);
    const allText = book.chapters
      .flatMap((c) => c.blocks.map((b) => b.text))
      .join("\n");

    expect(book.stats.strippedLinesCount).toBe(2);
    expect(allText).not.toContain("- 1 -");
    expect(allText).toContain("Opening paragraph on page one.");
    expect(allText).toContain("Closing paragraph on page two.");
  });
});

describe("inline formatting, span merging, XML escaping, blockquotes and lists", () => {
  it("infers bold, italic, and monospace styles from font metadata", () => {
    expect(inferFontStyles("g_d0_f1", "Courier New", { isMonospace: true }).code).toBe(true);
    expect(inferFontStyles("Times-BoldItalic").bold).toBe(true);
    expect(inferFontStyles("Times-BoldItalic").italic).toBe(true);
    expect(inferFontStyles("g_d0_f2", "sans-serif", { bold: true }).bold).toBe(true);
  });

  it("merges adjacent identically-styled spans across whitespace and escapes XML entities", () => {
    const spans = mergeAdjacentSpans([
      { text: "word1", italic: true },
      { text: " " },
      { text: "word2", italic: true },
      { text: " " },
      { text: "A & B <C>", bold: true },
      { text: " " },
      { text: "fn(x) > 0", code: true },
    ]);

    const xhtml = renderSpansToXhtml(spans, false);
    expect(xhtml).toBe(
      "<em>word1 word2</em> <strong>A &amp; B &lt;C&gt;</strong> <code>fn(x) &gt; 0</code>"
    );
    expect(xhtml).not.toContain("</em> <em>");
    expect(escapeXml(`"quoted" 'single'\x00`)).toBe("&quot;quoted&quot; &apos;single&apos;");
  });

  it("wraps consecutive significantly indented lines in blockquote and parses ul/ol lists", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "Lead paragraph text runs across the main margin here.", x: 72, y: 700, width: 450 }),
        makeItem({ str: "Second body line stays aligned at the left margin.", x: 72, y: 684, width: 440 }),
        makeItem({ str: "A classic quote indented well past the main margin", x: 112, y: 650, width: 320, isItalic: true }),
        makeItem({ str: "continues smoothly onto a second quoted line.", x: 112, y: 634, width: 300, isItalic: true }),
        makeItem({ str: "• First bullet item with detail", x: 72, y: 600, width: 220 }),
        makeItem({ str: "• Second bullet item", x: 72, y: 584, width: 160 }),
        makeItem({ str: "1. First numbered step", x: 72, y: 554, width: 180 }),
        makeItem({ str: "2. Second numbered step", x: 72, y: 538, width: 190 }),
      ],
    };

    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const types = book.chapters[0].blocks.map((b) => b.type);

    expect(types).toContain("blockquote");
    expect(types).toContain("ul");
    expect(types).toContain("ol");

    const ul = book.chapters[0].blocks.find((b) => b.type === "ul");
    const ol = book.chapters[0].blocks.find((b) => b.type === "ol");
    expect(ul && ul.type === "ul" ? ul.items.map((i) => i.text) : []).toEqual([
      "First bullet item with detail",
      "Second bullet item",
    ]);
    expect(ol && ol.type === "ol" ? ol.items.map((i) => i.text) : []).toEqual([
      "First numbered step",
      "Second numbered step",
    ]);
  });
});

describe("two-column layout splitting and smart paragraph reflow", () => {
  it("reads Column 1 top-to-bottom before Column 2 for LTR pages while preserving spanning headings", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        // Spanning full-width heading
        makeItem({ str: "Annual Science Digest", x: 120, y: 740, width: 370, fontSize: 22, isBold: true }),
        // Left column (x=60..260)
        makeItem({ str: "Left one alpha beta.", x: 60, y: 690, width: 180 }),
        makeItem({ str: "Left two gamma delta.", x: 60, y: 672, width: 180 }),
        makeItem({ str: "Left three epsilon.", x: 60, y: 654, width: 160 }),
        makeItem({ str: "Left four zeta eta.", x: 60, y: 636, width: 160 }),
        // Right column (x=340..540) — clear 80pt central gutter!
        makeItem({ str: "Right one theta iota.", x: 340, y: 690, width: 180 }),
        makeItem({ str: "Right two kappa lambda.", x: 340, y: 672, width: 180 }),
        makeItem({ str: "Right three mu nu.", x: 340, y: 654, width: 160 }),
        makeItem({ str: "Right four xi omicron.", x: 340, y: 636, width: 160 }),
      ],
    };

    const groups = splitPageIntoColumns(page, false);
    expect(groups.some((g) => g.columnCount === 2)).toBe(true);

    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    expect(book.stats.columnsDetectedPages).toBe(1);
    const flatText = book.chapters
      .flatMap((c) => c.blocks.map((b) => b.text))
      .join(" ");

    const leftIdx = flatText.indexOf("Left one");
    const leftEndIdx = flatText.indexOf("Left four");
    const rightIdx = flatText.indexOf("Right one");
    expect(flatText.indexOf("Annual Science Digest")).toBeLessThan(leftIdx);
    expect(leftEndIdx).toBeGreaterThan(leftIdx);
    expect(rightIdx).toBeGreaterThan(leftEndIdx);
  });

  it("reverses column reading order (right column first) for RTL Arabic pages", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        // Left column (second in Arabic reading order)
        makeItem({ str: "العمود الثاني السطر الأول.", x: 60, y: 690, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الثاني السطر الثاني.", x: 60, y: 670, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الثاني السطر الثالث.", x: 60, y: 650, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الثاني السطر الرابع.", x: 60, y: 630, width: 190, dir: "rtl" }),
        // Right column (FIRST in Arabic reading order)
        makeItem({ str: "العمود الأول السطر الأول.", x: 350, y: 690, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الأول السطر الثاني.", x: 350, y: 670, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الأول السطر الثالث.", x: 350, y: 650, width: 190, dir: "rtl" }),
        makeItem({ str: "العمود الأول السطر الرابع.", x: 350, y: 630, width: 190, dir: "rtl" }),
      ],
    };

    const book = processPdfToChapters(
      makeExtracted([page], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const flatText = book.chapters
      .flatMap((c) => c.blocks.map((b) => b.text))
      .join(" ");

    expect(flatText.indexOf("العمود الأول")).toBeLessThan(
      flatText.indexOf("العمود الثاني")
    );
  });

  it("splits paragraphs on >1.35x vertical gap, <80% short terminal line, and first-line indent", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        // Normal wrapped line (full width 420pt) -> merged with line 2
        makeItem({ str: "Line one fills the full column width easily and wraps onto", x: 72, y: 700, width: 420 }),
        makeItem({ str: "the second line ending short.", x: 72, y: 684, width: 180 }), // <80% + terminal period => BREAK!
        // Third line starts new paragraph, then big vertical gap (26pt > 16*1.35=21.6pt) => BREAK!
        makeItem({ str: "Paragraph two starts cleanly and runs wide across page.", x: 72, y: 668, width: 420 }),
        makeItem({ str: "Paragraph three follows a larger vertical gap.", x: 72, y: 642, width: 420 }),
        // Line 5 has first-line indent (88 > 72 + 12*0.85) => BREAK!
        makeItem({ str: "Paragraph four starts with a first-line indent.", x: 88, y: 626, width: 400 }),
      ],
    };

    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const paragraphs = book.chapters[0].blocks.filter((b) => b.type === "p");
    expect(paragraphs.length).toBe(4);
    expect(paragraphs[0].text).toContain("wraps onto the second line ending short.");
  });
});

describe("Arabic NFKC normalization, Bidi isolation, quality guard, and OCR binarization", () => {
  it("normalizes Arabic presentation forms and wraps embedded English/numbers/URLs in <bdi dir='ltr'>", async () => {
    expect(normalizeArabicText("ﻻ ﺗﻘﻠﻖ\u200F")).toBe("لا تقلق");

    const sample = "زُر https://example.com أو اقرأ Next.js 2026 اليوم!";
    const segs = wrapArabicBidiSegments(sample);
    expect(segs.some((s) => s.isLtr && s.text === "https://example.com")).toBe(true);
    expect(segs.some((s) => s.isLtr && s.text === "Next.js 2026")).toBe(true);

    const rendered = renderSpansToXhtml([{ text: "ﻻ تدعم Next.js & 2026." }], true);
    expect(rendered).toContain('<bdi dir="ltr">Next.js</bdi>');
    expect(rendered).toContain("&amp;");
    expect(rendered).toContain('<bdi dir="ltr">2026</bdi>');

    // Verify full EPUB 3 XHTML packaging includes <bdi dir="ltr"> and RTL spine
    const arabicPage: ExtractedPage = {
      pageNumber: 1,
      width: 595,
      height: 842,
      items: [
        makeItem({ str: "الفصل الأول: ﻻ تستسلم", x: 200, y: 720, width: 280, fontSize: 22, isBold: true, dir: "rtl" }),
        makeItem({ str: "على كيندل.", x: 120, y: 660, width: 65, dir: "rtl" }),
        makeItem({ str: "https://example.com", x: 190, y: 660, width: 120, dir: "ltr" }),
        makeItem({ str: "افتح الرابط", x: 320, y: 660, width: 70, dir: "rtl" }),
      ],
    };

    const book = processPdfToChapters(
      makeExtracted([arabicPage], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const zip = buildKindleEpubZip(
      book,
      { title: "كتاب تجريبي", author: "كاتب", language: "ar" },
      null
    );
    const ch1 = await zip.file("OEBPS/chapter-001.xhtml")!.async("string");
    const opf = await zip.file("OEBPS/content.opf")!.async("string");

    expect(ch1).toContain('dir="rtl"');
    expect(ch1).toContain("لا تستسلم");
    expect(ch1).toContain('<bdi dir="ltr">https://example.com</bdi>');
    expect(opf).toContain('page-progression-direction="rtl"');
  });

  it("flags scanned and corrupted encodings accurately and binarizes OCR pixels to pure black/white", () => {
    const scannedReport = analyzeTextQuality([
      { pageNumber: 1, width: 600, height: 800, items: [] },
    ]);
    expect(scannedReport.status).toBe("scanned");
    expect(scannedReport.reasonCode).toBe("scanned");

    const puaReport = analyzeTextQuality([
      {
        pageNumber: 1,
        width: 600,
        height: 800,
        items: [makeItem({ str: "\uE001\uE002\uE003\uFFFD\uFFFD\uE004\uE005" })],
      },
    ]);
    expect(puaReport.status).toBe("corrupted_encoding");
    expect(puaReport.reasonCode).toBe("pua_or_replacement");

    // 4-pixel RGBA image: 2 dark gray text pixels, 2 light off-white background pixels
    const pixels = new Uint8ClampedArray([
      45, 50, 55, 255,
      60, 62, 65, 255,
      210, 212, 215, 255,
      235, 238, 240, 255,
    ]);
    const threshold = binarizeImageDataPixels(pixels);
    expect(threshold).toBeGreaterThanOrEqual(40);
    expect(threshold).toBeLessThanOrEqual(220);
    expect(Array.from(pixels.slice(0, 4))).toEqual([0, 0, 0, 255]);
    expect(Array.from(pixels.slice(12, 16))).toEqual([255, 255, 255, 255]);
  });

  it("detects Arabic ligature-to-ASCII collision corruption (InDesign/custom Arabic fonts)", () => {
    const corruptedPage: ExtractedPage = {
      pageNumber: 1,
      width: 600,
      height: 800,
      items: [
        makeItem({ str: "تصميم قديم 9", y: 740, dir: "rtl" }),
        makeItem({ str: "نبذة", y: 715, dir: "rtl" }),
        makeItem({ str: "ت58 ز 4 563 يسيا ماكورماك كواحدة من أجرأ", y: 690, dir: "rtl" }),
        makeItem({ str: "I B الـصوات الـFعاDة CA حقل", y: 665, dir: "rtl" }),
        makeItem({ str: "الفلسفة القارية وأخSقيات الـQيوان والنظرية النقدية، A وK", y: 640, dir: "rtl" }),
        makeItem({ str: "I فيلسوفة وYتبة 3 أس8الية الـصل ارتبط مسارها", y: 615, dir: "rtl" }),
        makeItem({ str: "I B ا Y J د^ بتدريس الفلسفة القارية CA جامعة", y: 590, dir: "rtl" }),
        makeItem({ str: "B أh5 ليا BA راسك f5e دينة Yم58 يدجال58 يطانية، إ` جانب حضورها الفاعل داخل I دوا4 النشاط AI البيx", y: 565, dir: "rtl" }),
      ],
    };

    const report = analyzeTextQuality([corruptedPage]);
    expect(report.status).toBe("corrupted_encoding");
    expect(report.reasonCode).toBe("arabic_ligature_ascii_collision");
    expect(report.corruptedPages).toContain(1);
  });

  it("does NOT falsely flag clean bilingual Arabic + English prose with URLs and numbers", () => {
    const cleanBilingualPage: ExtractedPage = {
      pageNumber: 1,
      width: 600,
      height: 800,
      items: [
        makeItem({
          str: "يدعم التطبيق أيضًا الكلمات الإنجليزية والأرقام داخل الجملة العربية مثل Next.js 2026 و API و AI عبر https://example.com بصورة واضحة",
          y: 700,
          dir: "rtl",
        }),
        makeItem({
          str: "تم بناء معيار EPUB 3 ليعمل بكفاءة مع أجهزة Kindle وتطبيقات القراءة الحديثة في عام 2026م دون أي تشويه للنص.",
          y: 675,
          dir: "rtl",
        }),
      ],
    };

    const report = analyzeTextQuality([cleanBilingualPage]);
    expect(report.status).toBe("ok");
    expect(report.reasonCode).toBe("ok");
    expect(report.corruptedPages).toEqual([]);
  });
});

describe("PDF /Differences glyph-name decoding (Apple Pages / AdobeNaskh Arabic exports)", () => {
  it("decodes Adobe glyph names, ligatures, and i'jam CCMP marks", () => {
    expect(decodePdfGlyphName("uni062A")).toEqual({ type: "text", text: "\u062A" });
    expect(decodePdfGlyphName("uni0644.i")).toEqual({ type: "text", text: "\u0644" });
    expect(decodePdfGlyphName("u06440627")).toEqual({ type: "text", text: "\u0644\u0627" });
    expect(decodePdfGlyphName("u064906BA.f")).toEqual({ type: "text", text: "\u0649\u06BA" });
    expect(decodePdfGlyphName("period.ar")).toEqual({ type: "text", text: "." });
    expect(decodePdfGlyphName("arDotAboveCCMP")).toEqual({ type: "ccmp", mark: "arDotAboveCCMP" });
    expect(decodePdfGlyphName("space")).toBeNull();
  });

  it("parses /Differences and /Widths from raw PDF font dictionaries", () => {
    const pdfText = [
      "%PDF-1.4",
      "21 0 obj",
      "<< /Type /Font /Subtype /Type1 /BaseFont /AAAAAE+AdobeNaskh-Medium",
      "/Encoding << /Type /Encoding /Differences [ 33 /uni062A /uni062F.f /uni0640 /arDotAboveCCMP /u06440627 ] >>",
      "/FirstChar 33 /LastChar 37 /Widths [ 742 399 166 0 711 ] >>",
      "endobj",
      "22 0 obj",
      "<< /Type /Font /Subtype /TrueType /BaseFont /AAAAAB+Muna /FirstChar 32 /LastChar 33 /Widths [ 253 338 ] >>",
      "endobj",
    ].join("\n");

    const tables = parsePdfFontGlyphTables(new TextEncoder().encode(pdfText));
    const naskh = tables.get("AAAAAE+AdobeNaskh-Medium");
    expect(naskh?.hasArabicOpenTypeGlyphs).toBe(true);
    expect(naskh?.codeMap.get(33)).toBe("uni062A");
    expect(naskh?.codeMap.get(36)).toBe("arDotAboveCCMP");
    expect(naskh?.codeMap.get(37)).toBe("u06440627");
    expect(naskh?.widths.get(33)).toBe(742);
    expect(naskh?.widths.get(37)).toBe(711);

    const muna = tables.get("AAAAAB+Muna");
    expect(muna?.hasArabicOpenTypeGlyphs).toBe(false);
    expect(muna?.widths.get(32)).toBe(253);
  });

  it("flags Apple Pages MacRoman/C1 symbols glued into Arabic words as corrupted (triggers OCR fallback)", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 380,
      height: 595,
      items: [
        makeItem({ str: "وHدتــه عــام ألــف وتــسعمئة وواحــد وأربعــة", y: 500, dir: "rtl" }),
        makeItem({ str: "ا[ـفكر والـ\u0099ـناقد الأدبــي رولان جــاكار", y: 474, dir: "rtl" }),
        makeItem({ str: "بـديـ\u0099 عـ\u009Cانـيًا لمحــاكم التفتيــش القديمــة", y: 448, dir: "rtl" }),
        makeItem({ str: "أ\u00A7ـيـاج إ\u00B0 جانب حضورها الفاعل داخل", y: 422, dir: "rtl" }),
      ],
    };

    const report = analyzeTextQuality([page]);
    expect(report.status).toBe("corrupted_encoding");
    expect(report.reasonCode).toBe("arabic_ligature_ascii_collision");
  });

  it("does NOT flag clean Arabic prose that uses [1]-style citations", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 380,
      height: 595,
      items: [
        makeItem({ str: "كما ذكر الباحث [1] في دراسته الأولى عن الفلسفة القارية", y: 500, dir: "rtl" }),
        makeItem({ str: "وأكدت النتائج اللاحقة [2] ما ورد في المراجع السابقة [3] بوضوح", y: 474, dir: "rtl" }),
      ],
    };

    const report = analyzeTextQuality([page]);
    expect(report.status).toBe("ok");
  });
});

describe("scanned Arabic PDF metadata language detection and blank cover skipping", () => {
  it("detects AR/RTL from Arabic title/author/filename when a scanned PDF has zero text", () => {
    const emptyPages: ExtractedPage[] = [
      { pageNumber: 1, width: 595, height: 842, items: [] },
      { pageNumber: 2, width: 595, height: 842, items: [] },
    ];
    expect(
      detectLanguageAndDirection(emptyPages, {
        title: "جاك لاكان وإغواء التحليل النفسي",
        author: "جاك لاكان",
        fileName: "Noor-Book.com جاك لاكان وإغواء التحليل النفسي 3 .pdf",
      })
    ).toEqual({ language: "ar", direction: "rtl" });

    expect(
      detectLanguageAndDirection(emptyPages, {
        title: "Clean Architecture",
        author: "Robert Martin",
        fileName: "clean-architecture.pdf",
      })
    ).toEqual({ language: "en", direction: "ltr" });
  });

  it("identifies blank white flyleaf pages vs sparse title pages and real book covers", () => {
    // 200 all-white RGBA pixels
    const white = new Uint8ClampedArray(200 * 4).fill(255);
    expect(isImageDataMostlyBlank(white, 1)).toBe(true);

    // 1000 pixels with 7 dark ink pixels (0.7% — sparse Arabic title page) MUST NOT be skipped
    const sparseTitle = new Uint8ClampedArray(1000 * 4).fill(255);
    for (let i = 0; i < 7 * 4; i += 4) {
      sparseTitle[i] = 20;
      sparseTitle[i + 1] = 20;
      sparseTitle[i + 2] = 20;
      sparseTitle[i + 3] = 255;
    }
    expect(isImageDataMostlyBlank(sparseTitle, 1)).toBe(false);

    // 200 pixels with 20% dark ink/cover pixels
    const cover = new Uint8ClampedArray(200 * 4).fill(255);
    for (let i = 0; i < 40 * 4; i += 4) {
      cover[i] = 30;
      cover[i + 1] = 45;
      cover[i + 2] = 90;
      cover[i + 3] = 255;
    }
    expect(isImageDataMostlyBlank(cover, 1)).toBe(false);
  });

  it("skips Arabic ligature-ASCII collision check when analyzing OCR output", () => {
    const ocrLikePage: ExtractedPage = {
      pageNumber: 1,
      width: 497,
      height: 708,
      items: [
        makeItem({ str: "في عام 1953م انسحبت مجموعة من المحللين من جمعية باريس للتحليل النفسي", y: 650, dir: "rtl" }),
        makeItem({ str: "ت58 ز 4 563 يسيا ماكورماك كواحدة من أجرأ الأصوات", y: 625, dir: "rtl" }),
        makeItem({ str: "أh5 ليا BA راسك f5e دينة Yم58 يدجال58 يطانية", y: 600, dir: "rtl" }),
      ],
    };

    expect(analyzeTextQuality([ocrLikePage]).status).toBe("corrupted_encoding");
    expect(analyzeTextQuality([ocrLikePage], { isOcr: true }).status).toBe("ok");
  });
});
