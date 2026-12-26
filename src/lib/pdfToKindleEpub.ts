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
  fontFamily?: string;
  isBold: boolean;
  isItalic?: boolean;
  isCode?: boolean;
  hasEOL: boolean;
  dir?: "ltr" | "rtl" | "ttb";
}

export interface InlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export interface ExtractedImage {
  id: string;
  pageNumber: number;
  x: number;
  y: number; // top edge in PDF coordinates (bigger = higher on page)
  width: number;
  height: number;
  pixelWidth: number;
  pixelHeight: number;
  bytes: Uint8Array;
  dataUrl: string;
  mimeType: "image/jpeg" | "image/png";
  fingerprint: string;
}

export interface ExtractedOutlineItem {
  title: string;
  pageNumber: number;
  level: number;
}

export interface FootnoteEntry {
  id: string;
  marker: string;
  text: string;
  spans: InlineSpan[];
}

export interface ExtractedPage {
  pageNumber: number;
  width: number;
  height: number;
  items: RawTextItem[];
  images?: ExtractedImage[];
}

export interface CoverImage {
  bytes: Uint8Array;
  dataUrl: string;
  mimeType: "image/jpeg" | "image/png";
  width: number;
  height: number;
}

export type TextQualityReasonCode =
  | "ok"
  | "scanned"
  | "pua_or_replacement"
  | "mojibake"
  | "arabic_ligature_ascii_collision";

export interface TextQualityReport {
  status: "ok" | "scanned" | "corrupted_encoding";
  reasonCode: TextQualityReasonCode;
  readableChars: number;
  suspiciousRatio: number;
  corruptedPages: number[];
  reason?: string;
}

export interface OcrOptions {
  languages?: string[];
  signal?: AbortSignal;
  startPage?: number;
  endPage?: number;
  maxWorkers?: number;
  skipCover?: boolean;
  onPartialPages?: (pages: ExtractedPage[], completedCount: number) => void;
  onProgress?: (progress: ExtractionProgress) => void;
}

export type BookLayoutMode = "reflowable" | "fixed";

export interface PageVisualProfile {
  pageNumber: number;
  width: number;
  height: number;
  aspectRatio: number;
  colorfulRatio: number;
  nonWhiteRatio: number;
  darkRatio: number;
}

export interface LayoutAnalysis {
  recommendedMode: BookLayoutMode;
  confidence: "high" | "medium" | "low";
  reason:
    | "native_text"
    | "illustrated_color"
    | "illustrated_spreads"
    | "illustrated_artwork"
    | "scanned_text"
    | "too_few_pages";
  illustratedPageRatio: number;
  avgColorfulRatio: number;
  avgAspectRatio: number;
  sampledPages: number;
  isSpreadLandscape: boolean;
}

export interface FixedLayoutPage {
  pageNumber: number;
  width: number;
  height: number;
  bytes: Uint8Array;
  dataUrl: string;
  mimeType: "image/jpeg";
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
  outline?: ExtractedOutlineItem[];
  metadataSubject?: string;
  layoutAnalysis?: LayoutAnalysis;
}

export interface ExtractionProgress {
  phase: "loading" | "extracting" | "cover" | "ocr" | "rendering" | "done";
  currentPage: number;
  totalPages: number;
  percent: number;
  etaSeconds?: number;
  ocrWorkers?: number;
}

export interface ConversionOptions {
  stripHeadersFooters: boolean;
  smartReflow: boolean;
  autoChapters: boolean;
  includeCover: boolean;
  includeImages?: boolean;
}

export interface BookMetadata {
  title: string;
  author: string;
  language: string;
  subject?: string;
}

export interface RichTextLine {
  text: string;
  spans: InlineSpan[];
}

export type ContentBlock =
  | { type: "h1" | "h2" | "p"; text: string; spans: InlineSpan[] }
  | { type: "blockquote"; text: string; paragraphs: RichTextLine[] }
  | { type: "ul" | "ol"; text: string; items: RichTextLine[] }
  | {
      type: "image";
      text: string;
      image: ExtractedImage;
      caption?: string;
      captionSpans?: InlineSpan[];
    }
  | { type: "hr"; text: string }
  | { type: "pagebreak"; text: string; pageNumber: number };

export type ContentBlockType = ContentBlock["type"];

export interface Chapter {
  id: string;
  fileName: string;
  title: string;
  blocks: ContentBlock[];
  footnotes?: FootnoteEntry[];
  pageNumbers?: number[];
}

export interface BookStats {
  totalWords: number;
  chapterCount: number;
  paragraphCount: number;
  strippedLinesCount: number;
  medianFontSize: number;
  columnsDetectedPages: number;
  imageCount: number;
  footnoteCount: number;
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
  columnIndex: number; // 0 = spanning/single, 1 = first reading column, 2 = second reading column
  columnCount: number;
  columnLeft: number;
  columnRight: number;
  text: string;
  spans: InlineSpan[];
  x: number;
  endX: number;
  y: number;
  fontSize: number;
  isBold: boolean;
  isRtl: boolean;
  topRatio: number;
  isOcr?: boolean;
  endsWithSoftHyphen?: boolean;
}

interface ColumnGroup {
  columnIndex: number;
  columnCount: number;
  items: RawTextItem[];
  boundsLeft: number;
  boundsRight: number;
}

const ILLEGAL_XML_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

// Stray BiDi formatting marks and invisible zero-width chars that should not linger in extracted text.
// Preserves ZWNJ (\u200C), ZWJ (\u200D), and Arabic diacritics (\u064B-\u065F).
const STRAY_BIDI_CONTROLS =
  /[\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

// Non-standard Unicode whitespace characters emitted by PDFs (NBSP, thin/en/em/narrow/ideographic spaces).
const UNICODE_SPACES_RE = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

// Latin typographic presentation ligatures (ﬀ, ﬁ, ﬂ, ﬃ, ﬄ, ﬅ, ﬆ).
const LATIN_LIGATURES_RE = /[\uFB00-\uFB06]/g;

// Arabic presentation forms A & B (legacy ligatures & shaped glyphs)
const ARABIC_PRESENTATION_FORMS_RE = /[\uFB50-\uFDFF\uFE70-\uFEFF]+/g;

// Core Arabic Unicode characters (excluding diacritics/punctuation for counts)
const ARABIC_LETTER_RE =
  /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
// Excludes Arabic-Indic (\u0660-\u0669) and Persian (\u06F0-\u06F9) digits, which are LTR.
const RTL_CHAR_RE =
  /[\u0590-\u05FF\u0600-\u065F\u066A-\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LTR_LETTER_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/g;
const PRIVATE_USE_RE = /[\uE000-\uF8FF]/g;
const REPLACEMENT_CHAR_RE = /\uFFFD/g;
const ARABIC_MARK_ONLY_RE = /^[\u064B-\u065F\u0670]+$/;
const PURE_DIGIT_TOKEN_RE = /^[\s0-9\u0660-\u0669\u06F0-\u06F9.,:/%+-]+$/;
const HAS_DIGIT_RE = /[0-9\u0660-\u0669\u06F0-\u06F9]/;

// Reverse map for Windows-1252 0x80-0x9F characters so UTF-8-as-Win1252 mojibake (e.g. "Ø§Ù„") decodes cleanly.
const WIN1252_REVERSE_MAP: Record<string, number> = {
  "\u20AC": 0x80,
  "\u201A": 0x82,
  "\u0192": 0x83,
  "\u201E": 0x84,
  "\u2026": 0x85,
  "\u2020": 0x86,
  "\u2021": 0x87,
  "\u02C6": 0x88,
  "\u2030": 0x89,
  "\u0160": 0x8a,
  "\u2039": 0x8b,
  "\u0152": 0x8c,
  "\u017D": 0x8e,
  "\u2018": 0x91,
  "\u2019": 0x92,
  "\u201C": 0x93,
  "\u201D": 0x94,
  "\u2022": 0x95,
  "\u2013": 0x96,
  "\u2014": 0x97,
  "\u02DC": 0x98,
  "\u2122": 0x99,
  "\u0161": 0x9a,
  "\u203A": 0x9b,
  "\u0153": 0x9c,
  "\u017E": 0x9e,
  "\u0178": 0x9f,
};

// Common UTF-8 Arabic byte prefixes mis-decoded as Latin-1 or Windows-1252 (e.g., "Ø§Ù„").
const ARABIC_MOJIBAKE_RE =
  /(?:[\u00D8\u00D9][\u0080-\u00BF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018-\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]){2,}/;

// Presentation-form initial vs final codepoints for detecting visually reversed legacy Arabic runs.
const PF_INITIAL_SET = new Set<number>([
  0xfe8b, 0xfe91, 0xfe97, 0xfe9b, 0xfe9f, 0xfea3, 0xfea7, 0xfeb3, 0xfeb7,
  0xfebb, 0xfebf, 0xfec3, 0xfec7, 0xfecb, 0xfecf, 0xfed3, 0xfed7, 0xfedb,
  0xfedf, 0xfee3, 0xfee7, 0xfeeb, 0xfef3,
]);
const PF_FINAL_SET = new Set<number>([
  0xfe82, 0xfe84, 0xfe86, 0xfe88, 0xfe8a, 0xfe8e, 0xfe90, 0xfe92, 0xfe94,
  0xfe96, 0xfe98, 0xfe9a, 0xfe9c, 0xfe9e, 0xfea0, 0xfea2, 0xfea4, 0xfea6,
  0xfea8, 0xfeaa, 0xfeac, 0xfeae, 0xfeb0, 0xfeb2, 0xfeb4, 0xfeb6, 0xfeb8,
  0xfeba, 0xfebc, 0xfebe, 0xfec0, 0xfec2, 0xfec4, 0xfec6, 0xfec8, 0xfeca,
  0xfecc, 0xfece, 0xfed0, 0xfed2, 0xfed4, 0xfed6, 0xfed8, 0xfeda, 0xfedc,
  0xfede, 0xfee0, 0xfee2, 0xfee4, 0xfee6, 0xfee8, 0xfeea, 0xfeec, 0xfef0,
  0xfef2, 0xfef4, 0xfef6, 0xfef8, 0xfefa, 0xfefc,
]);

// Detects Arabic letters (incl. tatweel U+0640) directly glued (zero space) to ASCII
// letters, digits, or stray encoding symbols (characteristic of Adobe InDesign / custom
// Arabic PDF fonts whose /ToUnicode table maps Arabic ligatures to ASCII codes).
// Also catches MacRoman/WinAnsi/C1 control & symbol bytes (Apple Pages / AdobeNaskh exports
// whose multi-letter ligature glyphs lack /ToUnicode entries) and brackets sandwiched
// between Arabic letters (e.g. "ا[ـفكر").
const ARABIC_ASCII_GLUE_RE =
  /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF][A-Za-z0-9^`~|\\$%&\u0080-\u009F\u00A4\u00A5\u00A7\u00AF\u00B0\u00B2\u00B4\u00B7\u00B9\u00BA\u00BC\u00BD\u02DC\u0153\u0161\u0178\u017E\u2020\u2021\u2039\u203A\u2122]|[A-Za-z0-9^`~|\\$%&\u0080-\u009F\u00A4\u00A5\u00A7\u00AF\u00B0\u00B2\u00B4\u00B7\u00B9\u00BA\u00BC\u00BD\u02DC\u0153\u0161\u0178\u017E\u2020\u2021\u2039\u203A\u2122][\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]|[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF][[\]{}][\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]/g;

// Short mixed Latin+digit tokens (e.g. "h5", "f5e", "4a") excluding common acronyms/versions.
const MIXED_ASCII_GARBAGE_TOKEN_RE =
  /^(?=[A-Za-z0-9]{2,5}$)(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]+$/;
const ALLOWED_ALNUM_ACRONYM_RE =
  /^(?:[vV]\d+|[Hh][1-6]|[23][Dd]|[458][KkGg]|[Ss]3|[Ee][Cc]2|[Ww]3[Cc])$/;
const STRAY_ENCODING_SYMBOL_RE = /[\^`~|\\]/;
const ARABIC_YEAR_SUFFIX_RE =
  /\b(?:1[0-9]{3}|20[0-9]{2})[مه](?=$|[\s:.\-–—،؛؟()[\]{}"'«»])/g;
const URL_LIKE_RE = /(?:https?:\/\/|www\.)\S+/gi;
const EMAIL_LIKE_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const RTL_LANG_PREFIXES = [
  "ar",
  "fa",
  "ur",
  "he",
  "ps",
  "sd",
  "ug",
  "yi",
  "ckb",
];

// Matches embedded LTR runs (URLs, emails, accented Latin words/phrases incl. ", " / " & ", or ASCII numbers) inside RTL text.
const EMBEDDED_LTR_RE =
  /(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F0-9._+#/'’:-]*(?:(?:\s*(?:,|&)\s+|\s+)[A-Za-z\u00C0-\u024F0-9][A-Za-z\u00C0-\u024F0-9._+#/'’:-]*)*|[0-9]+(?:[.,:/-][0-9]+)*%?)/g;

// NOTE: "Medium" is a regular text weight (e.g. AdobeNaskh-Medium), not bold.
// NOTE: "Monotype" is a foundry name (e.g. MonotypeCorsiva), not a monospace font.
const BOLD_FONT_RE =
  /bold|black|heavy|semibold|demibold|extrabold|(?:^|[-_])(?:bd|bld|demi)(?:$|[-_])|cmbx/i;
const ITALIC_FONT_RE =
  /italic|oblique|\bslant\b|(?:^|[-_\s,])(?:ital|it)(?:$|[-_\s,])|cmti|cmsl/i;
const CODE_FONT_RE =
  /monospace|(?:^|[-_\s])mono(?:$|[-_\s])|courier|consolas|menlo|monaco|fira\s*code|jetbrains|source\s*code|inconsolata|lucida\s*console|dejavu\s*sans\s*mono/i;

const CHAPTER_KEYWORD_RE =
  /^(?:chapter|part|book|prologue|epilogue|introduction|preface|foreword|afterword|appendix|section|الفصل|فصل|الباب|باب|الجزء|جزء|القسم|قسم|المقدمة|مقدمة|الخاتمة|خاتمة|تمهيد|ملحق|المبحث|مبحث)(?=$|[\s:.\-–—،؛؟()[\]{}"'«»])/i;

const BULLET_MARKER_RE = /^([•●◦▪▸‣⁃*])\s+/;
const DASH_MARKER_RE = /^(-\s+)/;
const NUMBERED_MARKER_RE = /^(\d{1,3}|[\u0660-\u0669]{1,3})[.)]\s+/;

const TERMINAL_PUNCT_RE = /[.!?…؟]["”'’)\]»]*$/;

export function isRtlLanguage(language: string): boolean {
  const normalized = (language || "").trim().toLowerCase();
  return RTL_LANG_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}-`)
  );
}

/**
 * Infers inline style flags from pdfjs font metadata, style entry, and fontName.
 */
export function inferFontStyles(
  fontName: string,
  styleFontFamily?: string,
  commonObj?: Record<string, unknown> | null
): { bold: boolean; italic: boolean; code: boolean; fontFamily: string } {
  const objName =
    commonObj && typeof commonObj.name === "string" ? commonObj.name : "";
  const objCss =
    commonObj &&
    typeof commonObj.cssFontInfo === "object" &&
    commonObj.cssFontInfo !== null
      ? String((commonObj.cssFontInfo as Record<string, unknown>).fontFamily || "")
      : "";
  const combined = `${fontName} ${styleFontFamily || ""} ${objName} ${objCss}`;

  const bold =
    Boolean(commonObj?.bold) ||
    Boolean(commonObj?.black) ||
    BOLD_FONT_RE.test(combined);
  const italic = Boolean(commonObj?.italic) || ITALIC_FONT_RE.test(combined);
  const code =
    Boolean(commonObj?.isMonospace) || CODE_FONT_RE.test(combined);

  return {
    bold,
    italic,
    code,
    fontFamily: styleFontFamily || objName || objCss || "",
  };
}

function sameSpanStyle(a: InlineSpan, b: InlineSpan): boolean {
  return (
    Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    Boolean(a.code) === Boolean(b.code)
  );
}

/**
 * Merges adjacent spans with identical formatting, including bridging pure-whitespace
 * spans between two identically formatted spans (avoids "<em>word1</em> <em>word2</em>").
 */
export function mergeAdjacentSpans(spans: InlineSpan[]): InlineSpan[] {
  const filtered = spans
    .map((s) => ({
      text: s.text,
      bold: Boolean(s.bold),
      italic: Boolean(s.italic),
      code: Boolean(s.code),
    }))
    .filter((s) => s.text.length > 0);

  if (filtered.length === 0) return [];

  // Bridge whitespace-only spans sitting between two identically styled spans.
  for (let i = 1; i < filtered.length - 1; i += 1) {
    if (
      filtered[i].text.trim().length === 0 &&
      sameSpanStyle(filtered[i - 1], filtered[i + 1])
    ) {
      filtered[i].bold = filtered[i - 1].bold;
      filtered[i].italic = filtered[i - 1].italic;
      filtered[i].code = filtered[i - 1].code;
    }
  }

  const merged: InlineSpan[] = [];
  for (const span of filtered) {
    const prev = merged[merged.length - 1];
    if (prev && sameSpanStyle(prev, span)) {
      prev.text += span.text;
    } else {
      merged.push({ ...span });
    }
  }

  // Collapse internal runs of multiple spaces, deduplicate boundary spaces across style changes,
  // and trim outer whitespace on first/last span.
  for (const span of merged) {
    span.text = span.text.replace(/[ \t\r\n]+/g, " ");
  }
  for (let i = 1; i < merged.length; i += 1) {
    if (merged[i - 1].text.endsWith(" ") && merged[i].text.startsWith(" ")) {
      merged[i].text = merged[i].text.slice(1);
    }
  }
  while (merged.length > 0 && merged[0].text.trim().length === 0) {
    merged.shift();
  }
  if (merged.length > 0) {
    merged[0].text = merged[0].text.trimStart();
  }
  while (merged.length > 0 && merged[merged.length - 1].text.trim().length === 0) {
    merged.pop();
  }
  if (merged.length > 0) {
    merged[merged.length - 1].text = merged[merged.length - 1].text.trimEnd();
  }

  return merged.filter((s) => s.text.length > 0);
}

/**
 * Splits RTL text into segments, marking embedded English words, numbers, emails,
 * and URLs with isLtr=true so they can be wrapped in <bdi dir="ltr">...</bdi>.
 */
export function wrapArabicBidiSegments(
  text: string
): Array<{ text: string; isLtr: boolean }> {
  if (!text) return [];
  const segments: Array<{ text: string; isLtr: boolean }> = [];
  let lastIdx = 0;

  EMBEDDED_LTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EMBEDDED_LTR_RE.exec(text)) !== null) {
    let matched = match[0];
    const start = match.index;

    // Exclude trailing sentence punctuation from the isolated LTR span so it stays RTL.
    let trailing = "";
    while (matched.length > 1 && /[.,:;!?)'’\-]$/.test(matched)) {
      trailing = matched.slice(-1) + trailing;
      matched = matched.slice(0, -1);
    }

    if (start > lastIdx) {
      segments.push({ text: text.slice(lastIdx, start), isLtr: false });
    }
    if (matched) {
      segments.push({ text: matched, isLtr: true });
    }
    if (trailing) {
      segments.push({ text: trailing, isLtr: false });
    }
    lastIdx = start + match[0].length;
  }

  if (lastIdx < text.length) {
    segments.push({ text: text.slice(lastIdx), isLtr: false });
  }

  return segments;
}

const INLINE_URL_SPLIT_RE = /(https?:\/\/[^\s<>()]+)/gi;

