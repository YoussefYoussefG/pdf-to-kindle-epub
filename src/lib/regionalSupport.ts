export interface RegionalSupportMessage {
  code: string;
  lang: string;
  dir: "ltr" | "rtl";
  text: string;
  cta: string;
}

export const REGIONAL_SUPPORT_MESSAGES: Record<string, RegionalSupportMessage> =
  {
    "ar-EG": {
      code: "ar-EG",
      lang: "ar-EG",
      dir: "rtl",
      text: "عجبتك الأداة؟ ادعم صاحبها عشان يكمل بناء أدوات مفيدة.",
      cta: "ادعمني بكوب قهوة",
    },
    ar: {
      code: "ar",
      lang: "ar",
      dir: "rtl",
      text: "أعجبتك الأداة؟ ادعم صانعها ليستمر في بناء أدوات مفيدة.",
      cta: "ادعمني بكوب قهوة",
    },
    en: {
      code: "en",
      lang: "en",
      dir: "ltr",
      text: "Like this tool? Support the creator to keep building useful tools.",
      cta: "Buy me a coffee",
    },
    fr: {
      code: "fr",
      lang: "fr",
      dir: "ltr",
      text: "Cet outil vous plaît ? Soutenez son créateur pour qu’il continue.",
      cta: "Offrir un café",
    },
    de: {
      code: "de",
      lang: "de",
      dir: "ltr",
      text: "Gefällt dir das Tool? Unterstütze den Entwickler für weitere nützliche Tools.",
      cta: "Kaffee spendieren",
    },
    es: {
      code: "es",
      lang: "es",
      dir: "ltr",
      text: "¿Te gustó la herramienta? Apoya a su creador para seguir creando.",
      cta: "Invítame un café",
    },
    pt: {
      code: "pt",
      lang: "pt",
      dir: "ltr",
      text: "Gostou da ferramenta? Apoie o criador para continuar construindo.",
      cta: "Pagar um café",
    },
    it: {
      code: "it",
      lang: "it",
      dir: "ltr",
      text: "Ti è utile questo strumento? Supporta chi lo ha creato.",
      cta: "Offri un caffè",
    },
    tr: {
      code: "tr",
      lang: "tr",
      dir: "ltr",
      text: "Aracı beğendin mi? Yeni araçlar için yapımcıya destek ol.",
      cta: "Bir kahve ısmarla",
    },
    ru: {
      code: "ru",
      lang: "ru",
      dir: "ltr",
      text: "Понравился инструмент? Поддержите автора, чтобы он создавал новые.",
      cta: "Угостить кофе",
    },
    nl: {
      code: "nl",
      lang: "nl",
      dir: "ltr",
      text: "Handige tool? Steun de maker om meer nuttige tools te bouwen.",
      cta: "Koop een koffie",
    },
    pl: {
      code: "pl",
      lang: "pl",
      dir: "ltr",
      text: "Podoba Ci się narzędzie? Wesprzyj twórcę, by tworzył kolejne.",
      cta: "Postaw kawę",
    },
    ja: {
      code: "ja",
      lang: "ja",
      dir: "ltr",
      text: "気に入ったら、開発を続けられるよう作者を応援してください。",
      cta: "コーヒーをおごる",
    },
    ko: {
      code: "ko",
      lang: "ko",
      dir: "ltr",
      text: "도움이 되셨나요? 계속 유용한 도구를 만들 수 있도록 응원해 주세요.",
      cta: "커피 한 잔 사주기",
    },
    zh: {
      code: "zh",
      lang: "zh",
      dir: "ltr",
      text: "喜欢这个工具？支持作者继续打造更多实用工具。",
      cta: "请我喝杯咖啡",
    },
    hi: {
      code: "hi",
      lang: "hi",
      dir: "ltr",
      text: "यह टूल पसंद आया? ऐसे ही और टूल बनाने के लिए क्रिएटर को सपोर्ट करें।",
      cta: "एक कॉफ़ी पिलाएं",
    },
    id: {
      code: "id",
      lang: "id",
      dir: "ltr",
      text: "Suka alat ini? Dukung pembuatnya agar terus membuat alat bermanfaat.",
      cta: "Traktir kopi",
    },
    ur: {
      code: "ur",
      lang: "ur",
      dir: "rtl",
      text: "یہ ٹول پسند آیا؟ مزید مفید ٹولز بنانے کے لیے تخلیق کار کی مدد کریں۔",
      cta: "کافی پلائیں",
    },
    fa: {
      code: "fa",
      lang: "fa",
      dir: "rtl",
      text: "از این ابزار خوشتان آمد؟ از سازنده حمایت کنید تا ابزارهای مفیدتری بسازد.",
      cta: "یک قهوه مهمان کن",
    },
  };

