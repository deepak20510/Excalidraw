import { memo, useCallback, useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Circle,
  Diamond,
  Download,
  Eraser,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  RectangleHorizontalIcon,
  Redo2,
  Type,
  Undo2,
  Lock,
  Palette,
  Check,
} from "lucide-react";
import { Game, Shape } from "@/draw/Game";
import {
  CANVAS_THEMES,
  CANVAS_THEME_STORAGE_KEY,
  getCanvasTheme,
  type CanvasThemeId,
} from "@/draw/themes";
import { CollaborationPanel, PresenceMember } from "./CollaborationPanel";
import { CommandPalette } from "./CommandPalette";
import { HTTP_BACKEND } from "@/config";
import { useRouter } from "next/navigation";

type UserPermission =
  | 'admin'
  | 'editor'
  | 'viewer'
  | 'viewer_requested'
  | 'locked_viewer';

export type Tool =
  | "select"
  | "hand"
  | "rect"
  | "diamond"
  | "circle"
  | "arrow"
  | "line"
  | "pencil"
  | "text"
  | "eraser";

export function Canvas({
  roomId,
  socket,
  onReady,
  userId,
  userName,
  isAdmin = false,
  isLocked: initialIsLocked = false,
  roomName = "",
  initialMemberRoles = {},
  initialShapes,
}: {
  socket: WebSocket | null;
  roomId: string;
  onReady?: () => void;
  userId?: string;
  userName?: string;
  isAdmin?: boolean;
  isLocked?: boolean;
  roomName?: string;
  initialMemberRoles?: Record<string, "editor" | "viewer">;
  initialShapes?: Shape[] | Promise<Shape[]>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game>();
  const [selectedTool, setSelectedTool] = useState<Tool>("rect");
  const [selectedShape, setSelectedShape] = useState<Shape | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [isLocked, setIsLocked] = useState(initialIsLocked);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [themeId, setThemeId] = useState<CanvasThemeId>("default");
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const activeTheme = getCanvasTheme(themeId);

  // Collaboration Panel & Role state
  const [presenceMembers, setPresenceMembers] = useState<PresenceMember[]>([]);
  const [memberRoles, setMemberRoles] = useState<Record<string, "editor" | "viewer">>(initialMemberRoles);
  const [cursorPositions, setCursorPositions] = useState<Map<string, { x: number; y: number }>>(new Map());
  const [pendingRequests, setPendingRequests] = useState<Array<{ requesterId: string; requesterName: string }>>([]);
  const [hasRequestedPermission, setHasRequestedPermission] = useState(false);

  const router = useRouter();

  // Keep initialMemberRoles in sync when passed
  useEffect(() => {
    if (Object.keys(initialMemberRoles).length > 0) {
      setMemberRoles((prev) => ({ ...initialMemberRoles, ...prev }));
    }
  }, [initialMemberRoles]);

  // Keep isLocked in sync with prop changes (from parent RoomCanvas)
  useEffect(() => {
    setIsLocked(initialIsLocked);
  }, [initialIsLocked]);

  useEffect(() => {
    game?.setTool(selectedTool);
  }, [selectedTool, game]);

  // Hydrate saved canvas theme from localStorage on mount
  useEffect(() => {
    const saved = window.localStorage.getItem(CANVAS_THEME_STORAGE_KEY);
    if (saved) {
      setThemeId(getCanvasTheme(saved).id);
    }
  }, []);

  // Apply active theme to Game instance
  useEffect(() => {
    game?.setTheme(activeTheme);
  }, [game, activeTheme]);

  // Close theme menu on outside click
  useEffect(() => {
    if (!isThemeMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isThemeMenuOpen]);

  const handleSelectTheme = useCallback((nextId: CanvasThemeId) => {
    setThemeId(nextId);
    window.localStorage.setItem(CANVAS_THEME_STORAGE_KEY, nextId);
    setIsThemeMenuOpen(false);
  }, []);

  // Handle socket updates (e.g. on reconnect) without recreating game instance
  useEffect(() => {
    if (game && socket) {
      game.updateSocket(socket);
    }
  }, [game, socket]);

  useEffect(() => {
    if (canvasRef.current) {
      const g = new Game(
        canvasRef.current,
        roomId,
        socket,
        userId ?? "",
        userName ?? "User",
        initialShapes,
        overlayCanvasRef.current,
      );
      setGame(g);

      const handleResize = () => {
        if (canvasRef.current && overlayCanvasRef.current) {
          canvasRef.current.width = window.innerWidth;
          canvasRef.current.height = window.innerHeight;
          overlayCanvasRef.current.width = window.innerWidth;
          overlayCanvasRef.current.height = window.innerHeight;
          g.updateCanvasRect();
          g.requestRender();
          g.requestOverlayRender();
        }
      };
      window.addEventListener("resize", handleResize);

      if (minimapRef.current) {
        g.registerMinimap(minimapRef.current);
      }

      g.initPromise.then(() => {
        onReady?.();
      });

      return () => {
        window.removeEventListener("resize", handleResize);
        g.destroy();
      };
    }
  }, [canvasRef, roomId, userId, userName, onReady]);

  useEffect(() => {
    if (game) {
      game.onSelectionChange = (shape) => {
        setSelectedShape(shape ? { ...shape } : null);
      };
      game.onZoomChange = (scale) => {
        setZoomLevel(Math.round(scale * 100));
      };
      game.onToolChange = (tool) => {
        setSelectedTool(tool);
      };
    }
  }, [game]);

  // Track remote cursors from Game for "follow" feature (guarded to avoid unneeded state updates)
  useEffect(() => {
    if (!game) return;
    const interval = setInterval(() => {
      const cursors = game.getRemoteCursors();
      if (cursors.size === 0) {
        setCursorPositions((prev) => (prev.size === 0 ? prev : new Map()));
        return;
      }
      setCursorPositions((prev) => {
        let changed = prev.size !== cursors.size;
        if (!changed) {
          cursors.forEach((c, uid) => {
            const p = prev.get(uid);
            if (!p || p.x !== c.x || p.y !== c.y) {
              changed = true;
            }
          });
        }
        if (!changed) return prev;
        const newPositions = new Map<string, { x: number; y: number }>();
        cursors.forEach((cursor, uid) => {
          newPositions.set(uid, { x: cursor.x, y: cursor.y });
        });
        return newPositions;
      });
    }, 500);
    return () => clearInterval(interval);
  }, [game]);

  // WS message handler for presence, room_locked, kicked, role_updated, permission_requested
  useEffect(() => {
    if (!socket) return;

    function handleMessage(event: MessageEvent) {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "presence_update") {
          const members: PresenceMember[] = data.members ?? [];
          setPresenceMembers(members);
        }

        if (data.type === "room_locked") {
          setIsLocked(true);
        }

        if (data.type === "room_unlocked") {
          setIsLocked(false);
        }

        if (data.type === "kicked") {
          router.push("/");
        }

        if (data.type === "role_updated") {
          setMemberRoles((prev) => ({
            ...prev,
            [data.targetUserId]: data.role,
          }));
          if (data.targetUserId === userId && data.role === "editor") {
            setHasRequestedPermission(false);
          }
        }

        if (data.type === "permission_requested") {
          if (isAdmin && data.requesterId && data.requesterName) {
            setPendingRequests((prev) => [
              ...prev.filter((r) => r.requesterId !== data.requesterId),
              { requesterId: data.requesterId, requesterName: data.requesterName },
            ]);
          }
        }
      } catch (_e) {
        // ignore parse errors
      }
    }

    const sendJoinRoom = () => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "join_room", roomId }));
      }
    };

    socket.addEventListener("message", handleMessage);
    socket.addEventListener("open", sendJoinRoom);

    // Join room immediately after setting up listener to ensure initial presence_update is captured
    if (socket.readyState === WebSocket.OPEN) {
      sendJoinRoom();
    }

    return () => {
      socket.removeEventListener("message", handleMessage);
      socket.removeEventListener("open", sendJoinRoom);
    };
  }, [socket, roomId, userId, isAdmin, router]);

  // Global Ctrl+K listener for Command Palette
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Collaboration Panel action handlers
  const handleFollowUser = useCallback((targetUserId: string) => {
    const pos = cursorPositions.get(targetUserId);
    if (pos && game) {
      game.panToScreenPosition(pos.x, pos.y);
    }
  }, [cursorPositions, game]);

  const handleKickUser = useCallback((targetUserId: string) => {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "kick_user", roomId, targetUserId }));
    }
    const token = localStorage.getItem("token");
    if (token) {
      fetch(`${HTTP_BACKEND}/room/${roomId}/members/${targetUserId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [socket, roomId]);

  const handleToggleLock = useCallback(() => {
    const newLockState = !isLocked;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "lock_room", roomId, isLocked: newLockState }));
    }
    const token = localStorage.getItem("token");
    if (token) {
      fetch(`${HTTP_BACKEND}/room/${roomId}/lock`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setIsLocked(newLockState);
  }, [isLocked, socket, roomId]);

  const handleSetRole = useCallback((targetUserId: string, role: "editor" | "viewer") => {
    setMemberRoles((prev) => ({ ...prev, [targetUserId]: role }));
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "set_role", roomId, targetUserId, role }));
    }
    const token = localStorage.getItem("token");
    if (token) {
      fetch(`${HTTP_BACKEND}/room/${roomId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId: targetUserId, role }),
      }).catch(() => {});
    }
  }, [socket, roomId]);

  const handleGrantPermission = useCallback((requesterId: string) => {
    handleSetRole(requesterId, "editor");
    setPendingRequests((prev) => prev.filter((r) => r.requesterId !== requesterId));
  }, [handleSetRole]);

  const handleDeclinePermission = useCallback((requesterId: string) => {
    setPendingRequests((prev) => prev.filter((r) => r.requesterId !== requesterId));
  }, []);

  const handleSendPermissionRequest = useCallback(() => {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "request_permission", roomId }));
      setHasRequestedPermission(true);
    }
  }, [socket, roomId]);

  const handleCreateRoom = useCallback(() => {
    router.push("/");
  }, [router]);

  // Determine current user's role and whether they can draw
  const permission: UserPermission = (() => {
    if (isAdmin) return 'admin';
    if (isLocked) return 'locked_viewer';
    const role = memberRoles[userId ?? ''] ?? 'editor';
    if (role === 'editor') return 'editor';
    return hasRequestedPermission ? 'viewer_requested' : 'viewer';
  })();
  const canDraw = permission === 'admin' || permission === 'editor';

  return (
    <div
      className="h-screen w-screen overflow-hidden relative select-none font-sans"
      style={{ backgroundColor: activeTheme.canvasBg }}
    >
      {/* Base Layer: Committed RoughJS Shapes & Canvas Background */}
      <canvas
        ref={canvasRef}
        width={typeof window !== "undefined" ? window.innerWidth : 1280}
        height={typeof window !== "undefined" ? window.innerHeight : 720}
        className="absolute inset-0 block w-full h-full touch-none"
      />
      {/* Top Layer: 60+ FPS Scratchpad Overlay for Previews & Remote Cursors */}
      <canvas
        ref={overlayCanvasRef}
        width={typeof window !== "undefined" ? window.innerWidth : 1280}
        height={typeof window !== "undefined" ? window.innerHeight : 720}
        className="absolute inset-0 block w-full h-full pointer-events-none touch-none"
      />

      {/* View-Only / Locked overlay banner */}
      {!canDraw && (
        <div className="fixed bottom-16 sm:bottom-auto sm:top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 sm:gap-3 draft-surface border-[#e5484d]/40 text-[#f2efe9] text-xs font-medium px-3.5 sm:px-4 py-2 rounded-xl max-w-[calc(100vw-1rem)]">
          <Lock size={14} strokeWidth={1.5} className="text-[#e5484d] shrink-0" />
          <span className="truncate">
            {permission === "locked_viewer"
              ? "Canvas is locked — read-only"
              : "Viewer mode"}
          </span>
          {!isAdmin && (
            <button
              onClick={handleSendPermissionRequest}
              disabled={permission === "viewer_requested"}
              className="draft-control bg-[#ffd84d] hover:bg-[#ffe170] text-[#14183a] text-xs px-2.5 py-1 rounded-lg font-medium disabled:opacity-50 cursor-pointer shrink-0"
            >
              {permission === "viewer_requested" ? "Pending" : "Ask access"}
            </button>
          )}
        </div>
      )}

      {/* Floating Center-Top Toolbar */}
      <Topbar
        setSelectedTool={setSelectedTool}
        selectedTool={selectedTool}
        game={game}
        canDraw={canDraw}
      />

      {/* Zoom & Theme Controls */}
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2">
        <ZoomControls
          zoomLevel={zoomLevel}
          onZoomIn={() => game?.zoomIn()}
          onZoomOut={() => game?.zoomOut()}
          onResetZoom={() => game?.resetZoom()}
          onFitToScreen={() => game?.fitToScreen()}
        />

        <div className="relative" ref={themeMenuRef}>
          <button
            type="button"
            title="Canvas theme"
            onClick={() => setIsThemeMenuOpen((v) => !v)}
            className="draft-surface draft-control h-10 px-3 flex items-center gap-2 text-xs font-medium text-[#f2efe9] hover:border-white/25 cursor-pointer"
          >
            <Palette size={14} strokeWidth={1.5} className="text-[#ffd84d]" />
            <span className="hidden sm:inline">{activeTheme.name}</span>
          </button>

          {isThemeMenuOpen && (
            <div className="absolute bottom-12 left-0 w-52 draft-surface rounded-2xl p-1.5 z-50">
              <p className="px-2.5 py-1.5 text-xs font-medium text-[#727a94]">
                Canvas theme
              </p>
              <div className="flex flex-col gap-0.5">
                {CANVAS_THEMES.map((t) => {
                  const selected = t.id === activeTheme.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTheme(t.id)}
                      className={`draft-control w-full flex items-center justify-between px-2.5 py-2 text-xs text-left cursor-pointer ${
                        selected
                          ? "bg-[#ffd84d] text-[#14183a] font-medium"
                          : "text-[#a6adc2] hover:text-[#f2efe9] hover:bg-white/[0.06]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: t.canvasBg }}
                        />
                        <span>{t.name}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: t.defaultStroke }}
                        />
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: t.strokePresets[7] ?? t.defaultStroke }}
                        />
                        {selected && <Check size={12} strokeWidth={2} className="ml-1" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Minimap */}
      <div className="hidden sm:block fixed bottom-4 right-4 z-40 rounded-2xl overflow-hidden draft-surface hover:border-white/[0.24]">
        <canvas
          ref={minimapRef}
          width={200}
          height={140}
          className="cursor-crosshair block"
        />
      </div>

      {/* Collaboration Panel (Top-Right) */}
      <CollaborationPanel
        roomId={roomId}
        roomName={roomName || `Room #${roomId}`}
        currentUserId={userId ?? ""}
        isAdmin={isAdmin}
        isLocked={isLocked}
        members={presenceMembers}
        cursorPositions={cursorPositions}
        onFollowUser={handleFollowUser}
        onKickUser={handleKickUser}
        onToggleLock={handleToggleLock}
        onSetRole={handleSetRole}
        memberRoles={memberRoles}
        pendingRequests={pendingRequests}
        onGrantPermission={handleGrantPermission}
        onDeclinePermission={handleDeclinePermission}
        onSendPermissionRequest={handleSendPermissionRequest}
        hasRequestedPermission={hasRequestedPermission}
      />

      {/* Command Palette */}
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        isAdmin={isAdmin}
        isLocked={isLocked}
        roomId={roomId}
        currentThemeId={themeId}
        onSelectTheme={handleSelectTheme}
        onExportPNG={() => game?.exportAsPNG()}
        onUndo={() => game?.undo()}
        onRedo={() => game?.redo()}
        onToggleLock={handleToggleLock}
        onZoomIn={() => game?.zoomIn()}
        onZoomOut={() => game?.zoomOut()}
        onFitToScreen={() => game?.fitToScreen()}
        onCreateRoom={handleCreateRoom}
      />

      {/* Properties Panel (bottom sheet on mobile, left dock on sm+) */}
      {selectedShape && canDraw && (
        <div className="fixed bottom-16 left-2 right-2 sm:bottom-auto sm:right-auto sm:left-4 sm:top-20 sm:w-72 max-h-[46dvh] sm:max-h-[calc(100dvh-6rem)] overflow-y-auto draft-surface rounded-2xl p-3.5 sm:p-4 text-[#f2efe9] z-40 flex flex-col gap-3.5 sm:gap-4">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/[0.12] pb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ffd84d]" />
              <h3 className="text-sm font-medium text-[#f2efe9]">
                Shape properties
              </h3>
            </div>
            <span className="text-xs font-mono capitalize bg-[#ffd84d]/15 text-[#ffd84d] border border-[#ffd84d]/30 px-2 py-0.5 rounded-md">
              {selectedShape.type}
            </span>
          </div>

          {/* Stroke Color (10 Swatches + Custom Picker) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#a6adc2]">
              Stroke color
            </span>
            <div className="grid grid-cols-6 gap-2 items-center">
              {activeTheme.strokePresets.map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    game?.updateSelectedShapeStyle({ strokeColor: c })
                  }
                  className={`w-6 h-6 rounded-full border transition-all duration-150 flex items-center justify-center cursor-pointer ${
                    (selectedShape.style?.strokeColor || activeTheme.defaultStroke) === c
                      ? "ring-2 ring-[#ffd84d] ring-offset-2 ring-offset-[#111426] border-white"
                      : "border-white/20 hover:border-white/45"
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
              {/* Custom Color Input */}
              <label
                className="w-6 h-6 rounded-full border border-white/20 bg-[#191e38] hover:border-white/45 cursor-pointer overflow-hidden relative flex items-center justify-center transition-colors"
                title="Custom stroke color"
              >
                <Plus size={12} strokeWidth={1.5} className="text-[#a6adc2] pointer-events-none" />
                <input
                  type="color"
                  value={selectedShape.style?.strokeColor || "#ffffff"}
                  onChange={(e) =>
                    game?.updateSelectedShapeStyle({
                      strokeColor: e.target.value,
                    })
                  }
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Fill Color + Custom Picker */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#a6adc2]">
              Fill color
            </span>
            <div className="grid grid-cols-7 gap-2 items-center">
              {/* Transparent */}
              <button
                onClick={() =>
                  game?.updateSelectedShapeStyle({ fillColor: "transparent" })
                }
                className={`w-6 h-6 rounded-full border relative overflow-hidden transition-all duration-150 cursor-pointer ${
                  (selectedShape.style?.fillColor || "transparent") ===
                  "transparent"
                    ? "ring-2 ring-[#ffd84d] ring-offset-2 ring-offset-[#111426] border-white bg-[#191e38]"
                    : "border-white/20 bg-[#191e38] hover:border-white/45"
                }`}
                title="Transparent fill"
              >
                <div className="absolute inset-0 bg-[#e5484d]/80 w-full h-0.5 top-1/2 -translate-y-1/2 rotate-45" />
              </button>

              {activeTheme.fillPresets.map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    game?.updateSelectedShapeStyle({ fillColor: c })
                  }
                  className={`w-6 h-6 rounded-full border transition-all duration-150 cursor-pointer ${
                    (selectedShape.style?.fillColor || "transparent") === c
                      ? "ring-2 ring-[#ffd84d] ring-offset-2 ring-offset-[#111426] border-white"
                      : "border-white/20 hover:border-white/45"
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}

              {/* Custom Fill Color Input */}
              <label
                className="w-6 h-6 rounded-full border border-white/20 bg-[#191e38] hover:border-white/45 cursor-pointer overflow-hidden relative flex items-center justify-center transition-colors"
                title="Custom fill color"
              >
                <Plus size={12} strokeWidth={1.5} className="text-[#a6adc2] pointer-events-none" />
                <input
                  type="color"
                  value={
                    selectedShape.style?.fillColor &&
                    selectedShape.style.fillColor !== "transparent"
                      ? selectedShape.style.fillColor
                      : "#000000"
                  }
                  onChange={(e) =>
                    game?.updateSelectedShapeStyle({
                      fillColor: e.target.value,
                    })
                  }
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Fill Style (Solid / Hatch / Cross-Hatch) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#a6adc2]">
              Fill style
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Solid", val: "solid" },
                { label: "Hatch", val: "hatch" },
                { label: "Cross-hatch", val: "cross-hatch" },
              ].map((style) => {
                const isSelected =
                  (selectedShape.style?.fillStyle || "solid") === style.val;
                return (
                  <button
                    key={style.val}
                    onClick={() =>
                      game?.updateSelectedShapeStyle({
                        fillStyle: style.val as "solid" | "hatch" | "cross-hatch",
                      })
                    }
                    className={`draft-control py-1.5 text-xs font-medium border cursor-pointer ${
                      isSelected
                        ? "bg-[#ffd84d] border-[#ffd84d] text-[#14183a] shadow-[2px_2px_0_rgba(3,5,16,0.65)]"
                        : "bg-[#191e38] border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] hover:border-white/25"
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stroke Width (Visual line thickness preview) */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-[#a6adc2]">Stroke width</span>
              <span className="text-[#f2efe9] font-mono tabular-nums">
                {selectedShape.style?.strokeWidth ?? 2}px
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Thin", val: 2, heightClass: "h-[2px]" },
                { label: "Normal", val: 4, heightClass: "h-[3px]" },
                { label: "Bold", val: 6, heightClass: "h-[5px]" },
              ].map((w) => {
                const isSelected =
                  (selectedShape.style?.strokeWidth ?? 2) === w.val;
                return (
                  <button
                    key={w.val}
                    title={w.label}
                    aria-label={w.label}
                    onClick={() =>
                      game?.updateSelectedShapeStyle({ strokeWidth: w.val })
                    }
                    className={`draft-control h-8 px-3 flex items-center justify-center border cursor-pointer ${
                      isSelected
                        ? "bg-[#ffd84d] border-[#ffd84d] text-[#14183a] shadow-[2px_2px_0_rgba(3,5,16,0.65)]"
                        : "bg-[#191e38] border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] hover:border-white/25"
                    }`}
                  >
                    <span className={`w-full rounded-full bg-current ${w.heightClass}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stroke Style (Visual line dash preview) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[#a6adc2]">
              Stroke style
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { val: "solid", dash: "" },
                  { val: "dashed", dash: "6 4" },
                  { val: "dotted", dash: "2 4" },
                ] as const
              ).map((s) => {
                const isSelected =
                  (selectedShape.style?.strokeStyle || "solid") === s.val;
                return (
                  <button
                    key={s.val}
                    title={s.val}
                    aria-label={s.val}
                    onClick={() =>
                      game?.updateSelectedShapeStyle({ strokeStyle: s.val })
                    }
                    className={`draft-control h-8 px-3 flex items-center justify-center border cursor-pointer ${
                      isSelected
                        ? "bg-[#ffd84d] border-[#ffd84d] text-[#14183a] shadow-[2px_2px_0_rgba(3,5,16,0.65)]"
                        : "bg-[#191e38] border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] hover:border-white/25"
                    }`}
                  >
                    <svg viewBox="0 0 40 4" className="w-full h-1 overflow-visible">
                      <line
                        x1="0"
                        y1="2"
                        x2="40"
                        y2="2"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeDasharray={s.dash}
                      />
                    </svg>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opacity Slider */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#a6adc2]">Opacity</span>
              <span className="text-[#f2efe9] font-mono tabular-nums">
                {Math.round((selectedShape.style?.opacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={selectedShape.style?.opacity ?? 1}
              onChange={(e) =>
                game?.updateSelectedShapeStyle({
                  opacity: Number(e.target.value),
                })
              }
              className="w-full accent-[#ffd84d] h-1.5 bg-[#191e38] rounded-lg cursor-pointer"
            />
          </div>

          {/* Layer Controls */}
          <div className="flex flex-col gap-2 pt-3 border-t border-white/[0.12]">
            <span className="text-xs font-medium text-[#a6adc2]">
              Layer order
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => game?.bringToFront()}
                className="draft-control flex flex-col items-center justify-center p-2 bg-[#191e38] hover:bg-[#22294a] border border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] text-xs cursor-pointer"
                title="Bring to front"
              >
                <ChevronsUp size={14} strokeWidth={1.5} />
                <span className="mt-1 font-medium">Front</span>
              </button>
              <button
                onClick={() => game?.bringForward()}
                className="draft-control flex flex-col items-center justify-center p-2 bg-[#191e38] hover:bg-[#22294a] border border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] text-xs cursor-pointer"
                title="Bring forward"
              >
                <ArrowUp size={14} strokeWidth={1.5} />
                <span className="mt-1 font-medium">Up</span>
              </button>
              <button
                onClick={() => game?.sendBackward()}
                className="draft-control flex flex-col items-center justify-center p-2 bg-[#191e38] hover:bg-[#22294a] border border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] text-xs cursor-pointer"
                title="Send backward"
              >
                <ArrowDown size={14} strokeWidth={1.5} />
                <span className="mt-1 font-medium">Down</span>
              </button>
              <button
                onClick={() => game?.sendToBack()}
                className="draft-control flex flex-col items-center justify-center p-2 bg-[#191e38] hover:bg-[#22294a] border border-white/[0.12] text-[#a6adc2] hover:text-[#f2efe9] text-xs cursor-pointer"
                title="Send to back"
              >
                <ChevronsDown size={14} strokeWidth={1.5} />
                <span className="mt-1 font-medium">Back</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const Topbar = memo(function Topbar({
  selectedTool,
  setSelectedTool,
  game,
  canDraw,
}: {
  selectedTool: Tool;
  setSelectedTool: (s: Tool) => void;
  game: Game | undefined;
  canDraw: boolean;
}) {
  return (
    <div className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-1rem)]">
      <div className="flex items-center gap-1 p-1.5 rounded-2xl draft-surface overflow-x-auto md:overflow-visible">
        {/* Selection & Pan — always available */}
        <IconButton
          onClick={() => setSelectedTool("select")}
          activated={selectedTool === "select"}
          icon={<MousePointer2 size={16} strokeWidth={1.5} />}
          label="Selection"
          shortcut="V"
        />
        <IconButton
          onClick={() => setSelectedTool("hand")}
          activated={selectedTool === "hand"}
          icon={<Hand size={16} strokeWidth={1.5} />}
          label="Hand (Pan)"
          shortcut="H"
        />

        <div className="w-px h-6 bg-white/[0.08] mx-1" />

        {/* Shapes — disabled when locked */}
        <IconButton
          onClick={() => canDraw && setSelectedTool("rect")}
          activated={selectedTool === "rect"}
          icon={<RectangleHorizontalIcon size={16} strokeWidth={1.5} />}
          label="Rectangle"
          shortcut="R"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("diamond")}
          activated={selectedTool === "diamond"}
          icon={<Diamond size={16} strokeWidth={1.5} />}
          label="Diamond"
          shortcut="D"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("circle")}
          activated={selectedTool === "circle"}
          icon={<Circle size={16} strokeWidth={1.5} />}
          label="Ellipse"
          shortcut="E"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("arrow")}
          activated={selectedTool === "arrow"}
          icon={<ArrowRight size={16} strokeWidth={1.5} />}
          label="Arrow"
          shortcut="A"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("line")}
          activated={selectedTool === "line"}
          icon={<Minus size={16} strokeWidth={1.5} />}
          label="Line"
          shortcut="L"
          disabled={!canDraw}
        />

        <div className="w-px h-6 bg-white/[0.08] mx-1" />

        {/* Freehand, Text & Eraser */}
        <IconButton
          onClick={() => canDraw && setSelectedTool("pencil")}
          activated={selectedTool === "pencil"}
          icon={<Pencil size={16} strokeWidth={1.5} />}
          label="Pencil"
          shortcut="P"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("text")}
          activated={selectedTool === "text"}
          icon={<Type size={16} strokeWidth={1.5} />}
          label="Text"
          shortcut="T"
          disabled={!canDraw}
        />
        <IconButton
          onClick={() => canDraw && setSelectedTool("eraser")}
          activated={selectedTool === "eraser"}
          icon={<Eraser size={16} strokeWidth={1.5} />}
          label="Eraser"
          shortcut="X"
          disabled={!canDraw}
        />

        <div className="w-px h-6 bg-white/[0.08] mx-1" />

        {/* History & Export */}
        <IconButton
          onClick={() => game?.undo()}
          activated={false}
          icon={<Undo2 size={16} strokeWidth={1.5} />}
          label="Undo"
          title="Undo (Ctrl+Z)"
        />
        <IconButton
          onClick={() => game?.redo()}
          activated={false}
          icon={<Redo2 size={16} strokeWidth={1.5} />}
          label="Redo"
          title="Redo (Ctrl+Y)"
        />
        <IconButton
          onClick={() => game?.exportAsPNG()}
          activated={false}
          icon={<Download size={16} strokeWidth={1.5} />}
          label="Export PNG"
        />
      </div>
    </div>
  );
});

const ZoomControls = memo(function ZoomControls({
  zoomLevel,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToScreen,
}: {
  zoomLevel: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToScreen: () => void;
}) {
  return (
    <div className="flex items-center gap-1 p-1 draft-surface rounded-2xl">
      <button
        title="Zoom out"
        onClick={onZoomOut}
        className="draft-control w-8 h-8 flex items-center justify-center text-[#a6adc2] hover:text-[#f2efe9] hover:bg-white/[0.08] cursor-pointer"
      >
        <Minus size={14} strokeWidth={1.5} />
      </button>

      <div className="w-px h-4 bg-white/[0.12] mx-0.5" />

      <button
        title="Reset zoom (100%)"
        onClick={onResetZoom}
        className="draft-control px-2.5 h-8 flex items-center justify-center text-xs font-mono tabular-nums font-medium text-[#f2efe9] hover:bg-white/[0.08] cursor-pointer"
      >
        {zoomLevel}%
      </button>

      <div className="w-px h-4 bg-white/[0.12] mx-0.5" />

      <button
        title="Zoom in"
        onClick={onZoomIn}
        className="draft-control w-8 h-8 flex items-center justify-center text-[#a6adc2] hover:text-[#f2efe9] hover:bg-white/[0.08] cursor-pointer"
      >
        <Plus size={14} strokeWidth={1.5} />
      </button>

      <div className="w-px h-4 bg-white/[0.12] mx-0.5" />

      <button
        title="Fit all shapes to screen"
        onClick={onFitToScreen}
        className="draft-control w-8 h-8 flex items-center justify-center text-[#a6adc2] hover:text-[#f2efe9] hover:bg-white/[0.08] cursor-pointer"
      >
        <Maximize2 size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
});
