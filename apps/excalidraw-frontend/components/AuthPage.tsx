"use client";

import React, { useState } from "react";
import {
  PencilLine,
  Mail,
  Lock,
  ArrowRight,
  User,
  Eye,
  EyeOff,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { HTTP_BACKEND } from "@/config";

type ErrorResponse = {
  message?: string;
};

export function AuthPage({ isSignin }: { isSignin: boolean }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (overrideEmail?: string, overridePass?: string) => {
    setError("");
    const emailToUse = overrideEmail || username;
    const passToUse = overridePass || password;

    if (!emailToUse || !passToUse || (!isSignin && !name && !overrideEmail)) {
      setError("Please fill in all fields");
      return;
    }
    setLoading(true);
    try {
      if (isSignin) {
        const res = await axios.post(`${HTTP_BACKEND}/signin`, {
          username: emailToUse,
          password: passToUse,
        });
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("userEmail", emailToUse);
        router.push("/");
      } else {
        await axios.post(`${HTTP_BACKEND}/signup`, {
          username: emailToUse,
          password: passToUse,
          name: name || "User",
        });
        localStorage.setItem("userEmail", emailToUse);
        if (name) localStorage.setItem("userName", name);
        router.push("/signin");
      }
    } catch (err: unknown) {
      setError(
        axios.isAxiosError<ErrorResponse>(err)
          ? err.response?.data?.message ||
              "An error occurred. Please check your credentials and try again."
          : "An error occurred. Please check your credentials and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-screen min-h-screen flex justify-center items-center bg-[#0a0b0f] text-[#f2efe9] font-sans relative overflow-hidden selection:bg-[#3b76f6]/30 px-4 py-8">
      <div className="absolute inset-0 draft-grid opacity-70 pointer-events-none" />

      {/* Auth Card Container */}
      <div className="relative w-full max-w-md p-6 sm:p-8 draft-surface rounded-2xl overflow-hidden">
        <div className="absolute top-0 left-0 h-0.5 w-16 bg-[#3b76f6]" />
        <span className="absolute top-3 right-3 w-2 h-2 border-t border-r border-white/20 pointer-events-none" />
        <span className="absolute bottom-3 left-3 w-2 h-2 border-b border-l border-white/20 pointer-events-none" />

        {/* Logo Header */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 mb-6 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[#3b76f6] flex items-center justify-center">
              <PencilLine size={16} strokeWidth={1.75} className="text-white" />
            </div>
            <span className="text-lg font-medium tracking-tight text-[#f2efe9]">
              DraftBoard
            </span>
          </Link>
          <h1 className="font-serif text-4xl font-normal tracking-[-0.02em] text-[#f2efe9]">
            {isSignin ? "Sign in" : "Create account"}
          </h1>
          <p className="mt-1.5 text-sm text-[#9ea4b3] font-normal">
            {isSignin
              ? "Open or join a collaborative whiteboard room"
              : "Set up an account to create and share rooms"}
          </p>
        </div>

        {/* Form Switcher Tabs */}
        <div className="flex bg-[#07080c] p-1 rounded-xl border border-white/[0.08] mb-6 text-sm font-medium">
          <Link
            href="/signin"
            className={`flex-1 py-2 rounded-lg text-center transition-colors ${
              isSignin
                ? "bg-[#181b24] text-[#f2efe9]"
                : "text-[#686f82] hover:text-[#f2efe9]"
            }`}
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className={`flex-1 py-2 rounded-lg text-center transition-colors ${
              !isSignin
                ? "bg-[#181b24] text-[#f2efe9]"
                : "text-[#686f82] hover:text-[#f2efe9]"
            }`}
          >
            Register
          </Link>
        </div>

        {/* Form Inputs */}
        <div className="space-y-4">
          {!isSignin && (
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#686f82]">
                <User size={16} strokeWidth={1.5} />
              </div>
              <input
                type="text"
                placeholder="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                className="w-full h-11 pl-10 pr-4 bg-[#07080c] border border-white/[0.08] focus:border-[#7eb0ff] rounded-lg text-sm placeholder-[#686f82] text-[#f2efe9] outline-none transition-colors"
              />
            </div>
          )}

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#686f82]">
              <Mail size={16} strokeWidth={1.5} />
            </div>
            <input
              type="text"
              placeholder="Email address"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="w-full h-11 pl-10 pr-4 bg-[#07080c] border border-white/[0.08] focus:border-[#7eb0ff] rounded-lg text-sm placeholder-[#686f82] text-[#f2efe9] outline-none transition-colors"
            />
          </div>

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#686f82]">
              <Lock size={16} strokeWidth={1.5} />
            </div>
            <input
              placeholder="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="w-full h-11 pl-10 pr-10 bg-[#07080c] border border-white/[0.08] focus:border-[#7eb0ff] rounded-lg text-sm placeholder-[#686f82] text-[#f2efe9] outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#686f82] hover:text-[#f2efe9] transition-colors cursor-pointer"
            >
              {showPassword ? (
                <EyeOff size={16} strokeWidth={1.5} />
              ) : (
                <Eye size={16} strokeWidth={1.5} />
              )}
            </button>
          </div>

          {error && (
            <div className="text-[#e5484d] text-xs bg-[#e5484d]/10 border border-[#e5484d]/20 p-3 rounded-lg flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e5484d] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={() => handleSubmit()}
            disabled={loading}
            className="draft-control w-full h-11 flex items-center justify-center gap-2 mt-2 bg-[#3b76f6] hover:bg-[#4d85f8] text-white font-medium px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{isSignin ? "Signing in" : "Creating account"}</span>
              </span>
            ) : (
              <>
                <span>{isSignin ? "Sign in" : "Create account"}</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </>
            )}
          </button>
        </div>

        {/* Footer meta */}
        <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center justify-between text-xs font-mono text-[#686f82]">
          <span>Real-time rooms</span>
          <span>RoughJS canvas</span>
        </div>
      </div>
    </div>
  );
}
