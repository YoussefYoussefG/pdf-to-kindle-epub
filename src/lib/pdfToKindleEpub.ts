import JSZip from "jszip";
import type { PDFPageProxy } from "pdfjs-dist";

export interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  isBold: boolean;
  hasEOL: boolean;
}

export interface ExtractedPage {
  pageNumber: number;
  width: number;
  height: number;
  items: RawTextItem[];
}

export interface CoverImage {
  bytes: Uint8Array;
  dataUrl: string;
  mimeType: "image/jpeg" | "image/png";
  width: number;
  height: number;
}

export interface ExtractedPdfData {
  fileName: string;
  fileSize: number;
  pageCount: number;
  pages: ExtractedPage[];
  suggestedTitle: string;
  suggestedAuthor: string;
  extractedCover: CoverImage | null;
}

export interface ExtractionProgress {
  phase: "loading" | "extracting" | "cover" | "done";
  currentPage: number;
  totalPages: number;
  percent: number;
}

export interface ConversionOptions {
  stripHeadersFooters: boolean;
  smartReflow: boolean;
  autoChapters: boolean;
  includeCover: boolean;
}

export interface BookMetadata {
  title: string;
  author: string;
  language: string;
}

export type ContentBlockType = "h1" | "h2" | "p";

export interface ContentBlock {
  type: ContentBlockType;
  text: string;
}

export interface Chapter {
  id: string;
  fileName: string;
  title: string;
  blocks: ContentBlock[];
}

export interface BookStats {
  totalWords: number;
  chapterCount: number;
  paragraphCount: number;
  strippedLinesCount: number;
  medianFontSize: number;
}

export interface ProcessedBook {
  chapters: Chapter[];
  stats: BookStats;
}

interface VisualLine {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  text: string;
  x: number;
  endX: number;
  y: number;
  fontSize: number;
  isBold: boolean;
  topRatio: number;
}

const ILLEGAL_XML_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

/**
 * Removes illegal XML 1.0 control characters so strict parsers (Amazon Send to Kindle)
 * never reject the XHTML/OPF/NCX payload.
 */
export function sanitizeXmlText(text: string): string {
  return text.replace(ILLEGAL_XML_CHARS, "");
}

/**
 * Sanitizes and strictly escapes all five XML predefined entities.
 */
export function escapeXml(text: string): string {
  return sanitizeXmlText(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return unitIdx === 0 ? `${Math.round(value)} B` : `${value.toFixed(1)} ${units[unitIdx]}`;
}

export function sanitizeDownloadFilename(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 120)
    .trim();
  const base = cleaned || "kindle-book";
  return base.toLowerCase().endsWith(".epub") ? base : `${base}.epub`;
}

