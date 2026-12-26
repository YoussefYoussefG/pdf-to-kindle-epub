import type { UiLocale } from "./fileValidation";

export interface UiStrings {
  brand: string;
  privacyBadge: string;
  toggleDark: string;
  switchLocaleLabel: string;
  heroTitle: string;
  heroSubtitle: string;
  dropzoneTitle: string;
  dropzoneSubtitlePrefix: string;
  dropzoneSubtitleMiddle: string;
  dropzoneSubtitleSuffix: string;
  chooseFilesButton: string;
  dropzoneMeta: string;
  warningHeading: string;
  dismissLabel: string;
  queueTitle: string;
  queueMaxLabel: (max: number) => string;
  queueFullBadge: (count: number, max: number) => string;
  addMoreButton: string;
  clearAllButton: string;
  convertingBatchLabel: (completed: number, total: number) => string;
  downloadThisEpub: string;
  fromZipLabel: string;
  pageLabel: string;
  pagesLabel: string;
  readyLabel: string;
  waitingLabel: string;
  errorLabel: string;
  unreadableLabel: string;
  removeFileLabel: string;
  statusLoading: string;
  statusCover: string;
  statusExtracting: (current: number, total: number) => string;
  statusOcr: (current: number, total: number) => string;
  statusOcrDetailed: (
    current: number,
    total: number,
    workers?: number,
    etaSeconds?: number
  ) => string;
  statusReady: string;
  bookDetailsHeading: string;
  noCoverLabel: string;
  customCoverButton: string;
  usePageOneButton: string;
  titleLabel: string;
  titlePlaceholder: string;
  authorLabel: string;
  authorPlaceholder: string;
  languageLabel: string;
  cleanupHeading: string;
  updatesLiveLabel: string;
  toggleHeadersTitle: string;
  toggleHeadersDesc: string;
  removedBadge: (n: number) => string;
  toggleReflowTitle: string;
  toggleReflowDesc: string;
  paragraphsBadge: (n: number) => string;
  toggleChaptersTitle: string;
  toggleChaptersDesc: string;
  chapterBadge: (n: number) => string;
  toggleCoverTitle: string;
  toggleCoverDesc: string;
  toggleImagesTitle: string;
  toggleImagesDesc: string;
  imagesBadge: (n: number) => string;
  downloadSingle: string;
  downloadAnywaySingle: string;
  downloadSelected: string;
  downloadAnywaySelected: string;
  packagingSingle: string;
  downloadAllZip: (n: number) => string;
  waitingForBatchZip: (completed: number, total: number) => string;
  packagingAllZip: (current: number, total: number) => string;
  downloadBlockedHint: string;
  downloadWarningHint: string;
  downloadEmptyScanHint: string;
  skippedUnreadableNote: (n: number) => string;
  nextStepPrefix: string;
  nextStepSuffix: string;
  donationMessage: string;
  donationButton: string;
  previewHeading: string;
  wordsLabel: (n: number) => string;
  chaptersLabel: (n: number) => string;
  tocHeading: string;
  previewFooterTag: string;
  moreBlocksNote: (shown: number, total: number) => string;
  noReadableText: string;
  unreadableBannerTitle: string;
  scannedReason: string;
  corruptedReason: string;
  arabicLigatureReason: string;
  autoOcrNotice: string;
  autoOcrToggleTitle: string;
  autoOcrToggleDesc: string;
  ocrModeLabel: string;
  ocrLangAuto: string;
  ocrLangAra: string;
  ocrLangAraEng: string;
  ocrLangEng: string;
  reRunOcrButton: string;
  cancelOcrButton: string;
  ocrRecoveredBadge: string;
  ocrCancelledNotice: string;
  largeScannedNote: (pages: number) => string;
  ocrRangeLabel: string;
  ocrFromLabel: string;
  ocrToLabel: string;
  runOcrQuickTestButton: (n: number) => string;
  runOcrAllPagesButton: (n: number) => string;
  runOcrRangeButton: (from: number, to: number) => string;
  antiHallucinationNote: string;
  runOcrButton: string;
  runningOcrButton: string;
  layoutModeLabel: string;
  layoutReflowableTitle: string;
  layoutReflowableDesc: string;
  layoutFixedTitle: string;
  layoutFixedDesc: string;
  layoutAutoDetectedBadge: string;
  fixedLayoutInfoNote: string;
  fixedPreviewHeading: string;
  fixedPreviewFooterTag: string;
  fixedPreviewMoreNote: (shown: number, total: number) => string;
  statusRenderingPages: (current: number, total: number) => string;
  pictureBookBadge: string;
  footerText: string;
}