const NON_EN_SUPPORTED_BASES = new Set([
  "ar",
  "fr",
  "de",
  "es",
  "pt",
  "it",
  "tr",
  "ru",
  "nl",
  "pl",
  "ja",
  "ko",
  "zh",
  "hi",
  "id",
  "ur",
  "fa",
]);

export const TIMEZONE_TO_LOCALE: Record<string, string> = {
  "Africa/Cairo": "ar-EG",
  "Asia/Riyadh": "ar",
  "Asia/Dubai": "ar",
  "Asia/Kuwait": "ar",
  "Asia/Qatar": "ar",
  "Asia/Bahrain": "ar",
  "Asia/Muscat": "ar",
  "Asia/Amman": "ar",
  "Asia/Beirut": "ar",
  "Asia/Baghdad": "ar",
  "Asia/Damascus": "ar",
  "Asia/Aden": "ar",
  "Asia/Gaza": "ar",
  "Asia/Hebron": "ar",
  "Africa/Casablanca": "ar",
  "Africa/Algiers": "ar",
  "Africa/Tunis": "ar",
  "Africa/Tripoli": "ar",
  "Africa/Khartoum": "ar",
  "Europe/Paris": "fr",
  "Europe/Brussels": "fr",
  "Europe/Berlin": "de",
  "Europe/Vienna": "de",
  "Europe/Zurich": "de",
  "Europe/Madrid": "es",
  "America/Mexico_City": "es",
  "America/Bogota": "es",
  "America/Buenos_Aires": "es",
  "America/Lima": "es",
  "America/Santiago": "es",
  "America/Sao_Paulo": "pt",
  "Europe/Lisbon": "pt",
  "Europe/Rome": "it",
  "Europe/Istanbul": "tr",
  "Europe/Moscow": "ru",
  "Europe/Amsterdam": "nl",
  "Europe/Warsaw": "pl",
  "Asia/Tokyo": "ja",
  "Asia/Seoul": "ko",
  "Asia/Shanghai": "zh",
  "Asia/Taipei": "zh",
  "Asia/Hong_Kong": "zh",
  "Asia/Kolkata": "hi",
  "Asia/Calcutta": "hi",
  "Asia/Jakarta": "id",
  "Asia/Makassar": "id",
  "Asia/Jayapura": "id",
  "Asia/Karachi": "ur",
  "Asia/Tehran": "fa",
};

export interface ResolveRegionalSupportParams {
  uiLocale?: "en" | "ar";
  userPickedLocale?: boolean;
  browserLanguages?: readonly string[];
  timeZone?: string;
}

export function resolveRegionalSupportMessage({
  uiLocale = "en",
  userPickedLocale = false,
  browserLanguages = [],
  timeZone = "",
}: ResolveRegionalSupportParams): RegionalSupportMessage {
  const normalizedLangs = browserLanguages.map((l) => l.trim().toLowerCase());
  const isEgypt =
    timeZone === "Africa/Cairo" ||
    normalizedLangs.some((l) => l === "ar-eg" || l.startsWith("ar-eg-"));

  if (userPickedLocale) {
    if (uiLocale === "ar") {
      return isEgypt
        ? REGIONAL_SUPPORT_MESSAGES["ar-EG"]
        : REGIONAL_SUPPORT_MESSAGES.ar;
    }
    return REGIONAL_SUPPORT_MESSAGES.en;
  }

  for (const raw of normalizedLangs) {
    if (raw === "ar-eg" || raw.startsWith("ar-eg-")) {
      return REGIONAL_SUPPORT_MESSAGES["ar-EG"];
    }
    const base = raw.split("-")[0];
    if (base === "ar" && isEgypt) {
      return REGIONAL_SUPPORT_MESSAGES["ar-EG"];
    }
    if (NON_EN_SUPPORTED_BASES.has(base)) {
      return REGIONAL_SUPPORT_MESSAGES[base];
    }
  }

  const tzLocale = TIMEZONE_TO_LOCALE[timeZone];
  if (tzLocale && REGIONAL_SUPPORT_MESSAGES[tzLocale]) {
    return REGIONAL_SUPPORT_MESSAGES[tzLocale];
  }

  return REGIONAL_SUPPORT_MESSAGES.en;
}

export function detectClientRegionalSupportMessage(
  uiLocale: "en" | "ar",
  userPickedLocale: boolean
): RegionalSupportMessage {
  if (typeof window === "undefined") {
    return REGIONAL_SUPPORT_MESSAGES.en;
  }

  let browserLanguages: readonly string[] = [];
  let timeZone = "";

  try {
    browserLanguages =
      navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
        ? [navigator.language]
        : [];
  } catch {
    browserLanguages = [];
  }

  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    timeZone = "";
  }

  return resolveRegionalSupportMessage({
    uiLocale,
    userPickedLocale,
    browserLanguages,
    timeZone,
  });
}
