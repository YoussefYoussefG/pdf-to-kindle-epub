"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderArchive,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanText,
  X,
} from "lucide-react";
import {
  AUTO_OCR_MAX_PAGES,
  LANGUAGE_OPTIONS,
  MAX_BATCH_PDFS,
  SEND_TO_KINDLE_URL,
} from "@/lib/config";
import {
  createBatchLimitWarning,
  validateAndExpandInputs,
  type FileValidationWarning,
  type UiLocale,
} from "@/lib/fileValidation";
import { getUiStrings } from "@/lib/i18n";
import {
  buildBatchEpubsZip,
  buildKindleEpubBlob,
  extractPdfDocument,
  extractPdfWithOcr,
  processPdfToChapters,
  readCustomCoverImage,
  sanitizeDownloadFilename,
  type ConversionOptions,
  type CoverImage,
} from "@/lib/pdfToKindleEpub";
import { BatchQueue, type BookJob } from "./BatchQueue";
import { ChapterPreview } from "./ChapterPreview";
import { DonationCard } from "./DonationCard";
import { Header } from "./Header";
import { PdfDropzone } from "./PdfDropzone";
import { SupportNotice } from "./SupportNotice";
import { ToggleSwitch } from "./ToggleSwitch";

const DEFAULT_OPTIONS: ConversionOptions = {
  stripHeadersFooters: true,
  smartReflow: true,
  autoChapters: true,
  includeCover: true,
};

export type OcrLanguagePreset = "auto" | "ara" | "ara+eng" | "eng";

function resolveOcrLanguages(
  preset: OcrLanguagePreset,
  direction: "ltr" | "rtl",
  language: string
): string[] {
  if (preset === "ara") return ["ara"];
  if (preset === "ara+eng") return ["ara", "eng"];
  if (preset === "eng") return ["eng"];
  return direction === "rtl" || language.toLowerCase().startsWith("ar")
    ? ["ara"]
    : ["eng"];
}

