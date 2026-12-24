export const KOFI_URL =
  process.env.NEXT_PUBLIC_KOFI_URL || "https://ko-fi.com/yourhandle";

export const SEND_TO_KINDLE_URL = "https://www.amazon.com/sendtokindle";

export interface LanguageOption {
  code: string;
  label: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "ja", label: "Japanese" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" },
  { code: "nl", label: "Dutch" },
  { code: "ru", label: "Russian" },
  { code: "ko", label: "Korean" },
  { code: "sv", label: "Swedish" },
  { code: "pl", label: "Polish" },
];