export function cleanTitleFromFilename(fileName: string): string {
  return (
    fileName
      .replace(/\.pdf$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled Book"
  );
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function isLikelyBoldFont(fontName: string): boolean {
  return /bold|black|heavy|semibold|demibold|extrabold|medi/i.test(fontName);
}

function weightedMedian(samples: Array<{ value: number; weight: number }>): number {
  if (samples.length === 0) return 12;
  const sorted = [...samples]
    .filter((s) => Number.isFinite(s.value) && s.value > 0 && s.weight > 0)
    .sort((a, b) => a.value - b.value);
  if (sorted.length === 0) return 12;

  const totalWeight = sorted.reduce((acc, s) => acc + s.weight, 0);
  let cumulative = 0;
  for (const s of sorted) {
    cumulative += s.weight;
    if (cumulative >= totalWeight / 2) {
      return s.value;
    }
  }
  return sorted[sorted.length - 1].value;
}

function simpleMedian(values: number[], fallback: number): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
}

function percentile(values: number[], p: number, fallback: number): number {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const idx = Math.min(valid.length - 1, Math.max(0, Math.floor((valid.length - 1) * p)));
  return valid[idx];
}

function groupPageItemsIntoLines(page: ExtractedPage): VisualLine[] {
  const usable = page.items.filter((item) => item.str.replace(/\u00A0/g, " ").trim().length > 0);
  if (usable.length === 0) return [];

  // Sort roughly top-to-bottom (PDF y increases upward), then left-to-right.
  const sorted = [...usable].sort((a, b) => {
    const tol = Math.max(2, Math.min(a.fontSize, b.fontSize) * 0.45);
    if (Math.abs(a.y - b.y) > tol) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{
    ySum: number;
    count: number;
    avgY: number;
    maxFontSize: number;
    items: RawTextItem[];
  }> = [];

  for (const item of sorted) {
    const itemSize = item.fontSize || 12;
    let targetRow: (typeof rows)[number] | null = null;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 6); i -= 1) {
      const row = rows[i];
      const tol = Math.max(2, Math.min(row.maxFontSize, itemSize) * 0.45);
      if (Math.abs(item.y - row.avgY) <= tol) {
        targetRow = row;
        break;
      }
    }

    if (targetRow) {
      targetRow.items.push(item);
      targetRow.ySum += item.y;
      targetRow.count += 1;
      targetRow.avgY = targetRow.ySum / targetRow.count;
      targetRow.maxFontSize = Math.max(targetRow.maxFontSize, itemSize);
    } else {
      rows.push({
        ySum: item.y,
        count: 1,
        avgY: item.y,
        maxFontSize: itemSize,
        items: [item],
      });
    }
  }

  // Re-sort rows top-to-bottom and build visual lines.
  rows.sort((a, b) => b.avgY - a.avgY);

  const lines: VisualLine[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);

    let lineText = "";
    let prevEndX: number | null = null;
    let weightedBold = 0;
    let totalChars = 0;
    const fontSamples: Array<{ value: number; weight: number }> = [];

    for (const item of row.items) {
      const raw = item.str.replace(/\u00A0/g, " ");
      const trimmed = raw.trim();
      if (!trimmed) continue;

      const size = item.fontSize > 0 ? item.fontSize : 12;
      if (prevEndX !== null) {
        const gap = item.x - prevEndX;
        const alreadySpaced = /\s$/.test(lineText) || /^\s/.test(raw);
        if (!alreadySpaced && gap > size * 0.18) {
          lineText += " ";
        }
      }

      lineText += trimmed;
      const estimatedWidth = item.width > 0 ? item.width : trimmed.length * size * 0.5;
      prevEndX = Math.max(prevEndX ?? item.x, item.x + estimatedWidth);

      const charWeight = trimmed.length;
      totalChars += charWeight;
      if (item.isBold) weightedBold += charWeight;
      fontSamples.push({ value: size, weight: charWeight });
    }

    const normalized = normalizeWhitespace(lineText);
    if (!normalized) continue;

    const minX = row.items[0].x;
    const maxEndX = prevEndX ?? minX;
    const fontSize = weightedMedian(fontSamples);
    const topRatio = page.height > 0 ? 1 - row.avgY / page.height : 0.5;

    lines.push({
      pageNumber: page.pageNumber,
      pageWidth: page.width,
      pageHeight: page.height,
      text: normalized,
      x: minX,
      endX: maxEndX,
      y: row.avgY,
      fontSize,
      isBold: totalChars > 0 && weightedBold / totalChars >= 0.6,
      topRatio,
    });
  }

  return lines;
}

function isStandalonePageNumber(line: VisualLine): boolean {
  const t = line.text.trim();
  if (/^[-–—·•\s]*\d{1,5}[-–—·•\s]*$/.test(t)) return true;
  if (/^page\s+\d{1,5}(\s*(of|\/)\s*\d{1,5})?$/i.test(t)) return true;
  if (/^\d{1,4}\s*\/\s*\d{1,4}$/.test(t)) return true;
  if (
    (line.topRatio < 0.14 || line.topRatio > 0.86) &&
    /^[-–—\s]*[ivxlcdm]{1,6}[-–—\s]*$/i.test(t)
  ) {
    return true;
  }
  return false;
}

function normalizeHeaderFooterKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

function isHeaderOrFooterCandidate(line: VisualLine): boolean {
  return line.topRatio < 0.12 || line.topRatio > 0.88;
}

