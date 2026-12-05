"use client";

import { useRouter } from "next/navigation";
import axios from "axios";
import { HTTP_BACKEND } from "@/config";
import { SignInPage, type Route, type SignInValues } from "@/components/scrawlkit";

type ErrorResponse = {
  message?: string;
};

export default function Signin() {
  const router = useRouter();

  const handleNavigate = (route: Route) => {
    router.push(route === "home" ? "/" : `/${route}`);
  };

  const handleSubmit = async ({ email, password }: SignInValues) => {
    try {
      const res = await axios.post(`${HTTP_BACKEND}/signin`, {
        username: email,
        password,
      });
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("userEmail", res.data.email || email);
      if (res.data.name) {
        localStorage.setItem("userName", res.data.name);
      }
      window.dispatchEvent(new StorageEvent("storage", { key: "token" }));
      router.push("/");
    } catch (err: unknown) {
      throw new Error(
        axios.isAxiosError<ErrorResponse>(err)
          ? err.response?.data?.message || "Invalid email or password."
          : "Sign in failed. Please try again."
      );
    }
  };

  return <SignInPage onNavigate={handleNavigate} onSubmit={handleSubmit} />;
}
