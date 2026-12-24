"use client";

import { useState } from "react";
import { BookOpenText, ChevronDown, ChevronUp, List } from "lucide-react";
import type { ProcessedBook } from "@/lib/pdfToKindleEpub";

interface ChapterPreviewProps {
  book: ProcessedBook;
  bookTitle: string;
}

export function ChapterPreview({ book, bookTitle }: ChapterPreviewProps) {
  const [showToc, setShowToc] = useState(false);
  const firstChapter = book.chapters[0];
  const previewBlocks = firstChapter ? firstChapter.blocks.slice(0, 48) : [];
  const hasMoreBlocks = firstChapter ? firstChapter.blocks.length > 48 : false;

  return (
    <section
      aria-label="First chapter preview"
      className="flex flex-col overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD0] bg-[#FAF7F2] px-4 py-3 dark:border-[#332E29] dark:bg-[#181512]">
        <div className="flex items-center gap-2">
          <BookOpenText className="h-4 w-4 text-[#9A3412] dark:text-[#FDBA74]" />
          <h2 className="text-xs font-semibold tracking-wide text-[#1C1917] uppercase dark:text-[#F5F0E8]">
            First-Chapter Preview
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span className="tabular-nums">
            {book.stats.totalWords.toLocaleString()} words
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setShowToc((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5DDD0] bg-white px-2 py-0.5 font-medium text-[#1C1917] transition-colors hover:border-[#CFC3AF] dark:border-[#3A332C] dark:bg-[#231F1B] dark:text-[#F5F0E8] dark:hover:border-[#52483E]"
          >
            <List className="h-3 w-3" />
            <span>
              {book.stats.chapterCount}{" "}
              {book.stats.chapterCount === 1 ? "chapter" : "chapters"}
            </span>
            {showToc ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {showToc && (
        <div className="border-b border-[#E5DDD0] bg-[#F6F1E8] px-4 py-3 dark:border-[#332E29] dark:bg-[#1A1714]">
          <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#78716C] uppercase dark:text-[#8A8178]">
            Detected Table of Contents
          </p>
          <ol className="max-h-40 space-y-1 overflow-y-auto pr-1 text-xs text-[#44403C] editorial-scroll dark:text-[#D6CEC2]">
            {book.chapters.map((chapter, index) => (
              <li key={chapter.id} className="flex items-baseline gap-2">
                <span className="w-5 shrink-0 text-right tabular-nums text-[#8A8178]">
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
          <p className="mb-4 text-center font-serif text-xs tracking-widest text-[#8A8178] uppercase">
            {bookTitle.trim() || "Untitled Book"}
          </p>

          <div className="kindle-preview">
            {previewBlocks.length > 0 ? (
              previewBlocks.map((block, index) => {
                if (block.type === "h1") {
                  return <h1 key={index}>{block.text}</h1>;
                }
                if (block.type === "h2") {
                  return <h2 key={index}>{block.text}</h2>;
                }
                return <p key={index}>{block.text}</p>;
              })
            ) : (
              <p>No readable text found in this chapter.</p>
            )}
          </div>

          {hasMoreBlocks && (
            <p className="mt-6 border-t border-dashed border-[#E5DDD0] pt-4 text-center text-xs text-[#78716C] dark:border-[#332E29] dark:text-[#8A8178]">
              Showing first {previewBlocks.length} of {firstChapter.blocks.length}{" "}
              blocks in Chapter 1 — full book is included in the EPUB download.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#E5DDD0] bg-[#FAF7F2] px-4 py-2 text-[11px] text-[#78716C] dark:border-[#332E29] dark:bg-[#181512] dark:text-[#8A8178]">
        <span className="truncate">
          {firstChapter ? firstChapter.title : "Chapter 1"}
        </span>
        <span className="shrink-0">Reflowable EPUB 3 preview</span>
      </div>
    </section>
  );
}