function stripHeadersFootersAndPageNumbers(
  allPageLines: VisualLine[][],
  pageCount: number
): { filteredPages: VisualLine[][]; strippedCount: number } {
  const repeatedKeyPages = new Map<string, Set<number>>();
  if (pageCount >= 4) {
    for (const pageLines of allPageLines) {
      for (const line of pageLines) {
        if (!isHeaderOrFooterCandidate(line)) continue;
        const key = normalizeHeaderFooterKey(line.text);
        if (!key || key.length > 100) continue;
        let pages = repeatedKeyPages.get(key);
        if (!pages) {
          pages = new Set<number>();
          repeatedKeyPages.set(key, pages);
        }
        pages.add(line.pageNumber);
      }
    }
  }

  const repeatThreshold = Math.max(3, Math.ceil(pageCount * 0.4));
  let strippedCount = 0;

  const filteredPages = allPageLines.map((pageLines) =>
    pageLines.filter((line) => {
      // Drop lines strictly inside the top or bottom 8% margins.
      if (line.topRatio < 0.08 || line.topRatio > 0.92) {
        strippedCount += 1;
        return false;
      }

      // Drop standalone page numbers anywhere on the page.
      if (isStandalonePageNumber(line)) {
        strippedCount += 1;
        return false;
      }

      // Drop repeated running headers/footers appearing across pages in top/bottom 12%.
      if (pageCount >= 4 && isHeaderOrFooterCandidate(line)) {
        const key = normalizeHeaderFooterKey(line.text);
        const occurrences = repeatedKeyPages.get(key)?.size ?? 0;
        if (occurrences >= repeatThreshold) {
          strippedCount += 1;
          return false;
        }
      }

      return true;
    })
  );

  return { filteredPages, strippedCount };
}

const CHAPTER_KEYWORD_RE =
  /^(chapter|part|book|prologue|epilogue|introduction|preface|foreword|afterword|appendix|section)\b/i;

