"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  Users,
  Crown,
  Lock,
  Unlock,
  UserX,
  Eye,
  Pencil,
  ChevronDown,
  ChevronUp,
  Hand,
} from "lucide-react";

export interface PresenceMember {
  userId: string;
  name: string;
}

interface CollaborationPanelProps {
  roomId: string;
  roomName: string;
  currentUserId: string;
  isAdmin: boolean;
  isLocked: boolean;
  members: PresenceMember[];
  /** Last known cursor position per userId (screen coords) */
  cursorPositions: Map<string, { x: number; y: number }>;
  onFollowUser: (userId: string) => void;
  onKickUser: (userId: string) => void;
  onToggleLock: () => void;
  onSetRole: (userId: string, role: "editor" | "viewer") => void;
  memberRoles: Record<string, "editor" | "viewer">;
  pendingRequests?: Array<{ requesterId: string; requesterName: string }>;
  onGrantPermission?: (requesterId: string) => void;
  onDeclinePermission?: (requesterId: string) => void;
  onSendPermissionRequest?: () => void;
  hasRequestedPermission?: boolean;
}

const AVATAR_TONES = [
  "bg-[#264b8a]",
  "bg-[#285e54]",
  "bg-[#6b532c]",
  "bg-[#495066]",
  "bg-[#3c5a78]",
];

