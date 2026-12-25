"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  const [visible, setVisible] = useState(false);
  const hoveringRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const code = useSyncExternalStore(
    emptySubscribe,
    () => detectClientRegionalSupportMessage(uiLocale, userPickedLocale).code,
    () => "en"
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(
    (delayMs: number) => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!hoveringRef.current) {
          setVisible(false);
        }
      }, delayMs);
    },
    [clearHideTimer]
  );

  useEffect(() => {
    const showTimer = window.setTimeout(() => {
      setVisible(true);
      scheduleHide(8000);
    }, 450);

    let attachedBtn: HTMLElement | null = null;
    const handleBtnEnter = () => {
      hoveringRef.current = true;
      clearHideTimer();
      setVisible(true);
    };
    const handleBtnLeave = () => {
      hoveringRef.current = false;
      scheduleHide(1800);
    };
    const handleBtnClick = () => {
      clearHideTimer();
      setVisible(false);
    };

    const attachToButton = () => {
      const btn = document.getElementById("bmc-wbtn");
      if (!btn || btn === attachedBtn) return Boolean(btn);
      attachedBtn = btn;
      btn.addEventListener("mouseenter", handleBtnEnter);
      btn.addEventListener("mouseleave", handleBtnLeave);
      btn.addEventListener("click", handleBtnClick);
      return true;
    };

    let pollCount = 0;
    let pollInterval: number | null = null;
    if (!attachToButton()) {
      pollInterval = window.setInterval(() => {
        pollCount += 1;
        if (attachToButton() || pollCount >= 20) {
          if (pollInterval !== null) {
            window.clearInterval(pollInterval);
            pollInterval = null;
          }
        }
      }, 250);
    }

    return () => {
      window.clearTimeout(showTimer);
      clearHideTimer();
      if (pollInterval !== null) {
        window.clearInterval(pollInterval);
      }
      if (attachedBtn) {
        attachedBtn.removeEventListener("mouseenter", handleBtnEnter);
        attachedBtn.removeEventListener("mouseleave", handleBtnLeave);
        attachedBtn.removeEventListener("click", handleBtnClick);
      }
    };
  }, [clearHideTimer, scheduleHide]);

  const msg = REGIONAL_SUPPORT_MESSAGES[code] ?? REGIONAL_SUPPORT_MESSAGES.en;

  const handleSupportClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const widgetBtn = document.getElementById("bmc-wbtn");
    if (widgetBtn) {
      event.preventDefault();
      widgetBtn.click();
    }
    clearHideTimer();
    setVisible(false);
  };

  const handleDismiss = () => {
    clearHideTimer();
    setVisible(false);
  };

  return (
    <div
      dir={msg.dir}
      lang={msg.lang}
      role="status"
      aria-live="polite"
      onMouseEnter={() => {
        hoveringRef.current = true;
        clearHideTimer();
      }}
      onMouseLeave={() => {
        hoveringRef.current = false;
        scheduleHide(1800);
      }}
      className={`fixed right-[94px] bottom-[20px] z-[9998] max-w-[260px] origin-bottom-right rounded-2xl border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-xs leading-snug text-[#1C1917] shadow-lg transition-all duration-250 ease-out dark:border-[#3A332C] dark:bg-[#231D16] dark:text-[#F5F0E8] ${
        visible
          ? "pointer-events-auto scale-100 opacity-100"
          : "pointer-events-none scale-75 opacity-0"
      }`}
    >
      {/* Speech-bubble tail pointing straight at the Buy Me a Coffee icon */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-[6px] bottom-[22px] h-3 w-3 rotate-45 border-t border-r border-[#E5DDD0] bg-white dark:border-[#3A332C] dark:bg-[#231D16]"
      />

      <div className="relative flex items-start gap-2">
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
          onClick={handleDismiss}
          aria-label="Close"
          className="mt-0.5 shrink-0 cursor-pointer rounded-md p-0.5 text-[#8A8178] transition-colors hover:bg-[#F3EDE2] hover:text-[#1C1917] dark:hover:bg-[#332E29] dark:hover:text-[#F5F0E8]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
