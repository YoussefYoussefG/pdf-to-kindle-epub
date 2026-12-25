"use client";

import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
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
  const [dismissed, setDismissed] = useState(false);

  const code = useSyncExternalStore(
    emptySubscribe,
    () => detectClientRegionalSupportMessage(uiLocale, userPickedLocale).code,
    () => "en"
  );

  if (dismissed) return null;

  const msg = REGIONAL_SUPPORT_MESSAGES[code] ?? REGIONAL_SUPPORT_MESSAGES.en;

  const handleSupportClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const widgetBtn = document.getElementById("bmc-wbtn");
    if (widgetBtn) {
      event.preventDefault();
      widgetBtn.click();
    }
    setDismissed(true);
  };

  return (
    <div
      dir={msg.dir}
      lang={msg.lang}
      role="status"
      aria-live="polite"
      className="fixed right-[86px] bottom-[20px] z-40 max-w-[260px] rounded-2xl border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-xs leading-snug text-[#1C1917] shadow-lg transition-colors dark:border-[#3A332C] dark:bg-[#231D16] dark:text-[#F5F0E8]"
    >
      <div className="flex items-start gap-2">
        <a
          href={BUYMEACOFFEE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleSupportClick}
          className="min-w-0 flex-1 transition-opacity hover:opacity-80"
        >
          <span>{msg.text}</span>
          <span className="mt-1 block font-semibold text-[#5F7FFF] dark:text-[#8CA2FF]">
            {msg.cta}
          </span>
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Close"
          className="mt-0.5 shrink-0 cursor-pointer rounded-md p-0.5 text-[#8A8178] transition-colors hover:bg-[#F3EDE2] hover:text-[#1C1917] dark:hover:bg-[#332E29] dark:hover:text-[#F5F0E8]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
