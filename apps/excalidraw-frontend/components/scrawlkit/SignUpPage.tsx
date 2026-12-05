"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { AuthShell, Field } from "./AuthShell";
import { strengthOf } from "./strength";
import type { AuthProps, SignUpValues } from "./types";

const schema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters"),
  email: z.string().email("Enter an email like you@company.dev"),
  password: z.string().min(8, "Use at least 8 characters"),
  workspace: z.string().regex(/^[a-z0-9-]{3,30}$/, "Use 3 to 30 lowercase letters, numbers or hyphens"),
  terms: z.boolean().refine((v) => v, "Accept the terms to continue"),
});
const STEPS: (keyof SignUpValues)[][] = [["name", "email"], ["password"], ["workspace", "terms"]];
const LABELS = ["Add wall bricks with a stronger password.", "Weak", "Fair", "Good", "Strong"];

export function SignUpPage({ onSubmit, onOAuth, onNavigate, doneAction }: AuthProps<SignUpValues>) {
  const { register, handleSubmit, watch, trigger, formState: { errors, isSubmitting } } = useForm<SignUpValues>({
    resolver: zodResolver(schema), defaultValues: { name: "", email: "", password: "", workspace: "", terms: false },
  });
  const [step, setStep] = useState(0);
  const [secret, setSecret] = useState(false);
  const [peek, setPeek] = useState(false);
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const v = watch();
  const strength = strengthOf(v.password);
  const password = register("password");

  const create = handleSubmit(async (values) => {
    setFailure("");
    try {
      await onSubmit(values);
      setDone(true);
      void confetti({ particleCount: 140, spread: 90, origin: { y: 0.65 }, colors: ["#2742d6", "#ffd84d", "#ff7676", "#3ed6a3"], disableForReducedMotion: true });
    } catch (e) { setFailure(e instanceof Error ? e.message : "The account was not created. Try again."); }
  });
  const next = async () => { if (await trigger(STEPS[step], { shouldFocus: true })) setStep(step + 1); };

  return (
    <AuthShell title={done ? "Account created" : "Create your account"} intro={done ? `${v.workspace} is ready.` : `Step ${step + 1} of 3`}
      onNavigate={onNavigate} onOAuth={step === 0 && !done ? onOAuth : undefined}
      stage={{ name: v.name, email: v.email, strength, secret, peek, error: !!failure || Object.keys(errors).length > 0 }}
      footer={<>Already have an account? <button type="button" className="sk-link" onClick={() => onNavigate("signin")}>Sign in</button></>}>
      {done ? (
        <div className="sk-row">
          <button
            type="button"
            className="sk-btn sk-btn-ink sk-wide"
            onClick={() => (doneAction ? doneAction.onClick() : onNavigate("signin"))}
          >
            {doneAction?.label ?? "Continue to sign in"}
          </button>
        </div>
      ) : (
        <form noValidate onSubmit={(e) => { if (step < 2) { e.preventDefault(); void next(); } else void create(e); }}>
          <div className="sk-steps" aria-hidden="true">{STEPS.map((_, i) => <i key={i} className={i <= step ? "is-on" : ""} />)}</div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
              {step === 0 && <>
                <Field label="Full name" autoComplete="name" error={errors.name?.message} {...register("name")} />
                <Field label="Work email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
              </>}
              {step === 1 && <>
                <Field label="Password" type="password" autoComplete="new-password" error={errors.password?.message} {...password}
                  onFocus={() => setSecret(true)} onBlur={(e) => { setSecret(false); void password.onBlur(e); }} onPeek={setPeek} />
                <p aria-live="polite">{LABELS[strength]}</p>
              </>}
              {step === 2 && <>
                <Field label="Workspace address" placeholder="acme-platform" error={errors.workspace?.message} {...register("workspace")} />
                <label className="sk-check"><input type="checkbox" {...register("terms")} /> I accept the terms and privacy policy</label>
                {errors.terms && <p className="sk-fail" role="alert">{errors.terms.message}</p>}
              </>}
            </motion.div>
          </AnimatePresence>
          {failure && <p className="sk-fail" role="alert">{failure}</p>}
          <div className="sk-row">
            {step > 0 && <button type="button" className="sk-link" onClick={() => setStep(step - 1)}>Back</button>}
            <button className="sk-btn sk-btn-ink sk-grow" disabled={isSubmitting}>{step < 2 ? "Continue" : isSubmitting ? "Creating account…" : "Create account"}</button>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
