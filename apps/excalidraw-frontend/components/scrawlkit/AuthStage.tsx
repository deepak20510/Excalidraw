"use client";

import { useEffect, useRef, useState } from "react";
import rough from "roughjs";
import { getStroke } from "perfect-freehand";

export interface StageState { name: string; email: string; strength: number; secret: boolean; peek: boolean; error: boolean }

/** The illustration is drawn live from the form: a teammate watches, a name card fills in, a wall rises with the password. */
export function AuthStage({ name, email, strength, secret, peek, error }: StageState) {
  const svg = useRef<SVGSVGElement>(null);
  const art = useRef<SVGGElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [trail, setTrail] = useState<[number, number][]>([]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const r = svg.current!.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 3), d = Math.hypot(dx, dy) || 1;
      setLook({ x: (dx / d) * 7, y: (dy / d) * 7 });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useEffect(() => {
    const rs = rough.svg(svg.current!);
    const g = art.current!;
    const o = { stroke: "#fff", strokeWidth: 2.4, roughness: 1.5, seed: 11 };
    const nodes = [
      rs.circle(200, 150, 170, { ...o, fill: "#ffd84d", fillStyle: "solid" }),
      rs.rectangle(55, 280, 290, 90, { ...o, fill: "#ffffff", fillStyle: "solid", stroke: "#14183a" }),
    ];
    for (let i = 0; i < 12; i++) {
      const row = Math.floor(i / 4), x = 56 + (i % 4) * 73, y = 468 - row * 31;
      nodes.push(rs.rectangle(x, y, 68, 26, row < strength - 1 || (strength === 1 && row === 0 && i < 2)
        ? { ...o, seed: i + 1, fill: strength > 2 ? "#3ed6a3" : strength > 1 ? "#ffd84d" : "#ff7676", fillStyle: "solid" }
        : { ...o, seed: i + 1, strokeWidth: 1, stroke: "#ffffff66" }));
    }
    g.replaceChildren(...nodes);
  }, [strength]);

  const covered = secret && !peek;
  const ink = getStroke(trail, { size: 7, thinning: 0.7 });
  return (
    <aside className="sk-stage">
      <svg
        ref={svg} viewBox="0 0 400 520" role="img" aria-label="A sketched teammate that reacts as you fill in the form"
        onPointerMove={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
          setTrail((t) => [...t.slice(-28), [p.x, p.y]]);
        }}
        onPointerLeave={() => setTrail([])}
      >
        <g ref={art} />
        {[168, 232].map((x) => covered ? (
          <path key={x} d={`M${x - 17} 135q17 15 34 0`} className="sk-stroke" />
        ) : (
          <g key={x}><circle cx={x} cy="135" r="18" fill="#fff" /><circle cx={x + look.x} cy={135 + look.y} r="8" fill="#14183a" /></g>
        ))}
        <path className="sk-stroke" d={error ? "M170 195q30-22 60 0" : strength > 2 ? "M160 178q40 44 80 0z" : "M170 182q30 20 60 0"} />
        <text x="75" y="318" className="sk-hand">{name.slice(0, 20) || "Your name here"}</text>
        <text x="75" y="348" className="sk-mail">{email.slice(0, 32) || "you@company.dev"}</text>
        {ink.length > 0 && <path d={"M" + ink.map((p) => p.join(" ")).join("L") + "Z"} fill="#ff7676" />}
      </svg>
      <p>{covered ? "Not looking. Type away." : "Move your cursor here to doodle."}</p>
    </aside>
  );
}
