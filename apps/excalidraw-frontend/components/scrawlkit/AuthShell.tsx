"use client";

import { useRef, useState, type ReactNode, type InputHTMLAttributes, forwardRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Eye, EyeOff } from "lucide-react";
import { AuthStage, type StageState } from "./AuthStage";
import { Logo } from "./Logo";
import { useReducedMotion } from "./hooks";
import type { NavProps, OAuthProvider } from "./types";

interface ShellProps extends NavProps { title: string; intro: string; stage: StageState; onOAuth?: (p: OAuthProvider) => void; children: ReactNode; footer: ReactNode }

export function AuthShell({ title, intro, stage, onOAuth, onNavigate, children, footer }: ShellProps) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useGSAP(() => {
    if (reduced) return;
    gsap.from(".sk-stage", { clipPath: "circle(0% at 50% 40%)", duration: 1.1, ease: "power3.inOut", clearProps: "clipPath" });
  }, { scope: root, dependencies: [reduced] });
  return (
    <div className="sk sk-auth" ref={root}>
      <AuthStage {...stage} />
      <main className="sk-panel">
        <button type="button" className="sk-home" onClick={() => onNavigate("home")} aria-label="Back to home"><Logo /></button>
        <div className="sk-form">
          <h1>{title}</h1><p>{intro}</p>
          {onOAuth && (
            <>
              <div className="sk-oauth">
                <button type="button" onClick={() => onOAuth("github")}>Continue with GitHub</button>
                <button type="button" onClick={() => onOAuth("google")}>Continue with Google</button>
              </div>
              <p className="sk-or"><span>or use email</span></p>
            </>
          )}
          {children}
          <p className="sk-alt">{footer}</p>
        </div>
      </main>
    </div>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; onPeek?: (shown: boolean) => void };
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, error, type = "text", id, onPeek, ...rest }, ref) {
  const [show, setShow] = useState(false);
  const isPass = type === "password";
  const fid = id ?? `sk-${rest.name}`;
  return (
    <div className="sk-input">
      <label htmlFor={fid}>{label}</label>
      <div>
        <input {...rest} id={fid} ref={ref} type={isPass && show ? "text" : type} aria-invalid={!!error} aria-describedby={error ? `${fid}-e` : undefined} />
        {isPass && (
          <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => { setShow(!show); onPeek?.(!show); }}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error && <small id={`${fid}-e`} role="alert">{error}</small>}
    </div>
  );
});
