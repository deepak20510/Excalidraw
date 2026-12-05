"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "motion/react";
import { AuthShell, Field } from "./AuthShell";
import { strengthOf } from "./strength";
import type { AuthProps, SignInValues } from "./types";

const schema = z.object({
  email: z.string().email("Enter an email like you@company.dev"),
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean(),
});

export function SignInPage({ onSubmit, onOAuth, onForgotPassword, onNavigate }: AuthProps<SignInValues>) {
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<SignInValues>({
    resolver: zodResolver(schema), defaultValues: { email: "", password: "", remember: true },
  });
  const [secret, setSecret] = useState(false);
  const [peek, setPeek] = useState(false);
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const email = watch("email");
  const password = register("password");

  const submit = handleSubmit(async (v) => {
    setFailure("");
    try { await onSubmit(v); setDone(true); }
    catch (e) { setFailure(e instanceof Error ? e.message : "Sign in failed. Try again."); }
  });

  return (
    <AuthShell title="Welcome back" intro="Your boards are where you left them." onNavigate={onNavigate} onOAuth={onOAuth}
      stage={{ name: email.split("@")[0], email, strength: strengthOf(watch("password")), secret, peek, error: !!failure || Object.keys(errors).length > 0 }}
      footer={<>New to DraftBoard? <button type="button" className="sk-link" onClick={() => onNavigate("signup")}>Create account</button></>}>
      <motion.form noValidate onSubmit={submit} animate={failure ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 }}>
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...password}
          onFocus={() => setSecret(true)} onBlur={(e) => { setSecret(false); void password.onBlur(e); }} onPeek={setPeek} />
        <div className="sk-row">
          <label className="sk-check"><input type="checkbox" {...register("remember")} /> Keep me signed in</label>
          {onForgotPassword && <button type="button" className="sk-link" onClick={() => onForgotPassword(email)}>Reset password</button>}
        </div>
        {failure && <p className="sk-fail" role="alert">{failure}</p>}
        <button className="sk-btn sk-btn-ink sk-wide" disabled={isSubmitting || done}>{done ? "Signed in" : isSubmitting ? "Signing in…" : "Sign in"}</button>
      </motion.form>
    </AuthShell>
  );
}
