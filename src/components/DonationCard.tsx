"use client";

import { Coffee } from "lucide-react";
import { BUYMEACOFFEE_URL } from "@/lib/config";
import type { UiStrings } from "@/lib/i18n";

interface DonationCardProps {
  strings: UiStrings;
}

export function DonationCard({ strings }: DonationCardProps) {
  const handleSupportClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const widgetBtn = document.getElementById("bmc-wbtn");
    if (widgetBtn) {
      event.preventDefault();
      widgetBtn.click();
    }
  };

  return (
    <div className="rounded-2xl border border-amber-800/15 bg-[#FBF4E9] p-4 shadow-xs transition-all dark:border-amber-500/20 dark:bg-[#231D16]">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-700/10 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          <Coffee className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-relaxed text-[#3B2F23] dark:text-[#EFE4D4]">
            {strings.donationMessage}
          </p>
          <a
            href={BUYMEACOFFEE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleSupportClick}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-800/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 shadow-xs transition-colors hover:bg-amber-50 dark:border-amber-400/25 dark:bg-[#2E261D] dark:text-amber-200 dark:hover:bg-[#3A3024]"
          >
            <Coffee className="h-3.5 w-3.5" />
            {strings.donationButton}
          </a>
        </div>
      </div>
    </div>
  );
}
