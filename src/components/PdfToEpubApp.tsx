"use client";

import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { LANGUAGE_OPTIONS, SEND_TO_KINDLE_URL } from "@/lib/config";
import {
  buildKindleEpubBlob,
  extractPdfDocument,
  processPdfToChapters,
  readCustomCoverImage,
  sanitizeDownloadFilename,
  type ConversionOptions,
  type CoverImage,
  type ExtractedPdfData,
  type ExtractionProgress,
} from "@/lib/pdfToKindleEpub";
import { ChapterPreview } from "./ChapterPreview";
import { DonationCard } from "./DonationCard";
import { Header } from "./Header";
import { PdfDropzone } from "./PdfDropzone";
import { ToggleSwitch } from "./ToggleSwitch";

const DEFAULT_OPTIONS: ConversionOptions = {
  stripHeadersFooters: true,
  smartReflow: true,
  autoChapters: true,
  includeCover: true,
};

export function PdfToEpubApp() {
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [activeFile, setActiveFile] = useState<{
    name: string;
    size: number;
    pageCount?: number;
  } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const [extractedData, setExtractedData] = useState<ExtractedPdfData | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [language, setLanguage] = useState("en");
  const [options, setOptions] = useState<ConversionOptions>(DEFAULT_OPTIONS);
  const [customCover, setCustomCover] = useState<CoverImage | null>(null);

  const [isBuilding, setIsBuilding] = useState(false);
  const [conversionComplete, setConversionComplete] = useState(false);

  const processedBook = useMemo(() => {
    if (!extractedData) return null;
    return processPdfToChapters(extractedData, options, title);
  }, [extractedData, options, title]);

  const activeCover = options.includeCover
    ? customCover ?? extractedData?.extractedCover ?? null
    : null;

  const handleFileSelect = async (file: File) => {
    setError(null);
    setCoverError(null);
    setConversionComplete(false);
    setExtractedData(null);
    setCustomCover(null);
    setOptions(DEFAULT_OPTIONS);
    setActiveFile({ name: file.name, size: file.size });
    setIsProcessing(true);
    setProgress({
      phase: "loading",
      currentPage: 0,
      totalPages: 0,
      percent: 4,
    });

    try {
      const data = await extractPdfDocument(file, (nextProgress) => {
        setProgress(nextProgress);
        if (nextProgress.totalPages > 0) {
          setActiveFile({
            name: file.name,
            size: file.size,
            pageCount: nextProgress.totalPages,
          });
        }
      });

      setExtractedData(data);
      setActiveFile({
        name: data.fileName,
        size: data.fileSize,
        pageCount: data.pageCount,
      });
      setTitle(data.suggestedTitle);
      setAuthor(data.suggestedAuthor);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not parse this PDF file. Please verify it is not password-protected or corrupted.";
      setError(message);
      setActiveFile(null);
      setProgress(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setActiveFile(null);
    setExtractedData(null);
    setCustomCover(null);
    setProgress(null);
    setError(null);
    setCoverError(null);
    setTitle("");
    setAuthor("");
    setLanguage("en");
    setOptions(DEFAULT_OPTIONS);
    setConversionComplete(false);
  };

  const handleCustomCoverChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setCoverError(null);
    try {
      const cover = await readCustomCoverImage(file);
      setCustomCover(cover);
      setOptions((prev) => ({ ...prev, includeCover: true }));
    } catch (err) {
      setCoverError(
        err instanceof Error ? err.message : "Could not load cover image."
      );
    }
  };

  const handleDownload = async () => {
    if (!processedBook || isBuilding) return;
    setError(null);
    setIsBuilding(true);
    try {
      const blob = await buildKindleEpubBlob(
        processedBook,
        {
          title: title.trim() || "Untitled Book",
          author: author.trim() || "Unknown Author",
          language,
        },
        activeCover
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = sanitizeDownloadFilename(title);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setConversionComplete(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate EPUB file."
      );
    } finally {
      setIsBuilding(false);
    }
  };

  const updateOption = (key: keyof ConversionOptions, value: boolean) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        {!extractedData ? (
          <div className="flex flex-col items-center">
            <div className="mb-9 max-w-xl text-center">
              <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#1C1917] sm:text-[2.75rem] sm:leading-[1.12] dark:text-[#F5F0E8]">
                Turn any PDF into a clean Kindle book.
              </h1>
              <p className="mt-3.5 text-base leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                Smart paragraph reflow, automatic chapters, and strict EPUB 3
                packaging built for Amazon Send to Kindle and KDP — with zero
                server uploads.
              </p>
            </div>

            <PdfDropzone
              onFileSelect={handleFileSelect}
              isProcessing={isProcessing}
              progress={progress}
              activeFile={activeFile}
              error={error}
              onReset={handleReset}
            />
          </div>
        ) : (
          <div className="space-y-6">
            <PdfDropzone
              onFileSelect={handleFileSelect}
              isProcessing={isProcessing}
              progress={progress}
              activeFile={activeFile}
              error={error}
              onReset={handleReset}
            />

            {processedBook && (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                {/* Left column: Metadata, Cover, Cleanup Toggles, Download */}
                <div className="space-y-5 lg:col-span-5">
                  {/* Metadata + Cover card */}
                  <section className="rounded-2xl border border-[#E5DDD0] bg-white p-5 shadow-xs transition-colors dark:border-[#332E29] dark:bg-[#1E1B18]">
                    <h2 className="text-xs font-semibold tracking-wide text-[#78716C] uppercase dark:text-[#8A8178]">
                      Book Details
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
                              No cover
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
                          className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1 text-[11px] font-medium text-[#44403C] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#282420] dark:text-[#D6CEC2] dark:hover:border-[#4A433B]"
                        >
                          <ImagePlus className="h-3 w-3 shrink-0" />
                          <span>Custom</span>
                        </button>

                        {customCover && extractedData.extractedCover && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomCover(null);
                              setCoverError(null);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-[#78716C] underline-offset-2 hover:text-[#1C1917] hover:underline dark:text-[#A8A29E] dark:hover:text-[#F5F0E8]"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Use Page 1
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
                            Book Title
                          </label>
                          <input
                            id="book-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Untitled Book"
                            className="w-full rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917] transition-colors placeholder:text-[#A8A29E] focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="book-author"
                            className="mb-1 block text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                          >
                            Author
                          </label>
                          <input
                            id="book-author"
                            type="text"
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                            placeholder="Unknown Author"
                            className="w-full rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917] transition-colors placeholder:text-[#A8A29E] focus:border-[#9A3412] focus:bg-white focus:outline-none dark:border-[#3A332C] dark:bg-[#141210] dark:text-[#F5F0E8] dark:focus:border-[#EA580C]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="book-language"
                            className="mb-1 block text-xs font-medium text-[#44403C] dark:text-[#D6CEC2]"
                          >
                            Language
                          </label>
                          <select
                            id="book-language"
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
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
                        Kindle Cleanup Options
                      </h2>
                      <span className="text-[11px] text-[#8A8178]">
                        Updates preview live
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <ToggleSwitch
                        id="toggle-headers"
                        label="Strip headers, footers & page numbers"
                        description="Ignore top/bottom 8% margins, repeated running lines, and standalone page numbers."
                        checked={options.stripHeadersFooters}
                        onChange={(val) => updateOption("stripHeadersFooters", val)}
                        badge={
                          options.stripHeadersFooters &&
                          processedBook.stats.strippedLinesCount > 0
                            ? `${processedBook.stats.strippedLinesCount} removed`
                            : undefined
                        }
                      />

                      <ToggleSwitch
                        id="toggle-reflow"
                        label="Smart paragraph reflow"
                        description="Merge mid-sentence line wraps and de-hyphenate split words while keeping paragraph breaks."
                        checked={options.smartReflow}
                        onChange={(val) => updateOption("smartReflow", val)}
                        badge={
                          options.smartReflow
                            ? `${processedBook.stats.paragraphCount} paragraphs`
                            : undefined
                        }
                      />

                      <ToggleSwitch
                        id="toggle-chapters"
                        label="Auto chapters & TOC"
                        description="Detect headings larger than body text as H1/H2 and generate EPUB 3 + NCX tables of contents."
                        checked={options.autoChapters}
                        onChange={(val) => updateOption("autoChapters", val)}
                        badge={
                          options.autoChapters
                            ? `${processedBook.stats.chapterCount} ${
                                processedBook.stats.chapterCount === 1
                                  ? "chapter"
                                  : "chapters"
                              }`
                            : undefined
                        }
                      />

                      <ToggleSwitch
                        id="toggle-cover"
                        label="Extract Page 1 as Kindle Cover"
                        description="Embed Page 1 (or your custom image) using both EPUB 3 and EPUB 2 cover declarations."
                        checked={options.includeCover}
                        onChange={(val) => updateOption("includeCover", val)}
                      />
                    </div>
                  </section>

                  {/* Download + Send to Kindle handoff */}
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={isBuilding}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A3412] px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#7C2D12] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412]/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#C2410C] dark:hover:bg-[#9A3412]"
                    >
                      {isBuilding ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Packaging Kindle EPUB 3…
                        </>
                      ) : conversionComplete ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          Download Kindle EPUB
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          Download Kindle EPUB
                        </>
                      )}
                    </button>

                    <p className="text-center text-xs text-[#57534E] dark:text-[#A8A29E]">
                      Next step: Drag this file into{" "}
                      <a
                        href={SEND_TO_KINDLE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#9A3412] underline decoration-[#9A3412]/40 underline-offset-2 hover:decoration-[#9A3412] dark:text-[#FDBA74] dark:decoration-[#FDBA74]/40"
                      >
                        amazon.com/sendtokindle
                      </a>{" "}
                      to send it to your Kindle.
                    </p>

                    {conversionComplete && <DonationCard />}
                  </div>
                </div>

                {/* Right column: Sticky First-Chapter Preview */}
                <div className="lg:sticky lg:top-20 lg:col-span-7">
                  <ChapterPreview book={processedBook} bookTitle={title} />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#E5DDD0]/80 py-5 text-center text-xs text-[#8A8178] dark:border-[#2E2924] dark:text-[#78716C]">
        Built strictly for .pdf to .epub 3 conversion · Processed locally with PDF.js &amp; JSZip
      </footer>
    </div>
  );
}
