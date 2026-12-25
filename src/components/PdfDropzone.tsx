"use client";

import { useRef, useState } from "react";
import { AlertTriangle, FolderArchive, Upload, X } from "lucide-react";
import type { FileValidationWarning } from "@/lib/fileValidation";
import type { UiStrings } from "@/lib/i18n";

interface PdfDropzoneProps {
  onFilesSelect: (files: File[]) => void;
  isBusy: boolean;
  warnings: FileValidationWarning[];
  onDismissWarning: (id: string) => void;
  strings: UiStrings;
}

export function PdfDropzone({
  onFilesSelect,
  isBusy,
  warnings,
  onDismissWarning,
  strings,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleCandidateFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFilesSelect(Array.from(fileList));
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isBusy) return;
    handleCandidateFiles(event.dataTransfer.files);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isBusy) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleCandidateFiles(event.target.files);
    event.target.value = "";
  };

  const openFilePicker = () => {
    if (!isBusy) {
      inputRef.current?.click();
    }
  };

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
          multiple
          accept=".pdf,.zip,application/pdf,application/zip,application/x-zip-compressed"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Upload PDF or ZIP files"
        />

        <div className="mx-auto flex h-14 w-14 items-center justify-center gap-1 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] text-[#9A3412] transition-transform duration-200 group-hover:-translate-y-0.5 dark:border-[#3A332C] dark:bg-[#282420] dark:text-[#FDBA74]">
          <Upload className="h-5 w-5" strokeWidth={1.75} />
          <FolderArchive className="h-4 w-4 opacity-75" strokeWidth={1.75} />
        </div>

        <h2 className="mt-5 font-serif text-2xl font-medium tracking-tight text-[#1C1917] dark:text-[#F5F0E8]">
          {strings.dropzoneTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
          {strings.dropzoneSubtitlePrefix}
          <span className="font-medium text-[#1C1917] dark:text-[#F5F0E8]">
            .pdf
          </span>
          {strings.dropzoneSubtitleMiddle}
          <span className="font-medium text-[#1C1917] dark:text-[#F5F0E8]">
            .zip
          </span>
          {strings.dropzoneSubtitleSuffix}
        </p>

        <div className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] shadow-xs transition-colors group-hover:bg-[#9A3412] dark:bg-[#F5F0E8] dark:text-[#141210] dark:group-hover:bg-[#FDBA74]">
          {strings.chooseFilesButton}
        </div>

        <p className="mt-4 text-xs text-[#78716C] dark:text-[#8A8178]">
          {strings.dropzoneMeta}
        </p>
      </div>

      {warnings.length > 0 && (
        <div className="mt-4 space-y-3" role="alert">
          {warnings.map((warning) => (
            <div
              key={warning.id}
              className="rounded-2xl border border-amber-700/30 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-xs dark:border-amber-400/30 dark:bg-amber-950/35 dark:text-amber-100"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-amber-950 dark:text-amber-100">
                      {strings.warningHeading}
                    </p>
                    <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-100/90">
                      {warning.message}
                    </p>
                    <ul className="mt-2 space-y-1 border-t border-amber-700/15 pt-2 text-[11px] leading-relaxed text-amber-900/90 dark:border-amber-300/20 dark:text-amber-200/90">
                      <li>• {warning.pdfFormatNote}</li>
                      <li>• {warning.zipFormatNote}</li>
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissWarning(warning.id)}
                  aria-label={strings.dismissLabel}
                  className="shrink-0 cursor-pointer rounded-md p-1 text-amber-800/70 transition-colors hover:bg-amber-200/50 hover:text-amber-950 dark:text-amber-200/70 dark:hover:bg-amber-800/40 dark:hover:text-amber-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