function escapeTextWithClickableLinks(text: string, isRtl: boolean): string {
  const parts = text.split(INLINE_URL_SPLIT_RE);
  return parts
    .map((part) => {
      if (!part) return "";
      if (/^https?:\/\//i.test(part)) {
        const cleanUrl = part.replace(/[.,;:!?)'"]+$/, "");
        const trailing = part.slice(cleanUrl.length);
        const safeUrl = escapeXml(cleanUrl);
        const link = isRtl
          ? `<a href="${safeUrl}"><bdi dir="ltr">${safeUrl}</bdi></a>`
          : `<a href="${safeUrl}">${safeUrl}</a>`;
        return link + escapeXml(trailing);
      }
      return escapeXml(part);
    })
    .join("");
}

/**
 * Renders merged InlineSpans to strictly XML-escaped XHTML with optional
 * <bdi dir="ltr"> isolation for embedded LTR segments inside RTL content and
 * clickable external hyperlinks.
 */
export function renderSpansToXhtml(
  spans: InlineSpan[],
  isRtl: boolean,
  options?: { omitBold?: boolean }
): string {
  const merged = mergeAdjacentSpans(spans);
  const omitBold = Boolean(options?.omitBold);

  return merged
    .map((span) => {
      let inner = "";
      if (isRtl) {
        inner = wrapArabicBidiSegments(span.text)
          .map((seg) => {
            if (seg.isLtr) {
              if (/^https?:\/\//i.test(seg.text)) {
                const safeUrl = escapeXml(seg.text);
                return `<a href="${safeUrl}"><bdi dir="ltr">${safeUrl}</bdi></a>`;
              }
              const langAttr = /[A-Za-z]/.test(seg.text) ? ' lang="en"' : "";
              return `<bdi dir="ltr"${langAttr}>${escapeXml(seg.text)}</bdi>`;
            }
            return escapeXml(seg.text);
          })
          .join("");
      } else {
        inner = escapeTextWithClickableLinks(span.text, false);
      }

      if (span.code) inner = `<code>${inner}</code>`;
      if (span.italic) inner = `<em>${inner}</em>`;
      if (span.bold && !omitBold) inner = `<strong>${inner}</strong>`;
      return inner;
    })
    .join("");
}

/**
 * Strips a leading list marker prefix from the first span of a line while preserving
 * all remaining inline styling.
 */
function stripLeadingMarkerFromSpans(
  spans: InlineSpan[],
  markerLength: number
): InlineSpan[] {
  let remaining = markerLength;
  const out: InlineSpan[] = [];
  for (const span of spans) {
    if (remaining <= 0) {
      out.push({ ...span });
      continue;
    }
    if (span.text.length <= remaining) {
      remaining -= span.text.length;
      continue;
    }
    out.push({ ...span, text: span.text.slice(remaining) });
    remaining = 0;
  }
  return mergeAdjacentSpans(out);
}

function charToWin1252Byte(ch: string): number | null {
  const code = ch.charCodeAt(0);
  if (code <= 0xff) return code;
  return WIN1252_REVERSE_MAP[ch] ?? null;
}

function tryDecodeMojibakeToken(token: string): string {
  if (!ARABIC_MOJIBAKE_RE.test(token)) return token;
  const bytes = new Uint8Array(token.length);
  for (let i = 0; i < token.length; i += 1) {
    const b = charToWin1252Byte(token[i]);
    if (b === null) return token;
    bytes[i] = b;
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const decoded = decoder.decode(bytes);
    const arabicCount = (decoded.match(ARABIC_LETTER_RE) || []).length;
    if (arabicCount >= 2 && !decoded.includes("\uFFFD")) {
      return decoded;
    }
  } catch {
    return token;
  }

  return token;
}

/**
 * Attempts deterministic repair of UTF-8-as-Latin-1 / Windows-1252 Arabic mojibake
 * per whitespace token so unrelated Unicode punctuation never aborts repair.
 */
function repairStrictArabicMojibake(text: string): string {
  if (!ARABIC_MOJIBAKE_RE.test(text)) return text;
  const full = tryDecodeMojibakeToken(text);
  if (full !== text) return full;

  return text
    .split(/(\s+)/)
    .map((part) => (ARABIC_MOJIBAKE_RE.test(part) ? tryDecodeMojibakeToken(part) : part))
    .join("");
}

/**
 * Detects visually reversed Arabic Presentation Forms segments (e.g. "مﻼﺴﻟا" where
 * final/medial forms sit BEFORE initial forms) and reverses them atomically before NFKC.
 */
function maybeReverseVisualPresentationForms(segment: string): string {
  const chars = Array.from(segment);
  if (chars.length < 3) return segment;

  let firstInitial = -1;
  let lastInitial = -1;
  let firstFinal = -1;
  let lastFinal = -1;

  for (let i = 0; i < chars.length; i += 1) {
    const cp = chars[i].codePointAt(0) ?? 0;
    if (PF_INITIAL_SET.has(cp)) {
      if (firstInitial === -1) firstInitial = i;
      lastInitial = i;
    }
    if (PF_FINAL_SET.has(cp)) {
      if (firstFinal === -1) firstFinal = i;
      lastFinal = i;
    }
  }

  // In visual LTR order, final forms appear before initial forms (e.g. "مﻼﺴﻟا": لا-final at 1, ل-initial at 3).
  if (
    firstFinal !== -1 &&
    lastInitial !== -1 &&
    firstFinal < lastInitial &&
    !(firstInitial !== -1 && firstInitial < firstFinal && lastFinal > lastInitial)
  ) {
    return chars.reverse().join("");
  }

  const first = chars[0].codePointAt(0) ?? 0;
  const last = chars[chars.length - 1].codePointAt(0) ?? 0;
  if (PF_FINAL_SET.has(first) && !PF_INITIAL_SET.has(first) && !PF_FINAL_SET.has(last)) {
    return chars.reverse().join("");
  }
  return segment;
}

/**
 * Normalizes Arabic presentation-form glyphs (e.g. "ﻻ" -> "لا"), repairs strict
 * UTF-8/Win1252 mojibake when deterministic, reverses visually-ordered Presentation Forms,
 * decomposes Latin ligatures (ﬁ, ﬂ, ﬀ), strips justification tatweels between Arabic letters,
 * and removes stray invisible BiDi markers.
 */
export function normalizeArabicText(text: string): string {
  if (!text) return text;
  const sanitized = sanitizeXmlText(text);
  const repaired = repairStrictArabicMojibake(sanitized);
  const withoutControls = repaired.replace(STRAY_BIDI_CONTROLS, "");
  const normalizedArabic = withoutControls.replace(
    ARABIC_PRESENTATION_FORMS_RE,
    (segment) => {
      const ordered = maybeReverseVisualPresentationForms(segment);
      return ordered.normalize("NFKC").replace(/ ([\u064B-\u065F\u0670])/g, "$1");
    }
  );
  const normalizedLigatures = normalizedArabic.replace(
    LATIN_LIGATURES_RE,
    (seg) => seg.normalize("NFKC")
  );
  return normalizedLigatures.replace(
    /([\u0621-\u064A\u066E-\u06D3])\u0640+(?=[\u0621-\u064A\u066E-\u06D3\u064B-\u065F])/g,
    "$1"
  );
}

function countOcrMixedGlueTokens(text: string): number {
  let count = 0;
  for (const tok of text.split(/\s+/)) {
    const clean = tok.replace(/^[()[\]«»"'،؛؟.,!:-]+|[()[\]«»"'،؛؟.,!:-]+$/g, "");
    if (!clean || /^\d{1,4}$/.test(clean)) continue;
    if (
      clean.length >= 3 &&
      /[0-9]/.test(clean) &&
      (/[A-Za-z/*#@^~|\\©:,\u0621-\u064A]/.test(clean))
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Detects whether a line extracted by Arabic-only OCR likely contains embedded
 * English/French text that was misread as random digits/symbols.
 */
export function isLikelyGarbledLatinInArabicOcr(
  text: string,
  confidence?: number
): boolean {
  if (!text) return false;
  // Arabic-only OCR cannot read real Latin letters, so >= 2 ASCII/digit/symbol tokens
  // (excluding clean standalone 4-digit years) strongly indicate a misread English/French citation.
  let asciiTokens = 0;
  for (const tok of text.split(/\s+/)) {
    const clean = tok.replace(/^[()[\]«»"'،؛؟.,!:-]+|[()[\]«»"'،؛؟.,!:-]+$/g, "");
    if (!clean || /^\d{1,4}$/.test(clean) || /^[\u0660-\u0669]{1,4}$/.test(clean)) {
      continue;
    }
    if (/[A-Za-z0-9:*#@^~|\\©]{3,}/.test(clean)) {
      asciiTokens += 1;
    }
  }
  if (asciiTokens >= 2) return true;
  if (countOcrMixedGlueTokens(text) >= 1) return true;

  const asciiSymbolCount = (text.match(/[A-Za-z0-9:*#@^~|\\©]/g) || []).length;
  if (typeof confidence === "number" && confidence < 55 && asciiSymbolCount >= 4) {
    return true;
  }
  return false;
}

/**
 * Cleans scanner artifact symbols, Arabic-Indic zero periods, Latin commas/semicolons
 * attached to Arabic letters, spacing before punctuation, and visually reversed parens.
 */
export function cleanOcrLineText(raw: string, isRtlLine: boolean): string {
  let t = raw
    .replace(/\r?\n/g, " ")
    .replace(/[©®™¦§¤¬^~|`]+/g, " ")
    .replace(/(?:^|\s)_+(?=\s|$)/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();

  if (isRtlLine) {
    // Trailing Arabic-Indic zero is frequently an OCR misread of the Arabic full stop dot.
    t = t
      .replace(/\s+\u0660(?=\s|$)/g, ".")
      .replace(/([\u0621-\u064A\u066E-\u06D3])\s*\u0660$/g, "$1.")
      .replace(/([\u0621-\u064A\u066E-\u06D3]),(?=\s|$)/g, "$1،")
      .replace(/([\u0621-\u064A\u066E-\u06D3]);(?=\s|$)/g, "$1؛");
  }

  t = t.replace(/\s+([،؛؟.,!:])/g, "$1").replace(/[ \t]+/g, " ").trim();

  if (isRtlLine) {
    // Only flip visually reversed ")word(" pairs when the line's first paren is ")"
    // and last paren is "(", so genuine adjacent "(الأول)و(الثاني)" stay untouched.
    const parens = t.match(/[()]/g);
    if (
      parens &&
      parens.length % 2 === 0 &&
      parens[0] === ")" &&
      parens[parens.length - 1] === "("
    ) {
      t = t.replace(/\)(?!\s)([^()\n]{1,40})(?<!\s)\(/g, "($1)");
    }
  }
  return t;
}

/**
 * Removes illegal XML 1.0 control characters, non-characters (U+FFFE/U+FFFF), and
 * unmatched UTF-16 surrogates so strict parsers (Amazon Send to Kindle) never reject the file.
 */
export function sanitizeXmlText(text: string): string {
  return text.replace(ILLEGAL_XML_CHARS, "").replace(LONE_SURROGATE_RE, "");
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
  return unitIdx === 0
    ? `${Math.round(value)} B`
    : `${value.toFixed(1)} ${units[unitIdx]}`;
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
    .replace(UNICODE_SPACES_RE, " ")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function countMatches(text: string, re: RegExp): number {
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

/**
 * Detects broken Arabic PDF font /ToUnicode tables where Arabic ligatures and glyphs
 * are mapped to raw ASCII letters, digits, or symbols (e.g. "ت58", "وأخSقيات",
 * "الـQيوان", "القارية CA جامعة", "أh5 ليا", "إ` جانب").
 *
 * Uses strict zero-space glue + suspicious token rules so genuine bilingual Arabic +
 * English prose (e.g. "Next.js 2026", "EPUB 3", "API", "AI", URLs) has zero false positives.
 */
function detectArabicLigatureCorruption(pages: ExtractedPage[]): number[] {
  const corruptedPages: number[] = [];

  for (const page of pages) {
    if (page.items.length === 0) continue;

    let pageArabicChars = 0;
    for (const item of page.items) {
      const normalized = normalizeArabicText(item.str);
      pageArabicChars += countMatches(normalized, ARABIC_LETTER_RE);
    }
    if (pageArabicChars < 15) continue;

    const lines = groupItemsIntoVisualLines(page, {
      columnIndex: 0,
      columnCount: 1,
      items: page.items,
      boundsLeft: 0,
      boundsRight: page.width > 0 ? page.width : 612,
    });

    let arabicWords = 0;
    let glueHits = 0;
    let garbageTokens = 0;

    for (const line of lines) {
      const cleaned = line.text
        .replace(URL_LIKE_RE, " ")
        .replace(EMAIL_LIKE_RE, " ")
        .replace(ARABIC_YEAR_SUFFIX_RE, " ");

      const lineArabicChars = countMatches(cleaned, ARABIC_LETTER_RE);
      if (lineArabicChars === 0) continue;

      const tokens = cleaned
        .split(/\s+/)
        .map((t) => t.replace(/^[.,:;!?()[\]{}"'«»،؛؟]+|[.,:;!?()[\]{}"'«»،؛؟]+$/g, ""))
        .filter((t) => t.length > 0);

      for (const token of tokens) {
        if (ARABIC_LETTER_RE.test(token)) {
          ARABIC_LETTER_RE.lastIndex = 0;
          arabicWords += 1;
        }
        ARABIC_LETTER_RE.lastIndex = 0;

        // 1. Mid-word zero-space Arabic <-> ASCII/symbol glue
        const tokenGlue = countMatches(token, ARABIC_ASCII_GLUE_RE);
        if (tokenGlue > 0) {
          glueHits += tokenGlue;
          continue;
        }

        // 2. Suspicious standalone ASCII garbage tokens inside Arabic lines
        if (lineArabicChars >= 3) {
          if (STRAY_ENCODING_SYMBOL_RE.test(token)) {
            garbageTokens += 1;
          } else if (/^[A-Za-z]$/.test(token)) {
            garbageTokens += 1;
          } else if (
            MIXED_ASCII_GARBAGE_TOKEN_RE.test(token) &&
            !ALLOWED_ALNUM_ACRONYM_RE.test(token)
          ) {
            garbageTokens += 1;
          }
        }
      }
    }

    if (arabicWords === 0) continue;
    const glueRatio = glueHits / arabicWords;
    const combinedRatio = (glueHits + garbageTokens) / arabicWords;

    const isCorrupted =
      (glueHits >= 3 && glueRatio >= 0.04) ||
      (glueHits >= 2 && glueHits + garbageTokens >= 5 && combinedRatio >= 0.12);

    if (isCorrupted) {
      corruptedPages.push(page.pageNumber);
    }
  }

  return corruptedPages;
}

/**
 * Detects whether extracted PDF text is readable Unicode, an image-only scan,
 * or corrupted non-Unicode font encoding (so Folio never exports hallucinated/garbled text).
 */
export function analyzeTextQuality(
  pages: ExtractedPage[],
  options?: { isOcr?: boolean }
): TextQualityReport {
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
  const allPageNumbers = pages.map((p) => p.pageNumber);

  if (totalNonSpace === 0) {
    return {
      status: "scanned",
      reasonCode: "scanned",
      readableChars,
      suspiciousRatio: 1,
      corruptedPages: allPageNumbers,
      reason:
        "No embedded Unicode text layer was found (likely a scanned image-only PDF).",
    };
  }

  if (
    suspiciousRatio >= 0.08 ||
    (replacementChars >= 5 && suspiciousRatio >= 0.03)
  ) {
    return {
      status: "corrupted_encoding",
      reasonCode: "pua_or_replacement",
      readableChars,
      suspiciousRatio: Number(suspiciousRatio.toFixed(3)),
      corruptedPages: allPageNumbers,
      reason:
        "Corrupted or non-Unicode font encoding detected (missing ToUnicode CMap).",
    };
  }

  if (mojibakeHits >= 3) {
    return {
      status: "corrupted_encoding",
      reasonCode: "mojibake",
      readableChars,
      suspiciousRatio: Number(suspiciousRatio.toFixed(3)),
      corruptedPages: allPageNumbers,
      reason:
        "Corrupted UTF-8/Latin-1 mojibake text encoding detected in the PDF text layer.",
    };
  }

  if (readableChars < 3) {
    return {
      status: "scanned",
      reasonCode: "scanned",
      readableChars,
      suspiciousRatio: 1,
      corruptedPages: allPageNumbers,
      reason:
        "No embedded Unicode text layer was found (likely a scanned image-only PDF).",
    };
  }

  if (!options?.isOcr) {
    const arabicLigaturePages = detectArabicLigatureCorruption(pages);
    if (arabicLigaturePages.length > 0) {
      return {
        status: "corrupted_encoding",
        reasonCode: "arabic_ligature_ascii_collision",
        readableChars,
        suspiciousRatio: Number(
          Math.max(
            suspiciousRatio,
            arabicLigaturePages.length / Math.max(1, pages.length)
          ).toFixed(3)
        ),
        corruptedPages: arabicLigaturePages,
        reason:
          "Broken Arabic PDF font encoding detected: Arabic ligatures are mapped to random ASCII letters and numbers inside words (common in Adobe InDesign/legacy Arabic PDFs). Recover cleanly using High-DPI local OCR.",
      };
    }
  }

  return {
    status: "ok",
    reasonCode: "ok",
    readableChars,
    suspiciousRatio: Number(suspiciousRatio.toFixed(3)),
    corruptedPages: [],
  };
}

export interface LanguageMetadataHints {
  title?: string;
  author?: string;
  fileName?: string;
}

export function detectLanguageAndDirection(
  pages: ExtractedPage[],
  metadataHints?: LanguageMetadataHints
): {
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

  // For image-only scanned PDFs (0 embedded text letters), fall back to PDF metadata & filename.
  if (totalLetters === 0 && metadataHints) {
    const titleAuthorText = normalizeArabicText(
      `${metadataHints.title || ""} ${metadataHints.author || ""}`
    );
    const titleAuthorArabic = countMatches(titleAuthorText, ARABIC_LETTER_RE);
    if (titleAuthorArabic >= 2) {
      return { language: "ar", direction: "rtl" };
    }

    const combinedMetaText = normalizeArabicText(
      `${metadataHints.title || ""} ${metadataHints.author || ""} ${
        metadataHints.fileName || ""
      }`
    );
    const metaArabic = countMatches(combinedMetaText, ARABIC_LETTER_RE);
    const metaLtr = countMatches(combinedMetaText, LTR_LETTER_RE);
    if (metaArabic >= 2 && metaArabic >= metaLtr * 0.25) {
      return { language: "ar", direction: "rtl" };
    }
  }

  return { language: "en", direction: "ltr" };
}

function weightedMedian(
  samples: Array<{ value: number; weight: number }>
): number {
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
  const valid = values
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0
    ? (valid[mid - 1] + valid[mid]) / 2
    : valid[mid];
}

function percentile(values: number[], p: number, fallback: number): number {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const idx = Math.min(
    valid.length - 1,
    Math.max(0, Math.floor((valid.length - 1) * p))
  );
  return valid[idx];
}

function getItemWidth(item: RawTextItem, text: string): number {
  const size = item.fontSize > 0 ? item.fontSize : 12;
  return item.width > 0 ? item.width : text.length * size * 0.5;
}

function classifyItemDirection(item: RawTextItem): "rtl" | "ltr" | "neutral" {
  const normalized = normalizeArabicText(item.str);
  const trimmed = normalized.trim();
  if (ARABIC_MARK_ONLY_RE.test(trimmed)) return "rtl";

  // Pure digit tokens (both ASCII and Arabic-Indic/Persian) are always LTR so
  // individually positioned digits (e.g. "١","٩","٥","٣") never reverse.
  if (trimmed && HAS_DIGIT_RE.test(trimmed) && PURE_DIGIT_TOKEN_RE.test(trimmed)) {
    return "ltr";
  }

  const rtlChars = countMatches(normalized, RTL_CHAR_RE);
  const ltrChars = countMatches(normalized, LTR_LETTER_RE);

  if (rtlChars > 0 && rtlChars >= ltrChars) return "rtl";
  if (ltrChars > 0) return "ltr";
  if (item.dir === "rtl") return "rtl";
  return "neutral";
}

/**
 * Joins items inside a single directional run while preserving inline styles
 * (bold, italic, code), explicit whitespace hints, and horizontal gap spacing.
 */
function joinRunItemsToSpans(
  items: RawTextItem[],
  runDir: "rtl" | "ltr"
): InlineSpan[] {
  const ordered = runDir === "rtl" ? [...items].reverse() : items;
  const spans: InlineSpan[] = [];
  let accumText = "";
  let prevEdge: number | null = null;
  let prevHadTrailingSpace = false;

  for (const item of ordered) {
    const raw = normalizeArabicText(item.str).replace(UNICODE_SPACES_RE, " ");
    const trimmed = raw.trim();
    if (!trimmed) {
      if (raw.length > 0) {
        prevHadTrailingSpace = true;
      }
      continue;
    }

    const size = item.fontSize > 0 ? item.fontSize : 12;
    const width = getItemWidth(item, trimmed);
    const incomingIsMark = ARABIC_MARK_ONLY_RE.test(trimmed);
    const hasLeadingSpace = /^\s/.test(raw);
    const hasTrailingSpace = /\s$/.test(raw);

    if (prevEdge !== null) {
      const gap =
        runDir === "rtl" ? prevEdge - (item.x + width) : item.x - prevEdge;
      const alreadySpaced = /\s$/.test(accumText);
      const shouldSpace =
        !incomingIsMark &&
        !alreadySpaced &&
        (prevHadTrailingSpace || hasLeadingSpace || gap > size * 0.16);
      if (shouldSpace) {
        spans.push({
          text: " ",
          bold: false,
          italic: false,
          code: false,
        });
        accumText += " ";
      }
    }

    spans.push({
      text: trimmed,
      bold: Boolean(item.isBold),
      italic: Boolean(item.isItalic),
      code: Boolean(item.isCode),
    });
    accumText += trimmed;
    prevHadTrailingSpace = hasTrailingSpace;
    prevEdge =
      runDir === "rtl"
        ? Math.min(prevEdge ?? item.x, item.x)
        : Math.max(prevEdge ?? item.x, item.x + width);
  }

  return spans;
}

/**
 * Deduplicates overlapping identical items caused by "poor man's bold" or drop-shadow
 * double-striking in PDFs (e.g. "Preface" drawn twice at x=72.0 and x=72.4).
 */
function deduplicateOverlappingItems(items: RawTextItem[]): RawTextItem[] {
  const result: RawTextItem[] = [];
  const byNorm = new Map<string, RawTextItem[]>();
  for (const item of items) {
    const norm = normalizeArabicText(item.str)
      .replace(UNICODE_SPACES_RE, " ")
      .trim();
    if (!norm) {
      result.push(item);
      continue;
    }
    const tol = Math.max(1.5, (item.fontSize || 12) * 0.18);
    const bucket = byNorm.get(norm);
    const existing = bucket?.find(
      (kept) =>
        Math.abs(kept.x - item.x) <= tol && Math.abs(kept.y - item.y) <= tol
    );
    if (existing) {
      existing.isBold = true;
    } else {
      const copy = { ...item };
      result.push(copy);
      if (bucket) {
        bucket.push(copy);
      } else {
        byNorm.set(norm, [copy]);
      }
    }
  }
  return result;
}

/**
 * Reconstructs a visual line with run-aware BiDi ordering, faux-bold dedup, and merged inline spans.
 */
function reconstructLine(
  rowItems: RawTextItem[],
  pageIsRtl = false
): {
  text: string;
  spans: InlineSpan[];
  isRtl: boolean;
  minX: number;
  maxEndX: number;
  endsWithSoftHyphen: boolean;
} {
  const deduped = deduplicateOverlappingItems(rowItems);
  const sortedByX = [...deduped].sort((a, b) => a.x - b.x);

  // Move zero-width Arabic combining marks (tashkeel) immediately BEFORE their host base
  // glyph in spatial LTR order so reversing for RTL emits base+mark (e.g. "ض" + "ً" = "ضًا").
  const isArabicMark = (it: RawTextItem) =>
    ARABIC_MARK_ONLY_RE.test(normalizeArabicText(it.str).trim());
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
  let avgFontSize = 12;
  let fontCount = 0;

  for (const item of spatial) {
    const normalized = normalizeArabicText(item.str);
    const trimmed = normalized.trim();
    const width = getItemWidth(item, trimmed);
    minX = Math.min(minX, item.x);
    maxEndX = Math.max(maxEndX, item.x + width);
    totalRtl += countMatches(normalized, RTL_CHAR_RE);
    totalLtr += countMatches(normalized, LTR_LETTER_RE);
    if (item.dir === "rtl") dirRtlItems += 1;
    if (trimmed) {
      avgFontSize += item.fontSize > 0 ? item.fontSize : 12;
      fontCount += 1;
    }
  }
  const lineSize = fontCount > 0 ? (avgFontSize - 12) / fontCount : 12;

  const firstNonEmpty = spatial.find((it) => it.str.trim().length > 0);
  const firstDir = firstNonEmpty ? classifyItemDirection(firstNonEmpty) : "neutral";
  const lineIsRtl = pageIsRtl
    ? totalRtl > 0
      ? !(totalLtr > totalRtl * 4 && firstDir === "ltr")
      : totalLtr === 0
    : totalRtl > 0
    ? totalRtl >= totalLtr * 0.65 || dirRtlItems >= spatial.length * 0.5
    : false;

  const lastLogicalItem = lineIsRtl
    ? [...spatial].find((it) => it.str.trim().length > 0)
    : [...spatial].reverse().find((it) => it.str.trim().length > 0);
  const endsWithSoftHyphen = Boolean(
    lastLogicalItem && lastLogicalItem.str.trimEnd().endsWith("\u00AD")
  );

  if (!lineIsRtl) {
    const merged = mergeAdjacentSpans(joinRunItemsToSpans(spatial, "ltr"));
    const text = normalizeWhitespace(merged.map((s) => s.text).join(""));
    return { text, spans: merged, isRtl: false, minX, maxEndX, endsWithSoftHyphen };
  }

  // First pass: classify each item individually.
  const baseDirs: Array<"rtl" | "ltr" | "neutral"> = spatial.map((item) =>
    classifyItemDirection(item)
  );

  // Second pass: resolve neutral items (e.g. ".", "-", "/", ":") between two LTR items
  // as LTR so tokens like "Next.js 2026" stay intact inside RTL lines.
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

    return prevDir === "ltr" && nextDir === "ltr" ? "ltr" : "rtl";
  });

  const runs: Array<{
    dir: "rtl" | "ltr";
    items: RawTextItem[];
    minX: number;
    maxEndX: number;
  }> = [];
  for (let i = 0; i < spatial.length; i += 1) {
    const item = spatial[i];
    const effectiveDir = resolvedDirs[i];
    const itemW = getItemWidth(item, normalizeArabicText(item.str).trim());
    const itemEnd = item.x + itemW;
    const prevRun = runs[runs.length - 1];
    if (prevRun && prevRun.dir === effectiveDir) {
      prevRun.items.push(item);
      prevRun.minX = Math.min(prevRun.minX, item.x);
      prevRun.maxEndX = Math.max(prevRun.maxEndX, itemEnd);
    } else {
      runs.push({
        dir: effectiveDir,
        items: [item],
        minX: item.x,
        maxEndX: itemEnd,
      });
    }
  }

  const allSpans: InlineSpan[] = [];
  let prevEmittedRun: (typeof runs)[number] | null = null;
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    const run = runs[i];
    const runSpans = joinRunItemsToSpans(run.items, run.dir);
    if (runSpans.length === 0) continue;

    if (allSpans.length > 0 && prevEmittedRun) {
      const gap = prevEmittedRun.minX - run.maxEndX;
      const prevText = allSpans[allSpans.length - 1].text;
      const nextText = runSpans[0].text;
      const hugsPunct =
        /[(«[\u201C]$/.test(prevText) ||
        /^[)»\].,:;،؛؟\u201D]/.test(nextText) ||
        (/[0-9]$/.test(prevText) && /^[مه]$/.test(nextText));
      const prevBoundary = prevEmittedRun.items[0];
      const nextBoundary = run.items[run.items.length - 1];
      const explicitBoundarySpace =
        /\s$/.test(prevText) ||
        /^\s/.test(nextText) ||
        Boolean(prevBoundary && prevBoundary.str.length > 0 && prevBoundary.str.trim() === "") ||
        Boolean(nextBoundary && nextBoundary.str.length > 0 && nextBoundary.str.trim() === "");

      if (!hugsPunct && (explicitBoundarySpace || gap > lineSize * 0.14)) {
        allSpans.push({ text: " ", bold: false, italic: false, code: false });
      }
    }

    allSpans.push(...runSpans);
    prevEmittedRun = run;
  }

  const merged = mergeAdjacentSpans(allSpans);
  const text = normalizeWhitespace(merged.map((s) => s.text).join(""));
  return { text, spans: merged, isRtl: true, minX, maxEndX, endsWithSoftHyphen };
}

/**
 * Splits a page into ordered column/single-column groups when an x-coordinate
 * occupancy histogram reveals a consistent vertical whitespace gutter near the
 * center of the page. Handles both full-page 2-column layouts and mixed
 * single-column + 2-column regions, reversing column order for RTL Arabic pages.
 */
export function splitPageIntoColumns(
  page: ExtractedPage,
  pageIsRtl: boolean
): ColumnGroup[] {
  const usable = page.items.filter(
    (it) => normalizeArabicText(it.str).replace(UNICODE_SPACES_RE, " ").trim().length > 0
  );
  if (usable.length === 0) return [];

  const pageWidth = page.width > 0 ? page.width : 612;
  const pageHeight = page.height > 0 ? page.height : 792;
  const bodySize = weightedMedian(
    usable.map((it) => ({
      value: it.fontSize || 12,
      weight: Math.max(1, it.str.length),
    }))
  );

  const singleGroup = (items: RawTextItem[]): ColumnGroup => {
    const withSpaces =
      items === usable ? page.items.filter((it) => it.str.length > 0) : items;
    const nonEmpty = withSpaces.filter((it) => it.str.trim().length > 0);
    const boundsRef = nonEmpty.length > 0 ? nonEmpty : withSpaces;
    return {
      columnIndex: 0,
      columnCount: 1,
      items: withSpaces,
      boundsLeft: Math.min(...boundsRef.map((it) => it.x)),
      boundsRight: Math.max(
        ...boundsRef.map((it) => it.x + getItemWidth(it, it.str.trim()))
      ),
    };
  };

  if (usable.length < 8) {
    return [singleGroup(usable)];
  }

  // Group body items (excluding header/footer margins) into approximate horizontal rows.
  const rowMap = new Map<number, RawTextItem[]>();
  const allBodyRows = new Map<number, RawTextItem[]>();
  for (const it of usable) {
    const topRatio = pageHeight > 0 ? 1 - it.y / pageHeight : 0.5;
    if (topRatio < 0.1 || topRatio > 0.9) continue;
    const key = Math.round(it.y / Math.max(4, bodySize * 0.5));
    let bucket = allBodyRows.get(key);
    if (!bucket) {
      bucket = [];
      allBodyRows.set(key, bucket);
    }
    bucket.push(it);
    let cand = rowMap.get(key);
    if (!cand) {
      cand = [];
      rowMap.set(key, cand);
    }
    cand.push(it);
  }

  const centerLow = pageWidth * 0.32;
  const centerHigh = pageWidth * 0.68;
  const minGutterWidth = Math.max(12, bodySize * 1.0);
  const candidateRows: RawTextItem[][] = [];

  for (const rowItems of rowMap.values()) {
    const sorted = [...rowItems].sort((a, b) => a.x - b.x);
    let hasWideGapInCenter = false;

    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const prevEnd = prev.x + getItemWidth(prev, prev.str.trim());
      const gap = curr.x - prevEnd;
      const mid = (prevEnd + curr.x) / 2;
      if (gap >= minGutterWidth && mid >= centerLow && mid <= centerHigh) {
        hasWideGapInCenter = true;
        break;
      }
    }

    if (hasWideGapInCenter) {
      candidateRows.push(rowItems);
    }
  }

  if (candidateRows.length < 4) {
    return [singleGroup(usable)];
  }

  // Build 2pt-bin x-coordinate occupancy histogram from candidate two-column rows ONLY
  // so single-column intro/title paragraphs do not mask the column gutter.
  const binSize = 2;
  const numBins = Math.ceil(pageWidth / binSize);
  const histogram = new Uint16Array(numBins);

  for (const rowItems of candidateRows) {
    for (const it of rowItems) {
      const w = getItemWidth(it, it.str.trim());
      if (w >= pageWidth * 0.48) continue;
      const startX = Math.max(0, it.x);
      const endX = Math.min(pageWidth, it.x + w);
      const startBin = Math.floor(startX / binSize);
      const endBin = Math.min(numBins - 1, Math.floor(endX / binSize));
      for (let b = startBin; b <= endBin; b += 1) {
        histogram[b] += 1;
      }
    }
  }

  const searchStart = Math.floor((pageWidth * 0.35) / binSize);
  const searchEnd = Math.min(
    numBins - 1,
    Math.ceil((pageWidth * 0.65) / binSize)
  );
  let bestStart = -1;
  let bestEnd = -1;
  let runStart = -1;

  for (let b = searchStart; b <= searchEnd; b += 1) {
    if (histogram[b] === 0) {
      if (runStart === -1) runStart = b;
      if (b - runStart > bestEnd - bestStart) {
        bestStart = runStart;
        bestEnd = b;
      }
    } else {
      runStart = -1;
    }
  }

  const gutterWidth = bestStart >= 0 ? (bestEnd - bestStart + 1) * binSize : 0;
  if (bestStart === -1 || gutterWidth < minGutterWidth) {
    return [singleGroup(usable)];
  }

  const gutterCenter = ((bestStart + bestEnd + 1) / 2) * binSize;

  // Determine the vertical range spanned by the two-column rows (those that stay empty
  // inside the detected gutter AND have items on both sides).
  const isTwoColRow = (rowItems: RawTextItem[]): boolean => {
    let hasLeft = false;
    let hasRight = false;
    for (const it of rowItems) {
      const startX = it.x;
      const endX = it.x + getItemWidth(it, it.str.trim());
      if (startX < gutterCenter - 4 && endX > gutterCenter + 4) {
        return false;
      }
      if (endX <= gutterCenter + 4) hasLeft = true;
      else hasRight = true;
    }
    return hasLeft && hasRight;
  };

  const trueTwoColRows = candidateRows.filter(isTwoColRow);
  if (trueTwoColRows.length < 4) {
    return [singleGroup(usable)];
  }

  const twoColItemsFlat = trueTwoColRows.flat();
  const bandTopY = Math.max(...twoColItemsFlat.map((it) => it.y));
  const bandBottomY = Math.min(...twoColItemsFlat.map((it) => it.y));
  const bandTol = Math.max(4, bodySize * 0.6);

  // Ensure the band is genuinely two-column (not just a few stray wide-gap rows on a single-column page).
  let totalRowsInBand = 0;
  for (const rowItems of allBodyRows.values()) {
    const ry = rowItems[0].y;
    if (ry <= bandTopY + bandTol && ry >= bandBottomY - bandTol) {
      totalRowsInBand += 1;
    }
  }
  if (totalRowsInBand > 0 && trueTwoColRows.length / totalRowsInBand < 0.45) {
    return [singleGroup(usable)];
  }

  const topItems: RawTextItem[] = [];
  const bottomItems: RawTextItem[] = [];
  const leftItems: RawTextItem[] = [];
  const rightItems: RawTextItem[] = [];

  for (const it of usable) {
    const startX = it.x;
    const endX = it.x + getItemWidth(it, it.str.trim());

    if (it.y > bandTopY + bandTol) {
      topItems.push(it);
      continue;
    }
    if (it.y < bandBottomY - bandTol) {
      bottomItems.push(it);
      continue;
    }

    if (startX < gutterCenter - 4 && endX > gutterCenter + 4) {
      // Spanning element inside band: assign above/below based on vertical midpoint.
      if (it.y >= (bandTopY + bandBottomY) / 2) {
        topItems.push(it);
      } else {
        bottomItems.push(it);
      }
    } else if (endX <= gutterCenter + 4) {
      leftItems.push(it);
    } else {
      rightItems.push(it);
    }
  }

  if (leftItems.length < 3 || rightItems.length < 3) {
    return [singleGroup(usable)];
  }

  // Require both sides to have realistic column text width (prevents splitting TOCs like "Title ... 12").
  const leftSpan =
    Math.max(...leftItems.map((it) => it.x + getItemWidth(it, it.str.trim()))) -
    Math.min(...leftItems.map((it) => it.x));
  const rightSpan =
    Math.max(...rightItems.map((it) => it.x + getItemWidth(it, it.str.trim()))) -
    Math.min(...rightItems.map((it) => it.x));
  if (leftSpan < pageWidth * 0.16 || rightSpan < pageWidth * 0.16) {
    return [singleGroup(usable)];
  }

  const groups: ColumnGroup[] = [];
  if (topItems.length > 0) groups.push(singleGroup(topItems));

  // Reading order: Left -> Right for LTR; Right -> Left for RTL Arabic pages.
  const firstCol = pageIsRtl ? rightItems : leftItems;
  const secondCol = pageIsRtl ? leftItems : rightItems;

  groups.push({
    columnIndex: 1,
    columnCount: 2,
    items: firstCol,
    boundsLeft: Math.min(...firstCol.map((it) => it.x)),
    boundsRight: Math.max(
      ...firstCol.map((it) => it.x + getItemWidth(it, it.str.trim()))
    ),
  });

  groups.push({
    columnIndex: 2,
    columnCount: 2,
    items: secondCol,
    boundsLeft: Math.min(...secondCol.map((it) => it.x)),
    boundsRight: Math.max(
      ...secondCol.map((it) => it.x + getItemWidth(it, it.str.trim()))
    ),
  });

  if (bottomItems.length > 0) groups.push(singleGroup(bottomItems));

  return groups;
}

function groupItemsIntoVisualLines(
  page: ExtractedPage,
  column: ColumnGroup,
  pageIsRtl = false
): VisualLine[] {
  // Keep explicit whitespace items so joinRunItemsToSpans can use them as spacing hints.
  const usable = column.items.filter((item) => item.str.length > 0);
  if (usable.length === 0) return [];

  const bodySize = weightedMedian(
    usable
      .filter((it) => it.str.trim().length > 0)
      .map((it) => ({
        value: it.fontSize || 12,
        weight: Math.max(1, it.str.trim().length),
      }))
  );

  // Strictly transitive sort by Y (top-to-bottom), then X (left-to-right).
  const sorted = [...usable].sort((a, b) => {
    if (a.y !== b.y) return b.y - a.y;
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
    const trimmedLen = item.str.trim().length;
    let targetRow: (typeof rows)[number] | null = null;
    let bestDist = Infinity;

    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 8); i -= 1) {
      const row = rows[i];
      const dy = item.y - row.avgY;
      const absDy = Math.abs(dy);

      // Attach small superscripts/subscripts (e.g. footnote markers) to their host baseline.
      const isScript =
        itemSize < row.maxFontSize * 0.82 && trimmedLen > 0 && trimmedLen <= 6;
      const matches = isScript
        ? dy >= -row.maxFontSize * 0.35 && dy <= row.maxFontSize * 0.75
        : absDy <= Math.max(2, Math.min(row.maxFontSize, itemSize) * 0.45);

      if (matches && absDy < bestDist) {
        bestDist = absDy;
        targetRow = row;
      }
    }

    if (targetRow) {
      targetRow.items.push(item);
      if (trimmedLen > 0) {
        targetRow.ySum += item.y;
        targetRow.count += 1;
        targetRow.avgY = targetRow.ySum / targetRow.count;
        targetRow.maxFontSize = Math.max(targetRow.maxFontSize, itemSize);
      }
    } else if (trimmedLen > 0) {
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

  // Drop-cap stitching: if a row starts with a giant 1-char initial whose cap top overlaps
  // the immediately preceding line, prepend it onto that preceding line without a space.
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const prevRow = rows[i - 1];
    const nonSpace = row.items.filter((it) => it.str.trim().length > 0);
    if (nonSpace.length < 2) continue;
    const candidate = nonSpace.reduce((leftmost, cur) =>
      cur.x < leftmost.x ? cur : leftmost
    );
    const candText = candidate.str.trim();
    if (
      candText.length === 1 &&
      candidate.fontSize >= bodySize * 1.8 &&
      Math.abs(candidate.y + candidate.fontSize * 0.75 - prevRow.avgY) <=
        bodySize * 0.85
    ) {
      const idx = row.items.indexOf(candidate);
      if (idx !== -1) {
        row.items.splice(idx, 1);
        const prevMinX = Math.min(
          ...prevRow.items.filter((it) => it.str.trim()).map((it) => it.x)
        );
        prevRow.items.push({
          ...candidate,
          x: prevMinX - Math.max(1, bodySize * 0.5),
          y: prevRow.avgY,
          fontSize: bodySize,
          width: Math.max(1, bodySize * 0.5),
        });
      }
    }
  }

  const lines: VisualLine[] = [];
  for (const row of rows) {
    const nonSpaceItems = row.items.filter((it) => it.str.trim().length > 0);
    if (nonSpaceItems.length === 0) continue;

    const { text, spans, isRtl, minX, maxEndX, endsWithSoftHyphen } =
      reconstructLine(row.items, pageIsRtl);
    if (!text) continue;

    let weightedBold = 0;
    let totalChars = 0;
    const fontSamples: Array<{ value: number; weight: number }> = [];

    for (const item of nonSpaceItems) {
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
    const isOcr = nonSpaceItems.every((it) => it.fontName === "ocr");

    lines.push({
      pageNumber: page.pageNumber,
      pageWidth: page.width,
      pageHeight: page.height,
      columnIndex: column.columnIndex,
      columnCount: column.columnCount,
      columnLeft: column.boundsLeft,
      columnRight: column.boundsRight,
      text,
      spans,
      x: minX,
      endX: maxEndX,
      y: row.avgY,
      fontSize,
      isBold: totalChars > 0 && weightedBold / totalChars >= 0.6,
      isRtl,
      topRatio,
      isOcr,
      endsWithSoftHyphen,
    });
  }

  return lines;
}

function toAsciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const STRICT_ROMAN_NUMERAL_RE =
  /^[-–—\s]*(?:m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3}))[-–—\s]*$/i;

function isStandalonePageNumber(line: VisualLine): boolean {
  const t = toAsciiDigits(line.text).trim();
  if (/^[-–—·•(\[\s]*\d{1,5}[-–—·•)\]\s]*$/.test(t)) return true;
  if (/^page\s+\d{1,5}(\s*(of|\/)\s*\d{1,5})?$/i.test(t)) return true;
  if (/^(?:صفحة|ص|صفحه)[.:\s]*\d{1,5}(\s*(?:من|\/)\s*\d{1,5})?$/i.test(t))
    return true;
  if (/^\d{1,4}\s*\/\s*\d{1,4}$/.test(t)) return true;
  const stripped = t.replace(/[-–—\s]/g, "");
  if (
    stripped.length > 0 &&
    stripped !== "i" &&
    STRICT_ROMAN_NUMERAL_RE.test(t)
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

function getHeaderFooterBucket(line: VisualLine): string | null {
  if (line.topRatio < 0.14) return "top";
  if (line.topRatio > 0.86) return "bottom";
  if (line.topRatio < 0.16) return `t${Math.round(line.y / 6) * 6}`;
  if (line.topRatio > 0.84) return `b${Math.round(line.y / 6) * 6}`;
  return null;
}

/**
 * First-pass cross-page header & footer detector restricted to top/bottom margin zones.
 * Groups margin lines by zone + digit-normalized text across all pages so body chapter
 * titles ("Chapter 1", "Chapter 2", "Chapter 3") are never stripped.
 */
function stripRepeatingHeadersAndFooters(allPageLines: VisualLine[][]): {
  filteredPages: VisualLine[][];
  strippedCount: number;
} {
  const allLines = allPageLines.flat();
  const medianFontSize = weightedMedian(
    allLines.map((l) => ({
      value: l.fontSize,
      weight: Math.max(1, l.text.length),
    }))
  );

  const signaturePages = new Map<string, Set<number>>();

  for (const pageLines of allPageLines) {
    for (const line of pageLines) {
      const bucket = getHeaderFooterBucket(line);
      if (!bucket) continue;
      if (line.fontSize > medianFontSize * 1.25) continue;
      const normalized = normalizeHeaderFooterKey(line.text);
      if (!normalized || normalized.length > 120) continue;
      const sig = `${bucket}|${normalized}`;
      let pages = signaturePages.get(sig);
      if (!pages) {
        pages = new Set<number>();
        signaturePages.set(sig, pages);
      }
      pages.add(line.pageNumber);
    }
  }

  let strippedCount = 0;

  const filteredPages = allPageLines.map((pageLines) =>
    pageLines.filter((line) => {
      const bucket = getHeaderFooterBucket(line);
      if (bucket && line.fontSize <= medianFontSize * 1.25) {
        const normalized = normalizeHeaderFooterKey(line.text);
        const sig = `${bucket}|${normalized}`;
        const pageHits = signaturePages.get(sig)?.size ?? 0;

        // Cross-page running header/footer: identical normalized text in margin zone on >= 3 pages.
        if (normalized.length > 0 && normalized.length <= 120 && pageHits >= 3) {
          strippedCount += 1;
          return false;
        }
      }

      // Standalone page number at top or bottom of the page.
      if (
        (line.topRatio < 0.16 || line.topRatio > 0.84) &&
        isStandalonePageNumber(line)
      ) {
        strippedCount += 1;
        return false;
      }

      return true;
    })
  );

  return { filteredPages, strippedCount };
}

const HAS_LETTER_RE =
  /[A-Za-z\u00C0-\u024F\u0621-\u064A\u066E-\u06D3\u4E00-\u9FFF]/;

function classifyHeading(
  line: VisualLine,
  medianFontSize: number
): "h1" | "h2" | null {
  const text = line.text.trim();
  if (text.length < 2 || text.length > 160) return null;
  if (!HAS_LETTER_RE.test(text)) return null;
  if (/[,;،؛]$/.test(text)) return null;
  if (BULLET_MARKER_RE.test(text)) return null;

  const ratio = line.fontSize / medianFontSize;
  const isChapterKeyword = CHAPTER_KEYWORD_RE.test(text);

  if (NUMBERED_MARKER_RE.test(text) && ratio < 1.15 && !line.isBold) {
    return null;
  }

  // Reject lines ending in sentence punctuation (incl. Arabic-Indic zero "٠") unless short chapter keyword headings.
  const endsWithSentencePunct = /[.!?؟\u0660]$/.test(text);
  if (endsWithSentencePunct && !(isChapterKeyword && text.length <= 70)) {
    return null;
  }
  if (/:$/.test(text) && !isChapterKeyword && text.length > 70) {
    return null;
  }

  // Stricter heading thresholds for OCR lines so scan skew / chronology entries never explode chapters.
  if (line.isOcr) {
    if (/^\s*[\d\u0660-\u0669]{1,4}\s*[:.]/.test(text) && !isChapterKeyword) {
      return null;
    }
    if (ratio >= 1.52 && text.length <= 60) return "h1";
    if (ratio >= 1.25 && isChapterKeyword && text.length <= 90) return "h1";
    if (ratio >= 1.32 && text.length <= 60) return "h2";
    return null;
  }

  if (ratio >= 1.32 && text.length <= 140) {
    return "h1";
  }

  if (ratio >= 1.18 && isChapterKeyword && text.length <= 120) {
    return "h1";
  }

  // Standalone same-size chapter/section keyword headings (e.g. "القسم الأول: خيانات العقل").
  if (
    !line.isOcr &&
    isChapterKeyword &&
    ratio >= 0.98 &&
    text.length <= 70 &&
    !endsWithSentencePunct
  ) {
    return "h1";
  }

  if (ratio >= 1.15 && text.length <= 140) {
    return "h2";
  }

  if (line.isBold && ratio >= 1.04 && text.length <= 90) {
    return "h2";
  }

  return null;
}

function detectListMarker(
  text: string,
  allowDash = false
): { listType: "ul" | "ol"; markerLength: number } | null {
  const bulletMatch = text.match(BULLET_MARKER_RE);
  if (bulletMatch) {
    return { listType: "ul", markerLength: bulletMatch[0].length };
  }
  if (allowDash) {
    const dashMatch = text.match(DASH_MARKER_RE);
    if (dashMatch) {
      return { listType: "ul", markerLength: dashMatch[0].length };
    }
  }
  const numMatch = text.match(NUMBERED_MARKER_RE);
  if (numMatch) {
    return { listType: "ol", markerLength: numMatch[0].length };
  }
  return null;
}

/**
 * Joins two lines' spans cleanly, de-hyphenating soft-hyphenated and Latin mid-word
 * wraps (including accented letters, Unicode hyphens, and all-caps headings) while
 * keeping inline formatting intact.
 */
function appendSpans(
  existing: InlineSpan[],
  next: InlineSpan[],
  prevEndsWithSoftHyphen = false
): InlineSpan[] {
  const hadSoftHyphen =
    prevEndsWithSoftHyphen ||
    (existing.length > 0 &&
      existing[existing.length - 1].text.trimEnd().endsWith("\u00AD"));

  const cleanExisting = existing.map((s) => ({
    ...s,
    text: s.text.replace(/\u00AD/g, ""),
  }));
  const cleanNext = next.map((s) => ({
    ...s,
    text: s.text.replace(/\u00AD/g, ""),
  }));

  if (cleanExisting.length === 0) return mergeAdjacentSpans(cleanNext);
  if (cleanNext.length === 0) return mergeAdjacentSpans(cleanExisting);

  if (hadSoftHyphen) {
    return mergeAdjacentSpans([...cleanExisting, ...cleanNext]);
  }

  const lastSpan = cleanExisting[cleanExisting.length - 1];
  const firstNext = cleanNext[0];
  const nextStart = firstNext.text.trimStart();

  const lowerHyphenWrap =
    /[A-Za-z\u00C0-\u024F]{2,}[-‐‑]$/.test(lastSpan.text) &&
    /^[a-z\u00E0-\u024F]/.test(nextStart);
  const upperHyphenWrap =
    /[A-Z\u00C0-\u00DE]{2,}[-‐‑]$/.test(lastSpan.text) &&
    /^[A-Z\u00C0-\u00DE]{2,}/.test(nextStart);

  if (lowerHyphenWrap || upperHyphenWrap) {
    lastSpan.text = lastSpan.text.slice(0, -1);
    return mergeAdjacentSpans([...cleanExisting, ...cleanNext]);
  }

  return mergeAdjacentSpans([
    ...cleanExisting,
    { text: " ", bold: false, italic: false, code: false },
    ...cleanNext,
  ]);
}

function stripSoftHyphensFromSpans(spans: InlineSpan[]): InlineSpan[] {
  return mergeAdjacentSpans(
    spans.map((s) => ({ ...s, text: s.text.replace(/\u00AD/g, "") }))
  );
}

function spansToPlainText(spans: InlineSpan[]): string {
  return normalizeWhitespace(spans.map((s) => s.text).join("")).replace(
    /\u00AD/g,
    ""
  );
}

function buildContentBlocks(
  filteredPages: VisualLine[][],
  options: ConversionOptions,
  medianFontSize: number
): ContentBlock[] {
  const allLines = filteredPages.flat();
  if (allLines.length === 0) return [];

  // Compute typical vertical line spacing within the same page & column.
  const lineGaps: number[] = [];
  for (const pageLines of filteredPages) {
    for (let i = 1; i < pageLines.length; i += 1) {
      const prev = pageLines[i - 1];
      const curr = pageLines[i];
      if (prev.columnIndex !== curr.columnIndex) continue;
      const gap = prev.y - curr.y;
      if (gap > medianFontSize * 0.6 && gap < medianFontSize * 3.5) {
        lineGaps.push(gap);
      }
    }
  }
  const medianLineGap = simpleMedian(lineGaps, medianFontSize * 1.35);

  // Per-(page, column) body margins for accurate indent, width, and blockquote detection.
  const columnGeometry = new Map<
    string,
    { left: number; right: number; width: number }
  >();
  const linesByColKey = new Map<string, VisualLine[]>();

  for (const line of allLines) {
    const key = `${line.pageNumber}:${line.columnIndex}`;
    let arr = linesByColKey.get(key);
    if (!arr) {
      arr = [];
      linesByColKey.set(key, arr);
    }
    arr.push(line);
  }

  for (const [key, lines] of linesByColKey.entries()) {
    const bodyLines = lines.filter(
      (l) => !options.autoChapters || classifyHeading(l, medianFontSize) === null
    );
    const ref = bodyLines.length >= 2 ? bodyLines : lines;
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
    columnGeometry.set(key, {
      left,
      right,
      width: Math.max(80, right - left),
    });
  }

  const getColGeo = (line: VisualLine) =>
    columnGeometry.get(`${line.pageNumber}:${line.columnIndex}`) ?? {
      left: line.columnLeft,
      right: line.columnRight,
      width: Math.max(80, line.columnRight - line.columnLeft),
    };

  const getIndent = (line: VisualLine) => {
    const geo = getColGeo(line);
    return line.isRtl ? geo.right - line.endX : line.x - geo.left;
  };

  // Detect blockquote lines: indented significantly past the column margin,
  // excluding centered epigraphs/titles, standard 2em-indented single-line dialogue,
  // and hanging-indent pages where >= 45% of body lines would look indented.
  const rawBlockquote = allLines.map((line, idx) => {
    if (options.autoChapters && classifyHeading(line, medianFontSize) !== null) {
      return false;
    }
    if (detectListMarker(line.text, false) !== null) return false;
    const threshold = line.isOcr
      ? medianFontSize * 2.5
      : medianFontSize * 1.6;
    const indent = getIndent(line);
    if (indent < threshold) return false;

    const geo = getColGeo(line);
    const leftMargin = line.x - geo.left;
    const rightMargin = geo.right - line.endX;
    const lineWidth = line.endX - line.x;
    const isCentered =
      lineWidth < geo.width * 0.65 &&
      Math.abs(leftMargin - rightMargin) < medianFontSize * 2.2;
    if (isCentered) return false;

    const prevSameCol =
      idx > 0 &&
      allLines[idx - 1].pageNumber === line.pageNumber &&
      allLines[idx - 1].columnIndex === line.columnIndex;
    const nextSameCol =
      idx < allLines.length - 1 &&
      allLines[idx + 1].pageNumber === line.pageNumber &&
      allLines[idx + 1].columnIndex === line.columnIndex;

    const prevAlsoIndented = prevSameCol && getIndent(allLines[idx - 1]) >= threshold;
    const nextAlsoIndented = nextSameCol && getIndent(allLines[idx + 1]) >= threshold;

    // Avoid turning consecutive 1-line dialogue paragraphs (both short & terminal) into a blockquote.
    const isShortTerminal =
      TERMINAL_PUNCT_RE.test(line.text) && lineWidth < geo.width * 0.8;
    const prevIsShortTerminal =
      prevSameCol &&
      TERMINAL_PUNCT_RE.test(allLines[idx - 1].text) &&
      allLines[idx - 1].endX - allLines[idx - 1].x < geo.width * 0.8;
    const nextIsShortTerminal =
      nextSameCol &&
      TERMINAL_PUNCT_RE.test(allLines[idx + 1].text) &&
      allLines[idx + 1].endX - allLines[idx + 1].x < geo.width * 0.8;

    if (
      indent < medianFontSize * 2.35 &&
      isShortTerminal &&
      (prevAlsoIndented ? prevIsShortTerminal : true) &&
      (nextAlsoIndented ? nextIsShortTerminal : true)
    ) {
      return false;
    }

    // Consecutive indented lines OR a standalone deeply indented line separated by vertical space.
    if (prevAlsoIndented || nextAlsoIndented) return true;
    const gapAbove = prevSameCol
      ? allLines[idx - 1].y - line.y
      : medianLineGap * 2;
    const gapBelow = nextSameCol
      ? line.y - allLines[idx + 1].y
      : medianLineGap * 2;
    if (
      indent >= medianFontSize * 2.4 &&
      (gapAbove > medianLineGap * 1.2 || gapBelow > medianLineGap * 1.2)
    ) {
      return true;
    }
    return false;
  });

  // Clear blockquote flags for any (page, column) where >= 45% of body lines are flagged
  // (typical of hanging-indent chronologies or slightly skewed scans).
  const colBodyCounts = new Map<string, number>();
  const colBqCounts = new Map<string, number>();
  allLines.forEach((line, idx) => {
    if (options.autoChapters && classifyHeading(line, medianFontSize) !== null) {
      return;
    }
    const key = `${line.pageNumber}:${line.columnIndex}`;
    colBodyCounts.set(key, (colBodyCounts.get(key) ?? 0) + 1);
    if (rawBlockquote[idx]) {
      colBqCounts.set(key, (colBqCounts.get(key) ?? 0) + 1);
    }
  });
  const lineIsBlockquote = rawBlockquote.map((flag, idx) => {
    if (!flag) return false;
    const key = `${allLines[idx].pageNumber}:${allLines[idx].columnIndex}`;
    const total = colBodyCounts.get(key) ?? 0;
    const bq = colBqCounts.get(key) ?? 0;
    return total > 0 && bq / total < 0.45;
  });

  const blocks: ContentBlock[] = [];
  let prevLine: VisualLine | null = null;
  let prevBlockType: ContentBlockType | null = null;

  for (let i = 0; i < allLines.length; i += 1) {
    const line = allLines[i];
    if (SCENE_BREAK_RE.test(line.text.trim())) {
      blocks.push({ type: "hr", text: "* * *" });
      prevLine = line;
      prevBlockType = "hr";
      continue;
    }

    let headingLevel = options.autoChapters
      ? classifyHeading(line, medianFontSize)
      : null;

    // For same-size chapter/section keyword headings (native PDFs), require standalone context
    // (first line of page, gap above >= 1.1x medianLineGap, or previous line ended short/terminal).
    if (
      headingLevel === "h1" &&
      !line.isOcr &&
      line.fontSize / medianFontSize < 1.18 &&
      CHAPTER_KEYWORD_RE.test(line.text)
    ) {
      const prevSame =
        prevLine !== null &&
        prevLine.pageNumber === line.pageNumber &&
        prevLine.columnIndex === line.columnIndex;
      const gapAbove = prevSame && prevLine ? prevLine.y - line.y : Infinity;
      const prevGeo = prevLine ? getColGeo(prevLine) : null;
      const prevWidth =
        prevLine && prevGeo
          ? prevLine.isRtl
            ? prevGeo.right - prevLine.x
            : prevLine.endX - prevGeo.left
          : 0;
      const prevShortOrTerminal =
        !prevLine ||
        !prevGeo ||
        TERMINAL_PUNCT_RE.test(prevLine.text) ||
        prevWidth < prevGeo.width * 0.78;
      if (prevSame && gapAbove < medianLineGap * 1.1 && !prevShortOrTerminal) {
        headingLevel = null;
      }
    }

    // For OCR h1 headings, require vertical whitespace isolation (or first line / keyword)
    // so slightly skewed/tall body prose lines never trigger spurious chapter breaks.
    if (headingLevel === "h1" && line.isOcr && !CHAPTER_KEYWORD_RE.test(line.text)) {
      const prevSame =
        prevLine !== null &&
        prevLine.pageNumber === line.pageNumber &&
        prevLine.columnIndex === line.columnIndex;
      const nextSame =
        i + 1 < allLines.length &&
        allLines[i + 1].pageNumber === line.pageNumber &&
        allLines[i + 1].columnIndex === line.columnIndex;
      const gapAbove = prevSame && prevLine ? prevLine.y - line.y : Infinity;
      const gapBelow = nextSame ? line.y - allLines[i + 1].y : Infinity;
      if (gapAbove < medianLineGap * 1.15 && gapBelow < medianLineGap * 1.15) {
        headingLevel = null;
      }
    }

    if (headingLevel) {
      const sameCol =
        prevLine !== null &&
        prevLine.pageNumber === line.pageNumber &&
        prevLine.columnIndex === line.columnIndex;
      const verticalGap = sameCol && prevLine ? prevLine.y - line.y : Infinity;

      if (
        prevBlockType === headingLevel &&
        sameCol &&
        verticalGap > 0 &&
        verticalGap <= line.fontSize * 1.9 &&
        blocks.length > 0
      ) {
        const last = blocks[blocks.length - 1];
        if (last.type === headingLevel) {
          last.spans = appendSpans(
            last.spans,
            line.spans,
            Boolean(prevLine?.endsWithSoftHyphen)
          );
          last.text = spansToPlainText(last.spans);
        }
      } else {
        const mergedSpans = stripSoftHyphensFromSpans(line.spans);
        blocks.push({
          type: headingLevel,
          text: spansToPlainText(mergedSpans),
          spans: mergedSpans,
        });
      }

      prevLine = line;
      prevBlockType = headingLevel;
      continue;
    }

    // List item detection (ul / ol). Treat leading "- " as a list only when neighboring lines
    // also use "- " or continue an open ul, so novel dialogue is never turned into <ul>.
    const prevIsDash =
      prevLine !== null &&
      prevLine.pageNumber === line.pageNumber &&
      DASH_MARKER_RE.test(prevLine.text);
    const nextIsDash =
      i + 1 < allLines.length &&
      allLines[i + 1].pageNumber === line.pageNumber &&
      DASH_MARKER_RE.test(allLines[i + 1].text);
    const allowDash = prevIsDash || nextIsDash || prevBlockType === "ul";

    const rawListMatch = detectListMarker(line.text, allowDash);
    // Avoid ripping a lone stray "1. sentence..." out of prose into a 1-item <ol>.
    let listMatch = rawListMatch;
    if (rawListMatch && rawListMatch.listType === "ol" && prevBlockType !== "ol") {
      const prevNum =
        prevLine !== null &&
        prevLine.pageNumber === line.pageNumber &&
        prevLine.columnIndex === line.columnIndex &&
        NUMBERED_MARKER_RE.test(prevLine.text);
      let nextNum = false;
      for (let k = i + 1; k <= Math.min(allLines.length - 1, i + 3); k += 1) {
        if (
          allLines[k].pageNumber !== line.pageNumber ||
          allLines[k].columnIndex !== line.columnIndex
        ) {
          break;
        }
        if (NUMBERED_MARKER_RE.test(allLines[k].text)) {
          nextNum = true;
          break;
        }
      }
      if (!prevNum && !nextNum) {
        listMatch = null;
      }
    }
    if (listMatch) {
      const normalizedSpans = mergeAdjacentSpans(line.spans);
      const strippedSpans = stripSoftHyphensFromSpans(
        stripLeadingMarkerFromSpans(normalizedSpans, listMatch.markerLength)
      );
      const itemEntry: RichTextLine = {
        text: spansToPlainText(strippedSpans),
        spans: strippedSpans,
      };

      const last = blocks[blocks.length - 1];
      if (last && last.type === listMatch.listType) {
        last.items.push(itemEntry);
        last.text = last.items.map((it) => it.text).join("\n");
      } else {
        blocks.push({
          type: listMatch.listType,
          text: itemEntry.text,
          items: [itemEntry],
        });
      }
      prevLine = line;
      prevBlockType = listMatch.listType;
      continue;
    }

    // Blockquote detection
    if (lineIsBlockquote[i]) {
      const last = blocks[blocks.length - 1];
      const sameCol =
        prevLine !== null &&
        prevLine.pageNumber === line.pageNumber &&
        prevLine.columnIndex === line.columnIndex;

      if (last && last.type === "blockquote") {
        const lastPara = last.paragraphs[last.paragraphs.length - 1];
        const gap = sameCol && prevLine ? prevLine.y - line.y : 0;
        const shouldBreakPara =
          sameCol && gap > medianLineGap * 1.35 && options.smartReflow;
        if (shouldBreakPara || !options.smartReflow) {
          const merged = stripSoftHyphensFromSpans(line.spans);
          last.paragraphs.push({ text: spansToPlainText(merged), spans: merged });
        } else {
          lastPara.spans = appendSpans(
            lastPara.spans,
            line.spans,
            Boolean(prevLine?.endsWithSoftHyphen)
          );
          lastPara.text = spansToPlainText(lastPara.spans);
        }
        last.text = last.paragraphs.map((p) => p.text).join("\n");
      } else {
        const merged = stripSoftHyphensFromSpans(line.spans);
        blocks.push({
          type: "blockquote",
          text: spansToPlainText(merged),
          paragraphs: [{ text: spansToPlainText(merged), spans: merged }],
        });
      }
      prevLine = line;
      prevBlockType = "blockquote";
      continue;
    }

    // Reflow wrapped continuation line into previous list item when indented past marker
    // OR when the previous list line filled >=80% width without terminal punctuation.
    if (
      options.smartReflow &&
      (prevBlockType === "ul" || prevBlockType === "ol") &&
      prevLine !== null &&
      prevLine.pageNumber === line.pageNumber &&
      prevLine.columnIndex === line.columnIndex
    ) {
      const gap = prevLine.y - line.y;
      const listIndent = getIndent(line);
      const prevGeo = getColGeo(prevLine);
      const prevWidth = prevLine.isRtl
        ? prevGeo.right - prevLine.x
        : prevLine.endX - prevGeo.left;
      const wrappedFlushContinuation =
        prevWidth >= prevGeo.width * 0.8 &&
        !TERMINAL_PUNCT_RE.test(prevLine.text);
      if (
        gap <= medianLineGap * 1.35 &&
        (listIndent >= medianFontSize * 0.6 || wrappedFlushContinuation)
      ) {
        const last = blocks[blocks.length - 1];
        if (last && (last.type === "ul" || last.type === "ol")) {
          const lastItem = last.items[last.items.length - 1];
          lastItem.spans = appendSpans(
            lastItem.spans,
            line.spans,
            Boolean(prevLine.endsWithSoftHyphen)
          );
          lastItem.text = spansToPlainText(lastItem.spans);
          last.text = last.items.map((it) => it.text).join("\n");
          prevLine = line;
          continue;
        }
      }
    }

    // Standard body line
    if (!options.smartReflow) {
      const merged = stripSoftHyphensFromSpans(line.spans);
      blocks.push({ type: "p", text: spansToPlainText(merged), spans: merged });
      prevLine = line;
      prevBlockType = "p";
      continue;
    }

    if (prevBlockType !== "p" || blocks.length === 0 || prevLine === null) {
      const merged = stripSoftHyphensFromSpans(line.spans);
      blocks.push({ type: "p", text: spansToPlainText(merged), spans: merged });
      prevLine = line;
      prevBlockType = "p";
      continue;
    }

    const last = blocks[blocks.length - 1];
    if (last.type !== "p") {
      const merged = stripSoftHyphensFromSpans(line.spans);
      blocks.push({ type: "p", text: spansToPlainText(merged), spans: merged });
      prevLine = line;
      prevBlockType = "p";
      continue;
    }

    // Smart paragraph break rules:
    // 1. Vertical gap exceeds 1.35x median line spacing.
    // 2. Previous line ends shorter than 80% of column width AND ends with sentence punctuation.
    // 3. Next line steps inward with a real first-line paragraph indent (skew-safe).
    let shouldBreak = false;
    const sameCol =
      prevLine.pageNumber === line.pageNumber &&
      prevLine.columnIndex === line.columnIndex;
    const prevEndsWithTerminal = TERMINAL_PUNCT_RE.test(prevLine.text);
    const prevEndsWithHyphen =
      Boolean(prevLine.endsWithSoftHyphen) ||
      /[A-Za-z\u00C0-\u024F]{2,}[-‐‑]$/.test(
        prevLine.text.replace(/\u00AD/g, "")
      );

    const prevGeo = getColGeo(prevLine);
    const prevWidth = prevLine.isRtl
      ? prevGeo.right - prevLine.x
      : prevLine.endX - prevGeo.left;
    const isShortTerminalLine =
      !prevEndsWithHyphen &&
      prevEndsWithTerminal &&
      prevWidth < prevGeo.width * 0.8;

    const currIndent = getIndent(line);
    const prevIndent = getIndent(prevLine);
    const hasFirstLineIndent = sameCol
      ? currIndent - prevIndent >= medianFontSize * 0.65 ||
        (prevEndsWithTerminal && currIndent >= medianFontSize * 0.85)
      : currIndent >= medianFontSize * 0.85;

    if (sameCol) {
      const gap = prevLine.y - line.y;
      if (gap > medianLineGap * 1.35) {
        shouldBreak = true;
      } else if (isShortTerminalLine) {
        shouldBreak = true;
      } else if (hasFirstLineIndent) {
        shouldBreak = true;
      }
    } else {
      const pageGap = line.pageNumber - prevLine.pageNumber;
      const startsLowercase = /^[a-z\u00E0-\u024F]/.test(line.text);
      if (
        pageGap > 1 ||
        prevWidth < prevGeo.width * 0.55 ||
        (!startsLowercase &&
          (isShortTerminalLine || (prevEndsWithTerminal && hasFirstLineIndent)))
      ) {
        shouldBreak = true;
      }
    }

    if (shouldBreak) {
      const merged = stripSoftHyphensFromSpans(line.spans);
      blocks.push({ type: "p", text: spansToPlainText(merged), spans: merged });
    } else {
      last.spans = appendSpans(
        last.spans,
        line.spans,
        Boolean(prevLine.endsWithSoftHyphen)
      );
      last.text = spansToPlainText(last.spans);
    }

    prevLine = line;
    prevBlockType = "p";
  }

  return blocks.filter((b) => b.text.trim().length > 0);
}

function countWords(blocks: ContentBlock[]): number {
  let count = 0;
  for (const block of blocks) {
    if (block.type === "hr" || block.type === "pagebreak") continue;
    const text =
      block.type === "image" ? block.caption || "" : block.text;
    const trimmed = text.trim();
    if (!trimmed) continue;
    count += trimmed.split(/\s+/).length;
  }
  return count;
}

const SCENE_BREAK_RE =
  /^(?:[*•●▪✦❖❦§~]{2,10}|(?:\*\s+){2,5}\*|[-–—]{3,12}|(?:-\s+){2,5}-)$/;
const CAPTION_LINE_RE =
  /^(?:figure|fig\.?|table|plate|diagram|chart|image|illustration|photo|شكل|صورة|رسم|جدول|لوحة)\s*[\(\[]?[\d\u0660-\u0669]+/i;
const FOOTNOTE_START_RE =
  /^[\(\[]?(\d{1,2}|[\u0660-\u0669]{1,2})[\)\].:\-]\s+(.+)/;

interface FilteredImageEntry {
  image: ExtractedImage;
  caption?: string;
  captionSpans?: InlineSpan[];
}

function filterAndPairImages(
  extracted: ExtractedPdfData,
  filteredPages: VisualLine[][],
  options: ConversionOptions,
  medianFontSize: number
): {
  imagesByPage: Map<number, FilteredImageEntry[]>;
  cleanedPages: VisualLine[][];
} {
  const imagesByPage = new Map<number, FilteredImageEntry[]>();
  const cleanedPages = filteredPages.map((p) => [...p]);

  if (
    options.includeImages === false ||
    extracted.textQuality.status === "scanned"
  ) {
    return { imagesByPage, cleanedPages };
  }

  // Count how many distinct pages each image fingerprint appears on (strip repeating logos/watermarks).
  const fpPages = new Map<string, Set<number>>();
  for (const page of extracted.pages) {
    for (const img of page.images ?? []) {
      let set = fpPages.get(img.fingerprint);
      if (!set) {
        set = new Set<number>();
        fpPages.set(img.fingerprint, set);
      }
      set.add(page.pageNumber);
    }
  }

  const linesByPageNumber = new Map<number, VisualLine[]>();
  for (const lines of cleanedPages) {
    if (lines.length > 0) {
      linesByPageNumber.set(lines[0].pageNumber, lines);
    }
  }

  for (const page of extracted.pages) {
    const rawImgs = page.images ?? [];
    if (rawImgs.length === 0) continue;

    const pageArea = Math.max(1, (page.width || 612) * (page.height || 792));
    const pageLines = linesByPageNumber.get(page.pageNumber) ?? [];
    const pageWords = pageLines.reduce(
      (sum, l) => sum + (l.text.trim() ? l.text.trim().split(/\s+/).length : 0),
      0
    );

    const kept: FilteredImageEntry[] = [];
    const consumedLineIndices = new Set<number>();

    for (const img of rawImgs) {
      // Drop repeating logos/watermarks appearing on >= 3 distinct pages.
      if ((fpPages.get(img.fingerprint)?.size ?? 0) >= 3) continue;

      const imgAreaRatio = (img.width * img.height) / pageArea;

      // Drop Page 1 cover duplicate when cover extraction is enabled.
      if (
        options.includeCover &&
        page.pageNumber === 1 &&
        imgAreaRatio >= 0.55
      ) {
        continue;
      }

      // Drop full-page background/parchment images that have body text overlaid on top.
      if (imgAreaRatio >= 0.82 && pageWords >= 30) {
        continue;
      }

      const imgBottom = img.y - img.height;
      const imgTop = img.y;
      const maxCaptionDist = Math.max(36, medianFontSize * 3.5);
      let caption: string | undefined;
      let captionSpans: InlineSpan[] | undefined;

      // Pair closest caption line immediately below or above the image.
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let idx = 0; idx < pageLines.length; idx += 1) {
        if (consumedLineIndices.has(idx)) continue;
        const line = pageLines[idx];
        if (line.text.length > 160 || !CAPTION_LINE_RE.test(line.text)) continue;

        const distBelow = imgBottom - line.y;
        const distAbove = line.y - imgTop;
        const dist =
          distBelow >= -medianFontSize && distBelow <= maxCaptionDist
            ? Math.abs(distBelow)
            : distAbove >= -medianFontSize && distAbove <= maxCaptionDist
            ? Math.abs(distAbove) + 10
            : Infinity;

        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }

      if (bestIdx !== -1) {
        consumedLineIndices.add(bestIdx);
        caption = pageLines[bestIdx].text;
        captionSpans = pageLines[bestIdx].spans;
      }

      kept.push({ image: img, caption, captionSpans });
    }

    if (kept.length > 0) {
      kept.sort((a, b) => b.image.y - a.image.y);
      imagesByPage.set(page.pageNumber, kept);
    }

    if (consumedLineIndices.size > 0) {
      const targetIdx = cleanedPages.findIndex(
        (arr) => arr.length > 0 && arr[0].pageNumber === page.pageNumber
      );
      if (targetIdx !== -1) {
        cleanedPages[targetIdx] = cleanedPages[targetIdx].filter(
          (_, idx) => !consumedLineIndices.has(idx)
        );
      }
    }
  }

  return { imagesByPage, cleanedPages };
}

function extractFootnotesFromPages(
  pages: VisualLine[][],
  medianFontSize: number,
  isScannedOrOcr: boolean
): {
  bodyPages: VisualLine[][];
  footnotesByPage: Map<number, FootnoteEntry[]>;
} {
  const footnotesByPage = new Map<number, FootnoteEntry[]>();
  if (isScannedOrOcr) {
    return { bodyPages: pages, footnotesByPage };
  }

  const bodyPages = pages.map((pageLines) => {
    if (pageLines.length === 0) return pageLines;
    const pageNumber = pageLines[0].pageNumber;
    const notes: FootnoteEntry[] = [];
    const removed = new Set<number>();

    let activeNote: FootnoteEntry | null = null;
    for (let i = 0; i < pageLines.length; i += 1) {
      const line = pageLines[i];
      const inBottomZone = line.topRatio > 0.72;
      const isSmallFont = line.fontSize < medianFontSize * 0.92;

      if (inBottomZone && isSmallFont && !line.isOcr) {
        const match = line.text.match(FOOTNOTE_START_RE);
        if (match) {
          const marker = match[1];
          const id = `fn-p${pageNumber}-${marker}`;
          const prefixLen = line.text.length - match[2].length;
          const noteSpans = stripLeadingMarkerFromSpans(
            mergeAdjacentSpans(line.spans),
            prefixLen
          );
          activeNote = {
            id,
            marker,
            text: match[2].trim(),
            spans: noteSpans.length > 0 ? noteSpans : [{ text: match[2].trim() }],
          };
          notes.push(activeNote);
          removed.add(i);
          continue;
        }
        if (activeNote) {
          activeNote.spans = appendSpans(activeNote.spans, line.spans);
          activeNote.text = spansToPlainText(activeNote.spans);
          removed.add(i);
          continue;
        }
      } else {
        activeNote = null;
      }
    }

    if (notes.length > 0) {
      footnotesByPage.set(pageNumber, notes);
      return pageLines.filter((_, idx) => !removed.has(idx));
    }
    return pageLines;
  });

  return { bodyPages, footnotesByPage };
}

function linkFootnoteRefsInHtml(
  html: string,
  pageFootnotes: FootnoteEntry[]
): string {
  if (pageFootnotes.length === 0) return html;
  let out = html;
  for (const fn of pageFootnotes) {
    const escapedMarker = fn.marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const refRe = new RegExp(`(?:\\[${escapedMarker}\\]|\\(${escapedMarker}\\))`);
    if (refRe.test(out)) {
      out = out.replace(
        refRe,
        `<a epub:type="noteref" role="doc-noteref" class="noteref" href="#${escapeXml(fn.id)}" id="fnref-${escapeXml(fn.id)}"><sup>[${escapeXml(fn.marker)}]</sup></a>`
      );
    }
  }
  return out;
}

function formatChapterFileName(index: number): string {
  return `chapter-${String(index).padStart(3, "0")}.xhtml`;
}

/**
 * Pure transformation stage: splits columns, detects cross-page headers/footers,
 * pairs in-book images & captions, extracts footnotes, uses PDF outline bookmarks
 * when present, preserves inline formatting/blockquotes/lists, and builds Kindle-ready chapters.
 */
export function processPdfToChapters(
  extracted: ExtractedPdfData,
  options: ConversionOptions,
  fallbackTitle?: string
): ProcessedBook {
  const pageIsRtl =
    extracted.direction === "rtl" ||
    isRtlLanguage(extracted.suggestedLanguage || "");

  let columnsDetectedPages = 0;
  const rawPageLines: VisualLine[][] = extracted.pages.map((page) => {
    const colGroups = splitPageIntoColumns(page, pageIsRtl);
    if (colGroups.some((g) => g.columnCount === 2)) {
      columnsDetectedPages += 1;
    }
    const pageLines: VisualLine[] = [];
    for (const group of colGroups) {
      pageLines.push(...groupItemsIntoVisualLines(page, group, pageIsRtl));
    }
    return pageLines;
  });

  const { filteredPages, strippedCount } = options.stripHeadersFooters
    ? stripRepeatingHeadersAndFooters(rawPageLines)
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

  const { imagesByPage, cleanedPages: pagesAfterCaptions } =
    filterAndPairImages(extracted, filteredPages, options, medianFontSize);

  const { bodyPages, footnotesByPage } = extractFootnotesFromPages(
    pagesAfterCaptions,
    medianFontSize,
    extracted.textQuality.status === "scanned"
  );

  // Track which PDF page starts each block so we can attach images, footnotes, pagebreaks,
  // and honor embedded PDF outline bookmarks.
  const pageOutlineTargets = new Map<number, ExtractedOutlineItem>();
  if (
    options.autoChapters &&
    Array.isArray(extracted.outline) &&
    extracted.outline.length >= 2
  ) {
    for (const item of extracted.outline) {
      if (
        item.pageNumber >= 1 &&
        item.pageNumber <= extracted.pageCount &&
        !pageOutlineTargets.has(item.pageNumber)
      ) {
        pageOutlineTargets.set(item.pageNumber, item);
      }
    }
  }
  const useOutlineChapters = pageOutlineTargets.size >= 2;

  const blocks: ContentBlock[] = [];
  const blockPageNumbers: number[] = [];

  // Process page-by-page so images interleave at their exact vertical position,
  // scene breaks become <hr/>, and pagebreak markers enable Kindle print page-list.
  const pageMap = new Map<number, VisualLine[]>();
  for (const lines of bodyPages) {
    if (lines.length > 0) pageMap.set(lines[0].pageNumber, lines);
  }
  const orderedPageNumbers = extracted.pages
    .map((p) => p.pageNumber)
    .filter((pn) => (pageMap.get(pn)?.length ?? 0) > 0 || (imagesByPage.get(pn)?.length ?? 0) > 0);

  for (const pn of orderedPageNumbers) {
    const lines = pageMap.get(pn) ?? [];
    const pageImages = imagesByPage.get(pn) ?? [];

    blocks.push({ type: "pagebreak", text: "", pageNumber: pn });
    blockPageNumbers.push(pn);

    const outlineHit = useOutlineChapters ? pageOutlineTargets.get(pn) : undefined;
    if (outlineHit) {
      blocks.push({
        type: "h1",
        text: outlineHit.title,
        spans: [{ text: outlineHit.title }],
      });
      blockPageNumbers.push(pn);
    }

    // Build vertical segments splitting text lines around images by Y position.
    let dedupedOutlineH1 = false;
    let remainingLines = [...lines];
    for (const imgEntry of pageImages) {
      const above = remainingLines.filter((l) => l.y >= imgEntry.image.y);
      const below = remainingLines.filter((l) => l.y < imgEntry.image.y);

      if (above.length > 0) {
        const segBlocks = buildContentBlocks([above], options, medianFontSize);
        for (const b of segBlocks) {
          if (
            outlineHit &&
            !dedupedOutlineH1 &&
            b.type === "h1" &&
            b.text.trim().toLowerCase() === outlineHit.title.trim().toLowerCase()
          ) {
            dedupedOutlineH1 = true;
            continue;
          }
          const mapped: ContentBlock =
            b.type === "p" && SCENE_BREAK_RE.test(b.text.trim())
              ? { type: "hr", text: "* * *" }
              : b;
          blocks.push(mapped);
          blockPageNumbers.push(pn);
        }
      }

      blocks.push({
        type: "image",
        text: imgEntry.caption || "",
        image: imgEntry.image,
        ...(imgEntry.caption
          ? { caption: imgEntry.caption, captionSpans: imgEntry.captionSpans }
          : {}),
      });
      blockPageNumbers.push(pn);

      remainingLines = below;
    }

    if (remainingLines.length > 0) {
      const segBlocks = buildContentBlocks(
        [remainingLines],
        options,
        medianFontSize
      );
      for (const b of segBlocks) {
        // Avoid duplicating an outline heading if an identical h1 immediately follows.
        if (
          outlineHit &&
          !dedupedOutlineH1 &&
          b.type === "h1" &&
          b.text.trim().toLowerCase() === outlineHit.title.trim().toLowerCase()
        ) {
          dedupedOutlineH1 = true;
          continue;
        }
        const mapped: ContentBlock =
          b.type === "p" && SCENE_BREAK_RE.test(b.text.trim())
            ? { type: "hr", text: "* * *" }
            : b;
        blocks.push(mapped);
        blockPageNumbers.push(pn);
      }
    }
  }

  const titleFallback =
    fallbackTitle?.trim() ||
    extracted.suggestedTitle ||
    (direction === "rtl" ? "الفصل الأول" : "Chapter 1");

  let chapters: Chapter[] = [];

  if (options.autoChapters && blocks.length > 0) {
    const h1Count = blocks.filter((b) => b.type === "h1").length;
    const h2Count = blocks.filter((b) => b.type === "h2").length;
    const splitTag: "h1" | "h2" | null =
      h1Count >= 1 ? "h1" : h2Count >= 2 ? "h2" : null;

    if (splitTag) {
      let currentTitle = direction === "rtl" ? "مقدمة" : "Introduction";
      let currentBlocks: ContentBlock[] = [];
      let currentBlockPages: number[] = [];

      const flushChapter = () => {
        if (currentBlocks.length === 0) return;
        const idx = chapters.length + 1;
        const pageNumbers = Array.from(new Set(currentBlockPages)).sort(
          (a, b) => a - b
        );
        const chapterFootnotes: FootnoteEntry[] = [];
        for (const pn of pageNumbers) {
          const fnList = footnotesByPage.get(pn);
          if (fnList) chapterFootnotes.push(...fnList);
        }
        chapters.push({
          id: `chapter-${idx}`,
          fileName: formatChapterFileName(idx),
          title: currentTitle,
          blocks: currentBlocks,
          ...(chapterFootnotes.length > 0 ? { footnotes: chapterFootnotes } : {}),
          ...(pageNumbers.length > 0 ? { pageNumbers } : {}),
        });
        currentBlocks = [];
        currentBlockPages = [];
      };

      for (let i = 0; i < blocks.length; i += 1) {
        const block = blocks[i];
        const pn = blockPageNumbers[i];
        const hasBodyContent = currentBlocks.some(
          (b) => b.type !== "h1" && b.type !== "h2" && b.type !== "pagebreak"
        );
        const isTinyFrontMatterStub =
          chapters.length === 0 &&
          !currentBlocks.some((b) => b.type === splitTag) &&
          countWords(currentBlocks) < 25 &&
          !currentBlocks.some((b) => b.type === "p" && b.text.length >= 100);
        if (
          block.type === splitTag &&
          currentBlocks.length > 0 &&
          hasBodyContent &&
          !isTinyFrontMatterStub
        ) {
          const carriedBreaks: Array<{ block: ContentBlock; page: number }> = [];
          while (
            currentBlocks.length > 0 &&
            currentBlocks[currentBlocks.length - 1].type === "pagebreak"
          ) {
            carriedBreaks.unshift({
              block: currentBlocks.pop()!,
              page: currentBlockPages.pop()!,
            });
          }
          flushChapter();
          currentTitle = block.text.slice(0, 120);
          for (const cb of carriedBreaks) {
            currentBlocks.push(cb.block);
            currentBlockPages.push(cb.page);
          }
          currentBlocks.push(block);
          currentBlockPages.push(pn);
        } else if (block.type === splitTag) {
          currentTitle = block.text.slice(0, 120);
          currentBlocks.push(block);
          currentBlockPages.push(pn);
        } else {
          currentBlocks.push(block);
          currentBlockPages.push(pn);
        }
      }
      flushChapter();
    }
  }

  if (chapters.length === 0) {
    const emptyMessage =
      direction === "rtl"
        ? "لم يُعثر على نص قابل للتحديد داخل ملف PDF هذا. تتطلب ملفات الصور الممسوحة ضوئياً معالجة OCR قبل التحويل إلى EPUB."
        : "No selectable text could be extracted from this PDF. Scanned image-only PDFs require OCR before converting to a reflowable EPUB.";
    const fallbackBlocks: ContentBlock[] =
      blocks.length > 0
        ? blocks
        : [
            {
              type: "p",
              text: emptyMessage,
              spans: [{ text: emptyMessage }],
            },
          ];
    const allPages = Array.from(new Set(blockPageNumbers)).sort((a, b) => a - b);
    const allFootnotes: FootnoteEntry[] = [];
    for (const pn of allPages) {
      const fnList = footnotesByPage.get(pn);
      if (fnList) allFootnotes.push(...fnList);
    }
    chapters = [
      {
        id: "chapter-1",
        fileName: formatChapterFileName(1),
        title: titleFallback,
        blocks: fallbackBlocks,
        ...(allFootnotes.length > 0 ? { footnotes: allFootnotes } : {}),
        ...(allPages.length > 0 ? { pageNumbers: allPages } : {}),
      },
    ];
  }

  const allBlocks = chapters.flatMap((c) => c.blocks);
  const paragraphCount = allBlocks.filter((b) => b.type === "p").length;
  const imageCount = allBlocks.filter((b) => b.type === "image").length;
  const footnoteCount = chapters.reduce(
    (sum, c) => sum + (c.footnotes?.length ?? 0),
    0
  );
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
      columnsDetectedPages,
      imageCount,
      footnoteCount,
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
  overflow-wrap: break-word;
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

blockquote {
  margin: 0.9em 1.5em;
  padding-left: 0.9em;
  border-left: 2px solid currentColor;
  font-style: italic;
}

html[dir="rtl"] blockquote {
  padding-left: 0;
  padding-right: 0.9em;
  border-left: none;
  border-right: 2px solid currentColor;
  font-style: normal;
}

blockquote p + p {
  text-indent: 0;
  margin-top: 0.45em;
}

ul,
ol {
  margin: 0.7em 0;
  padding-left: 1.6em;
  padding-right: 0;
}

html[dir="rtl"] ul,
html[dir="rtl"] ol {
  padding-left: 0;
  padding-right: 1.6em;
}

li {
  margin: 0.25em 0;
}

code {
  font-family: monospace;
  font-size: 0.92em;
}

bdi {
  unicode-bidi: isolate;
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

figure.book-figure {
  margin: 1.2em 0;
  text-align: center;
  page-break-inside: avoid;
  break-inside: avoid;
}

img.book-image {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 0 auto;
}

figcaption {
  font-size: 0.88em;
  font-style: italic;
  margin-top: 0.45em;
  text-align: center;
}

hr.scene-break {
  border: 0;
  border-top: 1px solid currentColor;
  width: 35%;
  margin: 1.6em auto;
  opacity: 0.45;
}

a.noteref {
  text-decoration: none;
}

section.footnotes {
  margin-top: 2em;
  padding-top: 0.8em;
  border-top: 1px solid currentColor;
  font-size: 0.88em;
}

aside.footnote {
  margin: 0.7em 0;
}

aside.footnote p {
  text-indent: 0;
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

function renderBlockToXhtml(
  block: ContentBlock,
  isRtl: boolean,
  imageHrefMap: Map<string, string>,
  chapterFootnotes: FootnoteEntry[]
): string {
  if (block.type === "pagebreak") {
    return `  <span epub:type="pagebreak" role="doc-pagebreak" id="page-${block.pageNumber}" aria-label="${block.pageNumber}"/>`;
  }
  if (block.type === "hr") {
    return `  <hr class="scene-break" aria-hidden="true"/>`;
  }
  if (block.type === "image") {
    const href = imageHrefMap.get(block.image.id);
    if (!href) return "";
    const altText = escapeXml(block.caption || "Book illustration");
    const captionHtml = block.caption
      ? `\n    <figcaption>${block.captionSpans ? renderSpansToXhtml(block.captionSpans, isRtl) : escapeXml(block.caption)}</figcaption>`
      : "";
    return `  <figure class="book-figure">\n    <img class="book-image" src="${escapeXml(href)}" alt="${altText}"/>${captionHtml}\n  </figure>`;
  }
  if (block.type === "h1" || block.type === "h2") {
    const inner = renderSpansToXhtml(block.spans, isRtl, { omitBold: true });
    return `  <${block.type}>${inner}</${block.type}>`;
  }
  if (block.type === "p") {
    const inner = linkFootnoteRefsInHtml(
      renderSpansToXhtml(block.spans, isRtl),
      chapterFootnotes
    );
    return `  <p>${inner}</p>`;
  }
  if (block.type === "blockquote") {
    const paras = block.paragraphs
      .map((p) => `    <p>${renderSpansToXhtml(p.spans, isRtl)}</p>`)
      .join("\n");
    return `  <blockquote>\n${paras}\n  </blockquote>`;
  }
  if (block.type === "ul" || block.type === "ol") {
    const items = block.items
      .map((it) => `    <li>${renderSpansToXhtml(it.spans, isRtl)}</li>`)
      .join("\n");
    return `  <${block.type}>\n${items}\n  </${block.type}>`;
  }
  return "";
}

function buildChapterXhtml(
  chapter: Chapter,
  language: string,
  direction: TextDirection,
  imageHrefMap: Map<string, string>
): string {
  const safeLang = escapeXml(language || "en");
  const safeTitle = escapeXml(chapter.title);
  const isRtl = direction === "rtl";
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const footnotes = chapter.footnotes ?? [];
  const bodyHtml = chapter.blocks
    .map((block) => renderBlockToXhtml(block, isRtl, imageHrefMap, footnotes))
    .filter(Boolean)
    .join("\n");

  const footnotesSection =
    footnotes.length > 0
      ? `\n  <section epub:type="footnotes" role="doc-endnotes" class="footnotes" aria-label="${isRtl ? "الهوامش" : "Footnotes"}">\n${footnotes
          .map(
            (fn) =>
              `    <aside epub:type="footnote" role="doc-footnote" class="footnote" id="${escapeXml(fn.id)}">\n      <p><a href="#fnref-${escapeXml(fn.id)}">${escapeXml(fn.marker)}.</a> ${renderSpansToXhtml(fn.spans, isRtl)}</p>\n    </aside>`
          )
          .join("\n")}\n  </section>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}"${dirAttr}>
<head>
  <meta charset="UTF-8"/>
  <title>${safeTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <section epub:type="chapter" role="doc-chapter">
${bodyHtml}
  </section>${footnotesSection}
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

  const pageListEntries: Array<{ pageNumber: number; fileName: string }> = [];
  const seenPages = new Set<number>();
  for (const chapter of chapters) {
    for (const block of chapter.blocks) {
      if (block.type === "pagebreak" && !seenPages.has(block.pageNumber)) {
        seenPages.add(block.pageNumber);
        pageListEntries.push({
          pageNumber: block.pageNumber,
          fileName: chapter.fileName,
        });
      }
    }
  }
  const pageListNav =
    pageListEntries.length > 0
      ? `\n  <nav epub:type="page-list" role="doc-pagelist" id="page-list" hidden="hidden">\n    <h2>Pages</h2>\n    <ol>\n${pageListEntries
          .map(
            (p) =>
              `      <li><a href="${escapeXml(p.fileName)}#page-${p.pageNumber}">${p.pageNumber}</a></li>`
          )
          .join("\n")}\n    </ol>\n  </nav>`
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
  <nav epub:type="toc" role="doc-toc" id="toc">
    <h1>${escapeXml(tocTitle)}</h1>
    <ol>
${tocItems}
    </ol>
  </nav>
  <nav epub:type="landmarks" id="landmarks" aria-label="${isArabic ? "المعالم" : "Landmarks"}" hidden="hidden">
    <h2>Landmarks</h2>
    <ol>
${coverLandmark}      <li><a epub:type="toc" href="nav.xhtml">${escapeXml(tocTitle)}</a></li>
${startLandmark}    </ol>
  </nav>${pageListNav}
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
  cover: { fileName: string; mimeType: "image/jpeg" | "image/png" } | null,
  embeddedImages: Array<{ id: string; fileName: string; mimeType: "image/jpeg" | "image/png" }> = []
): string {
  const safeTitle = escapeXml(metadata.title.trim() || "Untitled Book");
  const safeAuthor = escapeXml(metadata.author.trim() || "Unknown Author");
  const safeLang = escapeXml(metadata.language.trim() || "en");
  const subjectMeta = metadata.subject?.trim()
    ? `    <dc:subject>${escapeXml(metadata.subject.trim())}</dc:subject>\n`
    : "";
  const isArabic = metadata.language.toLowerCase().startsWith("ar");
  const tocGuideTitle = isArabic ? "فهرس المحتويات" : "Table of Contents";
  const coverGuideTitle = isArabic ? "الغلاف" : "Cover";
  const startGuideTitle = isArabic ? "البداية" : "Start";
  const spineDirAttr =
    direction === "rtl" ? ' page-progression-direction="rtl"' : "";

  const coverMeta = cover
    ? `    <meta name="cover" content="cover-image"/>\n`
    : "";

  const hasVisualContent = Boolean(cover || embeddedImages.length > 0);
  const hasPageBreaks = book.chapters.some((ch) =>
    ch.blocks.some((b) => b.type === "pagebreak")
  );
  const accessibilityFeatures = [
    "structuralNavigation",
    "tableOfContents",
    "readingOrder",
    "displayTransformability",
    ...(hasVisualContent ? ["alternativeText"] : []),
    ...(hasPageBreaks ? ["pageNavigation"] : []),
  ];
  const accessibilityMeta = [
    `    <meta property="schema:accessMode">textual</meta>`,
    ...(hasVisualContent
      ? [`    <meta property="schema:accessMode">visual</meta>`]
      : []),
    `    <meta property="schema:accessModeSufficient">textual</meta>`,
    ...accessibilityFeatures.map(
      (f) => `    <meta property="schema:accessibilityFeature">${f}</meta>`
    ),
    `    <meta property="schema:accessibilityHazard">noFlashingHazard</meta>`,
    `    <meta property="schema:accessibilityHazard">noSoundHazard</meta>`,
    `    <meta property="schema:accessibilityHazard">noMotionSimulationHazard</meta>`,
    `    <meta property="schema:accessibilitySummary">Reflowable EPUB 3 with logical reading order, structural navigation, table of contents, and screen-reader/text-to-speech compatibility.</meta>`,
  ].join("\n") + "\n";

  const coverManifest = cover
    ? `    <item id="cover-image" href="images/${escapeXml(cover.fileName)}" media-type="${cover.mimeType}" properties="cover-image"/>\n    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>\n`
    : "";

  const figuresManifest = embeddedImages
    .map(
      (img) =>
        `    <item id="${escapeXml(img.id)}" href="images/${escapeXml(img.fileName)}" media-type="${img.mimeType}"/>`
    )
    .join("\n");
  const figuresManifestBlock = figuresManifest ? `${figuresManifest}\n` : "";

  const chapterManifest = book.chapters
    .map(
      (chapter) =>
        `    <item id="${escapeXml(chapter.id)}" href="${escapeXml(chapter.fileName)}" media-type="application/xhtml+xml"/>`
    )
    .join("\n");

  const coverSpine = cover
    ? `    <itemref idref="cover-page" linear="no"/>\n`
    : "";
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
${subjectMeta}    <meta property="dcterms:modified">${escapeXml(modified)}</meta>
${accessibilityMeta}${coverMeta}  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="styles.css" media-type="text/css"/>
${coverManifest}${figuresManifestBlock}${chapterManifest}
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

  let coverSpec: { fileName: string; mimeType: "image/jpeg" | "image/png" } | null =
    null;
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

  // Embed interior book images in reading order.
  const imageHrefMap = new Map<string, string>();
  const embeddedImages: Array<{
    id: string;
    fileName: string;
    mimeType: "image/jpeg" | "image/png";
  }> = [];
  let figIndex = 0;
  for (const chapter of book.chapters) {
    for (const block of chapter.blocks) {
      if (block.type !== "image" || block.image.bytes.byteLength === 0) continue;
      if (imageHrefMap.has(block.image.id)) continue;
      figIndex += 1;
      const ext = block.image.mimeType === "image/png" ? "png" : "jpg";
      const fileName = `fig-${String(figIndex).padStart(3, "0")}.${ext}`;
      const id = `fig-${String(figIndex).padStart(3, "0")}`;
      imageHrefMap.set(block.image.id, `images/${fileName}`);
      embeddedImages.push({ id, fileName, mimeType: block.image.mimeType });
      zip.file(`OEBPS/images/${fileName}`, block.image.bytes, {
        compression: "STORE",
      });
    }
  }

  for (const chapter of book.chapters) {
    zip.file(
      `OEBPS/${chapter.fileName}`,
      buildChapterXhtml(chapter, language, direction, imageHrefMap)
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
      { title, author, language, subject: metadata.subject },
      direction,
      uid,
      modified,
      coverSpec,
      embeddedImages
    )
  );

  return zip;
}

/**
 * Analyzes an RGBA canvas buffer for vivid color, non-white ink coverage, and
 * dark artwork density so Folio can distinguish illustrated picture books /
 * comics from plain black-and-white scanned text books.
 */
export function analyzePageVisualProfile(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pageNumber: number
): PageVisualProfile {
  const totalPixels = Math.max(1, width * height);
  const stride = 2;
  let sampled = 0;
  let colorful = 0;
  let nonWhite = 0;
  let dark = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const mx = r > g ? (r > b ? r : b) : g > b ? g : b;
    const mn = r < g ? (r < b ? r : b) : g < b ? g : b;
    const diff = mx - mn;
    const sat = mx > 0 ? diff / mx : 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    sampled += 1;
    if (lum < 235) nonWhite += 1;
    if (lum < 120) dark += 1;
    // Vivid saturated color — ignores pure B&W and subtle yellowed scan paper.
    if (diff >= 32 && sat >= 0.25) colorful += 1;
  }

  const denom = Math.max(1, sampled);
  return {
    pageNumber,
    width,
    height,
    aspectRatio: width / Math.max(1, height),
    colorfulRatio: colorful / denom,
    nonWhiteRatio: nonWhite / denom,
    darkRatio: dark / denom,
  };
}

/**
 * Selects up to 6 evenly spaced interior pages (always skipping Page 1 cover
 * and the final back-cover page) for fast visual layout classification.
 */
export function pickLayoutSamplePages(totalPages: number): number[] {
  if (totalPages <= 2) return [];
  if (totalPages <= 8) {
    const out: number[] = [];
    for (let p = 2; p <= totalPages - 1 && out.length < 6; p += 1) {
      out.push(p);
    }
    return out;
  }
  const start = Math.max(2, Math.floor(totalPages * 0.15));
  const end = Math.min(totalPages - 1, Math.ceil(totalPages * 0.85));
  const count = 6;
  const picked = new Set<number>();
  for (let i = 0; i < count; i += 1) {
    const ratio = i / (count - 1);
    picked.add(Math.round(start + (end - start) * ratio));
  }
  return Array.from(picked).sort((a, b) => a - b);
}

/**
 * 4-signal layout classifier separating Reflowable books (native text books,
 * books with full-page interior figures, and B&W scanned text books) from
 * Fixed-Layout illustrated books (children's picture books, comics, spreads).
 */
export function classifyBookLayout(
  textQuality: TextQualityReport,
  sampledProfiles: PageVisualProfile[],
  totalPages: number
): LayoutAnalysis {
  // Gate 1: Valid Unicode text layer ALWAYS stays Reflowable.
  if (textQuality.status === "ok") {
    return {
      recommendedMode: "reflowable",
      confidence: "high",
      reason: "native_text",
      illustratedPageRatio: 0,
      avgColorfulRatio: 0,
      avgAspectRatio: 0,
      sampledPages: 0,
      isSpreadLandscape: false,
    };
  }

  // Gate 2: Never auto-switch from 1–2 pages (protects single colorful covers).
  if (totalPages <= 2 || sampledProfiles.length === 0) {
    return {
      recommendedMode: "reflowable",
      confidence: "low",
      reason: "too_few_pages",
      illustratedPageRatio: 0,
      avgColorfulRatio: 0,
      avgAspectRatio: 0,
      sampledPages: sampledProfiles.length,
      isSpreadLandscape: false,
    };
  }

  let illustratedCount = 0;
  let landscapeCount = 0;
  let sumColorful = 0;
  let sumAspect = 0;

  for (const p of sampledProfiles) {
    sumColorful += p.colorfulRatio;
    sumAspect += p.aspectRatio;
    if (p.aspectRatio >= 1.15) landscapeCount += 1;

    const isColorIllustrated = p.colorfulRatio >= 0.05;
    const isLandscapeSpread = p.aspectRatio >= 1.15 && p.nonWhiteRatio >= 0.12;
    const isDenseArtwork = p.nonWhiteRatio >= 0.3 && p.darkRatio >= 0.14;

    if (isColorIllustrated || isLandscapeSpread || isDenseArtwork) {
      illustratedCount += 1;
    }
  }

  const n = sampledProfiles.length;
  const illustratedPageRatio = illustratedCount / n;
  const avgColorfulRatio = sumColorful / n;
  const avgAspectRatio = sumAspect / n;
  const isSpreadLandscape = landscapeCount / n >= 0.6;
  const minIllustrated = n >= 4 ? 3 : Math.ceil(n * 0.6);

  // Gate 4: Majority rule (>= 60% of sampled interior pages must be illustrated).
  if (illustratedPageRatio >= 0.6 && illustratedCount >= minIllustrated) {
    const reason: LayoutAnalysis["reason"] =
      avgColorfulRatio >= 0.05
        ? "illustrated_color"
        : isSpreadLandscape
        ? "illustrated_spreads"
        : "illustrated_artwork";
    return {
      recommendedMode: "fixed",
      confidence: illustratedPageRatio >= 0.8 ? "high" : "medium",
      reason,
      illustratedPageRatio,
      avgColorfulRatio,
      avgAspectRatio,
      sampledPages: n,
      isSpreadLandscape,
    };
  }

  return {
    recommendedMode: "reflowable",
    confidence: illustratedPageRatio <= 0.2 ? "high" : "medium",
    reason: "scanned_text",
    illustratedPageRatio,
    avgColorfulRatio,
    avgAspectRatio,
    sampledPages: n,
    isSpreadLandscape,
  };
}

function buildFixedLayoutStylesCss(): string {
  return `@charset "UTF-8";

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #ffffff;
}

.page-wrap {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.page-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  margin: 0;
  padding: 0;
}
`;
}

function buildFixedLayoutPageXhtml(
  pageNumber: number,
  width: number,
  height: number,
  imageHref: string,
  language: string,
  altText: string
): string {
  const safeLang = escapeXml(language || "en");
  const safeAlt = escapeXml(altText);
  const safeSrc = escapeXml(imageHref);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=${Math.max(1, Math.round(width))}, height=${Math.max(1, Math.round(height))}"/>
  <title>Page ${pageNumber}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <div class="page-wrap">
    <img class="page-img" src="${safeSrc}" alt="${safeAlt}"/>
  </div>
</body>
</html>
`;
}

function buildFixedLayoutNavXhtml(
  pages: FixedLayoutPage[],
  language: string,
  direction: TextDirection,
  outline: ExtractedOutlineItem[],
  hasSeparateCover: boolean
): string {
  const safeLang = escapeXml(language || "en");
  const isRtl = direction === "rtl";
  const dirAttr = isRtl ? ' dir="rtl"' : "";
  const tocTitle = isRtl ? "فهرس المحتويات" : "Table of Contents";
  const landmarksTitle = isRtl ? "المعالم" : "Landmarks";
  const pagesTitle = isRtl ? "الصفحات" : "Pages";

  const validOutline = outline.filter(
    (item) => item.pageNumber >= 1 && item.pageNumber <= pages.length
  );
  const tocItems =
    validOutline.length > 0
      ? validOutline.map(
          (item) =>
            `      <li><a href="page-${String(item.pageNumber).padStart(3, "0")}.xhtml">${escapeXml(item.title)}</a></li>`
        )
      : [
          `      <li><a href="page-001.xhtml">${escapeXml(isRtl ? "بداية الكتاب" : "Start of Book")}</a></li>`,
        ];

  const pageListItems = pages.map(
    (p) =>
      `      <li><a href="page-${String(p.pageNumber).padStart(3, "0")}.xhtml">${p.pageNumber}</a></li>`
  );

  const coverLandmark = hasSeparateCover
    ? `      <li><a epub:type="cover" href="cover.xhtml">${isRtl ? "الغلاف" : "Cover"}</a></li>\n`
    : `      <li><a epub:type="cover" href="page-001.xhtml">${isRtl ? "الغلاف" : "Cover"}</a></li>\n`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}"${dirAttr}>
<head>
  <meta charset="UTF-8"/>
  <title>${escapeXml(tocTitle)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" role="doc-toc" id="toc">
    <h1>${escapeXml(tocTitle)}</h1>
    <ol>
${tocItems.join("\n")}
    </ol>
  </nav>
  <nav epub:type="landmarks" id="landmarks" aria-label="${escapeXml(landmarksTitle)}" hidden="hidden">
    <h2>${escapeXml(landmarksTitle)}</h2>
    <ol>
${coverLandmark}      <li><a epub:type="bodymatter" href="page-001.xhtml">${isRtl ? "ابدأ القراءة" : "Start Reading"}</a></li>
    </ol>
  </nav>
  <nav epub:type="page-list" role="doc-pagelist" id="page-list" hidden="hidden">
    <h2>${escapeXml(pagesTitle)}</h2>
    <ol>
${pageListItems.join("\n")}
    </ol>
  </nav>
</body>
</html>
`;
}

function buildFixedLayoutTocNcx(
  pages: FixedLayoutPage[],
  title: string,
  author: string,
  uid: string,
  outline: ExtractedOutlineItem[]
): string {
  const validOutline = outline.filter(
    (item) => item.pageNumber >= 1 && item.pageNumber <= pages.length
  );
  const entries =
    validOutline.length > 0
      ? validOutline.map((item, idx) => ({
          id: `navPoint-${idx + 1}`,
          order: idx + 1,
          label: item.title,
          src: `page-${String(item.pageNumber).padStart(3, "0")}.xhtml`,
        }))
      : [
          {
            id: "navPoint-1",
            order: 1,
            label: title || "Start of Book",
            src: "page-001.xhtml",
          },
        ];

  const navPoints = entries
    .map(
      (e) => `    <navPoint id="${escapeXml(e.id)}" playOrder="${e.order}">
      <navLabel>
        <text>${escapeXml(e.label)}</text>
      </navLabel>
      <content src="${escapeXml(e.src)}"/>
    </navPoint>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(uid)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="${pages.length}"/>
    <meta name="dtb:maxPageNumber" content="${pages.length}"/>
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

/**
 * Builds an Amazon Kindle & EPUB 3 Fixed-Layout (`rendition:layout=pre-paginated`)
 * archive preserving every page's exact artwork, colors, and typography.
 */
export function buildFixedLayoutKindleEpubZip(
  pages: FixedLayoutPage[],
  metadata: BookMetadata,
  options?: {
    customCover?: CoverImage | null;
    includeCover?: boolean;
    outline?: ExtractedOutlineItem[];
    direction?: TextDirection;
    isSpreadLandscape?: boolean;
  }
): JSZip {
  const zip = new JSZip();
  const title = metadata.title.trim() || "Untitled Book";
  const author = metadata.author.trim() || "Unknown Author";
  const language = metadata.language.trim() || "en";
  const direction: TextDirection =
    isRtlLanguage(language) || options?.direction === "rtl" ? "rtl" : "ltr";
  const uid = `urn:uuid:${generateBookUuid()}`;
  const modified = formatDctermsModified();
  const includeCover = options?.includeCover !== false;
  const customCover =
    includeCover && options?.customCover && options.customCover.bytes.byteLength > 0
      ? options.customCover
      : null;
  const isSpreadLandscape = Boolean(options?.isSpreadLandscape);
  const orientation = isSpreadLandscape ? "landscape" : "auto";
  const spread = isSpreadLandscape ? "none" : "auto";
  const refPage = pages[1] ?? pages[0];
  const refW = Math.max(1, Math.round(refPage?.width ?? 1200));
  const refH = Math.max(1, Math.round(refPage?.height ?? 1600));
  const outline = options?.outline ?? [];

  // MUST be first entry, stored uncompressed, exact 20 bytes.
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml", buildContainerXml());
  zip.file("OEBPS/styles.css", buildFixedLayoutStylesCss());

  const manifestItems: string[] = [
    `    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `    <item id="css" href="styles.css" media-type="text/css"/>`,
  ];
  const spineItems: string[] = [];

  let coverMetaLine = "";
  let coverGuideLine = "";

  if (customCover) {
    const ext = customCover.mimeType === "image/png" ? "png" : "jpg";
    const coverImgFile = `cover.${ext}`;
    zip.file(`OEBPS/images/${coverImgFile}`, customCover.bytes, {
      compression: "STORE",
    });
    zip.file(
      "OEBPS/cover.xhtml",
      buildFixedLayoutPageXhtml(
        0,
        customCover.width || refW,
        customCover.height || refH,
        `images/${coverImgFile}`,
        language,
        title
      )
    );
    manifestItems.push(
      `    <item id="cover-image" href="images/${coverImgFile}" media-type="${customCover.mimeType}" properties="cover-image"/>`,
      `    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>`
    );
    spineItems.push(`    <itemref idref="cover-page" linear="no"/>`);
    coverMetaLine = `    <meta name="cover" content="cover-image"/>\n`;
    coverGuideLine = `    <reference type="cover" title="${escapeXml(direction === "rtl" ? "الغلاف" : "Cover")}" href="cover.xhtml"/>\n`;
  } else if (includeCover && pages.length > 0) {
    // Reuse Page 1 as the Kindle cover without duplicating it in the spine.
    coverMetaLine = `    <meta name="cover" content="page-img-001"/>\n`;
    coverGuideLine = `    <reference type="cover" title="${escapeXml(direction === "rtl" ? "الغلاف" : "Cover")}" href="page-001.xhtml"/>\n`;
  }

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const num = String(i + 1).padStart(3, "0");
    const imgFile = `page-${num}.jpg`;
    const xhtmlFile = `page-${num}.xhtml`;
    const imgId = `page-img-${num}`;
    const pageId = `page-${num}`;

    zip.file(`OEBPS/images/${imgFile}`, p.bytes, { compression: "STORE" });
    zip.file(
      `OEBPS/${xhtmlFile}`,
      buildFixedLayoutPageXhtml(
        p.pageNumber,
        p.width,
        p.height,
        `images/${imgFile}`,
        language,
        `Page ${p.pageNumber}`
      )
    );

    const coverProp =
      !customCover && includeCover && i === 0 ? ' properties="cover-image"' : "";
    manifestItems.push(
      `    <item id="${imgId}" href="images/${imgFile}" media-type="image/jpeg"${coverProp}/>`,
      `    <item id="${pageId}" href="${xhtmlFile}" media-type="application/xhtml+xml"/>`
    );
    spineItems.push(`    <itemref idref="${pageId}"/>`);
  }

  const subjectLine = metadata.subject?.trim()
    ? `    <dc:subject>${escapeXml(metadata.subject.trim())}</dc:subject>\n`
    : "";
  const spineDirAttr =
    direction === "rtl" ? ' page-progression-direction="rtl"' : "";

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/opf" version="3.0" unique-identifier="bookid" prefix="rendition: http://www.idpf.org/vocab/rendition/#">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(uid)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator id="creator">${escapeXml(author)}</dc:creator>
    <dc:language>${escapeXml(language)}</dc:language>
${subjectLine}    <meta property="dcterms:modified">${escapeXml(modified)}</meta>
    <meta property="rendition:layout">pre-paginated</meta>
    <meta property="rendition:orientation">${orientation}</meta>
    <meta property="rendition:spread">${spread}</meta>
    <meta name="fixed-layout" content="true"/>
    <meta name="original-resolution" content="${refW}x${refH}"/>
    <meta name="orientation-lock" content="none"/>
    <meta property="schema:accessMode">visual</meta>
    <meta property="schema:accessModeSufficient">visual</meta>
    <meta property="schema:accessibilityFeature">tableOfContents</meta>
    <meta property="schema:accessibilityFeature">readingOrder</meta>
    <meta property="schema:accessibilityFeature">pageNavigation</meta>
    <meta property="schema:accessibilityFeature">alternativeText</meta>
    <meta property="schema:accessibilityHazard">noFlashingHazard</meta>
    <meta property="schema:accessibilityHazard">noSoundHazard</meta>
    <meta property="schema:accessibilityHazard">noMotionSimulationHazard</meta>
    <meta property="schema:accessibilitySummary">Fixed-layout visual EPUB 3 publication preserving original illustrated pages, colors, and page-list navigation.</meta>
${coverMetaLine}  </metadata>
  <manifest>
${manifestItems.join("\n")}
  </manifest>
  <spine toc="ncx"${spineDirAttr}>
${spineItems.join("\n")}
  </spine>
  <guide>
${coverGuideLine}    <reference type="text" title="${escapeXml(direction === "rtl" ? "بداية الكتاب" : "Start")}" href="page-001.xhtml"/>
  </guide>
</package>
`;

  zip.file(
    "OEBPS/nav.xhtml",
    buildFixedLayoutNavXhtml(
      pages,
      language,
      direction,
      outline,
      customCover !== null
    )
  );
  zip.file(
    "OEBPS/toc.ncx",
    buildFixedLayoutTocNcx(pages, title, author, uid, outline)
  );
  zip.file("OEBPS/content.opf", opf);

  return zip;
}

/**
 * Packages Fixed-Layout illustrated pages into a Kindle-ready EPUB 3 Blob.
 */
export async function buildFixedLayoutKindleEpubBlob(
  pages: FixedLayoutPage[],
  metadata: BookMetadata,
  options?: {
    customCover?: CoverImage | null;
    includeCover?: boolean;
    outline?: ExtractedOutlineItem[];
    direction?: TextDirection;
    isSpreadLandscape?: boolean;
  }
): Promise<Blob> {
  const zip = buildFixedLayoutKindleEpubZip(pages, metadata, options);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/epub+zip",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

/**
 * Renders PDF pages as JPEG images for Fixed-Layout preview or Kindle export,
 * releasing canvas memory after every single page.
 */
export async function renderFixedLayoutPages(
  file: File,
  options?: {
    maxPages?: number;
    maxDimension?: number;
    jpegQuality?: number;
    signal?: AbortSignal;
    onProgress?: (progress: ExtractionProgress) => void;
  }
): Promise<FixedLayoutPage[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: "/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/standard_fonts/",
    wasmUrl: "/wasm/",
    iccUrl: "/iccs/",
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });

  const pdf = await loadingTask.promise;
  const maxDimension = options?.maxDimension ?? 1600;
  const jpegQuality = options?.jpegQuality ?? 0.84;
  const limit = Math.min(
    pdf.numPages,
    options?.maxPages ? Math.max(1, options.maxPages) : pdf.numPages
  );
  const rendered: FixedLayoutPage[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
      if (options?.signal?.aborted) {
        const err = new Error("Rendering cancelled.");
        err.name = "AbortError";
        throw err;
      }

      const page = await pdf.getPage(pageNumber);
      const baseVp = page.getViewport({ scale: 1 });
      const longest = Math.max(baseVp.width, baseVp.height, 1);
      const scale = Math.min(2.5, maxDimension / longest);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      try {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({
          canvas,
          viewport,
          background: "#ffffff",
        }).promise;

        const dataUrl = canvas.toDataURL("image/jpeg", jpegQuality);
        rendered.push({
          pageNumber,
          width: canvas.width,
          height: canvas.height,
          bytes: dataUrlToBytes(dataUrl),
          dataUrl,
          mimeType: "image/jpeg",
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }

      options?.onProgress?.({
        phase: "rendering",
        currentPage: pageNumber,
        totalPages: limit,
        percent: Math.round((pageNumber / Math.max(1, limit)) * 100),
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return rendered;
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

/**
 * Fast pixel pass for OCR preprocessing: converts RGBA ImageData to grayscale,
 * boosts contrast (1.45x), and applies Otsu adaptive threshold binarization
 * (pure black text on white background).
 */
export function binarizeImageDataPixels(
  data: Uint8ClampedArray,
  contrastFactor = 1.45
): number {
  const pixelCount = data.length >> 2;
  if (pixelCount === 0) return 128;

  const histogram = new Uint32Array(256);

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const contrasted = (lum - 128) * contrastFactor + 128;
    const clamped =
      contrasted < 0 ? 0 : contrasted > 255 ? 255 : Math.round(contrasted);
    data[i] = clamped;
    histogram[clamped] += 1;
  }

  // Otsu threshold selection (maximizes between-class variance).
  let sumTotal = 0;
  for (let t = 0; t < 256; t += 1) {
    sumTotal += t * histogram[t];
  }

  let sumBg = 0;
  let weightBg = 0;
  let maxVariance = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t += 1) {
    weightBg += histogram[t];
    if (weightBg === 0) continue;
    const weightFg = pixelCount - weightBg;
    if (weightFg === 0) break;

    sumBg += t * histogram[t];
    const meanBg = sumBg / weightBg;
    const meanFg = (sumTotal - sumBg) / weightFg;
    const diff = meanBg - meanFg;
    const variance = weightBg * weightFg * diff * diff;
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }

  // Clamp slightly so near-blank white pages stay clean white.
  threshold = Math.min(220, Math.max(40, threshold));

  for (let i = 0; i < data.length; i += 4) {
    const val = data[i] < threshold ? 0 : 255;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }

  return threshold;
}

/**
 * Applies grayscale, contrast boost, and adaptive binarization in place on a canvas.
 */
export function preprocessCanvasForOcr(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Check if the page already has a clean white background (e.g. crisp 1-bit JBIG2/CCITT scans).
  const step = 16 * 4;
  let sampled = 0;
  let pureWhite = 0;
  for (let i = 0; i < data.length; i += step) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sampled += 1;
    if (lum >= 245) pureWhite += 1;
  }

  // Prefer clean grayscale (with gentle contrast boost on non-binary scans) so Tesseract LSTM's
  // built-in local adaptive binarization handles book-spine shadows & Arabic dots cleanly.
  const isCleanWhite = sampled > 0 && pureWhite / sampled >= 0.9;
  const contrastFactor = isCleanWhite ? 1.0 : 1.25;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const adjusted = isCleanWhite ? lum : (lum - 128) * contrastFactor + 128;
    const gray = adjusted < 0 ? 0 : adjusted > 255 ? 255 : Math.round(adjusted);
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    data[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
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

/**
 * Samples an RGBA image buffer to determine whether a rendered PDF page is
 * mostly blank white (e.g. blank flyleaf pages common on scanned Arabic books).
 */
export function isImageDataMostlyBlank(
  data: Uint8ClampedArray,
  stride = 8,
  threshold = 0.0015
): boolean {
  const step = Math.max(1, stride) * 4;
  let sampled = 0;
  let nonWhite = 0;

  for (let i = 0; i < data.length; i += step) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sampled += 1;
    if (lum < 240) {
      nonWhite += 1;
    }
  }

  if (sampled === 0) return true;
  return nonWhite / sampled < threshold;
}

async function renderPageAsCover(
  pdfPage: PDFPageProxy
): Promise<{ cover: CoverImage; isBlank: boolean } | null> {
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
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  await pdfPage.render({
    canvas,
    viewport,
    background: "#ffffff",
  }).promise;

  let isBlank = false;
  try {
    const imageData = ctx.getImageData(0, 0, width, height);
    isBlank = isImageDataMostlyBlank(imageData.data);
  } catch {
    isBlank = false;
  }

  const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
  const bytes = dataUrlToBytes(dataUrl);

  canvas.width = 0;
  canvas.height = 0;

  return {
    cover: {
      bytes,
      dataUrl,
      mimeType: "image/jpeg",
      width,
      height,
    },
    isBlank,
  };
}

// ---------------------------------------------------------------------------
// Deterministic PDF /Differences + operator-list Arabic glyph decoder.
//
// Some producers (Apple Pages / Quartz PDFContext with AdobeNaskh, legacy InDesign exports)
// write multi-letter Arabic ligature glyphs and OpenType i'jam dot/hamza marks (CCMP) WITHOUT
// /ToUnicode entries, so getTextContent() yields raw ASCII/MacRoman bytes in scrambled order.
// The exact glyph names (/Encoding /Differences) and advance widths (/Widths) ARE stored in
// the PDF, so we decode directly from page.getOperatorList() instead of guessing or using OCR.
// ---------------------------------------------------------------------------

export interface PdfFontGlyphTable {
  baseFont: string;
  codeMap: Map<number, string>;
  widths: Map<number, number>;
  hasArabicOpenTypeGlyphs: boolean;
}

export type PdfDecodedGlyph =
  | { type: "text"; text: string }
  | { type: "ccmp"; mark: string };

const CCMP_GLYPH_RE = /^ar.*CCMP$/i;
const UNICODE_GLYPH_NAME_RE = /^(?:uni|u)((?:[0-9A-Fa-f]{4})+)$/;

/**
 * Decodes an Adobe glyph name ("uni062A", "u06440627", "uni0644.i", "period.ar") into text,
 * or flags OpenType Arabic i'jam mark glyphs ("arDotAboveCCMP") for spatial composition.
 */
export function decodePdfGlyphName(glyphName: string): PdfDecodedGlyph | null {
  if (!glyphName) return null;
  if (CCMP_GLYPH_RE.test(glyphName)) return { type: "ccmp", mark: glyphName };
  if (glyphName === "period.ar") return { type: "text", text: "." };

  const base = glyphName.split(".")[0];
  const match = base.match(UNICODE_GLYPH_NAME_RE);
  if (!match) return null;

  const hex = match[1];
  let text = "";
  for (let i = 0; i < hex.length; i += 4) {
    text += String.fromCodePoint(Number.parseInt(hex.slice(i, i + 4), 16));
  }
  return { type: "text", text };
}

/**
 * Parses every font dictionary in the raw PDF bytes for /BaseFont, /Encoding /Differences,
 * /FirstChar and /Widths so glyph names and exact advance widths can be recovered.
 */
export function parsePdfFontGlyphTables(
  pdfBytes: Uint8Array
): Map<string, PdfFontGlyphTable> {
  const tables = new Map<string, PdfFontGlyphTable>();
  let source = "";
  try {
    source = new TextDecoder("latin1").decode(pdfBytes);
  } catch {
    return tables;
  }

  let cursor = 0;
  while ((cursor = source.indexOf("/BaseFont", cursor)) !== -1) {
    const hit = cursor;
    cursor += 9;

    const objStart = source.lastIndexOf(" obj", hit);
    const objEnd = source.indexOf("endobj", hit);
    if (objStart < 0 || objEnd < 0 || objEnd - objStart > 400_000) continue;

    const body = source.slice(objStart + 4, objEnd);
    const nameMatch = body.match(/\/BaseFont\s*\/([^\s/[\]<>()]+)/);
    if (!nameMatch) continue;
    const baseFont = nameMatch[1];

    let table = tables.get(baseFont);
    if (!table) {
      table = {
        baseFont,
        codeMap: new Map(),
        widths: new Map(),
        hasArabicOpenTypeGlyphs: false,
      };
      tables.set(baseFont, table);
    }

    const diffMatch = body.match(/\/Differences\s*\[([^\]]*)\]/);
    if (diffMatch) {
      const tokens = diffMatch[1].match(/\d+|\/[^\s/[\]<>()]+/g) ?? [];
      let code = 0;
      for (const token of tokens) {
        if (token.startsWith("/")) {
          const glyphName = token.slice(1);
          table.codeMap.set(code, glyphName);
          code += 1;

          const decoded = decodePdfGlyphName(glyphName);
          if (decoded?.type === "ccmp") {
            table.hasArabicOpenTypeGlyphs = true;
          } else if (
            decoded?.type === "text" &&
            decoded.text.length >= 2 &&
            /[\u0621-\u064A\u066E-\u06D3]/.test(decoded.text)
          ) {
            table.hasArabicOpenTypeGlyphs = true;
          }
        } else {
          code = Number.parseInt(token, 10);
        }
      }
    }

    const firstCharMatch = body.match(/\/FirstChar\s+(\d+)/);
    const widthsMatch = body.match(/\/Widths\s*\[([^\]]*)\]/);
    if (firstCharMatch && widthsMatch) {
      const firstChar = Number.parseInt(firstCharMatch[1], 10);
      const numbers = widthsMatch[1].match(/-?\d+(?:\.\d+)?/g) ?? [];
      numbers.forEach((value, index) => {
        table!.widths.set(firstChar + index, Number(value));
      });
    }
  }

  return tables;
}

// Maps a dotless/base Arabic rasm glyph + an OpenType i'jam mark to the final Unicode letter.
const CCMP_APPLY: Record<string, Record<string, string>> = {
  "\u0649": {
    arDotBelowCCMP: "\u0628",
    arTwoBelowCCMP: "\u064A",
    arDotAboveCCMP: "\u0646",
    arTwoAboveCCMP: "\u062A",
    arThreeAboveCCMP: "\u062B",
    arHamzaAboveCCMP: "\u0626",
  },
  "\u06BA": {
    arDotAboveCCMP: "\u0646",
    arDotBelowCCMP: "\u0628",
    arTwoBelowCCMP: "\u064A",
    arTwoAboveCCMP: "\u062A",
    arThreeAboveCCMP: "\u062B",
  },
  "\u06A1": { arDotAboveCCMP: "\u0641", arTwoAboveCCMP: "\u0642" },
  "\u062D": {
    arDotBelowCCMP: "\u062C",
    arDotCenterCCMP: "\u062C",
    arDotAboveCCMP: "\u062E",
  },
  "\u0633": { arThreeAboveCCMP: "\u0634" },
  "\u0635": { arDotAboveCCMP: "\u0636" },
  "\u0637": { arDotAboveCCMP: "\u0638" },
  "\u0639": { arDotAboveCCMP: "\u063A" },
  "\u062F": { arDotAboveCCMP: "\u0630" },
  "\u0631": { arDotAboveCCMP: "\u0632" },
  "\u0627": {
    arHamzaAboveCCMP: "\u0623",
    arHamzaBelowCCMP: "\u0625",
    arMaddaCCMP: "\u0622",
  },
  "\u0647": { arTwoAboveCCMP: "\u0629" },
  "\u0648": { arHamzaAboveCCMP: "\u0624" },
};

const CCMP_ABOVE_MARKS = new Set([
  "arDotAboveCCMP",
  "arTwoAboveCCMP",
  "arThreeAboveCCMP",
  "arHamzaAboveCCMP",
  "arMaddaCCMP",
]);
const CCMP_BELOW_MARKS = new Set([
  "arDotBelowCCMP",
  "arTwoBelowCCMP",
  "arHamzaBelowCCMP",
]);
const RTL_MIRROR_PAIRS: Record<string, string> = {
  "«": "»",
  "»": "«",
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
};
const OP_DIACRITIC_RE = /^[\u064B-\u065F\u0670]+$/;
const OP_LTR_RUN_RE =
  /[A-Za-z0-9\u0660-\u0669](?:[A-Za-z0-9\u0660-\u0669._/ -]*[A-Za-z0-9\u0660-\u0669])?/g;

interface OpListLike {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
}

interface PdfOpGlyphElement {
  unicode?: string;
  originalCharCode?: number;
  width?: number;
  isSpace?: boolean;
}

interface OpSlot {
  ch: string;
  diacritic: string;
  dotted: boolean;
  maybeUndotted: boolean;
  x: number;
  glyph: OpGlyph;
}

interface OpGlyph {
  text: string;
  isSpace: boolean;
  isTatweel: boolean;
  isDiacritic: boolean;
  x: number;
  y: number;
  w: number;
  fontSize: number;
  fontName: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
  slots: OpSlot[];
}

interface OpMark {
  x: number;
  y: number;
  mark: string;
}

interface OpRow {
  y: number;
  fontSize: number;
  glyphs: OpGlyph[];
  spaces: OpGlyph[];
  marks: OpMark[];
  slots: OpSlot[];
  isRtl: boolean;
}

function mulMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function argsToMatrix(args: unknown[]): number[] {
  const first = args[0];
  if (ArrayBuffer.isView(first) || Array.isArray(first)) {
    return Array.from(first as unknown as ArrayLike<number>).map(Number);
  }
  return args.map(Number);
}

function reverseText(text: string): string {
  return Array.from(text).reverse().join("");
}

/**
 * Rebuilds exact Unicode Arabic lines for pages whose fonts expose glyph names via
 * /Encoding /Differences (including OpenType CCMP i'jam marks). Returns null when the page
 * does not use such fonts so the standard getTextContent() path can be used.
 */
export function extractPageItemsFromOperatorList(
  page: PDFPageProxy,
  opList: OpListLike,
  styles: Record<string, { fontFamily?: string } | undefined>,
  fontTables: Map<string, PdfFontGlyphTable>,
  ops: Record<string, number>
): RawTextItem[] | null {
  interface FontInfo {
    table: PdfFontGlyphTable | null;
    isType3: boolean;
    bold: boolean;
    italic: boolean;
    code: boolean;
    fontFamily: string;
  }
  const fontInfoCache = new Map<string, FontInfo>();
  const getFontInfo = (fontName: string): FontInfo => {
    const cached = fontInfoCache.get(fontName);
    if (cached) return cached;

    let commonObj: Record<string, unknown> | null = null;
    try {
      if (fontName && page.commonObjs.has(fontName)) {
        const candidate = page.commonObjs.get(fontName);
        if (candidate && typeof candidate === "object") {
          commonObj = candidate as Record<string, unknown>;
        }
      }
    } catch {
      commonObj = null;
    }

    const name =
      commonObj && typeof commonObj.name === "string" ? commonObj.name : "";
    const meta = inferFontStyles(
      fontName,
      styles[fontName]?.fontFamily,
      commonObj
    );
    const info: FontInfo = {
      table: name ? fontTables.get(name) ?? null : null,
      isType3: Boolean(commonObj && commonObj.type === "Type3"),
      bold: meta.bold,
      italic: meta.italic,
      code: meta.code,
      fontFamily: meta.fontFamily,
    };
    fontInfoCache.set(fontName, info);
    return info;
  };

  // Only take this path when the page actually uses a font with Arabic glyph-name tables.
  let usesArabicTables = false;
  for (let i = 0; i < opList.fnArray.length; i += 1) {
    if (opList.fnArray[i] !== ops.setFont) continue;
    const args = opList.argsArray[i] as unknown[];
    const info = getFontInfo(String(args[0] ?? ""));
    if (info.table?.hasArabicOpenTypeGlyphs) {
      usesArabicTables = true;
      break;
    }
  }
  if (!usesArabicTables) return null;

  // --- Replay PDF graphics/text state to get exact glyph positions ---
  let ctm = [1, 0, 0, 1, 0, 0];
  let tm = [1, 0, 0, 1, 0, 0];
  let tlm = [1, 0, 0, 1, 0, 0];
  let fontName = "";
  let fontSize = 12;
  let charSpacing = 0;
  let wordSpacing = 0;
  let hScale = 1;
  let leading = 0;
  const stack: Array<{
    ctm: number[];
    charSpacing: number;
    wordSpacing: number;
    hScale: number;
    leading: number;
    fontName: string;
    fontSize: number;
  }> = [];

  const glyphs: OpGlyph[] = [];
  const marks: OpMark[] = [];

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i];
    const args = (opList.argsArray[i] ?? []) as unknown[];

    if (fn === ops.save) {
      stack.push({
        ctm: [...ctm],
        charSpacing,
        wordSpacing,
        hScale,
        leading,
        fontName,
        fontSize,
      });
    } else if (fn === ops.restore) {
      const s = stack.pop();
      if (s) {
        ctm = s.ctm;
        charSpacing = s.charSpacing;
        wordSpacing = s.wordSpacing;
        hScale = s.hScale;
        leading = s.leading;
        fontName = s.fontName;
        fontSize = s.fontSize;
      }
    } else if (fn === ops.transform) {
      ctm = mulMatrix(ctm, argsToMatrix(args));
    } else if (fn === ops.beginText) {
      tm = [1, 0, 0, 1, 0, 0];
      tlm = [1, 0, 0, 1, 0, 0];
    } else if (fn === ops.setTextMatrix) {
      tm = argsToMatrix(args);
      tlm = [...tm];
    } else if (fn === ops.moveText) {
      tlm = mulMatrix(tlm, [1, 0, 0, 1, Number(args[0]) || 0, Number(args[1]) || 0]);
      tm = [...tlm];
    } else if (fn === ops.setLeadingMoveText) {
      leading = -(Number(args[1]) || 0);
      tlm = mulMatrix(tlm, [1, 0, 0, 1, Number(args[0]) || 0, Number(args[1]) || 0]);
      tm = [...tlm];
    } else if (fn === ops.nextLine) {
      tlm = mulMatrix(tlm, [1, 0, 0, 1, 0, -leading]);
      tm = [...tlm];
    } else if (fn === ops.setLeading) {
      leading = Number(args[0]) || 0;
    } else if (fn === ops.setFont) {
      fontName = String(args[0] ?? "");
      fontSize = Number(args[1]) || 12;
    } else if (fn === ops.setCharSpacing) {
      charSpacing = Number(args[0]) || 0;
    } else if (fn === ops.setWordSpacing) {
      wordSpacing = Number(args[0]) || 0;
    } else if (fn === ops.setHScale) {
      hScale = (Number(args[0]) || 100) / 100;
    } else if (fn === ops.showText || fn === ops.showSpacedText) {
      const elements = (args[0] ?? []) as Array<PdfOpGlyphElement | number>;
      const info = getFontInfo(fontName);
      const fontScale = info.isType3 ? 1 : 0.001;

      for (const el of elements) {
        if (typeof el === "number") {
          tm = mulMatrix(tm, [1, 0, 0, 1, -el * fontScale * fontSize * hScale, 0]);
          continue;
        }
        if (!el || typeof el !== "object") continue;

        const trm = mulMatrix(ctm, tm);
        const x = trm[4];
        const y = trm[5];
        const effSize =
          Math.abs(fontSize) *
          (Math.hypot(trm[2], trm[3]) || Math.hypot(trm[0], trm[1]) || 1);
        const code =
          typeof el.originalCharCode === "number" ? el.originalCharCode : -1;

        // Exact /Widths (1/1000 em) beat pdf.js' per-font normalized glyph width.
        const rawWidth =
          info.table && info.table.widths.has(code)
            ? (info.table.widths.get(code) as number)
            : el.width || 0;
        const advance =
          (rawWidth * fontScale * fontSize +
            charSpacing +
            (el.isSpace ? wordSpacing : 0)) *
          hScale;
        const end = mulMatrix(ctm, mulMatrix(tm, [1, 0, 0, 1, advance, 0]));
        const w = Math.abs(end[4] - x);

        const glyphName = info.table ? info.table.codeMap.get(code) : undefined;
        const decoded = glyphName ? decodePdfGlyphName(glyphName) : null;

        if (decoded?.type === "ccmp") {
          marks.push({ x, y, mark: decoded.mark });
        } else {
          const text = decoded ? decoded.text : el.unicode || "";
          if (text) {
            const suffix = glyphName?.includes(".")
              ? glyphName.split(".").slice(1).join(".")
              : "";
            const isTatweel = text === "\u0640";
            const glyph: OpGlyph = {
              text,
              isSpace: Boolean(el.isSpace) || /^\s+$/.test(text),
              isTatweel,
              isDiacritic: OP_DIACRITIC_RE.test(text),
              x,
              y,
              w,
              fontSize: effSize,
              fontName,
              fontFamily: info.fontFamily,
              bold: info.bold,
              italic: info.italic,
              code: info.code,
              slots: [],
            };
            if (!isTatweel) {
              const chars = Array.from(text);
              glyph.slots = chars.map((ch, idx) => ({
                ch,
                diacritic: "",
                dotted: false,
                maybeUndotted:
                  ch === "\u0649" &&
                  idx === chars.length - 1 &&
                  (suffix === "f" || suffix === ""),
                x: 0,
                glyph,
              }));
            }
            glyphs.push(glyph);
          }
        }
        tm = mulMatrix(tm, [1, 0, 0, 1, advance, 0]);
      }
    }
  }

  // --- Group base glyphs into rows ---
  const baseGlyphs = glyphs
    .filter((g) => !g.isSpace && !g.isDiacritic)
    .sort((a, b) => b.y - a.y || b.x - a.x);
  const diacritics = glyphs.filter((g) => g.isDiacritic);

  const rows: OpRow[] = [];
  for (const g of baseGlyphs) {
    let row = rows.find(
      (r) => Math.abs(r.y - g.y) <= Math.max(4, g.fontSize * 0.35)
    );
    if (!row) {
      row = {
        y: g.y,
        fontSize: g.fontSize,
        glyphs: [],
        spaces: [],
        marks: [],
        slots: [],
        isRtl: false,
      };
      rows.push(row);
    }
    row.glyphs.push(g);
  }
  if (rows.length === 0) return [];

  for (const space of glyphs.filter((g) => g.isSpace)) {
    const row = rows.find(
      (r) => Math.abs(r.y - space.y) <= Math.max(4, space.fontSize * 0.35)
    );
    row?.spaces.push(space);
  }

  for (const row of rows) {
    let arabic = 0;
    let latin = 0;
    for (const g of row.glyphs) {
      arabic += countMatches(g.text, ARABIC_LETTER_RE);
      latin += countMatches(g.text, LTR_LETTER_RE);
    }
    row.isRtl = arabic > 0 && arabic >= latin;

    row.glyphs.sort((a, b) =>
      row.isRtl
        ? b.x + b.w / 2 - (a.x + a.w / 2)
        : a.x + a.w / 2 - (b.x + b.w / 2)
    );

    for (const g of row.glyphs) {
      const n = Math.max(1, g.slots.length);
      g.slots.forEach((slot, k) => {
        const frac = (k + 0.5) / n;
        slot.x = row.isRtl ? g.x + g.w * (1 - frac) : g.x + g.w * frac;
        row.slots.push(slot);
      });
    }
  }

  // --- Attach zero-width diacritics (tanween, shadda, ...) to the nearest base slot ---
  for (const d of diacritics) {
    const belowBaseline = /[\u064D\u0650]/.test(d.text);
    let bestRow: OpRow | null = null;
    let bestDy = Infinity;
    for (const row of rows) {
      const dy = d.y - row.y;
      const fs = row.fontSize || 15;
      if (belowBaseline && (dy > fs * 0.4 || dy < -fs * 0.8)) continue;
      if (!belowBaseline && (dy < -fs * 0.25 || dy > fs * 1.0)) continue;
      if (Math.abs(dy) < bestDy) {
        bestDy = Math.abs(dy);
        bestRow = row;
      }
    }
    if (!bestRow) continue;

    let bestSlot: OpSlot | null = null;
    let bestDx = Infinity;
    for (const slot of bestRow.slots) {
      const dx = Math.abs(slot.x - d.x);
      if (dx < bestDx) {
        bestDx = dx;
        bestSlot = slot;
      }
    }
    if (bestSlot && bestDx <= 18) {
      bestSlot.diacritic += d.text;
    }
  }

  // --- Assign each i'jam/hamza CCMP mark to its row ---
  for (const m of marks) {
    const isAbove = CCMP_ABOVE_MARKS.has(m.mark);
    const isBelow = CCMP_BELOW_MARKS.has(m.mark);
    let bestRow: OpRow | null = null;
    let bestDist = Infinity;
    for (const row of rows) {
      const dy = m.y - row.y;
      const fs = row.fontSize || 15;
      if (isAbove && (dy < -fs * 0.25 || dy > fs * 1.1)) continue;
      if (isBelow && (dy > fs * 0.45 || dy < -fs * 0.85)) continue;
      if (!isAbove && !isBelow && Math.abs(dy) > fs * 0.7) continue;
      if (Math.abs(dy) < bestDist) {
        bestDist = Math.abs(dy);
        bestRow = row;
      }
    }
    bestRow?.marks.push(m);
  }

  // --- Compose marks onto base letters (most constrained marks first) ---
  for (const row of rows) {
    const candidates = row.marks.map((m) => {
      const isHamza = m.mark.includes("Hamza") || m.mark.includes("Madda");
      const options: Array<{ slot: OpSlot; score: number }> = [];
      for (const slot of row.slots) {
        const table = CCMP_APPLY[slot.ch];
        if (!table || !table[m.mark]) continue;
        const dx = Math.abs(slot.x - m.x);
        if (dx > 24) continue;
        const inside =
          m.x >= slot.glyph.x - 3.5 && m.x <= slot.glyph.x + slot.glyph.w + 3.5;

        let penalty: number;
        if (isHamza) {
          penalty = slot.ch === "\u0627" ? 0 : slot.ch === "\u0649" ? 2 : 4;
        } else if (slot.ch === "\u06BA" || slot.ch === "\u06A1") {
          penalty = 0;
        } else if (slot.ch === "\u0649") {
          // A final/isolated "\u0649" can legitimately stay undotted (يحظى, على, إلى).
          penalty = slot.maybeUndotted ? 3 : 0;
        } else {
          penalty = 4;
        }
        options.push({ slot, score: dx + (inside ? 0 : 100) + penalty });
      }
      options.sort((a, b) => a.score - b.score);
      return { m, options };
    });

    candidates.sort((a, b) => {
      const aCount = a.options.filter((o) => o.score < 50).length || a.options.length;
      const bCount = b.options.filter((o) => o.score < 50).length || b.options.length;
      if (aCount !== bCount) return aCount - bCount;
      return (a.options[0]?.score ?? 999) - (b.options[0]?.score ?? 999);
    });

    for (const { m, options } of candidates) {
      const chosen = options.find((o) => !o.slot.dotted);
      if (chosen) {
        chosen.slot.ch = CCMP_APPLY[chosen.slot.ch][m.mark];
        chosen.slot.dotted = true;
      }
    }
  }

  // --- Rebuild logical text runs per row and emit RawTextItems ---
  const items: RawTextItem[] = [];
  const orderedRows = [...rows].sort((a, b) => b.y - a.y);

  for (const row of orderedRows) {
    interface Token {
      text: string;
      left: number;
      right: number;
      isSpace: boolean;
      key: string;
      glyph: OpGlyph | null;
    }
    const tokens: Token[] = [];
    const hasExplicitSpaces = row.spaces.length > 0;
    const gapThreshold = row.fontSize * (hasExplicitSpaces ? 0.45 : 0.2);
    let prevEdge: number | null = null;

    for (const g of row.glyphs) {
      const curLeft = g.x;
      const curRight = g.x + g.w;

      if (prevEdge !== null) {
        const gap = row.isRtl ? prevEdge - curRight : curLeft - prevEdge;
        const lo = row.isRtl ? curRight - 1.5 : prevEdge - 1.5;
        const hi = row.isRtl ? prevEdge + 1.5 : curLeft + 1.5;
        const spaceInGap = row.spaces.some((sp) => {
          const center = sp.x + sp.w / 2;
          return center >= lo && center <= hi;
        });
        if (spaceInGap || gap > gapThreshold) {
          tokens.push({
            text: " ",
            left: curLeft,
            right: curRight,
            isSpace: true,
            key: "",
            glyph: null,
          });
        }
      }

      if (!g.isTatweel) {
        const text = g.slots
          .map((slot) => {
            const ch = row.isRtl ? RTL_MIRROR_PAIRS[slot.ch] ?? slot.ch : slot.ch;
            return ch + slot.diacritic;
          })
          .join("");
        tokens.push({
          text,
          left: curLeft,
          right: curRight,
          isSpace: false,
          key: `${g.bold ? 1 : 0}${g.italic ? 1 : 0}${g.code ? 1 : 0}`,
          glyph: g,
        });
      }
      prevEdge = row.isRtl ? curLeft : curRight;
    }

    // Group consecutive tokens that share inline styling into runs.
    interface Run {
      key: string;
      text: string;
      left: number;
      right: number;
      glyph: OpGlyph;
    }
    const runs: Run[] = [];
    for (const token of tokens) {
      const current = runs[runs.length - 1];
      if (token.isSpace) {
        if (current) current.text += " ";
        continue;
      }
      if (current && current.key === token.key) {
        current.text += token.text;
        current.left = Math.min(current.left, token.left);
        current.right = Math.max(current.right, token.right);
      } else {
        runs.push({
          key: token.key,
          text: token.text,
          left: token.left,
          right: token.right,
          glyph: token.glyph as OpGlyph,
        });
      }
    }

    runs.forEach((run, runIndex) => {
      let text = run.text;
      if (row.isRtl) {
        // Latin words / digits were visually sorted right-to-left; restore LTR reading order.
        text = text.replace(OP_LTR_RUN_RE, (m) => reverseText(m));
      }
      text = text.replace(/\u06BA/g, "\u0646").replace(/\u06A1/g, "\u0641");
      const hadLeading = /^\s/.test(text);
      const hadTrailing = /\s$/.test(text);
      const core = text.replace(/\s+/g, " ").trim();
      if (!core) return;
      const preserved =
        (hadLeading && runIndex > 0 ? " " : "") +
        core +
        (hadTrailing && runIndex < runs.length - 1 ? " " : "");

      items.push({
        str: preserved,
        x: run.left,
        y: row.y,
        width: Math.max(1, run.right - run.left),
        height: row.fontSize,
        fontSize: row.fontSize,
        fontName: run.glyph.fontName,
        fontFamily: run.glyph.fontFamily,
        isBold: run.glyph.bold,
        isItalic: run.glyph.italic,
        isCode: run.glyph.code,
        hasEOL: runIndex === runs.length - 1,
        dir: row.isRtl ? "rtl" : "ltr",
      });
    });
  }

  return items;
}

const MAX_BOOK_IMAGES = 120;
const MAX_BOOK_IMAGE_BYTES = 32 * 1024 * 1024; // 32 MB budget (safe for Send to Kindle 50MB email / 200MB web)

interface PdfImageObjectLike {
  width?: number;
  height?: number;
  data?: Uint8Array | Uint8ClampedArray;
  bitmap?: ImageBitmap;
  kind?: number;
}

function resolvePdfObjWithTimeout(
  store: PDFPageProxy["objs"],
  objId: string,
  timeoutMs = 300
): Promise<PdfImageObjectLike | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: PdfImageObjectLike | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    try {
      const immediate = store.get(objId, (resolved: unknown) => {
        finish(
          resolved && typeof resolved === "object"
            ? (resolved as PdfImageObjectLike)
            : null
        );
      });
      if (immediate && typeof immediate === "object") {
        finish(immediate as PdfImageObjectLike);
      }
    } catch {
      finish(null);
    }
  });
}

function computePixelFingerprint(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { fingerprint: string; isUniform: boolean } {
  const step = Math.max(4, Math.floor(data.length / 256) & ~3);
  let hash = 2166136261 >>> 0;
  let firstR = -1;
  let firstG = -1;
  let firstB = -1;
  let isUniform = true;

  for (let i = 0; i < data.length; i += step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (firstR === -1) {
      firstR = r;
      firstG = g;
      firstB = b;
    } else if (
      Math.abs(r - firstR) > 6 ||
      Math.abs(g - firstG) > 6 ||
      Math.abs(b - firstB) > 6
    ) {
      isUniform = false;
    }
    hash ^= (r >> 3) ^ ((g >> 3) << 5) ^ ((b >> 3) << 10);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  return {
    fingerprint: `${width}x${height}:${hash.toString(16)}`,
    isUniform,
  };
}

/**
 * Extracts embedded images/diagrams from a PDF page's operator list in PDF coordinates.
 * Handles both pdf.js v5 `bitmap` objects and raw RGB/RGBA/1BPP buffers, skips tiny icons
 * or solid divider bars, composites onto white for dark-mode Kindle safety, and releases
 * canvas memory immediately.
 */
async function extractPageImagesFromOperatorList(
  page: PDFPageProxy,
  opList: OpListLike,
  viewport: { width: number; height: number; rotation: number; transform: number[] },
  ops: Record<string, number>,
  pdfjsUtil: { transform: (m1: number[], m2: number[]) => number[] },
  pageNumber: number,
  budget: { remainingCount: number; remainingBytes: number }
): Promise<ExtractedImage[]> {
  if (budget.remainingCount <= 0 || budget.remainingBytes <= 0) return [];

  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const extracted: ExtractedImage[] = [];

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    if (budget.remainingCount <= 0 || budget.remainingBytes <= 0) break;

    const fn = opList.fnArray[i];
    const args = (opList.argsArray[i] ?? []) as unknown[];

    if (fn === ops.save) {
      stack.push([...ctm]);
      continue;
    }
    if (fn === ops.restore) {
      ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      continue;
    }
    if (fn === ops.transform) {
      ctm = mulMatrix(ctm, argsToMatrix(args));
      continue;
    }

    const isPaintImage =
      fn === ops.paintImageXObject || fn === ops.paintInlineImageXObject;
    if (!isPaintImage) continue;

    // Project PDF unit square (0,0)-(1,1) through CTM to compute rendered bounding box.
    const rawCorners: Array<[number, number]> = [
      [ctm[4], ctm[5]],
      [ctm[4] + ctm[0], ctm[5] + ctm[1]],
      [ctm[4] + ctm[2], ctm[5] + ctm[3]],
      [ctm[4] + ctm[0] + ctm[2], ctm[5] + ctm[1] + ctm[3]],
    ];

    const corners =
      viewport.rotation !== 0
        ? rawCorners.map(([px, py]): [number, number] => {
            const tm = pdfjsUtil.transform(viewport.transform, [
              1,
              0,
              0,
              1,
              px,
              py,
            ]);
            return [tm[4], viewport.height - tm[5]];
          })
        : rawCorners;

    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const minX = Math.max(0, Math.min(...xs));
    const maxX = Math.min(viewport.width, Math.max(...xs));
    const minY = Math.max(0, Math.min(...ys));
    const maxY = Math.min(viewport.height, Math.max(...ys));
    const rectW = maxX - minX;
    const rectH = maxY - minY;

    // Skip tiny icons/bullets and ultra-thin divider bars before decoding pixels.
    if (rectW < 48 || rectH < 48) continue;
    const aspect = Math.max(rectW / rectH, rectH / rectW);
    if (aspect > 10) continue;

    let imgObj: PdfImageObjectLike | null = null;
    if (fn === ops.paintInlineImageXObject) {
      if (args[0] && typeof args[0] === "object") {
        imgObj = args[0] as PdfImageObjectLike;
      }
    } else if (typeof args[0] === "string") {
      const objId = args[0];
      const store = objId.startsWith("g_") ? page.commonObjs : page.objs;
      imgObj = await resolvePdfObjWithTimeout(store, objId, 300);
    }

    if (!imgObj) continue;
    const srcW = Number(imgObj.width || imgObj.bitmap?.width || 0);
    const srcH = Number(imgObj.height || imgObj.bitmap?.height || 0);
    if (srcW < 40 || srcH < 40) continue;

    const scale = Math.min(1, 1200 / srcW, 1600 / srcH);
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;

      // Composite onto white background so transparent dark-line diagrams stay readable in Dark Mode.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);

      let drew = false;
      if (imgObj.bitmap) {
        if (viewport.rotation === 0 && ctm[3] < 0) {
          ctx.save();
          ctx.translate(0, outH);
          ctx.scale(1, -1);
          ctx.drawImage(imgObj.bitmap, 0, 0, outW, outH);
          ctx.restore();
        } else {
          ctx.drawImage(imgObj.bitmap, 0, 0, outW, outH);
        }
        drew = true;
      } else if (imgObj.data && imgObj.data.byteLength > 0) {
        const raw = imgObj.data;
        const pixelCount = srcW * srcH;
        const rgba = new Uint8ClampedArray(pixelCount * 4);
        if (raw.length === pixelCount * 4) {
          rgba.set(raw);
          drew = true;
        } else if (raw.length === pixelCount * 3) {
          for (let p = 0, q = 0; p < raw.length; p += 3, q += 4) {
            rgba[q] = raw[p];
            rgba[q + 1] = raw[p + 1];
            rgba[q + 2] = raw[p + 2];
            rgba[q + 3] = 255;
          }
          drew = true;
        } else if (raw.length >= Math.ceil(srcW / 8) * srcH) {
          const rowBytes = Math.ceil(srcW / 8);
          for (let y = 0; y < srcH; y += 1) {
            for (let x = 0; x < srcW; x += 1) {
              const byteVal = raw[y * rowBytes + (x >> 3)];
              const bit = (byteVal >> (7 - (x & 7))) & 1;
              const v = bit ? 255 : 0;
              const q = (y * srcW + x) * 4;
              rgba[q] = v;
              rgba[q + 1] = v;
              rgba[q + 2] = v;
              rgba[q + 3] = 255;
            }
          }
          drew = true;
        }

        if (drew) {
          const tmpCanvas = document.createElement("canvas");
          tmpCanvas.width = srcW;
          tmpCanvas.height = srcH;
          try {
            const tmpCtx = tmpCanvas.getContext("2d");
            if (tmpCtx) {
              tmpCtx.putImageData(new ImageData(rgba, srcW, srcH), 0, 0);
              if (viewport.rotation === 0 && ctm[3] < 0) {
                ctx.save();
                ctx.translate(0, outH);
                ctx.scale(1, -1);
                ctx.drawImage(tmpCanvas, 0, 0, outW, outH);
                ctx.restore();
              } else {
                ctx.drawImage(tmpCanvas, 0, 0, outW, outH);
              }
            } else {
              drew = false;
            }
          } finally {
            tmpCanvas.width = 0;
            tmpCanvas.height = 0;
          }
        }
      }

      if (!drew) continue;

      const renderedData = ctx.getImageData(0, 0, outW, outH).data;
      if (isImageDataMostlyBlank(renderedData, 8, 0.003)) continue;
      const { fingerprint, isUniform } = computePixelFingerprint(
        renderedData,
        outW,
        outH
      );
      if (isUniform) continue;

      const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
      const bytes = dataUrlToBytes(dataUrl);
      if (bytes.byteLength === 0 || bytes.byteLength > budget.remainingBytes) {
        continue;
      }

      budget.remainingCount -= 1;
      budget.remainingBytes -= bytes.byteLength;

      extracted.push({
        id: `img-p${pageNumber}-${extracted.length + 1}`,
        pageNumber,
        x: minX,
        y: maxY,
        width: rectW,
        height: rectH,
        pixelWidth: outW,
        pixelHeight: outH,
        bytes,
        dataUrl,
        mimeType: "image/jpeg",
        fingerprint,
      });
    } catch {
      // Skip individual undecodable image cleanly.
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  return extracted;
}

/**
 * Extracts PDF Outline (bookmarks) mapped to 1-based page numbers so books with
 * embedded bookmark trees get accurate Kindle chapters & Table of Contents.
 */
async function extractPdfOutline(
  pdf: Awaited<ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]>
): Promise<ExtractedOutlineItem[]> {
  try {
    const rawOutline = await pdf.getOutline();
    if (!rawOutline || rawOutline.length === 0) return [];

    const result: ExtractedOutlineItem[] = [];
    const seen = new Set<string>();

    const walk = async (
      nodes: NonNullable<typeof rawOutline>,
      level: number
    ) => {
      for (const node of nodes) {
        if (result.length >= 120) return;
        const cleanTitle = normalizeArabicText(node.title || "")
          .replace(/\s+/g, " ")
          .trim();
        if (cleanTitle && node.dest) {
          try {
            const dest =
              typeof node.dest === "string"
                ? await pdf.getDestination(node.dest)
                : node.dest;
            const ref = Array.isArray(dest) ? dest[0] : null;
            if (ref && typeof ref === "object") {
              const pageIdx = await pdf.getPageIndex(
                ref as Parameters<typeof pdf.getPageIndex>[0]
              );
              const pageNumber = pageIdx + 1;
              const dedupeKey = `${pageNumber}|${cleanTitle.toLowerCase()}`;
              if (
                pageNumber >= 1 &&
                pageNumber <= pdf.numPages &&
                !seen.has(dedupeKey)
              ) {
                seen.add(dedupeKey);
                result.push({ title: cleanTitle.slice(0, 120), pageNumber, level });
              }
            }
          } catch {
            // Skip unresolvable bookmark target.
          }
        }
        if (level < 2 && Array.isArray(node.items) && node.items.length > 0) {
          await walk(node.items, level + 1);
        }
      }
    };

    await walk(rawOutline, 1);
    result.sort((a, b) => a.pageNumber - b.pageNumber || a.level - b.level);
    return result;
  } catch {
    return [];
  }
}

/**
 * Extracts text geometry, embedded in-book images, PDF outline bookmarks, rich font
 * metadata (bold/italic/monospace), Arabic/RTL direction, text quality report, and
 * Page 1 cover image from a PDF File.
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
  // Parse font glyph-name/width tables BEFORE pdf.js takes ownership of the buffer.
  let fontTables = new Map<string, PdfFontGlyphTable>();
  try {
    fontTables = parsePdfFontGlyphTables(new Uint8Array(arrayBuffer));
  } catch {
    fontTables = new Map();
  }
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: "/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/standard_fonts/",
    wasmUrl: "/wasm/",
    iccUrl: "/iccs/",
    useSystemFonts: true,
    fontExtraProperties: true,
  });

  const pdf = await loadingTask.promise;

  try {
    const totalPages = pdf.numPages;
    let suggestedTitle = cleanTitleFromFilename(file.name);
    let suggestedAuthor = "";
    let metadataSubject = "";

    try {
      const meta = await pdf.getMetadata();
      const info = meta?.info as Record<string, unknown> | undefined;
      if (
        info &&
        typeof info.Title === "string" &&
        info.Title.trim().length > 0
      ) {
        suggestedTitle = normalizeArabicText(info.Title).trim();
      }
      if (
        info &&
        typeof info.Author === "string" &&
        info.Author.trim().length > 0
      ) {
        suggestedAuthor = normalizeArabicText(info.Author).trim();
      }
      if (
        info &&
        typeof info.Subject === "string" &&
        info.Subject.trim().length > 0
      ) {
        metadataSubject = normalizeArabicText(info.Subject).trim();
      }
    } catch {
      // Metadata is optional; fall back to filename.
    }

    const outline = await extractPdfOutline(pdf);

    const pages: ExtractedPage[] = [];
    let extractedCover: CoverImage | null = null;
    let foundNonBlankCover = false;
    const maxCoverScanPage = Math.min(5, totalPages);
    let nativeTextPagesSoFar = 0;
    const imageBudget = {
      remainingCount: MAX_BOOK_IMAGES,
      remainingBytes: MAX_BOOK_IMAGE_BYTES,
    };

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const styles = textContent.styles ?? {};
      if (textContent.items.length > 0) {
        nativeTextPagesSoFar += 1;
      }

      // Only resolve operator list when embedded text exists (or once we know it's a native-text
      // book so illustration-only interior pages are still captured), skipping pure scanned PDFs.
      let opList: Awaited<ReturnType<PDFPageProxy["getOperatorList"]>> | null =
        null;
      if (textContent.items.length > 0 || nativeTextPagesSoFar >= 2) {
        try {
          opList = await page.getOperatorList();
        } catch {
          // Non-fatal: fall back to textContent.styles + fontName heuristics.
          opList = null;
        }
      }

      // Lossless path for Arabic fonts whose ligatures/marks lack /ToUnicode entries.
      let opItems: RawTextItem[] | null = null;
      if (opList && fontTables.size > 0) {
        try {
          opItems = extractPageItemsFromOperatorList(
            page,
            opList,
            styles,
            fontTables,
            pdfjs.OPS as unknown as Record<string, number>
          );
        } catch {
          opItems = null;
        }
      }

      const items: RawTextItem[] = opItems ? [...opItems] : [];
      for (const rawItem of opItems ? [] : textContent.items) {
        if (!("str" in rawItem)) continue;
        const transform = Array.isArray(rawItem.transform)
          ? rawItem.transform
          : [1, 0, 0, 1, 0, 0];
        let a = Number(transform[0]) || 0;
        let b = Number(transform[1]) || 0;
        let c = Number(transform[2]) || 0;
        let d = Number(transform[3]) || 0;
        let x = Number(transform[4]) || 0;
        let y = Number(transform[5]) || 0;

        // Account for page /Rotate (90/180/270) so coordinates match visual page orientation.
        if (viewport.rotation !== 0) {
          const rotTransform = pdfjs.Util.transform(viewport.transform, transform);
          a = rotTransform[0];
          b = rotTransform[1];
          c = rotTransform[2];
          d = rotTransform[3];
          x = rotTransform[4];
          y = viewport.height - rotTransform[5];
        }

        const scaleY = Math.hypot(c, d);
        const scaleX = Math.hypot(a, b);
        if (scaleX < 0.5 && scaleY < 0.5) continue;

        // Skip strongly rotated watermarks/sidebars (> ~14 degrees) and vertical margin stamps.
        const angle = Math.atan2(b, a);
        if (Math.abs(angle) > 0.25) continue;

        const fontSize = scaleY || scaleX || rawItem.height || 12;
        const itemWidth = Number(rawItem.width) || 0;

        // Skip clipped off-page items.
        if (
          x + itemWidth < -10 ||
          x > viewport.width + 10 ||
          y < -10 ||
          y > viewport.height + 10
        ) {
          continue;
        }

        const dir =
          rawItem.dir === "rtl" || rawItem.dir === "ttb" ? rawItem.dir : "ltr";

        const fontName = rawItem.fontName || "";
        const styleEntry = styles[fontName];
        let commonObj: Record<string, unknown> | null = null;
        try {
          if (fontName && page.commonObjs.has(fontName)) {
            const candidate = page.commonObjs.get(fontName);
            if (candidate && typeof candidate === "object") {
              commonObj = candidate as Record<string, unknown>;
            }
          }
        } catch {
          commonObj = null;
        }

        const fontMeta = inferFontStyles(
          fontName,
          styleEntry?.fontFamily,
          commonObj
        );

        items.push({
          str: rawItem.str,
          x,
          y,
          width: itemWidth,
          height: Number(rawItem.height) || fontSize,
          fontSize,
          fontName,
          fontFamily: fontMeta.fontFamily,
          isBold: fontMeta.bold,
          isItalic: fontMeta.italic,
          isCode: fontMeta.code,
          hasEOL: Boolean(rawItem.hasEOL),
          dir,
        });
      }

      let pageImages: ExtractedImage[] = [];
      if (
        opList &&
        imageBudget.remainingCount > 0 &&
        imageBudget.remainingBytes > 0
      ) {
        try {
          pageImages = await extractPageImagesFromOperatorList(
            page,
            opList,
            viewport,
            pdfjs.OPS as unknown as Record<string, number>,
            pdfjs.Util as unknown as {
              transform: (m1: number[], m2: number[]) => number[];
            },
            pageNumber,
            imageBudget
          );
        } catch {
          pageImages = [];
        }
      }

      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        items,
        ...(pageImages.length > 0 ? { images: pageImages } : {}),
      });

      if (!foundNonBlankCover && pageNumber <= maxCoverScanPage) {
        if (pageNumber === 1) {
          onProgress?.({
            phase: "cover",
            currentPage: 1,
            totalPages,
            percent: Math.min(
              92,
              Math.round((1 / Math.max(1, totalPages)) * 82) + 8
            ),
          });
        }
        try {
          const rendered = await renderPageAsCover(page);
          if (rendered) {
            if (pageNumber === 1 || !rendered.isBlank) {
              extractedCover = rendered.cover;
            }
            if (!rendered.isBlank) {
              foundNonBlankCover = true;
            }
          }
        } catch {
          if (pageNumber === 1) extractedCover = null;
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

    // 4-signal layout classification: only sample interior pages visually when
    // there is no valid native text layer (fast ~0.3s check on <=320px canvases).
    let layoutAnalysis: LayoutAnalysis;
    if (textQuality.status === "ok") {
      layoutAnalysis = classifyBookLayout(textQuality, [], totalPages);
    } else {
      const samplePageNumbers = pickLayoutSamplePages(totalPages);
      const sampledProfiles: PageVisualProfile[] = [];
      for (const pn of samplePageNumbers) {
        let samplePage: Awaited<ReturnType<typeof pdf.getPage>> | null = null;
        const canvas = document.createElement("canvas");
        try {
          samplePage = await pdf.getPage(pn);
          const baseVp = samplePage.getViewport({ scale: 1 });
          const longest = Math.max(baseVp.width, baseVp.height, 1);
          const scale = Math.min(1, 320 / longest);
          const vp = samplePage.getViewport({ scale });
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          await samplePage.render({
            canvas,
            viewport: vp,
            background: "#ffffff",
          }).promise;
          if (ctx) {
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            sampledProfiles.push(
              analyzePageVisualProfile(
                imgData.data,
                canvas.width,
                canvas.height,
                pn
              )
            );
          }
        } catch {
          // Ignore individual sample errors and classify using remaining pages.
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          samplePage?.cleanup();
        }
      }
      layoutAnalysis = classifyBookLayout(
        textQuality,
        sampledProfiles,
        totalPages
      );
    }

    const { language: suggestedLanguage, direction } =
      detectLanguageAndDirection(pages, {
        title: suggestedTitle,
        author: suggestedAuthor,
        fileName: file.name,
      });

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
      layoutAnalysis,
      ...(outline.length > 0 ? { outline } : {}),
      ...(metadataSubject ? { metadataSubject } : {}),
    };
  } finally {
    await loadingTask.destroy();
  }
}

function createAbortError(): Error {
  const err = new Error("OCR was cancelled.");
  err.name = "AbortError";
  return err;
}

/**
 * High-DPI local OCR extraction using Tesseract.js parallel scheduler (up to 4 workers,
 * 2.5x canvas scale ~250-300 DPI) with grayscale + contrast + Otsu adaptive threshold
 * binarization. Supports page ranges, live ETA, and cancellation via AbortSignal.
 * Maps real Tesseract line bounding boxes back to PDF point coordinates so headings,
 * paragraph gaps, and margins are preserved. Immediately frees canvas memory after each page.
 */
export async function extractPdfWithOcr(
  file: File,
  optionsOrLanguages: OcrOptions | string[] = ["ara"],
  legacyOnProgress?: (progress: ExtractionProgress) => void
): Promise<ExtractedPdfData> {
  if (typeof window === "undefined") {
    throw new Error("OCR extraction must run in the browser.");
  }

  const options: OcrOptions = Array.isArray(optionsOrLanguages)
    ? { languages: optionsOrLanguages, onProgress: legacyOnProgress }
    : optionsOrLanguages;

  const ocrLanguages = options.languages ?? ["ara"];
  const signal = options.signal;
  const onProgress = options.onProgress;

  if (signal?.aborted) {
    throw createAbortError();
  }

  onProgress?.({
    phase: "loading",
    currentPage: 0,
    totalPages: 0,
    percent: 3,
  });

  const [pdfjs, tesseract] = await Promise.all([
    import("pdfjs-dist"),
    import("tesseract.js"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  if (signal?.aborted) {
    throw createAbortError();
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: "/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/standard_fonts/",
    wasmUrl: "/wasm/",
    iccUrl: "/iccs/",
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const fromPage = Math.max(1, Math.min(totalPages, options.startPage ?? 1));
  const toPage = Math.max(
    fromPage,
    Math.min(totalPages, options.endPage ?? totalPages)
  );
  const pageNumbers: number[] = [];
  for (let p = fromPage; p <= toPage; p += 1) {
    pageNumbers.push(p);
  }
  const targetCount = pageNumbers.length;

  const hardwareThreads =
    typeof navigator !== "undefined" && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  const defaultWorkers = Math.max(
    1,
    Math.min(4, Math.floor(hardwareThreads / 2))
  );
  const workerCount = Math.max(
    1,
    Math.min(targetCount, options.maxWorkers ?? defaultWorkers)
  );

  let suggestedTitle = cleanTitleFromFilename(file.name);
  let suggestedAuthor = "";
  let metadataSubject = "";
  try {
    const meta = await pdf.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (
      info &&
      typeof info.Title === "string" &&
      info.Title.trim().length > 0
    ) {
      suggestedTitle = normalizeArabicText(info.Title).trim();
    }
    if (
      info &&
      typeof info.Author === "string" &&
      info.Author.trim().length > 0
    ) {
      suggestedAuthor = normalizeArabicText(info.Author).trim();
    }
    if (
      info &&
      typeof info.Subject === "string" &&
      info.Subject.trim().length > 0
    ) {
      metadataSubject = normalizeArabicText(info.Subject).trim();
    }
  } catch {
    // Metadata is optional.
  }

  const outline = await extractPdfOutline(pdf);

  const scheduler = tesseract.createScheduler();
  const TESSDATA_STD_URL = "https://tessdata.projectnaptha.com/4.0.0";
  let bilingualWorkerPromise: Promise<
    Awaited<ReturnType<typeof tesseract.createWorker>>
  > | null = null;
  let bilingualQueue: Promise<unknown> = Promise.resolve();

  const recognizeLineBilingual = (
    sourceCanvas: HTMLCanvasElement,
    bbox: { x0: number; y0: number; x1: number; y1: number }
  ): Promise<{ text: string; confidence: number } | null> => {
    const task = async (): Promise<{ text: string; confidence: number } | null> => {
      if (signal?.aborted) return null;
      if (!bilingualWorkerPromise) {
        bilingualWorkerPromise = tesseract
          .createWorker(["ara", "eng"], tesseract.OEM.LSTM_ONLY, {
            langPath: TESSDATA_STD_URL,
          })
          .then(async (w) => {
            await w.setParameters({ user_defined_dpi: "180" });
            return w;
          });
      }
      let bw: Awaited<ReturnType<typeof tesseract.createWorker>>;
      try {
        bw = await bilingualWorkerPromise;
      } catch {
        bilingualWorkerPromise = null;
        return null;
      }

      const pad = 8;
      const sx = Math.max(0, Math.floor(bbox.x0 - pad));
      const sy = Math.max(0, Math.floor(bbox.y0 - pad));
      const sw = Math.min(
        sourceCanvas.width - sx,
        Math.ceil(bbox.x1 - bbox.x0 + pad * 2)
      );
      const sh = Math.min(
        sourceCanvas.height - sy,
        Math.ceil(bbox.y1 - bbox.y0 + pad * 2)
      );
      if (sw < 16 || sh < 8) return null;

      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = sw;
      cropCanvas.height = sh;
      try {
        const cropCtx = cropCanvas.getContext("2d");
        if (!cropCtx) return null;
        cropCtx.fillStyle = "#ffffff";
        cropCtx.fillRect(0, 0, sw, sh);
        cropCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

        const res = await bw.recognize(cropCanvas);
        const text = (res.data.text || "").replace(/\r?\n/g, " ").trim();
        return text ? { text, confidence: res.data.confidence ?? 0 } : null;
      } catch {
        return null;
      } finally {
        cropCanvas.width = 0;
        cropCanvas.height = 0;
      }
    };

    const next = bilingualQueue.then(task, task);
    bilingualQueue = next.catch(() => undefined);
    return next;
  };

  try {
    if (signal?.aborted) {
      throw createAbortError();
    }

    onProgress?.({
      phase: "ocr",
      currentPage: 0,
      totalPages: targetCount,
      percent: 5,
      ocrWorkers: workerCount,
    });

    const workers = await Promise.all(
      Array.from({ length: workerCount }, async () => {
        const w = await tesseract.createWorker(
          ocrLanguages,
          tesseract.OEM.LSTM_ONLY,
          { langPath: TESSDATA_STD_URL }
        );
        await w.setParameters({ user_defined_dpi: "180" });
        return w;
      })
    );

    if (signal?.aborted) {
      await Promise.all(workers.map((w) => w.terminate()));
      throw createAbortError();
    }

    for (const w of workers) {
      scheduler.addWorker(w);
    }

    // Grab the first non-blank cover within pages 1..5 if available.
    let extractedCover: CoverImage | null = null;
    if (!options.skipCover) {
      const maxCoverScanPage = Math.min(5, totalPages);
      for (let coverPage = 1; coverPage <= maxCoverScanPage; coverPage += 1) {
        if (signal?.aborted) break;
        try {
          const p = await pdf.getPage(coverPage);
          const rendered = await renderPageAsCover(p);
          p.cleanup();
          if (rendered) {
            if (coverPage === 1 || !rendered.isBlank) {
              extractedCover = rendered.cover;
            }
            if (!rendered.isBlank) {
              break;
            }
          }
        } catch {
          // Ignore cover read error and continue.
        }
      }
    }

    const OCR_SCALE = 2.5; // ~250-300 DPI for sharp Arabic & Latin OCR accuracy.
    const isArabicOnlyHint =
      ocrLanguages.includes("ara") && !ocrLanguages.includes("eng");

    const results: Array<ExtractedPage | null> = new Array(targetCount).fill(
      null
    );
    let nextIndex = 0;
    let completedPages = 0;
    const ocrStartTime = performance.now();

    const runWorkerLoop = async () => {
      while (true) {
        if (signal?.aborted) {
          throw createAbortError();
        }
        const idx = nextIndex;
        if (idx >= targetCount) return;
        nextIndex += 1;

        const pageNumber = pageNumbers[idx];
        const page = await pdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const ocrViewport = page.getViewport({ scale: OCR_SCALE });

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(ocrViewport.width));
        canvas.height = Math.max(1, Math.floor(ocrViewport.height));

        const items: RawTextItem[] = [];
        try {
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }

          await page.render({
            canvas,
            viewport: ocrViewport,
            background: "#ffffff",
          }).promise;

          const ctxForBlank = canvas.getContext("2d", {
            willReadFrequently: true,
          });
          let isBlankPage = false;
          if (ctxForBlank) {
            try {
              const rawImage = ctxForBlank.getImageData(
                0,
                0,
                canvas.width,
                canvas.height
              );
              isBlankPage = isImageDataMostlyBlank(rawImage.data);
            } catch {
              isBlankPage = false;
            }
          }

          if (!isBlankPage) {
            preprocessCanvasForOcr(canvas);

            if (signal?.aborted) {
              throw createAbortError();
            }

            const result = await scheduler.addJob(
              "recognize",
              canvas,
              {},
              { text: true, blocks: true }
            );

            const blocks = result.data.blocks ?? [];
            for (const block of blocks) {
              for (const paragraph of block.paragraphs ?? []) {
                for (const line of paragraph.lines ?? []) {
                  let rawLine = (line.text || "").replace(/\r?\n/g, " ").trim();
                  if (!rawLine) continue;

                  // Drop ultra-low-confidence publisher seal / graphic specks.
                  const wordCount = rawLine.split(/\s+/).filter(Boolean).length;
                  const hasRealWord = /[A-Za-z\u0621-\u064A]{2,}/.test(rawLine);
                  if (typeof line.confidence === "number") {
                    if (line.confidence < 25 && !hasRealWord) continue;
                    if (line.confidence < 22 && wordCount <= 2) continue;
                  }

                  const bbox = line.bbox;
                  let lineConfidence = line.confidence ?? 0;

                  // Lazy hybrid bilingual fallback: only re-OCR individual lines where Arabic-only
                  // OCR emitted garbled Latin/digit/symbol artifacts (e.g. English/French citations).
                  if (
                    isArabicOnlyHint &&
                    isLikelyGarbledLatinInArabicOcr(rawLine, line.confidence)
                  ) {
                    const fallback = await recognizeLineBilingual(canvas, bbox);
                    if (fallback) {
                      const origGlue = countOcrMixedGlueTokens(rawLine);
                      const fbGlue = countOcrMixedGlueTokens(fallback.text);
                      const fbHasLetters =
                        /[A-Za-z\u0621-\u064A]{2,}/.test(fallback.text);
                      if (
                        fbHasLetters &&
                        (fallback.confidence > lineConfidence + 3 ||
                          fbGlue < origGlue)
                      ) {
                        rawLine = fallback.text;
                        lineConfidence = fallback.confidence;
                      }
                    }
                  }

                  const rtlCount = countMatches(rawLine, RTL_CHAR_RE);
                  const ltrCount = countMatches(rawLine, LTR_LETTER_RE);
                  const isLineRtl =
                    isArabicOnlyHint && ltrCount > rtlCount * 2
                      ? false
                      : isArabicOnlyHint ||
                        (rtlCount > 0 && rtlCount >= ltrCount * 0.6);

                  const lineText = cleanOcrLineText(rawLine, isLineRtl);
                  if (!lineText) continue;

                  // Compute line fontSize from median multi-char word height (immune to line skew!).
                  const wordHeights = (line.words ?? [])
                    .filter((w) => (w.text || "").trim().length >= 2)
                    .map((w) => Math.max(0, w.bbox.y1 - w.bbox.y0))
                    .filter((h) => h >= 6);
                  const rawHeightPx =
                    wordHeights.length > 0
                      ? simpleMedian(wordHeights, bbox.y1 - bbox.y0)
                      : line.rowAttributes?.rowHeight || bbox.y1 - bbox.y0;

                  const pdfX = Math.max(0, bbox.x0 / OCR_SCALE);
                  const pdfWidth = Math.max(12, (bbox.x1 - bbox.x0) / OCR_SCALE);

                  // Prefer Tesseract line baseline Y over bbox.y1 so deep descenders don't split lines.
                  const baselineMidPx =
                    line.baseline &&
                    Number.isFinite(line.baseline.y0) &&
                    Number.isFinite(line.baseline.y1)
                      ? (line.baseline.y0 + line.baseline.y1) / 2
                      : NaN;
                  const anchorYPx =
                    Number.isFinite(baselineMidPx) &&
                    baselineMidPx >= bbox.y0 - 4 &&
                    baselineMidPx <= bbox.y1 + 4
                      ? baselineMidPx
                      : bbox.y1;

                  const pdfY = baseViewport.height - anchorYPx / OCR_SCALE;
                  const pdfHeight = Math.max(8, (bbox.y1 - bbox.y0) / OCR_SCALE);
                  const fontSize = Math.max(
                    8,
                    Math.min(48, (rawHeightPx / OCR_SCALE) * 0.85)
                  );

                  items.push({
                    str: lineText,
                    x: pdfX,
                    y: pdfY,
                    width: pdfWidth,
                    height: pdfHeight,
                    fontSize,
                    fontName: "ocr",
                    isBold: false,
                    isItalic: false,
                    isCode: false,
                    hasEOL: true,
                    dir: isLineRtl ? "rtl" : "ltr",
                  });
                }
              }
            }

            // Fallback if blocks output is empty for any reason.
            if (items.length === 0 && result.data.text) {
              const rawLines = result.data.text
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => l.length > 0);
              const lineStep =
                rawLines.length > 0
                  ? Math.max(14, (baseViewport.height * 0.84) / rawLines.length)
                  : 16;

              rawLines.forEach((lineText, lineIdx) => {
                const rtlCount = countMatches(lineText, RTL_CHAR_RE);
                const ltrCount = countMatches(lineText, LTR_LETTER_RE);
                const isLineRtl =
                  isArabicOnlyHint ||
                  (rtlCount > 0 && rtlCount >= ltrCount * 0.6);
                items.push({
                  str: lineText,
                  x: 72,
                  y: baseViewport.height * 0.9 - lineIdx * lineStep,
                  width: Math.max(60, baseViewport.width - 144),
                  height: 12,
                  fontSize: 12,
                  fontName: "ocr",
                  isBold: false,
                  isItalic: false,
                  isCode: false,
                  hasEOL: true,
                  dir: isLineRtl ? "rtl" : "ltr",
                });
              });
            }
          }
        } finally {
          // Release GPU/RAM canvas buffer immediately after each page.
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }

        results[idx] = {
          pageNumber,
          width: baseViewport.width,
          height: baseViewport.height,
          items,
        };

        completedPages += 1;
        if (
          options.onPartialPages &&
          (completedPages === 4 ||
            completedPages === targetCount ||
            completedPages % 10 === 0)
        ) {
          const partial = results.filter((p): p is ExtractedPage => p !== null);
          if (partial.some((p) => p.items.length > 0)) {
            options.onPartialPages(partial, completedPages);
          }
        }
        const elapsedMs = performance.now() - ocrStartTime;
        const avgPerPageMs = elapsedMs / completedPages;
        const remainingPages = Math.max(0, targetCount - completedPages);
        const etaSeconds =
          completedPages > 0 && remainingPages > 0
            ? Math.max(1, Math.round((avgPerPageMs * remainingPages) / 1000))
            : 0;

        onProgress?.({
          phase: "ocr",
          currentPage: completedPages,
          totalPages: targetCount,
          percent: Math.min(
            98,
            Math.round((completedPages / Math.max(1, targetCount)) * 88) + 8
          ),
          etaSeconds,
          ocrWorkers: workerCount,
        });
      }
    };

    await Promise.all(
      Array.from({ length: workerCount }, () => runWorkerLoop())
    );

    const pages = results.filter((p): p is ExtractedPage => p !== null);
    const textQuality = analyzeTextQuality(pages, { isOcr: true });
    const detected = detectLanguageAndDirection(pages, {
      title: suggestedTitle,
      author: suggestedAuthor,
      fileName: file.name,
    });
    const suggestedLanguage =
      isArabicOnlyHint &&
      pages.some((p) =>
        p.items.some((it) => countMatches(it.str, ARABIC_LETTER_RE) > 0)
      )
        ? "ar"
        : detected.language;
    const direction: TextDirection =
      suggestedLanguage === "ar" ? "rtl" : detected.direction;

    onProgress?.({
      phase: "done",
      currentPage: targetCount,
      totalPages: targetCount,
      percent: 100,
      etaSeconds: 0,
      ocrWorkers: workerCount,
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
      ...(outline.length > 0 ? { outline } : {}),
      ...(metadataSubject ? { metadataSubject } : {}),
    };
  } finally {
    if (bilingualWorkerPromise) {
      try {
        const bw = await bilingualWorkerPromise;
        await bw.terminate();
      } catch {
        // Ignore cleanup errors.
      }
    }
    await scheduler.terminate();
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
