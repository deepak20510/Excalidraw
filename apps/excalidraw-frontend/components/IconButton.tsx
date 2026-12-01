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
            ? "opacity-30 cursor-not-allowed border border-transparent text-[#686f82]"
            : activated
            ? "cursor-pointer bg-[#3b76f6] text-white border border-[#7eb0ff]/40"
            : "cursor-pointer text-[#9ea4b3] hover:text-[#f2efe9] hover:bg-white/[0.06] border border-transparent"
        }`}
      >
        <div className="w-4 h-4 flex items-center justify-center pointer-events-none">
          {icon}
        </div>
        {shortcut && (
          <span
            className={`absolute bottom-0.5 right-1 font-mono text-[10px] leading-none select-none ${
              activated ? "text-white/80" : "text-[#7a8296] group-hover/tool:text-[#a3a9b8]"
            }`}
          >
            {shortcut}
          </span>
        )}
      </button>

      {tooltipText && (
        <div className="absolute top-full mt-2 hidden group-hover/tool:flex flex-col items-center pointer-events-none z-50">
          <div className="w-2 h-2 -mb-1 bg-[#11141c] border-l border-t border-white/[0.08] transform rotate-45" />
          <div className="px-2.5 py-1 rounded-lg bg-[#11141c] border border-white/[0.08] text-xs font-normal text-[#eef0f5] whitespace-nowrap flex items-center gap-2">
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
