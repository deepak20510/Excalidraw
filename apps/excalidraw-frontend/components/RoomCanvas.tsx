"use client";

import { HTTP_BACKEND, WS_URL } from "@/config";
import { useEffect, useState } from "react";
import { Canvas } from "./Canvas";
import { useRouter } from "next/navigation";
import { RefreshCw, ArrowLeft, WifiOff, AlertTriangle } from "lucide-react";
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
  const [initialShapesPromise, setInitialShapesPromise] = useState<Promise<Shape[]> | undefined>(() =>
    roomId && !Number.isNaN(Number(roomId)) ? getExistingShapes(roomId) : undefined
  );
  const [connectAttempt, setConnectAttempt] = useState(0);
  const router = useRouter();

  useEffect(() => {
    if (!roomId || Number.isNaN(Number(roomId))) {
      setConn({ status: "error", message: "Invalid room id. Please rejoin the room from the home page." });
      return;
    }

    setInitialShapesPromise(getExistingShapes(roomId));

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
    }, 3500);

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
          } catch {
            // ignore non-JSON messages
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

  if (!roomId || Number.isNaN(Number(roomId))) {
    return (
      <div className="w-screen h-dvh flex justify-center items-center bg-[#0a0c16] text-[#f2efe9] font-sans px-4">
        <div className="w-full max-w-md p-6 draft-surface rounded-2xl flex flex-col items-center gap-4 text-center">
          <AlertTriangle size={20} className="text-[#d99b26]" />
          <p className="text-sm text-[#a6adc2]">Invalid room id. Please rejoin from the home page.</p>
          <button
            onClick={() => router.push("/")}
            className="draft-control h-10 px-4 flex items-center gap-2 bg-[#ffd84d] text-[#14183a] text-sm font-medium cursor-pointer"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
            <span>Back to home</span>
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = !!roomInfo && roomInfo.adminId === userId;
  const isLocked = roomInfo?.isLocked ?? false;
  const roomName = roomInfo?.slug ?? `Room #${roomId}`;

  return (
    <div className="relative w-full h-dvh overflow-hidden">
      {(conn.status === "reconnecting" || (conn.status === "connecting" && conn.isSlow) || conn.status === "error") && (
        <div className="fixed bottom-16 sm:bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-xl draft-surface text-[#f2efe9] text-xs font-medium max-w-[calc(100vw-2rem)]">
          {conn.status === "error" ? (
            <AlertTriangle size={14} strokeWidth={1.5} className="text-[#e5484d] shrink-0" />
          ) : (
            <WifiOff size={14} strokeWidth={1.5} className="text-[#d99b26] shrink-0" />
          )}
          <span className="truncate">
            {conn.status === "error"
              ? conn.message
              : conn.status === "reconnecting"
              ? "Reconnecting live sync…"
              : "Waking up live sync server…"}
          </span>
          {conn.status === "error" && (
            <button
              onClick={() => setConnectAttempt((prev) => prev + 1)}
              className="draft-control inline-flex items-center gap-1 px-2 py-1 bg-[#ffd84d] text-[#14183a] text-xs font-medium shrink-0 cursor-pointer"
            >
              <RefreshCw size={12} strokeWidth={1.5} />
              <span>Retry</span>
            </button>
          )}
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
        initialShapes={initialShapesPromise}
      />
    </div>
  );
}
