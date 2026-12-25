import JSZip from "jszip";
import type { PDFPageProxy } from "pdfjs-dist";

export type TextDirection = "ltr" | "rtl";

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
  dir?: "ltr" | "rtl" | "ttb";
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

export interface TextQualityReport {
  status: "ok" | "scanned" | "corrupted_encoding";
  readableChars: number;
  suspiciousRatio: number;
  reason?: string;
}

export interface ExtractedPdfData {
  fileName: string;
  fileSize: number;
  pageCount: number;
  pages: ExtractedPage[];
  suggestedTitle: string;
  suggestedAuthor: string;
  suggestedLanguage: string;
  direction: TextDirection;
  textQuality: TextQualityReport;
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
  direction: TextDirection;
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
  isRtl: boolean;
  topRatio: number;
}

const ILLEGAL_XML_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

// Stray BiDi formatting marks that should not linger in extracted text.
// Preserves ZWNJ (\u200C), ZWJ (\u200D), and Arabic diacritics (\u064B-\u065F).
const STRAY_BIDI_CONTROLS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

// Arabic presentation forms A & B (legacy ligatures & shaped glyphs)
const ARABIC_PRESENTATION_FORMS_RE = /[\uFB50-\uFDFF\uFE70-\uFEFF]+/g;

// Core Arabic Unicode characters (excluding diacritics/punctuation for counts)
const ARABIC_LETTER_RE = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const RTL_CHAR_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LTR_LETTER_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/g;
const PRIVATE_USE_RE = /[\uE000-\uF8FF]/g;
const REPLACEMENT_CHAR_RE = /\uFFFD/g;

// Common UTF-8 Arabic byte prefixes mis-decoded as Latin-1 (e.g., "Ø§Ù„")
const ARABIC_MOJIBAKE_RE = /(?:[\u00D8\u00D9][\u0080-\u00BF]){2,}/;

const RTL_LANG_PREFIXES = ["ar", "fa", "ur", "he", "ps", "sd", "ug", "yi", "ckb"];

