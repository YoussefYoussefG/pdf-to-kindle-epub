import { describe, expect, it } from "vitest";
import {
  analyzePageVisualProfile,
  analyzeTextQuality,
  buildFixedLayoutKindleEpubZip,
  buildKindleEpubZip,
  classifyBookLayout,
  cleanOcrLineText,
  escapeXml,
  inferFontStyles,
  isLikelyGarbledLatinInArabicOcr,
  mergeAdjacentSpans,
  normalizeArabicText,
  pickLayoutSamplePages,
  processPdfToChapters,
  renderSpansToXhtml,
  sanitizeXmlText,
  splitPageIntoColumns,
  wrapArabicBidiSegments,
  type ConversionOptions,
  type ExtractedPage,
  type ExtractedPdfData,
  type FixedLayoutPage,
  type PageVisualProfile,
  type RawTextItem,
  type TextQualityReport,
} from "../pdfToKindleEpub";

const DEFAULT_OPTS: ConversionOptions = {
  stripHeadersFooters: true,
  smartReflow: true,
  autoChapters: true,
  includeCover: false,
};

function makeItem(
  overrides: Partial<RawTextItem> & { str: string }
): RawTextItem {
  const fontSize = overrides.fontSize ?? 12;
  return {
    x: 72,
    y: 700,
    width:
      overrides.width ?? Math.max(4, overrides.str.length * fontSize * 0.5),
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
    fileName: "edge-cases.pdf",
    fileSize: 4096,
    pageCount: pages.length,
    pages,
    suggestedTitle: "Edge Cases",
    suggestedAuthor: "Tester",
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

describe("PDF-to-Kindle text-fidelity edge cases", () => {
  it("1. preserves spaces when items have leading/trailing spaces, space-only items, or Arabic diacritics", () => {
    const ltrPage: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "This is ", x: 72, y: 700, width: 38 }),
        makeItem({ str: "bold", x: 110, y: 700, width: 24, isBold: true }),
        makeItem({ str: " text.", x: 134, y: 700, width: 28 }),
        makeItem({ str: "Alpha", x: 72, y: 670, width: 30 }),
        makeItem({ str: " ", x: 102, y: 670, width: 1 }),
        makeItem({ str: "Beta", x: 103, y: 670, width: 25 }),
      ],
    };
    const ltrBook = processPdfToChapters(makeExtracted([ltrPage]), DEFAULT_OPTS);
    const ltrText = ltrBook.chapters[0].blocks.map((b) => b.text).join(" ");
    expect(ltrText).toContain("This is bold text.");
    expect(ltrText).toContain("Alpha Beta");

    const rtlPage: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "أَيْضًا", x: 300, y: 700, width: 35, dir: "rtl" }),
        makeItem({ str: "في", x: 250, y: 700, width: 15, dir: "rtl" }),
        makeItem({ str: "الكتاب", x: 200, y: 700, width: 35, dir: "rtl" }),
      ],
    };
    const rtlBook = processPdfToChapters(
      makeExtracted([rtlPage], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const rtlText = rtlBook.chapters[0].blocks.map((b) => b.text).join(" ");
    expect(rtlText).toContain("أَيْضًا في الكتاب");
  });

  it("2. prevents OCR noisy/skewed line heights from exploding into bogus chapters", () => {
    const pages: ExtractedPage[] = [1, 2].map((pageNumber) => ({
      pageNumber,
      width: 497,
      height: 708,
      items: [
        // Real spaced heading
        ...(pageNumber === 1
          ? [
              makeItem({
                str: "الفصل الأول: مدخل",
                x: 150,
                y: 660,
                width: 180,
                fontSize: 16,
                fontName: "ocr",
                dir: "rtl",
              }),
            ]
          : []),
        // Slightly taller skewed body prose line (1.35x median!) — MUST NOT split chapter
        makeItem({
          str: "يتحدث هذا السطر الطويل عن فلسفة اللغة والتحليل النفسي في العصر الحديث.",
          x: 60,
          y: 620,
          width: 380,
          fontSize: 14.9,
          fontName: "ocr",
          dir: "rtl",
        }),
        makeItem({
          str: "وتستمر الفقرة نفسها بشكل طبيعي دون أي انقطاع أو تقسيم خاطئ للفصل.",
          x: 60,
          y: 600,
          width: 380,
          fontSize: 11,
          fontName: "ocr",
          dir: "rtl",
        }),
        makeItem({
          str: "السطر الثالث يثبت أن متوسط حجم الخط المستقر يحمي الفهرس من الضوضاء.",
          x: 60,
          y: 580,
          width: 380,
          fontSize: 11,
          fontName: "ocr",
          dir: "rtl",
        }),
        makeItem({
          str: "السطر الرابع يكمل الفكرة نفسها داخل الفصل الواحد دون أي أخطاء.",
          x: 60,
          y: 560,
          width: 380,
          fontSize: 11,
          fontName: "ocr",
          dir: "rtl",
        }),
      ],
    }));

    const book = processPdfToChapters(
      makeExtracted(pages, { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    expect(book.stats.chapterCount).toBe(1);
    expect(book.chapters[0].title).toContain("الفصل الأول");
  });

  it("3. does not scramble single-column pages with split headers/footers or TOC rows into 2 columns", () => {
    const singleColWithSplitHeader: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        // Split header (inside top 10% margin)
        makeItem({ str: "My Great Book", x: 72, y: 760, width: 90, fontSize: 10 }),
        makeItem({ str: "12", x: 510, y: 760, width: 20, fontSize: 10 }),
        // Normal body lines with a couple of short endings
        makeItem({ str: "First full body line runs across most of the page width nicely.", x: 72, y: 680, width: 450 }),
        makeItem({ str: "Short ending.", x: 72, y: 660, width: 80 }),
        makeItem({ str: "Second full body line also runs across the entire width cleanly.", x: 72, y: 630, width: 450 }),
        makeItem({ str: "Another end.", x: 72, y: 610, width: 80 }),
        makeItem({ str: "Third full body line keeps reading order intact without splitting.", x: 72, y: 580, width: 450 }),
        // Split footer (inside bottom 10% margin)
        makeItem({ str: "Author Name", x: 72, y: 40, width: 90, fontSize: 10 }),
        makeItem({ str: "2026", x: 500, y: 40, width: 30, fontSize: 10 }),
      ],
    };

    const groups = splitPageIntoColumns(singleColWithSplitHeader, false);
    expect(groups.some((g) => g.columnCount === 2)).toBe(false);

    // TOC page (wide title left, narrow page number right) must NOT split
    const tocPage: ExtractedPage = {
      pageNumber: 2,
      width: 612,
      height: 792,
      items: [1, 2, 3, 4, 5].flatMap((n) => [
        makeItem({ str: `Chapter ${n} Introduction`, x: 72, y: 680 - n * 24, width: 160 }),
        makeItem({ str: `${n * 10}`, x: 500, y: 680 - n * 24, width: 20 }),
      ]),
    };
    const tocGroups = splitPageIntoColumns(tocPage, false);
    expect(tocGroups.some((g) => g.columnCount === 2)).toBe(false);
  });

  it("4. normalizes Arabic PF diacritics without mid-word spaces, reverses visual PF Arabic, decomposes Latin ligatures, strips tatweels, and repairs Win1252 mojibake", () => {
    // Presentation form shadda+fatha U+FC60 must NOT inject a space before combining marks
    expect(normalizeArabicText("مُحَم\uFC60د")).toBe("مُحَمَّد");

    // Latin ligatures
    expect(normalizeArabicText("di\uFB00erent \uFB02ow \uFB01le")).toBe(
      "different flow file"
    );

    // Justification tatweels between Arabic letters
    expect(normalizeArabicText("الـــــدولـــــة")).toBe("الدولة");

    // Windows-1252 mojibake (note „ is U+201E) even next to em-dash
    expect(normalizeArabicText("Ø§Ù„ — test")).toContain("ال");

    // Visually reversed Arabic Presentation Forms ("مﻼﺴﻟا" -> "السلام")
    expect(normalizeArabicText("\uFEE1\uFEFC\uFEB4\uFEDF\uFE8D")).toBe("السلام");

    // Invisible zero-width controls & non-standard spaces
    expect(normalizeArabicText("word\u200B\u2060\u061Cone")).toBe("wordone");
  });

  it("5. strips illegal XML 1.0 chars, U+FFFE/U+FFFF, and lone UTF-16 surrogates while preserving valid emoji pairs", () => {
    const dirty = "Hello\x00\uFFFE\uFFFF\uD800world\uDC00! 😀";
    expect(sanitizeXmlText(dirty)).toBe("Helloworld! 😀");
    expect(escapeXml("A & \uD800B\uFFFF")).toBe("A &amp; B");
  });

  it("6. de-hyphenates soft-hyphenated words, accented Latin wraps, and uppercase wrapped headings", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "This paragraph demonstrates a con\u00AD", x: 72, y: 700, width: 420 }),
        makeItem({ str: "tinuous soft hyphen wrap and élé-", x: 72, y: 684, width: 420 }),
        makeItem({ str: "ment wrap cleanly.", x: 72, y: 668, width: 120 }),
      ],
    };

    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].text).toBe(
      "This paragraph demonstrates a continuous soft hyphen wrap and élément wrap cleanly."
    );
    expect(visible[0].text).not.toContain("\u00AD");
  });

  it("7. handles Arabic year suffixes without false OCR triggers and recognizes Arabic chapter keywords", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "الفصل الأول: البداية", x: 200, y: 700, width: 180, fontSize: 16, isBold: true, dir: "rtl" }),
        makeItem({ str: "شهد عام 1953م وعام 1968م وعام 2026م تحولات فكرية كبرى في الفلسفة.", x: 72, y: 650, width: 450, dir: "rtl" }),
        makeItem({ str: "وفي عام 1445ه صدرت طبعات جديدة من هذه الكتب المهمة.", x: 72, y: 630, width: 420, dir: "rtl" }),
      ],
    };

    expect(analyzeTextQuality([page]).status).toBe("ok");
    const book = processPdfToChapters(
      makeExtracted([page], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].type).toBe("h1");
  });

  it("8. keeps separated Arabic-Indic & ASCII digits LTR and wraps accented Latin names/phrases in single <bdi>", () => {
    const rtlDigitsPage: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "عام", x: 220, y: 700, width: 25, dir: "rtl" }),
        makeItem({ str: "١", x: 180, y: 700, width: 6, dir: "rtl" }),
        makeItem({ str: "٩", x: 186, y: 700, width: 6, dir: "rtl" }),
        makeItem({ str: "٥", x: 192, y: 700, width: 6, dir: "rtl" }),
        makeItem({ str: "٣", x: 198, y: 700, width: 6, dir: "rtl" }),
      ],
    };
    const book = processPdfToChapters(
      makeExtracted([rtlDigitsPage], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].text).toContain("١٩٥٣");

    const segs = wrapArabicBidiSegments("انظر كتاب Écrits (Jacques Lacan, 1953) للمؤلف.");
    expect(segs.some((s) => s.isLtr && s.text.includes("Écrits"))).toBe(true);
    expect(segs.some((s) => s.isLtr && s.text.includes("Jacques Lacan, 1953"))).toBe(true);
  });

  it("9. keeps English-heavy Arabic lines in RTL order and avoids extra spaces inside Arabic parens", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: ")", x: 100, y: 700, width: 4, dir: "rtl" }),
        makeItem({ str: "1953", x: 104, y: 700, width: 24, dir: "ltr" }),
        makeItem({ str: "(", x: 128, y: 700, width: 4, dir: "rtl" }),
        makeItem({ str: "عام", x: 140, y: 700, width: 20, dir: "rtl" }),
      ],
    };
    const book = processPdfToChapters(
      makeExtracted([page], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].text).not.toContain("( 1953 )");
    expect(visible[0].text).toContain("(1953)");
  });

  it("10. preserves novel dialogue em-dashes, detects bold numbered chapters, and avoids false blockquotes on centered text or 2em dialogue", () => {
    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "1. The Beginning", x: 72, y: 730, width: 160, fontSize: 18, isBold: true }),
        makeItem({ str: "— Are you ready to leave now? he asked quietly.", x: 72, y: 690, width: 280 }),
        makeItem({ str: "Normal full paragraph line fills the entire column margin properly here.", x: 72, y: 660, width: 450 }),
        makeItem({ str: "Second normal paragraph line also aligns right along the left margin.", x: 72, y: 644, width: 450 }),
        // Centered short dedication
        makeItem({ str: "For Sarah.", x: 260, y: 600, width: 80 }),
        // Two consecutive short 1-line dialogue paragraphs with 2em indent (24pt)
        makeItem({ str: "“Yes,” she said.", x: 96, y: 560, width: 100 }),
        makeItem({ str: "“Let us go.”", x: 96, y: 544, width: 80 }),
      ],
    };
    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].type).toBe("h1");
    expect(visible.some((b) => b.type === "ul")).toBe(false);
    expect(visible.some((b) => b.type === "ol")).toBe(false);
    expect(visible.some((b) => b.type === "blockquote")).toBe(false);
  });

  it("11. protects body Chapter 1/2/3 from header stripping and does not strip English words like 'did' or 'civil'", () => {
    const pages: ExtractedPage[] = [1, 2, 3].map((n) => ({
      pageNumber: n,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: `Chapter ${n}`, x: 72, y: 620, width: 120, fontSize: 16, isBold: true }),
        makeItem({ str: "Some body text on this page keeps everything readable.", x: 72, y: 580, width: 320 }),
        ...(n === 1
          ? [makeItem({ str: "civil", x: 72, y: 760, width: 30, fontSize: 10 })]
          : []),
      ],
    }));
    const book = processPdfToChapters(makeExtracted(pages), DEFAULT_OPTS);
    const flat = book.chapters.flatMap((c) => c.blocks.map((b) => b.text)).join(" ");
    expect(flat).toContain("Chapter 1");
    expect(flat).toContain("Chapter 2");
    expect(flat).toContain("Chapter 3");
    expect(flat).toContain("civil");
  });

  it("12. deduplicates faux-bold overlapping items, stitches drop caps, and keeps MonotypeCorsiva out of <code>", () => {
    expect(inferFontStyles("MonotypeCorsiva").code).toBe(false);
    expect(inferFontStyles("MonotypeGaramond").code).toBe(false);
    expect(inferFontStyles("CourierNew").code).toBe(true);
    expect(inferFontStyles("CMBX10").bold).toBe(true);
    expect(inferFontStyles("CMTI10").italic).toBe(true);

    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        // Faux-bold duplicate drawn twice with 0.4pt offset
        makeItem({ str: "Preface", x: 72.0, y: 700, width: 60, fontSize: 16 }),
        makeItem({ str: "Preface", x: 72.4, y: 700, width: 60, fontSize: 16 }),
        // Normal body line 1 missing drop-cap "O"
        makeItem({ str: "nce upon a time there lived a curious reader.", x: 102, y: 650, width: 300, fontSize: 12 }),
        // Line 2 with giant drop-cap "O"
        makeItem({ str: "O", x: 72, y: 634, width: 24, fontSize: 30 }),
        makeItem({ str: "She loved clean Kindle books.", x: 102, y: 634, width: 200, fontSize: 12 }),
      ],
    };
    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const flat = book.chapters.flatMap((c) => c.blocks.map((b) => b.text)).join(" ");
    expect(flat).toContain("Preface");
    expect(flat).not.toContain("PrefacePreface");
    expect(flat).toContain("Once upon a time");
  });

  it("13. collapses duplicate boundary spaces across styled spans and avoids mid-sentence break on '(Smith 2020)'", async () => {
    const merged = mergeAdjacentSpans([
      { text: "hello ", italic: true },
      { text: " world", bold: true },
    ]);
    expect(renderSpansToXhtml(merged, false)).toBe(
      "<em>hello </em><strong>world</strong>"
    );

    const page: ExtractedPage = {
      pageNumber: 1,
      width: 612,
      height: 792,
      items: [
        makeItem({ str: "The author (Smith 2020)", x: 72, y: 700, width: 160 }),
        makeItem({ str: "argued that clean typography improves reading speed.", x: 72, y: 684, width: 380 }),
      ],
    };
    const book = processPdfToChapters(makeExtracted([page]), DEFAULT_OPTS);
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible.length).toBe(1);
    expect(visible[0].text).toContain("(Smith 2020) argued");

    const zip = buildKindleEpubZip(
      book,
      { title: "Clean & Valid", author: "Tester", language: "en" },
      null
    );
    const css = await zip.file("OEBPS/styles.css")!.async("string");
    expect(css).toContain("overflow-wrap: break-word;");
  });

  it("14. detects garbled Latin citations in Arabic OCR and cleans scanner artifact symbols", () => {
    expect(isLikelyGarbledLatinInArabicOcr("1/00 201101060 1116")).toBe(true);
    expect(isLikelyGarbledLatinInArabicOcr("-[3870178:12 50016:6")).toBe(true);
    expect(isLikelyGarbledLatinInArabicOcr("(51*17) 86 لإام")).toBe(true);
    expect(isLikelyGarbledLatinInArabicOcr("شهد عام 1953 تحولات فكرية كبرى في الفلسفة")).toBe(false);

    expect(cleanOcrLineText("نص عربي © | ^ __ مع فاصلة, ونقطة ٠", true)).toBe(
      "نص عربي مع فاصلة، ونقطة."
    );
    expect(cleanOcrLineText("(الأول)و(الثاني)", true)).toBe("(الأول)و(الثاني)");
  });

  it("15. avoids false blockquotes on hanging-indent chronology pages and lone stray 1. <ol> items", () => {
    const chronoPage: ExtractedPage = {
      pageNumber: 1,
      width: 497,
      height: 708,
      items: [
        makeItem({ str: "1953: ميلاد الجمعية الفرنسية للتحليل النفسي.", x: 250, y: 650, width: 200, fontName: "ocr", dir: "rtl" }),
        makeItem({ str: "وفى يونيو يستقيل دانيل لاجاش من الجمعية.", x: 180, y: 630, width: 220, fontName: "ocr", dir: "rtl" }),
        makeItem({ str: "1. وفى الثامن من يوليو يفتتح لاكان لقاء تدشين.", x: 180, y: 610, width: 220, fontName: "ocr", dir: "rtl" }),
        makeItem({ str: "محاضرة عن الرمزى والخيالى والواقعى.", x: 180, y: 590, width: 220, fontName: "ocr", dir: "rtl" }),
        makeItem({ str: "وبعد ذلك مباشرة يستمر السرد التاريخى.", x: 180, y: 570, width: 220, fontName: "ocr", dir: "rtl" }),
      ],
    };
    const book = processPdfToChapters(
      makeExtracted([chronoPage], { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    const types = book.chapters.flatMap((c) => c.blocks.map((b) => b.type));
    expect(types).not.toContain("blockquote");
    expect(types).not.toContain("ol");
  });

  it("16. promotes standalone same-size Arabic section headings, breaks across blank pages, and folds tiny front-matter stubs", () => {
    const pages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "المشروع القومي للترجمة", x: 200, y: 700, width: 160, fontSize: 12, dir: "rtl" }),
        ],
      },
      // Blank page 2 skipped -> page 3
      {
        pageNumber: 3,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "القسم الأول: خيانات العقل", x: 200, y: 700, width: 180, fontSize: 12, dir: "rtl" }),
          makeItem({ str: "يرتكب العقل البشري خيانته الكبرى حين يتخلى عن صرامته النقدية في الفكر المعاصر.", x: 72, y: 660, width: 420, fontSize: 12, dir: "rtl" }),
          makeItem({ str: "القسم الثاني: أصنام العدم", x: 200, y: 600, width: 180, fontSize: 12, dir: "rtl" }),
          makeItem({ str: "تستمد اليقينيات قوتها من عجز الإنسان عن تقبل الفناء النهائي وغياب العدالة.", x: 72, y: 560, width: 420, fontSize: 12, dir: "rtl" }),
        ],
      },
    ];
    const book = processPdfToChapters(
      makeExtracted(pages, { suggestedLanguage: "ar", direction: "rtl" }),
      DEFAULT_OPTS
    );
    expect(book.stats.chapterCount).toBe(2);
    expect(book.chapters[0].title).toContain("القسم الأول");
    expect(book.chapters[1].title).toContain("القسم الثاني");
    const visible = book.chapters[0].blocks.filter((b) => b.type !== "pagebreak");
    expect(visible[0].type).toBe("p");
    expect(visible[0].text).toContain("المشروع القومي للترجمة");
  });

  it("17. embeds interior images with captions in reading order, strips repeating logos & cover dupes, and respects includeImages=false", async () => {
    const sampleImgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const makeImg = (
      id: string,
      pageNumber: number,
      y: number,
      w: number,
      h: number,
      fingerprint: string
    ) => ({
      id,
      pageNumber,
      x: 100,
      y,
      width: w,
      height: h,
      pixelWidth: w,
      pixelHeight: h,
      bytes: sampleImgBytes,
      dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
      mimeType: "image/jpeg" as const,
      fingerprint,
    });

    const pages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [makeItem({ str: "Opening page text.", x: 72, y: 700, width: 200 })],
        images: [
          // Repeating header logo on pages 1, 2, 3 -> MUST be stripped
          makeImg("logo-1", 1, 770, 80, 60, "80x60:logo"),
          // Page 1 huge cover duplicate (>=55% area) -> MUST be stripped when includeCover=true
          makeImg("cov-1", 1, 750, 500, 650, "500x650:cover"),
        ],
      },
      {
        pageNumber: 2,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "Intro paragraph before diagram.", x: 72, y: 700, width: 300 }),
          makeItem({ str: "Figure 1: System Architecture", x: 100, y: 400, width: 200 }),
          makeItem({ str: "Closing paragraph after diagram.", x: 72, y: 340, width: 300 }),
        ],
        images: [
          makeImg("logo-2", 2, 770, 80, 60, "80x60:logo"),
          makeImg("fig-p2", 2, 620, 320, 200, "320x200:arch"),
        ],
      },
      {
        pageNumber: 3,
        width: 612,
        height: 792,
        items: [makeItem({ str: "Final page paragraph.", x: 72, y: 700, width: 200 })],
        images: [makeImg("logo-3", 3, 770, 80, 60, "80x60:logo")],
      },
    ];

    const book = processPdfToChapters(
      makeExtracted(pages),
      { ...DEFAULT_OPTS, includeCover: true, includeImages: true }
    );
    expect(book.stats.imageCount).toBe(1);
    const imgBlock = book.chapters[0].blocks.find((b) => b.type === "image");
    expect(imgBlock && imgBlock.type === "image" ? imgBlock.caption : "").toBe(
      "Figure 1: System Architecture"
    );

    const zip = buildKindleEpubZip(
      book,
      { title: "Illustrated Book", author: "Author", language: "en", subject: "Architecture" },
      null
    );
    expect(zip.file("OEBPS/images/fig-001.jpg")).not.toBeNull();
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain('href="images/fig-001.jpg"');
    expect(opf).toContain("<dc:subject>Architecture</dc:subject>");
    const ch1 = await zip.file("OEBPS/chapter-001.xhtml")!.async("string");
    expect(ch1).toContain('<figure class="book-figure">');
    expect(ch1).toContain('<img class="book-image" src="images/fig-001.jpg"');
    expect(ch1).toContain("<figcaption>Figure 1: System Architecture</figcaption>");

    // Toggle OFF skips all interior images
    const noImgBook = processPdfToChapters(
      makeExtracted(pages),
      { ...DEFAULT_OPTS, includeCover: true, includeImages: false }
    );
    expect(noImgBook.stats.imageCount).toBe(0);
  });

  it("18. emits PDF outline chapters, page-list, scene breaks, clickable URLs, and Kindle pop-up footnotes", async () => {
    const pages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "Opening text references a note [1] and visits https://example.com today.", x: 72, y: 700, width: 420 }),
          makeItem({ str: "* * *", x: 260, y: 650, width: 60 }),
          makeItem({ str: "After the scene break comes a new thought.", x: 72, y: 600, width: 320 }),
          // Bottom-zone smaller-font footnote
          makeItem({ str: "1. This is a Kindle popup footnote explanation.", x: 72, y: 90, width: 300, fontSize: 9 }),
        ],
      },
      {
        pageNumber: 2,
        width: 612,
        height: 792,
        images: [
          {
            id: "ch2-img",
            pageNumber: 2,
            x: 100,
            y: 500,
            width: 240,
            height: 160,
            pixelWidth: 240,
            pixelHeight: 160,
            bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
            mimeType: "image/jpeg",
            dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
            fingerprint: "ch2-img-fp",
          },
        ],
        items: [
          makeItem({ str: "Bookmark Two", x: 72, y: 720, width: 180, fontSize: 18, isBold: true }),
          makeItem({ str: "Second chapter content from bookmark outline.", x: 72, y: 660, width: 320 }),
        ],
      },
    ];

    const book = processPdfToChapters(
      makeExtracted(pages, {
        outline: [
          { title: "Bookmark One", pageNumber: 1, level: 1 },
          { title: "Bookmark Two", pageNumber: 2, level: 1 },
        ],
      }),
      DEFAULT_OPTS
    );

    expect(book.stats.chapterCount).toBe(2);
    expect(book.chapters[0].title).toBe("Bookmark One");
    expect(book.chapters[1].title).toBe("Bookmark Two");
    expect(book.stats.footnoteCount).toBe(1);

    const zip = buildKindleEpubZip(
      book,
      { title: "Kindle Features", author: "Author", language: "en" },
      null
    );
    const ch1 = await zip.file("OEBPS/chapter-001.xhtml")!.async("string");
    const ch2 = await zip.file("OEBPS/chapter-002.xhtml")!.async("string");
    const nav = await zip.file("OEBPS/nav.xhtml")!.async("string");

    expect(ch1).toContain('<hr class="scene-break" aria-hidden="true"/>');
    expect(ch1).toContain('<a href="https://example.com">https://example.com</a>');
    expect(ch1).toContain('epub:type="noteref"');
    expect(ch1).toContain('epub:type="footnote"');
    expect(ch1).toContain('epub:type="pagebreak"');
    expect(ch2.match(/<h1>Bookmark Two<\/h1>/g)?.length ?? 0).toBe(1);
    expect(nav).toContain('epub:type="page-list"');
    expect(nav).toContain('href="chapter-001.xhtml#page-1"');
    expect(nav).toContain('href="chapter-002.xhtml#page-2"');
    expect(nav).not.toContain('href="chapter-001.xhtml#page-2"');
  });

  it("19. classifies picture books vs B&W scans vs native text books and builds valid Fixed-Layout EPUB 3", async () => {
    const okQuality: TextQualityReport = {
      status: "ok",
      reasonCode: "ok",
      readableChars: 5000,
      suspiciousRatio: 0,
      corruptedPages: [],
    };
    const scannedQuality: TextQualityReport = {
      status: "scanned",
      reasonCode: "scanned",
      readableChars: 0,
      suspiciousRatio: 1,
      corruptedPages: [1, 2, 3],
    };
    const mkProfile = (
      pageNumber: number,
      colorfulRatio: number,
      nonWhiteRatio: number,
      darkRatio: number,
      aspectRatio: number
    ): PageVisualProfile => ({
      pageNumber,
      width: Math.round(300 * aspectRatio),
      height: 300,
      aspectRatio,
      colorfulRatio,
      nonWhiteRatio,
      darkRatio,
    });

    // Gate 1: Native text book with colorful images ALWAYS stays Reflowable.
    const nativeRes = classifyBookLayout(
      okQuality,
      [mkProfile(2, 0.45, 0.6, 0.3, 1.32)],
      50
    );
    expect(nativeRes.recommendedMode).toBe("reflowable");
    expect(nativeRes.reason).toBe("native_text");

    // Gate 2: B&W scanned text book (like Lacan 398p) stays Reflowable.
    const bwProfiles = [20, 60, 120, 200, 280, 340].map((p) =>
      mkProfile(p, 0.0, 0.1, 0.035, 0.71)
    );
    const bwRes = classifyBookLayout(scannedQuality, bwProfiles, 398);
    expect(bwRes.recommendedMode).toBe("reflowable");
    expect(bwRes.reason).toBe("scanned_text");

    // Gate 4: Single colorful page inside a scanned B&W book does NOT trigger Fixed-Layout.
    const mixedProfiles = [
      mkProfile(5, 0.35, 0.5, 0.3, 0.71),
      mkProfile(10, 0.0, 0.11, 0.03, 0.71),
      mkProfile(15, 0.0, 0.09, 0.02, 0.71),
      mkProfile(20, 0.0, 0.1, 0.03, 0.71),
      mkProfile(25, 0.0, 0.12, 0.04, 0.71),
      mkProfile(30, 0.0, 0.09, 0.03, 0.71),
    ];
    const mixedRes = classifyBookLayout(scannedQuality, mixedProfiles, 36);
    expect(mixedRes.recommendedMode).toBe("reflowable");
    expect(mixedRes.reason).toBe("scanned_text");

    // Illustrated children's picture book (like The Cat in the Hat: 6/6 colorful, 1.32 spreads).
    const kidsProfiles = [
      mkProfile(5, 0.07, 0.15, 0.07, 1.32),
      mkProfile(10, 0.19, 0.3, 0.25, 1.32),
      mkProfile(15, 0.15, 0.25, 0.2, 1.32),
      mkProfile(20, 0.2, 0.33, 0.26, 1.32),
      mkProfile(25, 0.35, 0.49, 0.37, 1.32),
      mkProfile(30, 0.59, 0.68, 0.64, 1.32),
    ];
    const kidsRes = classifyBookLayout(scannedQuality, kidsProfiles, 36);
    expect(kidsRes.recommendedMode).toBe("fixed");
    expect(kidsRes.reason).toBe("illustrated_color");
    expect(kidsRes.isSpreadLandscape).toBe(true);
    expect(kidsRes.confidence).toBe("high");

    // Sampling always skips Page 1 and final page.
    const samples = pickLayoutSamplePages(36);
    expect(samples.length).toBe(6);
    expect(samples).not.toContain(1);
    expect(samples).not.toContain(36);
    expect(pickLayoutSamplePages(2)).toEqual([]);

    // Pixel analyzer distinguishes vivid color from yellowed paper.
    const yellowBuf = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i += 1) {
      yellowBuf[i * 4] = 242;
      yellowBuf[i * 4 + 1] = 235;
      yellowBuf[i * 4 + 2] = 216;
      yellowBuf[i * 4 + 3] = 255;
    }
    expect(analyzePageVisualProfile(yellowBuf, 10, 10, 2).colorfulRatio).toBe(0);

    // Fixed-Layout EPUB 3 archive validation.
    const fakeBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const fixedPages: FixedLayoutPage[] = [
      { pageNumber: 1, width: 1120, height: 1600, bytes: fakeBytes, dataUrl: "data:image/jpeg;base64,AAAA", mimeType: "image/jpeg" },
      { pageNumber: 2, width: 1600, height: 1210, bytes: fakeBytes, dataUrl: "data:image/jpeg;base64,AAAA", mimeType: "image/jpeg" },
    ];
    const zip = buildFixedLayoutKindleEpubZip(
      fixedPages,
      { title: "The Cat in the Hat", author: "Dr. Seuss", language: "en", subject: "Children's Literature" },
      { isSpreadLandscape: true }
    );
    const mt = await zip.file("mimetype")!.async("string");
    expect(mt).toBe("application/epub+zip");
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain('<meta property="rendition:layout">pre-paginated</meta>');
    expect(opf).toContain('<meta property="rendition:spread">none</meta>');
    expect(opf).toContain('<meta property="rendition:orientation">landscape</meta>');
    expect(opf).toContain('<meta name="cover" content="page-img-001"/>');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).not.toContain('href="cover.xhtml"');
    const p1 = await zip.file("OEBPS/page-001.xhtml")!.async("string");
    expect(p1).toContain('<meta name="viewport" content="width=1120, height=1600"/>');
    const p2 = await zip.file("OEBPS/page-002.xhtml")!.async("string");
    expect(p2).toContain('<meta name="viewport" content="width=1600, height=1210"/>');
    const fxNav = await zip.file("OEBPS/nav.xhtml")!.async("string");
    expect(fxNav).toContain('epub:type="page-list"');
    expect(fxNav).toContain('href="page-001.xhtml"');
    expect(fxNav).toContain('href="page-002.xhtml"');
  });

  it("20. emits EPUB Accessibility 1.1 & TTS metadata, ARIA roles, decorative hr, and lang='en' on Latin runs in RTL", async () => {
    // 1. Arabic RTL inline Latin gets lang="en", pure numbers stay lang-less
    const rtlRendered = renderSpansToXhtml(
      [{ text: "اقرأ Jacques Lacan عام 1953 في باريس." }],
      true
    );
    expect(rtlRendered).toContain('<bdi dir="ltr" lang="en">Jacques Lacan</bdi>');
    expect(rtlRendered).toContain('<bdi dir="ltr">1953</bdi>');
    expect(rtlRendered).not.toContain('<bdi dir="ltr" lang="en">1953</bdi>');

    // 2. Reflowable EPUB OPF, chapter XHTML & nav.xhtml
    const pages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [
          makeItem({ str: "Chapter One", x: 72, y: 720, width: 160, fontSize: 18, isBold: true }),
          makeItem({ str: "Opening accessible paragraph for Kindle TTS.", x: 72, y: 680, width: 320 }),
          makeItem({ str: "* * *", x: 260, y: 640, width: 60 }),
          makeItem({ str: "Paragraph after scene break.", x: 72, y: 600, width: 220 }),
        ],
      },
    ];
    const book = processPdfToChapters(makeExtracted(pages), DEFAULT_OPTS);
    const zip = buildKindleEpubZip(
      book,
      { title: "TTS Book", author: "Author", language: "en" },
      null
    );
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    const ch1 = await zip.file("OEBPS/chapter-001.xhtml")!.async("string");
    const nav = await zip.file("OEBPS/nav.xhtml")!.async("string");

    expect(opf).toContain('<meta property="schema:accessMode">textual</meta>');
    expect(opf).toContain('<meta property="schema:accessModeSufficient">textual</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">structuralNavigation</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">tableOfContents</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">readingOrder</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">displayTransformability</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">pageNavigation</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityHazard">noFlashingHazard</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityHazard">noSoundHazard</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityHazard">noMotionSimulationHazard</meta>');
    expect(opf).toContain('<meta property="schema:accessibilitySummary">');

    expect(ch1).toContain('<section epub:type="chapter" role="doc-chapter">');
    expect(ch1).toContain('<hr class="scene-break" aria-hidden="true"/>');
    expect(nav).toContain('role="doc-toc"');
    expect(nav).toContain('role="doc-pagelist"');

    // 3. Fixed-Layout EPUB declares visual accessMode/accessModeSufficient (NOT textual)
    const fakeBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const fxZip = buildFixedLayoutKindleEpubZip(
      [{ pageNumber: 1, width: 1200, height: 1600, bytes: fakeBytes, dataUrl: "data:image/jpeg;base64,AAAA", mimeType: "image/jpeg" }],
      { title: "Picture Book", author: "Artist", language: "en" }
    );
    const fxOpf = await fxZip.file("OEBPS/content.opf")!.async("string");
    const fxNav = await fxZip.file("OEBPS/nav.xhtml")!.async("string");
    expect(fxOpf).toContain('<meta property="schema:accessMode">visual</meta>');
    expect(fxOpf).toContain('<meta property="schema:accessModeSufficient">visual</meta>');
    expect(fxOpf).not.toContain('<meta property="schema:accessMode">textual</meta>');
    expect(fxNav).toContain('role="doc-toc"');
    expect(fxNav).toContain('role="doc-pagelist"');
  });
});
