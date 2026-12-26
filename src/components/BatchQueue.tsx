"use client";

import { useRef } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { MAX_BATCH_PDFS } from "@/lib/config";
import {
  formatFileSize,
  type BookLayoutMode,
  type ExtractedPdfData,
  type ExtractionProgress,
  type FixedLayoutPage,
} from "@/lib/pdfToKindleEpub";
import type { UiStrings } from "@/lib/i18n";

export interface BookJob {
  id: string;
  file: File;
  sourceZip?: string;
  status: "queued" | "processing" | "ready" | "error";
  progress: ExtractionProgress | null;
  extractedData: ExtractedPdfData | null;
  title: string;
  author: string;
  language: string;
  error: string | null;
  usedOcr?: boolean;
  ocrNotice?: string | null;
  layoutMode?: BookLayoutMode;
  fixedPreviewPages?: FixedLayoutPage[];
}

interface BatchQueueProps {
  jobs: BookJob[];
  selectedJobId: string | null;
  onSelectJob: (id: string) => void;
  onDownloadJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onAddFiles: (files: File[]) => void;
  onClearAll: () => void;
  onCancelOcr?: () => void;
  strings: UiStrings;
}

export function BatchQueue({
  jobs,
  selectedJobId,
  onSelectJob,
  onDownloadJob,
  onRemoveJob,
  onAddFiles,
  onClearAll,
  onCancelOcr,
  strings,
}: BatchQueueProps) {
  const addInputRef = useRef<HTMLInputElement>(null);

  const handleAddChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onAddFiles(Array.from(event.target.files));
    }
    event.target.value = "";
  };

  const singleJob = jobs.length === 1 ? jobs[0] : null;
  const completedCount = jobs.filter(
    (j) => j.status === "ready" || j.status === "error"
  ).length;
  const anyProcessing = jobs.some(
    (j) => j.status === "queued" || j.status === "processing"
  );
  const isQueueFull = jobs.length >= MAX_BATCH_PDFS;
  const overallPercent =
    jobs.length > 0 ? Math.round((completedCount / jobs.length) * 100) : 0;

  return (
    <div className="rounded-2xl border border-[#E5DDD0] bg-white p-4 shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]">
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept=".pdf,.zip,application/pdf,application/zip,application/x-zip-compressed"
        onChange={handleAddChange}
        className="hidden"
        aria-label="Add more PDF or ZIP files"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {singleJob ? (
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9A3412]/10 text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74]">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                  {singleJob.file.name}
                </p>
                {singleJob.extractedData && (
                  <span className="inline-flex items-center rounded-full bg-[#F3EDE2] px-2 py-0.5 text-[10px] font-semibold text-[#57534E] uppercase dark:bg-[#282420] dark:text-[#D6CEC2]">
                    {singleJob.language === "ar"
                      ? "AR · RTL"
                      : singleJob.language.toUpperCase()}
                  </span>
                )}
                {singleJob.sourceZip && (
                  <span className="text-[11px] text-[#78716C] dark:text-[#8A8178]">
                    ({strings.fromZipLabel} {singleJob.sourceZip})
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
                <span>{formatFileSize(singleJob.file.size)}</span>
                {singleJob.extractedData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {singleJob.extractedData.pageCount}{" "}
                      {singleJob.extractedData.pageCount === 1
                        ? strings.pageLabel
                        : strings.pagesLabel}
                    </span>
                  </>
                )}
                {singleJob.status === "ready" &&
                  singleJob.layoutMode === "fixed" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {strings.pictureBookBadge}
                      </span>
                    </>
                  )}
                {singleJob.status === "ready" &&
                  singleJob.layoutMode !== "fixed" &&
                  singleJob.extractedData?.textQuality.status === "ok" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {singleJob.usedOcr
                          ? strings.ocrRecoveredBadge
                          : strings.readyLabel}
                      </span>
                    </>
                  )}
                {singleJob.status === "ready" &&
                  singleJob.layoutMode !== "fixed" &&
                  singleJob.extractedData?.textQuality.status !== "ok" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {strings.unreadableLabel}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#9A3412]/10 text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74]">
              <FileText className="h-4 w-4" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                {strings.queueTitle}{" "}
                <span className="font-normal text-[#78716C] tabular-nums dark:text-[#A8A29E]">
                  ({completedCount}/{jobs.length})
                </span>
              </h2>
              <span className="inline-flex items-center rounded-full bg-[#F3EDE2] px-2 py-0.5 text-[10px] font-medium text-[#57534E] tabular-nums dark:bg-[#282420] dark:text-[#A8A29E]">
                {isQueueFull
                  ? strings.queueFullBadge(jobs.length, MAX_BATCH_PDFS)
                  : strings.queueMaxLabel(MAX_BATCH_PDFS)}
              </span>
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            disabled={isQueueFull}
            title={
              isQueueFull
                ? strings.queueFullBadge(jobs.length, MAX_BATCH_PDFS)
                : strings.addMoreButton
            }
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#CFC3AF] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#332E29] dark:bg-[#282420] dark:text-[#F5F0E8] dark:hover:border-[#4A433B]"
          >
            <Plus className="h-3.5 w-3.5" />
            {strings.addMoreButton}
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={anyProcessing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5DDD0] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#332E29] dark:bg-[#1E1B18] dark:text-[#A8A29E] dark:hover:border-[#4A433B] dark:hover:text-[#F5F0E8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {strings.clearAllButton}
          </button>
        </div>
      </div>

      {/* Single-file progress bar */}
      {singleJob && singleJob.status === "processing" && (
        <div className="mt-4">
          {singleJob.ocrNotice && singleJob.progress?.phase === "ocr" && (
            <p className="mb-2 rounded-lg border border-amber-700/20 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-400/25 dark:bg-amber-950/35 dark:text-amber-100">
              {singleJob.ocrNotice}
            </p>
          )}
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-[#57534E] dark:text-[#A8A29E]">
            <span>
              {!singleJob.progress || singleJob.progress.phase === "loading"
                ? strings.statusLoading
                : singleJob.progress.phase === "cover"
                ? strings.statusCover
                : singleJob.progress.phase === "rendering"
                ? strings.statusRenderingPages(
                    singleJob.progress.currentPage,
                    singleJob.progress.totalPages
                  )
                : singleJob.progress.phase === "ocr"
                ? strings.statusOcrDetailed(
                    singleJob.progress.currentPage,
                    singleJob.progress.totalPages,
                    singleJob.progress.ocrWorkers,
                    singleJob.progress.etaSeconds
                  )
                : strings.statusExtracting(
                    singleJob.progress.currentPage,
                    singleJob.progress.totalPages
                  )}
            </span>
            <div className="flex items-center gap-2.5">
              {singleJob.progress?.phase === "ocr" && onCancelOcr && (
                <button
                  type="button"
                  onClick={onCancelOcr}
                  className="cursor-pointer rounded-md border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-medium text-[#57534E] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#3A332C] dark:bg-[#282420] dark:text-[#D6CEC2] dark:hover:border-[#4A433B] dark:hover:bg-[#332E29] dark:hover:text-[#F5F0E8]"
                >
                  {strings.cancelOcrButton}
                </button>
              )}
              <span className="font-medium tabular-nums text-[#1C1917] dark:text-[#F5F0E8]">
                {singleJob.progress?.percent ?? 4}%
              </span>
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DC] dark:bg-[#2E2924]">
            <div
              className="h-full rounded-full bg-[#9A3412] transition-all duration-200 ease-out dark:bg-[#EA580C]"
              style={{
                width: `${Math.max(4, singleJob.progress?.percent ?? 4)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Overall batch progress bar when converting multiple PDFs */}
      {jobs.length > 1 && anyProcessing && (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E]">
            <span>{strings.convertingBatchLabel(completedCount, jobs.length)}</span>
            <span className="font-medium tabular-nums text-[#1C1917] dark:text-[#F5F0E8]">
              {overallPercent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE8DC] dark:bg-[#2E2924]">
            <div
              className="h-full rounded-full bg-[#9A3412] transition-all duration-200 ease-out dark:bg-[#EA580C]"
              style={{ width: `${Math.max(5, overallPercent)}%` }}
            />
          </div>
        </div>
      )}

      {/* Multi-file selectable queue */}
      {jobs.length > 1 && (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => {
            const isSelected = job.id === selectedJobId;
            const isFixed = job.layoutMode === "fixed";
            const isUnreadable =
              job.status === "ready" &&
              !isFixed &&
              job.extractedData?.textQuality.status !== "ok";
            const canDownload =
              job.status === "ready" &&
              (isFixed || (job.extractedData?.textQuality.readableChars ?? 0) > 0);

            return (
              <li
                key={job.id}
                className={`group flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                  isSelected
                    ? "border-[#9A3412] bg-[#FBF1EA]/70 dark:border-[#EA580C] dark:bg-[#261B15]"
                    : "border-[#E5DDD0] bg-[#FAF7F2]/60 hover:border-[#CFC3AF] dark:border-[#332E29] dark:bg-[#181512] dark:hover:border-[#4A433B]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectJob(job.id)}
                  className="min-w-0 flex-1 cursor-pointer text-start"
                >
                  <div className="flex items-center gap-1.5">
                    {job.status === "processing" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#9A3412] dark:text-[#FDBA74]" />
                    ) : job.status === "ready" && !isUnreadable ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                    ) : job.status === "error" || isUnreadable ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#8A8178]" />
                    )}
                    <span className="truncate text-xs font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                      {job.file.name}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                    <span>{formatFileSize(job.file.size)}</span>
                    {job.extractedData && (
                      <>
                        <span>·</span>
                        <span>
                          {job.extractedData.pageCount}{" "}
                          {job.extractedData.pageCount === 1
                            ? strings.pageLabel
                            : strings.pagesLabel}
                        </span>
                        <span>·</span>
                        <span className="font-medium uppercase">
                          {job.language === "ar" ? "AR · RTL" : job.language}
                        </span>
                      </>
                    )}
                    {job.status === "queued" && (
                      <span>· {strings.waitingLabel}</span>
                    )}
                    {job.status === "error" && (
                      <span className="text-red-700 dark:text-red-300">
                        · {strings.errorLabel}
                      </span>
                    )}
                    {isUnreadable && (
                      <span className="text-amber-700 dark:text-amber-300">
                        · {strings.unreadableLabel}
                      </span>
                    )}
                  </div>

                  {job.status === "processing" && (
                    <div className="mt-1.5 space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5DDD0] dark:bg-[#2E2924]">
                        <div
                          className="h-full rounded-full bg-[#9A3412] transition-all duration-200 dark:bg-[#EA580C]"
                          style={{
                            width: `${Math.max(4, job.progress?.percent ?? 4)}%`,
                          }}
                        />
                      </div>
                      {job.progress?.phase === "ocr" && (
                        <p className="text-[10px] text-[#9A3412] dark:text-[#FDBA74]">
                          {strings.statusOcrDetailed(
                            job.progress.currentPage,
                            job.progress.totalPages,
                            job.progress.ocrWorkers,
                            job.progress.etaSeconds
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </button>

                <div className="flex shrink-0 items-center gap-0.5">
                  {canDownload && (
                    <button
                      type="button"
                      onClick={() => onDownloadJob(job.id)}
                      aria-label={strings.downloadThisEpub}
                      title={strings.downloadThisEpub}
                      className="cursor-pointer rounded-md p-1 text-[#9A3412] transition-colors hover:bg-[#9A3412]/10 dark:text-[#FDBA74] dark:hover:bg-[#EA580C]/20"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemoveJob(job.id)}
                    disabled={job.status === "processing"}
                    aria-label={strings.removeFileLabel}
                    className="cursor-pointer rounded-md p-1 text-[#8A8178] opacity-70 transition-colors hover:bg-[#EFE8DC] hover:text-[#1C1917] hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-[#2E2924] dark:hover:text-[#F5F0E8]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