export function isRtlLanguage(language: string): boolean {
  const normalized = (language || "").trim().toLowerCase();
  return RTL_LANG_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}-`)
  );
}

/**
 * Attempts deterministic repair of UTF-8-as-Latin-1 Arabic mojibake (never guesses text).
 * Returns original text unchanged if bytes are not strictly valid UTF-8 yielding Arabic.
 */
function repairStrictArabicMojibake(text: string): string {
  if (!ARABIC_MOJIBAKE_RE.test(text)) return text;

  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code > 0xff) return text;
    bytes[i] = code;
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const decoded = decoder.decode(bytes);
    const arabicCount = (decoded.match(ARABIC_LETTER_RE) || []).length;
    if (arabicCount >= 2 && !decoded.includes("\uFFFD")) {
      return decoded;
    }
  } catch {
    return text;
  }

  return text;
}

/**
 * Normalizes Arabic presentation-form glyphs (e.g. "ﻻ" -> "لا"), repairs strict
 * UTF-8 mojibake when deterministic, and removes stray invisible BiDi markers.
 */
export function normalizeArabicText(text: string): string {
  if (!text) return text;
  const repaired = repairStrictArabicMojibake(text);
  const withoutControls = repaired.replace(STRAY_BIDI_CONTROLS, "");
  return withoutControls.replace(ARABIC_PRESENTATION_FORMS_RE, (segment) =>
    segment.normalize("NFKC")
  );
}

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
  return normalizeArabicText(text)
    .replace(/\u00A0/g, " ")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function isLikelyBoldFont(fontName: string): boolean {
  return /bold|black|heavy|semibold|demibold|extrabold|medi/i.test(fontName);
}

function countMatches(text: string, re: RegExp): number {
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

/**
 * Detects whether extracted PDF text is readable Unicode, an image-only scan,
 * or corrupted non-Unicode font encoding (so Folio never exports hallucinated/garbled text).
 */
export function analyzeTextQuality(pages: ExtractedPage[]): TextQualityReport {
  let totalNonSpace = 0;
  let readableChars = 0;
  let puaChars = 0;
  let replacementChars = 0;
  let mojibakeHits = 0;

  for (const page of pages) {
    for (const item of page.items) {
      const normalized = normalizeArabicText(item.str);
      const compact = normalized.replace(/\s+/g, "");
      if (!compact) continue;
      totalNonSpace += compact.length;

      const pua = countMatches(compact, PRIVATE_USE_RE);
      const rep = countMatches(compact, REPLACEMENT_CHAR_RE);
      puaChars += pua;
      replacementChars += rep;

      if (ARABIC_MOJIBAKE_RE.test(item.str) && item.str === normalized) {
        mojibakeHits += 1;
      }

      const arabicLetters = countMatches(compact, ARABIC_LETTER_RE);
      const ltrLetters = countMatches(compact, LTR_LETTER_RE);
      const digits = countMatches(compact, /[0-9\u0660-\u0669\u06F0-\u06F9]/g);
      const otherLetters = countMatches(
        compact,
        /[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g
      );
      readableChars += arabicLetters + ltrLetters + digits + otherLetters;
    }
  }

  const suspiciousChars = puaChars + replacementChars;
  const suspiciousRatio = suspiciousChars / Math.max(1, totalNonSpace);

  if (totalNonSpace === 0) {
    return {
      status: "scanned",
      readableChars,
      suspiciousRatio: 1,
      reason:
        "No embedded Unicode text layer was found (likely a scanned image-only PDF).",
    };
  }

  if (
    suspiciousRatio >= 0.08 ||
    (replacementChars >= 5 && suspiciousRatio >= 0.03) ||
    mojibakeHits >= 3
  ) {
    return {
      status: "corrupted_encoding",
      readableChars,
      suspiciousRatio: Number(suspiciousRatio.toFixed(3)),
      reason:
        "Corrupted or non-Unicode font encoding detected (missing ToUnicode CMap).",
    };
  }

  if (readableChars < 3) {
    return {
      status: "scanned",
      readableChars,
      suspiciousRatio: 1,
      reason:
        "No embedded Unicode text layer was found (likely a scanned image-only PDF).",
    };
  }

  return {
    status: "ok",
    readableChars,
    suspiciousRatio: Number(suspiciousRatio.toFixed(3)),
  };
}

function detectLanguageAndDirection(pages: ExtractedPage[]): {
  language: string;
  direction: TextDirection;
} {
  let arabicCount = 0;
  let ltrCount = 0;

  for (const page of pages) {
    for (const item of page.items) {
      const normalized = normalizeArabicText(item.str);
      arabicCount += countMatches(normalized, ARABIC_LETTER_RE);
      ltrCount += countMatches(normalized, LTR_LETTER_RE);
    }
  }

  const totalLetters = arabicCount + ltrCount;
  if (totalLetters > 0 && arabicCount / totalLetters >= 0.3) {
    return { language: "ar", direction: "rtl" };
  }

  return { language: "en", direction: "ltr" };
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

function classifyItemDirection(item: RawTextItem): "rtl" | "ltr" | "neutral" {
  const normalized = normalizeArabicText(item.str);
  // Arabic combining diacritics (tashkeel) are always RTL.
  if (/^[\u064B-\u065F\u0670]+$/.test(normalized.trim())) return "rtl";
  const rtlChars = countMatches(normalized, RTL_CHAR_RE);
  const ltrChars = countMatches(normalized, LTR_LETTER_RE);
  const hasDigits = /[0-9\u0660-\u0669]/.test(normalized);

  if (rtlChars > 0 && rtlChars >= ltrChars) return "rtl";
  if (ltrChars > 0) return "ltr";
  if (hasDigits) {
    return item.dir === "rtl" ? "rtl" : "ltr";
  }
  if (item.dir === "rtl") return "rtl";
  return "neutral";
}

function getItemWidth(item: RawTextItem, text: string): number {
  const size = item.fontSize > 0 ? item.fontSize : 12;
  return item.width > 0 ? item.width : text.length * size * 0.5;
}

/**
 * Joins items inside a single directional run, computing horizontal gap in reading order.
 */
function joinRunItems(
  items: RawTextItem[],
  runDir: "rtl" | "ltr"
): string {
  const ordered = runDir === "rtl" ? [...items].reverse() : items;
  let out = "";
  let prevEdge: number | null = null;

  for (const item of ordered) {
    const raw = normalizeArabicText(item.str).replace(/\u00A0/g, " ");
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const size = item.fontSize > 0 ? item.fontSize : 12;
    const width = getItemWidth(item, trimmed);

    if (prevEdge !== null) {
      const gap = runDir === "rtl" ? prevEdge - (item.x + width) : item.x - prevEdge;
      const alreadySpaced =
        /\s$/.test(out) ||
        /^\s/.test(raw) ||
        /[\u064B-\u065F\u0670]$/.test(out);
      if (!alreadySpaced && gap > size * 0.16) {
        out += " ";
      }
    }

    out += trimmed;
    prevEdge = runDir === "rtl" ? item.x : Math.max(prevEdge ?? item.x, item.x + width);
  }

  return out;
}

/**
 * Reconstructs a visual line with run-aware BiDi ordering so Arabic lines read
 * right-to-left while preserving embedded LTR segments (English terms & numbers).
 */
function reconstructLineText(rowItems: RawTextItem[]): {
  text: string;
  isRtl: boolean;
  minX: number;
  maxEndX: number;
} {
  // Always start sorted spatially left-to-right.
  const sortedByX = [...rowItems].sort((a, b) => a.x - b.x);

  // Move zero-width Arabic combining marks (tashkeel) immediately BEFORE their host base
  // glyph in spatial LTR order so reversing for RTL emits base+mark (e.g. "ض" + "ً" = "ضًا").
  const isArabicMark = (it: RawTextItem) =>
    /^[\u064B-\u065F\u0670]+$/.test(normalizeArabicText(it.str).trim());
  const baseItems = sortedByX.filter((it) => !isArabicMark(it));
  const markItems = sortedByX.filter((it) => isArabicMark(it));
  const spatial = [...baseItems];
  for (const mark of markItems) {
    let targetIdx = spatial.findIndex((candidate) => {
      if (isArabicMark(candidate)) return false;
      const w = getItemWidth(candidate, normalizeArabicText(candidate.str).trim());
      return mark.x >= candidate.x - 2 && mark.x <= candidate.x + w + 2;
    });
    if (targetIdx === -1) {
      targetIdx = spatial.findIndex((candidate) => candidate.x >= mark.x);
    }
    if (targetIdx === -1) {
      spatial.push(mark);
    } else {
      spatial.splice(targetIdx, 0, mark);
    }
  }

  let minX = spatial[0].x;
  let maxEndX = minX;
  let totalRtl = 0;
  let totalLtr = 0;
  let dirRtlItems = 0;

  for (const item of spatial) {
    const normalized = normalizeArabicText(item.str);
    const trimmed = normalized.trim();
    const width = getItemWidth(item, trimmed);
    minX = Math.min(minX, item.x);
    maxEndX = Math.max(maxEndX, item.x + width);
    totalRtl += countMatches(normalized, RTL_CHAR_RE);
    totalLtr += countMatches(normalized, LTR_LETTER_RE);
    if (item.dir === "rtl") dirRtlItems += 1;
  }

  const lineIsRtl =
    totalRtl > 0
      ? totalRtl >= totalLtr * 0.65 || dirRtlItems >= spatial.length * 0.5
      : false;

  if (!lineIsRtl) {
    const text = normalizeWhitespace(joinRunItems(spatial, "ltr"));
    return { text, isRtl: false, minX, maxEndX };
  }

  // First pass: classify each item individually.
  const baseDirs: Array<"rtl" | "ltr" | "neutral"> = spatial.map((item) =>
    classifyItemDirection(item)
  );

  // Second pass: resolve neutral items (e.g. ".", "-", "/", ":") between two LTR items
  // as LTR so tokens like "Next.js 2026" or "user@example.com" stay intact in RTL lines.
  const resolvedDirs: Array<"rtl" | "ltr"> = baseDirs.map((d, idx) => {
    if (d !== "neutral") return d;

    let prevDir: "rtl" | "ltr" | null = null;
    for (let j = idx - 1; j >= 0; j -= 1) {
      if (baseDirs[j] !== "neutral") {
        prevDir = baseDirs[j] as "rtl" | "ltr";
        break;
      }
    }

    let nextDir: "rtl" | "ltr" | null = null;
    for (let j = idx + 1; j < baseDirs.length; j += 1) {
      if (baseDirs[j] !== "neutral") {
        nextDir = baseDirs[j] as "rtl" | "ltr";
        break;
      }
    }

    if (prevDir === "ltr" && nextDir === "ltr") {
      return "ltr";
    }
    return "rtl";
  });

  // Group spatially-ordered items into contiguous directional runs.
  const runs: Array<{ dir: "rtl" | "ltr"; items: RawTextItem[] }> = [];
  for (let i = 0; i < spatial.length; i += 1) {
    const item = spatial[i];
    const effectiveDir = resolvedDirs[i];
    const prevRun = runs[runs.length - 1];
    if (prevRun && prevRun.dir === effectiveDir) {
      prevRun.items.push(item);
    } else {
      runs.push({ dir: effectiveDir, items: [item] });
    }
  }

  // For RTL lines, reading order iterates runs from rightmost to leftmost.
  const parts: string[] = [];
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    const run = runs[i];
    const part = joinRunItems(run.items, run.dir).trim();
    if (part) parts.push(part);
  }

  const text = normalizeWhitespace(parts.join(" "));
  return { text, isRtl: true, minX, maxEndX };
}

function groupPageItemsIntoLines(page: ExtractedPage): VisualLine[] {
  const usable = page.items.filter(
    (item) => normalizeArabicText(item.str).replace(/\u00A0/g, " ").trim().length > 0
  );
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

  rows.sort((a, b) => b.avgY - a.avgY);

  const lines: VisualLine[] = [];
  for (const row of rows) {
    const { text, isRtl, minX, maxEndX } = reconstructLineText(row.items);
    if (!text) continue;

    let weightedBold = 0;
    let totalChars = 0;
    const fontSamples: Array<{ value: number; weight: number }> = [];

    for (const item of row.items) {
      const trimmed = normalizeArabicText(item.str).trim();
      if (!trimmed) continue;
      const size = item.fontSize > 0 ? item.fontSize : 12;
      const charWeight = trimmed.length;
      totalChars += charWeight;
      if (item.isBold) weightedBold += charWeight;
      fontSamples.push({ value: size, weight: charWeight });
    }

    const fontSize = weightedMedian(fontSamples);
    const topRatio = page.height > 0 ? 1 - row.avgY / page.height : 0.5;

    lines.push({
      pageNumber: page.pageNumber,
      pageWidth: page.width,
      pageHeight: page.height,
      text,
      x: minX,
      endX: maxEndX,
      y: row.avgY,
      fontSize,
      isBold: totalChars > 0 && weightedBold / totalChars >= 0.6,
      isRtl,
      topRatio,
    });
  }

  return lines;
}

function toAsciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function isStandalonePageNumber(line: VisualLine): boolean {
  const t = toAsciiDigits(line.text).trim();
  if (/^[-–—·•\s]*\d{1,5}[-–—·•\s]*$/.test(t)) return true;
  if (/^page\s+\d{1,5}(\s*(of|\/)\s*\d{1,5})?$/i.test(t)) return true;
  if (/^(?:صفحة|ص|صفحه)\s*\d{1,5}(\s*(?:من|\/)\s*\d{1,5})?$/i.test(t)) return true;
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
  return toAsciiDigits(text)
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
      if (line.topRatio < 0.08 || line.topRatio > 0.92) {
        strippedCount += 1;
        return false;
      }

      if (isStandalonePageNumber(line)) {
        strippedCount += 1;
        return false;
      }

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
  /^(chapter|part|book|prologue|epilogue|introduction|preface|foreword|afterword|appendix|section|الفصل|فصل|الباب|باب|الجزء|جزء|القسم|قسم|المقدمة|مقدمة|الخاتمة|خاتمة|تمهيد|ملحق|المبحث|مبحث)\b/i;

const LIST_START_RE = /^([•●◦▪▸\-–—*]|\d{1,3}[.)]|[\u0660-\u0669]{1,3}[.)]|[a-zA-Z][.)])\s+/;

const TERMINAL_PUNCT_RE = /[.!?…؟؛"”'’)»]$/;

function classifyHeading(
  line: VisualLine,
  medianFontSize: number
): "h1" | "h2" | null {
  const text = line.text.trim();
  if (text.length < 2 || text.length > 160) return null;
  if (/[,;،؛]$/.test(text)) return null;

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
    !/[.!?؟]$/.test(text)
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

  // De-hyphenate Latin mid-word line wraps only: "exam-" + "ple" -> "example"
  // Never de-hyphenate Arabic words.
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
    const prevEndsWithHyphen = /[A-Za-z]{2,}-$/.test(
      prevLine.text.replace(/\u00AD/g, "")
    );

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

      // Mirror indentation and short-line geometry for RTL paragraphs.
      const prevWidth = prevLine.isRtl
        ? rightEdge - prevLine.x
        : prevLine.endX - leftMargin;
      const isIndented = line.isRtl
        ? line.endX < rightEdge - medianFontSize * 0.9
        : line.x > leftMargin + medianFontSize * 0.9;

      if (isIndented && (prevEndsWithTerminal || prevWidth < bodyWidth * 0.85)) {
        shouldBreak = true;
      }

      if (
        !prevEndsWithHyphen &&
        prevEndsWithTerminal &&
        prevWidth < bodyWidth * 0.78
      ) {
        shouldBreak = true;
      }
    } else {
      const startsLowercase = /^[a-z]/.test(line.text);
      if (prevEndsWithTerminal && !startsLowercase && !prevEndsWithHyphen) {
        const prevLeft = pageLeftMargin.get(prevLine.pageNumber) ?? prevLine.x;
        const prevRight = pageRightEdge.get(prevLine.pageNumber) ?? prevLine.endX;
        const prevBodyWidth = Math.max(100, prevRight - prevLeft);
        const prevWidth = prevLine.isRtl
          ? prevRight - prevLine.x
          : prevLine.endX - prevLeft;
        const currLeft = pageLeftMargin.get(line.pageNumber) ?? line.x;
        const currRight = pageRightEdge.get(line.pageNumber) ?? line.endX;
        const currIndented = line.isRtl
          ? line.endX < currRight - medianFontSize * 0.9
          : line.x > currLeft + medianFontSize * 0.9;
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

  const rtlLines = allRemainingLines.filter((l) => l.isRtl).length;
  const direction: TextDirection =
    extracted.direction === "rtl" ||
    (allRemainingLines.length > 0 && rtlLines >= allRemainingLines.length * 0.45)
      ? "rtl"
      : "ltr";

  const blocks = buildContentBlocks(filteredPages, options, medianFontSize);
  const titleFallback =
    fallbackTitle?.trim() ||
    extracted.suggestedTitle ||
    (direction === "rtl" ? "الفصل الأول" : "Chapter 1");

  let chapters: Chapter[] = [];

  if (options.autoChapters && blocks.length > 0) {
    const h1Count = blocks.filter((b) => b.type === "h1").length;
    const h2Count = blocks.filter((b) => b.type === "h2").length;
    const splitTag: ContentBlockType | null =
      h1Count >= 1 ? "h1" : h2Count >= 2 ? "h2" : null;

    if (splitTag) {
      let currentTitle = direction === "rtl" ? "مقدمة" : "Introduction";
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
              text:
                direction === "rtl"
                  ? "لم يُعثر على نص قابل للتحديد داخل ملف PDF هذا. تتطلب ملفات الصور الممسوحة ضوئياً معالجة OCR قبل التحويل إلى EPUB."
                  : "No selectable text could be extracted from this PDF. Scanned image-only PDFs require OCR before converting to a reflowable EPUB.",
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
    direction,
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
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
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

html[dir="rtl"] body {
  direction: rtl;
  text-align: right;
  line-height: 1.8;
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

html[dir="rtl"] h1 {
  text-align: right;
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

html[dir="rtl"] h2 {
  text-align: right;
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

html[dir="rtl"] p + p {
  text-indent: 0;
  margin-top: 0.5em;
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
  padding-right: 0;
  margin: 0.5em 0;
}

nav#toc li {
  margin: 0.4em 0;
}
`;
}

