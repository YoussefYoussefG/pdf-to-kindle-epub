export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://pdf-to-kindle-epub.vercel.app"
).replace(/\/+$/, "");

export const SITE_NAME = "Folio";

export const SITE_DESCRIPTION =
  "Folio is a free, 100% private PDF to Kindle EPUB 3 converter that runs locally in your browser. Supports Arabic (RTL), English, scanned PDF OCR, ZIP batches, and Amazon Send to Kindle & KDP with zero uploads.";

export const BUYMEACOFFEE_URL =
  process.env.NEXT_PUBLIC_BUYMEACOFFEE_URL ||
  "https://www.buymeacoffee.com/focuswithyoussef";

export const SEND_TO_KINDLE_URL = "https://www.amazon.com/sendtokindle";

export const MAX_BATCH_PDFS = 5;

export const AUTO_OCR_MAX_PAGES = 40;

export interface LanguageOption {
  code: string;
  label: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "en", label: "English" },
  { code: "ar", label: "العربية — Arabic" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "ja", label: "Japanese" },
  { code: "zh", label: "Chinese" },
  { code: "nl", label: "Dutch" },
  { code: "ru", label: "Russian" },
  { code: "ko", label: "Korean" },
  { code: "sv", label: "Swedish" },
  { code: "pl", label: "Polish" },
];
