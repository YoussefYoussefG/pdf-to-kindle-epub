"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpenText,
  ChevronDown,
  ChevronUp,
  List,
  Loader2,
  ScanText,
} from "lucide-react";
import { AUTO_OCR_MAX_PAGES } from "@/lib/config";
import {
  isRtlLanguage,
  mergeAdjacentSpans,
  wrapArabicBidiSegments,
  type InlineSpan,
  type ProcessedBook,
  type TextQualityReport,
} from "@/lib/pdfToKindleEpub";
import type { UiStrings } from "@/lib/i18n";

interface ChapterPreviewProps {
  book: ProcessedBook;
  bookTitle: string;
  bookLanguage: string;
  textQuality: TextQualityReport;
  strings: UiStrings;
  pageCount?: number;
  onRunOcr?: (range?: { startPage?: number; endPage?: number }) => void;
  onCancelOcr?: () => void;
  isOcrRunning?: boolean;
  usedOcr?: boolean;
  ocrNotice?: string | null;
}

function renderInlineSpans(
  spans: InlineSpan[],
  isRtl: boolean,
  omitBold = false
): React.ReactNode {
  const merged = mergeAdjacentSpans(spans);
  return merged.map((span, idx) => {
    const content: React.ReactNode = isRtl
      ? wrapArabicBidiSegments(span.text).map((seg, segIdx) =>
          seg.isLtr ? (
            <bdi key={segIdx} dir="ltr">
              {seg.text}
            </bdi>
          ) : (
            <React.Fragment key={segIdx}>{seg.text}</React.Fragment>
          )
        )
      : span.text;

    let node: React.ReactNode = content;
    if (span.code) node = <code>{node}</code>;
    if (span.italic) node = <em>{node}</em>;
    if (span.bold && !omitBold) node = <strong>{node}</strong>;
    return <React.Fragment key={idx}>{node}</React.Fragment>;
  });
}