function buildCoverXhtml(
  title: string,
  language: string,
  direction: TextDirection,
  coverFileName: string
): string {
  const safeTitle = escapeXml(title || "Cover");
  const safeLang = escapeXml(language || "en");
  const dirAttr = direction === "rtl" ? ' dir="rtl"' : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}"${dirAttr}>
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

function buildChapterXhtml(
  chapter: Chapter,
  language: string,
  direction: TextDirection
): string {
  const safeLang = escapeXml(language || "en");
  const safeTitle = escapeXml(chapter.title);
  const dirAttr = direction === "rtl" ? ' dir="rtl"' : "";
  const bodyHtml = chapter.blocks
    .map((block) => {
      const escaped = escapeXml(block.text);
      return `  <${block.type}>${escaped}</${block.type}>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}"${dirAttr}>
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
  direction: TextDirection,
  hasCover: boolean
): string {
  const safeLang = escapeXml(language || "en");
  const dirAttr = direction === "rtl" ? ' dir="rtl"' : "";
  const isArabic = language.toLowerCase().startsWith("ar");
  const tocTitle = isArabic ? "فهرس المحتويات" : "Table of Contents";
  const coverLabel = isArabic ? "الغلاف" : "Cover";
  const startLabel = isArabic ? "بداية القراءة" : "Start Reading";

  const tocItems = chapters
    .map(
      (chapter) =>
        `      <li><a href="${escapeXml(chapter.fileName)}">${escapeXml(chapter.title)}</a></li>`
    )
    .join("\n");

  const coverLandmark = hasCover
    ? `      <li><a epub:type="cover" href="cover.xhtml">${escapeXml(coverLabel)}</a></li>\n`
    : "";
  const firstChapter = chapters[0];
  const startLandmark = firstChapter
    ? `      <li><a epub:type="bodymatter" href="${escapeXml(firstChapter.fileName)}">${escapeXml(startLabel)}</a></li>\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}"${dirAttr}>
<head>
  <meta charset="UTF-8"/>
  <title>${escapeXml(tocTitle)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>${escapeXml(tocTitle)}</h1>
    <ol>
${tocItems}
    </ol>
  </nav>
  <nav epub:type="landmarks" id="landmarks" hidden="hidden">
    <h2>Landmarks</h2>
    <ol>
${coverLandmark}      <li><a epub:type="toc" href="nav.xhtml">${escapeXml(tocTitle)}</a></li>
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
  direction: TextDirection,
  uid: string,
  modified: string,
  cover: { fileName: string; mimeType: "image/jpeg" | "image/png" } | null
): string {
  const safeTitle = escapeXml(metadata.title.trim() || "Untitled Book");
  const safeAuthor = escapeXml(metadata.author.trim() || "Unknown Author");
  const safeLang = escapeXml(metadata.language.trim() || "en");
  const isArabic = metadata.language.toLowerCase().startsWith("ar");
  const tocGuideTitle = isArabic ? "فهرس المحتويات" : "Table of Contents";
  const coverGuideTitle = isArabic ? "الغلاف" : "Cover";
  const startGuideTitle = isArabic ? "البداية" : "Start";
  const spineDirAttr =
    direction === "rtl" ? ' page-progression-direction="rtl"' : "";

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
    ? `    <reference type="cover" title="${escapeXml(coverGuideTitle)}" href="cover.xhtml"/>\n`
    : "";
  const firstChapter = book.chapters[0];
  const textGuide = firstChapter
    ? `    <reference type="text" title="${escapeXml(startGuideTitle)}" href="${escapeXml(firstChapter.fileName)}"/>\n`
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
  <spine toc="ncx"${spineDirAttr}>
${coverSpine}${chapterSpine}
  </spine>
  <guide>
${coverGuide}    <reference type="toc" title="${escapeXml(tocGuideTitle)}" href="nav.xhtml"/>
${textGuide}  </guide>
</package>
`;
}

/**
 * Builds the JSZip archive following strict EPUB 3 + RTL + legacy Kindle requirements.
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
  const direction: TextDirection =
    isRtlLanguage(language) || book.direction === "rtl" ? "rtl" : "ltr";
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
    zip.file(
      "OEBPS/cover.xhtml",
      buildCoverXhtml(title, language, direction, coverFileName)
    );
  }

  for (const chapter of book.chapters) {
    zip.file(
      `OEBPS/${chapter.fileName}`,
      buildChapterXhtml(chapter, language, direction)
    );
  }

  zip.file(
    "OEBPS/nav.xhtml",
    buildNavXhtml(book.chapters, language, direction, coverSpec !== null)
  );
  zip.file("OEBPS/toc.ncx", buildTocNcx(book.chapters, title, author, uid));
  zip.file(
    "OEBPS/content.opf",
    buildContentOpf(
      book,
      { title, author, language },
      direction,
      uid,
      modified,
      coverSpec
    )
  );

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

/**
 * Packages multiple converted EPUB blobs into a single .zip archive, safely
 * deduplicating colliding filenames.
 */
export async function buildBatchEpubsZip(
  items: Array<{ fileName: string; epubBlob: Blob }>
): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of items) {
    const cleanName = sanitizeDownloadFilename(item.fileName);
    const key = cleanName.toLowerCase();
    const count = usedNames.get(key) ?? 0;
    usedNames.set(key, count + 1);

    const finalName =
      count === 0
        ? cleanName
        : cleanName.replace(/\.epub$/i, ` (${count + 1}).epub`);

    zip.file(finalName, item.epubBlob, { compression: "STORE" });
  }

  return zip.generateAsync({
    type: "blob",
    mimeType: "application/zip",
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
  const scale = Math.min(
    targetWidth / baseViewport.width,
    maxHeight / baseViewport.height,
    2.5
  );
  const viewport = pdfPage.getViewport({ scale });

  const width = Math.max(1, Math.floor(viewport.width));
  const height = Math.max(1, Math.floor(viewport.height));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  await pdfPage.render({
    canvas,
    viewport,
    background: "#ffffff",
  }).promise;

  const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
  const bytes = dataUrlToBytes(dataUrl);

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
 * Extracts text geometry, metadata, Arabic/RTL direction, text integrity report,
 * and Page 1 cover image from a PDF File using self-hosted pdfjs-dist worker & CMaps.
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

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: "/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/standard_fonts/",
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
        suggestedTitle = normalizeArabicText(info.Title).trim();
      }
      if (info && typeof info.Author === "string" && info.Author.trim().length > 0) {
        suggestedAuthor = normalizeArabicText(info.Author).trim();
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
        const transform = Array.isArray(rawItem.transform)
          ? rawItem.transform
          : [1, 0, 0, 1, 0, 0];
        const a = Number(transform[0]) || 0;
        const b = Number(transform[1]) || 0;
        const c = Number(transform[2]) || 0;
        const d = Number(transform[3]) || 0;
        const x = Number(transform[4]) || 0;
        const y = Number(transform[5]) || 0;
        const scaleY = Math.hypot(c, d);
        const scaleX = Math.hypot(a, b);
        const fontSize = scaleY || scaleX || rawItem.height || 12;
        const dir =
          rawItem.dir === "rtl" || rawItem.dir === "ttb" ? rawItem.dir : "ltr";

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
          dir,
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

      const percent = Math.min(
        96,
        Math.round((pageNumber / Math.max(1, totalPages)) * 88) + 8
      );
      onProgress?.({
        phase: "extracting",
        currentPage: pageNumber,
        totalPages,
        percent,
      });
    }

    const textQuality = analyzeTextQuality(pages);
    const { language: suggestedLanguage, direction } =
      detectLanguageAndDirection(pages);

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
      suggestedLanguage,
      direction,
      textQuality,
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
  if (
    !/^image\/(jpeg|jpg|png)$/i.test(file.type) &&
    !/\.(jpe?g|png)$/i.test(file.name)
  ) {
    throw new Error("Please select a JPEG or PNG image for the cover.");
  }

  const mimeType: "image/jpeg" | "image/png" =
    file.type === "image/png" || /\.png$/i.test(file.name)
      ? "image/png"
      : "image/jpeg";

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () =>
      reject(new Error("Could not read the selected cover image."));
    reader.readAsDataURL(file);
  });

  const dimensions = await new Promise<{ width: number; height: number }>(
    (resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          width: img.naturalWidth || 1000,
          height: img.naturalHeight || 1600,
        });
      img.onerror = () => resolve({ width: 1000, height: 1600 });
      img.src = dataUrl;
    }
  );

  return {
    bytes,
    dataUrl,
    mimeType,
    width: dimensions.width,
    height: dimensions.height,
  };
}