export function PdfToEpubApp() {
  const coverInputRef = useRef<HTMLInputElement>(null);
  const processingRef = useRef(false);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const queueRef = useRef<BookJob[]>([]);
  const jobCountRef = useRef(0);

  const [locale, setLocale] = useState<UiLocale>("en");
  const [userPickedLocale, setUserPickedLocale] = useState(false);
  const strings = useMemo(() => getUiStrings(locale), [locale]);
  const stringsRef = useRef(strings);
  useEffect(() => {
    stringsRef.current = strings;
  }, [strings]);

  const [jobs, setJobs] = useState<BookJob[]>([]);

  useEffect(() => {
    jobCountRef.current = jobs.length;
  }, [jobs.length]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<FileValidationWarning[]>([]);
  const [isValidating, setIsValidating] = useState(false);

  const [options, setOptions] = useState<ConversionOptions>(DEFAULT_OPTIONS);
  const [autoOcr, setAutoOcr] = useState(true);
  const autoOcrRef = useRef(true);
  useEffect(() => {
    autoOcrRef.current = autoOcr;
  }, [autoOcr]);

  const [ocrLangPreset, setOcrLangPreset] = useState<OcrLanguagePreset>("auto");
  const ocrLangPresetRef = useRef<OcrLanguagePreset>("auto");
  useEffect(() => {
    ocrLangPresetRef.current = ocrLangPreset;
  }, [ocrLangPreset]);

  const [ocrRanges, setOcrRanges] = useState<
    Record<string, { start: number; end: number }>
  >({});

  const [customCovers, setCustomCovers] = useState<Record<string, CoverImage>>(
    {}
  );
  const [coverError, setCoverError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [isBuildingSingle, setIsBuildingSingle] = useState(false);
  const [ocrJobId, setOcrJobId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [conversionComplete, setConversionComplete] = useState(false);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  const toggleLocale = () => {
    const next: UiLocale = locale === "en" ? "ar" : "en";
    setLocale(next);
    setUserPickedLocale(true);
    try {
      localStorage.setItem("folio-locale", next);
    } catch {
      // ignore storage errors
    }
  };

  const drainQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    try {
      while (true) {
        const nextJob = queueRef.current.shift();
        if (!nextJob) break;
        const jobId = nextJob.id;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  status: "processing",
                  progress: {
                    phase: "loading",
                    currentPage: 0,
                    totalPages: 0,
                    percent: 4,
                  },
                }
              : j
          )
        );

        try {
          const data = await extractPdfDocument(nextJob.file, (progress) => {
            setJobs((prev) =>
              prev.map((j) => (j.id === jobId ? { ...j, progress } : j))
            );
          });

          if (
            autoOcrRef.current &&
            data.textQuality.status !== "ok" &&
            data.pageCount <= AUTO_OCR_MAX_PAGES
          ) {
            const langs = resolveOcrLanguages(
              ocrLangPresetRef.current,
              data.direction,
              data.suggestedLanguage
            );
            const controller = new AbortController();
            ocrAbortRef.current = controller;
            setOcrJobId(jobId);

            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: "processing",
                      extractedData: data,
                      title: data.suggestedTitle,
                      author: data.suggestedAuthor,
                      language: data.suggestedLanguage,
                      ocrNotice: stringsRef.current.autoOcrNotice,
                      progress: {
                        phase: "ocr",
                        currentPage: 1,
                        totalPages: data.pageCount,
                        percent: 4,
                      },
                    }
                  : j
              )
            );

            try {
              const ocrData = await extractPdfWithOcr(nextJob.file, {
                languages: langs,
                signal: controller.signal,
                onProgress: (progress) => {
                  setJobs((prev) =>
                    prev.map((j) => (j.id === jobId ? { ...j, progress } : j))
                  );
                },
              });

              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        status: "ready",
                        extractedData: {
                          ...ocrData,
                          extractedCover:
                            ocrData.extractedCover ?? data.extractedCover,
                        },
                        title: data.suggestedTitle || ocrData.suggestedTitle,
                        author: data.suggestedAuthor,
                        language: ocrData.suggestedLanguage,
                        usedOcr: ocrData.textQuality.status === "ok",
                        ocrNotice: null,
                        progress: {
                          phase: "done",
                          currentPage: ocrData.pageCount,
                          totalPages: ocrData.pageCount,
                          percent: 100,
                        },
                      }
                    : j
                )
              );
            } catch (ocrErr) {
              const isAbort =
                ocrErr instanceof Error && ocrErr.name === "AbortError";
              setExportError(
                isAbort
                  ? stringsRef.current.ocrCancelledNotice
                  : ocrErr instanceof Error
                  ? ocrErr.message
                  : "OCR processing failed."
              );
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        status: "ready",
                        extractedData: data,
                        ocrNotice: null,
                        progress: {
                          phase: "done",
                          currentPage: data.pageCount,
                          totalPages: data.pageCount,
                          percent: 100,
                        },
                      }
                    : j
                )
              );
            } finally {
              if (ocrAbortRef.current === controller) {
                ocrAbortRef.current = null;
              }
              setOcrJobId(null);
            }
          } else {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: "ready",
                      extractedData: data,
                      title: data.suggestedTitle,
                      author: data.suggestedAuthor,
                      language: data.suggestedLanguage,
                      usedOcr: false,
                      ocrNotice: null,
                      progress: {
                        phase: "done",
                        currentPage: data.pageCount,
                        totalPages: data.pageCount,
                        percent: 100,
                      },
                    }
                  : j
              )
            );
          }
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Could not parse this PDF file. Please verify it is not password-protected or corrupted.";
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? { ...j, status: "error", error: message, progress: null }
                : j
            )
          );
        }
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  const handleFilesSelect = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setExportError(null);
      setIsValidating(true);

      try {
        const { acceptedFiles, warnings: newWarnings } =
          await validateAndExpandInputs(files, locale);

        if (newWarnings.length > 0) {
          setWarnings((prev) => [...newWarnings, ...prev]);
        }

        if (acceptedFiles.length > 0) {
          const remainingSlots = Math.max(0, MAX_BATCH_PDFS - jobCountRef.current);
          const toAdd = acceptedFiles.slice(0, remainingSlots);
          const skipped = acceptedFiles.slice(remainingSlots);

          if (skipped.length > 0) {
            setWarnings((prev) => [
              createBatchLimitWarning(
                skipped.map((item) => item.file.name),
                MAX_BATCH_PDFS,
                locale
              ),
              ...prev,
            ]);
          }

          if (toAdd.length > 0) {
            const newJobs: BookJob[] = toAdd.map((item) => ({
              id: item.id,
              file: item.file,
              sourceZip: item.sourceZip,
              status: "queued",
              progress: null,
              extractedData: null,
              title: item.file.name.replace(/\.pdf$/i, ""),
              author: "",
              language: "en",
              error: null,
            }));

            jobCountRef.current += newJobs.length;
            setJobs((prev) => [...prev, ...newJobs]);
            queueRef.current.push(...newJobs);
            setSelectedJobId((prev) => prev ?? newJobs[0].id);
            setConversionComplete(false);
            void drainQueue();
          }
        }
      } finally {
        setIsValidating(false);
      }
    },
    [locale, drainQueue]
  );

  const selectedJob = useMemo(() => {
    if (jobs.length === 0) return null;
    return jobs.find((j) => j.id === selectedJobId) ?? jobs[0];
  }, [jobs, selectedJobId]);

  const processedSelectedBook = useMemo(() => {
    if (!selectedJob?.extractedData) return null;
    return processPdfToChapters(
      selectedJob.extractedData,
      options,
      selectedJob.title
    );
  }, [selectedJob, options]);

  const activeCover = selectedJob
    ? options.includeCover
      ? customCovers[selectedJob.id] ??
        selectedJob.extractedData?.extractedCover ??
        null
      : null
    : null;

  const readyValidJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.status === "ready" &&
          j.extractedData &&
          j.extractedData.textQuality.readableChars > 0
      ),
    [jobs]
  );

  const unreadableCount = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.status === "ready" &&
          j.extractedData &&
          j.extractedData.textQuality.readableChars === 0
      ).length,
    [jobs]
  );

  const handleUpdateJobField = (
    jobId: string,
    field: "title" | "author" | "language",
    value: string
  ) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, [field]: value } : j))
    );
  };

  const handleRemoveJob = (jobId: string) => {
    queueRef.current = queueRef.current.filter((j) => j.id !== jobId);
    setJobs((prev) => {
      const remaining = prev.filter((j) => j.id !== jobId);
      jobCountRef.current = remaining.length;
      if (selectedJobId === jobId) {
        setSelectedJobId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
    setCustomCovers((prev) => {
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  };

  const handleClearAll = () => {
    queueRef.current = [];
    jobCountRef.current = 0;
    setJobs([]);
    setSelectedJobId(null);
    setCustomCovers({});
    setWarnings([]);
    setCoverError(null);
    setExportError(null);
    setOptions(DEFAULT_OPTIONS);
    setConversionComplete(false);
    setBatchProgress(null);
  };

  const handleCustomCoverChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedJob) return;
    setCoverError(null);
    try {
      const cover = await readCustomCoverImage(file);
      setCustomCovers((prev) => ({ ...prev, [selectedJob.id]: cover }));
      setOptions((prev) => ({ ...prev, includeCover: true }));
    } catch (err) {
      setCoverError(
        err instanceof Error ? err.message : "Could not load cover image."
      );
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleCancelOcr = () => {
    ocrAbortRef.current?.abort();
  };

  const handleRunOcr = async (
    jobId: string,
    rangeOverride?: { startPage?: number; endPage?: number }
  ) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job || ocrJobId !== null) return;

    const totalPages = job.extractedData?.pageCount ?? 1;
    const savedRange = ocrRanges[jobId];
    const startPage = Math.max(
      1,
      Math.min(totalPages, rangeOverride?.startPage ?? savedRange?.start ?? 1)
    );
    const endPage = Math.max(
      startPage,
      Math.min(
        totalPages,
        rangeOverride?.endPage ?? savedRange?.end ?? totalPages
      )
    );
    const rangeCount = Math.max(1, endPage - startPage + 1);

    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setExportError(null);
    setOcrJobId(jobId);
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: "processing",
              ocrNotice: null,
              progress: {
                phase: "ocr",
                currentPage: 0,
                totalPages: rangeCount,
                percent: 4,
              },
            }
          : j
      )
    );

    try {
      const langs = resolveOcrLanguages(
        ocrLangPresetRef.current,
        job.extractedData?.direction ?? (job.language === "ar" ? "rtl" : "ltr"),
        job.language
      );
      const ocrData = await extractPdfWithOcr(job.file, {
        languages: langs,
        signal: controller.signal,
        startPage,
        endPage,
        onProgress: (progress) => {
          setJobs((prev) =>
            prev.map((j) => (j.id === jobId ? { ...j, progress } : j))
          );
        },
      });
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: "ready",
                extractedData: {
                  ...ocrData,
                  extractedCover:
                    ocrData.extractedCover ??
                    j.extractedData?.extractedCover ??
                    null,
                },
                title: j.title || ocrData.suggestedTitle,
                author: j.author || ocrData.suggestedAuthor,
                language: ocrData.suggestedLanguage,
                usedOcr: ocrData.textQuality.status === "ok",
                ocrNotice: null,
                progress: {
                  phase: "done",
                  currentPage: ocrData.pageCount,
                  totalPages: ocrData.pageCount,
                  percent: 100,
                },
              }
            : j
        )
      );
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      setExportError(
        isAbort
          ? stringsRef.current.ocrCancelledNotice
          : err instanceof Error
          ? err.message
          : "OCR processing failed."
      );
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId ? { ...j, status: "ready", ocrNotice: null } : j
        )
      );
    } finally {
      if (ocrAbortRef.current === controller) {
        ocrAbortRef.current = null;
      }
      setOcrJobId(null);
    }
  };

  const handleDownloadJob = async (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (
      !job ||
      job.status !== "ready" ||
      !job.extractedData ||
      job.extractedData.textQuality.readableChars === 0 ||
      isBuildingSingle
    ) {
      return;
    }

    setExportError(null);
    setIsBuildingSingle(true);
    try {
      const book = processPdfToChapters(job.extractedData, options, job.title);
      const cover = options.includeCover
        ? customCovers[job.id] ?? job.extractedData.extractedCover ?? null
        : null;
      const blob = await buildKindleEpubBlob(
        book,
        {
          title: job.title.trim() || "Untitled Book",
          author: job.author.trim() || "Unknown Author",
          language: job.language,
        },
        cover
      );
      triggerBlobDownload(blob, sanitizeDownloadFilename(job.title));
      setConversionComplete(true);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to generate EPUB file."
      );
    } finally {
      setIsBuildingSingle(false);
    }
  };

  const handleDownloadSingle = async () => {
    if (!selectedJob) return;
    await handleDownloadJob(selectedJob.id);
  };

  const handleDownloadAllZip = async () => {
    if (readyValidJobs.length === 0 || batchProgress !== null) return;
    setExportError(null);
    setBatchProgress({ current: 0, total: readyValidJobs.length });

    try {
      const builtItems: Array<{ fileName: string; epubBlob: Blob }> = [];
      for (let i = 0; i < readyValidJobs.length; i += 1) {
        const job = readyValidJobs[i];
        if (!job.extractedData) continue;
        setBatchProgress({ current: i + 1, total: readyValidJobs.length });
        const book = processPdfToChapters(job.extractedData, options, job.title);
        const cover = options.includeCover
          ? customCovers[job.id] ?? job.extractedData.extractedCover ?? null
          : null;
        const epubBlob = await buildKindleEpubBlob(
          book,
          {
            title: job.title.trim() || "Untitled Book",
            author: job.author.trim() || "Unknown Author",
            language: job.language,
          },
          cover
        );
        builtItems.push({
          fileName: sanitizeDownloadFilename(job.title),
          epubBlob,
        });
      }

      const batchZip = await buildBatchEpubsZip(builtItems);
      triggerBlobDownload(batchZip, "folio-kindle-epubs.zip");
      setConversionComplete(true);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to create batch ZIP file."
      );
    } finally {
      setBatchProgress(null);
    }
  };

  const updateOption = (key: keyof ConversionOptions, value: boolean) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const selectedIsProcessing =
    selectedJob?.status === "processing" || selectedJob?.status === "queued";
  const selectedHasQualityWarning = Boolean(
    selectedJob?.extractedData &&
      selectedJob.extractedData.textQuality.status !== "ok"
  );
  const selectedHasNoText = Boolean(
    selectedJob?.extractedData &&
      selectedJob.extractedData.textQuality.readableChars === 0 &&
      (processedSelectedBook?.stats.totalWords ?? 0) === 0
  );
  const disableSingleDownload =
    isBuildingSingle || selectedIsProcessing || selectedHasNoText;

  return (
    <div
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`flex min-h-screen flex-col ${locale === "ar" ? "locale-ar" : ""}`}
    >
      <Header
        locale={locale}
        onToggleLocale={toggleLocale}
        strings={strings}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center">
            <div className="mb-9 max-w-2xl text-center">
              <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#1C1917] sm:text-[2.75rem] sm:leading-[1.18] dark:text-[#F5F0E8]">
                {strings.heroTitle}
              </h1>
              <p className="mt-3.5 text-base leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                {strings.heroSubtitle}
              </p>
            </div>

            <PdfDropzone
              onFilesSelect={handleFilesSelect}
              isBusy={isValidating}
              warnings={warnings}
              onDismissWarning={(id) =>
                setWarnings((prev) => prev.filter((w) => w.id !== id))
              }
              strings={strings}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Warnings banner when additional files/ZIPs are rejected */}
            {warnings.length > 0 && (
              <div className="space-y-2.5" role="alert">
                {warnings.map((warning) => (
                  <div
                    key={warning.id}
                    className="rounded-2xl border border-amber-700/30 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-xs dark:border-amber-400/30 dark:bg-amber-950/35 dark:text-amber-100"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            {strings.warningHeading}
                          </p>
                          <p className="text-xs leading-relaxed">
                            {warning.message}
                          </p>
                          <ul className="mt-1.5 space-y-0.5 border-t border-amber-700/15 pt-1.5 text-[11px] opacity-90 dark:border-amber-300/20">
                            <li>• {warning.pdfFormatNote}</li>
                            <li>• {warning.zipFormatNote}</li>
                          </ul>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setWarnings((prev) =>
                            prev.filter((w) => w.id !== warning.id)
                          )
                        }
                        aria-label={strings.dismissLabel}
                        className="shrink-0 cursor-pointer rounded-md p-1 text-amber-800/70 hover:bg-amber-200/50 dark:text-amber-200/70 dark:hover:bg-amber-800/40"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <BatchQueue
              jobs={jobs}
              selectedJobId={selectedJob?.id ?? null}
              onSelectJob={setSelectedJobId}
              onDownloadJob={handleDownloadJob}
              onRemoveJob={handleRemoveJob}
              onAddFiles={handleFilesSelect}
              onClearAll={handleClearAll}
              onCancelOcr={handleCancelOcr}
              strings={strings}
            />

            {selectedJob && selectedJob.status === "error" && (
              <div
                role="alert"
                className="rounded-2xl border border-red-700/20 bg-red-50 p-4 text-sm text-red-900 dark:border-red-400/25 dark:bg-red-950/30 dark:text-red-200"
              >
                {selectedJob.error}
              </div>
            )}

            {selectedJob &&
              selectedJob.extractedData &&
              processedSelectedBook && (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  {/* Left column: Metadata, Cover, Cleanup Toggles, Download */}
                  <div className="space-y-5 lg:col-span-5">
                    <section className="rounded-2xl border border-[#E5DDD0] bg-white p-5 shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]">
                      <h2 className="text-xs font-semibold tracking-wide text-[#78716C] uppercase dark:text-[#8A8178]">
                        {strings.bookDetailsHeading}
                      </h2>

                      <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                        {/* Cover Thumbnail */}
                        <div className="flex shrink-0 flex-col items-center gap-2 sm:w-24">
                          <div className="flex h-36 w-24 items-center justify-center overflow-hidden rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] dark:border-[#332E29] dark:bg-[#141210]">
                            {activeCover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={activeCover.dataUrl}
                                alt="Kindle book cover preview"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="px-2 text-center text-[11px] text-[#8A8178]">
                                {strings.noCoverLabel}
                              </span>
                            )}
                          </div>

                          <input
                            ref={coverInputRef}
                            type="file"
                            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                            onChange={handleCustomCoverChange}
                            className="hidden"
                            aria-label="Upload custom cover image"
                          />

                          <button
                            type="button"
                            onClick={() => coverInputRef.current?.click()}
                            className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1 text-[11px] font-medium text-[#44403C] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#282420] dark:text-[#D6CEC2] dark:hover:border-[#4A433B]"
                          >
                            <ImagePlus className="h-3 w-3 shrink-0" />
                            <span>{strings.customCoverButton}</span>
                          </button>

                          {customCovers[selectedJob.id] &&
                            selectedJob.extractedData.extractedCover && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomCovers((prev) => {
                                    const next = { ...prev };
                                    delete next[selectedJob.id];
                                    return next;
                                  });
                                  setCoverError(null);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#78716C] underline-offset-2 hover:text-[#1C1917] hover:underline dark:text-[#A8A29E] dark:hover:text-[#F5F0E8]"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                {strings.usePageOneButton}
                              </button>
                            )}
                        </div>

                        {/* Inputs */}
                        <div className="min-w-0 flex-1 space-y-3">
                          <div>
                            <label
                              htmlFor="book-title"
                              className="mb-1 block text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                            >
                              {strings.titleLabel}
                            </label>
                            <input
                              id="book-title"
                              type="text"
                              dir={
                                selectedJob.language === "ar" ? "rtl" : "auto"
                              }
                              value={selectedJob.title}
                              onChange={(e) =>
                                handleUpdateJobField(
                                  selectedJob.id,
                                  "title",
                                  e.target.value
                                )
                              }
                              placeholder={strings.titlePlaceholder}
                              className="w-full rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917] transition-colors placeholder:text-[#A8A29E] focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="book-author"
                              className="mb-1 block text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                            >
                              {strings.authorLabel}
                            </label>
                            <input
                              id="book-author"
                              type="text"
                              dir="auto"
                              value={selectedJob.author}
                              onChange={(e) =>
                                handleUpdateJobField(
                                  selectedJob.id,
                                  "author",
                                  e.target.value
                                )
                              }
                              placeholder={strings.authorPlaceholder}
                              className="w-full rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917] transition-colors placeholder:text-[#A8A29E] focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="book-language"
                              className="mb-1 block text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                            >
                              {strings.languageLabel}
                            </label>
                            <select
                              id="book-language"
                              value={selectedJob.language}
                              onChange={(e) =>
                                handleUpdateJobField(
                                  selectedJob.id,
                                  "language",
                                  e.target.value
                                )
                              }
                              className="w-full rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917] transition-colors focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                            >
                              {LANGUAGE_OPTIONS.map((lang) => (
                                <option key={lang.code} value={lang.code}>
                                  {lang.label} ({lang.code})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {coverError && (
                        <p className="mt-3 text-xs text-red-700 dark:text-red-300">
                          {coverError}
                        </p>
                      )}
                    </section>

                    {/* Cleanup Toggles card */}
                    <section className="rounded-2xl border border-[#E5DDD0] bg-white p-5 shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]">
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-xs font-semibold tracking-wide text-[#78716C] uppercase dark:text-[#8A8178]">
                          {strings.cleanupHeading}
                        </h2>
                        <span className="text-[11px] text-[#8A8178]">
                          {strings.updatesLiveLabel}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <ToggleSwitch
                          id="toggle-headers"
                          label={strings.toggleHeadersTitle}
                          description={strings.toggleHeadersDesc}
                          checked={options.stripHeadersFooters}
                          onChange={(val) =>
                            updateOption("stripHeadersFooters", val)
                          }
                          badge={
                            options.stripHeadersFooters &&
                            processedSelectedBook.stats.strippedLinesCount > 0
                              ? strings.removedBadge(
                                  processedSelectedBook.stats.strippedLinesCount
                                )
                              : undefined
                          }
                        />

                        <ToggleSwitch
                          id="toggle-reflow"
                          label={strings.toggleReflowTitle}
                          description={strings.toggleReflowDesc}
                          checked={options.smartReflow}
                          onChange={(val) => updateOption("smartReflow", val)}
                          badge={
                            options.smartReflow
                              ? strings.paragraphsBadge(
                                  processedSelectedBook.stats.paragraphCount
                                )
                              : undefined
                          }
                        />

                        <ToggleSwitch
                          id="toggle-chapters"
                          label={strings.toggleChaptersTitle}
                          description={strings.toggleChaptersDesc}
                          checked={options.autoChapters}
                          onChange={(val) => updateOption("autoChapters", val)}
                          badge={
                            options.autoChapters
                              ? strings.chapterBadge(
                                  processedSelectedBook.stats.chapterCount
                                )
                              : undefined
                          }
                        />

                        <ToggleSwitch
                          id="toggle-cover"
                          label={strings.toggleCoverTitle}
                          description={strings.toggleCoverDesc}
                          checked={options.includeCover}
                          onChange={(val) => updateOption("includeCover", val)}
                        />

                        <ToggleSwitch
                          id="toggle-auto-ocr"
                          label={strings.autoOcrToggleTitle}
                          description={strings.autoOcrToggleDesc}
                          checked={autoOcr}
                          onChange={setAutoOcr}
                          badge={
                            selectedJob.usedOcr
                              ? strings.ocrRecoveredBadge
                              : undefined
                          }
                        />
                      </div>

                      {/* OCR language picker + manual re-run trigger */}
                      <div className="mt-3.5 space-y-2 border-t border-[#E5DDD0] pt-3.5 dark:border-[#332E29]">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="ocr-language-select"
                            className="text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                          >
                            {strings.ocrModeLabel}
                          </label>
                          <select
                            id="ocr-language-select"
                            value={ocrLangPreset}
                            onChange={(e) =>
                              setOcrLangPreset(
                                e.target.value as OcrLanguagePreset
                              )
                            }
                            className="rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-2.5 py-1 text-xs text-[#1C1917] transition-colors focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                          >
                            <option value="auto">{strings.ocrLangAuto}</option>
                            <option value="ara">{strings.ocrLangAra}</option>
                            <option value="ara+eng">
                              {strings.ocrLangAraEng}
                            </option>
                            <option value="eng">{strings.ocrLangEng}</option>
                          </select>
                        </div>

                        {selectedJob.extractedData.pageCount > 1 && (() => {
                          const total = selectedJob.extractedData.pageCount;
                          const range = ocrRanges[selectedJob.id] ?? {
                            start: 1,
                            end: total,
                          };
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[#44403C] dark:text-[#D6CEC2]">
                                {strings.ocrRangeLabel}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <label
                                  htmlFor="ocr-start-page"
                                  className="text-[11px] text-[#78716C] dark:text-[#A8A29E]"
                                >
                                  {strings.ocrFromLabel}
                                </label>
                                <input
                                  id="ocr-start-page"
                                  type="number"
                                  min={1}
                                  max={range.end}
                                  value={range.start}
                                  onChange={(e) => {
                                    const nextStart = Math.max(
                                      1,
                                      Math.min(
                                        range.end,
                                        Number(e.target.value) || 1
                                      )
                                    );
                                    setOcrRanges((prev) => ({
                                      ...prev,
                                      [selectedJob.id]: {
                                        start: nextStart,
                                        end: range.end,
                                      },
                                    }));
                                  }}
                                  className="w-16 rounded-md border border-[#DCD3C4] bg-[#FAF7F2] px-2 py-1 text-center text-xs tabular-nums text-[#1C1917] focus:border-[#9A3412] focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8]"
                                />
                                <label
                                  htmlFor="ocr-end-page"
                                  className="text-[11px] text-[#78716C] dark:text-[#A8A29E]"
                                >
                                  {strings.ocrToLabel}
                                </label>
                                <input
                                  id="ocr-end-page"
                                  type="number"
                                  min={range.start}
                                  max={total}
                                  value={range.end}
                                  onChange={(e) => {
                                    const nextEnd = Math.max(
                                      range.start,
                                      Math.min(
                                        total,
                                        Number(e.target.value) || total
                                      )
                                    );
                                    setOcrRanges((prev) => ({
                                      ...prev,
                                      [selectedJob.id]: {
                                        start: range.start,
                                        end: nextEnd,
                                      },
                                    }));
                                  }}
                                  className="w-16 rounded-md border border-[#DCD3C4] bg-[#FAF7F2] px-2 py-1 text-center text-xs tabular-nums text-[#1C1917] focus:border-[#9A3412] focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8]"
                                />
                              </div>
                            </div>
                          );
                        })()}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRunOcr(selectedJob.id)}
                            disabled={ocrJobId !== null}
                            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#44403C] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#332E29] dark:bg-[#282420] dark:text-[#D6CEC2] dark:hover:border-[#4A433B]"
                          >
                            {ocrJobId === selectedJob.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                {strings.runningOcrButton}
                              </>
                            ) : (
                              <>
                                <ScanText className="h-3.5 w-3.5" />
                                {(() => {
                                  const total =
                                    selectedJob.extractedData.pageCount;
                                  const r = ocrRanges[selectedJob.id];
                                  if (r && (r.start > 1 || r.end < total)) {
                                    return strings.runOcrRangeButton(
                                      r.start,
                                      r.end
                                    );
                                  }
                                  return strings.reRunOcrButton;
                                })()}
                              </>
                            )}
                          </button>

                          {ocrJobId === selectedJob.id && (
                            <button
                              type="button"
                              onClick={handleCancelOcr}
                              className="cursor-pointer rounded-lg border border-[#E5DDD0] bg-white px-3 py-2 text-xs font-medium text-[#57534E] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#1E1B18] dark:text-[#A8A29E]"
                            >
                              {strings.cancelOcrButton}
                            </button>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* Download actions + Send to Kindle handoff */}
                    <div className="space-y-3">
                      {jobs.length > 1 ? (
                        <>
                          <button
                            type="button"
                            onClick={handleDownloadAllZip}
                            disabled={
                              batchProgress !== null ||
                              jobs.some(
                                (j) =>
                                  j.status === "queued" ||
                                  j.status === "processing"
                              ) ||
                              readyValidJobs.length === 0
                            }
                            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A3412] px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#7C2D12] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412]/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[#C2410C] dark:hover:bg-[#9A3412]"
                          >
                            {batchProgress ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {strings.packagingAllZip(
                                  batchProgress.current,
                                  batchProgress.total
                                )}
                              </>
                            ) : jobs.some(
                                (j) =>
                                  j.status === "queued" ||
                                  j.status === "processing"
                              ) ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {strings.waitingForBatchZip(
                                  jobs.filter(
                                    (j) =>
                                      j.status === "ready" ||
                                      j.status === "error"
                                  ).length,
                                  jobs.length
                                )}
                              </>
                            ) : (
                              <>
                                <FolderArchive className="h-4 w-4" />
                                {strings.downloadAllZip(readyValidJobs.length)}
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={handleDownloadSingle}
                            disabled={disableSingleDownload}
                            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#9A3412]/30 bg-white px-5 py-3 text-sm font-semibold text-[#9A3412] shadow-xs transition-colors hover:bg-[#FBF1EA] disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#EA580C]/40 dark:bg-[#1E1B18] dark:text-[#FDBA74] dark:hover:bg-[#261B15]"
                          >
                            {isBuildingSingle ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {strings.packagingSingle}
                              </>
                            ) : (
                              <>
                                <Download className="h-4 w-4" />
                                {selectedHasQualityWarning && !selectedHasNoText
                                  ? strings.downloadAnywaySelected
                                  : strings.downloadSelected}
                              </>
                            )}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handleDownloadSingle}
                          disabled={disableSingleDownload}
                          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A3412] px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#7C2D12] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412]/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[#C2410C] dark:hover:bg-[#9A3412]"
                        >
                          {isBuildingSingle ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              {strings.packagingSingle}
                            </>
                          ) : conversionComplete && !selectedHasQualityWarning ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              {strings.downloadSingle}
                            </>
                          ) : (
                            <>
                              <Download className="h-4 w-4" />
                              {selectedHasQualityWarning && !selectedHasNoText
                                ? strings.downloadAnywaySingle
                                : strings.downloadSingle}
                            </>
                          )}
                        </button>
                      )}

                      {selectedHasNoText ? (
                        <p className="text-center text-xs text-amber-800 dark:text-amber-300">
                          {strings.downloadEmptyScanHint}
                        </p>
                      ) : selectedHasQualityWarning ? (
                        <p className="text-center text-xs text-amber-800 dark:text-amber-300">
                          {strings.downloadWarningHint}
                        </p>
                      ) : null}

                      {jobs.length > 1 && unreadableCount > 0 && (
                        <p className="text-center text-[11px] text-amber-800 dark:text-amber-300">
                          {strings.skippedUnreadableNote(unreadableCount)}
                        </p>
                      )}

                      {exportError && (
                        <p className="text-center text-xs text-red-700 dark:text-red-300">
                          {exportError}
                        </p>
                      )}

                      <p className="text-center text-xs text-[#57534E] dark:text-[#A8A29E]">
                        {strings.nextStepPrefix}
                        <a
                          href={SEND_TO_KINDLE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[#9A3412] underline decoration-[#9A3412]/40 underline-offset-2 hover:decoration-[#9A3412] dark:text-[#FDBA74] dark:decoration-[#FDBA74]/40"
                        >
                          amazon.com/sendtokindle
                        </a>
                        {strings.nextStepSuffix}
                      </p>

                      {conversionComplete && <DonationCard strings={strings} />}
                    </div>
                  </div>

                  {/* Right column: Sticky First-Chapter Preview */}
                  <div className="lg:sticky lg:top-20 lg:col-span-7">
                    <ChapterPreview
                      book={processedSelectedBook}
                      bookTitle={selectedJob.title}
                      bookLanguage={selectedJob.language}
                      textQuality={selectedJob.extractedData.textQuality}
                      pageCount={selectedJob.extractedData.pageCount}
                      strings={strings}
                      onRunOcr={(range) =>
                        void handleRunOcr(selectedJob.id, range)
                      }
                      onCancelOcr={handleCancelOcr}
                      isOcrRunning={ocrJobId === selectedJob.id}
                      usedOcr={Boolean(selectedJob.usedOcr)}
                      ocrNotice={selectedJob.ocrNotice ?? null}
                    />
                  </div>
                </div>
              )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#E5DDD0]/80 py-5 text-center text-xs text-[#8A8178] dark:border-[#2E2924] dark:text-[#78716C]">
        {strings.footerText}
      </footer>

      <SupportNotice uiLocale={locale} userPickedLocale={userPickedLocale} />
    </div>
  );
}
