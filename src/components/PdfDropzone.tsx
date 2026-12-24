"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, RotateCcw, Upload } from "lucide-react";
import { formatFileSize, type ExtractionProgress } from "@/lib/pdfToKindleEpub";

interface PdfDropzoneProps {
  onFileSelect: (file: File) => void;
  isProcessing: boolean;
  progress: ExtractionProgress | null;
  activeFile: { name: string; size: number; pageCount?: number } | null;
  error: string | null;
  onReset: () => void;
}

function isPdfFile(file: File): boolean {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

export function PdfDropzone({
  onFileSelect,
  isProcessing,
  progress,
  activeFile,
  error,
  onReset,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = localError || error;

  const handleCandidateFile = (file: File | undefined) => {
    if (!file) return;
    if (!isPdfFile(file)) {
      setLocalError("Only .pdf files are supported. Please drop a PDF document.");
      return;
    }
    setLocalError(null);
    onFileSelect(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;
    handleCandidateFile(event.dataTransfer.files?.[0]);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleCandidateFile(event.target.files?.[0]);
    // Reset input value so selecting the same file again still triggers onChange.
    event.target.value = "";
  };

  const openFilePicker = () => {
    if (!isProcessing) {
      inputRef.current?.click();
    }
  };

  const statusText = (() => {
    if (!progress) return "Reading PDF…";
    if (progress.phase === "loading") return "Opening PDF in local worker…";
    if (progress.phase === "cover") return "Rendering Page 1 as Kindle cover…";
    if (progress.phase === "extracting") {
      return `Extracting page ${progress.currentPage} of ${progress.totalPages}`;
    }
    return "Ready for Kindle export";
  })();

  // Compact active / processing bar once a PDF has been selected
  if (activeFile) {
    return (
      <div className="rounded-2xl border border-[#E5DDD0] bg-white p-4 shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Upload PDF file"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9A3412]/10 text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74]">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                {activeFile.name}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
                <span>{formatFileSize(activeFile.size)}</span>
                {typeof activeFile.pageCount === "number" && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeFile.pageCount}{" "}
                      {activeFile.pageCount === 1 ? "page" : "pages"}
                    </span>
                  </>
                )}
                {!isProcessing && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {!isProcessing && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#282420] dark:text-[#A8A29E] dark:hover:border-[#4A433B] dark:hover:text-[#F5F0E8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Convert another PDF
            </button>
          )}
        </div>

        {(isProcessing || (progress && progress.percent < 100)) && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E]">
              <span>{statusText}</span>
              <span className="font-medium tabular-nums text-[#1C1917] dark:text-[#F5F0E8]">
                {progress?.percent ?? 0}%
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DC] dark:bg-[#2E2924]"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress?.percent ?? 0}
            >
              <div
                className="h-full rounded-full bg-[#9A3412] transition-all duration-200 ease-out dark:bg-[#EA580C]"
                style={{ width: `${Math.max(4, progress?.percent ?? 4)}%` }}
              />
            </div>
          </div>
        )}

        {displayedError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-700/20 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-400/25 dark:bg-red-950/30 dark:text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{displayedError}</span>
          </div>
        )}
      </div>
    );
  }

  // Initial full editorial dropzone
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div
        role="button"
        tabIndex={0}
        onClick={openFilePicker}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openFilePicker();
          }
        }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`group relative cursor-pointer rounded-3xl border-2 border-dashed px-6 py-14 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412]/50 sm:px-10 sm:py-16 ${
          isDragging
            ? "border-[#9A3412] bg-[#FBF1EA] shadow-sm dark:border-[#EA580C] dark:bg-[#261B15]"
            : "border-[#D8CEBC] bg-white hover:border-[#BFA992] hover:bg-[#FFFDFA] dark:border-[#3A332C] dark:bg-[#1E1B18] dark:hover:border-[#594C40] dark:hover:bg-[#231F1B]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Upload PDF file"
        />

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] text-[#9A3412] transition-transform duration-200 group-hover:-translate-y-0.5 dark:border-[#3A332C] dark:bg-[#282420] dark:text-[#FDBA74]">
          <Upload className="h-6 w-6" strokeWidth={1.75} />
        </div>

        <h2 className="mt-5 font-serif text-2xl font-medium tracking-tight text-[#1C1917] dark:text-[#F5F0E8]">
          Drop your PDF here
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
          Click to choose a <span className="font-medium text-[#1C1917] dark:text-[#F5F0E8]">.pdf</span> file from your device. It is parsed, reflowed, and packaged into an EPUB 3 right in this tab.
        </p>

        <div className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] shadow-xs transition-colors group-hover:bg-[#9A3412] dark:bg-[#F5F0E8] dark:text-[#141210] dark:group-hover:bg-[#FDBA74]">
          Choose PDF file
        </div>

        <p className="mt-4 text-xs text-[#78716C] dark:text-[#8A8178]">
          Input: .pdf only &nbsp;·&nbsp; Output: Kindle-ready .epub 3
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-red-700/20 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-400/25 dark:bg-red-950/30 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{displayedError}</span>
        </div>
      )}
    </div>
  );
}
