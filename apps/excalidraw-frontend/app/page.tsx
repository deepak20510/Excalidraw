"use client";

import React, { useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  PencilLine,
  Share2,
  Layers,
  Move,
  SlidersHorizontal,
  Download,
  Keyboard,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { HTTP_BACKEND } from "@/config";
import { HeroStudioPreview } from "@/components/HeroStudioPreview";

type ErrorResponse = {
  message?: string;
};

type RoomInputState =
  | { phase: "hidden" }
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string };

function subscribeToAuthChange(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === "token") {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

function getAuthSnapshot() {
  if (typeof window === "undefined") {
    return false;
  }

  return Boolean(window.localStorage.getItem("token"));
}

export default function LandingPage() {
  const [year] = useState(() => new Date().getFullYear().toString());
  const [roomInput, setRoomInput] = useState<RoomInputState>({ phase: "hidden" });
  const [roomSlug, setRoomSlug] = useState("");
  const router = useRouter();
  const isLoggedIn = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSnapshot,
    () => false
  );

  const handleStartWhiteboarding = () => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/signin");
    } else {
      setRoomInput({ phase: "idle" });
    }
  };

  const handleJoinOrCreateRoom = async () => {
    const slug = roomSlug.trim();
    if (!slug) return;
    if (slug.length < 3) {
      setRoomInput({
        phase: "error",
        message: "Room name must be at least 3 characters.",
      });
      return;
    }

    const token = localStorage.getItem("token") || "";
    if (!token) {
      router.push("/signin");
      return;
    }

    setRoomInput({ phase: "loading" });
    try {
      const res = await axios.post(
        `${HTTP_BACKEND}/room/resolve`,
        { name: slug },
        { headers: { Authorization: token } }
      );

      if (res.data?.roomId) {
        router.push(`/canvas/${res.data.roomId}`);
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        localStorage.removeItem("token");
        window.dispatchEvent(new StorageEvent("storage", { key: "token" }));
        router.push("/signin");
        return;
      }
      setRoomInput({
        phase: "error",
        message: axios.isAxiosError<ErrorResponse>(err)
          ? err.response?.data?.message || "Failed to join or create the room."
          : "Failed to join or create the room.",
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-[#f2efe9] font-sans selection:bg-[#3b76f6]/30 overflow-x-hidden relative">
      <div className="absolute inset-0 draft-grid opacity-70 pointer-events-none" />

      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#0a0b0f]/95">
        <div className="max-w-7xl mx-auto h-16 px-6 sm:px-8 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 cursor-pointer">
            <div className="w-8 h-8 rounded-lg bg-[#3b76f6] flex items-center justify-center">
              <PencilLine size={16} strokeWidth={1.75} className="text-white" />
            </div>
            <span className="text-lg font-medium tracking-tight text-[#f2efe9]">
              DraftBoard
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-8 text-sm text-[#9ea4b3]">
            <a href="#features" className="hover:text-[#f2efe9] transition-colors">
              Features
            </a>
            <a href="#workspace" className="hover:text-[#f2efe9] transition-colors">
              Studio
            </a>
            <a href="#architecture" className="hover:text-[#f2efe9] transition-colors">
              Architecture
            </a>
          </div>

          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <>
                <button
                  onClick={() => setRoomInput({ phase: "idle" })}
                  className="draft-control h-9 px-4 bg-[#3b76f6] hover:bg-[#4d85f8] text-white text-sm font-medium cursor-pointer"
                >
                  My rooms
                </button>
                <button
                  onClick={() => {
                    localStorage.removeItem("token");
                    window.dispatchEvent(new StorageEvent("storage", { key: "token" }));
                    setRoomInput({ phase: "hidden" });
                  }}
                  className="draft-control h-9 px-3 text-sm text-[#9ea4b3] hover:text-[#f2efe9] hover:bg-white/[0.06] cursor-pointer"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/signin"
                  className="draft-control h-9 px-3 inline-flex items-center text-sm text-[#9ea4b3] hover:text-[#f2efe9]"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="draft-control h-9 px-4 inline-flex items-center bg-[#3b76f6] hover:bg-[#4d85f8] text-white text-sm font-medium"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="relative max-w-7xl mx-auto px-6 sm:px-8 pt-16 sm:pt-20 pb-20 text-left">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono text-[#7eb0ff] mb-5">
              <span className="w-4 h-px bg-[#3b76f6]" />
              <span>Collaborative vector whiteboard</span>
            </div>

            <h1 className="font-serif text-5xl sm:text-7xl font-normal tracking-[-0.025em] text-[#f2efe9] leading-[0.98]">
              Sketch the thinking that becomes shared direction
            </h1>
          </div>

          <div className="max-w-sm lg:pb-1">
            <p className="text-base text-[#9ea4b3] font-normal leading-6">
              Draft diagrams, share a room link, and collaborate live on one infinite RoughJS canvas.
            </p>

            {roomInput.phase === "hidden" && (
              <div className="mt-6 flex flex-wrap gap-3 items-center">
                <button
                  onClick={handleStartWhiteboarding}
                  className="draft-control h-11 px-5 inline-flex items-center justify-center gap-2 bg-[#3b76f6] hover:bg-[#4d85f8] text-white font-medium text-sm cursor-pointer"
                >
                  <span>Launch whiteboard</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </button>
                <a
                  href="#features"
                  className="draft-control h-11 px-5 inline-flex items-center justify-center bg-[#181b24] hover:bg-[#202430] border border-white/[0.08] text-[#f2efe9] font-medium text-sm"
                >
                  Explore features
                </a>
              </div>
            )}
          </div>
        </div>

        {roomInput.phase !== "hidden" && (
          <div className="mt-8 max-w-md p-5 draft-surface rounded-xl">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <label htmlFor="room-slug-input" className="text-xs font-medium text-[#9ea4b3]">
                  Join or create a room
                </label>
                <button
                  type="button"
                  onClick={() => setRoomInput({ phase: "hidden" })}
                  className="text-xs text-[#686f82] hover:text-[#f2efe9] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="room-slug-input"
                  type="text"
                  placeholder="Room name (e.g. system-architecture)"
                  value={roomSlug}
                  onChange={(e) => setRoomSlug(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinOrCreateRoom()}
                  className="w-full h-10 px-3 bg-[#07080c] border border-white/[0.08] focus:border-[#7eb0ff] rounded-lg text-sm placeholder-[#686f82] text-[#f2efe9] outline-none transition-colors"
                />
                <button
                  onClick={handleJoinOrCreateRoom}
                  disabled={roomInput.phase === "loading"}
                  className="draft-control h-10 px-4 inline-flex items-center justify-center bg-[#3b76f6] hover:bg-[#4d85f8] text-white font-medium text-sm whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  {roomInput.phase === "loading" ? "Joining..." : "Enter room"}
                </button>
              </div>
              {roomInput.phase === "error" && (
                <p className="text-[#e5484d] text-xs bg-[#e5484d]/10 border border-[#e5484d]/20 px-3 py-2 rounded-lg">
                  {roomInput.message}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Live Interactive RoughJS Studio */}
        <HeroStudioPreview />
      </header>

      {/* Features Section */}
      <section
        id="features"
        className="max-w-7xl mx-auto px-6 sm:px-8 py-20 border-t border-white/[0.08]"
      >
        <div className="max-w-2xl mb-12">
          <h2 className="font-serif text-4xl sm:text-5xl font-normal tracking-[-0.02em] text-[#f2efe9]">
            Built for fast diagramming
          </h2>
          <p className="mt-3 text-base text-[#9ea4b3] font-normal">
            Everything needed to draw, style, and collaborate in one room.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="draft-surface rounded-xl p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="w-9 h-9 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
                <Share2 size={16} strokeWidth={1.5} />
              </div>
              <h3 className="text-lg font-medium text-[#f2efe9]">
                Real-time room sync
              </h3>
              <p className="mt-2 text-sm text-[#9ea4b3] leading-6">
                Share a room name to draw alongside teammates with live cursor presence, cursor follow, and editor or viewer role controls.
              </p>
            </div>
            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap gap-4 text-xs font-mono text-[#686f82]">
              <span>Live cursors</span>
              <span>Role permissions</span>
              <span>Admin room lock</span>
            </div>
          </div>

          <div className="draft-surface rounded-xl p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="w-9 h-9 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
                <PencilLine size={16} strokeWidth={1.5} />
              </div>
              <h3 className="text-lg font-medium text-[#f2efe9]">
                RoughJS vector engine
              </h3>
              <p className="mt-2 text-sm text-[#9ea4b3] leading-6">
                Sketch rectangles, diamonds, ellipses, arrows, lines, freehand ink, and text with solid, hatch, or cross-hatch fills.
              </p>
            </div>
            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap gap-4 text-xs font-mono text-[#686f82]">
              <span>Solid fill</span>
              <span>Hatch fill</span>
              <span>Cross-hatch fill</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="draft-surface rounded-xl p-5">
            <div className="w-8 h-8 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
              <SlidersHorizontal size={16} strokeWidth={1.5} />
            </div>
            <h3 className="text-sm font-medium text-[#f2efe9]">
              Properties inspector
            </h3>
            <p className="mt-2 text-sm text-[#9ea4b3] leading-5">
              Adjust stroke color, fill, thickness, opacity, and z-order on any selected shape.
            </p>
          </div>

          <div className="draft-surface rounded-xl p-5">
            <div className="w-8 h-8 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
              <Move size={16} strokeWidth={1.5} />
            </div>
            <h3 className="text-sm font-medium text-[#f2efe9]">
              Infinite canvas
            </h3>
            <p className="mt-2 text-sm text-[#9ea4b3] leading-5">
              Pan across an unbounded surface with the Hand tool, wheel zoom, and fit-to-screen.
            </p>
          </div>

          <div className="draft-surface rounded-xl p-5">
            <div className="w-8 h-8 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
              <Keyboard size={16} strokeWidth={1.5} />
            </div>
            <h3 className="text-sm font-medium text-[#f2efe9]">
              Single-key shortcuts
            </h3>
            <p className="mt-2 text-sm text-[#9ea4b3] leading-5">
              Switch tools from the keyboard using V, H, R, D, E, A, L, P, T, and X.
            </p>
          </div>

          <div className="draft-surface rounded-xl p-5">
            <div className="w-8 h-8 rounded-lg bg-[#181b24] border border-white/[0.08] flex items-center justify-center text-[#9ea4b3] mb-4">
              <Download size={16} strokeWidth={1.5} />
            </div>
            <h3 className="text-sm font-medium text-[#f2efe9]">
              PNG export
            </h3>
            <p className="mt-2 text-sm text-[#9ea4b3] leading-5">
              Download any board as a PNG image from the toolbar or command palette.
            </p>
          </div>
        </div>
      </section>

      {/* Architecture Specifications */}
      <section
        id="architecture"
        className="border-t border-white/[0.08] bg-[#07080c]"
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-8 py-12 flex flex-col sm:flex-row gap-6 sm:items-center sm:justify-between text-xs font-mono text-[#686f82]">
          <div className="flex items-center gap-2">
            <Layers size={16} strokeWidth={1.5} className="text-[#9ea4b3]" />
            <span>HTML5 Canvas + RoughJS</span>
          </div>
          <div className="flex items-center gap-2">
            <Share2 size={16} strokeWidth={1.5} className="text-[#9ea4b3]" />
            <span>WebSocket room sync</span>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="draft-keycap px-1.5 py-0.5 text-xs">⌘K</kbd>
            <span>Command palette & keyboard shortcuts</span>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#0a0b0f]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 py-8 flex flex-col sm:flex-row gap-2 items-center justify-between text-xs text-[#686f82]">
          <span>© {year} DraftBoard</span>
          <span>Collaborative vector whiteboard</span>
        </div>
      </footer>
    </div>
  );
}