function getAvatarTone(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = userId.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]!;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export const CollaborationPanel = memo(function CollaborationPanel({
  roomName,
  currentUserId,
  isAdmin,
  isLocked,
  members,
  cursorPositions,
  onFollowUser,
  onKickUser,
  onToggleLock,
  onSetRole,
  memberRoles,
  pendingRequests = [],
  onGrantPermission,
  onDeclinePermission,
  onSendPermissionRequest,
  hasRequestedPermission = false,
}: CollaborationPanelProps) {
  const [expanded, setExpanded] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const myRole = memberRoles[currentUserId] ?? "editor";

  return (
    <div className="fixed top-[4.5rem] sm:top-4 right-2 sm:right-4 z-50 w-72 max-w-[calc(100vw-1rem)]">
      <div className="draft-surface rounded-2xl overflow-hidden">
        {/* Top bar */}
        <button
          type="button"
          className="w-full flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-white/[0.05] transition-colors text-left"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#ffd84d] flex items-center justify-center shrink-0 shadow-[2px_2px_0_rgba(3,5,16,0.65)]">
              <Users size={16} strokeWidth={1.75} className="text-[#14183a]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#f2efe9] leading-tight truncate max-w-[140px]">
                {roomName}
              </p>
              <p className="text-xs text-[#727a94] tabular-nums">
                {members.length} {members.length === 1 ? "member" : "members"} online
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isLocked && (
              <span className="bg-[#e5484d]/15 border border-[#e5484d]/30 text-[#e5484d] text-xs font-medium px-2 py-0.5 rounded-md">
                Locked
              </span>
            )}
            {expanded ? (
              <ChevronUp size={16} strokeWidth={1.5} className="text-[#7a8296]" />
            ) : (
              <ChevronDown size={16} strokeWidth={1.5} className="text-[#7a8296]" />
            )}
          </div>
        </button>

        {/* Pending Permission Requests Banner for Admin */}
        {isAdmin && expanded && pendingRequests.length > 0 && (
          <div className="border-t border-white/[0.08] bg-[#1a1e28] p-3 space-y-2">
            <div className="flex items-center gap-2 text-[#eef0f5] font-medium text-xs">
              <Hand size={14} strokeWidth={1.5} className="text-[#75a7ff]" />
              <span className="tabular-nums">Permission requests ({pendingRequests.length})</span>
            </div>
            {pendingRequests.map((req) => (
              <div
                key={req.requesterId}
                className="flex items-center justify-between text-xs bg-[#11141c] p-2 rounded-lg border border-white/[0.08]"
              >
                <span className="text-[#eef0f5] font-medium truncate max-w-[100px]">
                  {req.requesterName}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onGrantPermission?.(req.requesterId)}
                    className="bg-[#4cc38a]/15 text-[#4cc38a] border border-[#4cc38a]/30 text-xs font-medium px-2 py-1 rounded-md hover:bg-[#4cc38a]/25 transition-colors cursor-pointer"
                  >
                    Allow
                  </button>
                  <button
                    onClick={() => onDeclinePermission?.(req.requesterId)}
                    className="text-[#7a8296] hover:text-[#eef0f5] text-xs px-1.5 py-1 transition-colors cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Collapsed: avatar strip */}
        {!expanded && (
          <div className="px-4 pb-3 flex items-center gap-1">
            {members.slice(0, 5).map((m) => (
              <button
                key={m.userId}
                title={`Follow ${m.name}`}
                onClick={() => onFollowUser(m.userId)}
                className={`w-7 h-7 rounded-full ${getAvatarTone(m.userId)} flex items-center justify-center text-xs font-medium text-[#eef0f5] border-2 border-[#11141c] hover:brightness-110 transition-[filter] -ml-1 first:ml-0 cursor-pointer`}
              >
                {getInitials(m.name)}
              </button>
            ))}
            {members.length > 5 && (
              <span className="text-xs font-mono tabular-nums text-[#7a8296] ml-1">
                +{members.length - 5}
              </span>
            )}
          </div>
        )}

        {/* Expanded member list */}
        {expanded && (
          <div className="border-t border-white/[0.08] max-h-72 overflow-y-auto" ref={dropdownRef}>
            {members.length === 0 ? (
              <div className="py-6 text-center text-[#7a8296] text-xs">
                No other members online
              </div>
            ) : (
              <div className="p-2 flex flex-col gap-1">
                {members.map((member) => {
                  const isSelf = member.userId === currentUserId;
                  const isAdminMember = member.userId === currentUserId && isAdmin;
                  const role = memberRoles[member.userId] ?? "editor";
                  const hasCursor = cursorPositions.has(member.userId);
                  const showDropdown = openDropdown === member.userId;

                  return (
                    <div
                      key={member.userId}
                      className="px-2 py-2 rounded-lg hover:bg-white/[0.04] transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        {/* Avatar */}
                        <div className="relative shrink-0">
                          <div
                            className={`w-8 h-8 rounded-full ${getAvatarTone(member.userId)} flex items-center justify-center text-xs font-medium text-[#eef0f5]`}
                          >
                            {getInitials(member.name)}
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-[#4cc38a] border-2 border-[#11141c] rounded-full" />
                        </div>

                        {/* Name + role */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-medium text-[#eef0f5] truncate">
                              {member.name}
                              {isSelf && (
                                <span className="text-[#7a8296] font-normal ml-1">(you)</span>
                              )}
                            </span>
                            {isAdminMember && (
                              <Crown size={12} strokeWidth={1.5} className="text-[#a3a9b8] shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {role === "editor" ? (
                              <Pencil size={12} strokeWidth={1.5} className="text-[#75a7ff]" />
                            ) : (
                              <Eye size={12} strokeWidth={1.5} className="text-[#7a8296]" />
                            )}
                            <span
                              className={`text-xs capitalize ${
                                role === "editor" ? "text-[#75a7ff]" : "text-[#7a8296]"
                              }`}
                            >
                              {role}
                            </span>
                          </div>
                        </div>

                        {/* Action buttons */}
                        {!isSelf && (
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {hasCursor && (
                              <button
                                title={`Follow ${member.name}`}
                                onClick={() => onFollowUser(member.userId)}
                                className="text-xs font-medium bg-[#1a1e28] text-[#eef0f5] border border-white/[0.08] px-2 py-1 rounded-md hover:bg-[#232938] transition-colors cursor-pointer"
                              >
                                Follow
                              </button>
                            )}

                            {isAdmin && (
                              <div className="relative">
                                <button
                                  title="Member options"
                                  onClick={() => setOpenDropdown(showDropdown ? null : member.userId)}
                                  className="w-6 h-6 flex items-center justify-center rounded-md bg-[#1a1e28] hover:bg-[#232938] border border-white/[0.08] text-[#a3a9b8] hover:text-[#eef0f5] transition-colors cursor-pointer"
                                >
                                  <ChevronDown size={12} strokeWidth={1.5} />
                                </button>

                                {showDropdown && (
                                  <div className="absolute right-0 top-7 w-40 bg-[#11141c] border border-white/[0.08] rounded-xl z-50 overflow-hidden py-1">
                                    <button
                                      onClick={() => {
                                        onSetRole(member.userId, role === "editor" ? "viewer" : "editor");
                                        setOpenDropdown(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#a3a9b8] hover:text-[#eef0f5] hover:bg-white/[0.04] transition-colors cursor-pointer"
                                    >
                                      {role === "editor" ? (
                                        <Eye size={14} strokeWidth={1.5} />
                                      ) : (
                                        <Pencil size={14} strokeWidth={1.5} />
                                      )}
                                      <span>Make {role === "editor" ? "viewer" : "editor"}</span>
                                    </button>
                                    <div className="border-t border-white/[0.08] my-1" />
                                    <button
                                      onClick={() => {
                                        onKickUser(member.userId);
                                        setOpenDropdown(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#e5484d] hover:bg-[#e5484d]/10 transition-colors cursor-pointer"
                                    >
                                      <UserX size={14} strokeWidth={1.5} />
                                      <span>Remove from room</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Viewer Permission Request Button */}
        {!isAdmin && expanded && (myRole === "viewer" || isLocked) && (
          <div className="border-t border-white/[0.08] p-3">
            <button
              onClick={onSendPermissionRequest}
              disabled={hasRequestedPermission}
              className={`draft-control w-full h-9 flex items-center justify-center gap-2 border text-xs font-medium ${
                hasRequestedPermission
                  ? "bg-[#1a1e28] border-white/[0.08] text-[#7a8296] cursor-not-allowed"
                  : "bg-[#2f6fed] hover:bg-[#3c7cf4] border-transparent text-white cursor-pointer"
              }`}
            >
              <Hand size={14} strokeWidth={1.5} />
              <span>{hasRequestedPermission ? "Permission requested" : "Ask for draw access"}</span>
            </button>
          </div>
        )}

        {/* Admin lock controls */}
        {isAdmin && expanded && (
          <div className="border-t border-white/[0.08] p-3">
            <button
              onClick={onToggleLock}
              className={`draft-control w-full h-9 flex items-center justify-center gap-2 border text-xs font-medium cursor-pointer ${
                isLocked
                  ? "bg-[#e5484d]/15 border-[#e5484d]/30 text-[#e5484d] hover:bg-[#e5484d]/25"
                  : "bg-[#1a1e28] border-white/[0.08] text-[#eef0f5] hover:bg-[#232938]"
              }`}
            >
              {isLocked ? (
                <>
                  <Unlock size={14} strokeWidth={1.5} />
                  <span>Unlock canvas</span>
                </>
              ) : (
                <>
                  <Lock size={14} strokeWidth={1.5} />
                  <span>Lock canvas</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
