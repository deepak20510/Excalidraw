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
            ? "opacity-30 cursor-not-allowed border border-transparent text-zinc-600"
            : activated
            ? "cursor-pointer bg-[#2f6fed] text-white font-medium border border-[#75a7ff]/50"
            : "cursor-pointer text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] border border-transparent"
        }`}
      >
        <div className="w-4 h-4 flex items-center justify-center pointer-events-none">
          {icon}
        </div>
        {shortcut && (
          <span
            className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none select-none tracking-tight ${
              activated ? "text-indigo-200/90" : "text-zinc-500 group-hover/tool:text-zinc-300"
            }`}
          >
            {shortcut}
          </span>
        )}
      </button>

      {tooltipText && (
        <div className="absolute top-full mt-2 hidden group-hover/tool:flex flex-col items-center pointer-events-none z-50">
          <div className="w-2 h-2 -mb-1 bg-zinc-900 border-l border-t border-white/10 transform rotate-45" />
          <div className="px-2.5 py-1 rounded-md bg-[#11141c] border border-white/10 shadow-xl text-[11px] font-medium text-zinc-200 whitespace-nowrap flex items-center gap-1.5">
            <span>{label || title}</span>
            {shortcut && (
              <kbd className="px-1 py-0.2 text-[9px] font-semibold bg-zinc-800 text-zinc-400 border border-white/10 rounded uppercase">
                {shortcut}
              </kbd>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