const LIST_START_RE = /^([•●◦▪▸\-–—*]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/;

const TERMINAL_PUNCT_RE = /[.!?…"”'’)]$/;

function classifyHeading(
  line: VisualLine,
  medianFontSize: number
): "h1" | "h2" | null {
  const text = line.text.trim();
  if (text.length < 2 || text.length > 160) return null;
  if (/[,;]$/.test(text)) return null;

  const ratio = line.fontSize / medianFontSize;

  if (ratio >= 1.32) {
    return "h1";
  }

  if (ratio >= 1.18 && CHAPTER_KEYWORD_RE.test(text) && text.length <= 120) {
    return "h1";
  }

  if (ratio >= 1.15 && text.length <= 140) {
    return "h2";
  }

  if (
    line.isBold &&
    ratio >= 1.04 &&
    text.length <= 90 &&
    !/[.!?]$/.test(text)
  ) {
    return "h2";
  }

  return null;
}

function appendLineText(existing: string, nextLine: string): string {
  const cleanExisting = existing.replace(/\u00AD/g, "");
  const cleanNext = nextLine.replace(/\u00AD/g, "").trim();
  if (!cleanExisting) return cleanNext;
  if (!cleanNext) return cleanExisting;

  // De-hyphenate mid-word line wraps: "exam-" + "ple" -> "example"
  if (/[A-Za-z]{2,}-$/.test(cleanExisting) && /^[a-z]/.test(cleanNext)) {
    return `${cleanExisting.slice(0, -1)}${cleanNext}`;
  }

  return `${cleanExisting} ${cleanNext}`;
}

function buildContentBlocks(
  filteredPages: VisualLine[][],
  options: ConversionOptions,
  medianFontSize: number
): ContentBlock[] {
  const allLines = filteredPages.flat();
  if (allLines.length === 0) return [];

  // Compute typical vertical line spacing within pages.
  const lineGaps: number[] = [];
  for (const pageLines of filteredPages) {
    for (let i = 1; i < pageLines.length; i += 1) {
      const gap = pageLines[i - 1].y - pageLines[i].y;
      if (gap > medianFontSize * 0.6 && gap < medianFontSize * 3.5) {
        lineGaps.push(gap);
      }
    }
  }
  const medianLineGap = simpleMedian(lineGaps, medianFontSize * 1.35);

  // Per-page body geometry for smart paragraph break detection.
  const pageLeftMargin = new Map<number, number>();
  const pageRightEdge = new Map<number, number>();
  for (const pageLines of filteredPages) {
    if (pageLines.length === 0) continue;
    const bodyLines = pageLines.filter(
      (l) => !options.autoChapters || classifyHeading(l, medianFontSize) === null
    );
    const ref = bodyLines.length >= 2 ? bodyLines : pageLines;
    const left = percentile(
      ref.map((l) => l.x),
      0.15,
      ref[0].x
    );
    const right = percentile(
      ref.map((l) => l.endX),
      0.9,
      Math.max(...ref.map((l) => l.endX))
    );
    pageLeftMargin.set(pageLines[0].pageNumber, left);
    pageRightEdge.set(pageLines[0].pageNumber, right);
  }

  const blocks: ContentBlock[] = [];
  let prevLine: VisualLine | null = null;
  let prevBlockType: ContentBlockType | null = null;

  for (const line of allLines) {
    const headingLevel = options.autoChapters
      ? classifyHeading(line, medianFontSize)
      : null;

    if (headingLevel) {
      const samePage = prevLine !== null && prevLine.pageNumber === line.pageNumber;
      const verticalGap = samePage && prevLine ? prevLine.y - line.y : Infinity;

      // Merge consecutive wrapped heading lines of the same level.
      if (
        prevBlockType === headingLevel &&
        samePage &&
        verticalGap > 0 &&
        verticalGap <= line.fontSize * 1.9 &&
        blocks.length > 0
      ) {
        const lastBlock = blocks[blocks.length - 1];
        lastBlock.text = appendLineText(lastBlock.text, line.text);
      } else {
        blocks.push({ type: headingLevel, text: line.text });
      }

      prevLine = line;
      prevBlockType = headingLevel;
      continue;
    }

    // Body line
    if (!options.smartReflow) {
      blocks.push({ type: "p", text: line.text.replace(/\u00AD/g, "") });
      prevLine = line;
      prevBlockType = "p";
      continue;
    }

    if (prevBlockType !== "p" || blocks.length === 0 || prevLine === null) {
      blocks.push({ type: "p", text: line.text.replace(/\u00AD/g, "") });
      prevLine = line;
      prevBlockType = "p";
      continue;
    }

    let shouldBreak = false;

    const currentIsList = LIST_START_RE.test(line.text);
    const samePage = prevLine.pageNumber === line.pageNumber;
    const prevEndsWithTerminal = TERMINAL_PUNCT_RE.test(prevLine.text);
    const prevEndsWithHyphen = /[A-Za-z]{2,}-$/.test(prevLine.text.replace(/\u00AD/g, ""));

    if (currentIsList) {
      shouldBreak = true;
    } else if (samePage) {
      const gap = prevLine.y - line.y;
      if (gap > medianLineGap * 1.38) {
        shouldBreak = true;
      }

      const leftMargin = pageLeftMargin.get(line.pageNumber) ?? line.x;
      const rightEdge = pageRightEdge.get(line.pageNumber) ?? line.endX;
      const bodyWidth = Math.max(100, rightEdge - leftMargin);
      const prevWidth = prevLine.endX - leftMargin;
      const isIndented = line.x > leftMargin + medianFontSize * 0.9;

      if (isIndented && (prevEndsWithTerminal || prevWidth < bodyWidth * 0.85)) {
        shouldBreak = true;
      }

      if (!prevEndsWithHyphen && prevEndsWithTerminal && prevWidth < bodyWidth * 0.78) {
        shouldBreak = true;
      }
    } else {
      // Cross-page boundary: keep merged if the previous line appears mid-sentence.
      const startsLowercase = /^[a-z]/.test(line.text);
      if (prevEndsWithTerminal && !startsLowercase && !prevEndsWithHyphen) {
        const prevLeft = pageLeftMargin.get(prevLine.pageNumber) ?? prevLine.x;
        const prevRight = pageRightEdge.get(prevLine.pageNumber) ?? prevLine.endX;
        const prevBodyWidth = Math.max(100, prevRight - prevLeft);
        const prevWidth = prevLine.endX - prevLeft;
        const currLeft = pageLeftMargin.get(line.pageNumber) ?? line.x;
        const currIndented = line.x > currLeft + medianFontSize * 0.9;
        if (currIndented || prevWidth < prevBodyWidth * 0.84) {
          shouldBreak = true;
        }
      }
    }

    if (shouldBreak) {
      blocks.push({ type: "p", text: line.text.replace(/\u00AD/g, "") });
    } else {
      const lastBlock = blocks[blocks.length - 1];
      lastBlock.text = appendLineText(lastBlock.text, line.text);
    }

    prevLine = line;
    prevBlockType = "p";
  }

  return blocks.filter((b) => b.text.trim().length > 0);
}

function countWords(blocks: ContentBlock[]): number {
  let count = 0;
  for (const block of blocks) {
    const trimmed = block.text.trim();
    if (!trimmed) continue;
    count += trimmed.split(/\s+/).length;
  }
  return count;
}

function formatChapterFileName(index: number): string {
  return `chapter-${String(index).padStart(3, "0")}.xhtml`;
}

/**
 * Pure transformation stage: converts extracted PDF text geometry into cleaned,
 * reflowed chapters according to user toggles. Runs instantaneously on toggle changes.
 */
export function processPdfToChapters(
  extracted: ExtractedPdfData,
  options: ConversionOptions,
  fallbackTitle?: string
): ProcessedBook {
  const rawPageLines = extracted.pages.map((page) => groupPageItemsIntoLines(page));

  const { filteredPages, strippedCount } = options.stripHeadersFooters
    ? stripHeadersFootersAndPageNumbers(rawPageLines, extracted.pageCount)
    : { filteredPages: rawPageLines, strippedCount: 0 };

  const allRemainingLines = filteredPages.flat();
  const medianFontSize = weightedMedian(
    allRemainingLines.map((line) => ({
      value: line.fontSize,
      weight: Math.max(1, line.text.length),
    }))
  );

  const blocks = buildContentBlocks(filteredPages, options, medianFontSize);
  const titleFallback = fallbackTitle?.trim() || extracted.suggestedTitle || "Chapter 1";

  let chapters: Chapter[] = [];

  if (options.autoChapters && blocks.length > 0) {
    const h1Count = blocks.filter((b) => b.type === "h1").length;
    const h2Count = blocks.filter((b) => b.type === "h2").length;
    const splitTag: ContentBlockType | null =
      h1Count >= 1 ? "h1" : h2Count >= 2 ? "h2" : null;

    if (splitTag) {
      let currentTitle = "Introduction";
      let currentBlocks: ContentBlock[] = [];

      const flushChapter = () => {
        if (currentBlocks.length === 0) return;
        const idx = chapters.length + 1;
        chapters.push({
          id: `chapter-${idx}`,
          fileName: formatChapterFileName(idx),
          title: currentTitle,
          blocks: currentBlocks,
        });
        currentBlocks = [];
      };

      for (const block of blocks) {
        if (block.type === splitTag && currentBlocks.length > 0) {
          flushChapter();
          currentTitle = block.text.slice(0, 120);
          currentBlocks.push(block);
        } else if (block.type === splitTag && currentBlocks.length === 0) {
          currentTitle = block.text.slice(0, 120);
          currentBlocks.push(block);
        } else {
          currentBlocks.push(block);
        }
      }
      flushChapter();
    }
  }

  if (chapters.length === 0) {
    const fallbackBlocks =
      blocks.length > 0
        ? blocks
        : [
            {
              type: "p" as const,
              text: "No selectable text could be extracted from this PDF. Scanned image-only PDFs require OCR before converting to a reflowable EPUB.",
            },
          ];
    chapters = [
      {
        id: "chapter-1",
        fileName: formatChapterFileName(1),
        title: titleFallback,
        blocks: fallbackBlocks,
      },
    ];
  }

  const allBlocks = chapters.flatMap((c) => c.blocks);
  const paragraphCount = allBlocks.filter((b) => b.type === "p").length;
  const totalWords = countWords(allBlocks);

  return {
    chapters,
    stats: {
      totalWords,
      chapterCount: chapters.length,
      paragraphCount,
      strippedLinesCount: strippedCount,
      medianFontSize: Number(medianFontSize.toFixed(1)),
    },
  };
}

function generateBookUuid(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  // Deterministic-safe RFC4122 v4 fallback for environments without crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatDctermsModified(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function buildContainerXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;
}

function buildStylesCss(): string {
  return `@charset "UTF-8";

body {
  font-family: serif;
  line-height: 1.5;
  margin: 0;
  padding: 0 2%;
}

h1 {
  font-size: 1.5em;
  line-height: 1.25;
  font-weight: bold;
  margin: 1.4em 0 0.8em 0;
  text-align: left;
  page-break-after: avoid;
  break-after: avoid;
}

h2 {
  font-size: 1.2em;
  line-height: 1.3;
  font-weight: bold;
  margin: 1.2em 0 0.5em 0;
  text-align: left;
  page-break-after: avoid;
  break-after: avoid;
}

p {
  margin: 0;
  text-indent: 0;
  orphans: 2;
  widows: 2;
}

p + p {
  text-indent: 1.25em;
  margin-top: 0.2em;
}

h1 + p,
h2 + p {
  text-indent: 0;
}

.cover-wrapper {
  text-align: center;
  margin: 0;
  padding: 0;
}

img.cover-image {
  max-width: 100%;
  max-height: 100%;
  height: auto;
  width: auto;
  display: block;
  margin: 0 auto;
}

nav#toc ol {
  list-style-type: none;
  padding-left: 0;
  margin: 0.5em 0;
}

nav#toc li {
  margin: 0.4em 0;
}
`;
}

function buildCoverXhtml(title: string, language: string, coverFileName: string): string {
  const safeTitle = escapeXml(title || "Cover");
  const safeLang = escapeXml(language || "en");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}">
<head>
  <meta charset="UTF-8"/>
  <title>${safeTitle} — Cover</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body epub:type="cover">
  <div class="cover-wrapper">
    <img class="cover-image" src="images/${coverFileName}" alt="${safeTitle}"/>
  </div>
</body>
</html>
`;
}

function buildChapterXhtml(chapter: Chapter, language: string): string {
  const safeLang = escapeXml(language || "en");
  const safeTitle = escapeXml(chapter.title);
  const bodyHtml = chapter.blocks
    .map((block) => {
      const escaped = escapeXml(block.text);
      return `  <${block.type}>${escaped}</${block.type}>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}">
<head>
  <meta charset="UTF-8"/>
  <title>${safeTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}

function buildNavXhtml(
  chapters: Chapter[],
  language: string,
  hasCover: boolean
): string {
  const safeLang = escapeXml(language || "en");
  const tocItems = chapters
    .map(
      (chapter) =>
        `      <li><a href="${escapeXml(chapter.fileName)}">${escapeXml(chapter.title)}</a></li>`
    )
    .join("\n");

  const coverLandmark = hasCover
    ? `      <li><a epub:type="cover" href="cover.xhtml">Cover</a></li>\n`
    : "";
  const firstChapter = chapters[0];
  const startLandmark = firstChapter
    ? `      <li><a epub:type="bodymatter" href="${escapeXml(firstChapter.fileName)}">Start Reading</a></li>\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}">
<head>
  <meta charset="UTF-8"/>
  <title>Table of Contents</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
${tocItems}
    </ol>
  </nav>
  <nav epub:type="landmarks" id="landmarks" hidden="hidden">
    <h2>Landmarks</h2>
    <ol>
${coverLandmark}      <li><a epub:type="toc" href="nav.xhtml">Table of Contents</a></li>
${startLandmark}    </ol>
  </nav>
</body>
</html>
`;
}

function buildTocNcx(
  chapters: Chapter[],
  title: string,
  author: string,
  uid: string
): string {
  const navPoints = chapters
    .map(
      (chapter, index) => `    <navPoint id="navPoint-${index + 1}" playOrder="${index + 1}">
      <navLabel>
        <text>${escapeXml(chapter.title)}</text>
      </navLabel>
      <content src="${escapeXml(chapter.fileName)}"/>
    </navPoint>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(uid)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>${escapeXml(title)}</text>
  </docTitle>
  <docAuthor>
    <text>${escapeXml(author)}</text>
  </docAuthor>
  <navMap>
${navPoints}
  </navMap>
</ncx>
`;
}

function buildContentOpf(
  book: ProcessedBook,
  metadata: BookMetadata,
  uid: string,
  modified: string,
  cover: { fileName: string; mimeType: "image/jpeg" | "image/png" } | null
): string {
  const safeTitle = escapeXml(metadata.title.trim() || "Untitled Book");
  const safeAuthor = escapeXml(metadata.author.trim() || "Unknown Author");
  const safeLang = escapeXml(metadata.language.trim() || "en");

  const coverMeta = cover
    ? `    <meta name="cover" content="cover-image"/>\n`
    : "";

  const coverManifest = cover
    ? `    <item id="cover-image" href="images/${escapeXml(cover.fileName)}" media-type="${cover.mimeType}" properties="cover-image"/>\n    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>\n`
    : "";

  const chapterManifest = book.chapters
    .map(
      (chapter) =>
        `    <item id="${escapeXml(chapter.id)}" href="${escapeXml(chapter.fileName)}" media-type="application/xhtml+xml"/>`
    )
    .join("\n");

  const coverSpine = cover ? `    <itemref idref="cover-page" linear="no"/>\n` : "";
  const chapterSpine = book.chapters
    .map((chapter) => `    <itemref idref="${escapeXml(chapter.id)}"/>`)
    .join("\n");

  const coverGuide = cover
    ? `    <reference type="cover" title="Cover" href="cover.xhtml"/>\n`
    : "";
  const firstChapter = book.chapters[0];
  const textGuide = firstChapter
    ? `    <reference type="text" title="Start" href="${escapeXml(firstChapter.fileName)}"/>\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(uid)}</dc:identifier>
    <dc:title>${safeTitle}</dc:title>
    <dc:creator id="creator">${safeAuthor}</dc:creator>
    <dc:language>${safeLang}</dc:language>
    <meta property="dcterms:modified">${escapeXml(modified)}</meta>
${coverMeta}  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="styles.css" media-type="text/css"/>
${coverManifest}${chapterManifest}
  </manifest>
  <spine toc="ncx">
${coverSpine}${chapterSpine}
  </spine>
  <guide>
${coverGuide}    <reference type="toc" title="Table of Contents" href="nav.xhtml"/>
${textGuide}  </guide>
</package>
`;
}

/**
 * Builds the JSZip archive following strict EPUB 3 + legacy Kindle requirements.
 */
export function buildKindleEpubZip(
  book: ProcessedBook,
  metadata: BookMetadata,
  cover: CoverImage | null
): JSZip {
  const zip = new JSZip();
  const title = metadata.title.trim() || "Untitled Book";
  const author = metadata.author.trim() || "Unknown Author";
  const language = metadata.language.trim() || "en";
  const uid = `urn:uuid:${generateBookUuid()}`;
  const modified = formatDctermsModified();

  // MUST be first entry, stored uncompressed, exact 20 bytes with no trailing newline.
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml", buildContainerXml());
  zip.file("OEBPS/styles.css", buildStylesCss());

  let coverSpec: { fileName: string; mimeType: "image/jpeg" | "image/png" } | null = null;
  if (cover && cover.bytes.byteLength > 0) {
    const ext = cover.mimeType === "image/png" ? "png" : "jpg";
    const coverFileName = `cover.${ext}`;
    coverSpec = { fileName: coverFileName, mimeType: cover.mimeType };
    zip.file(`OEBPS/images/${coverFileName}`, cover.bytes, {
      compression: "STORE",
    });
    zip.file("OEBPS/cover.xhtml", buildCoverXhtml(title, language, coverFileName));
  }

  for (const chapter of book.chapters) {
    zip.file(`OEBPS/${chapter.fileName}`, buildChapterXhtml(chapter, language));
  }

  zip.file("OEBPS/nav.xhtml", buildNavXhtml(book.chapters, language, coverSpec !== null));
  zip.file("OEBPS/toc.ncx", buildTocNcx(book.chapters, title, author, uid));
  zip.file("OEBPS/content.opf", buildContentOpf(book, { title, author, language }, uid, modified, coverSpec));

  return zip;
}

/**
 * Packages a ProcessedBook into a Kindle-ready EPUB 3 Blob entirely in the browser.
 */
export async function buildKindleEpubBlob(
  book: ProcessedBook,
  metadata: BookMetadata,
  cover: CoverImage | null
): Promise<Blob> {
  const zip = buildKindleEpubZip(book, metadata, cover);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/epub+zip",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function renderPageOneAsCover(
  pdfPage: PDFPageProxy
): Promise<CoverImage | null> {
  const baseViewport = pdfPage.getViewport({ scale: 1 });
  if (baseViewport.width <= 0 || baseViewport.height <= 0) return null;

  const targetWidth = 1000;
  const maxHeight = 1600;
  const scale = Math.min(targetWidth / baseViewport.width, maxHeight / baseViewport.height, 2.5);
  const viewport = pdfPage.getViewport({ scale });

  const width = Math.max(1, Math.floor(viewport.width));
  const height = Math.max(1, Math.floor(viewport.height));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Fill white first so transparent PDF pages never render black in JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  await pdfPage.render({
    canvas,
    viewport,
    background: "#ffffff",
  }).promise;

  const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
  const bytes = dataUrlToBytes(dataUrl);

  // Release canvas memory promptly.
  canvas.width = 0;
  canvas.height = 0;

  return {
    bytes,
    dataUrl,
    mimeType: "image/jpeg",
    width,
    height,
  };
}

/**
 * Extracts text geometry, metadata, and Page 1 cover image from a PDF File
 * using pdfjs-dist locally in the browser Web Worker.
 */
export async function extractPdfDocument(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void
): Promise<ExtractedPdfData> {
  if (typeof window === "undefined") {
    throw new Error("PDF extraction must run in the browser.");
  }

  onProgress?.({
    phase: "loading",
    currentPage: 0,
    totalPages: 0,
    percent: 4,
  });

  // Dynamic import keeps pdfjs-dist out of Next.js SSR bundles.
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;

  try {
    const totalPages = pdf.numPages;
    let suggestedTitle = cleanTitleFromFilename(file.name);
    let suggestedAuthor = "";

    try {
      const meta = await pdf.getMetadata();
      const info = meta?.info as Record<string, unknown> | undefined;
      if (info && typeof info.Title === "string" && info.Title.trim().length > 0) {
        suggestedTitle = info.Title.trim();
      }
      if (info && typeof info.Author === "string" && info.Author.trim().length > 0) {
        suggestedAuthor = info.Author.trim();
      }
    } catch {
      // Metadata is optional; fall back to filename.
    }

    const pages: ExtractedPage[] = [];
    let extractedCover: CoverImage | null = null;

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const items: RawTextItem[] = [];
      for (const rawItem of textContent.items) {
        if (!("str" in rawItem)) continue;
        const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
        const a = Number(transform[0]) || 0;
        const b = Number(transform[1]) || 0;
        const c = Number(transform[2]) || 0;
        const d = Number(transform[3]) || 0;
        const x = Number(transform[4]) || 0;
        const y = Number(transform[5]) || 0;
        const scaleY = Math.hypot(c, d);
        const scaleX = Math.hypot(a, b);
        const fontSize = scaleY || scaleX || rawItem.height || 12;

        items.push({
          str: rawItem.str,
          x,
          y,
          width: Number(rawItem.width) || 0,
          height: Number(rawItem.height) || fontSize,
          fontSize,
          fontName: rawItem.fontName || "",
          isBold: isLikelyBoldFont(rawItem.fontName || ""),
          hasEOL: Boolean(rawItem.hasEOL),
        });
      }

      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        items,
      });

      if (pageNumber === 1) {
        onProgress?.({
          phase: "cover",
          currentPage: 1,
          totalPages,
          percent: Math.min(92, Math.round((1 / Math.max(1, totalPages)) * 82) + 8),
        });
        try {
          extractedCover = await renderPageOneAsCover(page);
        } catch {
          extractedCover = null;
        }
      }

      page.cleanup();

      const percent = Math.min(96, Math.round((pageNumber / Math.max(1, totalPages)) * 88) + 8);
      onProgress?.({
        phase: "extracting",
        currentPage: pageNumber,
        totalPages,
        percent,
      });
    }

    onProgress?.({
      phase: "done",
      currentPage: totalPages,
      totalPages,
      percent: 100,
    });

    return {
      fileName: file.name,
      fileSize: file.size,
      pageCount: totalPages,
      pages,
      suggestedTitle,
      suggestedAuthor,
      extractedCover,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Reads a user-uploaded custom cover image (JPEG or PNG) locally into a CoverImage.
 */
export async function readCustomCoverImage(file: File): Promise<CoverImage> {
  if (!/^image\/(jpeg|jpg|png)$/i.test(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) {
    throw new Error("Please select a JPEG or PNG image for the cover.");
  }

  const mimeType: "image/jpeg" | "image/png" =
    file.type === "image/png" || /\.png$/i.test(file.name) ? "image/png" : "image/jpeg";

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected cover image."));
    reader.readAsDataURL(file);
  });

  const dimensions = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1000, height: img.naturalHeight || 1600 });
    img.onerror = () => resolve({ width: 1000, height: 1600 });
    img.src = dataUrl;
  });

  return {
    bytes,
    dataUrl,
    mimeType,
    width: dimensions.width,
    height: dimensions.height,
  };
}
