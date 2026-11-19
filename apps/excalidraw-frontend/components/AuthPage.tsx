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
  CheckCircle2,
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
    <div className="w-screen min-h-screen flex justify-center items-center bg-[#0b0d14] text-slate-100 font-sans relative overflow-hidden selection:bg-blue-500/30 px-4 py-8">
      <div className="absolute inset-0 draft-grid opacity-70 pointer-events-none" />

      {/* Auth Card Container */}
      <div className="relative w-full max-w-md p-6 sm:p-8 draft-surface rounded-2xl overflow-hidden">
        <div className="absolute top-0 left-0 h-1 w-20 bg-[#2f6fed]" />

        {/* Logo Header */}
        <div className="text-center mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-bold text-xl tracking-tight mb-4 group cursor-pointer"
          >
            <div className="bg-[#2f6fed] p-2 rounded-lg transition-colors group-hover:bg-[#3c7cf4]">
              <PencilLine className="w-5 h-5 text-white" />
            </div>
            <span className="text-slate-100 font-semibold tracking-tight text-2xl">
              DraftBoard
            </span>
          </Link>
          <h2 className="text-2xl font-medium tracking-tight text-white mt-1">
            {isSignin ? "Sign in to DraftBoard" : "Create your DraftBoard account"}
          </h2>
          <p className="mt-1.5 text-xs text-zinc-400 font-normal">
            {isSignin
              ? "Access your infinite whiteboard workspace"
              : "Start collaborating in real-time within seconds"}
          </p>
        </div>

        {/* Form Switcher Tabs */}
        <div className="flex bg-black/20 p-1 rounded-xl border border-white/5 mb-6 text-xs font-medium">
          <Link
            href="/signin"
            className={`flex-1 py-2 rounded-lg text-center transition-colors ${
              isSignin
                ? "bg-[#2f6fed] text-white font-medium"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className={`flex-1 py-2 rounded-lg text-center transition-colors ${
              !isSignin
                ? "bg-[#2f6fed] text-white font-medium"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Register
          </Link>
        </div>

        {/* Form Inputs */}
        <div className="space-y-4">
          {!isSignin && (
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                className="w-full pl-10 pr-4 py-3 bg-zinc-950/70 border border-white/10 focus:border-indigo-500/80 focus:ring-2 focus:ring-indigo-500/20 rounded-2xl text-sm placeholder-zinc-500 text-zinc-100 outline-none transition-all"
              />
            </div>
          )}

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="text"
              placeholder="Email address"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="w-full pl-10 pr-4 py-3 bg-zinc-950/70 border border-white/10 focus:border-indigo-500/80 focus:ring-2 focus:ring-indigo-500/20 rounded-2xl text-sm placeholder-zinc-500 text-zinc-100 outline-none transition-all"
            />
          </div>

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
              <Lock className="w-4 h-4" />
            </div>
            <input
              placeholder="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="w-full pl-10 pr-10 py-3 bg-zinc-950/70 border border-white/10 focus:border-indigo-500/80 focus:ring-2 focus:ring-indigo-500/20 rounded-2xl text-sm placeholder-zinc-500 text-zinc-100 outline-none transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>

          {error && (
            <div className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 p-3 rounded-2xl animate-fade-in flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={() => handleSubmit()}
            disabled={loading}
            className="draft-control w-full flex items-center justify-center gap-2 mt-2 bg-[#2f6fed] hover:bg-[#3c7cf4] text-white font-medium py-3.5 px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Processing...
              </span>
            ) : (
              <>
                <span>{isSignin ? "Sign In to Workspace" : "Create Free Account"}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {/* Benefits list */}
        <div className="mt-6 pt-6 border-t border-white/5 grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Real-time WS Sync</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Vector Canvas</span>
          </div>
        </div>
      </div>
    </div>
  );
}
