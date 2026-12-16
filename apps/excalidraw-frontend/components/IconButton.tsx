import { ReactNode } from "react";

export function IconButton({
  icon,
  onClick,
  activated,
  label,
  shortcut,
  title,
  disabled,
}: {
  icon: ReactNode;
  onClick: () => void;
  activated?: boolean;
  label?: string;
  shortcut?: string;
  title?: string;
  disabled?: boolean;
}) {
  const tooltipText = title || (label ? `${label}${shortcut ? ` (${shortcut})` : ""}` : undefined);

  return (
    <div className="relative group/tool flex items-center justify-center">
      <button
        type="button"
        onClick={disabled ? undefined : onClick}
        aria-label={label || title || "Tool"}
        disabled={disabled}
        className={`draft-control relative flex items-center justify-center w-9 h-9 select-none ${
          disabled
            ? "opacity-30 cursor-not-allowed border border-transparent text-[#727a94]"
            : activated
            ? "cursor-pointer bg-[#ffd84d] text-[#14183a] border border-[#ffd84d] shadow-[2px_2px_0_rgba(3,5,16,0.75)]"
            : "cursor-pointer text-[#a6adc2] hover:text-[#f2efe9] hover:bg-white/[0.08] border border-transparent"
        }`}
      >
        <div className="w-4 h-4 flex items-center justify-center pointer-events-none">
          {icon}
        </div>
        {shortcut && (
          <span
            className={`absolute bottom-0.5 right-1 font-mono text-[10px] leading-none select-none ${
              activated ? "text-[#14183a]/80 font-medium" : "text-[#727a94] group-hover/tool:text-[#a6adc2]"
            }`}
          >
            {shortcut}
          </span>
        )}
      </button>

      {tooltipText && (
        <div className="absolute top-full mt-2.5 hidden md:group-hover/tool:flex flex-col items-center pointer-events-none z-50">
          <div className="w-2 h-2 -mb-1 bg-[#111426] border-l border-t border-white/[0.14] transform rotate-45" />
          <div className="px-2.5 py-1 rounded-xl bg-[#111426] border border-white/[0.14] shadow-[3px_3px_0_rgba(3,5,16,0.85)] text-xs font-normal text-[#f2efe9] whitespace-nowrap flex items-center gap-2">
            <span>{label || title}</span>
            {shortcut && (
              <kbd className="draft-keycap px-1.5 py-0.5 text-[11px]">
                {shortcut}
              </kbd>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
