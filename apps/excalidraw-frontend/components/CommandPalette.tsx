"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Search,
  Plus,
  Download,
  Sun,
  Moon,
  Link,
  Home,
  Undo2,
  Redo2,
  Lock,
  Unlock,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";
import { useRouter } from "next/navigation";

interface Command {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  group: string;
  shortcut?: string;
  adminOnly?: boolean;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  isLocked: boolean;
  roomId: string;
  onExportPNG: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleLock: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
  onCreateRoom: () => void;
}

function useTheme() {
  const [dark, setDark] = useState(true);
  const toggle = useCallback(() => {
    setDark((v) => {
      const next = !v;
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }, []);
  return { dark, toggle };
}

export function CommandPalette({
  isOpen,
  onClose,
  isAdmin,
  isLocked,
  onExportPNG,
  onUndo,
  onRedo,
  onToggleLock,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onCreateRoom,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { dark, toggle: toggleTheme } = useTheme();

  const commands: Command[] = [
    {
      id: "create-room",
      label: "Create new room",
      description: "Start a new collaborative canvas",
      icon: <Plus size={16} strokeWidth={1.5} />,
      group: "Actions",
      action: () => { onClose(); onCreateRoom(); },
    },
    {
      id: "export-png",
      label: "Export as PNG",
      description: "Download canvas as a PNG image",
      icon: <Download size={16} strokeWidth={1.5} />,
      group: "Actions",
      shortcut: "⇧⌘E",
      action: () => { onClose(); onExportPNG(); },
    },
    {
      id: "invite-user",
      label: "Copy invite link",
      description: "Share this room with others",
      icon: <Link size={16} strokeWidth={1.5} />,
      group: "Actions",
      action: () => {
        navigator.clipboard.writeText(window.location.href);
        onClose();
      },
    },
    {
      id: "toggle-theme",
      label: dark ? "Switch to light mode" : "Switch to dark mode",
      description: "Toggle the canvas theme",
      icon: dark ? <Sun size={16} strokeWidth={1.5} /> : <Moon size={16} strokeWidth={1.5} />,
      group: "View",
      action: () => { toggleTheme(); onClose(); },
    },
    {
      id: "zoom-in",
      label: "Zoom in",
      icon: <ZoomIn size={16} strokeWidth={1.5} />,
      group: "View",
      shortcut: "Ctrl++",
      action: () => { onClose(); onZoomIn(); },
    },
    {
      id: "zoom-out",
      label: "Zoom out",
      icon: <ZoomOut size={16} strokeWidth={1.5} />,
      group: "View",
      shortcut: "Ctrl+-",
      action: () => { onClose(); onZoomOut(); },
    },
    {
      id: "fit-screen",
      label: "Fit to screen",
      description: "Fit all shapes into view",
      icon: <Maximize2 size={16} strokeWidth={1.5} />,
      group: "View",
      shortcut: "Ctrl+Shift+H",
      action: () => { onClose(); onFitToScreen(); },
    },
    {
      id: "undo",
      label: "Undo",
      icon: <Undo2 size={16} strokeWidth={1.5} />,
      group: "History",
      shortcut: "Ctrl+Z",
      action: () => { onClose(); onUndo(); },
    },
    {
      id: "redo",
      label: "Redo",
      icon: <Redo2 size={16} strokeWidth={1.5} />,
      group: "History",
      shortcut: "Ctrl+Y",
      action: () => { onClose(); onRedo(); },
    },
    {
      id: "lock-canvas",
      label: isLocked ? "Unlock canvas" : "Lock canvas",
      description: isLocked ? "Allow all users to draw" : "Make canvas read-only for non-admins",
      icon: isLocked ? <Unlock size={16} strokeWidth={1.5} /> : <Lock size={16} strokeWidth={1.5} />,
      group: "Admin",
      adminOnly: true,
      action: () => { onClose(); onToggleLock(); },
    },
    {
      id: "go-home",
      label: "Go to home",
      description: "Return to the landing page",
      icon: <Home size={16} strokeWidth={1.5} />,
      group: "Navigation",
      action: () => { onClose(); router.push("/"); },
    },
  ];

  const filtered = commands.filter((cmd) => {
    if (cmd.adminOnly && !isAdmin) return false;
    const q = query.toLowerCase();
    return (
      cmd.label.toLowerCase().includes(q) ||
      (cmd.description ?? "").toLowerCase().includes(q) ||
      cmd.group.toLowerCase().includes(q)
    );
  });

  const groups = Array.from(new Set(filtered.map((c) => c.group)));

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        filtered[activeIndex]?.action();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, filtered, activeIndex, onClose]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-active="true"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!isOpen) return null;

  let globalIndex = 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh] bg-black/70 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg draft-surface rounded-2xl overflow-hidden">
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
          <Search size={16} strokeWidth={1.5} className="text-[#7a8296] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search commands"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[#eef0f5] placeholder-[#7a8296] outline-none"
          />
          <kbd className="draft-keycap text-xs px-1.5 py-0.5">
            Esc
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-96 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[#7a8296] text-sm">
              No commands found
            </div>
          ) : (
            groups.map((group) => {
              const groupCommands = filtered.filter((c) => c.group === group);
              return (
                <div key={group} className="mt-2 first:mt-0">
                  <p className="px-4 py-1.5 text-xs font-medium text-[#7a8296]">
                    {group}
                  </p>
                  {groupCommands.map((cmd) => {
                    const itemIndex = globalIndex++;
                    const isActive = itemIndex === activeIndex;
                    return (
                      <button
                        key={cmd.id}
                        data-active={isActive}
                        onMouseEnter={() => setActiveIndex(itemIndex)}
                        onClick={cmd.action}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                          isActive ? "bg-[#191e38]" : "hover:bg-white/[0.04]"
                        }`}
                      >
                        <span
                          className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                            isActive
                              ? "bg-[#ffd84d] border-[#ffd84d] text-[#14183a]"
                              : "bg-[#191e38] border-white/[0.12] text-[#a6adc2]"
                          }`}
                        >
                          {cmd.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-medium ${isActive ? "text-[#f2efe9]" : "text-[#a6adc2]"}`}>
                            {cmd.label}
                          </p>
                          {cmd.description && (
                            <p className="text-xs text-[#727a94] truncate">{cmd.description}</p>
                          )}
                        </div>
                        {cmd.shortcut && (
                          <kbd className="draft-keycap text-xs px-1.5 py-0.5 shrink-0">
                            {cmd.shortcut}
                          </kbd>
                        )}
                        {isActive && (
                          <kbd className="text-xs font-mono bg-[#ffd84d]/15 text-[#ffd84d] border border-[#ffd84d]/40 px-1.5 py-0.5 rounded shrink-0">
                            ↵
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer hint */}
        <div className="border-t border-white/[0.08] bg-[#07080d] px-4 py-2.5 flex items-center gap-4 text-xs text-[#7a8296]">
          <span className="flex items-center gap-1.5">
            <kbd className="draft-keycap px-1.5 py-0.5">↑↓</kbd>
            <span>Navigate</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="draft-keycap px-1.5 py-0.5">↵</kbd>
            <span>Select</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="draft-keycap px-1.5 py-0.5">Esc</kbd>
            <span>Close</span>
          </span>
        </div>
      </div>
    </div>
  );
}
