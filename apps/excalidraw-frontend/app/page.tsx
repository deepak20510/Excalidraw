"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { HTTP_BACKEND } from "@/config";
import { LandingPage, type Route } from "@/components/scrawlkit";

type ErrorResponse = {
  message?: string;
};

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
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem("token"));
}

export default function HomePage() {
  const router = useRouter();
  const isLoggedIn = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSnapshot,
    () => false
  );

  useEffect(() => {
    if (!isLoggedIn) return;
    router.prefetch("/canvas/1");
    fetch(`${HTTP_BACKEND}/health`).catch(() => {});
  }, [isLoggedIn, router]);

  const handleNavigate = (route: Route) => {
    router.push(route === "home" ? "/" : `/${route}`);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    window.dispatchEvent(new StorageEvent("storage", { key: "token" }));
  };

  const handleOpenRoom = async (slug: string) => {
    const token = localStorage.getItem("token") || "";
    if (!token) {
      router.push("/signin");
      return;
    }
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
      throw new Error(
        axios.isAxiosError<ErrorResponse>(err)
          ? err.response?.data?.message || "Failed to join or create the room."
          : "Failed to join or create the room."
      );
    }
  };

  return (
    <LandingPage
      onNavigate={handleNavigate}
      isLoggedIn={isLoggedIn}
      onLogout={handleLogout}
      onOpenRoom={handleOpenRoom}
    />
  );
}
