"use client";

import { HTTP_BACKEND, WS_URL } from "@/config";
import { useEffect, useRef, useState } from "react";
import { Canvas } from "./Canvas";
import { useRouter } from "next/navigation";
import { PencilLine, RefreshCw, ArrowLeft, WifiOff, AlertTriangle } from "lucide-react";
import { getExistingShapes } from "@/draw/http";
import type { Shape } from "@/draw/Game";

/** Decode a JWT payload without verifying signature (client-side only) */
function decodeJwt(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    if (!part) return {};
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

interface RoomInfo {
  id: number;
  slug: string;
  adminId: string;
  isLocked: boolean;
}

type ConnectionState =
  | { status: "connecting"; isSlow: boolean }
  | { status: "connected" }
  | { status: "reconnecting" }
  | { status: "error"; message: string };

export function RoomCanvas({ roomId }: { roomId: string }) {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [conn, setConn] = useState<ConnectionState>({ status: "connecting", isSlow: false });
  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("User");
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [initialMemberRoles, setInitialMemberRoles] = useState<Record<string, "editor" | "viewer">>({});
  const initialShapesPromiseRef = useRef<Promise<Shape[]> | null>(null);
  const router = useRouter();

  const [connectAttempt, setConnectAttempt] = useState(0);

  useEffect(() => {
    if (!roomId || Number.isNaN(Number(roomId))) {
      console.error("Invalid roomId received by RoomCanvas:", roomId);
      setConn({ status: "error", message: "Invalid room id. Please rejoin the room from the home page." });
      return;
    }

    initialShapesPromiseRef.current = getExistingShapes(roomId);

    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/signin");
      return;
    }

    const payload = decodeJwt(token);
    const resolvedUserId = typeof payload.userId === "string" ? payload.userId : String(payload.userId ?? "");
    setUserId(resolvedUserId);

    const storedName = localStorage.getItem("userName") || localStorage.getItem("userEmail") || "";
    const displayName = storedName
      ? storedName.split("@")[0]!.replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim() || "User"
      : "User";
    setUserName(displayName);

    const roomController = new AbortController();
    const roomTimeout = setTimeout(() => roomController.abort(), 8000);
    fetch(`${HTTP_BACKEND}/room/by-id/${roomId}`, { signal: roomController.signal })
      .then((r) => r.json())
      .then((data) => {
        if (data.room) setRoomInfo(data.room);
      })
      .catch(() => {})
      .finally(() => clearTimeout(roomTimeout));

    const membersController = new AbortController();
    const membersTimeout = setTimeout(() => membersController.abort(), 8000);
    fetch(`${HTTP_BACKEND}/room/${roomId}/members`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: membersController.signal,
    })
      .then((r) => {
        if (r.status === 403) {
          localStorage.removeItem("token");
          setConn({ status: "error", message: "Session expired. Please log in again." });
          router.push("/signin");
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (data && Array.isArray(data.members)) {
          const roles: Record<string, "editor" | "viewer"> = {};
          data.members.forEach((m: { userId: string; role: "editor" | "viewer" }) => {
            roles[m.userId] = m.role;
          });
          setInitialMemberRoles(roles);
        }
      })
      .catch(() => {})
      .finally(() => clearTimeout(membersTimeout));

    const slowTimer = setTimeout(() => {
      setConn((prev) => (prev.status === "connecting" ? { status: "connecting", isSlow: true } : prev));
    }, 7000);

    let activeSocket: WebSocket | null = null;
    let reconnectTimeoutId: NodeJS.Timeout | null = null;
    let reconnectDelay = 1000;
    const maxReconnectDelay = 12000;
    let isCleanedUp = false;

    function connect() {
      if (isCleanedUp) return;

      try {
        const ws = new WebSocket(`${WS_URL}?token=${token}`);
        activeSocket = ws;

        ws.onopen = () => {
          if (isCleanedUp) {
            ws.close();
            return;
          }
          clearTimeout(slowTimer);
          setConn({ status: "connected" });
          setSocket(ws);
          reconnectDelay = 1000;
        };

        ws.onmessage = (event) => {
          if (isCleanedUp) return;
          try {
            const data = JSON.parse(event.data);
            if (data.type === "error" && typeof data.message === "string") {
              setConn({ status: "error", message: data.message });
            }
            if (data.type === "room_locked") {
              setRoomInfo((prev) => (prev ? { ...prev, isLocked: true } : prev));
            }
            if (data.type === "room_unlocked") {
              setRoomInfo((prev) => (prev ? { ...prev, isLocked: false } : prev));
            }
          } catch (error) {
            console.error("Failed to parse websocket message:", error);
          }
        };

        ws.onerror = () => {
          if (isCleanedUp) return;
          setConn({ status: "reconnecting" });
        };

        ws.onclose = (event) => {
          if (isCleanedUp) return;
          setConn({ status: "reconnecting" });

          if (event.code === 1008) {
            isCleanedUp = true;
            if (reconnectTimeoutId) clearTimeout(reconnectTimeoutId);
            setConn({ status: "error", message: "Unauthorized session. Please log in again." });
            localStorage.removeItem("token");
            router.push("/signin");
            return;
          }

          reconnectTimeoutId = setTimeout(() => {
            connect();
          }, reconnectDelay);

          reconnectDelay = Math.min(reconnectDelay * 1.5, maxReconnectDelay);
        };
      } catch {
        setConn({ status: "error", message: "Failed to initiate WebSocket connection." });
      }
    }

    connect();

    return () => {
      isCleanedUp = true;
      clearTimeout(slowTimer);
      if (reconnectTimeoutId) {
        clearTimeout(reconnectTimeoutId);
      }
      if (activeSocket) {
        activeSocket.close();
      }
    };
  }, [roomId, router, connectAttempt]);

  if (!socket) {
    return (
      <div className="w-screen h-screen flex justify-center items-center bg-[#0a0b0f] text-[#f2efe9] font-sans relative overflow-hidden select-none px-4">
        <div className="absolute inset-0 draft-grid opacity-70 pointer-events-none" />

        <div className="relative w-full max-w-md p-6 sm:p-8 draft-surface rounded-2xl flex flex-col items-center gap-5 text-center">
          <div className="w-10 h-10 rounded-lg bg-[#3b76f6] flex items-center justify-center">
            <PencilLine size={18} strokeWidth={1.75} className="text-white" />
          </div>

          <div>
            <h1 className="font-serif text-3xl font-normal text-[#f2efe9] tracking-tight">
              Joining room #{roomId}
            </h1>
            <p className="text-sm text-[#9ea4b3] mt-1.5">
              {(conn.status === "error" ? conn.message : "") || "Connecting to collaboration server"}
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-medium text-[#9ea4b3] bg-[#181b24] border border-white/[0.08] px-4 py-2 rounded-lg">
            <div className="w-3.5 h-3.5 border-2 border-[#7eb0ff] border-t-transparent rounded-full animate-spin" />
            <span>Establishing live channel</span>
          </div>

          {conn.status === "connecting" && conn.isSlow && (
            <div className="w-full bg-[#181b24] border border-white/[0.08] p-3.5 rounded-xl text-left flex items-start gap-2.5 text-xs text-[#9ea4b3]">
              <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5 text-[#d99b26]" />
              <div>
                <p className="font-medium text-[#f2efe9]">Server is waking up</p>
                <p className="text-xs text-[#9ea4b3] mt-1 leading-5">
                  Hosted free-tier servers spin down when idle. First connection can take 20 to 30 seconds.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1 w-full">
            <button
              onClick={() => router.push("/")}
              className="draft-control flex-1 h-10 flex items-center justify-center gap-2 px-3 bg-[#181b24] hover:bg-[#222633] border border-white/[0.08] text-[#f2efe9] text-sm font-medium cursor-pointer"
            >
              <ArrowLeft size={16} strokeWidth={1.5} />
              <span>Back</span>
            </button>
            <button
              onClick={() => setConnectAttempt((prev) => prev + 1)}
              className="draft-control flex-1 h-10 flex items-center justify-center gap-2 px-3 bg-[#3b76f6] hover:bg-[#4d85f8] text-white text-sm font-medium cursor-pointer"
            >
              <RefreshCw size={16} strokeWidth={1.5} />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = !!roomInfo && roomInfo.adminId === userId;
  const isLocked = roomInfo?.isLocked ?? false;
  const roomName = roomInfo?.slug ?? `Room #${roomId}`;

  return (
    <div className="relative w-full h-full">
      {conn.status === "reconnecting" && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-lg bg-[#11141c] border border-[#d99b26]/40 text-[#eef0f5] font-medium text-xs">
          <WifiOff size={14} strokeWidth={1.5} className="text-[#d99b26]" />
          <span>Reconnecting to room — canvas remains editable</span>
        </div>
      )}

      <Canvas
        roomId={roomId}
        socket={socket}
        userId={userId}
        userName={userName}
        isAdmin={isAdmin}
        isLocked={isLocked}
        roomName={roomName}
        initialMemberRoles={initialMemberRoles}
        initialShapes={initialShapesPromiseRef.current || undefined}
      />
    </div>
  );
}
