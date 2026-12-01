"use client";

import { useEffect, useRef, useState } from "react";
import rough from "roughjs";

interface AnimatedSplashProps {
  isReady: boolean;
  connectionError?: string;
  onFinish: () => void;
}

const SCRIBBLE_POINTS = [
  { x: 150, y: 280 },
  { x: 200, y: 310 },
  { x: 250, y: 270 },
  { x: 300, y: 300 },
  { x: 350, y: 260 },
  { x: 400, y: 290 },
  { x: 450, y: 270 },
];

export function AnimatedSplash({ isReady, connectionError, onFinish }: AnimatedSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    let animationFrameId: number;
    const durationPerStage = [600, 600, 500, 600, 800];
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;

      if (stage < 5) {
        const currentDuration = durationPerStage[stage] || 500;
        const currentProgress = Math.min(elapsed / currentDuration, 1);
        setProgress(currentProgress);

        if (currentProgress >= 1) {
          startTime = null;
          setStage((prev) => prev + 1);
          setProgress(0);
        }
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, [stage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#07080d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const rc = rough.canvas(canvas);

    const rectOptions = { stroke: "#75a7ff", strokeWidth: 2, roughness: 1.2, fillStyle: "solid" };
    const circleOptions = { stroke: "#a3a9b8", strokeWidth: 2, roughness: 1.4 };
    const arrowOptions = { stroke: "#a3a9b8", strokeWidth: 2, roughness: 1.0 };
    const scribbleOptions = { stroke: "#2f6fed", strokeWidth: 2, roughness: 1.6 };
    const textUnderlineOptions = { stroke: "#75a7ff", strokeWidth: 1.75, roughness: 1.3 };

    if (stage >= 0) {
      const rx = 140;
      const ry = 130;
      const rw = 120;
      const rh = 80;
      const p = stage === 0 ? progress : 1;
      const totalLen = rw * 2 + rh * 2;
      const currentLen = totalLen * p;

      ctx.save();
      if (currentLen > 0) {
        const lines: [number, number, number, number][] = [];

        if (currentLen <= rw) {
          lines.push([rx, ry, rx + currentLen, ry]);
        } else {
          lines.push([rx, ry, rx + rw, ry]);
          const rLen = currentLen - rw;
          if (rLen <= rh) {
            lines.push([rx + rw, ry, rx + rw, ry + rLen]);
          } else {
            lines.push([rx + rw, ry, rx + rw, ry + rh]);
            const bLen = rLen - rh;
            if (bLen <= rw) {
              lines.push([rx + rw, ry + rh, rx + rw - bLen, ry + rh]);
            } else {
              lines.push([rx + rw, ry + rh, rx, ry + rh]);
              const lLen = bLen - rw;
              lines.push([rx, ry + rh, rx, ry + rh - Math.min(lLen, rh)]);
            }
          }
        }

        lines.forEach(([x1, y1, x2, y2]) => {
          rc.line(x1, y1, x2, y2, rectOptions);
        });
      }
      ctx.restore();
    }

    if (stage >= 1) {
      const cx = 450;
      const cy = 170;
      const r = 40;
      const p = stage === 1 ? progress : 1;

      if (p > 0) {
        rc.arc(cx, cy, r * 2, r * 2, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * p, false, circleOptions);
      }
    }

    if (stage >= 2) {
      const ax1 = 280;
      const ay1 = 170;
      const ax2 = 390;
      const ay2 = 170;
      const p = stage === 2 ? progress : 1;

      if (p > 0) {
        const currX = ax1 + (ax2 - ax1) * p;
        const currY = ay1 + (ay2 - ay1) * p;
        rc.line(ax1, ay1, currX, currY, arrowOptions);

        if (p >= 0.8) {
          const wingP = (p - 0.8) / 0.2;
          const headLength = 12 * wingP;
          const angle = Math.atan2(ay2 - ay1, ax2 - ax1);

          const w1x = currX - headLength * Math.cos(angle - Math.PI / 6);
          const w1y = currY - headLength * Math.sin(angle - Math.PI / 6);
          const w2x = currX - headLength * Math.cos(angle + Math.PI / 6);
          const w2y = currY - headLength * Math.sin(angle + Math.PI / 6);

          rc.line(currX, currY, w1x, w1y, arrowOptions);
          rc.line(currX, currY, w2x, w2y, arrowOptions);
        }
      }
    }

    if (stage >= 3) {
      const p = stage === 3 ? progress : 1;
      const ptsCount = Math.max(2, Math.floor(SCRIBBLE_POINTS.length * p));
      const activePts = SCRIBBLE_POINTS.slice(0, ptsCount);

      if (activePts.length >= 2) {
        const rawPts = activePts.map((pt) => [pt.x, pt.y] as [number, number]);
        rc.curve(rawPts, scribbleOptions);
      }
    }

    if (stage >= 4) {
      const p = stage === 4 ? progress : 1;
      const text = "DraftBoard";
      const lettersCount = Math.floor(text.length * p);
      const visibleText = text.substring(0, lettersCount);

      ctx.save();
      ctx.fillStyle = "#eef0f5";
      ctx.font = '500 30px "Inter", "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(visibleText, 300, 390);

      if (p > 0.6) {
        const underlineP = (p - 0.6) / 0.4;
        const ux1 = 200;
        const ux2 = 200 + 200 * underlineP;
        const uy = 405;
        rc.line(ux1, uy, ux2, uy, textUnderlineOptions);
      }
      ctx.restore();
    }
  }, [stage, progress]);

  useEffect(() => {
    if (stage >= 5 && isReady) {
      const fadeTimer = setTimeout(() => {
        setFadeOut(true);
      }, 0);
      const finishTimer = setTimeout(() => {
        onFinish();
      }, 400);
      return () => {
        clearTimeout(fadeTimer);
        clearTimeout(finishTimer);
      };
    }
  }, [stage, isReady, onFinish]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "#0b0d14",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 100,
        opacity: fadeOut ? 0 : 1,
        transition: "opacity 400ms cubic-bezier(0.22, 1, 0.36, 1)",
        overflow: "hidden",
      }}
    >
      <div className="absolute inset-0 draft-grid opacity-50 pointer-events-none" />

      <div className="relative w-[90%] max-w-[650px] draft-surface rounded-2xl p-4 flex flex-col items-center">
        <canvas
          ref={canvasRef}
          width={600}
          height={480}
          className="w-full h-auto aspect-[600/480] rounded-xl bg-[#07080c] border border-white/[0.08]"
        />

        <div className="mt-4 flex flex-col items-center gap-2">
          {connectionError ? (
            <span className="text-[#e5484d] text-sm font-medium text-center">
              {connectionError}
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor: isReady ? "#4cc38a" : "#75a7ff",
                }}
              />
              <span className="text-xs font-mono text-[#a3a9b8]">
                {stage < 5 ? "Preparing canvas" : isReady ? "Ready" : "Joining room"}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
