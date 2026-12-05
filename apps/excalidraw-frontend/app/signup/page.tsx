"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { HTTP_BACKEND } from "@/config";
import { SignUpPage, type Route, type SignUpValues } from "@/components/scrawlkit";

type ErrorResponse = {
  message?: string;
};

export default function Signup() {
  const router = useRouter();
  const [createdRoomId, setCreatedRoomId] = useState<number | null>(null);

  const handleNavigate = (route: Route) => {
    router.push(route === "home" ? "/" : `/${route}`);
  };

  const handleSubmit = async ({ name, email, password, workspace }: SignUpValues) => {
    try {
      await axios.post(`${HTTP_BACKEND}/signup`, {
        username: email,
        password,
        name,
      });

      const signinRes = await axios.post(`${HTTP_BACKEND}/signin`, {
        username: email,
        password,
      });

      const token = signinRes.data.token as string;
      localStorage.setItem("token", token);
      localStorage.setItem("userEmail", email);
      localStorage.setItem("userName", name);
      window.dispatchEvent(new StorageEvent("storage", { key: "token" }));

      if (workspace.trim().length >= 3) {
        try {
          const roomRes = await axios.post(
            `${HTTP_BACKEND}/room/resolve`,
            { name: workspace.trim() },
            { headers: { Authorization: token } }
          );
          if (roomRes.data?.roomId) {
            setCreatedRoomId(roomRes.data.roomId);
          }
        } catch {
          // Account was still created and signed in even if room resolution fails
        }
      }
    } catch (err: unknown) {
      throw new Error(
        axios.isAxiosError<ErrorResponse>(err)
          ? err.response?.data?.message || "The account was not created. Try again."
          : "The account was not created. Try again."
      );
    }
  };

  return (
    <SignUpPage
      onNavigate={handleNavigate}
      onSubmit={handleSubmit}
      doneAction={{
        label: createdRoomId ? "Open workspace" : "Go to home",
        onClick: () => router.push(createdRoomId ? `/canvas/${createdRoomId}` : "/"),
      }}
    />
  );
}
