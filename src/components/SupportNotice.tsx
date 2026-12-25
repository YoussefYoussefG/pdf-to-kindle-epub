"use client";

import { useSyncExternalStore } from "react";
import { Coffee } from "lucide-react";
import { BUYMEACOFFEE_URL } from "@/lib/config";
import {
  detectClientRegionalSupportMessage,
  REGIONAL_SUPPORT_MESSAGES,
} from "@/lib/regionalSupport";

interface SupportNoticeProps {
  uiLocale: "en" | "ar";
  userPickedLocale: boolean;
}

const emptySubscribe = () => () => {};

export function SupportNotice({
  uiLocale,
  userPickedLocale,
}: SupportNoticeProps) {
  const code = useSyncExternalStore(
    emptySubscribe,
    () => detectClientRegionalSupportMessage(uiLocale, userPickedLocale).code,
    () => "en"
  );

  const msg = REGIONAL_SUPPORT_MESSAGES[code] ?? REGIONAL_SUPPORT_MESSAGES.en;

  const handleSupportClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const widgetBtn = document.getElementById("bmc-wbtn");
    if (widgetBtn) {
      event.preventDefault();
      widgetBtn.click();
    }
  };

  return (
    <div className="mb-3 flex justify-center px-4">
      <div
        dir={msg.dir}
        lang={msg.lang}
        className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-amber-800/15 bg-[#FBF4E9] px-3.5 py-1.5 text-xs text-[#3B2F23] shadow-xs transition-colors dark:border-amber-500/20 dark:bg-[#231D16] dark:text-[#EFE4D4]"
      >
        <Coffee className="h-3.5 w-3.5 shrink-0 text-amber-800 dark:text-amber-300" />
        <span>{msg.text}</span>
        <a
          href={BUYMEACOFFEE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleSupportClick}
          className="font-semibold text-[#9A3412] underline decoration-[#9A3412]/40 underline-offset-2 transition-colors hover:decoration-[#9A3412] dark:text-[#FDBA74] dark:decoration-[#FDBA74]/40"
        >
          {msg.cta}
        </a>
      </div>
    </div>
  );
}
