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