const EN_STRINGS: UiStrings = {
  brand: "Folio",
  privacyBadge: "100% Private — Converted locally in your browser.",
  toggleDark: "Toggle dark mode",
  switchLocaleLabel: "العربية",
  heroTitle: "Turn any PDF into a clean Kindle book.",
  heroSubtitle:
    "Full Arabic (RTL) & English support, smart paragraph reflow, batch & ZIP folder conversion, and strict EPUB 3 packaging built for Amazon Send to Kindle and KDP — zero server uploads.",
  dropzoneTitle: "Drop up to 5 PDFs or a .zip folder here",
  dropzoneSubtitlePrefix: "Choose up to 5 ",
  dropzoneSubtitleMiddle: " files at once, or a ",
  dropzoneSubtitleSuffix:
    " archive containing only valid PDFs. Everything is converted locally in this tab.",
  chooseFilesButton: "Choose PDF or ZIP files",
  dropzoneMeta:
    "Input: up to 5 .pdf files or PDF-only .zip · Output: Kindle-ready .epub 3",
  warningHeading: "File refused — format requirements",
  dismissLabel: "Dismiss",
  queueTitle: "Conversion Queue",
  queueMaxLabel: (max) => `max ${max}`,
  queueFullBadge: (count, max) => `${count}/${max} max`,
  addMoreButton: "Add PDFs / ZIP",
  clearAllButton: "Clear all",
  convertingBatchLabel: (completed, total) =>
    `Converting PDFs (${completed}/${total})…`,
  downloadThisEpub: "Download this EPUB",
  fromZipLabel: "from",
  pageLabel: "page",
  pagesLabel: "pages",
  readyLabel: "Ready",
  waitingLabel: "Queued",
  errorLabel: "Failed",
  unreadableLabel: "Unreadable text",
  removeFileLabel: "Remove file",
  statusLoading: "Opening PDF in local worker…",
  statusCover: "Rendering Page 1 as Kindle cover…",
  statusExtracting: (c, t) => `Extracting page ${c} of ${t}`,
  statusOcr: (c, t) => `Running High-DPI OCR on page ${c} of ${t}…`,
  statusOcrDetailed: (c, t, workers, etaSeconds) => {
    const workerTag =
      workers && workers > 1 ? ` (${workers} parallel workers)` : "";
    let etaTag = "";
    if (typeof etaSeconds === "number" && etaSeconds > 0) {
      if (etaSeconds >= 60) {
        const mins = Math.floor(etaSeconds / 60);
        const secs = etaSeconds % 60;
        etaTag = ` · ~${mins}m ${secs}s left`;
      } else {
        etaTag = ` · ~${etaSeconds}s left`;
      }
    }
    return c <= 0
      ? `Starting fast parallel OCR${workerTag}…`
      : `High-DPI OCR: ${c}/${t} pages${workerTag}${etaTag}`;
  },
  statusReady: "Ready for Kindle export",
  bookDetailsHeading: "Book Details",
  noCoverLabel: "No cover",
  customCoverButton: "Custom",
  usePageOneButton: "Use Page 1",
  titleLabel: "Book Title",
  titlePlaceholder: "Untitled Book",
  authorLabel: "Author",
  authorPlaceholder: "Unknown Author",
  languageLabel: "Language",
  cleanupHeading: "Kindle Cleanup Options",
  updatesLiveLabel: "Updates preview live",
  toggleHeadersTitle: "Strip headers, footers & page numbers",
  toggleHeadersDesc:
    "Detect running lines repeating at the same vertical position across 3+ pages and standalone top/bottom page numbers (including ١٢ / صفحة).",
  removedBadge: (n) => `${n} removed`,
  toggleReflowTitle: "Smart paragraph reflow",
  toggleReflowDesc:
    "Merge mid-sentence line wraps and de-hyphenate split Latin words while preserving RTL/LTR paragraph breaks.",
  paragraphsBadge: (n) => `${n} paragraphs`,
  toggleChaptersTitle: "Auto chapters & TOC",
  toggleChaptersDesc:
    "Detect headings (including Arabic الفصل / الباب) as H1/H2 and generate EPUB 3 + NCX tables of contents.",
  chapterBadge: (n) => (n === 1 ? "1 chapter" : `${n} chapters`),
  toggleCoverTitle: "Extract Page 1 as Kindle Cover",
  toggleCoverDesc:
    "Embed Page 1 (or your custom image) using both EPUB 3 and EPUB 2 cover declarations.",
  toggleImagesTitle: "Preserve in-book images",
  toggleImagesDesc:
    "Keep interior illustrations & diagrams in place with captions while skipping repeating header logos.",
  imagesBadge: (n) => (n === 1 ? "1 image" : `${n} images`),
  downloadSingle: "Download Kindle EPUB",
  downloadAnywaySingle: "Download Kindle EPUB Anyway",
  downloadSelected: "Download Selected EPUB",
  downloadAnywaySelected: "Download Selected EPUB Anyway",
  packagingSingle: "Packaging Kindle EPUB 3…",
  downloadAllZip: (n) => `Download All Kindle EPUBs (${n}) as .zip`,
  waitingForBatchZip: (completed, total) =>
    `Extracting PDFs (${completed}/${total})…`,
  packagingAllZip: (c, t) => `Packaging EPUB ${c} of ${t}…`,
  downloadBlockedHint:
    "Quality warning detected — you can still download and send to Kindle, or run High-DPI OCR above for cleaner text.",
  downloadWarningHint:
    "Quality warning detected — you can still download and send to Kindle, or run High-DPI OCR above for cleaner text.",
  downloadEmptyScanHint:
    "No text layer found yet — run High-DPI OCR above to extract text before downloading.",
  skippedUnreadableNote: (n) =>
    `${n} empty scanned PDF(s) with no extracted text will be skipped from the ZIP.`,
  nextStepPrefix: "Next step: Drag this file into ",
  nextStepSuffix: " to send it to your Kindle.",
  donationMessage:
    "Converted 100% privately on your device with zero ads. If this saved you time, consider buying me a coffee.",
  donationButton: "Buy me a coffee",
  previewHeading: "First-Chapter Preview",
  wordsLabel: (n) => `${n.toLocaleString()} words`,
  chaptersLabel: (n) => (n === 1 ? "1 chapter" : `${n} chapters`),
  tocHeading: "Detected Table of Contents",
  previewFooterTag: "Reflowable EPUB 3 preview",
  moreBlocksNote: (shown, total) =>
    `Showing first ${shown} of ${total} blocks in Chapter 1 — full book is included in the EPUB download.`,
  noReadableText: "No readable text found in this chapter.",
  unreadableBannerTitle: "Text quality warning — High-DPI OCR recommended",
  scannedReason:
    "This PDF appears to be scanned images without an embedded Unicode text layer. Folio never guesses or invents text — please run OCR first.",
  corruptedReason:
    "This PDF uses non-Unicode or corrupted font encoding (missing ToUnicode CMap). Converting it directly would produce garbled symbols instead of real words.",
  arabicLigatureReason:
    "This PDF has broken Arabic font encoding (Arabic ligatures mapped to random ASCII letters and numbers like 'ت58', 'CA', 'وأخSقيات'). Folio recommends High-DPI local OCR for clean readable Arabic — or you can still download the EPUB as-is.",
  autoOcrNotice:
    "Broken font encoding or scanned pages detected — automatically recovering clean text with High-DPI local OCR (2.5×)…",
  autoOcrToggleTitle: "Auto-recover broken/scanned PDFs with OCR",
  autoOcrToggleDesc:
    "Automatically run High-DPI local OCR (2.5×) when a PDF is scanned or has broken Arabic/Unicode font encoding.",
  ocrModeLabel: "OCR language",
  ocrLangAuto: "Auto (recommended)",
  ocrLangAra: "Arabic only — cleanest for Arabic books",
  ocrLangAraEng: "Arabic + English (bilingual)",
  ocrLangEng: "English only",
  reRunOcrButton: "Re-run with High-DPI OCR (2.5×)",
  cancelOcrButton: "Cancel OCR",
  ocrRecoveredBadge: "Recovered via 2.5× OCR",
  ocrCancelledNotice: "OCR was cancelled before completing.",
  largeScannedNote: (pages) =>
    `This scanned PDF has ${pages} pages, so Auto-OCR paused to keep your tab responsive. You can run fast parallel OCR on all pages or quick-test the first 20 pages first.`,
  ocrRangeLabel: "OCR page range",
  ocrFromLabel: "From",
  ocrToLabel: "To",
  runOcrQuickTestButton: (n) => `Quick test: First ${n} pages`,
  runOcrAllPagesButton: (n) => `Run Fast Parallel OCR (All ${n} pages)`,
  runOcrRangeButton: (from, to) => `Run Fast Parallel OCR (Pages ${from}–${to})`,
  antiHallucinationNote:
    "Tip: Re-export the source document as a standard Unicode PDF or run High-DPI OCR locally below (2.5× grayscale + adaptive binarization).",
  runOcrButton: "Run Fast Parallel OCR (2.5×)",
  runningOcrButton: "Running OCR…",
  layoutModeLabel: "Kindle Book Format",
  layoutReflowableTitle: "Reflowable",
  layoutReflowableDesc: "Text, novels & Arabic — font resize & dark mode",
  layoutFixedTitle: "Picture Book",
  layoutFixedDesc: "Kids books, comics & full-page art (Fixed-Layout)",
  layoutAutoDetectedBadge: "Auto",
  fixedLayoutInfoNote:
    "Fixed-Layout EPUB 3 keeps every page's original artwork, colors, and typography intact for Kindle.",
  fixedPreviewHeading: "Picture Book Preview",
  fixedPreviewFooterTag: "Fixed-Layout EPUB 3 preview",
  fixedPreviewMoreNote: (shown, total) =>
    `Showing first ${shown} of ${total} pages — all ${total} illustrated pages are included in the EPUB.`,
  statusRenderingPages: (c, t) => `Rendering page ${c} of ${t}…`,
  pictureBookBadge: "Picture Book",
  footerText:
    "Built strictly for .pdf (and PDF-only .zip) to .epub 3 conversion · Processed locally with PDF.js & JSZip",
};