export function ChapterPreview({
  book,
  bookTitle,
  bookLanguage,
  textQuality,
  strings,
  pageCount = 0,
  onRunOcr,
  onCancelOcr,
  isOcrRunning = false,
  usedOcr = false,
  ocrNotice = null,
}: ChapterPreviewProps) {
  const [showToc, setShowToc] = useState(false);
  const firstChapter = book.chapters[0];
  const previewBlocks = firstChapter ? firstChapter.blocks.slice(0, 48) : [];
  const hasMoreBlocks = firstChapter ? firstChapter.blocks.length > 48 : false;
  const isRtl = isRtlLanguage(bookLanguage) || book.direction === "rtl";

  return (
    <section
      aria-label={strings.previewHeading}
      className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD0] bg-[#FAF7F2] px-4 py-3 dark:border-[#332E29] dark:bg-[#181512]">
        <div className="flex items-center gap-2">
          <BookOpenText className="h-4 w-4 text-[#9A3412] dark:text-[#FDBA74]" />
          <h2 className="text-xs font-semibold tracking-wide text-[#1C1917] uppercase dark:text-[#F5F0E8]">
            {strings.previewHeading}
          </h2>
          {isRtl && (
            <span className="rounded-full bg-[#9A3412]/10 px-2 py-0.5 text-[10px] font-semibold text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74]">
              RTL
            </span>
          )}
          {usedOcr && textQuality.status === "ok" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
              <ScanText className="h-3 w-3" />
              {strings.ocrRecoveredBadge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span className="tabular-nums">
            {strings.wordsLabel(book.stats.totalWords)}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setShowToc((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E5DDD0] bg-white px-2 py-0.5 font-medium text-[#1C1917] transition-colors hover:border-[#CFC3AF] dark:border-[#3A332C] dark:bg-[#231F1B] dark:text-[#F5F0E8] dark:hover:border-[#52483E]"
          >
            <List className="h-3 w-3" />
            <span>{strings.chaptersLabel(book.stats.chapterCount)}</span>
            {showToc ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* Anti-hallucination / unreadable text warning + optional local OCR */}
      {textQuality.status !== "ok" && (
        <div
          role="alert"
          className="border-b border-amber-700/25 bg-amber-50 px-5 py-4 text-xs text-amber-950 dark:border-amber-400/25 dark:bg-amber-950/35 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="space-y-1.5">
              <p className="font-semibold">{strings.unreadableBannerTitle}</p>
              <p className="leading-relaxed">
                {textQuality.status === "scanned"
                  ? strings.scannedReason
                  : textQuality.reasonCode === "arabic_ligature_ascii_collision"
                  ? strings.arabicLigatureReason
                  : strings.corruptedReason}
              </p>
              {ocrNotice && isOcrRunning && (
                <p className="text-[11px] font-medium text-[#9A3412] dark:text-[#FDBA74]">
                  {ocrNotice}
                </p>
              )}
              <p className="text-[11px] opacity-85">
                {textQuality.status === "scanned" &&
                pageCount > AUTO_OCR_MAX_PAGES
                  ? strings.largeScannedNote(pageCount)
                  : strings.antiHallucinationNote}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {onRunOcr &&
                  textQuality.status === "scanned" &&
                  pageCount > AUTO_OCR_MAX_PAGES && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRunOcr({ startPage: 1, endPage: 20 })}
                        disabled={isOcrRunning}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#9A3412] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#7C2D12] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#C2410C] dark:hover:bg-[#9A3412]"
                      >
                        {isOcrRunning ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {strings.runningOcrButton}
                          </>
                        ) : (
                          <>
                            <ScanText className="h-3.5 w-3.5" />
                            {strings.runOcrQuickTestButton(20)}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRunOcr({ startPage: 1, endPage: pageCount })
                        }
                        disabled={isOcrRunning}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-800/30 bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-amber-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-300/30 dark:bg-[#231F1B] dark:text-amber-100"
                      >
                        <ScanText className="h-3.5 w-3.5" />
                        {strings.runOcrAllPagesButton(pageCount)}
                      </button>
                    </>
                  )}
                {onRunOcr &&
                  !(
                    textQuality.status === "scanned" &&
                    pageCount > AUTO_OCR_MAX_PAGES
                  ) && (
                    <button
                      type="button"
                      onClick={() => onRunOcr()}
                      disabled={isOcrRunning}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#9A3412] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#7C2D12] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#C2410C] dark:hover:bg-[#9A3412]"
                    >
                      {isOcrRunning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {strings.runningOcrButton}
                        </>
                      ) : (
                        <>
                          <ScanText className="h-3.5 w-3.5" />
                          {strings.runOcrButton}
                        </>
                      )}
                    </button>
                  )}
                {isOcrRunning && onCancelOcr && (
                  <button
                    type="button"
                    onClick={onCancelOcr}
                    className="inline-flex cursor-pointer items-center rounded-lg border border-amber-800/30 bg-white/80 px-3 py-1.5 text-[11px] font-medium text-amber-950 transition-colors hover:bg-white dark:border-amber-300/30 dark:bg-[#231F1B] dark:text-amber-100"
                  >
                    {strings.cancelOcrButton}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showToc && (
        <div className="border-b border-[#E5DDD0] bg-[#F6F1E8] px-4 py-3 dark:border-[#332E29] dark:bg-[#1A1714]">
          <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#78716C] uppercase dark:text-[#8A8178]">
            {strings.tocHeading}
          </p>
          <ol
            dir={isRtl ? "rtl" : "ltr"}
            className="editorial-scroll max-h-40 space-y-1 overflow-y-auto pr-1 text-xs text-[#44403C] dark:text-[#D6CEC2]"
          >
            {book.chapters.map((chapter, index) => (
              <li key={chapter.id} className="flex items-baseline gap-2">
                <span className="w-5 shrink-0 text-end tabular-nums text-[#8A8178]">
                  {index + 1}.
                </span>
                <span className="truncate">{chapter.title}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Kindle reading frame */}
      <div className="editorial-scroll max-h-[640px] overflow-y-auto bg-[#FFFDF9] px-6 py-7 sm:px-9 sm:py-8 dark:bg-[#1B1815]">
        <div className="mx-auto max-w-[60ch]">
          <p
            dir={isRtl ? "rtl" : "ltr"}
            className="mb-4 text-center font-serif text-xs tracking-widest text-[#8A8178] uppercase"
          >
            {bookTitle.trim() || strings.titlePlaceholder}
          </p>

          <div
            className="kindle-preview"
            dir={isRtl ? "rtl" : "ltr"}
            lang={bookLanguage}
          >
            {previewBlocks.length > 0 ? (
              previewBlocks.map((block, index) => {
                if (block.type === "h1") {
                  return (
                    <h1 key={index}>
                      {renderInlineSpans(block.spans, isRtl, true)}
                    </h1>
                  );
                }
                if (block.type === "h2") {
                  return (
                    <h2 key={index}>
                      {renderInlineSpans(block.spans, isRtl, true)}
                    </h2>
                  );
                }
                if (block.type === "blockquote") {
                  return (
                    <blockquote key={index}>
                      {block.paragraphs.map((para, pIdx) => (
                        <p key={pIdx}>
                          {renderInlineSpans(para.spans, isRtl)}
                        </p>
                      ))}
                    </blockquote>
                  );
                }
                if (block.type === "ul") {
                  return (
                    <ul key={index}>
                      {block.items.map((item, iIdx) => (
                        <li key={iIdx}>
                          {renderInlineSpans(item.spans, isRtl)}
                        </li>
                      ))}
                    </ul>
                  );
                }
                if (block.type === "ol") {
                  return (
                    <ol key={index}>
                      {block.items.map((item, iIdx) => (
                        <li key={iIdx}>
                          {renderInlineSpans(item.spans, isRtl)}
                        </li>
                      ))}
                    </ol>
                  );
                }
                if (block.type === "p") {
                  return (
                    <p key={index}>{renderInlineSpans(block.spans, isRtl)}</p>
                  );
                }
                return null;
              })
            ) : (
              <p>{strings.noReadableText}</p>
            )}
          </div>

          {hasMoreBlocks && (
            <p className="mt-6 border-t border-dashed border-[#E5DDD0] pt-4 text-center text-xs text-[#78716C] dark:border-[#332E29] dark:text-[#8A8178]">
              {strings.moreBlocksNote(
                previewBlocks.length,
                firstChapter.blocks.length
              )}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#E5DDD0] bg-[#FAF7F2] px-4 py-2 text-[11px] text-[#78716C] dark:border-[#332E29] dark:bg-[#181512] dark:text-[#8A8178]">
        <span className="truncate" dir={isRtl ? "rtl" : "ltr"}>
          {firstChapter ? firstChapter.title : ""}
        </span>
        <span className="shrink-0">{strings.previewFooterTag}</span>
      </div>
    </section>
  );
}
