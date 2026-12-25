"use client";

import { BookOpen, Languages, Moon, ShieldCheck, Sun } from "lucide-react";
import type { UiLocale } from "@/lib/fileValidation";
import type { UiStrings } from "@/lib/i18n";

interface HeaderProps {
  locale: UiLocale;
  onToggleLocale: () => void;
  strings: UiStrings;
}

export function Header({ locale, onToggleLocale, strings }: HeaderProps) {
  const toggleTheme = () => {
    const nextDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("folio-theme", nextDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5DDD0] bg-[#FAF7F2]/90 backdrop-blur-md transition-colors dark:border-[#2E2924] dark:bg-[#141210]/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#9A3412]/10 text-[#9A3412] dark:bg-[#EA580C]/15 dark:text-[#FDBA74]">
            <BookOpen className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="font-serif text-lg font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F0E8]">
            {strings.brand}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-700/8 px-3 py-1 text-xs font-medium text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <span className="truncate">{strings.privacyBadge}</span>
          </div>

          <button
            type="button"
            onClick={onToggleLocale}
            aria-label={
              locale === "en"
                ? "Switch interface to Arabic"
                : "Switch interface to English"
            }
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#E5DDD0] bg-white px-2.5 text-xs font-medium text-[#44403C] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#1E1B18] dark:text-[#D6CEC2] dark:hover:border-[#4A433B] dark:hover:text-[#F5F0E8]"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{strings.switchLocaleLabel}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={strings.toggleDark}
            title={strings.toggleDark}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E5DDD0] bg-white text-[#57534E] transition-colors hover:border-[#CFC3AF] hover:text-[#1C1917] dark:border-[#332E29] dark:bg-[#1E1B18] dark:text-[#A8A29E] dark:hover:border-[#4A433B] dark:hover:text-[#F5F0E8]"
          >
            <Moon className="h-4 w-4 dark:hidden" />
            <Sun className="hidden h-4 w-4 dark:block" />
          </button>
        </div>
      </div>
    </header>
  );
}