const AR_STRINGS: UiStrings = {
  brand: "فوليو",
  privacyBadge: "خصوصية ١٠٠٪ — يتم التحويل محلياً داخل متصفحك.",
  toggleDark: "تبديل الوضع الداكن",
  switchLocaleLabel: "EN",
  heroTitle: "حوّل أي ملف PDF إلى كتاب كيندل نظيف.",
  heroSubtitle:
    "دعم كامل للغة العربية (من اليمين إلى اليسار) والإنجليزية، إعادة تدفق ذكية للفقرات، تحويل متعدد وملفات ZIP، وتغليف EPUB 3 متوافق مع Amazon Send to Kindle وKDP — بدون أي رفع إلى خوادم خارجية.",
  dropzoneTitle: "أسقط حتى ٥ ملفات PDF أو مجلد ‎.zip‎ هنا",
  dropzoneSubtitlePrefix: "اختر حتى ٥ ملفات ",
  dropzoneSubtitleMiddle: " معاً، أو أرشيف ",
  dropzoneSubtitleSuffix:
    " يحتوي فقط على ملفات PDF صالحة. يتم كل شيء محلياً في هذا المتصفح.",
  chooseFilesButton: "اختر ملفات PDF أو ZIP",
  dropzoneMeta:
    "المدخلات: حتى ٥ ملفات ‎.pdf‎ أو ‎.zip‎ يحتوي على PDF فقط · المخرجات: ‎.epub 3‎ لكيندل",
  warningHeading: "تم رفض الملف — متطلبات التنسيق",
  dismissLabel: "إغلاق",
  queueTitle: "قائمة التحويل",
  queueMaxLabel: (max) => `الحد الأقصى ${max}`,
  queueFullBadge: (count, max) => `${count}/${max} كحد أقصى`,
  addMoreButton: "إضافة PDF / ZIP",
  clearAllButton: "مسح الكل",
  convertingBatchLabel: (completed, total) =>
    `جارٍ تحويل الملفات (${completed}/${total})…`,
  downloadThisEpub: "تنزيل هذا الكتاب EPUB",
  fromZipLabel: "من",
  pageLabel: "صفحة",
  pagesLabel: "صفحات",
  readyLabel: "جاهز",
  waitingLabel: "بالانتظار",
  errorLabel: "فشل",
  unreadableLabel: "نص غير قابل للقراءة",
  removeFileLabel: "إزالة الملف",
  statusLoading: "جارٍ فتح ملف PDF محلياً…",
  statusCover: "جارٍ تجهيز الصفحة الأولى كغلاف كيندل…",
  statusExtracting: (c, t) => `جارٍ استخراج الصفحة ${c} من ${t}`,
  statusOcr: (c, t) => `جارٍ تشغيل OCR عالي الدقة على الصفحة ${c} من ${t}…`,
  statusOcrDetailed: (c, t, workers, etaSeconds) => {
    const workerTag =
      workers && workers > 1 ? ` (${workers} مسارات متوازية)` : "";
    let etaTag = "";
    if (typeof etaSeconds === "number" && etaSeconds > 0) {
      if (etaSeconds >= 60) {
        const mins = Math.floor(etaSeconds / 60);
        const secs = etaSeconds % 60;
        etaTag = ` · متبقي ~${mins}د ${secs}ث`;
      } else {
        etaTag = ` · متبقي ~${etaSeconds}ث`;
      }
    }
    return c <= 0
      ? `جارٍ بدء OCR المتوازي السريع${workerTag}…`
      : `OCR عالي الدقة: ${c}/${t} صفحة${workerTag}${etaTag}`;
  },
  statusReady: "جاهز للتصدير إلى كيندل",
  bookDetailsHeading: "بيانات الكتاب",
  noCoverLabel: "بدون غلاف",
  customCoverButton: "غلاف مخصص",
  usePageOneButton: "استخدام ص ١",
  titleLabel: "عنوان الكتاب",
  titlePlaceholder: "كتاب بدون عنوان",
  authorLabel: "المؤلف",
  authorPlaceholder: "مؤلف غير معروف",
  languageLabel: "اللغة",
  cleanupHeading: "خيارات تنسيق كيندل",
  updatesLiveLabel: "تحديث فوري للمعاينة",
  toggleHeadersTitle: "إزالة الرؤوس والتذييلات وأرقام الصفحات",
  toggleHeadersDesc:
    "اكتشاف السطور المتكررة في نفس الموضع الرأسي عبر ٣ صفحات أو أكثر وأرقام الصفحات المنفردة أعلى وأسفل الصفحة (مثل ١٢ / صفحة).",
  removedBadge: (n) => `تمت إزالة ${n}`,
  toggleReflowTitle: "إعادة تدفق الفقرات الذكية",
  toggleReflowDesc:
    "دمج الأسطر المترابطة مع الحفاظ على فواصل الفقرات واتجاه النص العربي والإنجليزي.",
  paragraphsBadge: (n) => `${n} فقرة`,
  toggleChaptersTitle: "الفصول التلقائية وفهرس المحتويات",
  toggleChaptersDesc:
    "اكتشاف العناوين (مثل الفصل / الباب) وتوليد فهرس EPUB 3 وNCX تلقائياً.",
  chapterBadge: (n) => (n === 1 ? "فصل واحد" : `${n} فصول`),
  toggleCoverTitle: "استخراج الصفحة الأولى كغلاف كيندل",
  toggleCoverDesc:
    "تضمين الصفحة الأولى (أو صورتك المخصصة) بتعريفات EPUB 3 وEPUB 2 للغلاف.",
  toggleImagesTitle: "الحفاظ على الصور داخل الكتاب",
  toggleImagesDesc:
    "نقل الرسوم والصور التوضيحية في نفس مكانها مع التعليقات وتخطي الشعارات المتكررة.",
  imagesBadge: (n) => (n === 1 ? "صورة واحدة" : `${n} صور`),
  downloadSingle: "تنزيل كتاب كيندل EPUB",
  downloadAnywaySingle: "تنزيل كتاب كيندل EPUB على أي حال",
  downloadSelected: "تنزيل الكتاب المحدد EPUB",
  downloadAnywaySelected: "تنزيل الكتاب المحدد على أي حال",
  packagingSingle: "جارٍ تجهيز ملف EPUB 3…",
  downloadAllZip: (n) => `تنزيل كل كتب EPUB (${n}) في ملف ‎.zip‎`,
  waitingForBatchZip: (completed, total) =>
    `جارٍ استخراج الملفات (${completed}/${total})…`,
  packagingAllZip: (c, t) => `جارٍ تجهيز الكتاب ${c} من ${t}…`,
  downloadBlockedHint:
    "تم اكتشاف تحذير في جودة النص — ما زال بإمكانك التنزيل والإرسال إلى كيندل، أو تشغيل OCR عالي الدقة أعلاه لنص أنظف.",
  downloadWarningHint:
    "تم اكتشاف تحذير في جودة النص — ما زال بإمكانك التنزيل والإرسال إلى كيندل، أو تشغيل OCR عالي الدقة أعلاه لنص أنظف.",
  downloadEmptyScanHint:
    "لم يُعثر على طبقة نص بعد — شغّل OCR عالي الدقة أعلاه لاستخراج النص قبل التنزيل.",
  skippedUnreadableNote: (n) =>
    `سيتم تخطي ${n} ملف ممسوح ضوئياً فارغ بدون نص مستخرج من ملف ZIP.`,
  nextStepPrefix: "الخطوة التالية: اسحب هذا الملف إلى ",
  nextStepSuffix: " لإرساله إلى جهاز كيندل.",
  donationMessage:
    "تم التحويل بخصوصية ١٠٠٪ على جهازك وبدون أي إعلانات. إذا وفّر عليك هذا الوقت، يمكنك دعمي بكوب قهوة.",
  donationButton: "ادعمني بكوب قهوة",
  previewHeading: "معاينة الفصل الأول",
  wordsLabel: (n) => `${n.toLocaleString()} كلمة`,
  chaptersLabel: (n) => (n === 1 ? "فصل واحد" : `${n} فصول`),
  tocHeading: "فهرس المحتويات المكتشف",
  previewFooterTag: "معاينة EPUB 3 متجاوبة",
  moreBlocksNote: (shown, total) =>
    `عرض أول ${shown} من أصل ${total} فقرة في الفصل الأول — الكتاب الكامل داخل ملف EPUB.`,
  noReadableText: "لم يُعثر على نص قابل للقراءة في هذا الفصل.",
  unreadableBannerTitle: "تحذير جودة النص — يُنصح بتشغيل OCR عالي الدقة",
  scannedReason:
    "يبدو أن ملف PDF هذا عبارة عن صور ممسوحة ضوئياً بدون طبقة نص Unicode. التطبيق لا يخترع نصوصاً أبداً — يرجى عمل OCR أولاً.",
  corruptedReason:
    "يستخدم هذا الملف ترميز خطوط غير قياسي أو تالف (خريطة ToUnicode مفقودة). تحويله مباشرة سينتج رموزاً مشوّهة بدلاً من كلمات حقيقية.",
  arabicLigatureReason:
    "يحتوي هذا الملف على ترميز عربي تالف (تُحوَّل المقاطع العربية إلى أحرف وأرقام إنجليزية عشوائية مثل «ت58» و«CA» و«وأخSقيات»). ينصح فوليو باستخدام OCR المحلي عالي الدقة للحصول على نص عربي نظيف — كما يمكنك تنزيل ملف EPUB كما هو.",
  autoOcrNotice:
    "تم اكتشاف ترميز تالف أو صفحات ممسوحة ضوئياً — جارٍ استعادة النص النظيف تلقائياً عبر OCR المحلي عالي الدقة (2.5×)…",
  autoOcrToggleTitle: "استعادة الملفات التالفة أو الممسوحة تلقائياً بـ OCR",
  autoOcrToggleDesc:
    "تشغيل OCR المحلي عالي الدقة (2.5×) تلقائياً عند اكتشاف ملف ممسوح ضوئياً أو ترميز عربي تالف.",
  ocrModeLabel: "لغة OCR",
  ocrLangAuto: "تلقائي (موصى به)",
  ocrLangAra: "العربية فقط — الأنظف للكتب العربية",
  ocrLangAraEng: "العربية + الإنجليزية (ثنائي اللغة)",
  ocrLangEng: "الإنجليزية فقط",
  reRunOcrButton: "إعادة التشغيل بـ OCR عالي الدقة (2.5×)",
  cancelOcrButton: "إلغاء OCR",
  ocrRecoveredBadge: "تمت الاستعادة عبر OCR 2.5×",
  ocrCancelledNotice: "تم إلغاء عملية OCR قبل اكتمالها.",
  largeScannedNote: (pages) =>
    `يحتوي هذا الكتاب الممسوح ضوئياً على ${pages} صفحة، لذلك تم إيقاف التشغيل التلقائي مؤقتاً للحفاظ على سرعة المتصفح. يمكنك تشغيل OCR المتوازي السريع لكل الصفحات أو اختبار أول 20 صفحة أولاً.`,
  ocrRangeLabel: "نطاق صفحات OCR",
  ocrFromLabel: "من",
  ocrToLabel: "إلى",
  runOcrQuickTestButton: (n) => `اختبار سريع: أول ${n} صفحة`,
  runOcrAllPagesButton: (n) => `تشغيل OCR السريع المتوازي (كل ${n} صفحة)`,
  runOcrRangeButton: (from, to) => `تشغيل OCR السريع (صفحات ${from}–${to})`,
  antiHallucinationNote:
    "نصيحة: أعد تصدير المستند بترميز Unicode قياسي أو شغّل التعرف الضوئي عالي الدقة (2.5×) محلياً أدناه.",
  runOcrButton: "تشغيل OCR السريع المتوازي (2.5×)",
  runningOcrButton: "جارٍ تشغيل OCR…",
  layoutModeLabel: "نوع كتاب كيندل",
  layoutReflowableTitle: "نصي (Reflowable)",
  layoutReflowableDesc: "روايات وكتب نصية — تكبير الخط والوضع الليلي",
  layoutFixedTitle: "كتاب مصوّر (أطفال / كوميكس)",
  layoutFixedDesc: "كتب أطفال، كوميكس ورسومات كاملة بالألوان",
  layoutAutoDetectedBadge: "تلقائي",
  fixedLayoutInfoNote:
    "وضع الكتاب المصوّر (Fixed-Layout EPUB 3) يحفظ كل صفحة بألوانها ورسوماتها وتنسيقها الأصلي لكيندل.",
  fixedPreviewHeading: "معاينة الكتاب المصوّر",
  fixedPreviewFooterTag: "معاينة كتاب مصوّر (Fixed-Layout EPUB 3)",
  fixedPreviewMoreNote: (shown, total) =>
    `عرض أول ${shown} من أصل ${total} صفحة — كل الصفحات المصوّرة مضمّنة داخل ملف EPUB.`,
  statusRenderingPages: (c, t) => `جارٍ تجهيز الصفحة ${c} من ${t}…`,
  pictureBookBadge: "كتاب مصوّر",
  footerText:
    "مخصص حصرياً لتحويل ‎.pdf‎ (وأرشيف ‎.zip‎ يحتوي على PDF فقط) إلى ‎.epub 3‎ · معالجة محلية عبر PDF.js وJSZip",
};

export function getUiStrings(locale: UiLocale): UiStrings {
  return locale === "ar" ? AR_STRINGS : EN_STRINGS;
}
