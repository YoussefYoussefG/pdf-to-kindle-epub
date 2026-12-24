"use client";

interface ToggleSwitchProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  badge?: string;
}

export function ToggleSwitch({
  id,
  label,
  description,
  checked,
  onChange,
  badge,
}: ToggleSwitchProps) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2]/70 px-3.5 py-3 transition-colors hover:border-[#D4C8B4] dark:border-[#332E29] dark:bg-[#181512] dark:hover:border-[#463F37]">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer select-none">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[#1C1917] dark:text-[#F5F0E8]">
            {label}
          </span>
          {badge && (
            <span className="inline-flex items-center rounded-full bg-[#F3EDE2] px-2 py-0.5 text-[11px] font-medium text-[#57534E] dark:bg-[#282420] dark:text-[#A8A29E]">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
          {description}
        </p>
      </label>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3412]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2] dark:focus-visible:ring-[#EA580C]/60 dark:focus-visible:ring-offset-[#1E1B18] ${
          checked
            ? "bg-[#9A3412] dark:bg-[#C2410C]"
            : "bg-[#D6CCB9] dark:bg-[#3A342E]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
